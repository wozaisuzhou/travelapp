'use client';

import { COMMUNITY } from '../lib/features';
import { useRef, useState } from 'react';
import { LANGUAGES } from '../lib/i18n';
import { NICKNAME_MAX, defaultNickname } from '../lib/nickname';

const ERRORS = ['name_taken', 'bad_nickname', 'bad_email', 'bad_password', 'email_taken', 'wrong_login', 'too_many'];

export default function Account({ account, lang }) {
  const t = LANGUAGES[lang];
  const { user, sync } = account;
  const dialog = useRef(null);
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState(null); // null：还没改过，跟着默认值
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function run(action) {
    setBusy(true);
    setError('');
    try {
      await action();
      setPassword('');
      setNickname(null);
      setDeleting(false);
      dialog.current.close();
    } catch (e) {
      setError(ERRORS.includes(e.message) ? e.message : 'requestFailed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button onClick={() => dialog.current.showModal()} title={user?.email}>
        👤 {user ? (user.nickname ?? defaultNickname(user.email)).slice(0, 12) : t.signIn}
      </button>
      <dialog ref={dialog} className="account" onClose={() => { setError(''); setPassword(''); setNickname(null); setDeleting(false); }}>
        <header>
          <h2>{user ? t.account : mode === 'login' ? t.signIn : t.register}</h2>
          <button onClick={() => dialog.current.close()} aria-label={t.close}>✕</button>
        </header>

        {user ? (
          <>
            <p>{user.email}</p>
            {COMMUNITY && (
              <form onSubmit={(e) => { e.preventDefault(); run(() => account.rename(nickname ?? user.nickname ?? defaultNickname(user.email))); }}>
                <label>
                  {t.nicknameLabel}
                  <input required minLength={2} maxLength={NICKNAME_MAX} value={nickname ?? user.nickname ?? defaultNickname(user.email)} onChange={(e) => setNickname(e.target.value)} />
                </label>
                <button type="submit" disabled={busy}>{t.saveNickname}</button>
              </form>
            )}
            <p className="hint">{sync === 'saving' ? t.saving : sync === 'error' ? t.syncError : t.synced}</p>
            <button className="primary" disabled={busy} onClick={() => run(account.signOut)}>{t.signOut}</button>
            {deleting ? (
              <form onSubmit={(e) => { e.preventDefault(); run(() => account.deleteAccount(password)); }}>
                <p className="message">{t.deleteWarning}</p>
                <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t.password} aria-label={t.password} autoComplete="current-password" />
                <button type="submit" disabled={busy}>{t.deleteAccount}</button>
              </form>
            ) : (
              <button className="link" onClick={() => setDeleting(true)}>{t.deleteAccount}</button>
            )}
          </>
        ) : (
          <>
            <form onSubmit={(e) => { e.preventDefault(); run(() => account.signIn(mode, email, password, nickname ?? undefined)); }}>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.email} aria-label={t.email} autoComplete="email" />
              <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t.passwordHint} aria-label={t.password} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
              {COMMUNITY && mode === 'register' && (
                <label>
                  {t.nicknameLabel}
                  <input minLength={2} maxLength={NICKNAME_MAX} value={nickname ?? defaultNickname(email)} onChange={(e) => setNickname(e.target.value)} />
                </label>
              )}
              <button type="submit" className="primary" disabled={busy}>{mode === 'login' ? t.signIn : t.register}</button>
            </form>
            <button className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
              {mode === 'login' ? t.needAccount : t.haveAccount}
            </button>
            <p className="hint">{t.guestNote}</p>
          </>
        )}
        {error && <p className="message" role="alert">{t[error]}</p>}
      </dialog>
    </>
  );
}
