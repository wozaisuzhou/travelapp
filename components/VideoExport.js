'use client';

import { useEffect, useRef, useState } from 'react';
import { LANGUAGES } from '../lib/i18n';

export default function VideoExport({ legs, places, route, name, cartoon, lang, avatar, shows }) {
  const t = LANGUAGES[lang];
  const [format, setFormat] = useState('landscape');
  const [title, setTitle] = useState(name || (route.length > 1 ? `${route[0]} → ${route.find((name, i) => i && name !== route[0]) ?? route[1]}` : ''));
  const [cards, setCards] = useState(true);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [file, setFile] = useState(null); // 导出好的文件，可以再分享
  const still = format === 'post';
  const controller = useRef(null);

  useEffect(() => () => controller.current?.abort(), []);

  function save(made) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(made);
    link.download = made.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }

  // 手机的系统分享菜单里有 Instagram、TikTok、WhatsApp 等。浏览器要求由点击直接触发
  async function share() {
    try {
      await navigator.share({ files: [file], title: title.trim() || t.title });
    } catch (e) {
      if (e.name !== 'AbortError') setError('videoFailed');
    }
  }

  async function start() {
    const abort = new AbortController();
    controller.current = abort;
    setError('');
    setFile(null);
    setProgress(0);
    try {
      // 编码库较大，点了导出才加载
      const { exportVideo } = await import('../lib/exportVideo');
      const blob = await exportVideo({
        legs, places, format, cartoon, lang, avatar, route, cards, shows, title: title.trim() || t.title,
        signal: abort.signal,
        onProgress: setProgress,
      });
      const name = `trip-${places.map((p) => p.name).join('-').replace(/[^\p{L}\p{N}-]+/gu, '_').slice(0, 60)}-${format}.${still ? 'png' : 'mp4'}`;
      const made = new File([blob], name, { type: blob.type });
      save(made);
      setFile(made);
    } catch (e) {
      if (!abort.signal.aborted) {
        console.error(e);
        setError(e.message === 'unsupported' ? 'videoUnsupported' : 'videoFailed');
      }
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="export">
      {progress === null ? (
        <>
          <div className="formats">
            {[['landscape', '📺', 'YouTube 16:9'], ['portrait', '📱', 'Reels · Shorts 9:16'], ['post', '🖼', `Instagram ${t.vImage}`]].map(([id, icon, name]) => (
              <button key={id} aria-pressed={format === id} onClick={() => { setFormat(id); setFile(null); }}>
                <b>{icon}</b> {name}
              </button>
            ))}
          </div>
          {!still && (
          <label className="check">
            <input type="checkbox" checked={cards} onChange={(e) => setCards(e.target.checked)} /> {t.vCards}
          </label>
          )}
          {(cards || still) && (
            <label>
              {t.vTitle}
              <input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />
            </label>
          )}
          {!still && !shows?.some((x) => x.some((m) => !m.search)) && <p className="hint">{t.media.tip}</p>}
          <button className="primary" onClick={start} disabled={!legs.length}>{still ? `🖼 ${t.vMakeImage}` : `🎬 ${t.exportMp4}`}</button>
          {file && (
            <div className="result">
              <button onClick={() => save(file)}>⬇ {t.vDownload}</button>
              {navigator.canShare?.({ files: [file] }) && <button onClick={share}>📤 {t.vShare}</button>}
              <p className="hint">{t.vShareHint}</p>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="summary">{t.exporting(Math.floor(progress * 100))}</p>
          <progress value={progress} max="1" />
          <p className="hint">{t.keepTab}</p>
          <button onClick={() => controller.current.abort()}>{t.cancel}</button>
        </>
      )}
      {error && <p className="message">{t[error]}</p>}
    </div>
  );
}
