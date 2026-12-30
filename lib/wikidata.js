// 从 Wikidata（开放数据）查一个地点的各语言名字，用坐标确认是同一个地方
const API = 'https://www.wikidata.org/w/api.php';

async function call(params) {
  const res = await fetch(`${API}?${new URLSearchParams({ format: 'json', origin: '*', ...params })}`);
  if (!res.ok) throw new Error(`Wikidata ${res.status}`);
  return res.json();
}

// 找不到返回 null
export async function lookupNames({ name, lng, lat }) {
  // 假名按日语查，汉字按中文查，其余按英语
  const language = /[\u3040-\u30ff]/.test(name) ? 'ja' : /[\u4e00-\u9fff]/.test(name) ? 'zh' : 'en';
  const { search = [] } = await call({ action: 'wbsearchentities', search: name, language, uselang: language, type: 'item', limit: '10' });
  if (!search.length) return null;
  const { entities } = await call({ action: 'wbgetentities', ids: search.map((s) => s.id).join('|'), props: 'labels|claims' });
  const match = search
    .map((s) => entities[s.id])
    .find((entity) => {
      const point = entity?.claims?.P625?.[0]?.mainsnak?.datavalue?.value;
      return point && Math.abs(point.longitude - lng) < 0.15 && Math.abs(point.latitude - lat) < 0.1;
    });
  if (!match) return null;
  const label = (...codes) => codes.map((code) => match.labels?.[code]?.value).find(Boolean);
  const names = { en: label('en', 'mul'), zh: label('zh-hans', 'zh-cn', 'zh'), ja: label('ja'), fr: label('fr') };
  return Object.fromEntries(Object.entries(names).filter(([, value]) => value));
}
