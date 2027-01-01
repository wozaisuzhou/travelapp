'use client';

import { Analytics } from '@vercel/analytics/next';

// 分享链接把整个行程放在网址里，重置密码链接带一次性令牌。上报前只留页面路径
const pathOnly = (event) => {
  const { origin, pathname } = new URL(event.url);
  return { ...event, url: origin + pathname };
};

export default function SiteAnalytics() {
  return <Analytics beforeSend={pathOnly} />;
}
