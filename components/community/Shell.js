'use client';

import { useEffect, useRef } from 'react';

// 大窗口的内容也能直接铺在社区页上：inline 时不用弹窗
export default function Shell({ inline, title, label, closeLabel, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  if (inline) return <section className="board inline" aria-label={label}>{children}</section>;
  return (
    <dialog ref={ref} className="account board" onClose={onClose} aria-label={label}>
      <header>
        <h2>{title}</h2>
        <button onClick={onClose} aria-label={closeLabel}>✕</button>
      </header>
      {children}
    </dialog>
  );
}
