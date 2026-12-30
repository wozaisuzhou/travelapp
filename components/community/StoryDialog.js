'use client';

import { useEffect, useRef } from 'react';
import { LANGUAGES } from '../../lib/i18n';
import { KINDS } from './RecommendDialog';
import Translatable from './Translatable';

// 读别人的详细推荐。视频用 YouTube 官方播放器，上面不盖任何东西
export default function StoryDialog({ place, city, lang, onClose }) {
  const t = LANGUAGES[lang].c;
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);

  return (
    <dialog ref={ref} className="account wide story" onClose={onClose} aria-label={place.name}>
      <header>
        <h2>{KINDS[place.kind]} {place.name}</h2>
        <button onClick={onClose} aria-label={LANGUAGES[lang].close}>✕</button>
      </header>
      <p className="hint">{city} · {place.by} · 👍 {place.votes}</p>
      <Translatable lang={lang} parts={[{ text: place.note, className: 'lead' }, { text: place.story, className: 'text' }]} />
      {place.video && (
        <>
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(place.video)}`}
            title={`${t.authorVideo}: ${place.name}`}
            allow="encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
          <p className="legal">
            <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">YouTube Terms</a>
            {' · '}
            <a href="http://www.google.com/policies/privacy" target="_blank" rel="noopener">Google Privacy Policy</a>
          </p>
        </>
      )}
    </dialog>
  );
}
