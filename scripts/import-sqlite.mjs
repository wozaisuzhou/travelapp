// 把旧的 SQLite 数据（.data/app.db）复制进 Postgres。原文件只读不改，重复运行不会产生重复记录。
// 用法：node scripts/import-sqlite.mjs；设了 DATABASE_URL 就导入那个库，否则导入本地 PGlite（先停掉开发服务器）
import { DatabaseSync } from 'node:sqlite';
import { all, run } from '../lib/server/db.js';

const old = new DatabaseSync('.data/app.db', { readOnly: true });
const TABLES = ['users', 'sessions', 'profiles', 'places', 'votes', 'tips', 'posts', 'joins', 'post_edits', 'reports'];

for (const table of TABLES) {
  const rows = old.prepare(`SELECT * FROM ${table}`).all();
  // post_edits 没有主键，表里已经有数据就整张跳过
  if (table === 'post_edits' && (await all('SELECT 1 FROM post_edits LIMIT 1')).length) continue;
  let added = 0;
  for (const row of rows) {
    const columns = Object.keys(row);
    const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')}) ON CONFLICT DO NOTHING`;
    added += (await run(sql, ...columns.map((c) => row[c]))).changes;
  }
  console.log(`${table}: ${rows.length} 条，新增 ${added}`);
}
process.exit(0);
