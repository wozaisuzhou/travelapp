import { distanceKm } from './routes';

// 地球背面的点：投影到屏幕再反算回来，会落在正面的另一个位置
export function onFarSide(map, point, lngLat) {
  const back = map.unproject(point);
  return distanceKm([back.lng, back.lat], lngLat) > 100;
}
