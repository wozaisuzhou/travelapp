// 忘记密码：发一次性重置链接，打开链接后设新密码。数据库里只存令牌的哈希
import { createHash, randomBytes } from 'node:crypto';
import { after } from 'next/server';
import { fail, hashPassword, readJson, startSession } from '../../../../lib/server/auth.js';
import { one, run } from '../../../../lib/server/db.js';
import { allowed } from '../../../../lib/server/limit.js';
import { sendMail } from '../../../../lib/server/mail.js';
import { RESET_TEXT } from '../../../../lib/resetText.js';

const MINUTES = 30;
const hash = (value) => createHash('sha256').update(value).digest('hex');

// 链接里的网址只从服务器配置来，不能用请求头（否则别人可以让邮件里的链接指向自己的网站）
const site = () =>
  process.env.APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000');

export async function POST(request) {
  const body = await readJson(request, 2000);
  if (!body) return fail('bad_request', 400);

  if (body.action === 'request') {
    const email = String(body.email ?? '').trim().toLowerCase().slice(0, 200);
    // 同一邮箱每小时 3 封；全站每小时 50 封，保护发信额度
    if (!(await allowed(`reset:${hash(email)}`, 3)) || !(await allowed('reset:all', 50))) return fail('too_many', 429);
    const text = RESET_TEXT[Object.hasOwn(RESET_TEXT, body.lang) ? body.lang : 'en'];
    // 先回复再查账号、发信：回复内容和耗时都看不出这个邮箱有没有注册
    after(async () => {
      try {
        const user = await one('SELECT id FROM users WHERE email = ?', email);
        if (!user) return;
        const token = randomBytes(32).toString('base64url');
        await run('DELETE FROM reset_tokens WHERE expires < ? OR user_id = ?', Date.now(), user.id);
        await run('INSERT INTO reset_tokens (token, user_id, expires) VALUES (?, ?, ?)', hash(token), user.id, Date.now() + MINUTES * 60_000);
        await sendMail(email, text.subject, text.mail(`${site()}/#reset=${token}`));
      } catch (error) {
        console.error('reset mail:', error.message);
      }
    });
    return Response.json({ ok: true });
  }

  if (body.action === 'reset') {
    const password = String(body.password ?? '');
    if (password.length < 8 || password.length > 200) return fail('bad_password', 400);
    const stored = await hashPassword(password);
    // 删除和读取一步完成，同一个链接只能用一次
    const row = await one('DELETE FROM reset_tokens WHERE token = ? AND expires > ? RETURNING user_id', hash(String(body.token ?? '')), Date.now());
    if (!row) return fail('bad_link', 400);
    await run('UPDATE users SET password = ? WHERE id = ?', stored, row.user_id);
    await run('DELETE FROM sessions WHERE user_id = ?', row.user_id); // 其他设备全部退出
    await startSession(row.user_id, request);
    return Response.json({ ok: true });
  }

  return fail('bad_request', 400);
}
