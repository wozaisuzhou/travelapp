// 轮船航线的计算。服务器接口和 scripts/precompute-sea-routes.mjs 共用
import { NoRouteError, SnapFailedError, seaRoute } from 'searoute-ts';
import { unwrap } from './geo.js';
import { followWater } from './waterPath.js';

// 两地之间不通航时返回 null；网络等错误会抛出
export async function computeSeaRoute(from, to) {
  let route;
  try {
    route = seaRoute(from, to, { units: 'kilometers' });
  } catch (error) {
    if (error instanceof NoRouteError || error instanceof SnapFailedError) return null;
    throw error;
  }
  const { length, originSnapKm, destinationSnapKm } = route.properties;
  // 离最近航道太远，说明是内陆城市
  if (Math.max(originSnapKm, destinationSnapKm) > 150) return null;
  const nodes = unwrap([from, ...route.geometry.coordinates]).slice(1);
  const coords = await followWater(from, nodes, unwrap([from, to])[1]);
  const km = length + originSnapKm + destinationSnapKm;
  return { coords: unwrap(coords), km, hours: km / 35 };
}
