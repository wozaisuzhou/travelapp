'use client';

import { useState } from 'react';

const SHOWN = 3;

// 清单先露出前几个，其余点“查看全部”展开
export default function Preview({ items, more, less, children }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul>{(all ? items : items.slice(0, SHOWN)).map(children)}</ul>
      {items.length > SHOWN && (
        <button className="more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? less : more(items.length)}
        </button>
      )}
    </>
  );
}
