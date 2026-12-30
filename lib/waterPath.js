// 航线库的航道节点很稀，直接连线会压过半岛和岛屿。
// 这里用地图自己的水域数据（矢量瓦片）逐段检查，压到陆地的段落在水面上重新寻路。
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';

const CELL = 256; // 每张瓦片栅格化成 256×256 格
const TIGHT = 0.02; // 只检查直线时不需要绕行余量

// ---- 经纬度 <-> 墨卡托 [0,1] ----
const toWorld = ([lng, lat]) => [
  (lng + 180) / 360,
  0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI),
];
const toLngLat = ([x, y]) => [
  x * 360 - 180,
  (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI,
];

// ---- 瓦片 ----
let template;
const tiles = new Map();
const MAX_TILES = 2000; // 每张 64 KB，服务器长期运行时不能无限增长
let store; // 可选的瓦片持久缓存，服务器端使用

export function setTileStore(value) {
  store = value;
}

async function downloadTile(key) {
  const saved = await store?.get(key);
  if (saved) return saved;
  template ??= fetch('https://tiles.openfreemap.org/planet')
    .then((res) => res.json())
    .then((json) => json.tiles[0]);
  const [z, x, y] = key.split('/');
  const res = await fetch((await template).replace('{z}', z).replace('{x}', x).replace('{y}', y), {
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`Tile ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  await store?.set(key, bytes);
  return bytes;
}

async function tileMask(z, x, y) {
  const key = `${z}/${x}/${y}`;
  if (!tiles.has(key)) {
    const promise = downloadTile(key).then((bytes) => rasterize(new VectorTile(new PbfReader(bytes))));
    promise.catch(() => {
      tiles.delete(key);
      template = undefined;
    });
    tiles.set(key, promise);
    if (tiles.size > MAX_TILES) tiles.delete(tiles.keys().next().value);
  }
  return tiles.get(key);
}

// 扫描线填充水域多边形（奇偶规则，支持岛屿挖洞）
function rasterize(tile) {
  const mask = new Uint8Array(CELL * CELL);
  const layer = tile.layers.water;
  for (let f = 0; f < (layer?.length ?? 0); f++) {
    const feature = layer.feature(f);
    if (feature.type !== 3) continue;
    const scale = CELL / feature.extent;
    const rows = Array.from({ length: CELL }, () => []);
    for (const ring of feature.loadGeometry()) {
      for (let i = 1; i < ring.length; i++) {
        let [a, b] = [ring[i - 1], ring[i]];
        if (a.y === b.y) continue;
        if (a.y > b.y) [a, b] = [b, a];
        const first = Math.max(0, Math.ceil(a.y * scale - 0.5));
        for (let row = first; row < CELL && row + 0.5 < b.y * scale; row++) {
          rows[row].push((a.x + ((b.x - a.x) * ((row + 0.5) / scale - a.y)) / (b.y - a.y)) * scale);
        }
      }
    }
    rows.forEach((xs, row) => {
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const from = Math.max(0, Math.ceil(xs[i] - 0.5));
        const to = Math.min(CELL, Math.ceil(xs[i + 1] - 0.5));
        if (to > from) mask.fill(1, row * CELL + from, row * CELL + to);
      }
    });
  }
  return mask;
}

// 覆盖 a、b 两点（含绕行余量）需要哪些瓦片
function tileRange(a, b, pad) {
  const [p, q] = [toWorld(a), toWorld(b)];
  const span = Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), 1e-4);
  const margin = span * pad;
  // 让区域大约横跨 4 张瓦片
  const z = Math.max(1, Math.min(11, Math.floor(Math.log2(4 / (span + 2 * margin)))));
  const n = 2 ** z;
  const x0 = Math.floor((Math.min(p[0], q[0]) - margin) * n);
  const x1 = Math.floor((Math.max(p[0], q[0]) + margin) * n);
  const y0 = Math.max(0, Math.floor((Math.min(p[1], q[1]) - margin) * n));
  const y1 = Math.min(n - 1, Math.floor((Math.max(p[1], q[1]) + margin) * n));
  return { z, n, x0, x1, y0, y1, wrap: (tx) => ((tx % n) + n) % n };
}

async function loadGrid(a, b, pad) {
  const { z, n, x0, x1, y0, y1, wrap } = tileRange(a, b, pad);
  const width = (x1 - x0 + 1) * CELL;
  const height = (y1 - y0 + 1) * CELL;
  const water = new Uint8Array(width * height);

  const jobs = [];
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      jobs.push(
        tileMask(z, wrap(tx), ty).then((mask) => {
          for (let row = 0; row < CELL; row++) {
            water.set(
              mask.subarray(row * CELL, (row + 1) * CELL),
              ((ty - y0) * CELL + row) * width + (tx - x0) * CELL,
            );
          }
        }),
      );
    }
  }
  await Promise.all(jobs);

  const cell = (lngLat) => {
    const [x, y] = toWorld(lngLat);
    const cx = Math.max(0, Math.min(width - 1, Math.floor((x * n - x0) * CELL)));
    const cy = Math.max(0, Math.min(height - 1, Math.floor((y * n - y0) * CELL)));
    return cy * width + cx;
  };
  const lngLat = (i) =>
    toLngLat([(x0 + ((i % width) + 0.5) / CELL) / n, (y0 + (Math.floor(i / width) + 0.5) / CELL) / n]);
  return { water, width, height, cell, lngLat };
}

// ---- 栅格上的几何与寻路 ----
function clear({ water, width }, from, to) {
  const [ax, ay] = [from % width, Math.floor(from / width)];
  const [dx, dy] = [(to % width) - ax, Math.floor(to / width) - ay];
  const steps = 2 * Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 0; i <= steps; i++) {
    const t = steps ? i / steps : 0;
    if (!water[Math.round(ay + dy * t) * width + Math.round(ax + dx * t)]) return false;
  }
  return true;
}

function neighbours({ width, height }, i, visit) {
  const x = i % width;
  const y = Math.floor(i / width);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height) {
        visit(i + dy * width + dx, dx && dy ? Math.SQRT2 : 1);
      }
    }
  }
}

// 从 start 出发能走到的所有水格
function connected(grid, start, seen = new Uint8Array(grid.water.length)) {
  const queue = new Int32Array(grid.water.length);
  let size = 1;
  queue[0] = start;
  seen[start] = 1;
  for (let head = 0; head < size; head++) {
    neighbours(grid, queue[head], (j) => {
      if (grid.water[j] && !seen[j]) {
        seen[j] = 1;
        queue[size++] = j;
      }
    });
  }
  return queue.subarray(0, size);
}

const distance = ({ width }, a, b) =>
  Math.hypot((a % width) - (b % width), Math.floor(a / width) - Math.floor(b / width));

const nearest = (grid, cells, target) => {
  let best = cells[0];
  let bestDistance = Infinity;
  const tx = target % grid.width;
  const ty = Math.floor(target / grid.width);
  for (const i of cells) {
    const d = ((i % grid.width) - tx) ** 2 + (Math.floor(i / grid.width) - ty) ** 2;
    if (d < bestDistance) [best, bestDistance] = [i, d];
  }
  return best;
};

// 离目标最近的水格，忽略很小的池塘湖泊
function snapToSea(grid, target) {
  const seen = new Uint8Array(grid.water.length);
  const minSize = grid.water.length * 0.02;
  // 目标本身就在大片水域里时，不用再扫描全图
  if (grid.water[target] && connected(grid, target, seen).length >= minSize) return target;
  let best;
  for (let i = 0; i < grid.water.length; i++) {
    if (!grid.water[i] || seen[i]) continue;
    const body = connected(grid, i, seen);
    if (body.length < minSize) continue;
    const candidate = nearest(grid, body, target);
    if (best === undefined || distance(grid, candidate, target) < distance(grid, best, target)) best = candidate;
  }
  return best;
}

function astar(grid, start, goal) {
  const { water, width, height } = grid;
  const cost = new Float64Array(water.length).fill(Infinity);
  const done = new Uint8Array(water.length);
  const parent = new Int32Array(water.length).fill(-1);
  const heap = [[0, start]];
  const push = (item) => {
    let i = heap.push(item) - 1;
    for (; i && heap[(i - 1) >> 1][0] > item[0]; i = (i - 1) >> 1) heap[i] = heap[(i - 1) >> 1];
    heap[i] = item;
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (let child = 1; child < heap.length; child = 2 * i + 1) {
        if (child + 1 < heap.length && heap[child + 1][0] < heap[child][0]) child++;
        if (heap[child][0] >= last[0]) break;
        heap[i] = heap[child];
        i = child;
      }
      heap[i] = last;
    }
    return top;
  };
  // 贴着岸边走要多花一点代价，路线会尽量走在水道中间
  const nearShore = (i) =>
    (i % width > 1 && !water[i - 2]) ||
    (i % width < width - 2 && !water[i + 2]) ||
    (i >= 2 * width && !water[i - 2 * width]) ||
    (i < (height - 2) * width && !water[i + 2 * width]);

  cost[start] = 0;
  while (heap.length) {
    const [, i] = pop();
    if (done[i]) continue;
    done[i] = 1;
    if (i === goal) {
      const path = [goal];
      while (path[0] !== start) path.unshift(parent[path[0]]);
      return path;
    }
    neighbours(grid, i, (j, step) => {
      if (!water[j] || done[j]) return;
      const next = cost[i] + step * (nearShore(j) ? 2 : 1);
      if (next < cost[j]) {
        cost[j] = next;
        parent[j] = i;
        push([next + distance(grid, j, goal), j]);
      }
    });
  }
  return null;
}

// 把锯齿状的格子路径拉直，但不允许穿过陆地
function pull(grid, path) {
  const result = [path[0]];
  let anchor = 0;
  while (anchor < path.length - 1) {
    let next = anchor + 1;
    for (let step = 1; anchor + step < path.length && clear(grid, path[anchor], path[anchor + step]); step *= 2) {
      next = anchor + step;
    }
    while (next + 1 < path.length && clear(grid, path[anchor], path[next + 1])) next++;
    result.push(path[next]);
    anchor = next;
  }
  return result;
}

// 沿水面从 a 到 b。openStart：a 是城市，起点取离它最近、且能通到 b 的岸边
async function waterSegment(a, b, openStart = false) {
  if (!openStart) {
    const direct = await loadGrid(a, b, TIGHT);
    const [start, end] = [direct.cell(a), direct.cell(b)];
    if (direct.water[start] && direct.water[end] && clear(direct, start, end)) return [a, b];
  }
  for (const pad of [0.3, 1]) {
    const grid = await loadGrid(a, b, pad);
    const goal = snapToSea(grid, grid.cell(b));
    if (goal === undefined) continue;
    let start = grid.cell(a);
    if (openStart) start = nearest(grid, connected(grid, goal), start);
    else if (!grid.water[start]) start = snapToSea(grid, start);
    if (clear(grid, start, goal)) return [openStart ? grid.lngLat(start) : a, grid.water[grid.cell(b)] ? b : grid.lngLat(goal)];
    const path = astar(grid, start, goal);
    // 绕得太远多半是运河在小比例尺下看不见，扩大范围或保留原航线
    if (path && path.length < 4 * Math.max(distance(grid, start, goal), 50)) {
      return pull(grid, path).map(grid.lngLat);
    }
  }
  return openStart ? [b] : [a, b];
}

const roughKm = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos((a[1] * Math.PI) / 180), a[1] - b[1]) * 111;

// from/to 是城市坐标，nodes 是航线库给出的航道节点
export async function followWater(from, nodes, to) {
  // 城市附近的节点太粗，从 30 公里外的节点开始直接用水域数据寻路
  let first = nodes.findIndex((p) => roughKm(p, from) > 30);
  let last = nodes.findLastIndex((p) => roughKm(p, to) > 30);
  if (first < 0 || last < first) first = last = Math.floor(nodes.length / 2);

  // 各航段要用的瓦片先并行下载；失败的在真正用到时再重试
  for (let i = first + 1; i <= last; i++) {
    const { z, x0, x1, y0, y1, wrap } = tileRange(nodes[i - 1], nodes[i], TIGHT);
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) tileMask(z, wrap(x), y).catch(() => {});
    }
  }

  const route = await waterSegment(from, nodes[first], true);
  for (let i = first + 1; i <= last; i++) {
    route.push(...(await waterSegment(route.at(-1), nodes[i])).slice(1));
    await new Promise((resolve) => setTimeout(resolve)); // 让出线程处理其他事情
  }
  const arrival = await waterSegment(to, route.at(-1), true);
  route.push(...arrival.reverse().slice(1));
  return route;
}
