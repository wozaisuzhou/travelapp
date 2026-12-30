'use client';

import { useEffect, useState } from 'react';
import { findCity } from '../lib/cities';
import { reverseGeocode } from '../lib/geocode';
import { displayName } from '../lib/names';
import { buildLegs, distanceKm } from '../lib/routes';
import { useDrawLegs } from './useDrawLegs';

const NONE = [];

export const toStop = ({ name, names, lng, lat }) => ({ name, lng, lat, ...(names && { names }) });

export { displayName as placeName };

// trip 是当前选中的行程；updateTrip(id, 修改函数) 负责保存
export function useTrip(lang, trip, updateTrip) {
  const [locating, setLocating] = useState(false);
  const [locateFailed, setLocateFailed] = useState(false);
  const [result, setResult] = useState({ key: '', legs: NONE });
  const [playId, setPlayId] = useState(0);
  const [legIndex, setLegIndex] = useState(0);
  const { home, stops, mode, roundTrip } = trip;

  const points = home && stops.length ? [home, ...stops, ...(roundTrip ? [home] : [])] : NONE;
  // 每段可以单独指定交通方式；没指定的用整个行程的
  // 默认是飞机时，500 公里内的段自动改走地面
  const modes = points.slice(1).map((to, i) => {
    const chosen = i < stops.length ? stops[i].mode : trip.returnMode;
    if (chosen) return chosen;
    const short = distanceKm([points[i].lng, points[i].lat], [to.lng, to.lat]) < 500;
    return mode === 'plane' && short ? 'auto' : mode;
  });
  const [retry, setRetry] = useState(0);
  const key = points.length ? `${retry}|${modes}|${points.map((p) => `${p.lng},${p.lat}`).join('|')}` : '';
  const ready = result.key === key;
  const legs = ready ? result.legs : NONE;
  // 转机城市也画在地图上
  const vias = points.slice(1).map((_, i) => {
    const ticket = i < stops.length ? stops[i].ticket : trip.returnTicket;
    return ticket?.connect ? ticket.via : undefined;
  });
  const draw = useDrawLegs(legs, points, trip.airports, vias); // 地图和视频画的路段

  // 切换行程时停止播放
  useEffect(() => {
    setPlayId(0);
    setLocateFailed(false);
  }, [trip.id]);

  useEffect(() => {
    let stale = false;
    if (!key) setResult({ key: '', legs: NONE });
    else buildLegs(points, modes).then((built) => !stale && setResult({ key, legs: built }));
    return () => {
      stale = true;
    };
  }, [key]);

  function locate() {
    if (!navigator.geolocation) return setLocateFailed(true);
    setLocating(true);
    const { id } = trip; // 定位期间用户可能切换了行程
    setLocateFailed(false);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        // 只保留两位小数（约 1 公里），城市级别已经够用
        const lng = Number(coords.longitude.toFixed(2));
        const lat = Number(coords.latitude.toFixed(2));
        let name = `${lat}, ${lng}`;
        let names;
        try {
          const found = await reverseGeocode(lng, lat, lang);
          name = found.name ?? name;
          names = found.names;
        } catch {
          // 查不到地名时显示坐标
        }
        setPlayId(0);
        updateTrip(id, () => ({ home: toStop({ name, names, lng, lat }) }));
        setLocating(false);
      },
      () => {
        setLocating(false);
        setLocateFailed(true);
      },
      { timeout: 10000, maximumAge: 600000 },
    );
  }

  // 修改行程时停止正在播放的动画
  function update(change) {
    setPlayId(0);
    updateTrip(trip.id, change);
  }

  const near = (a, b) => distanceKm([a.lng, a.lat], [b.lng, b.lat]) < 1;

  // 同一个地方：同一座精选城市，或相距 10 公里以内
  const sameArea = (a, b) => {
    const city = findCity(a.lng, a.lat);
    return city ? city === findCity(b.lng, b.lat) : distanceKm([a.lng, a.lat], [b.lng, b.lat]) < 10;
  };
  const sameItem = (a, b) => a.kind === b.kind && displayName(a, 'en') === displayName(b, 'en');
  const hasItem = (area, item) =>
    [home, ...stops].some((s) => s && sameArea(s, area) && s.todo?.some((x) => sameItem(x, item)));
  const without = (s, item) => ({ ...s, todo: s.todo?.filter((x) => !sameItem(x, item)) });

  // 景点和美食记在所在的那一站下面；行程里还没有这个地方就先加上
  function toggleItem(area, item) {
    update((t) => {
      if (hasItem(area, item)) {
        const drop = (s) => (s && sameArea(s, area) ? without(s, item) : s);
        return { home: drop(t.home), stops: t.stops.map(drop) };
      }
      const add = (s) => ({ ...s, todo: [...(s.todo ?? []), item] });
      const index = t.stops.findIndex((s) => sameArea(s, area));
      if (index >= 0) return { stops: t.stops.map((s, i) => (i === index ? add(s) : s)) };
      if (t.home && sameArea(t.home, area)) return { home: add(t.home) };
      return { stops: [...t.stops, add(toStop(area))] };
    });
  }

  // 修改某一站；index 为 -1 表示出发地
  const changePlace = (index, change) =>
    update((t) =>
      index < 0 ? { home: change(t.home) } : { stops: t.stops.map((s, i) => (i === index ? change(s) : s)) },
    );

  return {
    setCost: (index, key, amount) => changePlace(index, (s) => ({ ...s, costs: { ...s.costs, [key]: amount } })),
    setItemCost: (index, item, amount) =>
      changePlace(index, (s) => ({ ...s, todo: s.todo.map((x) => (sameItem(x, item) ? { ...x, cost: amount } : x)) })),
    // index 等于站数时是回程
    setDate: (index, date) =>
      update((t) =>
        index < t.stops.length
          ? { stops: t.stops.map((s, i) => (i === index ? { ...s, date: date || undefined } : s)) }
          : { returnDate: date || undefined },
      ),
    returnDate: trip.returnDate,
    returnTime: trip.returnTime,
    returnTicket: trip.returnTicket,
    draw,
    airports: trip.airports,
    setAirport: (key, code) => update((t) => ({ airports: { ...t.airports, [key]: code } })),
    // 机票信息只改传进来的那几项
    setTicket: (index, patch) =>
      update((t) =>
        index < t.stops.length
          ? { stops: t.stops.map((s, i) => (i === index ? { ...s, ticket: { ...s.ticket, ...patch } } : s)) }
          : { returnTicket: { ...t.returnTicket, ...patch } },
      ),
    setTime: (index, time) =>
      update((t) =>
        index < t.stops.length
          ? { stops: t.stops.map((s, i) => (i === index ? { ...s, time: time || undefined } : s)) }
          : { returnTime: time || undefined },
      ),
    returnMode: trip.returnMode,
    // value 为 undefined 时跟随整个行程
    setLegMode: (index, value) =>
      update((t) =>
        index < t.stops.length
          ? { stops: t.stops.map((s, i) => (i === index ? { ...s, mode: value } : s)) }
          : { returnMode: value },
      ),
    budget: trip.budget,
    notes: trip.notes ?? '',
    setNotes: (notes) => updateTrip(trip.id, () => ({ notes: notes || undefined })), // 打字时不打断正在播放的动画
    setBudget: (budget) => update(() => ({ budget })),
    hasItem,
    itemsAt: (area) => [home, ...stops].filter((s) => s && sameArea(s, area)).flatMap((s) => s.todo ?? []),
    hasStop: (area) => stops.some((s) => sameArea(s, area)),
    toggleItem,
    // index 为 -1 表示出发地
    removeItem: (index, item) =>
      update((t) =>
        index < 0 ? { home: without(t.home, item) } : { stops: t.stops.map((s, i) => (i === index ? without(s, item) : s)) },
      ),
    home, stops, mode, roundTrip, points, legs, ready, playId, legIndex,
    locating, locateFailed, locate, setLegIndex,
    setHome: (place) => update(() => ({ home: toStop(place) })),
    addStop: (place) =>
      update((t) => {
        const last = t.stops.at(-1) ?? t.home;
        return { stops: last && near(last, place) ? t.stops : [...t.stops, toStop(place)] };
      }),
    removeStop: (index) => update((t) => ({ stops: t.stops.filter((_, i) => i !== index) })),
    moveStop: (index) =>
      update((t) => {
        const next = [...t.stops];
        [next[index - 1], next[index]] = [next[index], next[index - 1]];
        return { stops: next };
      }),
    setMode: (value) => {
      setRetry((n) => n + 1); // 再点一次交通方式可重试失败的路线
      // 换成别的方式时，各段单独的选择一起清掉
      // 点了某种方式就是每一段都用它，包括本来自动走地面的短途
      update((t) => ({ mode: value, returnMode: value, stops: t.stops.map((s) => ({ ...s, mode: value })) }));
    },
    setRoundTrip: (value) => update(() => ({ roundTrip: value })),
    play: () => {
      setLegIndex(0);
      setPlayId(Date.now());
    },
    stop: () => setPlayId(0),
  };
}
