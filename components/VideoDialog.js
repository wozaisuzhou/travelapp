'use client';

import { useEffect, useRef, useState } from 'react';
import { LANGUAGES } from '../lib/i18n';

// 接口返回的标题带 HTML 实体（如 &#39;）
const decode = (text) => new DOMParser().parseFromString(text, 'text/html').documentElement.textContent;

// 用 YouTube 官方播放器播放；播放器上面不能盖任何东西
export default function VideoDialog({ query, title, lang, onClose }) {
  const t = LANGUAGES[lang];
  const ref = useRef(null);
  const [state, setState] = useState({ status: 'loading' });
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
    let stale = false;
    fetch(`/api/videos?${new URLSearchParams({ q: query, lang })}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
      .then(
        ({ videos }) => !stale && setState({ status: 'done', videos }),
        () => !stale && setState({ status: 'error' }),
      );
    return () => {
      stale = true;
    };
  }, [query, lang]);

  const video = state.videos?.[current];
  const youtube = `https://www.youtube.com/results?${new URLSearchParams({ search_query: query })}`;

  return (
    <dialog ref={ref} className="video account" onClose={onClose} aria-label={title}>
      <header>
        <h2>🎬 {title}</h2>
        <button onClick={onClose} aria-label={t.close}>✕</button>
      </header>

      {state.status === 'loading' && <p className="hint">{t.loading}</p>}
      {state.status === 'error' && <p className="hint">{t.videoLoadFailed}</p>}
      {state.status === 'done' && state.videos?.length === 0 && <p className="hint">{t.noData}</p>}

      {video && (
        <>
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.id)}`}
            title={decode(video.title)}
            allow="encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
          <ul>
            {state.videos.map((item, index) => (
              <li key={item.id}>
                <button aria-pressed={index === current} onClick={() => setCurrent(index)}>
                  {decode(item.title)}
                  <small>{decode(item.channel)}</small>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <a className="outside" href={youtube} target="_blank" rel="noopener">▶ {t.openYouTube}</a>
      <p className="legal">
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">YouTube Terms</a>
        {' · '}
        <a href="http://www.google.com/policies/privacy" target="_blank" rel="noopener">Google Privacy Policy</a>
      </p>
    </dialog>
  );
}
