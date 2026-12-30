// 搜的正好是内置城市的名字时直接回答，不用调 Geoapify。同名的其他地方可以加上国家或州来搜
import { iso1A2Code } from '@rapideditor/country-coder';
import { CITIES } from '../cities.js';

const TAGS = { en: 'en', zh: 'zh-CN', ja: 'ja', fr: 'fr' };
const plain = (name) => name.trim().toLowerCase().replace(/市$/, '');

export function knownCities(text, lang) {
  const wanted = plain(text);
  const countries = new Intl.DisplayNames([TAGS[lang]], { type: 'region' });
  return CITIES.filter((city) => Object.values(city.name).some((name) => plain(name) === wanted)).map((city) => {
    let country = iso1A2Code([city.lng, city.lat]) ?? '';
    // 和地图服务的写法一致：香港、澳门算中国的地区
    const region = country === 'HK' || country === 'MO' ? `CN-${country}` : '';
    if (region) country = 'CN';
    const name = city.name[lang];
    return {
      name,
      names: city.name,
      detail: country ? `${name}, ${countries.of(region ? region.slice(3) : country)}` : name,
      lng: city.lng,
      lat: city.lat,
      country: country.toLowerCase(),
      region,
    };
  });
}
