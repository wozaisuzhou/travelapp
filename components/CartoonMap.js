'use client';

import { BRAND } from '../lib/about';
import * as maplibregl from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { LANGUAGES } from '../lib/i18n';
import { addCityLayer, applyLanguage, CJK_FONT, loadMapImage, mapStyle } from '../lib/mapLayers';
import { onFarSide } from '../lib/mapUtils';
import { useTripAnimation } from './useTripAnimation';

maplibregl.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');

// 隐藏背面的标记；屏幕上挤在一起的合并成一个“名字 +N”
function arrangeMarkers(map, items) {
  const groups = [];
  for (const item of items) {
    const lngLat = [item.goal.lng, item.goal.lat];
    const point = map.project(lngLat);
    const hidden = onFarSide(map, point, lngLat);
    const group =
      !hidden && groups.find((g) => Math.abs(g.point.x - point.x) < 70 && Math.abs(g.point.y - point.y) < 55);
    if (group) group.members.push(item);
    else if (!hidden) groups.push({ point, members: [item] });
    item.el.style.visibility = hidden || group ? 'hidden' : '';
  }
  for (const { members } of groups) {
    const [leader, ...rest] = members;
    leader.members = members.map((m) => m.goal);
    const label = rest.length ? `${leader.goal.name} +${rest.length}` : leader.goal.name;
    if (leader.tag.textContent !== label) leader.tag.textContent = label;
  }
}

export default function CartoonMap({ goals, focus, cartoon, lang, onPick, onExplore, trip }) {
  const container = useRef(null);
  const mapRef = useRef(null);
  const onPickRef = useRef(onPick);
  const onExploreRef = useRef(onExplore);
  const styleRef = useRef(true);
  const langRef = useRef(lang);
  const attributionRef = useRef(null);

  useEffect(() => {
    onPickRef.current = onPick;
    onExploreRef.current = onExplore;
  }, [onPick, onExplore]);

  useEffect(() => {
    const map = new maplibregl.Map({
      container: container.current,
      style: mapStyle(true),
      center: [105, 30],
      zoom: 2.2,
      attributionControl: false,
      localIdeographFontFamily: CJK_FONT,
    });
    map.setMissingStyleImageResolver((id) => loadMapImage(map, id));
    map.addControl(new maplibregl.NavigationControl(), 'bottom-right');
    map.on('style.load', () => {
      applyLanguage(map, langRef.current);
      addCityLayer(map, langRef.current);
    });
    map.on('click', (e) => {
      // 点到城市图标或城市名：打开玩乐清单；点到别处：选点
      const layers = ['featured', 'city', 'town', 'label_city', 'label_city_capital', 'label_town'];
      const [hit] = map.queryRenderedFeatures(e.point, { layers: layers.filter((id) => map.getLayer(id)) });
      if (hit) {
        const [lng, lat] = hit.geometry.coordinates;
        const fields = [...LANGUAGES[langRef.current].mapFields, 'name:latin', 'name'];
        const name = fields.map((field) => hit.properties[field]).find(Boolean);
        onExploreRef.current({ lng, lat, name });
        return;
      }
      const { lng, lat } = e.lngLat.wrap();
      onPickRef.current(lng, lat);
    });
    for (const layer of ['featured', 'city', 'town']) {
      map.on('mouseenter', layer, () => (map.getCanvas().style.cursor = 'pointer'));
      map.on('mouseleave', layer, () => (map.getCanvas().style.cursor = ''));
    }
    mapRef.current = map;
    attributionRef.current = null;
    styleRef.current = true;
    return () => map.remove();
  }, []);

  useTripAnimation(mapRef, trip);

  useEffect(() => {
    const map = mapRef.current;
    langRef.current = lang;
    if (map.style?._loaded) {
      applyLanguage(map, lang);
      if (map.getLayer('featured')) map.setLayoutProperty('featured', 'text-field', ['get', lang]);
    }

    if (attributionRef.current) map.removeControl(attributionRef.current);
    attributionRef.current = new maplibregl.AttributionControl({
      customAttribution: LANGUAGES[lang].attribution,
    });
    map.addControl(attributionRef.current, 'bottom-right');
  }, [lang]);

  useEffect(() => {
    if (styleRef.current === cartoon) return;
    styleRef.current = cartoon;
    mapRef.current.setStyle(mapStyle(cartoon), { diff: false });
  }, [cartoon]);

  useEffect(() => {
    const map = mapRef.current;
    const items = goals.map((goal) => {
      const el = document.createElement('div');
      el.className = 'marker';
      el.title = goal.name;
      const pin = document.createElement('span');
      pin.textContent = goal.visited ? '🏆' : '🚩';
      const tag = document.createElement('b');
      tag.textContent = goal.name; // textContent：地名不会被当作 HTML 解析
      const item = { goal, el, tag, members: [goal] };
      el.append(pin, tag);
      el.addEventListener('click', (e) => {
        e.stopPropagation(); // 不再触发地图选点
        // 合并的标记：先放大展开；已经放得很大时直接打开
        if (item.members.length > 1 && map.getZoom() < 11) {
          const bounds = new maplibregl.LngLatBounds();
          item.members.forEach((g) => bounds.extend([g.lng, g.lat]));
          map.fitBounds(bounds, { padding: 120, maxZoom: 12 });
        } else {
          onExploreRef.current(goal);
        }
      });
      item.marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([goal.lng, goal.lat])
        .addTo(map);
      return item;
    });
    const arrange = () => arrangeMarkers(map, items);
    arrange();
    map.on('render', arrange); // 移动、缩放、投影切换后都会触发
    return () => {
      map.off('render', arrange);
      items.forEach((item) => item.marker.remove());
    };
  }, [goals]);

  useEffect(() => {
    if (focus) mapRef.current.flyTo({ center: [focus.lng, focus.lat], zoom: 9, duration: 2500 });
  }, [focus]);

  return (
    <>
      <div ref={container} className="map" />
      <span className="studio-badge">
        <img src={BRAND.mark} alt="" width="34" height="34" />
        <span style={{ fontFamily: BRAND.font }}>{BRAND.parts[0]}<b>{BRAND.parts[1]}</b></span>
      </span>
    </>
  );
}
