// 算起来慢或有次数限制的结果存进数据库。Vercel 的磁盘留不住文件。缓存出错不影响返回结果
import { one, run } from './db.js';

export async function readCache(key, maxAge = Infinity) {
  try {
    const row = await one('SELECT value, updated FROM cache WHERE key = ?', key);
    return row && Date.now() - row.updated <= maxAge ? row.value : null;
  } catch (error) {
    console.warn('cache read:', error.message);
    return null;
  }
}

export async function writeCache(key, value) {
  try {
    await run(
      'INSERT INTO cache (key, value, updated) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated = excluded.updated',
      key, value, Date.now(),
    );
  } catch (error) {
    console.warn('cache write:', error.message);
  }
}
