// 在服务器上计算轮船航线。结果缓存在数据库；水域瓦片缓存在磁盘（Vercel 上只有 /tmp 能写）
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { computeSeaRoute } from '../../../lib/seaRoute.js';
import { readCache, writeCache } from '../../../lib/server/cache.js';
import { setTileStore } from '../../../lib/waterPath.js';

const CACHE = process.env.VERCEL ? path.join(tmpdir(), 'travel-cache') : path.join(process.cwd(), '.cache');

async function read(file) {
  try {
    return await readFile(path.join(CACHE, file));
  } catch {
    return null;
  }
}

// 先写临时文件再改名，避免读到写了一半的内容
async function write(file, data) {
  const target = path.join(CACHE, file);
  try {
    await mkdir(path.dirname(target), { recursive: true });
    const temp = `${target}.${process.pid}.tmp`;
    await writeFile(temp, data);
    await rename(temp, target);
  } catch (error) {
    console.warn('sea-route cache:', error.message); // 存不下不影响返回结果
  }
}

setTileStore({
  get: (key) => read(`tiles/${key}.pbf`),
  set: (key, bytes) => write(`tiles/${key}.pbf`, bytes),
});

// "经度,纬度"，保留两位小数（约 1 公里），附近的请求共用缓存
function parsePoint(text) {
  const [lng, lat, extra] = (text ?? '').split(',').map((v) => (v.trim() ? Number(v) : NaN));
  if (extra !== undefined || !(Math.abs(lng) <= 180) || !(Math.abs(lat) <= 80)) return null;
  return [Math.round(lng * 100) / 100, Math.round(lat * 100) / 100];
}

// 计算很占 CPU：一次只算一条，相同的请求合并，排队太长就拒绝
const pending = new Map();
let queue = Promise.resolve();

async function compute(from, to, key) {
  const leg = await computeSeaRoute(from, to);
  const json = JSON.stringify(leg);
  await writeCache(key, json);
  return json;
}

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const from = parsePoint(params.get('from'));
  const to = parsePoint(params.get('to'));
  if (!from || !to) return Response.json({ error: 'bad coordinates' }, { status: 400 });

  const key = `sea-v1:${from}_${to}`;
  let json = await readCache(key);
  if (json === null) {
    if (!pending.has(key)) {
      if (pending.size >= 8) return Response.json({ error: 'busy' }, { status: 503 });
      const job = queue.then(() => compute(from, to, key)).finally(() => pending.delete(key));
      queue = job.catch(() => {});
      pending.set(key, job);
    }
    try {
      json = await pending.get(key);
    } catch (error) {
      console.error('sea-route:', error);
      return Response.json({ error: 'route failed' }, { status: 502 });
    }
  }
  // 内容是路线，不通航时是 null
  return new Response(json, { headers: { 'content-type': 'application/json' } });
}
