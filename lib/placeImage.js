// 给清单里的景点、美食找一张可以自由使用的图片（维基百科配图，且必须在维基共享资源上），带作者和许可证
import { distanceKm } from './routes';

const WIKIS = { en: 'en', zh: 'zh', ja: 'ja', fr: 'fr' };
const cache = new Map();

async function api(host, params) {
  const res = await fetch(`https://${host}/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', origin: '*', ...params })}`);
  if (!res.ok) throw new Error(`wiki ${res.status}`);
  return Object.values((await res.json()).query?.pages ?? {});
}

const plain = (html) => new DOMParser().parseFromString(html ?? '', 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
const simple = (text) => text.toLowerCase().replace(/\s*[(（].*?[)）]/g, '').replace(/[^\p{L}\p{N}]/gu, '');

// 宁可没有图，也不要放错图：景点要求条目坐标在这座城市附近，没有坐标的要求标题对得上
async function pageImage(wiki, name, place) {
  const near = (page) => {
    const at = page.coordinates?.[0];
    return at ? distanceKm([at.lon, at.lat], [place.lng, place.lat]) < 80 : undefined;
  };
  const props = { prop: 'pageimages|coordinates', piprop: 'name', redirects: '1', converttitles: '1' };
  // 先按标题直接查：别名和中文繁简会自动对上
  const [exact] = await api(`${wiki}.wikipedia.org`, { titles: name, ...props });
  if (exact?.pageimage && near(exact) !== false) return exact.pageimage;
  const pages = await api(`${wiki}.wikipedia.org`, { generator: 'search', gsrsearch: name, gsrlimit: '5', ...props });
  const wanted = simple(name);
  const match = pages
    .sort((a, b) => a.index - b.index)
    .find((page) => {
      if (!page.pageimage) return false;
      const title = simple(page.title);
      return near(page) ?? (title && (title.includes(wanted) || wanted.includes(title)));
    });
  return match?.pageimage;
}

async function lookUp(name, place, lang) {
  for (const wiki of new Set([WIKIS[lang] ?? 'en', 'en'])) {
    const file = await pageImage(wiki, name, place);
    if (!file) continue;
    const [page] = await api('commons.wikimedia.org', {
      titles: `File:${file}`, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '960',
    });
    const info = page?.imageinfo?.[0]; // 不在共享资源上的多半是合理使用图片，不能用
    if (!info?.thumburl) continue;
    const res = await fetch(info.thumburl);
    if (!res.ok) continue;
    const meta = info.extmetadata ?? {};
    const credit = [plain(meta.Artist?.value).slice(0, 40), meta.LicenseShortName?.value, 'Wikimedia Commons'].filter(Boolean).join(' · ');
    return { blob: await res.blob(), credit };
  }
  return null;
}

// 查过的记在内存里；网络出错的下次再查
export function placeImage(name, place, lang) {
  const key = `${lang}|${name}|${place.lng.toFixed(1)},${place.lat.toFixed(1)}`;
  if (!cache.has(key)) {
    cache.set(key, lookUp(name, place, lang).catch(() => {
      cache.delete(key);
      return null;
    }));
  }
  return cache.get(key);
}
