'use client';

import { useEffect, useRef, useState } from 'react';
import { LANGUAGES } from '../lib/i18n';
import { displayName } from '../lib/names';
import { tripTitle } from '../lib/tripName';
import { MAX_TRIPS } from '../lib/userData';
import { askConfirm } from './Confirm';

function Modal({ className, label, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);
  return (
    <dialog ref={ref} className={className} onClose={onClose} aria-label={label}>
      {children}
    </dialog>
  );
}

const places = (trip, lang) => trip.stops.map((s) => displayName(s, lang)).join(' · ');

// 归档当前行程。有目的地时顺便问要不要盖“去过”的章
export function ArchiveButton({ list, trip, title, lang }) {
  const t = LANGUAGES[lang];
  const [asking, setAsking] = useState(false);
  // 没起名字的用目的地当名字，不然归档后“行程 1”分不出是哪个
  const archive = (visited) => {
    setAsking(false);
    list.archive(places(trip, lang).slice(0, 60), visited);
  };

  return (
    <>
      <button
        onClick={() => (trip.stops.length ? setAsking(true) : archive(false))}
        disabled={list.archived.length >= MAX_TRIPS}
        aria-label={t.archive.button}
        title={t.archive.button}
      >
        📦
      </button>
      {asking && (
        <Modal className="account confirm" label={t.archive.button} onClose={() => setAsking(false)}>
          <p>{t.archive.ask(title)}</p>
          <p className="hint">{places(trip, lang)}</p>
          <div className="choose">
            <button className="primary" onClick={() => archive(true)}>✅ {t.archive.visited}</button>
            <button onClick={() => archive(false)}>📦 {t.archive.only}</button>
            <button onClick={() => setAsking(false)}>{t.cancel}</button>
          </div>
        </Modal>
      )}
    </>
  );
}

export function ArchivedTrips({ list, lang }) {
  const t = LANGUAGES[lang];
  const [open, setOpen] = useState(false);
  if (!list.archived.length) return null;
  const full = list.trips.length >= MAX_TRIPS;

  return (
    <>
      <button className="archived-open" onClick={() => setOpen(true)}>
        📦 {t.archive.list} ({list.archived.length})
      </button>
      {open && (
        <Modal className="account archived" label={t.archive.list} onClose={() => setOpen(false)}>
          <header>
            <h2>📦 {t.archive.list}</h2>
            <button onClick={() => setOpen(false)} aria-label={t.close}>✕</button>
          </header>
          {full && <p className="message">{t.tripsFull}</p>}
          <ul>
            {list.archived.map((trip, i) => {
              const title = tripTitle(trip, i, lang);
              return (
                <li key={trip.id}>
                  <b>{title}</b>
                  <small>{places(trip, lang)}</small>
                  <button disabled={full} onClick={() => list.restore(trip.id)}>↩ {t.archive.restore}</button>
                  <button onClick={async () => (await askConfirm(t.confirmDeleteTrip(title), t.del)) && list.destroy(trip.id)}>
                    🗑 {t.del}
                  </button>
                </li>
              );
            })}
          </ul>
        </Modal>
      )}
    </>
  );
}
