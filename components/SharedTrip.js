'use client';

import { useEffect, useRef } from 'react';
import { formatMoney, summarize, DEFAULT_CURRENCY } from '../lib/budget';
import { LANGUAGES } from '../lib/i18n';
import { VEHICLES } from '../lib/vehicles';
import { placeName } from './useTrip';

// 打开别人分享的链接时先预览，确认后才存进自己的行程
export default function SharedTrip({ trip, lang, full, onSave, onClose }) {
  const t = LANGUAGES[lang];
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);

  return (
    <dialog ref={ref} className="account shared" onClose={onClose}>
      <header>
        <h2>🧳 {t.sharedTrip}</h2>
        <button onClick={onClose} aria-label={t.close}>✕</button>
      </header>
      {trip ? (
        <>
          <p><b>{trip.name}</b> {VEHICLES[trip.mode].emoji}</p>
          {trip.home && <p>🏠 {placeName(trip.home, lang)}</p>}
          <ol>
            {trip.stops.map((stop, i) => (
              <li key={i}>
                {i + 1}. {placeName(stop, lang)}
                {stop.todo && <small>{stop.todo.map((item) => placeName(item, lang)).join(' · ')}</small>}
              </li>
            ))}
          </ol>
          {summarize(trip).total > 0 && (
            <p>💰 {t.budgetTotal}: {formatMoney(summarize(trip).total, trip.budget?.currency ?? DEFAULT_CURRENCY[lang], t.htmlLang)}</p>
          )}
          {full && <p className="message">{t.tripsFull}</p>}
          <button className="primary" disabled={full} onClick={onSave}>{t.saveTrip}</button>
        </>
      ) : (
        <p className="message">{t.badLink}</p>
      )}
    </dialog>
  );
}
