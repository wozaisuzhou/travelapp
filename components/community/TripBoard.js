'use client';

import { useState } from 'react';
import { LANGUAGES } from '../../lib/i18n';
import { VEHICLES } from '../../lib/vehicles';
import { placeName } from '../useTrip';
import EditPost from './EditPost';
import Shell from './Shell';
import Nickname from './Nickname';
import { PublishForm } from './PublishTrip';
import Translatable from './Translatable';
import { useCommunity } from './useCommunity';
import { askConfirm } from '../Confirm';

function JoinForm({ post, lang, act }) {
  const t = LANGUAGES[lang].c;
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [adult, setAdult] = useState(false);
  return (
    <form onSubmit={(e) => { e.preventDefault(); act({ action: 'join', id: post.id, message, contact, adult }); }}>
      <input maxLength={300} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t.aboutYou} aria-label={t.aboutYou} />
      <input required minLength={3} maxLength={100} value={contact} onChange={(e) => setContact(e.target.value)} placeholder={t.contact} aria-label={t.contact} />
      <label><input type="checkbox" required checked={adult} onChange={(e) => setAdult(e.target.checked)} /> {t.adult}</label>
      <p className="hint">{t.safety}</p>
      <button type="submit">{t.join}</button>
    </form>
  );
}

// 发起人改了什么
function Changes({ post, lang, act }) {
  const t = LANGUAGES[lang].c;
  const route = ({ stops, mode }) => `${VEHICLES[mode].emoji} ${stops.map((s) => placeName(s, lang)).join(' → ')}`;
  const show = (change, value) => (change.field === 'route' ? route(value) : value || '—');
  return (
    <div className="changes" role="status">
      <b>⚠️ {t.changed}</b>
      <ul>
        {post.changes.map((change) => (
          <li key={change.field}>
            {t.fields[change.field]}
            {change.from !== undefined && `：${show(change, change.from)} ⇒ ${show(change, change.to)}`}
          </li>
        ))}
      </ul>
      <button onClick={() => act({ action: 'seen', id: post.id, at: post.changedAt })}>{t.gotIt}</button>
    </div>
  );
}

function Post({ post, lang, user, ready, act, onPreview, onEdit }) {
  const all = LANGUAGES[lang];
  const t = all.c;
  const [joining, setJoining] = useState(false);
  const [link, setLink] = useState(null); // { url, copied }
  async function share() {
    const url = `${window.location.origin}/community?post=${post.id}`;
    const copied = await navigator.clipboard?.writeText(url).then(() => true, () => false);
    setLink({ url, copied });
  }
  const { trip } = post;
  const full = post.needed > 0 && post.members >= post.needed;
  const closed = full || post.past; // 不再接受新的申请

  return (
    <li>
      <b>{VEHICLES[trip.mode].emoji} {post.title}</b>
      <small>{post.by}{post.start && ` · 📅 ${post.start}`} · 👥 {post.members}{post.needed > 0 && ` / ${post.needed}`}</small>
      {closed
        ? <small className="closed">🔒 {full ? t.full : t.closed}</small>
        : post.deadline && <small>⏳ {t.deadline}: {post.deadline}</small>}
      <p>{trip.stops.map((stop) => placeName(stop, lang)).join(' → ')}</p>
      <Translatable lang={lang} parts={[{ text: post.message }]} />
      {post.changes && <Changes post={post} lang={lang} act={act} />}
      <div className="actions">
        {post.mine && <button onClick={() => onEdit(post.id)} title={t.editPost} aria-label={t.editPost}>✏️</button>}
        <button onClick={() => onPreview(trip)}>👀 {t.viewTrip}</button>
        <button onClick={share} title={all.copyLink} aria-label={all.copyLink}>🔗</button>
        {user && !post.mine && !post.joined && !closed && <button aria-expanded={joining} onClick={() => setJoining(!joining)}>🙋 {t.join}</button>}
        {post.mine
          ? <button onClick={async () => (await askConfirm(t.confirmRemove, all.del)) && act({ action: 'remove', type: 'post', id: post.id })} aria-label={all.remove(post.title)}>🗑</button>
          : user && <button onClick={async () => (await askConfirm(t.confirmReport, t.report)) && act({ action: 'report', type: 'post', id: post.id })} title={t.report} aria-label={t.report}>⚑</button>}
      </div>

      {link && (
        <p role="status">{link.copied ? all.copied : <input readOnly value={link.url} aria-label={all.copyLink} onFocus={(e) => e.target.select()} />}</p>
      )}

      {post.joined && (
        <div className="status">
          <p>{t.status[post.joined]}</p>
          {post.contact && <p>📮 {post.contact}</p>}
          <button onClick={async () => (await askConfirm(all.askWithdraw, t.withdraw)) && act({ action: 'leave', id: post.id })}>{t.withdraw}</button>
        </div>
      )}
      {joining && !post.joined && !closed && user && (ready ? <JoinForm post={post} lang={lang} act={act} /> : <Nickname lang={lang} act={act} />)}

      {post.requests?.map((request) => (
        <div className="status" key={request.user}>
          <Translatable lang={lang} parts={[{ text: request.message || ' ', label: request.by }]} />
          {request.status === 'pending' ? (
            <div className="actions">
              <button disabled={full} onClick={() => act({ action: 'respond', id: post.id, user: request.user, accept: true })}>✅ {t.accept}</button>
              <button onClick={() => act({ action: 'respond', id: post.id, user: request.user, accept: false })}>✕ {t.decline}</button>
            </div>
          ) : (
            <p>{t.status[request.status]}{request.contact && ` · 📮 ${request.contact}`}</p>
          )}
        </div>
      ))}
    </li>
  );
}

// 在弹窗里选一个自己的行程发布
function Publish({ trips, lang, user, onPublished }) {
  const all = LANGUAGES[lang];
  const t = all.c;
  const ready = trips.map((trip, i) => ({ trip, label: trip.name || all.tripName(i + 1) })).filter((x) => x.trip.stops.length);
  const [id, setId] = useState(ready[0]?.trip.id);
  const chosen = ready.find((x) => x.trip.id === id) ?? ready[0];
  if (!chosen) return <p className="hint">{t.noOwnTrip}</p>;

  return (
    <div className="publish-box">
      <label>
        {t.whichTrip}
        <select value={chosen.trip.id} onChange={(e) => setId(e.target.value)}>
          {ready.map(({ trip, label }) => (
            <option key={trip.id} value={trip.id}>{label}: {trip.stops.map((s) => placeName(s, lang)).join(' → ')}</option>
          ))}
        </select>
      </label>
      <PublishForm key={chosen.trip.id} trip={chosen.trip} title={chosen.label} lang={lang} user={user} onPublished={onPublished} />
    </div>
  );
}

// 结伴大窗口：搜索、排序、分页、我发布的、我申请的、发布新行程
export default function TripBoard({ inline, only, lang, user, trips, onPreview, onClose }) {
  const all = LANGUAGES[lang];
  const t = all.c;
  const [query, setQuery] = useState({ q: '', view: 'all', sort: 'new', page: 0 });
  const [text, setText] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState(null);
  const url = `/api/community?${new URLSearchParams({ type: 'trips', ...query, ...(only && { id: only }), v: version })}`;
  const { data, error, act } = useCommunity(url, user);
  const change = (next) => setQuery((old) => ({ ...old, page: 0, ...next }));

  const edited = data?.posts.find((p) => p.id === editing);

  // 编辑窗口放在外面，关掉它时不会把这个窗口一起关掉
  return (
    <>
    <Shell inline={inline} title={`🤝 ${t.companions}`} label={t.companions} closeLabel={all.close} onClose={onClose}>
      <div className="community">
        <p className="intro">{t.tripsIntro}</p>
        {!user && <p className="hint">{t.signInToPost}</p>}

        {user && (
          <>
            <button className="recommend-open" aria-expanded={publishing} onClick={() => setPublishing(!publishing)}>📣 {t.findCompanions}</button>
            {publishing && (
              <Publish trips={trips} lang={lang} user={user} onPublished={() => { setVersion((n) => n + 1); change({ view: 'mine', sort: 'new' }); }} />
            )}
            <div className="views">
              {['all', 'mine', 'joined'].map((view) => (
                <button key={view} aria-pressed={query.view === view} onClick={() => change({ view })}>
                  {t.views[view]}
                  {view === 'mine' && data?.pending > 0 && <span className="badge">{data.pending}</span>}
                  {view === 'joined' && data?.unseen > 0 && <span className="badge">{data.unseen}</span>}
                </button>
              ))}
            </div>
          </>
        )}

        <form className="search" onSubmit={(e) => { e.preventDefault(); change({ q: text }); }}>
          <input type="search" maxLength={40} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.searchTrips} aria-label={t.searchTrips} />
          <button type="submit">🔍</button>
          <select value={query.sort} onChange={(e) => change({ sort: e.target.value })} aria-label={t.sortBy}>
            {['new', 'soon', 'popular'].map((sort) => <option key={sort} value={sort}>{t.sorts[sort]}</option>)}
          </select>
        </form>

        {error && <p className="message" role="alert">{t.errors[error]}</p>}
        {!data && !error && <p className="hint">{all.loading}</p>}
        {data?.posts.length === 0 && <p className="hint">{query.q || query.view !== 'all' ? t.noMatch : t.noTrips}</p>}
        <ul className="cards">
          {data?.posts.map((post) => (
            <Post key={post.id} post={post} lang={lang} user={user} ready={!!data.nickname} act={act} onPreview={onPreview} onEdit={setEditing} />
          ))}
        </ul>

        {data?.pages > 1 && (
          <div className="pager">
            <button disabled={data.page === 0} onClick={() => setQuery({ ...query, page: data.page - 1 })} aria-label={t.prev}>←</button>
            <span>{data.page + 1} / {data.pages} · {data.total}</span>
            <button disabled={data.page + 1 >= data.pages} onClick={() => setQuery({ ...query, page: data.page + 1 })} aria-label={t.next}>→</button>
          </div>
        )}
      </div>
    </Shell>
    {edited && <EditPost post={edited} trips={trips} lang={lang} act={act} error={error} onClose={() => setEditing(null)} />}
    </>
  );
}
