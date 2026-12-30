'use client';

import { LANGUAGES } from '../lib/i18n';
import { tripLabel } from '../lib/tripName';
import { MAX_TRIPS } from '../lib/userData';

// “加到哪个行程”：选一次，之后的 🧳 都加到这里（和行程页当前选中的是同一个）
export default function TripTarget({ list, lang }) {
  const t = LANGUAGES[lang];
  return (
    <div className="trip-target">
      <span>🧳 {t.addTo}</span>
      <select value={list.activeId} onChange={(e) => list.select(e.target.value)} aria-label={t.addTo}>
        {list.trips.map((trip, i) => <option key={trip.id} value={trip.id}>{tripLabel(trip, i, lang)}</option>)}
      </select>
      <button onClick={list.add} disabled={list.trips.length >= MAX_TRIPS} aria-label={t.newTrip} title={t.newTrip}>＋</button>
    </div>
  );
}
