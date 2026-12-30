import {
  checkPassword, createUserId, currentUser, endSession, fail, hashPassword, readJson, startSession,
} from '../../../lib/server/auth.js';
import { nicknameOf } from '../../../lib/server/community.js';
import { one, run } from '../../../lib/server/db.js';
import { NICKNAME_MAX, defaultNickname } from '../../../lib/nickname.js';

const publicUser = async (user) => user && { id: user.id, email: user.email, nickname: await nicknameOf(user.id) };

const taken = async (name) => !!(await one('SELECT 1 FROM profiles WHERE lower(nickname) = lower(?)', name));

// 用户自己填的昵称不能重复；没填就用邮箱前缀，重名时自动加数字
async function pickNickname(input, email) {
  const typed = String(input ?? '').trim();
  if (typed) {
    if (typed.length < 2 || typed.length > NICKNAME_MAX) return { error: 'bad_nickname' };
    return (await taken(typed)) ? { error: 'name_taken' } : { name: typed };
  }
  let base = defaultNickname(email);
  if (base.length < 2) base = `${base}-user`;
  let name = base;
  for (let n = 2; await taken(name); n++) name = `${base.slice(0, NICKNAME_MAX - String(n).length)}${n}`;
  return { name };
}

// 简单限流（单机内存）：同一邮箱或全站注册，15 分钟内次数过多就拒绝
const attempts = new Map();
function limited(key, max) {
  const now = Date.now();
  const recent = (attempts.get(key) ?? []).filter((time) => now - time < 15 * 60_000);
  attempts.set(key, [...recent, now]);
  if (attempts.size > 10_000) attempts.clear();
  return recent.length >= max;
}

export async function GET() {
  return Response.json({ user: await publicUser(await currentUser()) });
}

export async function POST(request) {
  const body = await readJson(request, 2000);
  if (!body) return fail('bad_request', 400);

  if (body.action === 'logout') {
    await endSession();
    return Response.json({ user: null });
  }

  if (body.action === 'delete') {
    const user = await currentUser();
    if (!user) return fail('signed_out', 401);
    if (limited(`delete:${user.id}`, 10)) return fail('too_many', 429);
    if (!(await checkPassword(String(body.password ?? ''), user.password))) return fail('wrong_login', 403);
    await run('DELETE FROM users WHERE id = ?', user.id);
    await endSession();
    return Response.json({ user: null });
  }

  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('bad_email', 400);
  if (password.length < 8 || password.length > 200) return fail('bad_password', 400);
  const find = () => one('SELECT id, email, password FROM users WHERE email = ?', email);

  if (body.action === 'register') {
    if (limited('register', 30)) return fail('too_many', 429);
    const user = { id: createUserId(), email };
    const stored = await hashPassword(password);
    if (await find()) return fail('email_taken', 409);
    const nickname = await pickNickname(body.nickname, email);
    if (nickname.error) return fail(nickname.error, 409);
    const added = await run('INSERT INTO users (id, email, password, created) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING', user.id, email, stored, Date.now());
    if (!added.changes) return fail('email_taken', 409);
    const named = await run('INSERT INTO profiles (user_id, nickname) VALUES (?, ?) ON CONFLICT DO NOTHING', user.id, nickname.name);
    // 同一瞬间有人占了这个昵称：撤掉刚建的账号，让用户重试
    if (!named.changes) {
      await run('DELETE FROM users WHERE id = ?', user.id);
      return fail('name_taken', 409);
    }
    await startSession(user.id, request);
    return Response.json({ user: await publicUser(user) });
  }

  if (body.action === 'login') {
    if (limited(`login:${email}`, 10)) return fail('too_many', 429);
    const user = await find();
    if (!user || !(await checkPassword(password, user.password))) return fail('wrong_login', 401);
    attempts.delete(`login:${email}`);
    await startSession(user.id, request);
    return Response.json({ user: await publicUser(user) });
  }

  return fail('bad_request', 400);
}
