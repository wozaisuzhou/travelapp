'use client';

import { useEffect, useState } from 'react';
import { routeUrl } from '../lib/apps';
import { attractionsNear, km, MAX_DAYS, splitDays } from '../lib/dayPlan';
import { LANGUAGES } from '../lib/i18n';

export default function DayPlan({ area, lang, hasItem, onToggleItem }) {
  const t = LANGUAGES[lang];
  const [days, setDays] = useState(1);
  const [state, setState] = useState({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const { lng, lat } = area;

  useEffect(() => {
    let stale = false;
    setState({ status: 'loading' });
    attractionsNear(lng, lat, lang).then(
      (places) => !stale && setState({ status: 'done', places }),
      () => !stale && setState({ status: 'error' }),
    );
    return () => {
      stale = true;
    };
  }, [lng, lat, lang, attempt]);

  const plan = state.status === 'done' ? splitDays(state.places, days, area) : [];
  const entry = (stop) => ({ kind: 'sight', name: stop.name });
  const addDay = (stops) => stops.filter((s) => !hasItem(area, entry(s))).forEach((s) => onToggleItem(area, entry(s)));

  return (
    <>
      <p className="day-choice">
        {Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((n) => (
          <button key={n} aria-pressed={n === days} onClick={() => setDays(n)}>
            {t.plan.days(n)}
          </button>
        ))}
      </p>

      {state.status === 'loading' && <p className="hint">{t.plan.loading}</p>}
      {state.status === 'error' && (
        <p className="hint">
          {t.nearbyFailed} <button onClick={() => setAttempt(attempt + 1)}>{t.retry}</button>
        </p>
      )}
      {state.status === 'done' && !plan.length && <p className="hint">{t.noData}</p>}
      {plan.length > 0 && <p className="hint">{t.plan.note}</p>}
      {plan.length > 0 && plan.length < days && <p className="hint">{t.plan.fewer(plan.length)}</p>}

      {plan.map((stops, day) => {
        const added = stops.every((s) => hasItem(area, entry(s)));
        return (
          <section key={day}>
            <h3>{t.plan.day(day + 1)}</h3>
            <ol className="day">
              {stops.map((stop, i) => (
                <li key={stop.id}>
                  {i > 0 && <small>↓ {t.plan.apart(km(stops[i - 1], stop).toFixed(1))}</small>}
                  <b>{stop.name}</b> {stop.allDay && <small>{t.plan.halfDay}</small>}{' '}
                  <a href={routeUrl(stop)} target="_blank" rel="noopener" title={t.info.route} aria-label={`${t.info.route}: ${stop.name}`}>🧭</a>{' '}
                  {stop.website && (
                    <a href={stop.website} target="_blank" rel="noopener noreferrer" title={t.info.website} aria-label={`${t.info.website}: ${stop.name}`}>🔗</a>
                  )}
                </li>
              ))}
            </ol>
            <button disabled={added} onClick={() => addDay(stops)}>
              🧳 {added ? t.added : t.plan.addDay}
            </button>
          </section>
        );
      })}
    </>
  );
}
