// 把旅程动画逐帧渲染成 MP4：另建一张屏幕外的地图，每帧等瓦片加载完再写入
import { BRAND } from './about';
import * as maplibregl from 'maplibre-gl';
import {
  BufferTarget, CanvasSource, getFirstEncodableVideoCodec, Mp4OutputFormat, Output, QUALITY_HIGH,
} from 'mediabunny';
import { LANGUAGES } from './i18n';
import { onFarSide } from './mapUtils';
import { addCityLayer, applyLanguage, CJK_FONT, loadMapImage, mapStyle } from './mapLayers';
import {
  addRouteLayers, ease, followCenter, kmPerPixel, legDuration, legZoom, line, travelled, walker,
} from './tripAnimation';
import { CLIP_SECONDS, PHOTO_SECONDS } from './media';
import { VEHICLES } from './vehicles';

export const VIDEO_FORMATS = {
  landscape: { label: '16:9 · 1920×1080', width: 960, height: 540 },
  portrait: { label: '9:16 · 1080×1920', width: 540, height: 960 },
  post: { label: '4:5 · 1080×1350', width: 540, height: 675, still: true }, // Instagram 帖子图片
};

const FPS = 30;
const SCALE = 2; // 地图按一半尺寸布局、两倍像素渲染，文字大小才合适
const INK = '#4a3b32';
const CREDIT = '© OpenStreetMap contributors  © OpenMapTiles  Powered by Geoapify';

const loadSvg = async (svg) => {
  const img = new Image();
  const source = svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  await img.decode();
  return img;
};

// 页面切到后台时浏览器停止渲染，暂停等用户回来
const visible = () =>
  new Promise((resolve) => {
    if (!document.hidden) return resolve();
    const check = () => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', check);
      resolve();
    };
    document.addEventListener('visibilitychange', check);
  });

// 等地图把这一帧需要的瓦片和图层都画好
const settled = (map) =>
  new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      map.off('idle', done);
      resolve();
    };
    const timer = setTimeout(done, 10000);
    map.on('idle', done);
    map.triggerRepaint();
  });

function pill(ctx, text, x, y, size) {
  ctx.font = `bold ${size}px ${CJK_FONT}`;
  const width = ctx.measureText(text).width + size * 1.4;
  const height = size * 1.8;
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - height / 2, width, height, height / 2);
  ctx.fillStyle = '#fffaf0';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
}

// 生成每一帧的状态：先把镜头移到起点，再沿路线前进，最后停留。
// 给了全景镜头 overview 就在前后各加一张标题卡
function* timeline(legs, overview, shows) {
  const frames = (ms) => Math.round((ms / 1000) * FPS);
  const paths = legs.map((leg) => walker(leg.coords));
  let camera = overview ?? { center: paths[0].at(0), zoom: Math.max(1.5, legZoom(legs[0]) - 2) };
  const move = (from, to, t) => {
    const turn = ((((to.center[0] - from.center[0]) % 360) + 540) % 360) - 180;
    return {
      center: [from.center[0] + turn * t, from.center[1] + (to.center[1] - from.center[1]) * t],
      zoom: from.zoom + (to.zoom - from.zoom) * t,
    };
  };
  // 淡入淡出
  const fade = (i, n) => Math.min(1, i / 8, (n - i) / 8);

  if (overview) {
    for (let i = 0, n = frames(2500); i < n; i++) {
      yield { index: 0, path: paths[0], head: 0, camera, card: 'intro', alpha: fade(i + 8, n) };
    }
  }

  for (let index = 0; index < legs.length; index++) {
    const leg = legs[index];
    const path = paths[index];
    const zoom = legZoom(leg);
    const from = camera;
    const start = path.at(0);
    for (let i = 1, n = frames(1200); i <= n; i++) {
      camera = move(from, { center: start, zoom }, ease(i / n));
      yield { index, path, head: 0, camera };
    }
    for (let i = 0, n = frames(legDuration(leg)); i <= n; i++) {
      yield { index, path, head: ease(i / n) * path.total, zoom, follow: true };
    }
    camera = { center: path.at(path.total), zoom };
    for (const item of shows[index] ?? []) {
      for (let i = 0, n = frames(item.seconds * 1000); i < n; i++) {
        yield { index, path, head: path.total, zoom, follow: true, show: { item, time: i / FPS, progress: i / n, alpha: Math.min(1, (i + 1) / 8, (n - i) / 8) } };
      }
    }
    for (let i = 0, n = frames(index + 1 < legs.length ? 600 : 2000); i < n; i++) {
      yield { index, path, head: path.total, zoom, follow: true };
    }
  }

  if (overview) {
    const index = legs.length - 1;
    const end = { index, path: paths[index], head: paths[index].total };
    for (let i = 1, n = frames(1500); i <= n; i++) yield { ...end, camera: move(camera, overview, ease(i / n)), done: true };
    for (let i = 0, n = frames(3000); i < n; i++) {
      yield { ...end, camera: overview, done: true, card: 'outro', alpha: Math.min(1, i / 8) };
    }
  }
}

// 能看到整条路线的镜头。地球投影下 cameraForBounds 会偏到极地，这里按墨卡托自己算。
// 下面约三成留给标题卡，路线放在上面
function overviewOf(legs, width, height) {
  const mercY = (lat) => (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) / 360;
  const latAt = (y) => (Math.atan(Math.exp(((180 - y * 360) * Math.PI) / 180)) * 360) / Math.PI - 90;
  // 各段经度是分别展开的（跨太平洋时可能差 360°），先接成连续的
  let last = legs[0].coords[0][0];
  const all = legs.flatMap((leg) => leg.coords).map(([lng, lat]) => {
    last += ((((lng - last) % 360) + 540) % 360) - 180;
    return [last, lat];
  });
  const range = (values) => [values.reduce((a, b) => Math.min(a, b)), values.reduce((a, b) => Math.max(a, b))];
  const [west, east] = range(all.map((c) => c[0]));
  const [top, bottom] = range(all.map((c) => mercY(c[1])));
  const fit = (room, span) => Math.log2(room / (512 * Math.max(span, 1e-6)));
  const zoom = Math.max(0.8, Math.min(9, fit(width * 0.76, (east - west) / 360), fit(height * 0.5, bottom - top)));
  const down = (height * 0.14) / (512 * 2 ** zoom); // 镜头中心下移，路线就显得靠上
  return { center: [(west + east) / 2, latAt((top + bottom) / 2 + down)], zoom };
}

// 按宽度折行
function wrap(ctx, text, width) {
  const lines = [''];
  for (const word of text.split(/(?<=\s)|(?<=[\u3000-\u9fff])/)) {
    if (lines.at(-1) && ctx.measureText(lines.at(-1) + word).width > width) lines.push('');
    lines[lines.length - 1] += word;
  }
  return lines;
}

// 片头片尾的标题卡。rows 是 [文字, 字号]，放在画面下方，不挡住地图上的路线
function card(ctx, rows, width, height, alpha) {
  const inner = Math.min(width - 80, 640);
  const laid = rows.flatMap(([text, size]) => {
    ctx.font = `bold ${size}px ${CJK_FONT}`;
    return wrap(ctx, text, inner).map((line) => [line, size]);
  });
  const tall = laid.reduce((sum, [, size]) => sum + size * 1.45, 0) + 36;
  const top = height - tall - 48;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.roundRect((width - inner - 48) / 2, top, inner + 48, tall, 26);
  ctx.fillStyle = 'rgba(255, 250, 240, 0.95)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let y = top + 18;
  for (const [line, size] of laid) {
    ctx.font = `bold ${size}px ${CJK_FONT}`;
    ctx.fillText(line.trim(), width / 2, y + (size * 1.45) / 2);
    y += size * 1.45;
  }
  ctx.restore();
}

function drawAvatar(ctx, image, x, y) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 24, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.clip();
  ctx.drawImage(image, x - 24, y - 24, 48, 48);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, 24, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

// 把照片或视频读进来。视频逐帧跳到对应时间再画
async function openMedia(item) {
  if (item.type === 'card') return { label: item.label, emoji: item.emoji, seconds: PHOTO_SECONDS, width: 4, height: 3, close: () => {} };
  if (item.type === 'image') {
    const source = await createImageBitmap(item.blob);
    return { label: item.label, credit: item.credit, seconds: PHOTO_SECONDS, source, width: source.width, height: source.height, close: () => source.close() };
  }
  const source = document.createElement('video');
  const url = URL.createObjectURL(item.blob);
  Object.assign(source, { muted: true, playsInline: true, preload: 'auto', src: url });
  await new Promise((resolve, reject) => {
    source.onloadeddata = resolve;
    source.onerror = () => reject(new Error('bad media'));
  });
  const length = Number.isFinite(source.duration) ? source.duration : CLIP_SECONDS;
  const seek = (time) =>
    new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        source.onseeked = null;
        resolve();
      };
      const timer = setTimeout(done, 3000);
      source.onseeked = done;
      source.currentTime = Math.min(time, Math.max(0, length - 0.05));
    });
  return {
    label: item.label, seconds: Math.min(CLIP_SECONDS, length), source, seek, width: source.videoWidth, height: source.videoHeight,
    close: () => URL.revokeObjectURL(url),
  };
}

// 相框：背景压暗，照片慢慢放大，下面是名字
function polaroid(ctx, { item, progress, alpha }, width, height) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(40, 30, 25, 0.5)';
  ctx.fillRect(0, 0, width, height);
  const fit = Math.min((width * 0.82) / item.width, (height * 0.62) / item.height);
  const [w, h] = [item.width * fit, item.height * fit];
  const [pad, foot] = [14, 52];
  const pop = 0.94 + 0.06 * alpha;
  ctx.translate(width / 2, height / 2);
  ctx.scale(pop, pop);
  ctx.beginPath();
  ctx.roundRect(-w / 2 - pad, -(h + foot) / 2 - pad, w + pad * 2, h + foot + pad * 2, 18);
  ctx.fillStyle = '#fffaf0';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  const top = -(h + foot) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-w / 2, top, w, h, 8);
  ctx.clip();
  if (item.source) {
    const zoom = item.seek ? 1 : 1 + 0.07 * progress;
    ctx.drawImage(item.source, (-w / 2) * zoom, top + h / 2 - (h / 2) * zoom, w * zoom, h * zoom);
  } else {
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(-w / 2, top, w, h);
    ctx.font = `${Math.round(h * 0.4)}px ${CJK_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = INK;
    ctx.fillText(item.emoji, 0, top + h / 2);
  }
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.font = `bold 20px ${CJK_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(item.label, 0, top + h + foot / 2 + (item.credit ? -5 : 4), w);
  if (item.credit) {
    // 维基图片的许可证要求署名
    ctx.font = `11px sans-serif`;
    ctx.globalAlpha = alpha * 0.7;
    ctx.fillText(item.credit, 0, top + h + foot - 8, w);
  }
  ctx.restore();
}

export async function exportVideo({ legs, places, format, cartoon, lang, avatar, title, route, cards, shows = [], signal, onProgress }) {
  const { width, height, still } = VIDEO_FORMATS[format];
  const canvas = document.createElement('canvas');
  canvas.width = width * SCALE;
  canvas.height = height * SCALE;
  const codec =
    !still &&
    typeof VideoEncoder !== 'undefined' &&
    (await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], { width: canvas.width, height: canvas.height }));
  if (!codec && !still) throw new Error('unsupported');

  const t = LANGUAGES[lang];
  const sprites = {};
  for (const mode of new Set(legs.map((leg) => leg.mode))) {
    const vehicle = VEHICLES[mode];
    sprites[mode] = [await loadSvg(vehicle.svg)];
    if (vehicle.carriage) sprites[mode].push(await loadSvg(vehicle.carriage));
  }

  let face;
  if (avatar) {
    face = new Image();
    face.src = avatar.image;
    await face.decode();
  }
  const replaced = avatar?.place === 'replace';

  const mark = new Image();
  mark.src = BRAND.mark;
  await mark.decode();

  const holder = document.createElement('div');
  holder.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;height:${height}px`;
  document.body.append(holder);
  let map;
  let output;
  const opened = [];
  try {
    const media = [];
    for (const items of still ? [] : shows) {
      const ready = [];
      for (const item of items) {
        const one = await openMedia(item);
        opened.push(one);
        ready.push(one);
      }
      media.push(ready);
    }
    map = new maplibregl.Map({
      container: holder,
      style: mapStyle(cartoon),
      center: legs[0].coords[0],
      zoom: 2,
      interactive: false,
      attributionControl: false,
      pixelRatio: SCALE,
      fadeDuration: 0,
      canvasContextAttributes: { preserveDrawingBuffer: true },
      localIdeographFontFamily: CJK_FONT,
    });
    map.setMissingStyleImageResolver((id) => loadMapImage(map, id));
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('map timeout')), 30000);
      map.once('load', () => {
        clearTimeout(timer);
        resolve();
      });
    });
    applyLanguage(map, lang);
    addCityLayer(map, lang);
    addRouteLayers(map);
    map.getSource('route').setData(line(legs));

    const ctx = canvas.getContext('2d');
    let video;
    if (!still) {
      output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
      video = new CanvasSource(canvas, { codec, bitrate: QUALITY_HIGH });
      output.addVideoTrack(video, { frameRate: FPS });
      await output.start();
    }

    const overview = cards || still ? overviewOf(legs, width, height) : null;
    // 图片就是片尾那一帧
    const states = still
      ? [{ index: legs.length - 1, path: walker(legs.at(-1).coords), head: 0, camera: overview, done: true, card: 'outro', alpha: 1 }]
      : [...timeline(legs, overview, media)];
    const total = travelled(legs, legs.length - 1, 1);
    const summary = `${t.vCities(new Set(route).size)} · ${Math.round(total.km).toLocaleString(t.htmlLang)} km · ${t.duration(total.hours)}`;
    for (let frame = 0; frame < states.length; frame++) {
      signal?.throwIfAborted();
      await visible();
      const { index, path, head, camera, zoom, follow, done, alpha, card: kind, show } = states[frame];
      const leg = legs[index];
      const vehicle = VEHICLES[leg.mode];
      // 放照片时地图不动，不用重画
      if (!show || !states[frame - 1]?.show) {
        if (follow) {
          map.jumpTo({ zoom });
          map.jumpTo({ center: followCenter(path, head, kmPerPixel(map, path.at(head)[1])) });
        } else {
          map.jumpTo(camera);
        }
        map.getSource('trail').setData(line(done ? legs : [...legs.slice(0, index), { mode: leg.mode, coords: path.travelled(head) }]));
        await settled(map);
      }
      if (show?.item.seek) await show.item.seek(show.time);

      ctx.fillStyle = '#bfe9ff'; // 地球周围的天空
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(map.getCanvas(), 0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.scale(SCALE, SCALE);

      // 出发地和目的地名称
      const shown = new Set();
      const boxes = []; // 标签挤在一起时，排在前面的城市名优先，机场代码让位
      for (const place of places) {
        const lngLat = [place.lng, place.lat];
        const point = map.project(lngLat);
        if (shown.has(place.name) || onFarSide(map, point, lngLat)) continue;
        ctx.font = `bold 15px ${CJK_FONT}`;
        const box = { x: point.x, y: point.y + 34, half: ctx.measureText(place.name).width / 2 + 11 };
        if (boxes.some((b) => Math.abs(b.x - box.x) < b.half + box.half && Math.abs(b.y - box.y) < 27)) continue;
        boxes.push(box);
        shown.add(place.name);
        pill(ctx, place.name, box.x, box.y, 15);
      }

      if (!kind && !done) {
        // 交通工具：车厢从后往前画，车头盖在最上面
        const count = replaced ? 0 : (vehicle.cars ?? 1);
        const length = (count > 1 ? vehicle.spacing : 40) * kmPerPixel(map, path.at(head)[1]);
        for (let i = count - 1; i >= 0; i--) {
          const km = head - i * length;
          if (km < 0) continue;
          const start = Math.max(0, Math.min(km - length / 2, path.total - length));
          const [a, b] = [map.project(path.at(start)), map.project(path.at(start + length))];
          const point = map.project(path.at(km));
          const sprite = sprites[leg.mode][i ? 1 : 0];
          ctx.save();
          ctx.translate(point.x, point.y);
          ctx.rotate(Math.atan2(b.x - a.x, a.y - b.y));
          ctx.shadowColor = 'rgba(74, 59, 50, 0.35)';
          ctx.shadowOffsetX = 3 * SCALE;
          ctx.shadowOffsetY = 5 * SCALE;
          ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
          ctx.restore();
        }

        const { hours, km } = travelled(legs, index, head / path.total);
        const at = map.project(path.at(head));
        if (face) drawAvatar(ctx, face, at.x, replaced ? at.y : at.y - 52);
        pill(ctx, `${t.clock(hours)} · ${Math.round(km).toLocaleString(t.htmlLang)} km`, at.x, at.y - (face && !replaced ? 98 : 52), 18);
      }
      if (kind === 'intro') card(ctx, [[title, 34], [route.join(' → '), 18]], width, height, alpha);
      if (kind === 'outro') card(ctx, [[title, 28], [summary, 22]], width, height, alpha);

      if (show) polaroid(ctx, show, width, height);

      // OpenStreetMap 要求署名
      ctx.font = `11px sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.strokeText(CREDIT, width - 10, height - 8);
      ctx.fillStyle = INK;
      ctx.fillText(CREDIT, width - 10, height - 8);
      // 工作室标志和名称放右上角，和版权署名分开
      const [first, second] = BRAND.parts;
      ctx.font = `bold 16px ${BRAND.font}`;
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      const nameLeft = width - 14 - ctx.measureText(BRAND.name).width;
      ctx.textAlign = 'left';
      ctx.strokeText(BRAND.name, nameLeft, 26);
      ctx.fillText(first, nameLeft, 26);
      ctx.fillStyle = '#ff4d6d';
      ctx.fillText(second, nameLeft + ctx.measureText(first).width, 26);
      ctx.drawImage(mark, nameLeft - 30, 14, 24, 24);
      ctx.restore();

      if (still) return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      await video.add(frame / FPS, 1 / FPS);
      onProgress((frame + 1) / states.length);
    }
    await output.finalize();
    return new Blob([output.target.buffer], { type: 'video/mp4' });
  } catch (error) {
    await output?.cancel().catch(() => {});
    throw error;
  } finally {
    opened.forEach((item) => item.close());
    map?.remove();
    holder.remove();
  }
}
