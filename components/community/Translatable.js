'use client';

import { useEffect, useState } from 'react';
import { LANGUAGES } from '../../lib/i18n';
import { canTranslate, guessLanguage, translate } from '../../lib/translate';

// 用户写的内容：原文是别的语言时给一个“翻译”按钮。parts = [{ text, className, label }]
export default function Translatable({ parts, lang }) {
  const t = LANGUAGES[lang].c;
  const shown = parts.filter((part) => part.text);
  const [state, setState] = useState({ status: 'original' });
  const source = shown.map((part) => part.text).join('\n');

  // 换了界面语言或内容变了，回到原文
  useEffect(() => setState({ status: 'original' }), [lang, source]);

  async function toggle() {
    if (state.status === 'translated') return setState({ status: 'original' });
    setState({ status: 'busy' });
    try {
      const texts = await translate(shown.map((part) => part.text), lang, (loaded) =>
        setState({ status: 'busy', progress: Math.round(loaded * 100) }),
      );
      setState({ status: 'translated', texts });
    } catch (error) {
      console.warn('translate:', error.message);
      setState({ status: 'failed' });
    }
  }

  const needed = canTranslate() && source && guessLanguage(source) !== lang;

  return (
    <>
      {shown.map((part, i) => (
        <p key={i} className={part.className}>
          {part.label && <b>{part.label} </b>}
          {state.status === 'translated' ? state.texts[i] : part.text}
        </p>
      ))}
      {needed && (
        <button type="button" className="translate" disabled={state.status === 'busy'} onClick={toggle}>
          🌐{' '}
          {state.status === 'translated' ? t.showOriginal
            : state.status === 'busy' ? `${t.translating}${state.progress == null ? '' : ` ${state.progress}%`}`
            : t.translate}
        </button>
      )}
      {state.status === 'failed' && <p className="message">{t.translateFailed}</p>}
    </>
  );
}
