'use client';

import dynamic from 'next/dynamic';

// 地图和 localStorage 只在浏览器里可用，关闭服务端渲染
const TravelApp = dynamic(() => import('../components/TravelApp'), {
  ssr: false,
  loading: () => <p className="loading">🗺️ Drawing the map…</p>,
});

export default function Page() {
  return <TravelApp />;
}
