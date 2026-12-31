// Geoapify 请求：密钥只在服务器上用。结果存数据库（条款允许保存），同样的查询不重复扣额度
import { createHash } from 'node:crypto';
import { readCache, writeCache } from './cache.js';

const BASE = 'https://api.geoapify.com/v1';
const MAX_AGE = 180 * 24 * 3600_000; // 城市位置和公路很少变

// 每个访问者每分钟最多 90 次，防止额度被一个人刷光（单机内存）
const recent = new Map();
export function tooMany(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
  const now = Date.now();
  const times = (recent.get(ip) ?? []).filter((time) => now - time < 60_000);
  if (recent.size > 5000) recent.clear();
  recent.set(ip, [...times, now]);
  return times.length >= 90;
}

async function call(path, params) {
  const key = process.env.GEOAPIFY_API_KEY;
  if (!key) throw new Error('GEOAPIFY_API_KEY is not set');
  const url = `${BASE}/${path}?${new URLSearchParams({ ...params, apiKey: key })}`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(path.startsWith('../v2/places') ? 30000 : 15_000) });
    // 免费套餐每秒最多 5 次，超了等一下再试
    if (res.status === 429 && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
      continue;
    }
    return { status: res.status, body: await res.json() };
  }
}

// shape 把原始结果变成要保存和返回的内容
export async function cached(path, params, shape, version = '') {
  const id = `geo-v4:${createHash('sha256').update(`${version}${path}?${new URLSearchParams(params)}`).digest('hex')}`;
  const saved = await readCache(id, MAX_AGE);
  if (saved) return JSON.parse(saved);
  const result = shape(await call(path, params));
  // 大范围查地点时服务超时会返回空列表，空的不存
  if (!(path.includes('places') && !result.length)) await writeCache(id, JSON.stringify(result));
  return result;
}

export function expectOk({ status, body }) {
  if (status !== 200) throw new Error(`Geoapify ${status} ${body?.message ?? ''}`);
  return body;
}
