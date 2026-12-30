// 分享链接：行程压缩后放在网址的 # 后面。不经过服务器保存，朋友打开就能看
import { stripCosts } from './budget';
import { cleanData, newId } from './userData';

const PREFIX = '#trip=';
const MAX_ENCODED = 40_000;
const MAX_JSON = 300_000; // 防止恶意链接解压出超大内容

const pipe = (bytes, stream) => new Blob([bytes]).stream().pipeThrough(stream);

export async function shareLink(trip, name, { includeHome, includeBudget }) {
  const { home, stops, mode, roundTrip, budget } = includeBudget ? trip : stripCosts(trip);
  const json = JSON.stringify({ name, home: includeHome ? home : null, stops, mode, roundTrip, budget });
  const packed = new Uint8Array(await new Response(pipe(json, new CompressionStream('deflate-raw'))).arrayBuffer());
  const base64 = btoa(String.fromCharCode(...packed)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${location.origin}${location.pathname}${PREFIX}${base64}`;
}

export const isShareHash = (hash) => hash.startsWith(PREFIX);

// 链接来自别人，内容要和其他外来数据一样过一遍校验
export async function readShared(hash) {
  const encoded = hash.slice(PREFIX.length);
  if (encoded.length > MAX_ENCODED) throw new Error('too long');
  const binary = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const reader = pipe(bytes, new DecompressionStream('deflate-raw')).getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_JSON) throw new Error('too large');
    chunks.push(value);
  }
  const value = JSON.parse(await new Blob(chunks).text());
  const trip = cleanData({ trips: [{ ...value, id: newId() }] }).trips[0];
  if (!trip.stops.length) throw new Error('empty trip');
  return trip;
}
