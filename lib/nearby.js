// 附近的酒店、景点、餐厅用 Geoapify；车站码头和行程规划的候选景点用 OpenStreetMap 的 Overpass API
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

// 酒店、景点、餐厅经自己的服务器查 Geoapify
async function places(params) {
  const res = await fetch(`/api/places?${new URLSearchParams(params)}`);
  if (!res.ok) throw new Error(`places ${res.status}`);
  return res.json();
}

export const findHotels = async (lng, lat, lang) => (await places({ type: 'hotels', lng, lat, lang })).hotels;

export const findNearby = (lng, lat, lang) => places({ lng, lat, lang });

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
