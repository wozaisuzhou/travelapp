'use client';

import { COMMUNITY } from '../lib/features';
import { useState } from 'react';
import { CITIES, sortedByName } from '../lib/cities';
import { searchPlaces } from '../lib/geocode';
import { LANGUAGES } from '../lib/i18n';
import { VEHICLES } from '../lib/vehicles';
import { placeName } from './useTrip';
import PublishTrip from './community/PublishTrip';
import Budget, { MoneyInput, StopCosts } from './Budget';
import { DEFAULT_CURRENCY, STOP_COSTS, formatMoney, summarize } from '../lib/budget';
import SharePlan from './SharePlan';
import { MAX_TRIPS } from '../lib/userData';
import { customName, tripTitle } from '../lib/tripName';
import { ArchiveButton, ArchivedTrips } from './Archive';
import { askConfirm } from './Confirm';
import Legs from './Legs';
import MediaButton from './MediaButton';
import Notes from './Notes';

// 从“我的目标”和精选城市中选，或者搜索任意地点
function PlacePicker({ label, goals, lang, near, onSelect }) {
  const t = LANGUAGES[lang];
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState('');

  function select(place) {
    onSelect(place);
    setQuery('');
    setResults([]);
    setStatus('');
  }

  function clear() {
    setQuery('');
    setResults([]);
    setStatus('');
  }

  async function search(e) {
    e.preventDefault();
    if (!query.trim() || status === 'busy') return;
    setStatus('busy');
    try {
      const found = await searchPlaces(query.trim(), lang, near);
      setResults(found);
      setStatus(found.length ? '' : 'notFound');
    } catch {
      setStatus('searchFailed');
    }
  }

  return (
    <div className="picker">
      <select
        value=""
        aria-label={label}
        onChange={(e) => {
          const [group, index] = e.target.value.split(':');
          const place = group === 'goal' ? goals[index] : CITIES.find((c) => c.id === index);
          select(group === 'goal' ? place : { ...place, name: place.name[lang] });
        }}
      >
        <option value="" disabled>{label}</option>
        {goals.length > 0 && (
          <optgroup label={t.heading}>
            {goals.map((goal, i) => <option key={goal.id} value={`goal:${i}`}>{placeName(goal, lang)}</option>)}
          </optgroup>
        )}
        <optgroup label={t.popular}>
          {sortedByName(CITIES, lang).map((city) => <option key={city.id} value={`city:${city.id}`}>{city.name[lang]}</option>)}
        </optgroup>
      </select>
      <form onSubmit={search}>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.orSearch} aria-label={`${label} - ${t.search}`} />
        <button type="submit" disabled={status === 'busy'}>{status === 'busy' ? '…' : '🔍'}</button>
        {(results.length > 0 || status === 'notFound' || status === 'searchFailed') && (
          <button type="button" onClick={clear} title={t.close} aria-label={t.close}>✕</button>
        )}
      </form>
      {(status === 'notFound' || status === 'searchFailed') && <p className="message">{t[status]}</p>}
      {results.length > 0 && (
        <ul className="results">
          {results.map((place) => (
            <li key={`${place.lng},${place.lat},${place.detail}`}>
              <button onClick={() => select(place)}>
                <b>{place.name}</b>
                <small>{place.detail}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// 某一站想玩、想吃的清单
function TodoList({ items, lang, onRemove, onCost }) {
  const t = LANGUAGES[lang];
  if (!items?.length) return null;
  return (
    <ul className="todo">
      {items.map((item) => (
        <li className="row" key={`${item.kind}:${item.name}`}>
          <span>{{ food: '🍜', hotel: '🏨' }[item.kind] ?? '🎡'} {placeName(item, lang)}</span>
          <MoneyInput value={item.cost} label={`${item.name} - ${t.price}`} placeholder={t.price} onChange={(amount) => onCost(item, amount)} />
          <button onClick={async () => (await askConfirm(t.askDelete(placeName(item, lang)), t.del)) && onRemove(item)} aria-label={t.remove(item.name)}>✕</button>
        </li>
      ))}
    </ul>
  );
}

function TripSwitcher({ list, lang }) {
  const t = LANGUAGES[lang];
  const [editing, setEditing] = useState(false);
  const label = (trip, i) => tripTitle(trip, i, lang);
  const index = list.trips.findIndex((trip) => trip.id === list.activeId);
  const current = list.trips[index];

  return (
    <>
    <div className="row switcher">
      {editing ? (
        <input
          autoFocus
          defaultValue={label(current, index)}
          maxLength={60}
          aria-label={t.rename}
          onBlur={(e) => {
            list.rename(customName({ name: e.target.value.trim() }));
            setEditing(false);
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
        />
      ) : (
        <select value={list.activeId} onChange={(e) => list.select(e.target.value)} aria-label={t.tabTrip}>
          {list.trips.map((trip, i) => <option key={trip.id} value={trip.id}>{label(trip, i)}</option>)}
        </select>
      )}
      <button onClick={() => setEditing(true)} aria-label={t.rename} title={t.rename}>✏️</button>
      <button onClick={list.add} disabled={list.trips.length >= MAX_TRIPS} aria-label={t.newTrip} title={t.newTrip}>＋</button>
      <ArchiveButton key={current.id} list={list} trip={current} title={label(current, index)} lang={lang} />
      <button
        onClick={async () => (await askConfirm(t.confirmDeleteTrip(label(current, index)), t.del)) && list.remove()}
        aria-label={t.deleteTrip}
        title={t.deleteTrip}
      >
        🗑
      </button>
    </div>
    <ArchivedTrips list={list} lang={lang} />
    </>
  );
}

export default function TripPanel({ trip, goals, lang, tripList, onFocus, user, media, onExplore }) {
  const t = LANGUAGES[lang];
  const { home, stops, mode, roundTrip, points, legs, ready, playId } = trip;
  const [changingHome, setChangingHome] = useState(false);
  // 总数按地图实际画的路段算，包含去机场、车站的开车
  const drawn = trip.draw.segments.length ? trip.draw.segments : legs;
  const km = drawn.reduce((sum, leg) => sum + leg.km, 0);
  const hours = drawn.reduce((sum, leg) => sum + leg.hours, 0);
  // 每段比门对门少算了几小时，估算抵达时间时补上
  const access = legs.map((leg, i) => {
    const parts = trip.draw.segments.filter((s) => s.leg === i);
    return parts.length ? Math.max(0, parts.reduce((sum, s) => sum + s.hours, 0) - leg.hours) : 0;
  });

  // 飞机、火车、轮船两头开车的部分（去机场、车站、码头），路线详情里单独列出
  const ground = legs.map((leg, i) => {
    const parts = trip.draw.segments.filter((s) => s.leg === i);
    const main = parts.findIndex((s) => s.mode !== 'car');
    if (main < 0) return [];
    return parts.flatMap((s, j) => {
      if (s.mode !== 'car') return [];
      const end = j < main ? 0 : 1;
      const stop = s.port ?? (leg.mode === 'train' ? '🚉' : '⚓');
      const city = placeName(points[i + end], lang);
      return [{ end, route: end ? `${stop} → ${city}` : `${city} → ${stop}`, km: s.km, hours: s.hours }];
    });
  });

  const { budget } = trip;
  const currency = budget?.currency ?? DEFAULT_CURRENCY[lang];
  const money = (amount) => formatMoney(amount, currency, t.htmlLang);
  const spending = summarize({ home, stops, roundTrip, budget });
  const stopTotal = (index) => spending.places.find((p) => p.index === index)?.total ?? 0;
  const vehicle = (i) => VEHICLES[legs[i]?.mode ?? mode].emoji;
  const costs = spending.total
    ? [
        ...spending.byCategory.map(([key, amount]) => [t.costs[key], money(amount)]),
        [t.budgetTotal, money(spending.total)],
      ]
    : [];
  // 导出和分享用的内容
  const active = tripList.trips.find((x) => x.id === tripList.activeId);
  const title = tripTitle(active, tripList.trips.indexOf(active), lang);
  const itemsOf = (place, kind) =>
    (place.todo ?? []).filter((x) => x.kind === kind).map((x) => (x.cost ? `${placeName(x, lang)} — ${money(x.cost)}` : placeName(x, lang)));
  const costLine = (place, keys) =>
    keys.filter((key) => place.costs?.[key]).map((key) => `${t.costs[key]} ${money(place.costs[key])}`).join(' · ');
  const planStop = (place, heading, keys) => ({
    heading,
    costs: costLine(place, keys),
    sights: itemsOf(place, 'sight'),
    foods: itemsOf(place, 'food'),
    hotels: itemsOf(place, 'hotel'),
  });
  const plan = {
    title,
    notes: trip.notes.trim(),
    route: points.map((p) => placeName(p, lang)).join(' → '),
    stats: ready && km
      ? [
          [t.doc.stops, String(stops.length)],
          [t.doc.distance, `${Math.round(km).toLocaleString(t.htmlLang)} km`],
          [t.doc.time, t.duration(hours)],
          ...(spending.total ? [[t.budgetTotal, money(spending.total)]] : []),
        ]
      : [],
    legs: legs.map((leg, i) => {
      const parts = trip.draw.segments.filter((s) => s.leg === i);
      const whole = parts.length ? parts : [leg];
      return [
        `${placeName(points[i], lang)} → ${placeName(points[i + 1], lang)}`,
        `${VEHICLES[leg.mode].emoji} ${t[leg.mode]}`,
        `${Math.round(whole.reduce((sum, s) => sum + s.km, 0)).toLocaleString(t.htmlLang)} km`,
        t.duration(whole.reduce((sum, s) => sum + s.hours, 0)),
        (i < stops.length ? stops[i].date : trip.returnDate) ?? '—',
      ];
    }),
    costs,
    summary: ready && km ? t.summary(Math.round(km).toLocaleString(t.htmlLang), t.duration(hours)) : '',
    facts: [
      ...(home ? [[t.from, placeName(home, lang)]] : []),
      [t.destinations, stops.map((s) => placeName(s, lang)).join(' → ')],
      [t.transport, `${(legs.length ? [...new Set(legs.map((leg) => t[leg.mode]))].join(' + ') : t[mode])}${roundTrip ? ` · ${t.roundTrip}` : ''}`],
      ...costs,
    ],
    stops: [
      // 出发地只有记了想玩想吃的才单独列出
      ...(home?.todo || (roundTrip && home?.costs?.transport)
        ? [planStop(home, `🏠 ${placeName(home, lang)}`, roundTrip ? ['transport'] : [])]
        : []),
      ...stops.map((s, i) => planStop(s, `${i + 1}. ${placeName(s, lang)}`, STOP_COSTS)),
    ],
    labels: {
      itinerary: t.doc.itinerary, budget: t.doc.budget, columns: t.doc.columns,
      notes: t.notes.title, sights: t.sights, foods: t.food, hotels: t.hotels },
  };

  if (playId) {
    const i = trip.legIndex;
    return (
      <div className="playing">
        <p>
          {VEHICLES[legs[i]?.mode ?? mode].emoji} {i + 1}/{legs.length}{' '}
          <b>{placeName(points[i], lang)} → {placeName(points[i + 1], lang)}</b>
        </p>
      </div>
    );
  }

  return (
    <div className="trip">
      <TripSwitcher list={tripList} lang={lang} />
      <h3>🏠 {t.from}</h3>
      <div className="row">
        <span>
          {trip.locating ? t.locating : home
            ? <button className="place-link" onClick={() => onFocus(home)}>{placeName(home, lang)}</button>
            : t.noHome}
        </span>
        <button onClick={trip.locate} disabled={trip.locating} aria-label={t.useLocation} title={t.useLocation}>📍</button>
        {home && <button onClick={() => setChangingHome(!changingHome)}>{t.change}</button>}
      </div>
      <TodoList items={home?.todo} lang={lang} onRemove={(item) => trip.removeItem(-1, item)} onCost={(item, amount) => trip.setItemCost(-1, item, amount)} />
      {trip.locateFailed && <p className="message">{t.locateFailed}</p>}
      {(!home || changingHome) && (
        <PlacePicker
          label={t.chooseHome}
          near={stops[0]}
          goals={goals}
          lang={lang}
          onSelect={(place) => {
            trip.setHome(place);
            setChangingHome(false);
          }}
        />
      )}

      <h3>🎯 {t.destinations}</h3>
      <ol>
        {stops.map((stop, i) => (
          <li key={`${i}-${stop.lng},${stop.lat}`}>
            <div className="row">
              <span>
                {i + 1}. <button className="place-link" onClick={() => onFocus(stop)}>{placeName(stop, lang)}</button>
              </span>
              {i > 0 && <button onClick={() => trip.moveStop(i)} aria-label={t.moveUp}>↑</button>}
              <button onClick={async () => (await askConfirm(t.askDelete(placeName(stop, lang)), t.del)) && trip.removeStop(i)} aria-label={t.remove(placeName(stop, lang))}>✕</button>
            </div>
            <div className="stop-tools">
              <button onClick={() => onExplore(stop)}>🎡 {t.exploreStop}</button>
              <MediaButton place={stop} media={media} lang={lang} />
            </div>
            <TodoList items={stop.todo} lang={lang} onRemove={(item) => trip.removeItem(i, item)} onCost={(item, amount) => trip.setItemCost(i, item, amount)} />
            <StopCosts
              title={t.cityCosts} costs={stop.costs} total={stopTotal(i)} emoji={vehicle(i)} money={money} lang={lang}
              // 列表里已经有酒店时，价格直接填在酒店上
              keys={STOP_COSTS.filter((key) => key !== 'hotel' || stop.costs?.hotel || !stop.todo?.some((x) => x.kind === 'hotel'))}
              onChange={(key, amount) => trip.setCost(i, key, amount)}
            />
          </li>
        ))}
      </ol>
      <PlacePicker label={t.addStop} goals={goals} lang={lang} near={stops.at(-1)} onSelect={trip.addStop} />

      <h3>🧳 {t.transport}</h3>
      <div className="modes">
        {Object.entries(VEHICLES).map(([id, vehicle]) => (
          <button key={id} aria-pressed={mode === id} onClick={() => trip.setMode(id)}>
            {vehicle.emoji}
            <small>{t[id]}</small>
          </button>
        ))}
      </div>
      {roundTrip && home && stops.length > 0 && (
        <StopCosts
          title={t.returnCosts} costs={home.costs} keys={['transport']} total={home.costs?.transport ?? 0}
          emoji={vehicle(stops.length)} money={money} lang={lang}
          onChange={(key, amount) => trip.setCost(-1, key, amount)}
        />
      )}
      <label>
        <input type="checkbox" checked={roundTrip} onChange={(e) => trip.setRoundTrip(e.target.checked)} /> {t.roundTrip}
      </label>

      {points.length > 0 && (
        <p className="summary">
          {ready ? t.summary(Math.round(km).toLocaleString(t.htmlLang), t.duration(hours)) : t.planning}
        </p>
      )}
      {legs.some((leg) => leg.mode === 'train') && <p className="hint">{t.trainNote}</p>}
      {legs.some((leg) => leg.mode === 'ship') && <p className="hint">{t.shipNote}</p>}

      <Notes key={`notes-${tripList.activeId}`} value={trip.notes} onChange={trip.setNotes} lang={lang} />
      {points.length > 0 && (
        <Legs
          key={`legs-${tripList.activeId}`}
          legs={legs} points={points} stops={stops} mode={mode} returnDate={trip.returnDate} returnTime={trip.returnTime} returnTicket={trip.returnTicket} returnMode={trip.returnMode}
          onDate={trip.setDate} onTime={trip.setTime} onTicket={trip.setTicket} picked={trip.airports} onAirport={trip.setAirport} access={access} ground={ground} onMode={trip.setLegMode} lang={lang} money={money}
          autoOpen={trip.ask === 'legs'} onOpened={trip.clearAsk}
          costOf={(i) => (i < stops.length ? stops[i].costs?.transport : home.costs?.transport)}
        />
      )}
      {stops.length > 0 && (
        <SharePlan button={!drawn.length || !home} autoOpen={trip.ask === 'share' || trip.ask === 'publish'} onOpened={trip.clearAsk} trip={{ home, stops, mode, roundTrip, budget }} plan={plan} lang={lang}>
          {COMMUNITY && <PublishTrip key={tripList.activeId} autoOpen={trip.ask === 'publish'} trip={{ stops, mode }} title={title} lang={lang} user={user} />}
        </SharePlan>
      )}
      <Budget
        summary={spending} currency={currency} final={budget?.final} lang={lang}
        nameOf={(place) => placeName(place, lang)} onChange={trip.setBudget}
      />
    </div>
  );
}
