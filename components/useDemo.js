'use client';

import { useState } from 'react';
import { demoPoints } from '../lib/demo';
import { buildLegs } from '../lib/routes';
import { useDrawLegs } from './useDrawLegs';

// 还没有行程的人点一下就能看到动画。示范路线不会存进用户的行程
const MODES = ['plane', 'train'];
const NONE = [];

export function useDemo() {
  const [points] = useState(() => demoPoints(Intl.DateTimeFormat().resolvedOptions().timeZone));
  const [legs, setLegs] = useState(NONE);
  const [wanted, setWanted] = useState(0);
  const { segments, stations } = useDrawLegs(legs, points);
  return {
    segments,
    stations,
    loading: !!wanted && !segments.length,
    playId: segments.length ? wanted : 0,
    play: () => {
      setWanted(Date.now());
      if (!legs.length) buildLegs(points, MODES).then(setLegs);
    },
    stop: () => setWanted(0),
  };
}
