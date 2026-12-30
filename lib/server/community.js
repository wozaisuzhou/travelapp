// 社区：推荐地点、点赞、心得、结伴行程。所有外来输入都在这里校验
import { randomUUID } from 'node:crypto';
import { stripCosts } from '../budget.js';
import { CITIES } from '../cities.js';
import { cleanData } from '../userData.js';
import { youtubeId } from '../youtube.js';
import { all, one, run } from './db.js';

const HIDE_AT = 3; // 被这么多人举报后自动隐藏
const TABLES = { place: 'places', tip: 'tips', post: 'posts' };

export class Refused extends Error {
  constructor(code, status = 400) {
    super(code);
    this.status = status;
  }
}

const clean = (value, max, min = 0) => {
  const text = typeof value === 'string' ? value.trim().slice(0, max) : '';
  if (text.length < min) throw new Refused('missing');
  return text;
};

// 隐藏被多人举报的内容
const visible = (type, column) => `(SELECT COUNT(*) FROM reports WHERE target = '${type}:' || ${column}) < ${HIDE_AT}`;

export const nicknameOf = async (userId) => (await one('SELECT nickname FROM profiles WHERE user_id = ?', userId))?.nickname ?? null;

const PAGE_SIZE = 12;
const undated = (stops) => stops.map(({ date, ...stop }) => stop); // 每段的出发日期不公开
const MAX_NEEDED = 20;

// 截止日当天仍可申请。按最晚的时区算，任何地方都不会提前截止
const UTC_DAY = (shift) => `to_char((now() AT TIME ZONE 'utc')${shift}, 'YYYY-MM-DD')`;
const TODAY = UTC_DAY(" - interval '12 hours'");
const PAST = `(p.deadline != '' AND p.deadline < ${TODAY})`;
const FULL = "(p.needed > 0 AND (SELECT COUNT(*) FROM joins j WHERE j.post_id = p.id AND j.status = 'accepted') >= p.needed)";
const stateOf = (id) => one(`SELECT ${PAST} AS past, ${FULL} AS full FROM posts p WHERE p.id = ?`, String(id));

// 搜城市时，各语言的叫法都算
function searchTerms(q) {
  const word = q.trim().slice(0, 40).toLowerCase();
  if (!word) return [];
  const same = CITIES.map((c) => Object.values(c.name)).filter((names) => names.some((n) => n.toLowerCase().includes(word)));
  return [...new Set([word, ...same.slice(0, 5).flat()])];
}

// area 为空时看全站。sort: popular 最热 / new 最新
export async function listPlaces(userId, area, { q = '', kind = '', sort = 'popular', page = 0 } = {}) {
  const where = [visible('place', 'p.id')];
  const args = [];
  if (area) {
    // 约 30 公里内算同一座城市
    where.push('ABS(p.lat - ?) < 0.27 AND ABS(p.lng - ?) * ? < 0.27');
    args.push(area.lat, area.lng, Math.cos((area.lat * Math.PI) / 180));
  }
  if (['sight', 'food', 'hotel'].includes(kind)) {
    where.push('p.kind = ?');
    args.push(kind);
  }
  const terms = searchTerms(q);
  if (terms.length) {
    const fields = ['p.name', 'p.note', 'p.story', 'p.city', 'f.nickname'];
    where.push(`(${terms.flatMap(() => fields.map((field) => `${field} ILIKE ? ESCAPE '!'`)).join(' OR ')})`);
    for (const term of terms) args.push(...fields.map(() => `%${term.replace(/[!%_]/g, '!$&')}%`));
  }
  const from = `FROM places p JOIN profiles f ON f.user_id = p.user_id WHERE ${where.join(' AND ')}`;
  const { n: total } = await one(`SELECT COUNT(*) AS n ${from}`, ...args);
  const current = Math.max(0, Math.min(Math.floor(page) || 0, Math.ceil(total / PAGE_SIZE) - 1));
  const places = await all(
    `SELECT p.id, p.user_id, p.city, p.lng, p.lat, p.kind, p.name, p.note, p.story, p.video, f.nickname AS by,
       (SELECT COUNT(*) FROM votes v WHERE v.place_id = p.id) AS votes,
       EXISTS(SELECT 1 FROM votes v WHERE v.place_id = p.id AND v.user_id = ?) AS voted
     ${from} ORDER BY ${sort === 'new' ? 'p.created DESC' : 'votes DESC, p.created DESC'}
     LIMIT ${PAGE_SIZE} OFFSET ${current * PAGE_SIZE}`,
    userId ?? '', ...args,
  );
  const items = await Promise.all(places.map(async ({ user_id, voted, ...place }) => ({
    ...place,
    voted: !!voted,
    mine: user_id === userId,
    tips: (await all(
      `SELECT t.id, t.user_id, t.text, f.nickname AS by FROM tips t JOIN profiles f ON f.user_id = t.user_id
       WHERE t.place_id = ? AND ${visible('tip', 't.id')} ORDER BY t.created DESC LIMIT 20`,
      place.id,
    )).map((tip) => ({ id: tip.id, text: tip.text, by: tip.by, mine: tip.user_id === userId })),
  })));
  return { places: items, total, page: current, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

// 上次看过之后的多次修改合并成一份：每一项保留最早的旧值和最新的新值
async function changesSince(postId, seen) {
  const merged = new Map();
  let at = 0;
  for (const row of await all('SELECT at, changes FROM post_edits WHERE post_id = ? AND at > ? ORDER BY at', postId, seen)) {
    at = row.at;
    for (const change of JSON.parse(row.changes)) {
      const first = merged.get(change.field);
      merged.set(change.field, first ? { ...change, from: first.from } : change);
    }
  }
  // 改了又改回去的不提示
  const changes = [...merged.values()].filter((c) => c.from === undefined || JSON.stringify(c.from) !== JSON.stringify(c.to));
  return changes.length ? { changes, changedAt: at } : null;
}

// 还没看过修改的行程数
async function unseenCount(userId) {
  const joined = await all("SELECT post_id, seen FROM joins WHERE user_id = ? AND status != 'declined'", userId);
  const changed = await Promise.all(joined.map((j) => changesSince(j.post_id, j.seen)));
  return changed.filter(Boolean).length;
}

const pendingCount = async (userId) =>
  (await one("SELECT COUNT(*) AS n FROM joins j JOIN posts p ON p.id = j.post_id WHERE p.user_id = ? AND j.status = 'pending'", userId)).n;

// 社区标签上的红点：等我回复的申请 + 我申请的行程有改动
export const noticeCount = async (userId) => (await pendingCount(userId)) + (await unseenCount(userId));

// view: all 全部 / mine 我发布的 / joined 我申请的；sort: new 最新 / soon 快出发 / popular 人多
export async function listPosts(userId, { id, q = '', view = 'all', sort = 'new', page = 0 } = {}) {
  const me = userId ?? '';
  const where = [visible('post', 'p.id')];
  const args = [];
  if (id) {
    where.push('p.id = ?'); // 分享出去的单帖链接
    args.push(id);
  }
  if (view === 'mine') {
    where.push('p.user_id = ?');
    args.push(me);
  }
  if (view === 'joined') {
    where.push('EXISTS(SELECT 1 FROM joins j WHERE j.post_id = p.id AND j.user_id = ?)');
    args.push(me);
  }
  const terms = searchTerms(q);
  if (terms.length) {
    const fields = ['p.title', 'p.message', 'p.trip', 'f.nickname'];
    where.push(`(${terms.flatMap(() => fields.map((field) => `${field} ILIKE ? ESCAPE '!'`)).join(' OR ')})`);
    for (const term of terms) args.push(...fields.map(() => `%${term.replace(/[!%_]/g, '!$&')}%`));
  }
  const order = {
    new: 'p.created DESC',
    // 没过期的按出发日期从近到远，没填日期和已过期的排后面
    soon: `(p.start >= ${UTC_DAY('')}) DESC, p.start ASC, p.created DESC`,
    popular: "(SELECT COUNT(*) FROM joins j WHERE j.post_id = p.id AND j.status = 'accepted') DESC, p.created DESC",
  }[sort] ?? 'p.created DESC';
  const from = `FROM posts p JOIN profiles f ON f.user_id = p.user_id WHERE ${where.join(' AND ')}`;
  const { n: total } = await one(`SELECT COUNT(*) AS n ${from}`, ...args);
  const current = Math.max(0, Math.min(Math.floor(page) || 0, Math.ceil(total / PAGE_SIZE) - 1));
  const posts = await all(
    `SELECT p.*, f.nickname AS by, ${PAST} AS past ${from} ORDER BY (${PAST} OR ${FULL}), ${order} LIMIT ${PAGE_SIZE} OFFSET ${current * PAGE_SIZE}`,
    ...args,
  );
  const pending = await pendingCount(me);
  const unseen = await unseenCount(me);
  const items = await Promise.all(posts.map(async (post) => {
    const mine = post.user_id === userId;
    const requests = await all(
      `SELECT j.user_id, j.message, j.contact, j.status, j.seen, f.nickname AS by
       FROM joins j JOIN profiles f ON f.user_id = j.user_id WHERE j.post_id = ? ORDER BY j.created`,
      post.id,
    );
    const own = requests.find((r) => r.user_id === userId);
    return {
      id: post.id, by: post.by, title: post.title, message: post.message, start: post.start,
      trip: JSON.parse(post.trip),
      members: requests.filter((r) => r.status === 'accepted').length,
      needed: post.needed, deadline: post.deadline, past: !!post.past,
      mine,
      // 联系方式只在发起人接受后，双方互相可见
      ...(own && { joined: own.status, contact: own.status === 'accepted' ? post.contact : undefined }),
      ...(own && own.status !== 'declined' && (await changesSince(post.id, own.seen))),
      ...(mine && {
        contact: post.contact,
        requests: requests.map((r) => ({
          user: r.user_id, by: r.by, message: r.message, status: r.status,
          contact: r.status === 'accepted' ? r.contact : undefined,
        })),
      }),
    };
  }));
  return { posts: items, total, page: current, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), pending, unseen };
}

// 每人每小时最多提交 40 次，防刷屏（单机内存）
const recent = new Map();
function throttle(userId) {
  const times = (recent.get(userId) ?? []).filter((time) => Date.now() - time < 3600_000);
  if (times.length >= 40) throw new Refused('too_many', 429);
  recent.set(userId, [...times, Date.now()]);
}

async function exists(type, id) {
  const row = await one(`SELECT user_id FROM ${TABLES[type]} WHERE id = ?`, String(id));
  if (!row) throw new Refused('gone', 404);
  return row;
}

const actions = {
  async nickname(userId, body) {
    const name = clean(body.nickname, 20, 2);
    const taken = await one('SELECT user_id FROM profiles WHERE lower(nickname) = lower(?)', name);
    if (taken && taken.user_id !== userId) throw new Refused('name_taken', 409);
    await run('INSERT INTO profiles (user_id, nickname) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET nickname = excluded.nickname', userId, name);
  },

  async addPlace(userId, body) {
    const lng = Number(body.lng);
    const lat = Number(body.lat);
    if (!(Math.abs(lng) <= 180 && Math.abs(lat) <= 90)) throw new Refused('missing');
    const kind = ['sight', 'food', 'hotel'].includes(body.kind) ? body.kind : 'sight';
    const link = clean(body.video, 200);
    const video = link ? youtubeId(link) : '';
    if (video === null) throw new Refused('bad_video');
    await run(
      'INSERT INTO places (id, user_id, city, lng, lat, kind, name, note, story, video, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      randomUUID(), userId, clean(body.city, 100, 1), lng, lat, kind, clean(body.name, 80, 2), clean(body.note, 300),
      clean(body.story, 5000), video, Date.now(),
    );
  },

  // 只有赞同：再点一次取消
  async vote(userId, body) {
    await exists('place', body.id);
    const { changes: removed } = await run('DELETE FROM votes WHERE place_id = ? AND user_id = ?', String(body.id), userId);
    if (!removed) await run('INSERT INTO votes (place_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING', String(body.id), userId);
  },

  async addTip(userId, body) {
    await exists('place', body.id);
    await run('INSERT INTO tips (id, place_id, user_id, text, created) VALUES (?, ?, ?, ?, ?)',
      randomUUID(), String(body.id), userId, clean(body.text, 2000, 2), Date.now());
  },

  async publish(userId, body) {
    if (body.adult !== true) throw new Refused('adult');
    const trip = cleanData({ trips: [body.trip] }).trips[0];
    if (!trip.stops.length) throw new Refused('missing');
    if ((await one('SELECT COUNT(*) AS n FROM posts WHERE user_id = ?', userId)).n >= 5) throw new Refused('too_many_posts', 429);
    // 公开的内容不带出发地和费用
    const { name, stops, mode } = stripCosts({ ...trip, home: null });
    const start = /^\d{4}-\d{2}-\d{2}$/.test(body.start) ? body.start : '';
    const needed = Number(body.needed);
    if (!Number.isInteger(needed) || needed < 1 || needed > MAX_NEEDED) throw new Refused('missing');
    const deadline = /^\d{4}-\d{2}-\d{2}$/.test(body.deadline) ? body.deadline : '';
    if (deadline && (deadline < (await one(`SELECT ${TODAY} AS day`)).day || (start && deadline > start))) throw new Refused('bad_deadline');
    await run('INSERT INTO posts (id, user_id, title, message, start, contact, trip, created, needed, deadline) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      randomUUID(), userId, clean(body.title, 60, 2), clean(body.message, 600), start, clean(body.contact, 100, 3),
      JSON.stringify({ name, stops: undated(stops), mode }), Date.now(), needed, deadline);
  },

  async edit(userId, body) {
    if ((await exists('post', body.id)).user_id !== userId) throw new Refused('gone', 404);
    const id = String(body.id);
    const old = await one('SELECT * FROM posts WHERE id = ?', id);
    const title = clean(body.title, 60, 2);
    const message = clean(body.message, 600);
    const contact = clean(body.contact, 100, 3);
    const start = /^\d{4}-\d{2}-\d{2}$/.test(body.start) ? body.start : '';

    const needed = Number(body.needed);
    if (!Number.isInteger(needed) || needed < 1 || needed > MAX_NEEDED) throw new Refused('missing');
    const members = (await one("SELECT COUNT(*) AS n FROM joins WHERE post_id = ? AND status = 'accepted'", id)).n;
    if (needed < members) throw new Refused('too_few', 409);

    const deadline = /^\d{4}-\d{2}-\d{2}$/.test(body.deadline) ? body.deadline : '';
    // 没动过的旧日期即使已经过期也可以保留
    const moved = deadline !== old.deadline || start !== old.start;
    if (deadline && moved) {
      const early = deadline !== old.deadline && deadline < (await one(`SELECT ${TODAY} AS day`)).day;
      if (early || (start && deadline > start)) throw new Refused('bad_deadline');
    }

    let trip = old.trip;
    if (body.trip) {
      const next = cleanData({ trips: [body.trip] }).trips[0];
      if (!next.stops.length) throw new Refused('missing');
      const { name, stops, mode } = stripCosts({ ...next, home: null });
      trip = JSON.stringify({ name, stops: undated(stops), mode });
    }

    // 记下影响同行人的改动。人数和截止日期只影响招募，不提示
    const changes = [];
    const route = (json) => {
      const { stops, mode } = JSON.parse(json);
      return { mode, stops: stops.map(({ name, names, mode: by }) => ({ name, ...(names && { names }), ...(by && { mode: by }) })) };
    };
    const plan = (json) => JSON.stringify(JSON.parse(json).stops.map((s) => s.todo ?? []));
    if (start !== old.start) changes.push({ field: 'start', from: old.start, to: start });
    if (JSON.stringify(route(trip)) !== JSON.stringify(route(old.trip))) changes.push({ field: 'route', from: route(old.trip), to: route(trip) });
    else if (plan(trip) !== plan(old.trip)) changes.push({ field: 'plan' });
    if (title !== old.title) changes.push({ field: 'title', from: old.title, to: title });
    if (message !== old.message) changes.push({ field: 'message' });
    if (contact !== old.contact) changes.push({ field: 'contact' }); // 不记录具体内容

    await run('UPDATE posts SET title = ?, message = ?, contact = ?, start = ?, needed = ?, deadline = ?, trip = ? WHERE id = ?',
      title, message, contact, start, needed, deadline, trip, id);
    if (changes.length) await run('INSERT INTO post_edits (post_id, at, changes) VALUES (?, ?, ?)', id, Date.now(), JSON.stringify(changes));
  },

  // “知道了”：只标记到页面上看到的那次修改，之后的新修改照样提示
  async seen(userId, body) {
    const at = Math.min(Number(body.at) || 0, Date.now());
    await run('UPDATE joins SET seen = GREATEST(seen, ?) WHERE post_id = ? AND user_id = ?', at, String(body.id), userId);
  },

  async join(userId, body) {
    if (body.adult !== true) throw new Refused('adult');
    if ((await exists('post', body.id)).user_id === userId) throw new Refused('missing');
    const { past, full } = await stateOf(body.id);
    if (past) throw new Refused('closed', 409);
    if (full) throw new Refused('full', 409);
    await run('INSERT INTO joins (post_id, user_id, message, contact, status, created, seen) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING',
      String(body.id), userId, clean(body.message, 300), clean(body.contact, 100, 3), 'pending', Date.now(), Date.now());
  },

  async leave(userId, body) {
    await run('DELETE FROM joins WHERE post_id = ? AND user_id = ?', String(body.id), userId);
  },

  async respond(userId, body) {
    if ((await exists('post', body.id)).user_id !== userId) throw new Refused('gone', 404);
    // 过了截止日期，之前收到的申请仍然可以接受，但不能超过人数
    if (body.accept === true && (await stateOf(body.id)).full) throw new Refused('full', 409);
    await run('UPDATE joins SET status = ? WHERE post_id = ? AND user_id = ?',
      body.accept === true ? 'accepted' : 'declined', String(body.id), String(body.user));
  },

  async remove(userId, body) {
    if (!Object.hasOwn(TABLES, body.type) || (await exists(body.type, body.id)).user_id !== userId) throw new Refused('gone', 404);
    await run(`DELETE FROM ${TABLES[body.type]} WHERE id = ?`, String(body.id));
  },

  async report(userId, body) {
    if (!Object.hasOwn(TABLES, body.type)) throw new Refused('missing');
    await exists(body.type, body.id);
    await run('INSERT INTO reports (target, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING', `${body.type}:${body.id}`, userId);
  },
};

export async function act(userId, body) {
  if (!Object.hasOwn(actions, body.action)) throw new Refused('missing');
  if (body.action !== 'seen') throttle(userId);
  // 发内容前要先有公开昵称，邮箱不会显示给别人
  if (['addPlace', 'addTip', 'publish', 'join'].includes(body.action) && !(await nicknameOf(userId))) throw new Refused('need_nickname');
  await actions[body.action](userId, body);
}
