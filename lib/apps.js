// 各地常用的出行 App / 网站。人工整理，只放比较有把握的；服务范围会变，以各 App 内实际为准
const app = (kind, name, url) => ({ kind, name, url });

const uber = app('ride', 'Uber', 'https://www.uber.com');
const bolt = app('ride', 'Bolt', 'https://bolt.eu');
const grab = app('ride', 'Grab', 'https://www.grab.com');
const careem = app('ride', 'Careem', 'https://www.careem.com');
const didi = app('ride', 'DiDi 滴滴', 'https://www.didiglobal.com');

// [适用的国家代码, App 列表]
const REGIONS = [
  ['AE SA QA JO', [careem, uber]],
  ['US CA MX AU NZ GB IE IN TW HK', [uber]],
  ['FR DE ES IT PT NL BE CH AT PL CZ SE NO FI', [uber, bolt]],
  ['EE LV LT RO HR GR ZA KE', [bolt, uber]],
  ['SG MY TH VN ID PH KH MM', [grab]],
  ['BR CL CO PE AR', [uber, didi]],
  ['EG', [uber, careem]],
  ['CN', [didi, app('map', 'Amap 高德地图', 'https://www.amap.com'), app('food', '大众点评', 'https://www.dianping.com'), app('ticket', '铁路12306', 'https://www.12306.cn')]],
  ['JP', [app('ride', 'GO', 'https://go.goinc.jp'), app('transit', 'Japan Travel by NAVITIME', 'https://japantravel.navitime.com'), app('food', 'Tabelog 食べログ', 'https://tabelog.com/en/')]],
  ['KR', [app('ride', 'Kakao T', 'https://www.kakaomobility.com'), app('map', 'Naver Map', 'https://map.naver.com')]],
  ['AE', [app('food', 'Talabat', 'https://www.talabat.com'), app('ticket', 'Sheikh Zayed Grand Mosque', 'https://www.szgmc.gov.ae')]],
];

// 任何地方都能用。带地名的链接直接打开这个地方的搜索结果
const anywhere = (name) => [
  app('transit', 'Moovit', 'https://moovitapp.com'),
  app('food', 'Tripadvisor', `https://www.tripadvisor.com/Search?${new URLSearchParams({ q: name })}`),
  app('hotel', 'Booking.com', `https://www.booking.com/searchresults.html?${new URLSearchParams({ ss: name })}`),
];

export function appsFor(code, name) {
  const local = REGIONS.filter(([codes]) => codes.split(' ').includes(code)).flatMap(([, list]) => list);
  return { local, anywhere: anywhere(name) };
}

// 有坐标就直接开路线，没有就按名字搜。用 OpenStreetMap，全世界都能用
export const routeUrl = ({ lat, lng, query }) =>
  lat === undefined
    ? `https://www.openstreetmap.org/search?${new URLSearchParams({ query })}`
    : `https://www.openstreetmap.org/directions?to=${lat},${lng}`;
