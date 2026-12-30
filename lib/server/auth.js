// 密码用 scrypt 加盐哈希；会话令牌只在数据库里存哈希
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { one, run } from './db.js';

const derive = promisify(scrypt);
const COOKIE = 'travel_session';
const DAYS = 30;
const hash = (token) => createHash('sha256').update(token).digest('hex');

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(password, salt, 64)).toString('hex')}`;
}

export async function checkPassword(password, stored) {
  const [salt, key] = stored.split(':').map((part) => Buffer.from(part, 'hex'));
  return timingSafeEqual(await derive(password, salt, 64), key);
}

export const createUserId = () => randomUUID();

export async function startSession(userId, request) {
  const token = randomBytes(32).toString('base64url');
  await run('DELETE FROM sessions WHERE expires < ?', Date.now());
  await run('INSERT INTO sessions (token, user_id, expires) VALUES (?, ?, ?)', hash(token), userId, Date.now() + DAYS * 86400_000);
  const proto = request.headers.get('x-forwarded-proto') ?? new URL(request.url).protocol.replace(':', '');
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: proto === 'https',
    path: '/',
    maxAge: DAYS * 86400,
  });
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await run('DELETE FROM sessions WHERE token = ?', hash(token));
  store.delete(COOKIE);
}

export async function currentUser() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const user = await one(
    'SELECT users.id, users.email, users.password FROM sessions JOIN users ON users.id = sessions.user_id WHERE token = ? AND expires > ?',
    hash(token), Date.now(),
  );
  return user ?? null;
}

export const fail = (error, status) => Response.json({ error }, { status });

// 读取 JSON 请求体。拒绝跨站请求和超大内容
export async function readJson(request, limit) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (origin && URL.parse(origin)?.host !== host) return null;
  if (!request.headers.get('content-type')?.startsWith('application/json')) return null;
  if (Number(request.headers.get('content-length') ?? 0) > limit) return null;
  try {
    const body = await request.text();
    return body.length > limit ? null : JSON.parse(body);
  } catch {
    return null;
  }
}
