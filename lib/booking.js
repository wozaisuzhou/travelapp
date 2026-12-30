// 订票、订房的链接都从这里出。以后加入联盟计划，把推广参数填进 AFFILIATE 就行，
// 例如 { 'Booking.com': { aid: '123456' } }。填了之后界面会自动标明这是推广链接
const AFFILIATE = {};

export const hasAffiliate = Object.keys(AFFILIATE).length > 0;

function link(name, base, params = {}) {
  const query = new URLSearchParams({ ...params, ...AFFILIATE[name] }).toString();
  return { name, url: query ? `${base}?${query}` : base };
}

// 按这一段的交通方式给选项。from/to 是城市名（英文优先），codes 是选中的机场
export function legLinks({ mode, from, to, codes, date }) {
  const route = `https://www.rome2rio.com/s/${encodeURIComponent(from)}/${encodeURIComponent(to)}`;
  if (mode === 'plane' && codes) {
    const [a, b] = codes;
    return [
      link('Google Flights', 'https://www.google.com/travel/flights', { q: `Flights from ${a} to ${b}${date ? ` on ${date}` : ''}` }),
      link('Skyscanner', `https://www.skyscanner.com/transport/flights/${a.toLowerCase()}/${b.toLowerCase()}/${date ? `${date.slice(2).replaceAll('-', '')}/` : ''}`),
      link('Kayak', `https://www.kayak.com/flights/${a}-${b}${date ? `/${date}` : ''}`),
    ];
  }
  if (mode === 'ship') return [link('Direct Ferries', 'https://www.directferries.com'), link('Rome2rio', route)];
  if (mode === 'car') return [link('Rentalcars', 'https://www.rentalcars.com'), link('Rome2rio', route)];
  return [link('Rome2rio', route)];
}

export const hotelLinks = ({ city, checkin, checkout }) => [
  link('Booking.com', 'https://www.booking.com/searchresults.html', { ss: city, ...(checkin && checkout > checkin && { checkin, checkout }) }),
];
