'use client';

import { useEffect, useRef, useState } from 'react';
import { LANGUAGES } from '../lib/i18n';
import { MAX_NOTES } from '../lib/userData';

function NotesDialog({ value, onChange, lang, onClose }) {
  const t = LANGUAGES[lang];
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);

  return (
    <dialog ref={ref} className="account notes-dialog" onClose={onClose} aria-label={t.notes.title}>
      <header>
        <h2>📝 {t.notes.title}</h2>
        <button onClick={onClose} aria-label={t.close}>✕</button>
      </header>
      <p className="hint">{t.notes.hint}</p>
      <textarea autoFocus rows={12} maxLength={MAX_NOTES} value={value} onChange={(e) => onChange(e.target.value)} aria-label={t.notes.title} />
      <small>{value.length} / {MAX_NOTES}</small>
    </dialog>
  );
}

// 行程页只放一个按钮，边打字边保存
export default function Notes({ value, onChange, lang }) {
  const t = LANGUAGES[lang];
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="notes-open" onClick={() => setOpen(true)}>
        📝 {t.notes.title}{value && ' ●'}
      </button>
      {open && <NotesDialog value={value} onChange={onChange} lang={lang} onClose={() => setOpen(false)} />}
    </>
  );
}
