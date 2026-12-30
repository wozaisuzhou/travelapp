import { currentUser, fail, readJson } from '../../../lib/server/auth.js';
import { one, run } from '../../../lib/server/db.js';
import { cleanData } from '../../../lib/userData.js';

export async function GET() {
  const user = await currentUser();
  if (!user) return fail('signed_out', 401);
  const { data } = await one('SELECT data FROM users WHERE id = ?', user.id);
  return Response.json({ userId: user.id, data: data ? JSON.parse(data) : null });
}

export async function PUT(request) {
  const user = await currentUser();
  if (!user) return fail('signed_out', 401);
  const body = await readJson(request, 1_000_000);
  if (!body?.data) return fail('bad_request', 400);
  // 另一个标签页可能已经换了账号，不能把数据写错人
  if (body.userId !== user.id) return fail('signed_out', 401);
  await run('UPDATE users SET data = ? WHERE id = ?', JSON.stringify(cleanData(body.data)), user.id);
  return Response.json({ ok: true });
}
