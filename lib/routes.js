// 路线计算：飞机走大圆弧线，汽车走公路（OSRM），火车走铁轨（OpenRailRouting），轮船走航道（searoute-ts）
import { findCity } from './cities';
import { unwrap } from './geo';
const RAD = Math.PI / 180;

export function distanceKm([lng1, lat1], [lng2, lat2]) {
  const a =
    Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 +
    Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(((lng2 - lng1) * RAD) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

// 去掉铁轨数据里的细小锯齿和股道折返（Douglas-Peucker），再把拐角磨圆（Chaikin）
export function smooth(coords, tolerance) {
  const keep = new Set([0, coords.length - 1]);
  const stack = [[0, coords.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    const [ax, ay] = coords[first];
    const dx = coords[last][0] - ax;
    const dy = coords[last][1] - ay;
    let worst = 0;
    let index = 0;
    for (let i = first + 1; i < last; i++) {
      const [px, py] = coords[i];
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
      if (d > worst) [worst, index] = [d, i];
    }
    if (worst > tolerance) {
      keep.add(index);
      stack.push([first, index], [index, last]);
    }
  }
  let line = [...keep].sort((a, b) => a - b).map((i) => coords[i]);
  for (let round = 0; round < 3; round++) {
    const next = [line[0]];
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      next.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    next.push(line.at(-1));
    line = next;
  }
  return line;
}

export function greatCircle(from, to, steps = 128) {
  const vector = ([lng, lat]) => [
    Math.cos(lat * RAD) * Math.cos(lng * RAD),
    Math.cos(lat * RAD) * Math.sin(lng * RAD),
    Math.sin(lat * RAD),
  ];
  const a = vector(from);
  const b = vector(to);
  const angle = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
  if (angle < 1e-6) return [from, to];
  const coords = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const p = Math.sin((1 - t) * angle) / Math.sin(angle);
    const q = Math.sin(t * angle) / Math.sin(angle);
    const [x, y, z] = [0, 1, 2].map((k) => p * a[k] + q * b[k]);
    return [Math.atan2(y, x) / RAD, Math.atan2(z, Math.hypot(x, y)) / RAD];
  });
  return unwrap(coords);
}

// 服务正常、但两地之间确实没有路线
export class NoRoute extends Error {}

async function roadRoute(from, to) {
  const res = await fetch(
    `https://router.project-osrm.org/route/v1/driving/${from};${to}?overview=simplified&geometries=geojson`,
  );
  const json = await res.json();
  if (json.code === 'NoRoute' || json.code === 'NoSegment') throw new NoRoute();
  if (json.code !== 'Ok') throw new Error(json.code);
  const [route] = json.routes;
  // 起终点离公路太远（例如在海上）时，结果没有意义
  if (json.waypoints.some((w) => w.distance > 20000)) throw new NoRoute();
  return { coords: route.geometry.coordinates, km: route.distance / 1000, hours: route.duration / 3600 };
}

// 铁路路线要从车站附近出发，市中心坐标常常吸附到不连通的地铁线上。[经度, 纬度]
export const MAIN_STATIONS = {
  paris: [2.3744, 48.8443], tokyo: [139.7671, 35.6812], beijing: [116.3786, 39.8652],
  newyork: [-73.9935, 40.7506], london: [-0.1261, 51.5314], sydney: [151.2067, -33.8832],
  rome: [12.5018, 41.9009], cairo: [31.2473, 30.0626], rio: [-43.1913, -22.904],
  bangkok: [100.541, 13.8045], istanbul: [28.7664, 41.0186], sanfrancisco: [-122.3947, 37.7765],
  chengdu: [104.1412, 30.6296], shanghai: [121.3198, 31.1944], xian: [108.9386, 34.3766],
  hongkong: [114.165, 22.304], taipei: [121.517, 25.0478], seoul: [126.9706, 37.5547],
  kyoto: [135.7588, 34.9858], osaka: [135.5002, 34.7335], singapore: [103.7865, 1.437],
  barcelona: [2.14, 41.379], amsterdam: [4.9003, 52.3791],
};

// 其他城市：直接用原坐标失败后，查最近的火车站
async function nearestStation([lng, lat]) {
  const query = `[out:json][timeout:15];
node(around:20000,${lat},${lng})[railway=station][station!=subway][station!=light_rail][wikidata];
out 40;`;
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    body: new URLSearchParams({ data: query }),
  });
  if (!res.ok) throw new Error(`Overpass ${res.status}`);
  const stations = (await res.json()).elements.map((e) => [e.lon, e.lat]);
  if (!stations.length) throw new NoRoute();
  return stations.sort((a, b) => distanceKm(a, [lng, lat]) - distanceKm(b, [lng, lat]))[0];
}

async function railRequest(from, to) {
  // tgv_all 能连上一些 all_tracks 连不上的跨国线路
  for (const profile of ['all_tracks', 'tgv_all']) {
    const query = new URLSearchParams([
      ['point', `${from[1]},${from[0]}`],
      ['point', `${to[1]},${to[0]}`],
      ['profile', profile],
      ['points_encoded', 'false'],
      ['instructions', 'false'],
      ['way_point_max_distance', '200'],
    ]);
    const res = await fetch(`https://routing.openrailrouting.org/route?${query}`);
    if (res.status === 400) continue; // 这种配置下不连通
    if (!res.ok) throw new Error(`OpenRailRouting ${res.status}`);
    const [path] = (await res.json()).paths;
    return { coords: path.points.coordinates, km: path.distance / 1000, hours: path.time / 3.6e6 };
  }
  throw new NoRoute();
}

async function railRoute(from, to) {
  const known = (point) => MAIN_STATIONS[findCity(...point)?.id];
  const start = known(from) ?? from;
  const end = known(to) ?? to;
  let leg;
  try {
    leg = await railRequest(start, end);
  } catch (error) {
    if (!(error instanceof NoRoute) || (known(from) && known(to))) throw error;
    leg = await railRequest(known(from) ?? (await nearestStation(from)), known(to) ?? (await nearestStation(to)));
  }
  // 轨迹从车站出发，不再从市中心拉直线过去
  return { ...leg, coords: smooth(unwrap(leg.coords), (leg.km * 0.0012) / 111) };
}

// 精选城市之间的航线已经预先算好，直接读文件
async function precomputed(from, to) {
  const ids = [from, to].map((point) => {
    const city = findCity(...point);
    return city && distanceKm(point, [city.lng, city.lat]) < 5 ? city.id : null;
  });
  if (!ids[0] || !ids[1] || ids[0] === ids[1]) return undefined;
  const reversed = ids[0].localeCompare(ids[1]) > 0;
  try {
    const res = await fetch(`/sea-routes/${(reversed ? [ids[1], ids[0]] : ids).join('_')}.json`);
    if (!res.ok) return undefined;
    const data = await res.json();
    return data && reversed ? { ...data, coords: unwrap(data.coords.toReversed()) } : data;
  } catch {
    return undefined; // 读不到就现场计算
  }
}

async function seaRouteLeg(from, to) {
  let leg = await precomputed(from, to);
  if (leg === undefined) {
    // 其他路线由自己的服务器计算并缓存
    const res = await fetch(`/api/sea-route?${new URLSearchParams({ from, to })}`);
    if (!res.ok) throw new Error(`sea-route ${res.status}`);
    leg = await res.json();
  }
  if (!leg) throw new NoRoute();
  // 服务器按约 1 公里取整坐标，首尾补回准确位置
  return { ...leg, coords: unwrap([from, ...leg.coords, to]) };
}

const ROUTERS = { car: roadRoute, train: railRoute, ship: seaRouteLeg };
const cache = new Map();

function flight(from, to) {
  const km = distanceKm(from, to);
  return { mode: 'plane', coords: greatCircle(from, to), km, hours: km / 800 + 0.5 };
}

// 单独算一段。走不通时抛错；“确实没有路线”也缓存起来，避免反复请求
export async function routeLeg(from, to, mode) {
  if (mode === 'plane') return flight(from, to);
  const key = `${mode};${from};${to}`;
  if (!cache.has(key)) {
    try {
      cache.set(key, { mode, ...(await ROUTERS[mode](from, to)) });
    } catch (error) {
      if (error instanceof NoRoute) cache.set(key, null);
      throw error; // 服务故障不缓存，下次可以重试
    }
  }
  if (!cache.get(key)) throw new NoRoute();
  return cache.get(key);
}

// 短途没指定交通方式时：有像样的铁路坐火车，其次开车，都不通才飞
async function autoLeg(from, to) {
  try {
    const rail = await routeLeg(from, to, 'train');
    if (rail.km <= 2 * distanceKm(from, to)) return rail;
  } catch {
    // 试开车
  }
  return routeLeg(from, to, 'car').catch(() => flight(from, to));
}

// 把途经点变成一段段路线，modes 是每段的交通方式。查不到路线的路段先显示为飞机，并用 problem 说明原因
export async function buildLegs(points, modes) {
  const legs = [];
  for (let i = 1; i < points.length; i++) {
    const from = [points[i - 1].lng, points[i - 1].lat];
    const to = [points[i].lng, points[i].lat];
    const wanted = modes[i - 1];
    try {
      legs.push(wanted === 'auto' ? await autoLeg(from, to) : await routeLeg(from, to, wanted));
    } catch (error) {
      legs.push({ ...flight(from, to), wanted, problem: error instanceof NoRoute ? 'noRoute' : 'routeFailed' });
    }
  }
  return legs;
}
