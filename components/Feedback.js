'use client';

import { useRef, useState } from 'react';
import { LANGUAGES } from '../lib/i18n';

const TEXT = {
  en: { button: 'Feedback', title: 'Send feedback', message: 'What should we add or fix?', contact: 'Email, if you would like a reply (optional)', send: 'Send', thanks: 'Thank you! We got it.', too_many: 'Too many messages. Please try again later.', failed: 'Could not send. Please try again.' },
  zh: { button: '意见反馈', title: '提建议', message: '希望增加或改进什么？', contact: '想收到回复的话留个邮箱（选填）', send: '提交', thanks: '收到了，谢谢！', too_many: '提交太频繁了，请稍后再试。', failed: '提交失败，请再试一次。' },
  ja: { button: 'ご意見', title: 'ご意見を送る', message: '追加・改善してほしいことは？', contact: '返信を希望する場合はメール（任意）', send: '送信', thanks: '受け取りました。ありがとうございます！', too_many: '送信が多すぎます。しばらくしてからお試しください。', failed: '送信できませんでした。もう一度お試しください。' },
  fr: { button: 'Vos idées', title: 'Envoyer un avis', message: 'Que faut-il ajouter ou corriger ?', contact: 'E-mail si vous souhaitez une réponse (facultatif)', send: 'Envoyer', thanks: 'Bien reçu, merci !', too_many: 'Trop de messages. Réessayez plus tard.', failed: 'Envoi impossible. Réessayez.' },
};

export default function Feedback({ lang, email }) {
  const t = LANGUAGES[lang];
  const f = TEXT[lang] ?? TEXT.en;
  const dialog = useRef(null);
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState(null); // null：没改过，登录时默认用账号邮箱
  const [state, setState] = useState(''); // ''、'busy'、'thanks'、'too_many'、'failed'

  async function send(e) {
    e.preventDefault();
    setState('busy');
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message, contact: contact ?? email ?? '', lang }),
      });
      if (!res.ok) return setState(res.status === 429 ? 'too_many' : 'failed');
      setMessage('');
      setState('thanks');
    } catch {
      setState('failed');
    }
  }

  return (
    <>
      <button className="about-link" onClick={() => { setState(''); dialog.current.showModal(); }}>💬 {f.button}</button>
      <dialog ref={dialog} className="account feedback" aria-label={f.title}>
        <header>
          <h2>{f.title}</h2>
          <button onClick={() => dialog.current.close()} aria-label={t.close}>✕</button>
        </header>
        {state === 'thanks' ? (
          <p>{f.thanks}</p>
        ) : (
          <form onSubmit={send}>
            <textarea required rows={6} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={f.message} aria-label={f.message} />
            <input type="email" maxLength={200} value={contact ?? email ?? ''} onChange={(e) => setContact(e.target.value)} placeholder={f.contact} aria-label={f.contact} />
            <button type="submit" className="primary" disabled={state === 'busy'}>{f.send}</button>
          </form>
        )}
        {(state === 'too_many' || state === 'failed') && <p className="message" role="alert">{f[state]}</p>}
      </dialog>
    </>
  );
}
