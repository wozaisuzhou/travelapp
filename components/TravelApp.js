'use client';

import { DEFAULT_AVATAR } from '../lib/defaultAvatar';
import { COMMUNITY } from '../lib/features';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { findCity } from '../lib/cities';
import { isShareHash, readShared } from '../lib/share';
import { reverseGeocode, searchPlaces } from '../lib/geocode';
import { customName } from '../lib/tripName';
import { MAX_TRIPS, newId, newTrip } from '../lib/userData';
import { displayName } from '../lib/names';
import { DEFAULT_LANGUAGE, LANGUAGES } from '../lib/i18n';
import CartoonMap from './CartoonMap';
import CommunityPage from './community/CommunityPage';
import Guide from './Guide';
import NextStep from './NextStep';
import Account from './Account';
import AboutLink from './About';
import Feedback from './Feedback';
import AvatarPicker from './AvatarPicker';
import Passport from './Passport';
import SharedTrip from './SharedTrip';
import TripPanel from './TripPanel';
import VideoButton from './VideoButton';
import { useNameBackfill } from './useNameBackfill';
import { useDemo } from './useDemo';
import { useTrip } from './useTrip';
import { useMedia } from './useMedia';
import { useShows } from './useShows';
import { useUserData } from './useUserData';
import { ConfirmHost, askConfirm } from './Confirm';

const LANGUAGE_KEY = 'travel-language-choice'; // 只存用户自己选的
const OLD_LANGUAGE_KEY = 'travel-language'; // 以前没选过也会存 'en'，所以旧值是 'en' 时不算数

// 用户选过的优先；没选过看浏览器的首选语言；都不支持就用英文
function loadLanguage() {
  try {
    const old = localStorage.getItem(OLD_LANGUAGE_KEY);
    const saved = localStorage.getItem(LANGUAGE_KEY) ?? (old === 'en' ? null : old);
    if (Object.hasOwn(LANGUAGES, saved)) return saved;
  } catch {
    // 读不了就按浏览器语言
  }
  const preferred = navigator.language?.split('-')[0].toLowerCase();
  return Object.hasOwn(LANGUAGES, preferred) ? preferred : DEFAULT_LANGUAGE;
}

export default function TravelApp() {
  const account = useUserData();
  const { data, update } = account;
  const { goals, activeTripId } = data;
  const avatar = data.avatar?.none ? null : (data.avatar ?? DEFAULT_AVATAR);
  // 归档的行程不出现在任何选择框里
  const trips = data.trips.filter((t) => !t.archived);
  const archived = data.trips.filter((t) => t.archived);
  const setGoals = (next) =>
    update((d) => ({ ...d, goals: typeof next === 'function' ? next(d.goals) : next }));
  const [lang, setLang] = useState(loadLanguage);
  const t = LANGUAGES[lang];
  useNameBackfill(data, update);
  // 地图标记上的名字跟着界面语言
  const mapGoals = useMemo(() => goals.map((g) => ({ ...g, name: displayName(g, lang) })), [goals, lang]);
  const [guide, setGuide] = useState(null);
  const [tab, setTab] = useState('goals');
  const [highlight, setHighlight] = useState(null);
  // 手机屏幕小，面板默认收起，让地图露出来
  const [collapsed, setCollapsed] = useState(() => window.innerWidth <= 640);

  const updateTrip = (id, change) =>
    update((d) => ({ ...d, trips: d.trips.map((t) => (t.id === id ? { ...t, ...change(t) } : t)) }));
  const trip = useTrip(lang, trips.find((t) => t.id === activeTripId) ?? trips[0], updateTrip);

  const demo = useDemo();
  const media = useMedia();
  const shows = useShows(trip.draw.segments, trip.points, media, lang);
  // 不说的话很多人不知道城市图标能点开
  const [cityHint, setCityHint] = useState(() => {
    try {
      return !localStorage.getItem('travel-city-hint');
    } catch {
      return true;
    }
  });
  function hideCityHint() {
    setCityHint(false);
    try {
      localStorage.setItem('travel-city-hint', '1');
    } catch {
      // 记不住就下次再提示
    }
  }
  const playing = !!(trip.playId || demo.playId || demo.loading);
  // 点分页就停止播放；手机上面板默认收起，点了分页要展开才看得到内容
  function showTab(next) {
    demo.stop();
    setAfter(null);
    setCollapsed(false);
    if (next !== 'trip') trip.stop();
    if (onBoard) closeBoard();
    setTab(next);
  }
  function playDemo() {
    setAfter(null);
    setGuide(null);
    setPicked(null);
    setCollapsed(window.innerWidth <= 640);
    demo.play();
  }

  // 第一次来的人先看到这个网站是做什么的
  const [dismissed, setDismissed] = useState(false);
  const welcome = !dismissed && !playing && goals.length === 0 && data.trips.length === 1 && trip.points.length === 0 && !trip.home;

  // 社区是单独的一页（/community），地图留在后面，返回时不用重新加载
  const pathname = usePathname();
  const onBoard = COMMUNITY && pathname === '/community';
  function openBoard() {
    trip.stop();
    demo.stop();
    setAfter(null);
    window.history.pushState(null, '', '/community');
  }
  function closeBoard() {
    window.history.pushState(null, '', '/');
    setNoticeCheck((n) => n + 1);
  }

  const [after, setAfter] = useState(null); // 'own' | 'demo'：刚放完哪种动画
  const [ask, setAsk] = useState(null); // 要行程页打开的窗口：'legs' | 'share' | 'publish'
  function follow(what) {
    setAfter(null);
    setGuide(null);
    setAsk(what);
    showTab('trip');
  }

  // 社区红点。没有邮件通知，所以登录时、切换分页时和每分钟查一次
  const [notices, setNotices] = useState(0);
  const [noticeCheck, setNoticeCheck] = useState(0);
  useEffect(() => {
    if (!COMMUNITY || !account.user) return setNotices(0);
    let stale = false;
    const check = () =>
      fetch('/api/community?type=notices', { cache: 'no-store' })
        .then((res) => res.json())
        .then((json) => !stale && setNotices(json.count ?? 0))
        .catch(() => {});
    check();
    const timer = setInterval(check, 60_000);
    return () => {
      stale = true;
      clearInterval(timer);
    };
  }, [account.user, tab, noticeCheck]);

  const tripList = {
    trips,
    activeId: activeTripId,
    select: (id) => update((d) => ({ ...d, activeTripId: id })),
    add: () =>
      update((d) => {
        const next = newTrip(d.trips.find((t) => t.id === d.activeTripId)?.home ?? null);
        return { ...d, trips: [...d.trips, next], activeTripId: next.id };
      }),
    rename: (name) => updateTrip(activeTripId, () => ({ name })),
    remove: () => update((d) => withOpenTrip(d.trips.filter((t) => t.id !== d.activeTripId))(d)),
    archived,
    // name 只在行程没起名字时用；visited：把目的地盖上“去过”的章
    archive: (name, visited) => {
      if (visited) stampVisited(trip.stops);
      update((d) => {
        const rest = d.trips.map((t) => (t.id === d.activeTripId ? { ...t, name: customName(t) || name, archived: true } : t));
        return withOpenTrip(rest)(d);
      });
    },
    restore: (id) =>
      update((d) => {
        // 归档时自动补的空行程，恢复后就不需要了
        const blank = (t) => !t.archived && !t.stops.length && !customName(t) && !t.budget;
        const rest = d.trips.filter((t) => !blank(t)).map((t) => (t.id === id ? { ...t, archived: undefined } : t));
        return { ...d, activeTripId: id, trips: rest };
      }),
    destroy: (id) => update((d) => ({ ...d, trips: d.trips.filter((t) => t.id !== id) })),
  };

  // 删掉或归档当前行程后，换到最后一个进行中的；一个都没有就新建
  const withOpenTrip = (list) => (d) => {
    const open = list.filter((t) => !t.archived);
    const next = open.length ? open.at(-1) : newTrip();
    return { ...d, trips: open.length ? list : [...list, next], activeTripId: next.id };
  };

  function stampVisited(stops) {
    const same = (a, b) => Math.abs(a.lng - b.lng) < 0.05 && Math.abs(a.lat - b.lat) < 0.05;
    setGoals((cur) => [
      ...cur.map((g) => (stops.some((s) => same(g, s)) ? { ...g, visited: true } : g)),
      ...stops
        .filter((s) => !cur.some((g) => same(g, s)))
        .map(({ name, names, lng, lat }) => ({ id: newId(), name, names, detail: name, lng, lat, visited: true })),
    ]);
  }
  const formatClock = (hours, km) =>
    `⏱ ${t.clock(hours)} · ${Math.round(km).toLocaleString(t.htmlLang)} km`;

  // 网址里带着别人分享的行程时，先弹出预览。undefined：没有；null：链接无效
  const [shared, setShared] = useState(undefined);
  useEffect(() => {
    async function check() {
      const { hash } = location;
      if (!isShareHash(hash)) return;
      // 读完就从网址里去掉，刷新页面不会再弹一次
      window.history.replaceState(null, '', location.pathname + location.search);
      setShared(await readShared(hash).catch(() => null));
    }
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, []);

  function saveShared() {
    update((d) => ({ ...d, trips: [...d.trips, shared], activeTripId: shared.id }));
    setShared(undefined);
    if (onBoard) closeBoard();
    setGuide(null);
    setCollapsed(false);
    setTab('trip');
  }

  function openTrip() {
    showTab('trip');
    // 第一次打开行程时，默认用当前所在城市出发
    if (!trip.home && !trip.locating) trip.locate();
  }

  function play() {
    demo.stop();
    setAfter(null);
    setTab('trip');
    setGuide(null);
    setPicked(null);
    trip.play();
  }
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [picked, setPicked] = useState(null);
  const [focus, setFocus] = useState(null);
  const [message, setMessage] = useState(null); // [文案 key, 参数]，切换语言时自动翻译
  const [busy, setBusy] = useState(false);
  const [cartoon, setCartoon] = useState(true);

  useEffect(() => {
    if (account.storageFailed) setMessage(['saveFailed']);
  }, [account.storageFailed]);

  useEffect(() => {
    document.documentElement.lang = t.htmlLang;
    document.title = t.title;
  }, [lang, t]);

  function changeLanguage(next) {
    setLang(next);
    try {
      localStorage.setItem(LANGUAGE_KEY, next);
    } catch {
      // 存不了语言偏好不影响使用
    }
    setResults([]); // 旧结果是上一种语言的
  }

  async function search(e) {
    e.preventDefault();
    const text = query.trim();
    if (!text || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const found = await searchPlaces(text, lang, trip.stops.at(-1));
      setResults(found);
      if (!found.length) setMessage(['notFound']);
    } catch {
      setMessage(['searchFailed']);
    } finally {
      setBusy(false);
    }
  }

  async function pick(lng, lat) {
    setPicked({ lng, lat, loading: true });
    let place;
    try {
      place = await reverseGeocode(lng, lat, lang);
    } catch {
      place = { name: null, detail: `${lat.toFixed(3)}, ${lng.toFixed(3)}`, lng, lat };
    }
    // 只有用户没有又点别处时才更新
    setPicked((cur) => (cur && cur.lng === lng && cur.lat === lat ? place : cur));
  }

  function explore({ lng, lat, name, names }) {
    hideCityHint();
    setPicked(null);
    setGuide({ lng, lat, name, names, city: findCity(lng, lat) });
  }

  // visited=true：直接记为去过的地方
  function addGoal(found, visited = false) {
    const place = { ...found, name: found.name ?? t.mystery };
    const existing = goals.find(
      (g) => Math.abs(g.lng - place.lng) < 0.01 && Math.abs(g.lat - place.lat) < 0.01,
    );
    const id = existing?.id ?? newId();
    if (!existing) {
      const { name, names, detail, lng, lat, country } = place;
      setGoals((cur) => [...cur, { id, name, names, detail, lng, lat, country, visited }]);
    } else if (visited && !existing.visited) {
      setGoals((cur) => cur.map((g) => (g.id === id ? { ...g, visited: true } : g)));
    }
    setHighlight({ id });
    setMessage(existing && !(visited && !existing.visited) ? ['exists', place.name] : null);
    setFocus({ lng: place.lng, lat: place.lat });
    setResults([]);
    setPicked(null);
    setQuery('');
  }

  const toggle = (id) => setGoals(goals.map((g) => (g.id === id ? { ...g, visited: !g.visited } : g)));
  const remove = async (id) => {
    const goal = goals.find((g) => g.id === id);
    if (await askConfirm(t.askDelete(displayName(goal, lang)), t.del)) update((d) => ({ ...d, goals: d.goals.filter((g) => g.id !== id) }));
  };
  // 🧳 再点一次是从行程里拿掉，也要先确认
  const toggleItem = async (area, item) => {
    if (trip.hasItem(area, item) && !(await askConfirm(t.askDelete(item.name), t.del))) return;
    trip.toggleItem(area, item);
  };

  return (
    <main>
      <CartoonMap goals={mapGoals} focus={focus} cartoon={cartoon} lang={lang} onPick={pick} onExplore={explore}
        trip={{ avatar, shows: demo.playId ? undefined : shows, legs: demo.playId ? demo.segments : trip.draw.segments, formatClock, playId: trip.playId || demo.playId,
          onLeg: (i) => !demo.playId && trip.setLegIndex(trip.draw.segments[i]?.leg ?? 0), onDone: () => { setAfter(demo.playId ? 'demo' : 'own'); trip.stop(); demo.stop(); } }}
      />

      {/* 主打功能：有路线就一直摆在地图上 */}
      {welcome && !picked && !guide && (
        <section className="welcome" aria-label={t.about.headline}>
          <button className="welcome-close" onClick={() => setDismissed(true)} aria-label={t.close}>✕</button>
          <img className="welcome-logo" src="/brand/trippigeon-mark.svg" alt="" />
          <h1>{t.about.headline}</h1>
          <p>{t.about.intro}</p>
          {/* 两个主按钮并排：动画视频和规划行程；示范和社区在下面 */}
          <div className="pillars">
            <button className="welcome-start" onClick={() => { setDismissed(true); openTrip(); }}>
              <b>🎬 {t.about.start}</b><small>{t.next.videoHint}</small>
            </button>
            <button className="welcome-plan" onClick={() => { setDismissed(true); openTrip(); }}>
              <b>🧳 {t.next.planTrip}</b><small>{t.next.planHint}</small>
            </button>
          </div>
          <nav>
            <button onClick={playDemo}><b>▶ {t.demo}</b></button>
            {COMMUNITY && <button onClick={() => { setDismissed(true); openBoard(); }}><b>🤝 {t.next.social}</b></button>}
          </nav>
        </section>
      )}

      {after === 'demo' && !playing && !picked && (
        <NextStep
          lang={lang} onClose={() => setAfter(null)}
          onStart={() => { setAfter(null); openTrip(); }}
        />
      )}

      {cityHint && !welcome && !guide && !picked && !playing && after !== 'demo' && (
        <div className="city-hint" role="status">
          <span>👆 {t.cityHint}</span>
          <button onClick={hideCityHint} aria-label={t.close}>✕</button>
        </div>
      )}

      <div className="journey-bar">
        {playing ? (
          <button className="journey stop" onClick={() => { trip.stop(); demo.stop(); }}>⏹ {t.stop}</button>
        ) : picked ? null : trip.draw.segments.length > 0 ? (
          <>
            <button className="journey" onClick={play}>▶ {t.play}</button>
            <button className="bar-book" onClick={() => follow('legs')}>🗺 {t.routeBook}{trip.legs.some((leg) => leg.problem) && ' ⚠️'}</button>
            <VideoButton
              key={activeTripId}
              legs={trip.draw.segments}
              name={trips.find((x) => x.id === activeTripId)?.name}
              route={trip.points.map((p) => displayName(p, lang))}
              places={[...trip.points.map((p) => ({ name: displayName(p, lang), lng: p.lng, lat: p.lat })), ...trip.draw.stations]}
              cartoon={cartoon}
              lang={lang}
              avatar={avatar}
              shows={shows}
            />
            <button className="bar-share" onClick={() => follow('share')}>📤 {t.share}</button>
          </>
        ) : !welcome && trip.points.length === 0 && (
          <button className="journey" onClick={playDemo}>▶ {t.demo}</button>
        )}
        {COMMUNITY && !playing && !picked && !welcome && (
          <button className="social" onClick={openBoard}>
            🤝 {t.next.social}{notices > 0 && <span className="badge">{notices}</span>}
          </button>
        )}
      </div>

      <aside className={collapsed ? 'panel collapsed' : 'panel'}>
        <button className="collapse" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed} aria-label={collapsed ? t.expand : t.collapse}>
          {collapsed ? '▲' : '—'}
        </button>
        <nav className="tabs">
          <button aria-pressed={tab === 'goals'} onClick={() => showTab('goals')}>🚩 {t.tabGoals}</button>
          <button aria-pressed={tab === 'trip'} onClick={openTrip}>🧳 {t.tabTrip}</button>
        </nav>

        {tab === 'trip' && (
          <TripPanel
            key={activeTripId}
            trip={{ ...trip, play, ask, clearAsk: () => setAsk(null) }} goals={goals}
            media={media}
            onExplore={(place) => {
              setFocus({ lng: place.lng, lat: place.lat });
              if (window.innerWidth <= 640) setCollapsed(true);
              explore(place);
            }}
            user={account.user}
            onFocus={(place) => setFocus({ lng: place.lng, lat: place.lat })}
            lang={lang}
            tripList={tripList}
          />
        )}

        {tab === 'goals' && (
          <>
        <h1>🧭 {t.heading}</h1>

        <form onSubmit={search}>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.placeholder}
            aria-label={t.searchLabel}
          />
          <button type="submit" disabled={busy}>{busy ? '…' : t.search}</button>
          {(results.length > 0 || message) && (
            <button type="button" onClick={() => { setQuery(''); setResults([]); setMessage(null); }} title={t.close} aria-label={t.close}>✕</button>
          )}
        </form>

        {message && (
          <p className="message" role="status">
            {typeof t[message[0]] === 'function' ? t[message[0]](message[1]) : t[message[0]]}
          </p>
        )}

        {results.length > 0 && (
          <ul className="results">
            {results.map((place) => (
              <li key={`${place.lng},${place.lat},${place.detail}`}>
                <b>{place.name}</b>
                <small>{place.detail}</small>
                <div className="add-as">
                  <button onClick={() => addGoal(place)}>🚩 {t.want}</button>
                  <button onClick={() => addGoal(place, true)}>✅ {t.visit}</button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <Passport
          goals={goals}
          lang={lang}
          highlight={highlight}
          onFocus={(goal) => setFocus({ lng: goal.lng, lat: goal.lat })}
          onToggle={toggle}
          onRemove={remove}
          onExplore={explore}
          onAddToTrip={trip.addStop}
          hasStop={trip.hasStop}
          tripList={tripList}
        />
          </>
        )}
        <div className="panel-links">
          <Feedback lang={lang} email={account.user?.email} />
          <AboutLink lang={lang} />
        </div>
      </aside>

      <ConfirmHost lang={lang} />

      <div className="toolbar">
        <Account account={account} lang={lang} />
        <AvatarPicker avatar={avatar} onChange={(value) => update((d) => ({ ...d, avatar: value ?? { none: true } }))} lang={lang} />
        <select value={lang} onChange={(e) => changeLanguage(e.target.value)} aria-label={t.language}>
          {Object.entries(LANGUAGES).map(([code, { label }]) => (
            <option key={code} value={code}>{label}</option>
          ))}
        </select>
        <button className="mode" onClick={() => setCartoon(!cartoon)} aria-label={cartoon ? t.realMap : t.cartoonMap}>
          {cartoon ? '🌍' : '🎨'} <span className="wide">{cartoon ? t.realMap : t.cartoonMap}</span>
        </button>
      </div>

      {onBoard && (
        <CommunityPage
          lang={lang} user={account.user} trips={trips} goals={goals}
          hasItem={trip.hasItem} onToggleItem={toggleItem} tripList={tripList}
          // 复用分享链接的预览窗口，确认后存成自己的行程
          onPreview={(plan) => setShared({ ...plan, id: newId(), home: null, roundTrip: false })}
          onSeen={() => setNoticeCheck((n) => n + 1)} onBack={closeBoard}
        />
      )}

      {shared !== undefined && (
        <SharedTrip trip={shared} lang={lang} full={trips.length >= MAX_TRIPS} onSave={saveShared} onClose={() => setShared(undefined)} />
      )}

      {guide && (
        <Guide
          key={`${guide.lng},${guide.lat}`}
          place={guide}
          lang={lang}
          user={account.user}
          onClose={() => setGuide(null)}
          onAddPlace={addGoal}
          onAddToTrip={trip.addStop}
          hasStop={trip.hasStop}
          tripList={tripList}
          hasItem={trip.hasItem}
          itemsAt={trip.itemsAt}
          onToggleItem={toggleItem}
        />
      )}

      {picked && (
        <div className="picked">
          <b>📍 {picked.loading ? t.loading : picked.name ? displayName(picked, lang) : t.mystery}</b>
          <button disabled={picked.loading} onClick={() => addGoal(picked)}>{t.setGoal}</button>
          <button disabled={picked.loading} onClick={() => addGoal(picked, true)}>✅ {t.visit}</button>
          <button disabled={picked.loading} onClick={() => explore(picked)}>{t.explore}</button>
          <button onClick={() => setPicked(null)}>{t.cancel}</button>
        </div>
      )}
    </main>
  );
}
