'use client';

import { LANGUAGES } from '../lib/i18n';

// 动画放完后，在用户最有兴趣的时候提示下一步能做什么
export default function NextStep({ demo, lang, onClose, onPlan, onShare, onStart }) {
  const t = LANGUAGES[lang];
  return (
    <div className="next-step" role="status">
      <span>{demo ? t.next.demo : t.next.own}</span>
      {demo ? (
        <button className="strong" onClick={onStart}>🎬 {t.about.start}</button>
      ) : (
        <>
          <button onClick={onPlan}>🗓 {t.next.plan}</button>
          <button onClick={onShare}>🌏 {t.next.share}</button>
        </>
      )}
      <button className="dismiss" onClick={onClose} aria-label={t.close}>✕</button>
    </div>
  );
}
