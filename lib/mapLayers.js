// 主地图和视频导出地图共用的图层与样式设置
import { addCartoonIcon } from './cartoonIcons';
import { cartoonStyle } from './cartoonStyle';
import { CITIES } from './cities';
import { loadCityIcon } from './cityIcons';
import { LANGUAGES } from './i18n';

export const REAL_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
export const mapStyle = (cartoon) => (cartoon ? cartoonStyle : REAL_STYLE);
export const CJK_FONT = "'Yuanti SC', 'YouYuan', 'PingFang SC', sans-serif";

export const loadMapImage = async (map, id) =>
  id.startsWith('city-') ? loadCityIcon(map, id) : addCartoonIcon(map, id);

// 把所有地名图层改成所选语言（卡通和普通样式都适用）
export function applyLanguage(map, lang) {
  const fields = [...LANGUAGES[lang].mapFields, 'name:latin', 'name'];
  const name = ['coalesce', ...fields.map((field) => ['get', field])];
  for (const layer of map.getStyle().layers) {
    const text = layer.type === 'symbol' && layer.layout?.['text-field'];
    // 只改地名，保留公路编号等其他文字
    if (text && JSON.stringify(text).includes('name')) {
      map.setLayoutProperty(layer.id, 'text-field', name);
    }
  }
}

// 精选城市图标层。重叠时自动隐藏排在后面的城市，放大后出现
export function addCityLayer(map, lang) {
  if (map.getSource('featured')) return;
  map.addSource('featured', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: CITIES.map((city, rank) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [city.lng, city.lat] },
        properties: { id: city.id, rank, ...city.name },
      })),
    },
  });
  map.addLayer({
    id: 'featured',
    type: 'symbol',
    source: 'featured',
    layout: {
      'icon-image': ['concat', 'city-', ['get', 'id']],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.7, 6, 1.1],
      'symbol-sort-key': ['get', 'rank'],
      'text-field': ['get', lang],
      'text-font': ['Noto Sans Bold'],
      'text-size': 14,
      'text-anchor': 'top',
      'text-offset': [0, 2.2],
      'text-optional': true,
    },
    paint: { 'text-color': '#4a3b32', 'text-halo-color': '#fffdf5', 'text-halo-width': 2.5 },
  });
}
