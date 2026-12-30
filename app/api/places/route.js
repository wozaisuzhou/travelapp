// 附近的酒店、景点和餐厅（Geoapify Places）。每 20 条结果扣 1 点，结果缓存
import { fail } from '../../../lib/server/auth.js';
import { cached, expectOk, tooMany } from '../../../lib/server/geoapify.js';

const LANGS = ['en', 'zh', 'ja', 'fr'];
const NAME_TAGS = { en: ['name:en'], zh: ['name:zh-Hans', 'name:zh'], ja: ['name:ja'], fr: ['name:fr'] };

// 官网是网友填的，只接受网页地址
function website(site = '') {
  if (/^https?:\/\//i.test(site)) return site;
  return site.startsWith('www.') ? `https://${site}` : null;
}

function query(categories, at, radius, limit) {
  const circle = `${at.lng},${at.lat}`;
  return cached('../v2/places', { categories, filter: `circle:${circle},${radius}`, bias: `proximity:${circle}`, limit: String(limit) }, (res) =>
    expectOk(res).features.map(({ properties: p }) => ({ lat: p.lat, lng: p.lon, website: p.website, tags: p.datasource?.raw ?? {}, name: p.name })),
  );
}

const unique = (items) => [...new Map(items.map((i) => [i.name, i])).values()];

export async function GET(request) {
  if (tooMany(request)) return fail('too_many', 429);
  const params = new URL(request.url).searchParams;
  const lang = LANGS.includes(params.get('lang')) ? params.get('lang') : 'en';
  const [lng, lat] = [params.get('lng'), params.get('lat')].map((v) => (v ? Number(v) : NaN));
  if (!(Math.abs(lng) <= 180 && Math.abs(lat) <= 90)) return fail('bad_request', 400);
  const at = { lng: Number(lng.toFixed(3)), lat: Number(lat.toFixed(3)) };
  const item = (p) => ({
    name: [...NAME_TAGS[lang].map((key) => p.tags[key]), p.tags['name:en'], p.name].find(Boolean), // 没有本语言的名字时用英文
    lat: p.lat,
    lng: p.lng,
    website: website(p.website ?? p.tags.website ?? p.tags['contact:website']),
  });
  const named = (list) => list.filter((p) => p.name);
  try {
    if (params.get('type') === 'hotels') {
      const stars = (tags) => Math.min(5, Math.floor(parseFloat(tags.stars)) || 0);
      // 地图数据里没有评分：星级高的、有百科条目的、有官网的排前面
      const rank = (p) => Math.max(stars(p.tags), p.tags.wikidata ? 4.5 : 0) * 10 + (p.website || p.tags.website ? 1 : 0);
      const found = named(await query('accommodation.hotel', at, 5000, 100)).sort((a, b) => rank(b) - rank(a));
      return Response.json({ hotels: unique(found.map((p) => ({ ...item(p), stars: stars(p.tags), known: !!p.tags.wikidata }))).slice(0, 8) });
    }
    const [sights, foods] = await Promise.all([
      query('tourism.attraction,tourism.sights,entertainment.museum,entertainment.zoo,entertainment.theme_park,entertainment.aquarium', at, 10000, 100),
      query('catering.restaurant', at, 5000, 60),
    ]);
    return Response.json({
      // 景点只要有百科条目的
      sights: unique(named(sights).filter((p) => p.tags.wikidata).map(item)).slice(0, 15),
      foods: unique(
        named(foods)
          .filter((p) => p.tags.cuisine)
          .map((p) => ({ ...item(p), note: p.tags.cuisine.replace(/_/g, ' ').replace(/;/g, ', ') })),
      ).slice(0, 12),
    });
  } catch (error) {
    console.error('places:', error.message);
    return fail('search_failed', 502);
  }
}
