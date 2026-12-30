// 行程的大概费用，全部选填。金额是整数，不做汇率换算
// 每一站：costs = { transport, hotel, food, other }，清单里的项目：cost
// 整个行程：budget = { currency, final }，final 是用户在总览里改过的总数
export const STOP_COSTS = ['transport', 'hotel', 'food', 'other'];
export const CATEGORIES = { transport: '🚆', hotel: '🏨', food: '🍜', tickets: '🎟', other: '🛍' };
export const CURRENCIES = ['USD', 'CAD', 'CNY', 'JPY', 'EUR', 'GBP', 'HKD', 'TWD', 'KRW', 'AUD'];
export const DEFAULT_CURRENCY = { en: 'USD', zh: 'CNY', ja: 'JPY', fr: 'EUR' };
const MAX_COST = 999_999_999;
const ITEM_CATEGORY = { sight: 'tickets', food: 'food', hotel: 'hotel' };

export const formatMoney = (amount, currency, locale) =>
  new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);

// 正整数金额，否则 undefined
export function cleanAmount(value) {
  const amount = Math.round(Number(value));
  return amount > 0 ? Math.min(amount, MAX_COST) : undefined;
}

export function cleanCosts(value) {
  const costs = {};
  for (const key of STOP_COSTS) {
    const amount = cleanAmount(value?.[key]);
    if (amount) costs[key] = amount;
  }
  return Object.keys(costs).length ? costs : undefined;
}

export function cleanBudget(value) {
  const currency = CURRENCIES.includes(value?.currency) ? value.currency : undefined;
  // 上一版只填了分类金额：合成一个总数保留下来
  const earlier = ['transport', 'hotel', 'food', 'tickets', 'other'].reduce((sum, key) => sum + (cleanAmount(value?.[key]) ?? 0), 0);
  const final = cleanAmount(value?.final ?? earlier);
  if (!currency && !final) return undefined;
  return { ...(currency && { currency }), ...(final && { final }) };
}

// 一站的小计，按类别分。出发地的交通费是返程，只有往返时才算
function stopCosts(place, countTransport) {
  const sums = Object.fromEntries(Object.keys(CATEGORIES).map((key) => [key, 0]));
  for (const key of STOP_COSTS) {
    if (key !== 'transport' || countTransport) sums[key] += place?.costs?.[key] ?? 0;
  }
  for (const item of place?.todo ?? []) sums[ITEM_CATEGORY[item.kind]] += item.cost ?? 0;
  return sums;
}

const add = (sums) => Object.values(sums).reduce((a, b) => a + b, 0);

// places 按行程顺序；index 为 -1 是出发地
export function summarize({ home, stops, roundTrip, budget }) {
  const all = [
    ...stops.map((place, index) => ({ place, index, sums: stopCosts(place, true) })),
    ...(home ? [{ place: home, index: -1, sums: stopCosts(home, roundTrip) }] : []),
  ];
  const byCategory = Object.keys(CATEGORIES)
    .map((key) => [key, all.reduce((sum, { sums }) => sum + sums[key], 0)])
    .filter(([, amount]) => amount > 0);
  const places = all.map(({ place, index, sums }) => ({ place, index, total: add(sums) })).filter((p) => p.total > 0);
  const sum = places.reduce((total, p) => total + p.total, 0);
  return { byCategory, places, sum, total: budget?.final ?? sum };
}

// 分享时不带预算
export function stripCosts(trip) {
  const strip = (place) =>
    place && {
      ...place,
      costs: undefined,
      todo: place.todo?.map(({ kind, name }) => ({ kind, name })),
    };
  return { ...trip, budget: undefined, home: strip(trip.home), stops: trip.stops.map(strip) };
}
