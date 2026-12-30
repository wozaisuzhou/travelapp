// 精选城市以外的地点：用 OpenStreetMap 的 Overpass API 查附近景点和餐厅
const ENDPOINT = 'https://overpass-api.de/api/interpreter';

const NAME_TAGS = { en: ['name:en'], zh: ['name:zh-Hans', 'name:zh'], ja: ['name:ja'], fr: ['name:fr'] };
const cache = new Map();

// 公共服务器限制并发，请求排队一个个发
let queue = Promise.resolve();

function overpass(key, statements) {
  const run = async () => {
    if (cache.has(key)) return cache.get(key);
    const query = `[out:json][timeout:20];
${statements}`;
    const res = await fetch(ENDPOINT, { method: 'POST', body: new URLSearchParams({ data: query }) });
    if (!res.ok) throw new Error(`Overpass ${res.status}`);
    const json = await res.json();
    // 超时时 Overpass 仍返回 200，只在 remark 里说明
    if (json.remark) throw new Error(json.remark);
    cache.set(key, json.elements);
    return json.elements;
  };
  const job = queue.then(run);
  queue = job.catch(() => {});
  return job;
}

const fetchElements = (lng, lat) =>
  overpass(`near:${lat.toFixed(3)},${lng.toFixed(3)}`, `nwr(around:10000,${lat},${lng})[tourism~"^(attraction|museum|viewpoint|zoo|theme_park|aquarium)$"][name][wikidata];
out tags center 15;
nwr(around:5000,${lat},${lng})[amenity=restaurant][name][cuisine];
out tags center 12;`);

const nameIn = (tags, lang) => [...NAME_TAGS[lang], 'name'].map((k) => tags[k]).find(Boolean);
// 坐标和官网（用来开路线、订位）。官网是网友填的，只接受网页地址
function contact({ lat, lon, center, tags }) {
  const site = tags.website ?? tags['contact:website'] ?? '';
  return {
    lat: lat ?? center?.lat,
    lng: lon ?? center?.lon,
    website: /^https?:\/\//i.test(site) ? site : site.startsWith('www.') ? `https://${site}` : null,
  };
}
const unique = (items) => [...new Map(items.map((i) => [i.name, i])).values()];

// 酒店：知名的（有维基数据条目）和星级高的排前面。地图数据里没有价格和评分
export async function findHotels(lng, lat, lang) {
  const around = `nwr(around:5000,${lat},${lng})[tourism=hotel][name]`;
  const elements = await overpass(
    `hotels:${lat.toFixed(3)},${lng.toFixed(3)}`,
    `${around}[wikidata];
out tags center 30;
${around}[stars];
out tags center 80;
${around}[website];
out tags center 20;`,
  );
  const stars = (tags) => Math.min(5, Math.floor(parseFloat(tags.stars)) || 0);
  const hotels = elements
    .map((e) => ({ name: nameIn(e.tags, lang), stars: stars(e.tags), known: !!e.tags.wikidata, ...contact(e) }))
    // 很多大酒店没标星级，有百科条目的按 4.5 星排
    .sort((a, b) => Math.max(b.stars, b.known * 4.5) - Math.max(a.stars, a.known * 4.5));
  // 同名的保留排在前面的
  return unique(hotels.reverse()).reverse().slice(0, 8);
}

export async function findNearby(lng, lat, lang) {
  const elements = await fetchElements(lng, lat);
  const nameOf = (tags) => nameIn(tags, lang);
  return {
    sights: unique(elements.filter((e) => e.tags.tourism).map((e) => ({ name: nameOf(e.tags), ...contact(e) }))),
    foods: unique(
      elements
        .filter((e) => e.tags.amenity === 'restaurant')
        .map((e) => ({ name: nameOf(e.tags), note: e.tags.cuisine.replace(/_/g, ' ').replace(/;/g, ', '), ...contact(e) })),
    ),
  };
}

// 火车站 / 客运码头的查询条件。轮船的范围放宽，码头常在市区外
const TERMINALS = {
  train: (lng, lat) => `nwr(around:20000,${lat},${lng})[railway=station][station!=subway][station!=light_rail][name][wikidata];
out center 500;`,
  ship: (lng, lat) => `nwr(around:30000,${lat},${lng})[amenity=ferry_terminal][name];
out center 150;`,
};

// 最多 3 个车站或码头。地图数据没有“主要”标记：大站、大码头的外语名字多，用它来排
// main = 火车路线实际使用的主站坐标 [经度, 纬度]，离它最近的排第一
export async function findTerminals(lng, lat, mode, lang, main) {
  const elements = await overpass(`${mode}:${lat.toFixed(3)},${lng.toFixed(3)}`, TERMINALS[mode](lng, lat));
  const score = (tags) =>
    Object.keys(tags).filter((key) => key.startsWith('name:')).length + (tags.wikidata ? 10 : 0) + (tags.cruise === 'yes' ? 20 : 0);
  const sorted = [...elements].sort((a, b) => score(b.tags) - score(a.tags));
  if (main) {
    // 约 600 米内算同一个站
    const near = sorted.find((e) => {
      const at = e.center ?? e;
      return Math.hypot((at.lon - main[0]) * Math.cos((main[1] * Math.PI) / 180), at.lat - main[1]) < 0.0055;
    });
    if (near) return [nameIn(near.tags, lang)]; // 认得出主站就只列它，其他的干扰多
  }
  return [...new Set(sorted.map((e) => nameIn(e.tags, lang)))].slice(0, 3);
}

// 行程规划用的候选景点：范围放大到 30 公里，只要有百科条目的
export async function findAttractions(lng, lat) {
  const around = `nwr(around:30000,${lat},${lng})[wikidata][name]`;
  const elements = await overpass(
    `plan:${lat.toFixed(3)},${lng.toFixed(3)}`,
    `${around}[tourism~"^(attraction|museum|zoo|theme_park|aquarium|gallery|viewpoint)$"];
out tags center 700;
${around}[historic~"^(castle|monument|ruins|fort|palace|archaeological_site)$"];
out tags center 300;
${around}[amenity=place_of_worship];
out tags center 400;`,
  );
  const places = elements.map((e) => ({
    id: e.tags.wikidata.split(';')[0].trim(),
    name: e.tags.name,
    allDay: e.tags.tourism === 'theme_park' || e.tags.tourism === 'zoo',
    ...contact(e),
  }));
  return [...new Map(places.map((p) => [p.id, p])).values()].filter((p) => /^Q\d+$/.test(p.id));
}
