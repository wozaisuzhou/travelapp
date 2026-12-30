'use client';

import { useState } from 'react';
import { LANGUAGES } from '../../lib/i18n';

// 第一次发内容前起一个公开昵称
export default function Nickname({ lang, act }) {
  const t = LANGUAGES[lang].c;
  const [name, setName] = useState('');
  return (
    <form onSubmit={(e) => { e.preventDefault(); act({ action: 'nickname', nickname: name }); }}>
      <input required minLength={2} maxLength={20} value={name} onChange={(e) => setName(e.target.value)} placeholder={t.nickname} aria-label={t.nickname} />
      <button type="submit">{t.ok}</button>
    </form>
  );
}
