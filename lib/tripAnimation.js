// 路线动画的公共部分：页面播放和视频导出共用
import { distanceKm } from './routes';

export const line = (parts) => ({
  type: 'FeatureCollection',
  features: parts
    .filter(({ coords }) => coords.length > 1)
    .map(({ coords, mode }) => ({
      type: 'Feature',
      properties: { mode },
      geometry: { type: 'LineString', coordinates: coords },
    })),
});

const isTrain = ['==', ['get', 'mode'], 'train'];
const notTrain = ['!=', ['get', 'mode'], 'train'];

export function addRouteLayers(map) {
  if (map.getSource('route')) return;
  const layout = { 'line-cap': 'round', 'line-join': 'round' };
  map.addSource('route', { type: 'geojson', data: line([]) });
  map.addSource('trail', { type: 'geojson', data: line([]) });
  const add = (id, source, filter, paint) =>
    map.addLayer({ id, type: 'line', source, filter, layout, paint });
  add('route', 'route', notTrain, { 'line-color': '#4a3b32', 'line-width': 3, 'line-dasharray': [1, 2] });
  add('trip-rail', 'route', isTrain, { 'line-color': '#4a3b32', 'line-width': 7 });
  add('trail', 'trail', notTrain, { 'line-color': '#ff4d6d', 'line-width': 5 });
  add('trip-rail-trail', 'trail', isTrain, { 'line-color': '#ff4d6d', 'line-width': 7 });
  // 铁轨上的白色枕木
  map.addLayer({
    id: 'trip-rail-ties', type: 'line', source: 'route', filter: isTrain,
    paint: { 'line-color': '#fff', 'line-width': 3, 'line-dasharray': [2, 2] },
  });
}

// 按距离（公里）在折线上取位置
export function walker(coords) {
  const lengths = [0];
  for (let i = 1; i < coords.length; i++) lengths.push(lengths[i - 1] + distanceKm(coords[i - 1], coords[i]));
  const total = lengths.at(-1) || 1;

  function locate(km) {
    const target = Math.max(0, Math.min(total, km));
    let low = 1;
    let high = coords.length - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (lengths[mid] < target) low = mid + 1;
      else high = mid;
    }
    const [a, b] = [coords[low - 1], coords[low]];
    const t = Math.min(1, (target - lengths[low - 1]) / (lengths[low] - lengths[low - 1] || 1));
    return { index: low, point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] };
  }

  const at = (km) => locate(km).point;

  // 朝向取车身前后两端的连线，小弯道不会让车身抖动。按墨卡托投影计算
  function heading(km, halfLength) {
    const start = Math.max(0, Math.min(km - halfLength, total - 2 * halfLength));
    const [a, b] = [at(start), at(start + 2 * halfLength)];
    const y = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * (180 / Math.PI);
    return (Math.atan2(b[0] - a[0], y(b[1]) - y(a[1])) * 180) / Math.PI;
  }

  const travelled = (km) => {
    const { index, point } = locate(km);
    return [...coords.slice(0, index), point];
  };

  return { total, at, heading, travelled };
}

// 当前缩放下一个像素代表多少公里
export const kmPerPixel = (map, lat) => (40075 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom());

// 起步和到达时各用 15% 的时间加减速，中间匀速
export function ease(t) {
  const r = 0.15;
  if (t < r) return (t * t) / (2 * r * (1 - r));
  if (t > 1 - r) return 1 - ((1 - t) * (1 - t)) / (2 * r * (1 - r));
  return (t - r / 2) / (1 - r);
}

// 一段路线的镜头缩放级别和播放时长（毫秒）
export const legZoom = (leg) => Math.max(2, Math.min(9, Math.log2(20000 / Math.max(leg.km, 1)) + 2));
export const legDuration = (leg) => Math.min(12000, 4000 + Math.sqrt(leg.km) * 90);

// 镜头跟随前后一段路的平均位置，弯道处不会跟着左右晃
export function followCenter(path, head, unit) {
  const around = [-4, -2, 0, 2, 4].map((k) => path.at(head + k * 30 * unit));
  return [0, 1].map((axis) => around.reduce((sum, p) => sum + p[axis], 0) / around.length);
}

// 累计整段旅程：之前各段 + 本段按已走距离折算
export function travelled(legs, index, share) {
  const before = legs.slice(0, index);
  return {
    hours: before.reduce((sum, l) => sum + l.hours, 0) + legs[index].hours * share,
    km: before.reduce((sum, l) => sum + l.km, 0) + legs[index].km * share,
  };
}
