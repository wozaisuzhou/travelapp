// 预先算好精选城市之间的轮船航线，写到 public/sea-routes/。
// 用法：npm run routes（已存在的文件会跳过；改了算法或城市坐标后先删掉该目录）
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { CITIES } from '../lib/cities.js';
import { computeSeaRoute } from '../lib/seaRoute.js';

const dir = 'public/sea-routes';
mkdirSync(dir, { recursive: true });

// 只预先算排在最前的 24 座：两两组合数量随城市数平方增长，其余用到时由服务器计算
const cities = CITIES.slice(0, 24).sort((a, b) => a.id.localeCompare(b.id));
const round = (n) => Math.round(n * 1e4) / 1e4;
let failed = 0;

for (let i = 0; i < cities.length; i++) {
  for (let j = i + 1; j < cities.length; j++) {
    const [a, b] = [cities[i], cities[j]];
    const file = `${dir}/${a.id}_${b.id}.json`;
    if (existsSync(file)) continue;
    const started = Date.now();
    try {
      const leg = await computeSeaRoute([a.lng, a.lat], [b.lng, b.lat]);
      const data = leg && {
        km: Math.round(leg.km),
        hours: Math.round(leg.hours * 10) / 10,
        coords: leg.coords.map(([x, y]) => [round(x), round(y)]),
      };
      writeFileSync(file, JSON.stringify(data));
      console.log(`${a.id} -> ${b.id}: ${data ? `${data.km} km` : 'no route'} (${Date.now() - started}ms)`);
    } catch (error) {
      failed++;
      console.log(`${a.id} -> ${b.id}: FAILED ${error.message}`);
    }
  }
}
console.log(failed ? `${failed} failed, run again to retry` : 'all done');
