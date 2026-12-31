// 数据库是 Postgres：设了 DATABASE_URL 就连它（线上用 Supabase），没设就用内置的 PGlite，文件在 .data/pg
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { SCHEMA } from './schema.js';

const INT8 = 20; // 时间戳和 COUNT(*) 都是 int8，按普通数字读
const toNumber = (value) => Number(value);

async function connect() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import('postgres');
    const sql = postgres(url, {
      prepare: false, // Supabase 的连接池（transaction 模式）不支持预编译语句
      types: { int8: { to: INT8, from: [INT8], serialize: String, parse: toNumber } },
      max: 5,
      onnotice: () => {},
    });
    // 整段建表语句在一个事务里执行，最后加的那张表在，就说明都建好了；不用每次启动都锁表
    const [{ ready }] = await sql`SELECT to_regclass('feedback') IS NOT NULL AS ready`;
    if (!ready) await sql.unsafe(SCHEMA);
    return async (text, args) => {
      const rows = await sql.unsafe(text, args);
      return { rows, count: rows.count };
    };
  }

  // 线上的磁盘留不住数据，不能悄悄用本地库
  if (process.env.VERCEL) throw new Error('DATABASE_URL is not set');
  const { PGlite } = await import('@electric-sql/pglite');
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), '.data', 'pg'); // 测试时指到临时目录
  mkdirSync(dir, { recursive: true });
  const lite = new PGlite(dir, { parsers: { [INT8]: toNumber } });
  await lite.exec(SCHEMA);
  return async (text, args) => {
    const { rows, affectedRows } = await lite.query(text, args);
    return { rows, count: affectedRows };
  };
}

// 开发模式热更新时复用同一个连接。连接失败时清掉，下次请求重试
function connection() {
  globalThis.travelPg ??= connect().catch((error) => {
    globalThis.travelPg = undefined;
    throw error;
  });
  return globalThis.travelPg;
}

// SQL 里用 ? 占位，发给 Postgres 前换成 $1、$2…（SQL 文本里不要出现别的问号）
async function query(text, args) {
  let n = 0;
  const run = await connection();
  return run(text.replace(/\?/g, () => `$${++n}`), args);
}

export const all = async (text, ...args) => (await query(text, args)).rows;
export const one = async (text, ...args) => (await query(text, args)).rows[0];
export const run = async (text, ...args) => ({ changes: (await query(text, args)).count });
