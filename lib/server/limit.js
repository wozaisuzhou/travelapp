// 按时间窗口限次。记在数据库里：Vercel 上内存留不住。一条语句完成计数，同时发多个请求也绕不过
import { one } from './db.js';

export async function allowed(key, max, window = 3600_000) {
  const now = Date.now();
  const row = await one(
    `INSERT INTO cache (key, value, updated) VALUES (?, '1', ?) ON CONFLICT (key) DO UPDATE SET
       value = CASE WHEN cache.updated < ? THEN '1' ELSE (cache.value::int + 1)::text END,
       updated = CASE WHEN cache.updated < ? THEN excluded.updated ELSE cache.updated END
     RETURNING value`,
    key, now, now - window, now - window,
  );
  return Number(row.value) <= max;
}
