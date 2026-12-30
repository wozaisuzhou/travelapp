'use client';

import { useEffect, useRef, useState } from 'react';
import { LANGUAGES } from '../lib/i18n';

let show;

// 代替浏览器的 confirm()。用法：if (await askConfirm('删除？', '删除')) …
export const askConfirm = (message, action) =>
  new Promise((resolve) => (show ? show({ message, action, resolve }) : resolve(false)));

export function ConfirmHost({ lang }) {
  const t = LANGUAGES[lang];
  const [ask, setAsk] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    show = setAsk;
    return () => {
      show = undefined;
    };
  }, []);

  useEffect(() => {
    if (ask && !ref.current.open) ref.current.showModal(); // 会盖在已经打开的弹窗上面
  }, [ask]);

  if (!ask) return null;
  return (
    <dialog
      ref={ref}
      className="account confirm"
      aria-label={ask.message}
      onClose={() => {
        ask.resolve(ref.current.returnValue === 'yes');
        setAsk(null);
      }}
    >
      <p>{ask.message}</p>
      {/* 取消放前面：打开时默认选中它，按回车不会误删 */}
      <form method="dialog">
        <button value="no">{t.cancel}</button>
        <button value="yes" className="danger">{ask.action}</button>
      </form>
    </dialog>
  );
}
