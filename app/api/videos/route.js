// 按关键词找可嵌入的 YouTube 视频。密钥放在 .env.local 的 YOUTUBE_API_KEY，只在服务器上使用
import { createHash } from 'node:crypto';
import { readCache, writeCache } from '../../../lib/server/cache.js';

const MAX_AGE = 30 * 24 * 3600 * 1000; // YouTube 数据最多保存约 30 天
const LANGS = { en: 'en', zh: 'zh-Hans', ja: 'ja', fr: 'fr' };

// 免费额度每天只有约 100 次搜索，限制频率，避免几分钟被刷光
let recent = [];

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const q = (params.get('q') ?? '').trim().replace(/\s+/g, ' ');
  const lang = LANGS[params.get('lang')] ?? 'en';
  if (!q || q.length > 120) return Response.json({ error: 'bad query' }, { status: 400 });

  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return Response.json({ videos: null });

  const id = `videos:${createHash('sha256').update(`${lang}:${q.toLowerCase()}`).digest('hex')}`;
  const cached = await readCache(id, MAX_AGE);
  if (cached) return Response.json({ videos: JSON.parse(cached) });

  recent = recent.filter((time) => Date.now() - time < 60_000);
  if (recent.length >= 10) return Response.json({ error: 'busy' }, { status: 503 });
  recent.push(Date.now());

  let videos;
  try {
    const url = new URL('https://www.googleapis.com/youtube/v3/search');
    url.search = new URLSearchParams({
      part: 'snippet', type: 'video', videoEmbeddable: 'true', safeSearch: 'strict',
      maxResults: '5', relevanceLanguage: lang, q,
    });
    // 密钥放在请求头里，避免出现在日志的网址中
    const res = await fetch(url, { headers: { 'x-goog-api-key': key }, cache: 'no-store' });
    if (!res.ok) throw new Error(`YouTube ${res.status}`);
    const json = await res.json();
    videos = json.items.map((item) => ({
      id: item.id.videoId,
      title: item.snippet.title,
      channel: item.snippet.channelTitle,
    }));
  } catch (error) {
    console.error('videos:', error.message);
    return Response.json({ error: 'search failed' }, { status: 502 });
  }

  await writeCache(id, JSON.stringify(videos));
  return Response.json({ videos });
}
