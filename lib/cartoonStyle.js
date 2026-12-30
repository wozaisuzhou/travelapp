// 卡通风格地图样式：数据来自 OpenStreetMap（OpenFreeMap 矢量瓦片，OpenMapTiles 结构）
const INK = '#4a3b32';

// 默认英文；切换语言时由 CartoonMap 改写
const NAME = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
const BOLD = ['Noto Sans Bold'];

const width = (stops) => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops.flat()];

const vector = (id, type, sourceLayer, rest) => ({
  id,
  type,
  source: 'osm',
  'source-layer': sourceLayer,
  ...rest,
});

const byClass = (...classes) => ['match', ['get', 'class'], classes, true, false];

function road(id, classes, color, stops, minzoom) {
  const line = (suffix, paint) =>
    vector(`${id}-${suffix}`, 'line', 'transportation', {
      minzoom,
      filter: byClass(...classes),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint,
    });
  return [
    line('casing', { 'line-color': INK, 'line-width': width(stops.map(([z, w]) => [z, w + Math.min(3, 0.6 + w)])) }),
    line('fill', { 'line-color': color, 'line-width': width(stops) }),
  ];
}

function label(id, sourceLayer, filter, size, extra = {}) {
  const { layout, paint, ...rest } = extra;
  return vector(id, 'symbol', sourceLayer, {
    filter,
    layout: { 'text-field': NAME, 'text-font': BOLD, 'text-size': size, ...layout },
    paint: { 'text-color': INK, 'text-halo-color': '#fffdf5', 'text-halo-width': 2.2, ...paint },
    ...rest,
  });
}

export const cartoonStyle = {
  version: 8,
  projection: { type: 'globe' },
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
  },
  layers: [
    { id: 'land', type: 'background', paint: { 'background-color': '#ffe9a8' } },

    vector('grass', 'fill', 'landcover', {
      filter: byClass('grass', 'farmland', 'wetland'),
      paint: { 'fill-color': '#c4e86b' },
    }),
    vector('wood', 'fill', 'landcover', {
      filter: byClass('wood'),
      paint: { 'fill-color': '#8fd46a' },
    }),
    vector('wood-trees', 'fill', 'landcover', {
      filter: byClass('wood'),
      paint: { 'fill-pattern': 'trees' },
    }),
    vector('sand', 'fill', 'landcover', {
      filter: byClass('sand'),
      paint: { 'fill-color': '#ffd873' },
    }),
    vector('ice', 'fill', 'landcover', {
      filter: byClass('ice'),
      paint: { 'fill-color': '#ffffff' },
    }),
    vector('park', 'fill', 'park', {
      paint: { 'fill-color': '#a9e27a', 'fill-opacity': 0.6 },
    }),

    vector('water', 'fill', 'water', { paint: { 'fill-color': '#5fd0f3' } }),
    vector('water-waves', 'fill', 'water', { paint: { 'fill-pattern': 'waves' } }),
    vector('water-outline', 'line', 'water', {
      paint: { 'line-color': '#2b7fa8', 'line-width': width([[2, 1], [10, 2.5]]) },
    }),
    vector('river', 'line', 'waterway', {
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#5fd0f3', 'line-width': width([[8, 1], [16, 8]]) },
    }),

    ...road('minor', ['minor', 'service'], '#ffffff', [[12, 1], [18, 14]], 12),
    ...road('local', ['secondary', 'tertiary'], '#fff3b0', [[11, 0.5], [18, 16]], 11),
    ...road('main', ['primary'], '#ffd23f', [[8, 0.4], [18, 20]], 8),
    ...road('highway', ['motorway', 'trunk'], '#ff8a5c', [[5, 0.4], [18, 24]], 5),

    vector('rail', 'line', 'transportation', {
      minzoom: 9,
      filter: byClass('rail', 'transit'),
      paint: { 'line-color': INK, 'line-width': 2, 'line-dasharray': [3, 2] },
    }),
    vector('building', 'fill', 'building', {
      minzoom: 14,
      paint: { 'fill-color': '#ffb3ba', 'fill-outline-color': INK },
    }),

    vector('border-country', 'line', 'boundary', {
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#e0567a', 'line-width': width([[1, 1], [10, 3.5]]) },
    }),
    vector('border-state', 'line', 'boundary', {
      minzoom: 3,
      filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
      paint: { 'line-color': '#c9855a', 'line-width': 1.2, 'line-dasharray': [2, 2] },
    }),

    label('water-name', 'water_name', ['has', 'name'], 13, {
      paint: { 'text-color': '#1d6f99' },
    }),
    label('peak', 'mountain_peak', ['has', 'name'], 11, {
      minzoom: 8,
      layout: { 'icon-image': 'mountain', 'text-anchor': 'top', 'text-offset': [0, 1] },
    }),
    label('village', 'place', byClass('village', 'suburb'), 12, { minzoom: 11 }),
    label('town', 'place', byClass('town'), 13, {
      minzoom: 8,
      layout: { 'icon-image': 'dot', 'text-anchor': 'top', 'text-offset': [0, 0.4] },
    }),
    label('city', 'place', byClass('city'), ['interpolate', ['linear'], ['zoom'], 3, 12, 10, 20], {
      minzoom: 3,
      layout: { 'icon-image': 'dot', 'text-anchor': 'top', 'text-offset': [0, 0.4] },
    }),
    label('state', 'place', byClass('state', 'province'), 13, {
      minzoom: 4,
      maxzoom: 8,
      paint: { 'text-color': '#9a6440' },
    }),
    label('country', 'place', byClass('country'), ['interpolate', ['linear'], ['zoom'], 1, 12, 6, 22], {
      maxzoom: 9,
      paint: { 'text-color': '#b0305a' },
    }),
  ],
};
