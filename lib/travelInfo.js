// 出行实用信息：正文来自 Wikivoyage（CC BY-SA 4.0，需要标明出处），汇率来自 ExchangeRate-API 的免费接口。
// 中文、日文版 Wikivoyage 内容很少，统一取英文版，界面里再提供翻译
import { reverseGeocode } from './geocode';

const WIKI = 'https://en.wikivoyage.org';

async function wiki(params) {
  const res = await fetch(`${WIKI}/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', ...params })}`);
  if (!res.ok) throw new Error(`Wikivoyage ${res.status}`);
  return (await res.json()).query;
}

// 纯文本正文按标题拆开，保留层级
function sectionsOf(text) {
  const parts = text.split(/^(==+)[ \t]*(.*?)[ \t]*==+[ \t]*$/m);
  const sections = [];
  for (let i = 1; i < parts.length; i += 3) {
    sections.push({ level: parts[i].length, title: parts[i + 1], text: parts[i + 2].trim() });
  }
  return sections;
}

async function article(title) {
  const { pages } = await wiki({ prop: 'extracts', explaintext: '1', exsectionformat: 'wiki', redirects: '1', titles: title });
  const page = pages[0];
  if (!page?.extract) return null;
  return { title: page.title, url: `${WIKI}/wiki/${encodeURIComponent(page.title.replaceAll(' ', '_'))}`, sections: sectionsOf(page.extract) };
}

// Wikivoyage 的国家条目名和浏览器给的不一样的几个
const COUNTRY_TITLES = { HK: 'Hong Kong', MO: 'Macau', MM: 'Myanmar', TR: 'Turkey', US: 'United States of America', CZ: 'Czech Republic', PS: 'Palestinian territories', CI: 'Ivory Coast', CD: 'Democratic Republic of the Congo', CG: 'Republic of the Congo' };

async function cityTitle(lng, lat, englishName, country) {
  const { geosearch } = await wiki({ list: 'geosearch', gscoord: `${lat}|${lng}`, gsradius: '10000', gslimit: '20' });
  const titles = geosearch.map((hit) => hit.title.split('/')[0]).filter((title) => title !== country);
  const wanted = englishName?.toLowerCase();
  return titles.find((title) => title.toLowerCase() === wanted) ?? titles[0] ?? null;
}

// 国家代码:货币代码
const CURRENCIES = Object.fromEntries(
  ('AD:EUR AE:AED AF:AFN AG:XCD AL:ALL AM:AMD AO:AOA AR:ARS AT:EUR AU:AUD AZ:AZN BA:BAM BB:BBD BD:BDT BE:EUR BF:XOF BG:EUR BH:BHD BI:BIF BJ:XOF BN:BND BO:BOB BR:BRL BS:BSD BT:BTN BW:BWP BY:BYN BZ:BZD ' +
    'CA:CAD CD:CDF CF:XAF CG:XAF CH:CHF CI:XOF CL:CLP CM:XAF CN:CNY CO:COP CR:CRC CU:CUP CV:CVE CY:EUR CZ:CZK DE:EUR DJ:DJF DK:DKK DM:XCD DO:DOP DZ:DZD EC:USD EE:EUR EG:EGP ER:ERN ES:EUR ET:ETB FI:EUR FJ:FJD FM:USD FR:EUR ' +
    'GA:XAF GB:GBP GD:XCD GE:GEL GH:GHS GM:GMD GN:GNF GQ:XAF GR:EUR GT:GTQ GW:XOF GY:GYD HK:HKD HN:HNL HR:EUR HT:HTG HU:HUF ID:IDR IE:EUR IL:ILS IN:INR IQ:IQD IR:IRR IS:ISK IT:EUR JM:JMD JO:JOD JP:JPY ' +
    'KE:KES KG:KGS KH:KHR KI:AUD KM:KMF KN:XCD KP:KPW KR:KRW KW:KWD KZ:KZT LA:LAK LB:LBP LC:XCD LI:CHF LK:LKR LR:LRD LS:LSL LT:EUR LU:EUR LV:EUR LY:LYD MA:MAD MC:EUR MD:MDL ME:EUR MG:MGA MH:USD MK:MKD ML:XOF MM:MMK MN:MNT MO:MOP MR:MRU MT:EUR MU:MUR MV:MVR MW:MWK MX:MXN MY:MYR MZ:MZN ' +
    'NA:NAD NE:XOF NG:NGN NI:NIO NL:EUR NO:NOK NP:NPR NR:AUD NZ:NZD OM:OMR PA:USD PE:PEN PG:PGK PH:PHP PK:PKR PL:PLN PT:EUR PW:USD PY:PYG QA:QAR RO:RON RS:RSD RU:RUB RW:RWF SA:SAR SB:SBD SC:SCR SD:SDG SE:SEK SG:SGD SI:EUR SK:EUR SL:SLE SM:EUR SN:XOF SO:SOS SR:SRD SS:SSP ST:STN SV:USD SY:SYP SZ:SZL ' +
    'TD:XAF TG:XOF TH:THB TJ:TJS TL:USD TM:TMT TN:TND TO:TOP TR:TRY TT:TTD TV:AUD TW:TWD TZ:TZS UA:UAH UG:UGX US:USD UY:UYU UZ:UZS VA:EUR VC:XCD VE:VES VN:VND VU:VUV WS:WST YE:YER ZA:ZAR ZM:ZMW ZW:ZWG')
    .split(' ')
    .map((pair) => pair.split(':')),
);

async function exchangeRates(currency) {
  const res = await fetch('https://open.er-api.com/v6/latest/USD');
  if (!res.ok) throw new Error(`rates ${res.status}`);
  const { rates } = await res.json();
  if (!rates?.[currency]) return null;
  const list = ['USD', 'CNY', 'JPY', 'EUR']
    .filter((from) => from !== currency)
    .map((from) => ({ from, value: rates[currency] / rates[from] }));
  return { currency, list };
}

export async function travelInfo({ lng, lat, englishName }) {
  const place = await reverseGeocode(lng, lat, 'en');
  // 香港、澳门在地图数据里属于中国，签证和货币要单独看
  const code = { 'CN-HK': 'HK', 'CN-MO': 'MO' }[place.region] ?? place.country.toUpperCase();
  const countryName = code ? (COUNTRY_TITLES[code] ?? new Intl.DisplayNames(['en'], { type: 'region' }).of(code)) : null;
  const title = await cityTitle(lng, lat, englishName, countryName);
  const [city, country, rates] = await Promise.all([
    title ? article(title) : null,
    countryName ? article(countryName) : null,
    // 汇率拿不到不影响其他内容
    CURRENCIES[code] ? exchangeRates(CURRENCIES[code]).catch(() => null) : null,
  ]);
  return { code, city, country, rates };
}

// 一个章节连同它下面的小节
function pick(page, heading) {
  if (!page) return [];
  const start = page.sections.findIndex((s) => s.level === 2 && s.title === heading);
  if (start < 0) return [];
  const next = page.sections.findIndex((s, i) => i > start && s.level === 2);
  return page.sections.slice(start, next < 0 ? undefined : next).filter((s, i) => i > 0 || s.text);
}

// 每个主题从城市页和国家页各取哪些章节
const TOPICS = {
  visa: [['country', 'Get in']],
  transport: [['city', 'Get in'], ['city', 'Get around']],
  money: [['country', 'Buy'], ['city', 'Buy']],
  respect: [['country', 'Respect'], ['city', 'Respect']],
  see: [['city', 'See'], ['city', 'Do']],
  eat: [['city', 'Eat'], ['country', 'Eat']],
  safety: [['city', 'Stay safe'], ['country', 'Stay safe']],
};

export const TOPIC_IDS = ['plan', 'apps', ...Object.keys(TOPICS)];

export function topicBlocks(info, topic) {
  return (TOPICS[topic] ?? []).flatMap(([source, heading]) => {
    const sections = pick(info[source], heading);
    return sections.length ? [{ from: info[source].title, heading, sections }] : [];
  });
}
