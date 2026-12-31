'use client';

import { COMMUNITY } from '../lib/features';
import { useState } from 'react';
import { LANGUAGES } from '../lib/i18n';
import { searchNear } from '../lib/geocode';
import RecommendDialog, { KINDS } from './community/RecommendDialog';
import { useCommunity } from './community/useCommunity';

const MAX_PER_STOP = 40; // 和 lib/userData.js 里一站最多的条目数一致
const EMPTY = { kind: 'sight', name: '', spot: null }; // spot：搜到的地址和坐标

// 这座城市里我要去的地方：从下面挑的和自己填的都在这里。📣 才会公开推荐给别人
export default function MyList({ area, lang, user, items, links, hasItem, onToggleItem, onShared }) {
  const t = LANGUAGES[lang];
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [search, setSearch] = useState({ status: '', results: [] });
  const [recommending, setRecommending] = useState(null);
  const { data, error, act } = useCommunity(`/api/community?${new URLSearchParams({ lng: area.lng, lat: area.lat })}`, user);

  function submit(e) {
    e.preventDefault();
    const item = { kind: form.kind, name: form.name.trim(), ...form.spot };
    if (item.name.length < 2) return;
    if (!hasItem(area, item)) onToggleItem(area, item);
    close();
  }

  function close() {
    setForm({ ...EMPTY, kind: form.kind });
    setSearch({ status: '', results: [] });
    setAdding(false);
  }

  // 地图服务不允许边打字边查，所以点按钮或回车才搜
  async function find() {
    const text = form.name.trim();
    if (text.length < 2 || search.status === 'busy') return;
    setSearch({ status: 'busy', results: [] });
    try {
      const results = await searchNear(text, area, lang);
      setSearch({ status: results.length ? '' : 'none', results });
    } catch {
      setSearch({ status: 'failed', results: [] });
    }
  }

  function choose({ name, detail, lng, lat }) {
    setForm((f) => ({ ...f, name: name.slice(0, 80), spot: { address: detail, lng, lat } }));
    setSearch({ status: '', results: [] });
  }

  return (
    <div className="my-list">
      <h3>🧳 {t.my.title} ({items.length})</h3>
      {items.length === 0 && <p className="hint">{t.my.empty}</p>}
      <ul>
        {items.map((item) => (
          <li key={`${item.kind}:${item.name}`}>
            <span className="what">{KINDS[item.kind]} {item.name}{item.address && <small>{item.address}</small>}</span>
            {links(item)}
            {COMMUNITY && <button onClick={() => setRecommending(item)} title={t.my.recommend} aria-label={`${t.my.recommend}: ${item.name}`}>📣</button>}
            <button onClick={() => onToggleItem(area, item)} title={t.remove(item.name)} aria-label={t.remove(item.name)}>✕</button>
          </li>
        ))}
      </ul>

      {adding ? (
        <form onSubmit={submit}>
          <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} aria-label={t.c.kind}>
            {Object.entries(KINDS).map(([kind, emoji]) => <option key={kind} value={kind}>{emoji} {t.c.kinds[kind]}</option>)}
          </select>
          <div className="find">
            <input
              autoFocus required minLength={2} maxLength={80} value={form.name} placeholder={t.my.nameOrAddress} aria-label={t.my.nameOrAddress}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              // 还没选地址时回车是搜索，选好后回车直接添加
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || form.spot || e.nativeEvent.isComposing) return;
                e.preventDefault();
                find();
              }}
            />
            <button type="button" onClick={find} disabled={search.status === 'busy'} title={t.search} aria-label={t.search}>
              {search.status === 'busy' ? '…' : '🔍'}
            </button>
            {(search.results.length > 0 || search.status === 'none' || search.status === 'failed') && (
              <button type="button" onClick={() => setSearch({ status: '', results: [] })} title={t.close} aria-label={t.close}>✕</button>
            )}
          </div>
          {search.results.length > 0 && (
            <ul className="found">
              {search.results.map((found) => (
                <li key={`${found.lng},${found.lat}`}>
                  <button type="button" onClick={() => choose(found)}>
                    <b>{found.name}</b>
                    <small>{found.detail}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {search.status === 'none' && <p className="hint">{t.my.noPlace}</p>}
          {search.status === 'failed' && <p className="message">{t.searchFailed}</p>}
          {form.spot && (
            <p className="picked-address">
              📍 {form.spot.address}
              <button type="button" onClick={() => setForm({ ...form, spot: null })} aria-label={t.del}>✕</button>
            </p>
          )}
          {items.length >= MAX_PER_STOP && <p className="message">{t.my.full}</p>}
          <div>
            <button type="submit" disabled={items.length >= MAX_PER_STOP}>{t.my.save}</button>
            <button type="button" onClick={close}>{t.cancel}</button>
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
