// 用户提的建议，存进 feedback 表。只写不读：在 Supabase 的 Table Editor 里查看
import { createHash } from 'node:crypto';
import { currentUser, fail, readJson } from '../../../lib/server/auth.js';
import { run } from '../../../lib/server/db.js';
import { allowed } from '../../../lib/server/limit.js';

export async function POST(request) {
  const body = await readJson(request, 10_000);
  const message = String(body?.message ?? '').trim();
  if (!message || message.length > 2000) return fail('bad_request', 400);
  const contact = String(body.contact ?? '').trim().slice(0, 200);
  const lang = String(body.lang ?? '').slice(0, 5);
  // 同一访问者每小时 5 条，全站每小时 100 条，防止刷库
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
  const visitor = createHash('sha256').update(ip).digest('hex');
  if (!(await allowed(`feedback:${visitor}`, 5)) || !(await allowed('feedback:all', 100))) return fail('too_many', 429);
  const user = await currentUser();
  await run('INSERT INTO feedback (message, contact, user_id, lang, created) VALUES (?, ?, ?, ?, ?)',
    message, contact, user?.id ?? null, lang, Date.now());
  return Response.json({ ok: true });
}
