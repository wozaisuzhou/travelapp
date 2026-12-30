'use client';

import { useEffect, useRef, useState } from 'react';
import DayPlan from './DayPlan';
import { appsFor, routeUrl } from '../lib/apps';
import { LANGUAGES } from '../lib/i18n';
import { canTranslate, translate } from '../lib/translate';
import { TOPIC_IDS, topicBlocks, travelInfo } from '../lib/travelInfo';

export default function InfoDialog({ place, name, lang, start, hasItem, onToggleItem, onClose }) {
  const t = LANGUAGES[lang];
  const ref = useRef(null);
  const body = useRef(null);
  const [state, setState] = useState({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [topic, setTopic] = useState(start);
  const [translating, setTranslating] = useState(false); // 是否要看译文
  const [done, setDone] = useState({}); // 主题 -> 译好的文字，或 'failed'
  const { lng, lat, englishName } = place;

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
    let stale = false;
    setState({ status: 'loading' });
    travelInfo({ lng, lat, englishName }).then(
      (info) => !stale && setState({ status: 'done', ...info }),
      () => !stale && setState({ status: 'error' }),
    );
    return () => {
      stale = true;
    };
  }, [lng, lat, englishName, attempt]);

  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [topic]);

  const blocks = state.status === 'done' ? topicBlocks(state, topic) : [];

  // 译过一次后，切换主题自动继续翻译
  useEffect(() => {
    if (!translating || done[topic] || !blocks.length) return;
    const texts = blocks.flatMap((b) => b.sections.flatMap((s) => [s.title, s.text || '-']));
    translate(texts, lang, undefined, 'en').then(
      (result) => setDone((all) => ({ ...all, [topic]: result })),
      () => setDone((all) => ({ ...all, [topic]: 'failed' })),
    );
  }, [translating, topic, state]);

  const translated = translating && Array.isArray(done[topic]) ? done[topic] : null;
  let index = 0;
  const apps = state.status === 'done' ? appsFor(state.code, englishName ?? name) : null;
  const appList = (list) => (
    <ul className="apps">
      {list.map((item) => (
        <li key={item.name}>
          <span>{t.info.kinds[item.kind]}</span>
          <a href={item.url} target="_blank" rel="noopener">{item.name} ↗</a>
        </li>
      ))}
    </ul>
  );

  return (
    <dialog ref={ref} className="account info" onClose={onClose} aria-label={t.info.button}>
      <header>
        <h2>🧭 {name}</h2>
        <button onClick={onClose} aria-label={t.close}>✕</button>
      </header>

      <nav>
        {TOPIC_IDS.map((id) => (
          <button key={id} aria-pressed={id === topic} onClick={() => setTopic(id)}>
            {t.info.topics[id]}
          </button>
        ))}
      </nav>

      <div className="info-body" ref={body}>
        {topic === 'plan' && (
          <DayPlan area={{ name, lng, lat }} lang={lang} hasItem={hasItem} onToggleItem={onToggleItem} />
        )}

        {topic !== 'plan' && state.status === 'loading' && <p className="hint">{t.loading}</p>}
        {topic !== 'plan' && state.status === 'error' && (
          <p className="hint">
            {t.info.failed} <button onClick={() => setAttempt(attempt + 1)}>{t.retry}</button>
          </p>
        )}

        {topic === 'visa' && (
          <p className="warn">
            {t.info.visaNote}{' '}
            <a href="https://www.iatatravelcentre.com/" target="_blank" rel="noopener">IATA Travel Centre ↗</a>
          </p>
        )}

        {topic === 'money' && state.rates && (
          <div className="rates">
            <b>{t.info.currency}：{new Intl.DisplayNames([t.htmlLang], { type: 'currency' }).of(state.rates.currency)} ({state.rates.currency})</b>
            {state.rates.list.map(({ from, value }) => (
              <span key={from}>
                1 {from} ≈ {value.toLocaleString(t.htmlLang, { maximumSignificantDigits: 4 })} {state.rates.currency}
              </span>
            ))}
            <small>
              <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a>
            </small>
          </div>
        )}

        {topic === 'apps' && apps && (
          <>
            <p>
              <a href={routeUrl({ lat, lng })} target="_blank" rel="noopener">🧭 {t.info.route} ↗</a>
            </p>
            {apps.local.length > 0 && (
              <>
                <h3>{t.info.local}</h3>
                {appList(apps.local)}
              </>
            )}
            <h3>{t.info.anywhere}</h3>
            {appList(apps.anywhere)}
            <p className="hint">{t.info.appNote}</p>
          </>
        )}

        {topic !== 'apps' && topic !== 'plan' && state.status === 'done' && !blocks.length && <p className="hint">{t.noData}</p>}

        {blocks.length > 0 && lang !== 'en' && canTranslate() && (
          <p>
            <button onClick={() => setTranslating(!translating)}>
              {!translating ? t.c.translate : !done[topic] ? t.c.translating : t.c.showOriginal}
            </button>
            {translating && done[topic] === 'failed' && <span className="hint"> {t.c.translateFailed}</span>}
          </p>
        )}
        {blocks.length > 0 && lang !== 'en' && !canTranslate() && <p className="hint">{t.info.englishOnly}</p>}

        {blocks.map((block) => (
          <section key={`${block.from}-${block.heading}`}>
            <h3>{block.from} · {block.heading}</h3>
            {block.sections.map((section, i) => {
              const title = translated ? translated[index] : section.title;
              const text = translated ? translated[index + 1] : section.text;
              index += 2;
              return (
                <div key={i}>
                  {section.level > 2 && <h4>{title}</h4>}
                  {section.text && <p className="text">{text}</p>}
                </div>
              );
            })}
          </section>
        ))}
      </div>

      {state.status === 'done' && (
        <p className="legal">
          {t.info.source}{' '}
          {[state.city, state.country].filter(Boolean).map((page) => (
            <a key={page.url} href={page.url} target="_blank" rel="noopener">{page.title} </a>
          ))}
          · Wikivoyage, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>
        </p>
      )}
    </dialog>
  );
}
