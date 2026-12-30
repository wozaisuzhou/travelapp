'use client';

import { useEffect, useState } from 'react';
import { loadMedia, subscribe } from '../lib/media';

// 这台设备上的照片和视频，按地点分组。浏览器不允许存储时就是空的
export function useMedia() {
  const [media, setMedia] = useState({});
  useEffect(() => {
    let stale = false;
    const load = () => loadMedia().then((found) => !stale && setMedia(found), () => {});
    load();
    const stop = subscribe(load);
    return () => {
      stale = true;
      stop();
    };
  }, []);
  return media;
}
