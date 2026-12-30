'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { LANGUAGES } from '../lib/i18n';
import { MAX_PER_PLACE, addMedia, mediaKey, removeMedia, updateMedia } from '../lib/media';
import { displayName } from '../lib/names';
import { askConfirm } from './Confirm';

function Item({ item, spots, lang }) {
  const t = LANGUAGES[lang];
  const url = useMemo(() => URL.createObjectURL(item.blob), [item.id]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const [caption, setCaption] = useState(item.caption);
  return (
    <li>
      {item.type === 'video' ? <video src={url} muted playsInline preload="metadata" /> : <img src={url} alt="" />}
      <input
        value={caption} maxLength={40} list={spots.length ? `spots-${item.place}` : undefined}
        placeholder={t.media.caption} aria-label={t.media.caption}
        onChange={(e) => setCaption(e.target.value)}
        onBlur={() => caption !== item.caption && updateMedia(item, { caption: caption.trim() })}
      />
      <button onClick={async () => (await askConfirm(t.media.askDelete, t.del)) && removeMedia(item.id)} aria-label={t.del}>✕</button>
    </li>
  );
}

function MediaDialog({ place, items, lang, onClose }) {
  const t = LANGUAGES[lang];
  const ref = useRef(null);
  const [status, setStatus] = useState('');
  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);
  const spots = (place.todo ?? []).map((x) => displayName(x, lang));

  async function add(e) {
    const files = [...e.target.files].slice(0, MAX_PER_PLACE - items.length);
    const dropped = e.target.files.length > files.length;
    e.target.value = '';
    setStatus('busy');
    let failed = dropped ? 'limit' : '';
    for (const file of files) {
      try {
        await addMedia(place, file);
      } catch (error) {
        failed = error.message === 'big' ? 'big' : 'bad';
      }
    }
    setStatus(failed);
  }

  return (
    <dialog ref={ref} className="account media-dialog" onClose={onClose} aria-label={t.media.add}>
      <header>
        <h2>📷 {displayName(place, lang)}</h2>
        <button onClick={onClose} aria-label={t.close}>✕</button>
      </header>
      <p className="hint">{t.media.intro}</p>
      <ul>
        {items.map((item) => <Item key={item.id} item={item} spots={spots} lang={lang} />)}
      </ul>
      {spots.length > 0 && <datalist id={`spots-${mediaKey(place)}`}>{spots.map((s) => <option key={s} value={s} />)}</datalist>}
      {items.length < MAX_PER_PLACE && (
        <label className="pick">
          ＋ {status === 'busy' ? '…' : t.media.pick}
          <input type="file" accept="image/*,video/*" multiple disabled={status === 'busy'} onChange={add} />
        </label>
      )}
      {['bad', 'big', 'limit'].includes(status) && <p className="message">{t.media[status]}</p>}
      <p className="hint">{t.media.local}</p>
    </dialog>
  );
}

export default function MediaButton({ place, media, lang }) {
  const t = LANGUAGES[lang];
  const [open, setOpen] = useState(false);
  const items = media[mediaKey(place)] ?? [];
  return (
    <>
      <button className="add-media" onClick={() => setOpen(true)}>📷 {t.media.add}{items.length > 0 && ` (${items.length})`}</button>
      {open && <MediaDialog place={place} items={items} lang={lang} onClose={() => setOpen(false)} />}
    </>
  );
}
