// 官方示例行程：社区还没内容时给访客参考，界面上明确标成官方示例，不冒充用户发布
const city = (lng, lat, en, zh, ja, fr) => ({ name: en, names: { en, zh, ja, fr }, lng, lat });

export const EXAMPLES = [
  {
    id: 'japan',
    mode: 'train',
    title: { en: 'Japan by train', zh: '日本铁路之旅', ja: '鉄道でめぐる日本', fr: 'Le Japon en train' },
    stops: [city(139.69, 35.69, 'Tokyo', '东京', '東京', 'Tokyo'), city(135.77, 35.01, 'Kyoto', '京都', '京都', 'Kyoto'), city(135.5, 34.69, 'Osaka', '大阪', '大阪', 'Osaka')],
  },
  {
    id: 'europe',
    mode: 'train',
    title: { en: 'London, Paris, Amsterdam', zh: '伦敦、巴黎、阿姆斯特丹', ja: 'ロンドン・パリ・アムステルダム', fr: 'Londres, Paris, Amsterdam' },
    stops: [city(-0.13, 51.51, 'London', '伦敦', 'ロンドン', 'Londres'), city(2.35, 48.86, 'Paris', '巴黎', 'パリ', 'Paris'), city(4.9, 52.37, 'Amsterdam', '阿姆斯特丹', 'アムステルダム', 'Amsterdam')],
  },
  {
    id: 'west',
    mode: 'car',
    title: { en: 'California road trip', zh: '加州自驾', ja: 'カリフォルニアのドライブ旅', fr: 'Road trip en Californie' },
    stops: [city(-122.42, 37.77, 'San Francisco', '旧金山', 'サンフランシスコ', 'San Francisco'), city(-118.24, 34.05, 'Los Angeles', '洛杉矶', 'ロサンゼルス', 'Los Angeles'), city(-117.16, 32.72, 'San Diego', '圣迭戈', 'サンディエゴ', 'San Diego')],
  },
];
