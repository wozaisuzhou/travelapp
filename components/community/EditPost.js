'use client';

import { useEffect, useRef, useState } from 'react';
import { LANGUAGES } from '../../lib/i18n';
import { tripLabel } from '../../lib/tripName';
import { placeName } from '../useTrip';

// 只公开目的地和清单，不带出发地和费用
export const publicStops = (stops) =>
  stops.map(({ name, names, lng, lat, mode, todo }) => ({ name, names, lng, lat, mode, todo: todo?.map(({ kind, name: n }) => ({ kind, name: n })) }));

// 修改自己发布的募集行程
export default function EditPost({ post, trips, lang, act, error, onClose }) {
  const all = LANGUAGES[lang];
  const t = all.c;
  const ref = useRef(null);
  const [form, setForm] = useState({
    title: post.title, start: post.start, needed: post.needed || 1, deadline: post.deadline, message: post.message, contact: post.contact,
  });
  const [tripId, setTripId] = useState(''); // 空：路线不变
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const today = new Date().toLocaleDateString('en-CA');
  const people = post.requests.filter((r) => r.status !== 'declined').length;

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    const chosen = trips.find((x) => x.id === tripId);
    const trip = chosen && { name: form.title, stops: publicStops(chosen.stops), mode: chosen.mode };
    const ok = await act({ action: 'edit', id: post.id, ...form, trip });
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <dialog ref={ref} className="account wide community edit-post" onClose={onClose} aria-label={t.editPost}>
      <header>
        <h2>✏️ {t.editPost}</h2>
        <button onClick={onClose} aria-label={all.close}>✕</button>
      </header>
      {people > 0 && <p className="intro">{t.editNotify.replace('{n}', people)}</p>}
      <form onSubmit={submit}>
        <label>{t.title}<input required minLength={2} maxLength={60} value={form.title} onChange={set('title')} /></label>
        <label>
          {t.route}
          <select value={tripId} onChange={(e) => setTripId(e.target.value)}>
            <option value="">{t.keepRoute}: {post.trip.stops.map((s) => placeName(s, lang)).join(' → ')}</option>
            {trips.map((trip, i) => trip.stops.length > 0 && <option key={trip.id} value={trip.id}>{tripLabel(trip, i, lang)}</option>)}
          </select>
        </label>
        <label className="field">{t.startDate}<input type="date" value={form.start} onChange={set('start')} /></label>
        <label className="field">{t.needed}<input type="number" required min={Math.max(1, post.members)} max={20} value={form.needed} onChange={set('needed')} /></label>
        <label className="field">{t.deadline}<input type="date" min={form.deadline === post.deadline ? undefined : today} max={form.start || undefined} value={form.deadline} onChange={set('deadline')} /></label>
        <label>{t.lookingFor}<textarea rows={4} maxLength={600} value={form.message} onChange={set('message')} /></label>
        <label>{t.contact}<input required minLength={3} maxLength={100} value={form.contact} onChange={set('contact')} /></label>
        {error && <p className="message" role="alert">{t.errors[error]}</p>}
        <button type="submit" className="primary" disabled={busy}>{t.save}</button>
      </form>
    </dialog>
  );
}
