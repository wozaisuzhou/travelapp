'use client';

import { COMMUNITY } from '../lib/features';
import { useEffect, useState } from 'react';
import { routeUrl } from '../lib/apps';
import { cityIconUrl } from '../lib/cityIcons';
import { LANGUAGES } from '../lib/i18n';
import { displayName } from '../lib/names';
import { findHotels, findNearby } from '../lib/nearby';
import { tripTitle } from '../lib/tripName';
import InfoDialog from './InfoDialog';
import Preview from './Preview';
import MyList from './MyList';
import TripTarget from './TripTarget';
import VideoDialog from './VideoDialog';
import Places from './community/Places';

// 某个地点的玩乐和美食清单。父组件用 key 区分地点，切换地点时状态自动重置
export default function Guide({ place, lang, onClose, onAddPlace, onAddToTrip, hasStop, hasItem, itemsAt, onToggleItem, tripList, user }) {
  const [shared, setShared] = useState(0); // 公开推荐了几条，用来刷新旅行者推荐
  const [video, setVideo] = useState(null); // 正在看哪个条目的视频
  const [showInfo, setShowInfo] = useState(null); // 打开实用信息时先看哪一栏
  const t = LANGUAGES[lang];
  const { city, lng, lat } = place;
  const [nearby, setNearby] = useState({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (city) return;
    let stale = false;
    setNearby({ status: 'loading' });
    findNearby(lng, lat, lang).then(
      (data) => !stale && setNearby({ status: 'done', ...data }),
      () => !stale && setNearby({ status: 'error' }),
    );
    return () => {
      stale = true;
    };
  }, [city, lng, lat, lang, attempt]);

  const [hotels, setHotels] = useState({ status: 'loading' });
  const [hotelAttempt, setHotelAttempt] = useState(0);

  useEffect(() => {
    let stale = false;
    setHotels({ status: 'loading' });
    findHotels(lng, lat, lang).then(
      (list) => !stale && setHotels({ status: 'done', list }),
      () => !stale && setHotels({ status: 'error' }),
    );
    return () => {
      stale = true;
    };
  }, [lng, lat, lang, hotelAttempt]);

  const name = city ? city.name[lang] : (place.name ? displayName(place, lang) : t.mystery);
  const names = city ? undefined : place.names;
  const sights = city ? city.sights.map((s) => ({ name: s[lang] })) : (nearby.sights ?? []);
  const foods = city ? city.foods.map((f) => ({ name: f[lang] })) : (nearby.foods ?? []);
  const ready = city || nearby.status === 'done';
  // 搜索时带上所在地，避免同名的地方
  const area = city ? city.name[lang] : (place.name ?? `${lat.toFixed(3)},${lng.toFixed(3)}`);

  const added = hasStop({ lng, lat }); // 看的是当前选中的行程

  const tripIndex = tripList.trips.findIndex((x) => x.id === tripList.activeId);

  const videoButton = (item) => (
    <button onClick={() => setVideo({ title: item, query: `${item} ${area} ${t.videoQuery}` })} title={t.watch} aria-label={`${t.watch}: ${item}`}>
      🎬
    </button>
  );

  // 官网（订票、订位、订房在官网上完成）
  const siteButton = (place) =>
    place.website && (
      <a href={place.website} target="_blank" rel="noopener noreferrer" title={t.info.website} aria-label={`${t.info.website}: ${place.name}`}>
        🔗
      </a>
    );

  // 路线和官网。酒店只给官网
  const goButtons = (place) => (
    <>
      <a href={routeUrl({ lat: place.lat, lng: place.lng, query: `${place.name} ${area}` })} target="_blank" rel="noopener" title={t.info.route} aria-label={`${t.info.route}: ${place.name}`}>
        🧭
      </a>
      {siteButton(place)}
    </>
  );

  const tripButton = (kind, item) => {
    const entry = { kind, name: item };
    const inTrip = hasItem(here, entry);
    const label = inTrip ? t.remove(item) : `${t.addToTrip}: ${item}`;
    return (
      <button aria-pressed={inTrip} onClick={() => onToggleItem(here, entry)} title={label} aria-label={label}>
        🧳
      </button>
    );
  };

  const here = { name, names, lng, lat };
  const mine = itemsAt(here);

  return (
    <section className="guide" aria-label={name}>
      <header>
        {city && <img src={cityIconUrl(city.id)} alt="" width="56" height="56" />}
        <h2>{name}</h2>
        <button onClick={onClose} aria-label={t.close}>✕</button>
      </header>

      <TripTarget list={tripList} lang={lang} />

      <div className="actions">
        <button className="primary" onClick={() => onAddPlace({ name, names, detail: name, lng, lat })}>
          🚩 {t.setGoal}
        </button>
        <button onClick={() => onAddPlace({ name, names, detail: name, lng, lat }, true)}>
          ✅ {t.visit}
        </button>
        <button disabled={added} onClick={() => onAddToTrip({ name, names, lng, lat })} title={tripTitle(tripList.trips[tripIndex], tripIndex, lang)}>
          📍 {added ? t.my.cityIn : t.my.addCity}
        </button>
        <button onClick={() => setVideo({ title: name, query: `${area} ${t.videoQuery}` })}>
          🎬 {t.watch}
        </button>
        <button onClick={() => setShowInfo('apps')}>
          🧭 {t.info.short}
        </button>
      </div>

      <MyList
        area={here} lang={lang} user={user} items={mine} hasItem={hasItem} onToggleItem={onToggleItem} onShared={() => setShared((n) => n + 1)}
        links={(item) => (
          <>
            {goButtons(item)}
            {videoButton(item.name)}
          </>
        )}
      />

      {COMMUNITY && <Places key={shared} title={`👥 ${t.c.fromTravellers}`} area={{ name, lng, lat }} lang={lang} user={user} hasItem={hasItem} onToggleItem={onToggleItem} tripList={tripList} />}

      {!city && nearby.status === 'loading' && <p className="hint">{t.loading}</p>}
      {!city && nearby.status === 'error' && (
        <p className="hint">
          {t.nearbyFailed} <button onClick={() => setAttempt(attempt + 1)}>{t.retry}</button>
        </p>
      )}

      <p className="hint">{COMMUNITY ? t.itemHint : t.itemHintSolo}</p>
      <div className="list-head">
        <h3>🎡 {t.sights}</h3>
        <button onClick={() => setShowInfo('plan')}>📅 {t.plan.short}</button>
      </div>
      {ready && sights.length === 0 && <p className="hint">{t.noData}</p>}
      <Preview items={sights} more={t.showAll} less={t.showLess}>
        {(sight) => (
          <li key={sight.name}>
            <span className="what">{sight.name}</span>
            {goButtons(sight)}
            {videoButton(sight.name)}
            {tripButton('sight', sight.name)}
          </li>
        )}
      </Preview>

      <h3>🍜 {city ? t.food : t.restaurants}</h3>
      {ready && foods.length === 0 && <p className="hint">{t.noData}</p>}
      <Preview items={foods} more={t.showAll} less={t.showLess}>
        {(food) => (
          <li key={food.name}>
            <span className="what">
              {food.name}
              {food.note && <small>{food.note}</small>}
            </span>
            {goButtons(food)}
            {videoButton(food.name)}
            {tripButton('food', food.name)}
          </li>
        )}
      </Preview>
      {!city && ready && <p className="hint">{t.osmNote}</p>}

      <h3>🏨 {t.hotels}</h3>
      {hotels.status === 'loading' && <p className="hint">{t.loading}</p>}
      {hotels.status === 'error' && (
        <p className="hint">
          {t.nearbyFailed} <button onClick={() => setHotelAttempt(hotelAttempt + 1)}>{t.retry}</button>
        </p>
      )}
      {hotels.status === 'done' && (
        <>
          {hotels.list.length === 0 && <p className="hint">{t.noData}</p>}
          <Preview items={hotels.list} more={t.showAll} less={t.showLess}>
            {(hotel) => (
              <li key={hotel.name}>
                <span className="what">
                  {hotel.name}
                  {hotel.stars > 0 && <small>{'★'.repeat(hotel.stars)}</small>}
                </span>
                {siteButton(hotel)}
                {videoButton(hotel.name)}
                {tripButton('hotel', hotel.name)}
              </li>
            )}
          </Preview>
          {hotels.list.length > 0 && <p className="hint">{t.hotelNote}</p>}
        </>
      )}

      {showInfo && (
        <InfoDialog
          place={{ lng, lat, englishName: city ? city.name.en : (place.names?.en ?? place.name) }}
          name={name}
          lang={lang}
          start={showInfo}
          hasItem={hasItem}
          onToggleItem={onToggleItem}
          onClose={() => setShowInfo(null)}
        />
      )}
      {video && <VideoDialog {...video} lang={lang} onClose={() => setVideo(null)} />}
    </section>
  );
}
