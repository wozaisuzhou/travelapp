'use client';

import { useEffect, useRef, useState } from 'react';
import { LANGUAGES } from '../lib/i18n';
import VideoExport from './VideoExport';

function VideoDialog({ onClose, ...props }) {
  const t = LANGUAGES[props.lang];
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);
  return (
    // 关掉窗口会取消正在进行的导出
    <dialog ref={ref} className="account" onClose={onClose} aria-label={t.exportMp4}>
      <header>
        <h2>🎬 {t.vButton}</h2>
        <button onClick={onClose} aria-label={t.close}>✕</button>
      </header>
      <VideoExport {...props} />
    </dialog>
  );
}

// 地图上的导出按钮
export default function VideoButton(props) {
  const t = LANGUAGES[props.lang];
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="video-open" onClick={() => setOpen(true)}>🎬 {t.vButton}</button>
      {open && <VideoDialog {...props} onClose={() => setOpen(false)} />}
    </>
  );
}
