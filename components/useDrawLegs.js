'use client';

import { useEffect, useState } from 'react';
import { airportsNear, loadAirports, LONG_HAUL_KM } from '../lib/airports';
import { distanceKm, NoRoute, routeLeg } from '../lib/routes';

// 城市离机场、车站、码头超过这么远（公里），地图上把开车那段单独画出来
const AIRPORT_KM = 15;
const STATION_KM = 15;
const NONE = { segments: [], stations: [] };

export const cityKey = (place) => `${place.lng},${place.lat}`;

// 车程太短不用画；开不过去返回空。路线服务器一时查不到时按直线画开车，不能变成直接飞到市区
// airport：去机场的路查不到时也按直线画，飞机只能从机场起落
async function drive(from, to, limit, airport = false) {
  const direct = distanceKm(from, to);
  if (direct <= limit) return null;
  try {
    return await routeLeg(from, to, 'car');
  } catch (error) {
    if (error instanceof NoRoute && !airport) return null;
    return { mode: 'car', coords: [from, to], km: direct * 1.3, hours: (direct * 1.3) / 60 };
  }
}

// 轮船和火车：码头、车站离城市远时，补上开车那一段。
// 海上路线首尾本来各拉一条直线到城市（会穿过陆地），改成开车时要去掉
async function toStations(leg, start, end) {
  const coords = leg.coords;
  const ship = leg.mode === 'ship';
  if (ship && coords.length < 4) return [leg];
  const first = coords[ship ? 1 : 0];
  const last = coords.at(ship ? -2 : -1);
  const [before, after] = await Promise.all([
    drive([start.lng, start.lat], first, STATION_KM),
    drive(last, [end.lng, end.lat], STATION_KM),
  ]);
  if (!before && !after) return [leg];
  if (!ship) return [before, leg, after].filter(Boolean);
  const cut = (before ? distanceKm(coords[0], first) : 0) + (after ? distanceKm(last, coords.at(-1)) : 0);
  const km = Math.max(1, leg.km - cut);
  const sea = { ...leg, coords: coords.slice(before ? 1 : 0, after ? -1 : undefined), km, hours: leg.hours * (km / leg.km) };
  return [before, sea, after].filter(Boolean);
}

// 地图和视频实际要画的路段。离机场、车站、码头远的，拆成 开车 → 乘坐 → 开车。
// 每个小段带 leg（属于行程的第几段）；stations 是拆出来的机场，用来标名字
async function split(legs, points, picked, vias) {
  const list = await loadAirports();
  const segments = [];
  const stations = [];
  for (const [index, leg] of legs.entries()) {
    const whole = () => segments.push({ ...leg, leg: index });
    if (leg.mode === 'ship' || leg.mode === 'train') {
      for (const part of await toStations(leg, points[index], points[index + 1])) segments.push({ ...part, leg: index });
      continue;
    }
    if (leg.mode !== 'plane') {
      whole(); // 开车本来就是门到门
      continue;
    }
    const ends = [points[index], points[index + 1]];
    const ports = ends.map((place) => {
      const near = airportsNear(list, place, leg.km > LONG_HAUL_KM);
      return near.find((a) => a.code === picked?.[cityKey(place)]) ?? near[0];
    });
    const at = (p) => [p.lng, p.lat];
    const apart = (a, b) => distanceKm(at(a), at(b));
    // 去机场加下机后的路比两地直线距离还长（如雷克雅未克 → 维克），坐飞机没有意义，能开车就画开车
    const pointless =
      !ports[0] || !ports[1] || ports[0].code === ports[1].code ||
      apart(ends[0], ports[0]) + apart(ports[1], ends[1]) >= apart(...ends);
    const via = vias?.[index];
    if (pointless && !via) {
      const car = await routeLeg(at(ends[0]), at(ends[1]), 'car').catch(() => null);
      if (car) segments.push({ ...car, leg: index });
      else whole();
      continue;
    }
    // 离机场远的那一头才拆
    const ground = await Promise.all(
      ends.map((place, end) => {
        if (!ports[end]) return null;
        const [from, to] = end ? [ports[1], place] : [place, ports[0]];
        return drive(at(from), at(to), AIRPORT_KM, true);
      }),
    );
    if (!ground[0] && !ground[1] && !via) {
      whole();
      continue;
    }
    // 飞行部分：有转机城市就分两段飞
    const hops = [at(ground[0] ? ports[0] : ends[0])];
    if (via) {
      const hub = airportsNear(list, via, true)[0] ?? via;
      hops.push(at(hub));
      stations.push({ name: hub.code ?? via.name, lng: hub.lng, lat: hub.lat });
    }
    hops.push(at(ground[1] ? ports[1] : ends[1]));
    const air = await Promise.all(hops.slice(1).map((to, i) => routeLeg(hops[i], to, 'plane')));
    // 开车那段记下是哪个机场，路线详情里要写出来
    const [out, back] = ground.map((part, end) => part && { ...part, port: ports[end].code });
    for (const part of [out, ...air, back]) if (part) segments.push({ ...part, leg: index });
    ground.forEach((part, end) => part && stations.push({ name: ports[end].code, lng: ports[end].lng, lat: ports[end].lat }));
  }
  return { segments, stations };
}

// 拆分完成前返回空，播放和导出要等它好了才能点
export function useDrawLegs(legs, points, picked, vias) {
  const [result, setResult] = useState({ for: null, ...NONE });
  const choice = JSON.stringify([picked ?? {}, vias ?? []]);

  useEffect(() => {
    let stale = false;
    if (!legs.length) return;
    split(legs, points, picked, vias).then(
      (value) => !stale && setResult({ for: legs, choice, ...value }),
      // 机场数据加载失败时按原样画
      () => !stale && setResult({ for: legs, choice, segments: legs.map((leg, i) => ({ ...leg, leg: i })), stations: [] }),
    );
    return () => {
      stale = true;
    };
  }, [legs, choice]);

  return result.for === legs && result.choice === choice && legs.length ? result : NONE;
}
