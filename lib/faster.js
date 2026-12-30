// 找更快的走法（门到门的粗略时间）：开车、火车，或者飞到附近有机场的城市再走地面
import { airportsNear, loadAirports, LONG_HAUL_KM } from './airports';
import { distanceKm, routeLeg } from './routes';

const AIRPORT_HOURS = 2.5; // 提前到机场、登机、取行李
const STATION_HOURS = 0.75;
const NEAR_KM = 30; // 机场这么近就不用单独查地面路线

async function ground(from, to) {
  const km = distanceKm(from, to);
  if (km <= NEAR_KM) return (km * 1.3) / 40;
  return (await routeLeg(from, to, 'car')).hours; // 开不过去会抛错
}

// codes：用户在界面上选中的两端机场，指定了就只用它们
async function byPlane(list, from, to, codes) {
  const at = (p) => [p.lng, p.lat];
  const long = distanceKm(at(from), at(to)) > LONG_HAUL_KM;
  const pick = (place, code) => airportsNear(list, place, long).filter((a) => (code ? a.code === code : !a.alt));
  let best = null;
  for (const a of pick(from, codes?.[0])) {
    for (const b of pick(to, codes?.[1])) {
      const km = distanceKm(at(a), at(b));
      if (a.code === b.code || km < 200) continue;
      // 先用直线距离挑组合，地面路线只查最后选中的
      const rough = (a.km * 1.3) / 60 + km / 800 + 0.5 + (b.km * 1.3) / 60;
      if (!best || rough < best.rough) best = { a, b, km, rough };
    }
  }
  if (!best) return null;
  const { a, b, km } = best;
  const access = await ground(at(from), at(a));
  const egress = await ground(at(b), at(to));
  const air = km / 800 + 0.5;
  return { mode: 'plane', hours: access + AIRPORT_HOURS + air + egress, air, wait: AIRPORT_HOURS, from: a.code, to: b.code, access, egress };
}

const doorToDoor = async (mode, from, to) => {
  const leg = await routeLeg([from.lng, from.lat], [to.lng, to.lat], mode);
  return { mode, hours: leg.hours + (mode === 'car' ? 0 : STATION_HOURS) };
};

// current 是现在选的方式。返回现在大约要多久，以及明显更快（省 1 小时以上）的走法
export async function fasterWays(from, to, current, codes) {
  const list = await loadAirports();
  const tryMode = (mode) => (mode === 'plane' ? byPlane(list, from, to, mode === current ? codes : undefined) : doorToDoor(mode, from, to)).catch(() => null);
  const now = await tryMode(current);
  const others = [];
  // 一个个查，公共路线服务器有频率限制
  for (const mode of ['plane', 'train', 'car'].filter((m) => m !== current)) others.push(await tryMode(mode));
  return { now, ways: others.filter((w) => w && now && w.hours < now.hours - 1).sort((a, b) => a.hours - b.hours) };
}
