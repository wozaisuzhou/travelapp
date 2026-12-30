'use client';

import { useEffect, useRef, useState } from 'react';
import { isBuiltIn } from '../lib/names';
import { lookupNames } from '../lib/wikidata';

const near = (a, b) => Math.abs(a.lng - b.lng) < 0.01 && Math.abs(a.lat - b.lat) < 0.01;
const needs = (p) => p && !Object.keys(p.names ?? {}).length && !isBuiltIn(p.name);
const keyOf = (p) => `${p.name}|${p.lng}|${p.lat}`;

// 早先添加的地点只存了一种语言的名字：后台逐个补查。查不到的本次不再查
export function useNameBackfill({ goals, trips }, update) {
  const tried = useRef(new Set());
  const busy = useRef(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (busy.current || tried.current.size >= 50) return;
    const target = [...goals, ...trips.flatMap((t) => [t.home, ...t.stops])].find((p) => needs(p) && !tried.current.has(keyOf(p)));
    if (!target) return;
    busy.current = true;
    tried.current.add(keyOf(target));
    lookupNames(target)
      .then((names) => {
        if (!names) return;
        const fill = (p) => (needs(p) && p.name === target.name && near(p, target) ? { ...p, names } : p);
        update((d) => ({
          ...d,
          goals: d.goals.map(fill),
          trips: d.trips.map((t) => ({ ...t, home: fill(t.home), stops: t.stops.map(fill) })),
        }));
      })
      .catch(() => {}) // 下次打开页面再试
      .finally(() => {
        busy.current = false;
        setRound((n) => n + 1);
      });
  }, [goals, trips, round]);
}
