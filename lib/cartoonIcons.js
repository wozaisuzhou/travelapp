// 用 canvas 现画地图上的卡通小图案，不依赖任何图片素材
const INK = '#4a3b32';
const SCALE = 2;

function draw(size, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size * SCALE;
  const ctx = canvas.getContext('2d');
  ctx.scale(SCALE, SCALE);
  ctx.lineWidth = 1.5;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  paint(ctx);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function shape(ctx, points, fill) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.stroke();
}

function tree(ctx, x, y) {
  shape(ctx, [[x - 1.5, y + 8], [x + 1.5, y + 8], [x + 1.5, y + 14], [x - 1.5, y + 14]], '#a8713f');
  shape(ctx, [[x, y - 3], [x + 8, y + 10], [x - 8, y + 10]], '#3faa55');
}

function wave(ctx, x, y) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + 4, y - 5, x + 8, y);
  ctx.quadraticCurveTo(x + 12, y - 5, x + 16, y);
  ctx.stroke();
}

const ICONS = {
  trees: () =>
    draw(64, (ctx) => {
      tree(ctx, 16, 8);
      tree(ctx, 48, 40);
    }),
  waves: () =>
    draw(64, (ctx) => {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      wave(ctx, 6, 16);
      wave(ctx, 38, 48);
    }),
  mountain: () =>
    draw(28, (ctx) => {
      shape(ctx, [[2, 24], [14, 4], [26, 24]], '#b98a62');
      shape(ctx, [[14, 4], [19, 12.5], [16, 11], [14, 14], [11.5, 11], [9, 12.5]], '#ffffff');
    }),
  dot: () =>
    draw(12, (ctx) => {
      ctx.beginPath();
      ctx.arc(6, 6, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#ff6b6b';
      ctx.fill();
      ctx.stroke();
    }),
};

export function addCartoonIcon(map, id) {
  if (ICONS[id] && !map.hasImage(id)) {
    map.addImage(id, ICONS[id](), { pixelRatio: SCALE });
  }
}
