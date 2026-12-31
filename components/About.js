'use client';

import { useEffect, useRef, useState } from 'react';
import { CONTACT_EMAIL, TEAM } from '../lib/about';
import { LANGUAGES } from '../lib/i18n';
import LegalLinks from './LegalLinks';

function AboutDialog({ lang, onClose }) {
  const t = LANGUAGES[lang];
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);
  const pick = (text) => text?.[lang] ?? text?.en;

  return (
    <dialog ref={ref} className="account about" onClose={onClose} aria-label={t.about.title}>
      <header>
        <h2>{t.about.title}</h2>
        <button onClick={onClose} aria-label={t.close}>✕</button>
      </header>
      <img className="studio-logo" src="/brand/studio-logo.svg" alt="SHUNJI Studio" />
      <p className="lead">{t.about.headline}</p>
      <p>{t.about.intro}</p>
      <ol>
        {t.about.steps.map((step) => <li key={step}>{step}</li>)}
      </ol>
      {TEAM.length > 0 && (
        <>
          <h3>{t.about.team}</h3>
          <ul>
            {TEAM.map((person) => (
              <li key={person.name}>
                <b>{person.name}</b> · {pick(person.role)}
                {person.bio && <small>{pick(person.bio)}</small>}
              </li>
            ))}
          </ul>
        </>
      )}
      {CONTACT_EMAIL && (
        <p>
          {t.about.contact}: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </p>
      )}
      <LegalLinks lang={lang} />
    </dialog>
  );
}

export default function AboutLink({ lang }) {
  const t = LANGUAGES[lang];
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="about-link" onClick={() => setOpen(true)}>{t.about.title}</button>
      {open && <AboutDialog lang={lang} onClose={() => setOpen(false)} />}
    </>
  );
}
