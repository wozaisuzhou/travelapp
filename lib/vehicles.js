// 俯视图交通工具，车头朝上（正北），动画时按前进方向旋转
const K = '#4a3b32';
const svg = (body) =>
  `<svg viewBox="0 0 64 64" width="56" height="56" stroke="${K}" stroke-width="2.5" stroke-linejoin="round">${body}</svg>`;

const car = (body) =>
  `<svg viewBox="0 0 24 40" width="24" height="40" stroke="${K}" stroke-width="2" stroke-linejoin="round">${body}</svg>`;

export const VEHICLES = {
  plane: {
    emoji: '✈️',
    svg: svg(
      '<path fill="#fff" d="M32 3Q37 6 37 16V24L60 38V45L37 37V50L45 56V61L32 57L19 61V56L27 50V37L4 45V38L27 24V16Q27 6 32 3Z"/><path fill="#5fd0f3" d="M28 13Q32 8 36 13L35 17H29Z"/><path fill="#ff6b6b" d="M4 38L12 33V42L4 45ZM60 38L52 33V42L60 45Z"/>',
    ),
  },
  train: {
    emoji: '🚆',
    // 车头和车厢分开画，动画时每节单独沿轨道走
    svg: car(
      '<path fill="#ff5a4d" d="M4 36V17Q5 3 12 2Q19 3 20 17V36Q12 39 4 36Z"/><path fill="#8fdcf7" d="M7 16Q8 8 12 8Q16 8 17 16Q12 14 7 16Z"/><path fill="#fff" d="M8 21H16V33H8Z"/><circle fill="#ffd23f" cx="12" cy="5" r="1.5"/>',
    ),
    carriage: car(
      '<rect fill="#ff5a4d" x="4" y="3" width="16" height="34" rx="5"/><rect fill="#fff" x="8" y="8" width="8" height="24" rx="3"/><path d="M8 16H16M8 24H16"/>',
    ),
    cars: 4,
    spacing: 34, // 相邻车厢中心的像素距离
  },
  car: {
    emoji: '🚗',
    svg: svg(
      '<path fill="#4a3b32" d="M15 14H21V26H15ZM43 14H49V26H43ZM15 40H21V52H15ZM43 40H49V52H43Z"/><rect fill="#ff6b6b" x="19" y="7" width="26" height="50" rx="11"/><path fill="#5fd0f3" d="M23 24Q32 18 41 24L39 30H25ZM25 44H39L41 50Q32 54 23 50Z"/><path fill="#ffd23f" d="M24 11H29V14H24ZM35 11H40V14H35Z"/>',
    ),
  },
  ship: {
    emoji: '🚢',
    svg: svg(
      '<path fill="#fff" d="M32 3Q47 18 46 34L43 60H21L18 34Q17 18 32 3Z"/><rect fill="#ffd23f" x="24" y="27" width="16" height="22" rx="3"/><circle fill="#ff6b6b" cx="32" cy="34" r="4"/><circle fill="#ff6b6b" cx="32" cy="44" r="4"/>',
    ),
  },
};
