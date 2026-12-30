// 用户给每个地点加的照片和短视频。只存在这台设备的浏览器里（IndexedDB），不上传
import { newId } from './userData';

export const MAX_PER_PLACE = 3;
export const CLIP_SECONDS = 4; // 短视频只放开头几秒
export const PHOTO_SECONDS = 3;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_SIDE = 1600;

// 两位小数（约 1 公里）内算同一个地点
export const mediaKey = (place) => `${place.lng.toFixed(2)},${place.lat.toFixed(2)}`;

let opening;
function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('travel-media', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('items', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opening;
}

async function store(mode, act) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('items', mode);
    const request = act(tx.objectStore('items'));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

const listeners = new Set();
const changed = () => listeners.forEach((listener) => listener());
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// { 地点: [素材] }，按添加顺序
export async function loadMedia() {
  const items = await store('readonly', (s) => s.getAll());
  const places = {};
  for (const item of items.sort((a, b) => a.created - b.created)) (places[item.place] ??= []).push(item);
  return places;
}

// 照片缩小后存 JPEG，省空间，导出时也快。打不开的格式（比如部分浏览器里的 HEIC）会报错
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('bad'))), 'image/jpeg', 0.85));
}

function playable(file) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    const end = (ok) => {
      URL.revokeObjectURL(url);
      ok ? resolve() : reject(new Error('bad'));
    };
    video.preload = 'metadata';
    video.onloadedmetadata = () => end(video.videoWidth > 0);
    video.onerror = () => end(false);
    video.src = url;
  });
}

export async function addMedia(place, file) {
  const type = file.type.startsWith('video/') ? 'video' : 'image';
  if (type === 'video') {
    if (file.size > MAX_VIDEO_BYTES) throw new Error('big');
    await playable(file);
  }
  const blob = type === 'image' ? await shrink(file) : file;
  await store('readwrite', (s) => s.put({ id: newId(), place: mediaKey(place), type, blob, caption: '', created: Date.now() }));
  changed();
}

export async function updateMedia(item, patch) {
  await store('readwrite', (s) => s.put({ ...item, ...patch }));
  changed();
}

export async function removeMedia(id) {
  await store('readwrite', (s) => s.delete(id));
  changed();
}

const EMOJI = { sight: '🎡', food: '🍜' };

// 每一路段走完要展示什么：只在到达一站的最后一小段展示。
// 用户自己的照片视频优先，不满上限时用清单里的景点、美食补
export function showPlans(segments, points, media, nameOf) {
  return segments.map((segment, i) => {
    const to = points[segment.leg + 1];
    if (!to || segments[i + 1]?.leg === segment.leg) return [];
    const city = nameOf(to);
    const own = (media[mediaKey(to)] ?? []).map((m) => ({ ...m, label: m.caption ? `${m.caption} · ${city}` : city }));
    const covered = new Set(own.map((m) => m.caption));
    const listed = (to.todo ?? [])
      .filter((x) => EMOJI[x.kind] && !covered.has(nameOf(x)))
      .slice(0, Math.max(0, MAX_PER_PLACE - own.length))
      .map((x) => {
        const name = nameOf(x);
        return { id: `${mediaKey(to)}|${x.kind}|${name}`, type: 'card', emoji: EMOJI[x.kind], label: `${name} · ${city}`, search: name, place: to };
      });
    return [...own, ...listed];
  });
}

export const toShow = (entry, image) => (entry.type === 'card' && image ? { ...entry, ...image, type: 'image' } : entry);
