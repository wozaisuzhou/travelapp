// OpenStreetMap Nominatim 地点搜索。
// 使用条款：每秒最多 1 次请求，禁止“边打字边搜索”，所以只在提交时调用。
import { LANGUAGES } from './i18n';

const BASE = 'https://nominatim.openstreetmap.org';

let nextSlot = 0;

async function request(path, params, lang) {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  nextSlot = now + wait + 1100;
  if (wait) await new Promise((resolve) => setTimeout(resolve, wait));

  const query = new URLSearchParams({ format: 'jsonv2', 'accept-language': LANGUAGES[lang].htmlLang, addressdetails: '1', namedetails: '1', ...params });
  const res = await fetch(`${BASE}/${path}?${query}`);
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  return res.json();
}

// 地图数据里记录的各语言名字，没有的语言就不填
function namesOf(tags = {}) {
  const names = {
    en: tags['name:en'] || tags.int_name || tags['name:latin'],
    zh: tags['name:zh-Hans'] || tags['name:zh'],
    ja: tags['name:ja'],
    fr: tags['name:fr'],
  };
  return Object.fromEntries(Object.entries(names).filter(([, value]) => value));
}

function toPlace(item) {
  return {
    names: namesOf(item.namedetails),
    name: item.name || item.display_name.split(',')[0],
    detail: item.display_name,
    lng: Number(item.lon),
    lat: Number(item.lat),
    country: item.address?.country_code ?? '',
    region: item.address?.['ISO3166-2-lvl3'] ?? '',
  };
}

export async function searchPlaces(text, lang) {
  const items = await request('search', { q: text, limit: '6' }, lang);
  // Nominatim 偶尔返回重复条目，按坐标和地址去重
  const places = items.map(toPlace);
  return [...new Map(places.map((p) => [`${p.lng},${p.lat},${p.detail}`, p])).values()];
}

export async function reverseGeocode(lng, lat, lang) {
  const item = await request('reverse', { lon: lng, lat, zoom: '10' }, lang);
  if (item.error) return { name: null, detail: `${lat.toFixed(3)}, ${lng.toFixed(3)}`, lng, lat, country: '' };
  return { ...toPlace(item), lng, lat };
}
