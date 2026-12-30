'use client';

import { useEffect, useRef, useState } from 'react';
import { LANGUAGES } from '../../lib/i18n';
import { askConfirm } from '../Confirm';
import Nickname from './Nickname';
import { KINDS } from './RecommendDialog';
import Translatable from './Translatable';

const MAX = 2000;

// 某个推荐下面的心得：上面是大家写的，下面是大输入框
export default function TipsDialog({ place, city, lang, user, ready, act, error, onClose }) {
  const all = LANGUAGES[lang];
  const t = all.c;
  const ref = useRef(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    if (await act({ action: 'addTip', id: place.id, text })) setText('');
    setBusy(false);
  }
  const report = async (id) => (await askConfirm(t.confirmReport, t.report)) && act({ action: 'report', type: 'tip', id });
  const remove = async (id) => (await askConfirm(t.confirmRemove, all.del)) && act({ action: 'remove', type: 'tip', id });

  return (
    <dialog ref={ref} className="account wide community tips-dialog" onClose={onClose} aria-label={`${t.tips}: ${place.name}`}>
      <header>
        <h2>💬 {t.tips}</h2>
        <button onClick={onClose} aria-label={all.close}>✕</button>
      </header>
      <p className="hint">{KINDS[place.kind]} {place.name} · {city}</p>

      {place.tips.map((tip) => (
        <div className="tip" key={tip.id}>
          <div><Translatable lang={lang} parts={[{ text: tip.text, label: tip.by, className: 'text' }]} /></div>
          {user && (tip.mine
            ? <button onClick={() => remove(tip.id)} aria-label={all.remove(tip.text)}>🗑</button>
            : <button onClick={() => report(tip.id)} title={t.report} aria-label={t.report}>⚑</button>)}
        </div>
      ))}

      {!user && <p className="hint">{t.signInToPost}</p>}
      {user && !ready && <Nickname lang={lang} act={act} />}
      {user && ready && (
        <form onSubmit={submit}>
          <textarea required rows={8} minLength={2} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.writeTip} aria-label={t.writeTip} />
          <small className="count">{text.length} / {MAX}</small>
          <button type="submit" className="primary" disabled={busy}>{t.post}</button>
        </form>
      )}
      {error && <p className="message" role="alert">{t.errors[error]}</p>}
    </dialog>
  );
}
