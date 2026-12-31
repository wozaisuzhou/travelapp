'use client';

import { useState } from 'react';
import { searchPlaces } from '../lib/geocode';
import { LANGUAGES } from '../lib/i18n';
import { placeName } from './useTrip';

// 转机城市：搜索后选一个
function Via({ via, lang, onSelect }) {
  const t = LANGUAGES[lang];
  const [text, setText] = useState('');
  const [state, setState] = useState({ results: [] });

  if (via) {
    return (
      <p>
        {t.ticket.via}：<b>{placeName(via, lang)}</b>{' '}
        <button onClick={() => onSelect(undefined)} aria-label={t.remove(placeName(via, lang))}>✕</button>
      </p>
    );
  }

  async function search(e) {
    e.preventDefault();
    if (!text.trim() || state.busy) return;
    setState({ results: [], busy: true });
    try {
      const results = await searchPlaces(text.trim(), lang);
      setState({ results, message: results.length ? '' : t.notFound });
    } catch {
      setState({ results: [], message: t.searchFailed });
    }
  }

  return (
    <>
      <form className="via" onSubmit={search}>
        <input value={text} maxLength={60} onChange={(e) => setText(e.target.value)} placeholder={t.ticket.viaHint} aria-label={t.ticket.via} />
        <button type="submit" disabled={state.busy}>{state.busy ? '…' : '🔍'}</button>
      </form>
      {state.message && <p className="hint">{state.message}</p>}
      {state.results.map((place) => (
        <button
          key={`${place.lng},${place.lat},${place.detail}`}
          className="found"
          onClick={() => {
            onSelect({ name: place.name, names: place.names, lng: place.lng, lat: place.lat });
            setText('');
            setState({ results: [] });
          }}
        >
          {place.detail}
        </button>
      ))}
    </>
  );
}

// 这一段的机票信息：直飞还是转机，买票后照机票填时间
export default function Ticket({ mode, ticket = {}, time, lang, onTicket, onTime }) {
  const t = LANGUAGES[lang];
  return (
    <>
      {mode === 'plane' && (
        <label>
          {t.ticket.flight}
          <select value={ticket.connect ? 'connect' : 'direct'} onChange={(e) => onTicket(e.target.value === 'connect' ? { connect: true } : { connect: undefined, via: undefined })}>
            <option value="direct">{t.ticket.direct}</option>
            <option value="connect">{t.ticket.connect}</option>
          </select>
        </label>
      )}
      {mode === 'plane' && ticket.connect && <Via via={ticket.via} lang={lang} onSelect={(via) => onTicket({ via })} />}

      {mode !== 'car' && (
      <details className="booked" open={!!(time || ticket.arriveDate)}>
        <summary>🎫 {mode === 'plane' ? t.ticket.booked : t.ticket.bookedOther}</summary>
        <label>
          {t.ticket.depart}
          <input type="time" value={time} onChange={(e) => onTime(e.target.value)} />
        </label>
        <label>
          {t.ticket.arriveDate}
          <input type="date" value={ticket.arriveDate ?? ''} onChange={(e) => onTicket({ arriveDate: e.target.value || undefined })} />
        </label>
        <label>
          {t.ticket.arriveTime}
          <input type="time" value={ticket.arriveTime ?? ''} onChange={(e) => onTicket({ arriveTime: e.target.value || undefined })} />
        </label>
      </details>
      )}
    </>
  );
}
