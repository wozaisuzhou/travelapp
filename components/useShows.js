'use client';

import { useEffect, useMemo, useState } from 'react';
import { showPlans, toShow } from '../lib/media';
import { placeImage } from '../lib/placeImage';
import { displayName } from '../lib/names';

// 每一路段走完要展示的内容。清单里的景点、美食先显示名字卡片，图片找到后换成图片
export function useShows(segments, points, media, lang) {
  const listed = JSON.stringify(points.map((p) => p.todo ?? 0)); // 清单改了路线不变，也要重新算
  const plans = useMemo(() => showPlans(segments, points, media, (p) => displayName(p, lang)), [segments, listed, media, lang]);
  const [found, setFound] = useState({});
  useEffect(() => {
    let stale = false;
    for (const entry of plans.flat()) {
      if (!entry.search) continue;
      placeImage(entry.search, entry.place, lang).then(
        (image) => !stale && image && setFound((all) => (all[entry.id] ? all : { ...all, [entry.id]: image })),
      );
    }
    return () => {
      stale = true;
    };
  }, [plans, lang]);
  return useMemo(() => plans.map((list) => list.map((entry) => toShow(entry, found[entry.id]))), [plans, found]);
}
