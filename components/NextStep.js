'use client';

import { LANGUAGES } from '../lib/i18n';

// 示范动画放完后，请用户做自己的
export default function NextStep({ lang, onClose, onStart }) {
  const t = LANGUAGES[lang];
  return (
    <div className="next-step" role="status">
      <span>{t.next.demo}</span>
      <button className="strong" onClick={onStart}>🎬 {t.about.start}</button>
      <button className="dismiss" onClick={onClose} aria-label={t.close}>✕</button>
    </div>
  );
}
