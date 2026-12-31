// 地点搜索和反查，经自己的服务器调用 Geoapify。
// 只在提交时搜索，不边打字边查：每次请求都算额度
async function request(params) {
  const res = await fetch(`/api/geo?${new URLSearchParams(params)}`);
  if (!res.ok) throw new Error(`geo ${res.status}`);
  return (await res.json()).places;
}

// 同一个地方偶尔返回两次，按坐标和地址去重
const unique = (places) => [...new Map(places.map((p) => [`${p.lng},${p.lat},${p.detail}`, p])).values()];

// at：行程里的一个地点，店名重名时优先找它附近的
export const searchPlaces = async (text, lang, at) =>
  unique(await request({ q: text, lang, ...(at && { lng: at.lng, lat: at.lat }) }));

// 在一座城市周围约 50 公里内找店名或地址
export const searchNear = async (text, area, lang) =>
  unique(await request({ type: 'near', q: text, lang, lng: area.lng, lat: area.lat }));

export async function reverseGeocode(lng, lat, lang) {
  const [place] = await request({ type: 'reverse', lng, lat, lang });
  if (!place) return { name: null, detail: `${lat.toFixed(3)}, ${lng.toFixed(3)}`, lng, lat, country: '' };
  return { ...place, lng, lat };
}
