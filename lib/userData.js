// 用户数据的结构与校验。浏览器和服务器共用，所有外来数据都要过一遍
import { cleanAmount, cleanBudget, cleanCosts } from './budget.js';

export const MODES = ['plane', 'train', 'car', 'ship'];
export const MAX_TRIPS = 50;
const MAX_STOPS = 20;
const MAX_TODO = 40;
const MAX_GOALS = 500;
export const MAX_NOTES = 2000;
const MAX_AVATAR = 150_000; // data URL 字符数

export const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export const newTrip = (home = null) => ({ id: newId(), name: '', home, stops: [], mode: 'plane', roundTrip: false });

export function emptyData() {
  const trip = newTrip();
  return { goals: [], trips: [trip], activeTripId: trip.id, avatar: null };
}

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

function place(value) {
  const lng = Number(value?.lng);
  const lat = Number(value?.lat);
  if (!(Math.abs(lng) <= 180 && Math.abs(lat) <= 90)) return null;
  const result = { name: text(value.name, 200), lng, lat };
  // 各语言的名字
  if (value.names && typeof value.names === 'object') {
    result.names = {};
    for (const lang of ['en', 'zh', 'ja', 'fr']) {
      if (typeof value.names[lang] === 'string') result.names[lang] = text(value.names[lang], 200);
    }
  }
  return result;
}

const date = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined);
const clock = (value) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : undefined);

// 这一段的机票信息：是否转机、在哪转、机票上的抵达时间
function ticket(value) {
  const via = value?.via && place(value.via);
  const result = {
    ...(value?.connect === true && { connect: true }),
    ...(via && { via }),
    ...(date(value?.arriveDate) && { arriveDate: value.arriveDate }),
    ...(clock(value?.arriveTime) && { arriveTime: value.arriveTime }),
  };
  return Object.keys(result).length ? result : undefined;
}

// 行程里的一站：地点，加上想玩、想吃的清单
function stop(value) {
  const base = place(value);
  if (!base) return null;
  const todo = (Array.isArray(value.todo) ? value.todo : [])
    .slice(0, MAX_TODO)
    .map((item) => {
      const cost = cleanAmount(item?.cost);
      const kind = ['food', 'hotel'].includes(item?.kind) ? item.kind : 'sight';
      // 自己按地址添加的条目带地址和坐标，用来导航
      const at = item?.lng != null && place(item);
      const address = text(item?.address, 300);
      return { kind, name: text(item?.name, 200), ...(address && { address }), ...(at && { lng: at.lng, lat: at.lat }), ...(cost && { cost }) };
    })
    .filter((item) => item.name);
  const costs = cleanCosts(value.costs);
  const day = date(value.date); // 出发去这一站的日期
  const at = clock(value.time);
  const by = MODES.includes(value.mode) ? value.mode : undefined; // 这一段单独用的交通方式
  return { ...base, ...(todo.length && { todo }), ...(costs && { costs }), ...(day && { date: day }), ...(at && { time: at }), ...(ticket(value.ticket) && { ticket: ticket(value.ticket) }), ...(by && { mode: by }) };
}

function goal(value) {
  const base = place(value);
  if (!base) return null;
  const result = { id: text(value.id, 64) || newId(), ...base, detail: text(value.detail, 500), visited: value.visited === true };
  // 国家代码：没有这个字段表示还没查过；空字符串表示查过但不属于任何国家
  if (typeof value.country === 'string') result.country = /^[a-z]{2}$/.test(value.country) ? value.country : '';
  return result;
}

// 用户给每座城市选的机场："经度,纬度" -> 三字码
function airportChoices(value) {
  if (!value || typeof value !== 'object') return undefined;
  const entries = Object.entries(value)
    .filter(([key, code]) => /^-?[\d.]+,-?[\d.]+$/.test(key) && /^[A-Z]{3}$/.test(code))
    .slice(0, 30);
  return entries.length ? Object.fromEntries(entries) : undefined;
}

function trip(value) {
  if (!value || typeof value !== 'object') return null;
  const budget = cleanBudget(value.budget);
  const back = date(value.returnDate);
  return {
    ...(MODES.includes(value.returnMode) && { returnMode: value.returnMode }),
    ...(back && { returnDate: back }),
    ...(clock(value.returnTime) && { returnTime: value.returnTime }),
    ...(ticket(value.returnTicket) && { returnTicket: ticket(value.returnTicket) }),
    ...(budget && { budget }),
    ...(airportChoices(value.airports) && { airports: airportChoices(value.airports) }),
    ...(text(value.notes, MAX_NOTES) && { notes: text(value.notes, MAX_NOTES) }),
    id: text(value.id, 64) || newId(),
    name: text(value.name, 60),
    home: stop(value.home),
    stops: (Array.isArray(value.stops) ? value.stops : []).slice(0, MAX_STOPS).map(stop).filter(Boolean),
    mode: MODES.includes(value.mode) ? value.mode : 'plane',
    roundTrip: value.roundTrip === true,
    ...(value.archived === true && { archived: true }),
  };
}

// 头像只接受浏览器端生成的 PNG，不接受外链或 SVG
function avatar(value) {
  if (value?.none === true) return { none: true }; // 用户自己选了“无”；null 是还没选过（用默认的鸽子）
  const image = value?.image;
  if (typeof image !== 'string' || image.length > MAX_AVATAR) return null;
  if (!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(image)) return null;
  return { image, place: value.place === 'replace' ? 'replace' : 'above' };
}

export function cleanData(value) {
  const goals = (Array.isArray(value?.goals) ? value.goals : []).slice(0, MAX_GOALS).map(goal).filter(Boolean);
  const all = (Array.isArray(value?.trips) ? value.trips : []).map(trip).filter(Boolean);
  // 进行中和归档的各自有上限；进行中的至少留一个
  const open = all.filter((t) => !t.archived).slice(0, MAX_TRIPS);
  if (!open.length) open.push(newTrip());
  const trips = [...open, ...all.filter((t) => t.archived).slice(0, MAX_TRIPS)];
  const activeTripId = open.some((t) => t.id === value?.activeTripId) ? value.activeTripId : open[0].id;
  return { goals, trips, activeTripId, avatar: avatar(value?.avatar) };
}

// 游客第一次登录：把本机数据并入账号
export function mergeData(account, local) {
  const near = (a, b) => Math.abs(a.lng - b.lng) < 0.01 && Math.abs(a.lat - b.lat) < 0.01;
  const goals = [...account.goals, ...local.goals.filter((g) => !account.goals.some((a) => a.id === g.id || near(a, g)))];
  const used = (t) => t.stops.length > 0 || t.name || t.notes;
  const added = local.trips.filter((t) => used(t) && !account.trips.some((a) => a.id === t.id));
  const trips = [...account.trips.filter((t) => used(t) || !added.length), ...added];
  return cleanData({
    goals,
    trips,
    activeTripId: added.some((t) => t.id === local.activeTripId) ? local.activeTripId : account.activeTripId,
    avatar: account.avatar ?? local.avatar,
  });
}
