// Douglas-Peucker：去掉对形状影响小于 tolerance（度）的点
export function simplify(coords, tolerance) {
  if (coords.length < 3) return coords;
  const keep = new Set([0, coords.length - 1]);
  const stack = [[0, coords.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [x1, y1] = coords[a];
    const [dx, dy] = [coords[b][0] - x1, coords[b][1] - y1];
    const length = dx * dx + dy * dy;
    let far = 0;
    let index = 0;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = coords[i];
      const t = length ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / length)) : 0;
      const gap = Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
      if (gap > far) [far, index] = [gap, i];
    }
    if (far > tolerance) {
      keep.add(index);
      stack.push([a, index], [index, b]);
    }
  }
  return coords.filter((_, i) => keep.has(i));
}
