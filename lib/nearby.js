// 附近的酒店、景点、餐厅、车站和码头，都经自己的服务器查 Geoapify
async function places(params) {
  const res = await fetch(`/api/places?${new URLSearchParams(params)}`);
  if (!res.ok) throw new Error(`places ${res.status}`);
  return res.json();
}

export const findHotels = async (lng, lat, lang) => (await places({ type: 'hotels', lng, lat, lang })).hotels;

export const findNearby = (lng, lat, lang) => places({ lng, lat, lang });

// 最多 3 个车站或码头
// main = 火车路线实际使用的主站坐标 [经度, 纬度]，离它最近的排第一
export async function findTerminals(lng, lat, mode, lang, main) {
  const { places: found } = await places({ type: mode === 'train' ? 'stations' : 'ports', lng, lat, lang });
  if (main) {
    // 约 600 米内算同一个站
    const near = found.find((p) => Math.hypot((p.lng - main[0]) * Math.cos((main[1] * Math.PI) / 180), p.lat - main[1]) < 0.0055);
    if (near) return [near.name]; // 认得出主站就只列它，其他的干扰多
  }
  return [...new Set(found.map((p) => p.name))].slice(0, 3);
}

// 行程规划用的候选景点
export const findAttractions = async (lng, lat, lang) => (await places({ type: 'plan', lng, lat, lang })).places;
