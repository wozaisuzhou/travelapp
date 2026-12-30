'use client';

import { useEffect, useRef, useState } from 'react';
import { LANGUAGES } from '../../lib/i18n';
import { youtubeId } from '../../lib/youtube';
import Nickname from './Nickname';

export const KINDS = { sight: '🎡', food: '🍜', hotel: '🏨' };

// 推荐一个地方。area 是默认城市；options 有值时可以另选城市
export default function RecommendDialog({ area, options, initial, lang, user, ready, act, error, onClose }) {
  const t = LANGUAGES[lang].c;
  const ref = useRef(null);
  const [cityKey, setCityKey] = useState(() => options?.find((o) => o.name === area?.name)?.key ?? '');
  const [form, setForm] = useState({ kind: initial?.kind ?? 'sight', name: initial?.name.slice(0, 80) ?? '', note: '', story: '', video: '' });
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const badVideo = form.video.trim() !== '' && !youtubeId(form.video.trim());

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);

  async function submit(e) {
    e.preventDefault();
    const city = options ? options.find((o) => o.key === cityKey) : area;
    if (!city || badVideo) return;
    setBusy(true);
    const ok = await act({ action: 'addPlace', ...form, city: city.name, lng: city.lng, lat: city.lat });
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <dialog ref={ref} className="account wide recommend" onClose={onClose} aria-label={t.recommend}>
      <header>
        <h2>➕ {t.recommend}</h2>
        <button type="button" onClick={onClose} aria-label={LANGUAGES[lang].close}>✕</button>
      </header>
      {!user && <p className="hint">{t.signInToPost}</p>}
      {user && !ready && <Nickname lang={lang} act={act} />}
      {user && ready && (
        <form onSubmit={submit}>
          {options ? (
            <label>
              {t.city}
              <select required value={cityKey} onChange={(e) => setCityKey(e.target.value)}>
                <option value="" disabled>{t.chooseCity}</option>
                {options.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
              </select>
            </label>
          ) : (
            <p>📍 <b>{area.name}</b></p>
          )}
          <label>
            {t.kind}
            <select value={form.kind} onChange={set('kind')}>
              {Object.entries(KINDS).map(([kind, emoji]) => <option key={kind} value={kind}>{emoji} {t.kinds[kind]}</option>)}
            </select>
          </label>
          <label>
            {t.placeName}
            <input required minLength={2} maxLength={80} value={form.name} onChange={set('name')} />
          </label>
          <label>
            {t.why}
            <input maxLength={300} value={form.note} onChange={set('note')} />
          </label>
          <label>
            {t.story}
            <textarea rows={8} maxLength={5000} value={form.story} onChange={set('story')} placeholder={t.storyHint} />
          </label>
          <label>
            {t.videoLink}
            <input inputMode="url" maxLength={200} value={form.video} onChange={set('video')} placeholder="https://youtu.be/…" />
          </label>
          {badVideo && <p className="message">{t.errors.bad_video}</p>}
          <button type="submit" className="primary" disabled={busy || badVideo}>{t.post}</button>
        </form>
      )}
      {error && <p className="message" role="alert">{t.errors[error]}</p>}
    </dialog>
  );
}
