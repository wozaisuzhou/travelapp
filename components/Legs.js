'use client';

import tzlookup from '@photostructure/tz-lookup';
import { Fragment, useEffect, useRef, useState } from 'react';
import { airportsNear, loadAirports, LONG_HAUL_KM } from '../lib/airports';
import { hasAffiliate, hotelLinks, legLinks } from '../lib/booking';
import { findCity } from '../lib/cities';
import { LANGUAGES } from '../lib/i18n';
import { findTerminals } from '../lib/nearby';
import { distanceKm, MAIN_STATIONS, routeLeg } from '../lib/routes';
import { planStays } from '../lib/stays';
import { MODES } from '../lib/userData';
import Faster from './Faster';
import Ticket from './Ticket';
import { VEHICLES } from '../lib/vehicles';
import { cityKey } from './useDrawLegs';
import { placeName } from './useTrip';

// 火车站或码头。查地图数据要排队，查到一个显示一个
function Terminals({ place, mode, end, lang }) {
  const t = LANGUAGES[lang];
  const [state, setState] = useState({ status: 'loading' });
  const { lng, lat } = place;

  useEffect(() => {
    let stale = false;
    setState({ status: 'loading' });
    const main = mode === 'train' ? MAIN_STATIONS[findCity(lng, lat)?.id] : undefined;
    findTerminals(lng, lat, mode, lang, main).then(
      (names) => !stale && setState({ status: 'done', names }),
      () => !stale && setState({ status: 'error' }),
    );
    return () => {
      stale = true;
    };
  }, [lng, lat, mode, lang]);

  return (
    <p>
      {mode === 'train' ? '🚉' : '⚓'} {end ? t.arriveAt : t.departFrom}：
      {state.status === 'loading' ? '…'
        : state.status === 'error' ? t.lookupFailed
        : state.names.join(' / ') || (mode === 'train' ? t.noStation : t.noPort)}
    </p>
  );
}

// 这一段还能怎么走：逐个试，只列走得通的
function Choices({ from, to, failed, current, onChoose, lang }) {
  const t = LANGUAGES[lang];
  const [found, setFound] = useState({});
  const [checking, setChecking] = useState(true);
  const key = `${from.lng},${from.lat},${to.lng},${to.lat},${failed}`;

  useEffect(() => {
    let stale = false;
    setFound({});
    setChecking(true);
    Promise.all(
      MODES.filter((mode) => mode !== failed).map((mode) =>
        routeLeg([from.lng, from.lat], [to.lng, to.lat], mode).then(
          (leg) => !stale && setFound((old) => ({ ...old, [mode]: leg })),
          () => {}, // 走不通的不列出来
        ),
      ),
    ).then(() => !stale && setChecking(false));
    return () => {
      stale = true;
    };
  }, [key]);

  return (
    <div className="choices">
      <span>{t.otherWays}</span>
      {MODES.filter((mode) => found[mode]).map((mode) => (
        <button key={mode} aria-pressed={current === mode} onClick={() => onChoose(mode)}>
          {VEHICLES[mode].emoji} {t[mode]} <small>{mode === 'plane' && `${t.faster.inAir} `}{t.duration(found[mode].hours)}</small>
        </button>
      ))}
      {checking && <span aria-label={t.loading}>…</span>}
    </div>
  );
}

const legDates = ({ legs, stops, returnDate }) => legs.map((_, i) => (i < stops.length ? stops[i].date : returnDate) ?? '');
const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
const legTimes = ({ legs, stops, returnTime }) => legs.map((leg, i) => (leg.mode !== 'car' && (i < stops.length ? stops[i].time : returnTime)) || '');
const legTickets = ({ legs, stops, returnTicket }) =>
  legs.map((leg, i) => (leg.mode !== 'car' && (i < stops.length ? stops[i].ticket : returnTicket)) || {});

const LONG_DRIVE = 10;
const DRIVE_PER_DAY = 9;

// 转机：两段飞行（知道在哪转就分开算），再加 2～8 小时等待
function withLayover(leg, ticket, from, to) {
  // 长途开车要过夜：每天开 9 小时，中间每晚多 15 小时。两人轮换时最快不用停
  if (leg.mode === 'car' && leg.hours > LONG_DRIVE) {
    const nights = Math.ceil(leg.hours / DRIVE_PER_DAY) - 1;
    return { ...leg, max: leg.hours + nights * 15 };
  }
  if (leg.mode !== 'plane' || !ticket.connect) return leg;
  const fly = (a, b) => distanceKm([a.lng, a.lat], [b.lng, b.lat]) / 800 + 0.5;
  const air = ticket.via ? fly(from, ticket.via) + fly(ticket.via, to) : leg.hours;
  return { ...leg, min: air + 2, max: air + 8 };
}

const stayPlan = (props) =>
  planStays({
    stops: props.stops, dates: legDates(props), times: legTimes(props), tickets: legTickets(props), today: today(),
    legs: props.legs.map((leg, i) => {
      const timed = withLayover(leg, legTickets(props)[i], props.points[i], props.points[i + 1]);
      const extra = props.access?.[i] ?? 0;
      return { ...timed, hours: timed.hours + extra, min: (timed.min ?? timed.hours) + extra, max: (timed.max ?? timed.hours) + extra };
    }),
    zones: props.points.map((p) => tzlookup(p.lat, p.lng)),
  });
// 订票网站认英文地名
const englishName = (p) => findCity(p.lng, p.lat)?.name.en ?? p.names?.en ?? p.name;

const Links = ({ list, label }) => (
  <p className="book">
    <span>{label}</span>
    {list.map((item) => (
      <a key={item.name} href={item.url} target="_blank" rel="noopener sponsored">{item.name} ↗</a>
    ))}
  </p>
);

// 一站能待多久、有什么问题、订房链接
function Stay({ stay, lang }) {
  const t = LANGUAGES[lang];
  const { stop, arrive, leave, nights, fewest, open, problems } = stay;
  const day = (date) => new Date(date).toLocaleDateString(t.htmlLang, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return (
    <li className="stay">
      <b>
        🛏 {placeName(stop, lang)}
        {nights !== null && nights >= 0 && `：${t.stay.nights(nights, fewest)}`}
      </b>
      {arrive && <small>{day(arrive)}{leave ? ` – ${day(leave)}` : ''}</small>}
      {open && <small>{t.stay.open}</small>}
      {problems.map((p) => (
        <p key={p.type} className="message">⚠️ {p.type === 'rushed' ? t.stay.rushed(p.sights, p.days) : t.stay[p.type]}</p>
      ))}
      {nights !== 0 && <Links label={t.stay.bookHotel} list={hotelLinks({ city: englishName(stop), checkin: arrive, checkout: leave })} />}
    </li>
  );
}

// 行程页只放一个按钮，详情在窗口里看。机场、车站等到打开时才查
export default function Legs(latest) {
  const t = LANGUAGES[latest.lang];
  const [open, setOpen] = useState(false);
  // 换交通方式时路线要重算，期间沿用上一次的结果，打开着的窗口才不会关掉
  const last = useRef(null);
  if (latest.legs.length) last.current = latest;
  const { autoOpen, onOpened } = latest;
  useEffect(() => {
    if (!autoOpen) return;
    setOpen(true);
    onOpened();
  }, [autoOpen]);
  const props = last.current && { ...last.current, lang: latest.lang };
  // 有走不通的段，或日期安排有问题，按钮上提醒一下
  if (!props) return null;
  const plan = stayPlan(props);
  const problem = props.legs.some((leg) => leg.problem) || plan.past || plan.stays.some((s) => s.problems.length);
  return (
    <>
      <button className="legs-open" onClick={() => setOpen(true)}>
        🗺 {t.legDetails}{problem && ' ⚠️'}
      </button>
      {open && <LegsDialog {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

// 出发前的分段详情：起终点、距离、时间、日期和机场 / 车站 / 码头（以后查票用）
function LegsDialog({ onClose, legs, points, stops, returnDate, returnTime, returnTicket, returnMode, onDate, onTime, onTicket, picked, onAirport, access, onMode, costOf, money, lang }) {
  const t = LANGUAGES[lang];
  const [airports, setAirports] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);
  const flying = legs.some((leg) => leg.mode === 'plane');

  useEffect(() => {
    if (flying && !airports) loadAirports().then(setAirports, () => {});
  }, [flying, airports]);

  // 第 i 段到达第 i 站；往返时最后一段是回程
  const dates = legDates({ legs, stops, returnDate });
  const times = legTimes({ legs, stops, returnTime });
  const tickets = legTickets({ legs, stops, returnTicket });
  const plan = stayPlan({ stops, legs, points, access, returnDate, returnTime, returnTicket });
  const short = (date) => new Date(date).toLocaleDateString(t.htmlLang, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  
  return (
    <dialog ref={ref} className="account legs-dialog" onClose={onClose} aria-label={t.legDetails}>
      <header>
        <h2>🗺 {t.legDetails}</h2>
        <button onClick={onClose} aria-label={t.close}>✕</button>
      </header>
      <p className="top-note">{t.stay.note}{hasAffiliate && ` ${t.stay.affiliate}`}</p>
      <div className="summary">
        {plan.total > 0 && !plan.stays.some((s) => s.nights < 0) && <b>{t.stay.total(plan.total)}</b>}
        {plan.missing > 0 && <p>{t.stay.missing(plan.missing)}</p>}
        {plan.past && <p className="message">⚠️ {t.stay.past}</p>}
      </div>
      <ul className="legs">
        {legs.map((leg, i) => {
          const from = points[i];
          const to = points[i + 1];
          const eta = plan.arrivals[i];
          const cost = costOf(i);
          const chosen = i < stops.length ? stops[i].mode : returnMode; // 单独指定过的方式
          const route = `${placeName(from, lang)} → ${placeName(to, lang)}`;
          // 机场默认取最近的大机场，点别的代码可以换
          const ports = leg.mode === 'plane' && airports ? [from, to].map((place) => airportsNear(airports, place, leg.km > LONG_HAUL_KM)) : null;
          const codes = ports?.map((near, end) => near.find((a) => a.code === picked?.[cityKey([from, to][end])])?.code ?? near[0]?.code);
          return (
            <Fragment key={`${i}-${to.lng},${to.lat}`}>
            <li>
              <b>{VEHICLES[leg.mode].emoji} {placeName(from, lang)} → {placeName(to, lang)}</b>
              <small>
                {Math.round(leg.km).toLocaleString(t.htmlLang)} km · {t.duration(leg.hours)}
                {cost > 0 && ` · 💰 ${money(cost)}`}
              </small>
              {leg.problem && <p className="message">{t[leg.problem](route, t[leg.wanted])}</p>}
              {(leg.problem || chosen) && (
                <Choices
                  from={from} to={to} failed={leg.wanted} current={leg.mode} lang={lang}
                  onChoose={(value) => onMode(i, value)}
                />
              )}
              <label>
                {t.departDate}
                <input type="date" value={dates[i]} onChange={(e) => onDate(i, e.target.value)} />
              </label>
              {leg.mode === 'car' && leg.hours > LONG_DRIVE && (
                <p className="message">🛌 {t.stay.longDrive(Math.round(leg.hours), Math.ceil(leg.hours / DRIVE_PER_DAY))}</p>
              )}
              {eta && (
                <p className="eta">
                  {eta.booked ? '✅ ' : '🕑 '}
                  {eta.booked
                    ? t.ticket.arrives(short(eta.early.date), eta.early.time)
                    : eta.early.date === eta.late.date && eta.early.time === eta.late.time
                    ? t.stay.eta(short(eta.early.date), eta.early.time)
                    : t.stay.range(`${short(eta.early.date)} ${eta.early.time}`, `${short(eta.late.date)} ${eta.late.time}`)}
                  {eta.shift !== 0 && <small> {t.stay.shift(`${eta.shift > 0 ? '+' : ''}${eta.shift}`)}</small>}
                </p>
              )}
              <Links
                label={t.stay.book}
                list={legLinks({ mode: leg.mode, from: englishName(from), to: englishName(to), codes: codes?.every(Boolean) ? codes : null, date: dates[i] })}
              />
              <details className="more-options">
                <summary>{t.moreOptions}</summary>
              {ports && ports.map((near, end) => {
                return (
                  <p key={end}>
                    {end ? '🛬' : '🛫'}{' '}
                    {near.length ? near.map((a) => (
                      <button key={a.code} className="code" title={a.name} aria-pressed={a.code === codes[end]} onClick={() => onAirport(cityKey([from, to][end]), a.code)}>
                        {a.code}
                      </button>
                    )) : t.noAirport}
                    {near.length === 1 && <small> {near[0].name}</small>}
                  </p>
                );
              })}
              {(leg.mode === 'train' || leg.mode === 'ship') && [from, to].map((place, end) => (
                <Terminals key={end} place={place} mode={leg.mode} end={end} lang={lang} />
              ))}
              <Ticket mode={leg.mode} ticket={tickets[i]} time={times[i]} lang={lang} onTicket={(patch) => onTicket(i, patch)} onTime={(value) => onTime(i, value)} />
              <Faster from={from} to={to} mode={leg.mode} lang={lang} codes={codes?.every(Boolean) ? codes : undefined} names={[placeName(from, lang), placeName(to, lang)]} onChoose={(value) => onMode(i, value)} />
              </details>
            </li>
            {plan.stays[i] && <Stay stay={plan.stays[i]} lang={lang} />}
            </Fragment>
          );
        })}
      </ul>
      <p className="leg-note">{t.legNote}</p>
    </dialog>
  );
}
