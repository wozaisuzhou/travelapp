import { LANGUAGES } from './i18n.js';
import { displayName } from './names.js';

// 自动生成的名字（任何语言）不算用户起的名字
const AUTO_NAMES = Object.values(LANGUAGES).map((l) => new RegExp(`^${l.tripName('\\d+')}$`));
export const customName = (trip) => (AUTO_NAMES.some((pattern) => pattern.test(trip.name)) ? '' : trip.name);

export const tripTitle = (trip, index, lang) => customName(trip) || LANGUAGES[lang].tripName(index + 1);

// 名字后面带上目的地，几个行程才分得清
export function tripLabel(trip, index, lang) {
  const stops = trip.stops.map((s) => displayName(s, lang));
  const where = stops.length > 2 ? `${stops.slice(0, 2).join('、')}…` : stops.join('、');
  return where ? `${tripTitle(trip, index, lang)} · ${where}` : tripTitle(trip, index, lang);
}
