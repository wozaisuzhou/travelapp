'use client';

import { useState } from 'react';
import { LANGUAGES } from '../lib/i18n';
import RecommendDialog, { KINDS } from './community/RecommendDialog';
import { useCommunity } from './community/useCommunity';

const MAX_PER_STOP = 40; // 和 lib/userData.js 里一站最多的条目数一致

// 这座城市里我要去的地方：从下面挑的和自己填的都在这里。📣 才会公开推荐给别人
export default function MyList({ area, lang, user, items, links, hasItem, onToggleItem, onShared }) {
  const t = LANGUAGES[lang];
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ kind: 'sight', name: '' });
  const [recommending, setRecommending] = useState(null);
  const { data, error, act } = useCommunity(`/api/community?${new URLSearchParams({ lng: area.lng, lat: area.lat })}`, user);

  function submit(e) {
    e.preventDefault();
    const item = { kind: form.kind, name: form.name.trim() };
    if (item.name.length < 2) return;
    if (!hasItem(area, item)) onToggleItem(area, item);
    setForm({ ...form, name: '' });
    setAdding(false);
  }

  return (
    <div className="my-list">
      <h3>🧳 {t.my.title} ({items.length})</h3>
      {items.length === 0 && <p className="hint">{t.my.empty}</p>}
      <ul>
        {items.map((item) => (
          <li key={`${item.kind}:${item.name}`}>
            <span className="what">{KINDS[item.kind]} {item.name}</span>
            {links(item)}
            <button onClick={() => setRecommending(item)} title={t.my.recommend} aria-label={`${t.my.recommend}: ${item.name}`}>📣</button>
            <button onClick={() => onToggleItem(area, item)} title={t.remove(item.name)} aria-label={t.remove(item.name)}>✕</button>
          </li>
        ))}
      </ul>

      {adding ? (
        <form onSubmit={submit}>
          <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} aria-label={t.c.kind}>
            {Object.entries(KINDS).map(([kind, emoji]) => <option key={kind} value={kind}>{emoji} {t.c.kinds[kind]}</option>)}
          </select>
          <input autoFocus required minLength={2} maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t.c.placeName} aria-label={t.c.placeName} />
          {items.length >= MAX_PER_STOP && <p className="message">{t.my.full}</p>}
          <div>
            <button type="submit" disabled={items.length >= MAX_PER_STOP}>{t.my.save}</button>
            <button type="button" onClick={() => setAdding(false)}>{t.cancel}</button>
          </div>
        </form>
      ) : (
        <button className="more" onClick={() => setAdding(true)}>＋ {t.my.add}</button>
      )}

      {recommending && (
        <RecommendDialog
          area={area} initial={recommending} lang={lang} user={user} ready={!!data?.nickname} act={act} error={error}
          onClose={() => {
            setRecommending(null);
            onShared();
          }}
        />
      )}
    </div>
  );
}
