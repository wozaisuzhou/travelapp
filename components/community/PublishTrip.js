'use client';

import { useEffect, useRef, useState } from 'react';
import { LANGUAGES } from '../../lib/i18n';
import { publicStops } from './EditPost';
import Nickname from './Nickname';
import { useCommunity } from './useCommunity';

export function PublishForm({ trip, title, lang, user, onPublished }) {
  const t = LANGUAGES[lang].c;
  const { data, error, act } = useCommunity('/api/community?type=trips', user);
  const [form, setForm] = useState({ title, start: '', needed: 1, deadline: '', message: '', contact: '', adult: false });
  const [done, setDone] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const today = new Date().toLocaleDateString('en-CA'); // 本地时间的 YYYY-MM-DD

  async function submit(e) {
    e.preventDefault();
    // 出发地和费用不发出去（服务器也会再去掉一次）
    const { stops, mode } = trip;
    const clean = publicStops(stops);
    const ok = await act({ action: 'publish', ...form, trip: { name: form.title, stops: clean, mode } });
    setDone(ok);
    if (ok) onPublished?.();
  }

  if (done) return <p className="hint" role="status">{t.published}</p>;
  if (data && !data.nickname) return <Nickname lang={lang} act={act} />;
  return (
    <form onSubmit={submit}>
      <p className="hint">{t.publicNote}</p>
      <input required minLength={2} maxLength={60} value={form.title} onChange={set('title')} placeholder={t.title} aria-label={t.title} />
      <label className="field">{t.startDate}<input type="date" min={today} value={form.start} onChange={set('start')} /></label>
      <label className="field">{t.needed}<input type="number" required min={1} max={20} value={form.needed} onChange={set('needed')} /></label>
      <label className="field">{t.deadline}<input type="date" min={today} max={form.start || undefined} value={form.deadline} onChange={set('deadline')} /></label>
      <textarea rows={3} maxLength={600} value={form.message} onChange={set('message')} placeholder={t.lookingFor} aria-label={t.lookingFor} />
      <input required minLength={3} maxLength={100} value={form.contact} onChange={set('contact')} placeholder={t.contact} aria-label={t.contact} />
      <label><input type="checkbox" required checked={form.adult} onChange={set('adult')} /> {t.adult}</label>
      <p className="hint">{t.safety}</p>
      {error && <p className="message" role="alert">{t.errors[error]}</p>}
      <button type="submit">{t.publish}</button>
    </form>
  );
}

export default function PublishTrip({ trip, title, lang, user, autoOpen }) {
  const t = LANGUAGES[lang].c;
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (autoOpen) ref.current.open = true;
  }, [autoOpen]);
  return (
    <details ref={ref} className="community publish" onToggle={(e) => setOpen(e.target.open)}>
      <summary>📣 {t.findCompanions}</summary>
      {open && (user ? <PublishForm trip={trip} title={title} lang={lang} user={user} /> : <p className="hint">{t.signInToPost}</p>)}
    </details>
  );
}
