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
    if (res.status === 400 && /unconnected|No suitable edges|No path/i.test(res.body?.message)) return null;
    const { geometry, properties } = expectOk(res).features[0];
    const coords = geometry.coordinates.flat();
    // 起终点离公路太远（例如在海上）时，结果没有意义
    if (distanceKm(from, coords[0]) > 20 || distanceKm(to, coords.at(-1)) > 20) return null;
    const km = properties.distance / 1000;
    // 原始路线点太多，按长短抽稀
    return { coords: simplify(coords, Math.max(0.0002, km * 5e-6)), km, hours: properties.time / 3600 };
  };
}

export async function GET(request) {
  if (tooMany(request)) return fail('too_many', 429);
  const params = new URL(request.url).searchParams;
  const from = parsePoint(params.get('from'));
  const to = parsePoint(params.get('to'));
  if (!from || !to) return fail('bad_request', 400);
  const waypoints = `lonlat:${from}|lonlat:${to}`;
  try {
    const leg = await cached('routing', { waypoints, mode: 'drive' }, shape(from, to));
    return Response.json({ leg });
  } catch (error) {
    console.error('road:', error.message);
    return fail('route_failed', 502);
  }
}
