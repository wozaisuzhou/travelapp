'use client';

import { useRef, useState } from 'react';
import { AVATARS, avatarUrl, toAvatarPng } from '../lib/avatars';
import { LANGUAGES } from '../lib/i18n';
import { askConfirm } from './Confirm';

export default function AvatarPicker({ avatar, onChange, lang }) {
  const t = LANGUAGES[lang];
  const [failed, setFailed] = useState(false);
  const dialog = useRef(null);
  const set = (image) => onChange({ image, place: avatar?.place ?? 'above' });

  async function upload(e) {
    const file = e.target.files[0];
    e.target.value = ''; // 允许重复选同一个文件
    if (!file) return;
    setFailed(false);
    try {
      if (file.size > 15e6) throw new Error('too large');
      const bitmap = await createImageBitmap(file);
      set(await toAvatarPng(bitmap));
      bitmap.close();
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <button className="my-icon" onClick={() => dialog.current.showModal()} title={t.myIcon} aria-label={t.myIcon}>
        {avatar ? <img src={avatar.image} alt="" /> : '🙂'}
      </button>
      <dialog ref={dialog} className="account avatars" onClose={() => setFailed(false)}>
        <header>
          <h2>{t.myIcon}</h2>
          <button onClick={() => dialog.current.close()} aria-label={t.close}>✕</button>
        </header>
      <div className="choices">
        <button aria-pressed={!avatar} onClick={async () => avatar && (await askConfirm(t.askDelete(t.myIcon), t.del)) && onChange(null)}>{t.none}</button>
        {Object.keys(AVATARS).map((id) => (
          <button key={id} aria-label={id} onClick={async () => set(await toAvatarPng(avatarUrl(id)))}>
            <img src={avatarUrl(id)} alt="" />
          </button>
        ))}
      </div>
      <label className="upload">
        {t.upload}
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={upload} />
      </label>
      {failed && <p className="message">{t.uploadFailed}</p>}
      {avatar && (
        <select value={avatar.place} onChange={(e) => onChange({ ...avatar, place: e.target.value })} aria-label={t.myIcon}>
          <option value="above">{t.iconAbove}</option>
          <option value="replace">{t.iconReplace}</option>
        </select>
      )}
      </dialog>
    </>
  );
}
