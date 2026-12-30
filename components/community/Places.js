'use client';

import { useState } from 'react';
import TripTarget from '../TripTarget';
import { LANGUAGES } from '../../lib/i18n';
import { placeName } from '../useTrip';
import VideoDialog from '../VideoDialog';
import Nickname from './Nickname';
import RecommendDialog, { KINDS } from './RecommendDialog';
import Shell from './Shell';
import StoryDialog from './StoryDialog';
import TipsDialog from './TipsDialog';
import Translatable from './Translatable';
import { useCommunity } from './useCommunity';
import { askConfirm } from '../Confirm';

function Place({ place, lang, user, act, onVideo, onRead, onTips, inTrip, onTrip }) {
  const all = LANGUAGES[lang];
  const t = all.c;
  const city = placeName({ ...place, name: place.city }, lang);
  const report = async (type, id) => (await askConfirm(t.confirmReport, t.report)) && act({ action: 'report', type, id });
  const remove = async (type, id) => (await askConfirm(t.confirmRemove, all.del)) && act({ action: 'remove', type, id });

  return (
    <li>
      <b>{KINDS[place.kind]} {place.name}</b>
      <small>{city} · {place.by}</small>
      <Translatable lang={lang} parts={[{ text: place.note }]} />
      {(place.story || place.video) && (
        <button className="read" onClick={() => onRead(place)}>
          📖 {t.readMore}{place.video && ' · 📺'}
        </button>
      )}
      <div className="actions">
        <button aria-pressed={place.voted} disabled={!user} onClick={() => act({ action: 'vote', id: place.id })} title={t.agree} aria-label={`${t.agree}: ${place.name}`}>
          👍 {place.votes}
        </button>
        <button aria-haspopup="dialog" onClick={() => onTips(place.id)} title={t.tips} aria-label={`${t.tips}: ${place.name}`}>💬 {place.tips.length}</button>
        <button onClick={() => onVideo({ title: place.name, query: `${place.name} ${city} ${all.videoQuery}` })} aria-label={`${all.watch}: ${place.name}`}>🎬</button>
        <button aria-pressed={inTrip} onClick={onTrip} title={all.addToTrip} aria-label={`${all.addToTrip}: ${place.name}`}>🧳</button>
        {user && (place.mine
          ? <button onClick={() => remove('place', place.id)} aria-label={all.remove(place.name)}>🗑</button>
          : <button onClick={() => report('place', place.id)} title={t.report} aria-label={t.report}>⚑</button>)}
      </div>
    </li>
  );
}

const placesUrl = (area, extra) =>
  `/api/community?${new URLSearchParams({ ...(area && { lng: area.lng, lat: area.lat }), ...extra })}`;

// 全部推荐的大窗口：搜索、分类、排序、分页
export function PlacesBoard({ inline, area, options, initialSearch, lang, user, hasItem, onToggleItem, tripList, onClose }) {
  const all = LANGUAGES[lang];
  const t = all.c;
  const [cityKey, setCityKey] = useState(() => options?.find((o) => o.name === area?.name)?.key ?? '');
  const [query, setQuery] = useState({ q: initialSearch, kind: '', sort: 'popular', page: 0 });
  const [text, setText] = useState(initialSearch);
  const [video, setVideo] = useState(null);
  const [writing, setWriting] = useState(false);
  const [reading, setReading] = useState(null);
  const [tipsFor, setTipsFor] = useState(null); // 正在看哪个推荐的心得
  const city = options ? options.find((o) => o.key === cityKey) ?? null : area;
  const { data, error, act } = useCommunity(placesUrl(city, query), user);
  const ready = !!data?.nickname;
  const discussed = data?.places.find((p) => p.id === tipsFor);
  const change = (next) => setQuery((old) => ({ ...old, page: 0, ...next }));

  // 其他弹窗放在外面，关掉它们时不会把这个窗口一起关掉
  return (
    <>
      <Shell inline={inline} title={`⭐ ${t.places}${!options && area ? ` · ${area.name}` : ''}`} label={t.places} closeLabel={all.close} onClose={onClose}>
        <div className="community">
          <p className="intro">{t.placesIntro}</p>
          <TripTarget list={tripList} lang={lang} />
          <button className="recommend-open" onClick={() => setWriting(true)}>➕ {t.recommend}</button>
          <form className="search" onSubmit={(e) => { e.preventDefault(); change({ q: text }); }}>
            <input type="search" maxLength={40} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.searchPlaces} aria-label={t.searchPlaces} />
            <button type="submit">🔍</button>
            {options && (
              <select value={cityKey} onChange={(e) => { setCityKey(e.target.value); change({}); }} aria-label={t.city}>
                <option value="">{t.allCities}</option>
                {options.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
              </select>
            )}
            <select value={query.kind} onChange={(e) => change({ kind: e.target.value })} aria-label={t.kind}>
              <option value="">{t.allKinds}</option>
              {Object.entries(KINDS).map(([kind, emoji]) => <option key={kind} value={kind}>{emoji} {t.kinds[kind]}</option>)}
            </select>
            <select value={query.sort} onChange={(e) => change({ sort: e.target.value })} aria-label={t.sortBy}>
              <option value="popular">{t.sorts.popular}</option>
              <option value="new">{t.sorts.new}</option>
            </select>
          </form>

          {error && !writing && <p className="message" role="alert">{t.errors[error]}</p>}
          {!data && !error && <p className="hint">{all.loading}</p>}
          {data?.places.length === 0 && <p className="hint">{query.q || query.kind ? t.noMatch : t.noPlaces}</p>}
          <ul className="cards">
            {data?.places.map((place) => {
              const where = { name: place.city, lng: place.lng, lat: place.lat };
              const item = { kind: place.kind, name: place.name };
              return (
                <Place
                  key={place.id} place={place} lang={lang} user={user} act={act} onVideo={setVideo} onRead={setReading} onTips={setTipsFor}
                  inTrip={hasItem(where, item)} onTrip={() => onToggleItem(where, item)}
                />
              );
            })}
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
      {writing && (
        <RecommendDialog
          area={city} options={options} lang={lang} user={user} ready={ready} act={act} error={error}
          onClose={() => setWriting(false)}
        />
      )}
      {reading && (
        <StoryDialog
          place={reading} city={placeName({ ...reading, name: reading.city }, lang)} lang={lang}
          onClose={() => setReading(null)}
        />
      )}
      {discussed && (
        <TipsDialog
          place={discussed} city={placeName({ ...discussed, name: discussed.city }, lang)} lang={lang}
          user={user} ready={ready} act={act} error={error} onClose={() => setTipsFor(null)}
        />
      )}
      {video && <VideoDialog {...video} lang={lang} onClose={() => setVideo(null)} />}
    </>
  );
}

// 面板和城市指南里只放最热门的 3 条，完整列表在大窗口里
export default function Places({ area, options, lang, user, hasItem, onToggleItem, tripList, title }) {
  const t = LANGUAGES[lang].c;
  const [version, setVersion] = useState(0);
  const [board, setBoard] = useState(null); // 打开时记录初始搜索词
  const [writing, setWriting] = useState(false);
  const { data, error, act } = useCommunity(placesUrl(area, { v: version }), user);

  return (
    <div className="community">
      {/* 城市指南里把“写推荐”缩成标题旁的小按钮 */}
      {title && (
        <div className="list-head">
          <h3>{title}</h3>
          <button onClick={() => setWriting(true)}>➕ {LANGUAGES[lang].my.write}</button>
        </div>
      )}
      {data?.places.length === 0 && <p className="hint">{t.noPlaces}</p>}
      <ul className="top">
        {data?.places.slice(0, 3).map((place) => (
          <li key={place.id}>
            <button className="name" onClick={() => setBoard(place.name)}>{KINDS[place.kind]} {place.name}</button>
            <button aria-pressed={place.voted} disabled={!user} onClick={() => act({ action: 'vote', id: place.id })} aria-label={`${t.agree}: ${place.name}`}>
              👍 {place.votes}
            </button>
          </li>
        ))}
      </ul>
      {data?.total > 0 && <button className="view-all" aria-haspopup="dialog" onClick={() => setBoard('')}>{t.viewAll.replace('{n}', data.total)} ↗</button>}
      {!title && <button className="recommend-open" onClick={() => setWriting(true)}>➕ {t.recommend}</button>}
      {error && !writing && <p className="message" role="alert">{t.errors[error]}</p>}
      {writing && (
        <RecommendDialog
          area={area} options={options} lang={lang} user={user} ready={!!data?.nickname} act={act} error={error}
          onClose={() => setWriting(false)}
        />
      )}
      {board !== null && (
        <PlacesBoard
          area={area} options={options} initialSearch={board} lang={lang} user={user} hasItem={hasItem} onToggleItem={onToggleItem} tripList={tripList}
          onClose={() => {
            setBoard(null);
            setVersion((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}
