// 城市附近的机场（数据：OurAirports，公共领域）。public/airports.json 每行 [代码, 名称, 经度, 纬度, 是否大型]
import { distanceKm } from './routes';

let loading;
export const loadAirports = () =>
  (loading ??= fetch('/airports.json')
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
    .catch((error) => {
      loading = undefined; // 下次再试
      throw error;
    }));

export const LONG_HAUL_KM = 1500;

// 返回几个可选机场，第一个是默认。150 公里内有大机场就用大机场（最多 3 个）；否则用最近的。
// 长途航班再补上 300 公里内的大机场：本地机场在 100 公里内仍默认用本地的；
// 本地那个太远时（比如冰岛维克）改为默认大机场，小机场标成 alt 只供手动选
export function airportsNear(list, { lng, lat }, longHaul = false) {
  const near = list
    .map(([code, name, x, y, large]) => ({ code, name, large, lng: x, lat: y, km: distanceKm([lng, lat], [x, y]) }))
    .filter((a) => a.km <= 300)
    .sort((a, b) => a.km - b.km);
  const large = near.filter((a) => a.large && a.km <= 150).slice(0, 3);
  if (large.length) return large;
  const local = near[0];
  if (!local) return [];
  const big = longHaul ? near.filter((a) => a.large && a !== local).slice(0, 2) : [];
  if (!big.length) return [local];
  return local.km <= 100 ? [local, ...big] : [...big, { ...local, alt: true }];
}
