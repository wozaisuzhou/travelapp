// 示范旅程按访客的时区挑出发城市。时区是浏览器本来就知道的，不用定位权限，也不发给任何服务器
const HOMES = {
  'America/Vancouver': [-123.12, 49.28], 'America/Los_Angeles': [-118.24, 34.05], 'America/Edmonton': [-113.49, 53.55],
  'America/Denver': [-104.99, 39.74], 'America/Phoenix': [-112.07, 33.45], 'America/Winnipeg': [-97.14, 49.9],
  'America/Chicago': [-87.63, 41.88], 'America/Toronto': [-79.38, 43.65], 'America/New_York': [-74.01, 40.71],
  'America/Halifax': [-63.57, 44.65], 'America/Mexico_City': [-99.13, 19.43], 'America/Sao_Paulo': [-46.63, -23.55],
  'Europe/London': [-0.13, 51.51], 'Europe/Dublin': [-6.26, 53.35], 'Europe/Paris': [2.35, 48.86],
  'Europe/Berlin': [13.4, 52.52], 'Europe/Madrid': [-3.7, 40.42], 'Europe/Rome': [12.5, 41.9],
  'Europe/Amsterdam': [4.9, 52.37], 'Europe/Zurich': [8.54, 47.37], 'Europe/Stockholm': [18.07, 59.33],
  'Asia/Dubai': [55.27, 25.2], 'Asia/Kolkata': [77.21, 28.61], 'Asia/Calcutta': [77.21, 28.61],
  'Asia/Shanghai': [121.47, 31.23], 'Asia/Hong_Kong': [114.17, 22.32], 'Asia/Taipei': [121.56, 25.03],
  'Asia/Tokyo': [139.69, 35.69], 'Asia/Seoul': [126.98, 37.57], 'Asia/Singapore': [103.82, 1.35],
  'Asia/Bangkok': [100.5, 13.75], 'Australia/Sydney': [151.21, -33.87], 'Australia/Melbourne': [144.96, -37.81],
  'Australia/Perth': [115.86, -31.95], 'Pacific/Auckland': [174.76, -36.85],
};

// 目的地挑离得远的：先长途飞行，再坐一段火车
const JAPAN = [[139.69, 35.69], [135.77, 35.01]]; // 东京 → 京都
const EUROPE = [[2.35, 48.86], [4.9, 52.37]]; // 巴黎 → 阿姆斯特丹
const FAR_EAST = /^(Asia\/(Shanghai|Hong_Kong|Taipei|Tokyo|Seoul|Singapore|Bangkok)|Australia\/|Pacific\/Auckland)/;

export function demoPoints(zone) {
  const home = HOMES[zone] ?? HOMES['America/Vancouver'];
  const stops = HOMES[zone] && FAR_EAST.test(zone) ? EUROPE : JAPAN;
  return [home, ...stops].map(([lng, lat]) => ({ lng, lat }));
}
