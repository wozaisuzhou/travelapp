// 开车路线
import { fail } from '../../../lib/server/auth.js';
import { cached, expectOk, tooMany } from '../../../lib/server/geoapify.js';
import { distanceKm } from '../../../lib/routes.js';
import { simplify } from '../../../lib/simplify.js';

function parsePoint(text) {
  const [lng, lat, extra] = (text ?? '').split(',').map((v) => (v.trim() ? Number(v) : NaN));
  if (extra !== undefined || !(Math.abs(lng) <= 180) || !(Math.abs(lat) <= 90)) return null;
  return [Number(lng.toFixed(4)), Number(lat.toFixed(4))];
}

// 返回 null 表示两地之间没有公路
function shape(from, to) {
  return (res) => {
    if (res.status === 400 && /unconnected|No suitable edges|No path|Too long distance/i.test(res.body?.message)) return null;
    const { geometry, properties } = expectOk(res).features[0];
    const coords = geometry.coordinates.flat();
    // 起终点离公路太远（例如在海上）时，结果没有意义
    if (distanceKm(from, coords[0]) > 20 || distanceKm(to, coords.at(-1)) > 20) return null;
    const km = properties.distance / 1000;
    // 原始路线点太多，按长短抽稀
    return { coords: simplify(coords, Math.max(0.0002, km * 5e-6)), km, hours: properties.time / 3600 };
  };
}

// 机场之类的坐标常落在跑道或院区中间，吸附不到公路：往四周挪几百米再试
const NUDGES = [[0.012, 0.006], [-0.012, 0.006], [0.012, -0.006], [-0.012, -0.006]];

async function findRoute(from, to) {
  if (distanceKm(from, to) > 9500) return null; // 服务不算这么长的路线
  const ask = (a, b) => {
    const waypoints = `lonlat:${a}|lonlat:${b}`;
    return cached('routing', { waypoints, mode: 'drive' }, shape(a, b), 'snap');
  };
  const direct = await ask(from, to);
  if (direct) return direct;
  const move = ([lng, lat], [x, y]) => [Number((lng + x).toFixed(4)), Number((lat + y).toFixed(4))];
  // 先挪终点，再挪起点
  for (const end of [1, 0]) {
    for (const nudge of NUDGES) {
      const leg = await ask(end ? from : move(from, nudge), end ? move(to, nudge) : to);
      if (leg) return leg;
    }
  }
  return null;
}

export async function GET(request) {
  if (tooMany(request)) return fail('too_many', 429);
  const params = new URL(request.url).searchParams;
  const from = parsePoint(params.get('from'));
  const to = parsePoint(params.get('to'));
  if (!from || !to) return fail('bad_request', 400);
  try {
    return Response.json({ leg: await findRoute(from, to) });
  } catch (error) {
    console.error('road:', error.message);
    return fail('route_failed', 502);
  }
}
