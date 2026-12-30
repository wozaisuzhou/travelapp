// 用浏览器自带的翻译（Chrome），在用户自己的设备上完成，内容不发给任何服务器。
// 以后接翻译服务时，只需要换掉这个文件里的 canTranslate 和 translate
export const canTranslate = () => typeof window !== 'undefined' && 'Translator' in window;

// 按文字系统粗略判断语言，只用来决定要不要显示按钮
export function guessLanguage(text) {
  if (/[\u3040-\u30ff]/.test(text)) return 'ja';
  if (/[\uac00-\ud7af]/.test(text)) return 'ko';
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh';
  return 'en';
}

// 拉丁字母的文字可能是法语、西班牙语等，让浏览器再认一次
async function sourceOf(text) {
  const guess = guessLanguage(text);
  if (guess !== 'en' || !('LanguageDetector' in window)) return guess;
  try {
    const detector = await window.LanguageDetector.create();
    const [best] = await detector.detect(text);
    return best?.confidence > 0.6 && best.detectedLanguage !== 'und' ? best.detectedLanguage : guess;
  } catch {
    return guess;
  }
}

const translators = new Map();

async function translatorFor(sourceLanguage, targetLanguage, onDownload) {
  const key = `${sourceLanguage}>${targetLanguage}`;
  if (!translators.has(key)) {
    // 第一次用某对语言要下载语言包
    const job = window.Translator.create({
      sourceLanguage,
      targetLanguage,
      monitor: (m) => m.addEventListener('downloadprogress', (e) => onDownload?.(e.loaded)),
    });
    job.catch(() => translators.delete(key));
    translators.set(key, job);
  }
  return translators.get(key);
}

// 一分钟没有任何进展就放弃
function withTimeout(promise, progress) {
  return new Promise((resolve, reject) => {
    let timer;
    const restart = () => {
      clearTimeout(timer);
      timer = setTimeout(() => reject(new Error('timeout')), 60_000);
    };
    progress.restart = restart;
    restart();
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

// from：已经知道原文语言时传进来。英文资料里常夹着当地文字，靠猜会认错
export async function translate(texts, target, onDownload, from) {
  const source = from ?? (await sourceOf(texts.join('\n')));
  if (source === target) return texts;
  const progress = {};
  const translator = await withTimeout(
    translatorFor(source, target, (loaded) => {
      progress.restart?.();
      onDownload?.(loaded);
    }),
    progress,
  );
  const results = [];
  for (const text of texts) {
    // 逐段翻译，保留换行
    const lines = [];
    for (const line of text.split('\n')) lines.push(line.trim() ? await translator.translate(line) : line);
    results.push(lines.join('\n'));
  }
  return results;
}
