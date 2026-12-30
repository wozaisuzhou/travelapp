import { currentUser, fail, readJson } from '../../../lib/server/auth.js';
import { COMMUNITY } from '../../../lib/features.js';
import { Refused, act, listPlaces, listPosts, nicknameOf, noticeCount } from '../../../lib/server/community.js';

// 浏览不用登录
export async function GET(request) {
  if (!COMMUNITY) return fail('gone', 404);
  const params = new URL(request.url).searchParams;
  const user = await currentUser();
  const nickname = user ? await nicknameOf(user.id) : null;
  if (params.get('type') === 'notices') return Response.json({ count: user ? await noticeCount(user.id) : 0 });
  if (params.get('type') === 'trips') {
    const [id, q, view, sort] = ['id', 'q', 'view', 'sort'].map((key) => params.get(key) ?? undefined);
    return Response.json({ nickname, ...(await listPosts(user?.id, { id, q, view, sort, page: Number(params.get('page')) })) });
  }
  const lng = Number(params.get('lng') ?? NaN);
  const lat = Number(params.get('lat') ?? NaN);
  const area = Number.isFinite(lng) && Number.isFinite(lat) ? { lng, lat } : null;
  const [q, kind, sort] = ['q', 'kind', 'sort'].map((key) => params.get(key) ?? undefined);
  return Response.json({ nickname, ...(await listPlaces(user?.id, area, { q, kind, sort, page: Number(params.get('page')) })) });
}

export async function POST(request) {
  if (!COMMUNITY) return fail('gone', 404);
  const user = await currentUser();
  if (!user) return fail('signed_out', 401);
  const body = await readJson(request, 200_000);
  if (!body) return fail('bad_request', 400);
  try {
    await act(user.id, body);
  } catch (error) {
    if (error instanceof Refused) return fail(error.message, error.status);
    throw error;
  }
  return Response.json({ ok: true });
}
