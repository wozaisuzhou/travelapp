'use client';

import { useState } from 'react';
import { CITIES, sortedByName } from '../../lib/cities';
import { EXAMPLES } from '../../lib/examples';
import { LANGUAGES } from '../../lib/i18n';
import { displayName } from '../../lib/names';
import { VEHICLES } from '../../lib/vehicles';
import { PlacesBoard } from './Places';
import TripBoard from './TripBoard';

const TABS = ['trips', 'places', 'examples'];

// /community：找旅伴、地点推荐、示例行程。/community?post=编号 只看那一条
export default function CommunityPage({ lang, user, trips, goals, hasItem, onToggleItem, tripList, onPreview, onSeen, onBack }) {
  const all = LANGUAGES[lang];
  const t = all.c;
  const [tab, setTab] = useState('trips');
  const [only, setOnly] = useState(() => new URLSearchParams(window.location.search).get('post'));
  const options = [
    ...goals.map((g) => ({ key: `goal:${g.id}`, name: displayName(g, lang), lng: g.lng, lat: g.lat })),
    ...sortedByName(CITIES, lang).map((c) => ({ key: `city:${c.id}`, name: c.name[lang], lng: c.lng, lat: c.lat })),
  ];
  const labels = { trips: `🤝 ${t.companions}`, places: `⭐ ${t.places}`, examples: `✨ ${all.next.examples}` };

  function showAll() {
    window.history.replaceState(null, '', '/community');
    setOnly(null);
  }

  return (
    <main className="community-page">
      <div className="page-top">
        <h1>🌏 {all.next.social}</h1>
        <nav>
          {TABS.map((id) => (
            <button key={id} aria-pressed={tab === id} onClick={() => { showAll(); setTab(id); onSeen(); }}>{labels[id]}</button>
          ))}
        </nav>
      </div>

      {tab === 'trips' && (
        <>
          {only && <button className="show-all" onClick={showAll}>{all.next.allPosts}</button>}
          <TripBoard key={only ?? 'all'} inline only={only} lang={lang} user={user} trips={trips} onPreview={onPreview} />
        </>
      )}
      {tab === 'places' && (
        <PlacesBoard inline options={options} initialSearch="" lang={lang} user={user} hasItem={hasItem} onToggleItem={onToggleItem} tripList={tripList} />
      )}
      {tab === 'examples' && (
        <ul className="sample-trips">
          {EXAMPLES.map(({ id, mode, title, stops }) => (
            <li key={id}>
              <b>{VEHICLES[mode].emoji} {title[lang]}</b>
              <small>{stops.map((s) => s.names[lang]).join(' → ')}</small>
              <button onClick={() => onPreview({ name: title[lang], mode, stops })}>👀 {t.viewTrip}</button>
            </li>
          ))}
        </ul>
      )}
      {/* 悬浮在底部中间，滚到哪里都能一键回地图 */}
      <button className="to-map" onClick={onBack}>🗺️ {all.next.backToMap}</button>
    </main>
  );
}
