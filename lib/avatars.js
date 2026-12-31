// 内置头像（原创手绘），和上传的图片一样统一转成 128×128 PNG
const K = '#4a3b32';
const svg = (color, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 64 64" stroke="${K}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"><rect width="64" height="64" fill="${color}" stroke="none"/>${body}</svg>`;
const eyes = `<circle cx="24" cy="32" r="2.5" fill="${K}"/><circle cx="40" cy="32" r="2.5" fill="${K}"/>`;
const smile = '<path fill="none" d="M26 42Q32 48 38 42"/>';

export const AVATARS = {
  pigeon: svg('#ffd23f', `<path fill="#b7c4dc" d="M17 50Q21 40 18 31Q16 13 32 12Q47 12 46 29Q45 38 49 50Z"/><path fill="#ffad42" d="M45 26L57 32L45 36Z"/><circle cx="36" cy="26" r="3.5" fill="${K}" stroke="none"/><path fill="#ff4d6d" d="M15 43Q32 52 50 42L52 50Q32 61 13 51Z"/>`),
  cat: svg('#ffe3a3', `<path fill="#f5a65b" d="M14 30L15 10L27 18H37L49 10L50 30Q52 54 32 54Q12 54 14 30Z"/>${eyes}<path fill="#ff8fa3" d="M29 39H35L32 42Z"/><path fill="none" d="M10 38H20M11 45L20 42M54 38H44M53 45L44 42"/>`),
  dog: svg('#cfeaff', `<circle cx="32" cy="34" r="19" fill="#fff"/><path fill="#a8713f" d="M17 20Q4 22 9 42Q16 44 20 28ZM47 20Q60 22 55 42Q48 44 44 28Z"/>${eyes}<ellipse cx="32" cy="39" rx="4" ry="3" fill="${K}"/><path fill="#ff8fa3" d="M29 46Q32 54 35 46Z"/>`),
  rabbit: svg('#ffd9e8', `<path fill="#fff" d="M22 28Q14 4 23 5Q31 6 29 26ZM35 26Q33 6 41 5Q50 4 42 28Z"/><circle cx="32" cy="40" r="17" fill="#fff"/><circle cx="25" cy="37" r="2.5" fill="${K}"/><circle cx="39" cy="37" r="2.5" fill="${K}"/>${smile.replace('26 42Q32 48 38 42', '27 46Q32 50 37 46')}<circle cx="21" cy="45" r="3" fill="#ffb3c7" stroke="none"/><circle cx="43" cy="45" r="3" fill="#ffb3c7" stroke="none"/>`),
  frog: svg('#bfe9ff', `<circle cx="20" cy="20" r="9" fill="#7ccf63"/><circle cx="44" cy="20" r="9" fill="#7ccf63"/><ellipse cx="32" cy="38" rx="23" ry="18" fill="#7ccf63"/><circle cx="20" cy="20" r="4" fill="${K}"/><circle cx="44" cy="20" r="4" fill="${K}"/><path fill="none" d="M20 40Q32 52 44 40"/>`),
  girl: svg('#e6dcff', `<circle cx="32" cy="32" r="22" fill="#8a5a3b"/><circle cx="32" cy="36" r="16" fill="#ffd9b3"/><path fill="#8a5a3b" d="M16 33Q20 16 34 18Q46 20 48 33Q36 32 30 24Q26 32 16 33Z"/><circle cx="26" cy="37" r="2" fill="${K}"/><circle cx="38" cy="37" r="2" fill="${K}"/><path fill="none" d="M28 45Q32 48 36 45"/><circle cx="47" cy="19" r="5" fill="#ff6b6b"/>`),
  boy: svg('#d5f2c4', `<circle cx="32" cy="37" r="18" fill="#ffd9b3"/><path fill="#ff6b4a" d="M13 27Q16 9 32 9Q48 9 51 27Z"/><path fill="#ff6b4a" d="M30 27H58Q55 34 40 31Z"/><circle cx="25" cy="39" r="2" fill="${K}"/><circle cx="39" cy="39" r="2" fill="${K}"/><path fill="none" d="M27 47Q32 51 37 47"/>`),
};

export const avatarUrl = (id) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(AVATARS[id])}`;

// 居中裁成正方形并缩小。重新绘制也会去掉照片里的拍摄位置等信息
export async function toAvatarPng(source) {
  let image = source;
  if (typeof source === 'string') {
    image = new Image();
    image.src = source;
    await image.decode();
  }
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  canvas.getContext('2d').drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 128, 128);
  return canvas.toDataURL('image/png');
}
