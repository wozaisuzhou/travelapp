// 地点搜索和坐标反查
import { fail } from '../../../lib/server/auth.js';
import { cached, expectOk, tooMany } from '../../../lib/server/geoapify.js';
import { knownCities } from '../../../lib/server/knownCities.js';

const LANGS = ['en', 'zh', 'ja', 'fr'];
// 香港、澳门的地区代码不一定给，按时区认
const SPECIAL = { 'Asia/Hong_Kong': 'CN-HK', 'Asia/Macau': 'CN-MO' };

// 店名里的通用词。地图上常只记简称（Hali Country Hotel 记作 Hali），全名查不到时去掉它们再查
const GENERIC = /\b(?:hotel|hostel|guest ?house|inn|lodge|resort|motel|apartments?|country|farm ?stay|restaurant|cafe|bed (?:and|&) breakfast|b&b)\b|酒店|宾馆|旅馆|民宿|餐厅|ホテル/gi;

// 地图数据里记录的各语言名字
function namesOf(tags = {}, lang, name) {
  const names = {
    en: tags['name:en'] || tags.int_name || tags['name:latin'],
    zh: tags['name:zh-Hans'] || tags['_place_name:zh-Hans'] || tags['name:zh'],
    ja: tags['name:ja'],
    fr: tags['name:fr'],
  };
  if (name) names[lang] ||= name;
  return Object.fromEntries(Object.entries(names).filter(([, value]) => value));
}

function toPlace(item, lang, byCity) {
  // 点地图时要的是城市名；匹配到的是城区时，它的多语言名字不能当城市名用
  const name = (byCity && item.city) || item.name || item.city || item.address_line1 || item.formatted;
  const own = name === item.name;
  return {
    name,
    names: own ? namesOf(item.other_names, lang, name) : { [lang]: name },
    detail: item.formatted,
    lng: item.lon,
    lat: item.lat,
    country: item.country_code ?? '',
    region: SPECIAL[item.timezone?.name] ?? item.iso3166_2 ?? '',
  };
}

const point = (params) => {
  const [lng, lat] = [params.get('lng'), params.get('lat')].map((v) => (v ? Number(v) : NaN));
  return Math.abs(lng) <= 180 && Math.abs(lat) <= 90 ? { lng, lat } : null;
};

export async function GET(request) {
  if (tooMany(request)) return fail('too_many', 429);
  const params = new URL(request.url).searchParams;
  const lang = LANGS.includes(params.get('lang')) ? params.get('lang') : 'en';
  const type = params.get('type');
  const at = point(params);
  const text = (params.get('q') ?? '').trim().replace(/\s+/g, ' ').slice(0, 200);
  try {
    if (type === 'reverse') {
      if (!at) return fail('bad_request', 400);
      const query = { lat: at.lat.toFixed(3), lon: at.lng.toFixed(3), lang, type: 'city', format: 'json' };
      const places = await cached('geocode/reverse', query, (res) => expectOk(res).results.map((r) => toPlace(r, lang, true)));
      return Response.json({ places });
    }
    if (!text || (type === 'near' && !at)) return fail('bad_request', 400);
    if (type !== 'near') {
      const known = knownCities(text, lang);
      if (known.length) return Response.json({ places: known });
    }
    // 大小写不同的同一个词只查一次
    const query = { text: text.toLowerCase(), lang, limit: type === 'near' ? '5' : '6', format: 'json' };
    // near：在一座城市周围 50 公里内找店名或地址
    if (type === 'near') query.filter = `circle:${at.lng.toFixed(2)},${at.lat.toFixed(2)},50000`;
    // 范围大时类别一多服务会什么都不返回
    const byName = (name, radius, categories = 'accommodation,catering,tourism') => {
      const params = { categories, filter: `circle:${at.lng.toFixed(2)},${at.lat.toFixed(2)},${radius}`, name, limit: '5', lang };
      return cached('../v2/places', params, (res) => expectOk(res).features.map((feature) => toPlace(feature.properties, lang)));
    };
    const search = (extra, keep = () => true) =>
      cached('geocode/search', { ...query, ...extra }, (res) => expectOk(res).results.filter(keep).map((r) => toPlace(r, lang)));
    // 去掉通用词后剩下的连接词和标点也去掉（“Hotel & Restaurant”会剩个 &）
    const short = query.text.replace(GENERIC, ' ').replace(/(?<=^|\s)(?:&|and|the|[-–|,.()/+])(?=\s|$)|[,()|]/g, ' ').replace(/\s+/g, ' ').trim();
    const shorter = short.length >= 2 && short !== query.text ? short : null;
    if (type === 'near') {
      let places = await search();
      // 文字搜索带范围时查不到简称，还常匹配到别家（只对上了通用词），改按名字查附近的住宿、餐馆和景点
      if (shorter && !places.some((p) => p.name.toLowerCase().includes(shorter))) {
        let named = await byName(shorter, 50000);
        // 还带着国家、地区名的（“hali iceland”），只用第一个词再查
        const [first, ...rest] = shorter.split(' ');
        if (!named.length && rest.length && first.length >= 3) named = await byName(first, 50000);
        places = [...named, ...places].slice(0, 5);
      }
      return Response.json({ places });
    }
    // 只按文字搜，车站、路牌常排在同名城市前面，所以另查一次城市放最前
    const [cities, all] = await Promise.all([// type=city 偶尔返回街道等，名字要就是城市名
      search({ type: 'city' }, (r) => r.result_type === 'city' && r.rank?.match_type === 'full_match' && (!r.name || !r.city || r.name === r.city)), search()]);
    const near = (a, b) => Math.abs(a.lng - b.lng) < 0.05 && Math.abs(a.lat - b.lat) < 0.05;
    const places = [...cities.slice(0, 3), ...all.filter((p) => !cities.slice(0, 3).some((c) => near(c, p)))];
    // 名字完全对得上的再提前（搜“京都”时，京都市排在东京都前面）
    const plain = (name) => name.toLowerCase().replace(/市$/, '');
    const exact = (p) => Number(plain(p.name) === plain(text));
    places.sort((a, b) => exact(b) - exact(a));
    // 查到的名字里根本没有那个简称（多半只对上了通用词），就把简称的结果排在前面
    // 店名到处都有重名，带着行程位置时，把附近的简称结果排在前面
    let extra = shorter && at ? await byName(shorter.split(' ')[0], 300000, 'accommodation') : [];
    if (shorter && !extra.length && !places.some((p) => p.name.toLowerCase().includes(shorter))) extra = await search({ text: shorter });
    const same = (a, b) => a.lng === b.lng && a.lat === b.lat;
    return Response.json({ places: [...extra, ...places.filter((p) => !extra.some((x) => same(x, p)))].slice(0, 6) });
  } catch (error) {
    console.error('geo:', error.message);
    return fail('search_failed', 502);
  }
}
