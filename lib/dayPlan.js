// 按天排游览路线：知名度（维基百科有多少种语言收录）高的优先，位置近的排在同一天，再按顺路排序
import { findAttractions } from './nearby';

const PER_DAY = 4; // 一天大约看几个地方，主题公园、动物园算两个
export const MAX_DAYS = 5;

const LABELS = { en: ['en', 'mul'], zh: ['zh-hans', 'zh-cn', 'zh', 'en', 'mul'], ja: ['ja', 'en', 'mul'], fr: ['fr', 'en', 'mul'] };

// 两点直线距离（公里）
export function km(a, b) {
  const x = (b.lng - a.lng) * Math.cos(((a.lat + b.lat) * Math.PI) / 360);
  return Math.hypot(x, b.lat - a.lat) * 111.2;
}

async function ranked(places, lang) {
  const found = [];
  for (let i = 0; i < places.length; i += 50) {
    const batch = places.slice(i, i + 50);
    const params = { action: 'wbgetentities', format: 'json', origin: '*', ids: batch.map((p) => p.id).join('|'), props: 'sitelinks|labels', languages: LABELS[lang].join('|') };
    const res = await fetch(`https://www.wikidata.org/w/api.php?${new URLSearchParams(params)}`);
    if (!res.ok) throw new Error(`Wikidata ${res.status}`);
    const { entities = {} } = await res.json();
    for (const place of batch) {
      const entity = entities[place.id];
      if (!entity || entity.missing !== undefined) continue;
      const label = LABELS[lang].map((code) => entity.labels?.[code]?.value).find(Boolean);
      const fame = Object.keys(entity.sitelinks ?? {}).filter((site) => site.endsWith('wiki')).length;
      if (fame > 0) found.push({ ...place, name: label ?? place.name, fame });
    }
  }
  return found.sort((a, b) => b.fame - a.fame);
}

// 从中心出发，每次去最近的下一个
function shortest(stops, from) {
  const left = [...stops];
  const path = [];
  let at = from;
  while (left.length) {
    left.sort((a, b) => km(at, a) - km(at, b));
    at = left.shift();
    path.push(at);
  }
  return path;
}

// 只从最知名的一批里挑。每天先定当天最知名的一个，再配上离它最近的几个
export function splitDays(places, days, center) {
  const pool = places.slice(0, days * PER_DAY + 8);
  const plan = [];
  while (plan.length < days && pool.length) {
    const first = pool.shift();
    const day = [first];
    let room = PER_DAY - (first.allDay ? 2 : 1);
    pool
      .slice()
      .sort((a, b) => km(first, a) - km(first, b))
      .forEach((place) => {
        const size = place.allDay ? 2 : 1;
        // 离当天第一个太远的不硬塞
        // 一天至少凑够两三个：还太少时允许走远一点
        const reach = PER_DAY - room < 3 ? 30 : 15;
        if (size > room || km(first, place) > reach) return;
        day.push(place);
        pool.splice(pool.indexOf(place), 1);
        room -= size;
      });
    plan.push(shortest(day, center));
  }
  return plan;
}

export const attractionsNear = async (lng, lat, lang) => ranked(await findAttractions(lng, lat, lang), lang);
