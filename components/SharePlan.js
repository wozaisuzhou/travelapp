'use client';

import { useEffect, useRef, useState } from 'react';
import { exportPdf, exportWord } from '../lib/exportPlan';
import { summarize } from '../lib/budget';
import { LANGUAGES } from '../lib/i18n';
import { shareLink } from '../lib/share';

// plan 是导出文档用的内容，trip 是生成链接用的原始行程
export default function SharePlan({ trip, plan, lang, autoOpen, onOpened, button, children }) {
  const t = LANGUAGES[lang];
  const [includeHome, setIncludeHome] = useState(true);
  const [includeBudget, setIncludeBudget] = useState(true);
  const [link, setLink] = useState(null); // { url, copied }
  const [status, setStatus] = useState('');
  const dialog = useRef(null);
  useEffect(() => {
    if (!autoOpen) return;
    if (!dialog.current.open) dialog.current.showModal();
    onOpened();
  }, [autoOpen]);

  async function copy() {
    const url = await shareLink(trip, plan.title, { includeHome, includeBudget });
    let copied = true;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      copied = false; // 复制不了就让用户手动选中
    }
    setLink({ url, copied });
  }

  async function download(build) {
    setStatus('busy');
    try {
      await build(plan, lang);
      setStatus('');
    } catch (error) {
      console.error(error);
      setStatus('failed');
    }
  }

  return (
    <>
      {button && <button className="share-open" onClick={() => dialog.current.showModal()}>📤 {t.share}</button>}
      <dialog ref={dialog} className="account share" aria-label={t.share}>
        <header>
          <h2>📤 {t.share}</h2>
          <button onClick={() => dialog.current.close()} aria-label={t.close}>✕</button>
        </header>
      <button className="copy" onClick={copy}>🔗 {t.copyLink}</button>
      <div className="row">
        <button disabled={status === 'busy'} onClick={() => download(exportPdf)}>📕 PDF</button>
        <button disabled={status === 'busy'} onClick={() => download(exportWord)}>📄 Word</button>
      </div>
      {trip.home && (
        <label>
          <input
            type="checkbox"
            checked={includeHome}
            onChange={(e) => {
              setIncludeHome(e.target.checked);
              setLink(null);
            }}
          />{' '}
          {t.includeHome}
        </label>
      )}
      {summarize(trip).total > 0 && (
        <label>
          <input
            type="checkbox"
            checked={includeBudget}
            onChange={(e) => {
              setIncludeBudget(e.target.checked);
              setLink(null);
            }}
          />{' '}
          {t.includeBudget}
        </label>
      )}
      {link && (
        <>
          <p className="hint" role="status">{link.copied ? t.copied : t.copyManually}</p>
          <input className="link-box" readOnly value={link.url} aria-label={t.copyLink} onFocus={(e) => e.target.select()} />
        </>
      )}
      {status === 'failed' && <p className="message">{t.exportFailed}</p>}
        {children}
      </dialog>
    </>
  );
}
