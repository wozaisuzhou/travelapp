// 地名按界面语言显示。优先用内置的翻译，其次用添加时从地图数据里存下的各语言名字
import { CITIES } from './cities';

const BUILT_IN = new Map();
for (const city of CITIES) {
  for (const entry of [...city.sights, ...city.foods, city.name]) {
    for (const value of Object.values(entry)) BUILT_IN.set(value.toLowerCase(), entry);
  }
}

export const isBuiltIn = (name) => BUILT_IN.has(name.toLowerCase());

export const displayName = (place, lang) =>
  BUILT_IN.get(place.name.toLowerCase())?.[lang] ?? place.names?.[lang] ?? place.name;
