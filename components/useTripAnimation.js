'use client';

import * as maplibregl from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import {
  addRouteLayers, ease, followCenter, kmPerPixel, legDuration, legZoom, line, travelled, walker,
} from '../lib/tripAnimation';
import { showcase } from '../lib/showcase';
import { VEHICLES } from '../lib/vehicles';

// 视野内要让出的面板区域
function viewPadding(map) {
  const { clientWidth, clientHeight } = map.getContainer();
  return clientWidth > 640
    ? { left: 360, top: 0, right: 0, bottom: 0 }
    : { left: 0, top: 0, right: 0, bottom: Math.round(clientHeight * 0.4) };
}

export function useTripAnimation(mapRef, { legs, playId, onLeg, onDone, formatClock, avatar, shows }) {
  const data = useRef({ route: line([]), trail: line([]) });
  const callbacks = useRef({});
  useEffect(() => {
    callbacks.current = { onLeg, onDone, formatClock, shows };
  });

  // 切换地图样式后图层会丢失，需要重新添加
  useEffect(() => {
    const map = mapRef.current;
    const restore = () => {
      addRouteLayers(map);
      map.getSource('route').setData(data.current.route);
      map.getSource('trail').setData(data.current.trail);
    };
    map.on('style.load', restore);
    return () => map.off('style.load', restore);
  }, [mapRef]);

  function setLine(id, parts) {
    data.current[id] = line(parts);
    mapRef.current.getSource(id)?.setData(data.current[id]);
  }

  useEffect(() => {
    setLine('route', legs);
    setLine('trail', []);
  }, [legs]);

  useEffect(() => {
    if (!playId || !legs.length) return;
    const map = mapRef.current;
    let cars = [];
    let frame;
    let timer;
    let closeShow;
    let follow = true;
    let finished = false;
    const stopFollowing = () => (follow = false); // 用户拖动地图后不再跟随
    map.on('dragstart', stopFollowing);

    const removeCars = () => cars.forEach((car) => car.marker.remove());
    const replaced = avatar?.place === 'replace';
    const above = avatar && !replaced;

    const avatarElement = () => {
      const img = document.createElement('img');
      img.src = avatar.image;
      img.alt = '';
      img.className = 'trip-avatar';
      return img;
    };
    const avatarMarker =
      above &&
      new maplibregl.Marker({ element: avatarElement(), offset: [0, -52], opacityWhenCovered: '0' })
        .setLngLat(legs[0].coords[0])
        .addTo(map);

    // 跟着交通工具走的计时牌（不随车身旋转）
    const clock = document.createElement('div');
    clock.className = 'trip-clock';
    const clockMarker = new maplibregl.Marker({ element: clock, anchor: 'bottom', offset: [0, above ? -80 : -34], opacityWhenCovered: '0' })
      .setLngLat(legs[0].coords[0])
      .addTo(map);

    // 第 0 节是车头；倒序添加，让车头盖在车厢上面
    function createCars(vehicle, start) {
      removeCars();
      cars = [];
      for (let i = (replaced ? 1 : (vehicle.cars ?? 1)) - 1; i >= 0; i--) {
        const el = replaced ? avatarElement() : document.createElement('div');
        if (!replaced) {
          el.className = 'vehicle';
          el.innerHTML = i ? vehicle.carriage : vehicle.svg; // 固定的内置图形
        }
        const marker = new maplibregl.Marker({ element: el, rotationAlignment: replaced ? 'viewport' : 'map' }).setLngLat(start).addTo(map);
        cars[i] = { el, marker };
      }
    }

    function fly(index) {
      const leg = legs[index];
      const vehicle = VEHICLES[leg.mode];
      const path = walker(leg.coords);
      const duration = legDuration(leg);
      const zoom = legZoom(leg);
      const start = path.at(0);
      createCars(vehicle, start);
      callbacks.current.onLeg(index);
      follow = true;

      // 车头走到 head 公里处时，摆放每节车厢，返回车头位置
      function place(head) {
        const unit = kmPerPixel(map, path.at(head)[1]);
        const length = (cars.length > 1 ? vehicle.spacing : 40) * unit;
        cars.forEach(({ el, marker }, i) => {
          const km = head - i * length;
          el.style.visibility = km < 0 ? 'hidden' : ''; // 车厢依次驶出车站
          marker.setLngLat(path.at(km)).setRotation(replaced ? 0 : path.heading(km, length / 2));
        });
        const { hours, km } = travelled(legs, index, head / path.total);
        const text = callbacks.current.formatClock(hours, km);
        if (clock.textContent !== text) clock.textContent = text;
        clockMarker.setLngLat(path.at(head));
        if (avatarMarker) avatarMarker.setLngLat(path.at(head));
        return unit;
      }

      place(0);
      map.easeTo({ center: start, zoom, padding: viewPadding(map), duration: 1200 });

      timer = setTimeout(() => {
        let began;
        const step = (now) => {
          began ??= now;
          const t = Math.min(1, (now - began) / duration);
          const head = ease(t) * path.total;
          const unit = place(head);
          setLine('trail', [...legs.slice(0, index), { mode: leg.mode, coords: path.travelled(head) }]);
          if (follow) map.jumpTo({ center: followCenter(path, head, unit) });
          if (t < 1) frame = requestAnimationFrame(step);
          else arrive(index);
        };
        frame = requestAnimationFrame(step);
      }, 1300);
    }
    // 到站：有照片或视频就先放完，再出发
    function arrive(index) {
      const go = () => {
        if (index + 1 < legs.length) timer = setTimeout(() => fly(index + 1), 600);
        else {
          finished = true;
          timer = setTimeout(() => callbacks.current.onDone(), 2000); // 停一下，让人看清总时间
        }
      };
      const items = callbacks.current.shows?.[index];
      if (!items?.length) return go();
      timer = setTimeout(() => (closeShow = showcase(map.getContainer().parentElement, items, go)), 500);
    }
    fly(0);

    return () => {
      clearTimeout(timer);
      closeShow?.();
      cancelAnimationFrame(frame);
      map.off('dragstart', stopFollowing);
      removeCars();
      if (!finished) setLine('trail', []); // 中途停下时不留半截红线；走完的保留
      clockMarker.remove();
      if (avatarMarker) avatarMarker.remove();
      map.stop();
      map.easeTo({ padding: { top: 0, right: 0, bottom: 0, left: 0 }, duration: 600 });
    };
  }, [playId]);
}
