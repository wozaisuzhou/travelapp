'use client';

import { COMMUNITY } from '../lib/features';
import { useEffect, useRef, useState } from 'react';
import { LANGUAGES } from '../lib/i18n';
import LegalLinks from './LegalLinks';
import { RESET_TEXT } from '../lib/resetText';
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
  const r = RESET_TEXT[lang];
  const [view, setView] = useState(''); // ''、'forgot'（忘记密码）、'sent' 或 'reset'（从邮件链接回来）
  const token = useRef('');

  const reset = () => { setError(''); setPassword(''); setNickname(null); setDeleting(false); setView(''); };

  // 邮件里的链接：/#reset=令牌。读到后从地址栏去掉
  useEffect(() => {
    const read = () => {
      if (!location.hash.startsWith('#reset=')) return;
      token.current = location.hash.slice('#reset='.length);
      history.replaceState(null, '', location.pathname + location.search);
      setView('reset');
      if (!dialog.current.open) dialog.current.showModal();
    };
    read();
    addEventListener('hashchange', read);
    return () => removeEventListener('hashchange', read);
  }, []);

  async function run(action, close = true) {
    setBusy(true);
    setError('');
    try {
      await action();
      if (close) {
        reset();
        dialog.current.close();
      }
    } catch (e) {
      setError([...ERRORS, 'bad_link'].includes(e.message) ? e.message : 'requestFailed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button onClick={() => dialog.current.showModal()} title={user?.email}>
        👤 {user ? (user.nickname ?? defaultNickname(user.email)).slice(0, 12) : t.signIn}
      </button>
      <dialog ref={dialog} className="account" onClose={reset}>
        <header>
          <h2>{view ? r.title : user ? t.account : mode === 'login' ? t.signIn : t.register}</h2>
          <button onClick={() => dialog.current.close()} aria-label={t.close}>✕</button>
        </header>

        {view === 'reset' ? (
          <form onSubmit={(e) => { e.preventDefault(); run(() => account.resetPassword(token.current, password)); }}>
            <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={r.newPassword} aria-label={r.newPassword} autoComplete="new-password" />
            <button type="submit" className="primary" disabled={busy}>{r.save}</button>
          </form>
        ) : !user && view ? (
          <>
            {view === 'sent' ? (
              <p>{r.sent}</p>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); run(async () => { await account.requestReset(email, lang); setView('sent'); }, false); }}>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.email} aria-label={t.email} autoComplete="email" />
                <button type="submit" className="primary" disabled={busy}>{r.send}</button>
              </form>
            )}
            <button className="link" onClick={reset}>{r.back}</button>
          </>
        ) : user ? (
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
            {mode === 'login' && <button className="link" onClick={() => { setError(''); setPassword(''); setView('forgot'); }}>{r.forgot}</button>}
            <p className="hint">{t.guestNote}</p>
            <LegalLinks lang={lang} />
          </>
        )}
        {error && <p className="message" role="alert">{r[error] ?? t[error]}</p>}
      </dialog>
    </>
  );
}
