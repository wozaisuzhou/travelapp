// 社区页和首页是同一个应用，只是网址不同；看哪一页由 TravelApp 按路径决定。社区关闭时回首页
import { redirect } from 'next/navigation';
import { COMMUNITY } from '../../lib/features';
import Home from '../page';

export default function Community() {
  if (!COMMUNITY) redirect('/');
  return <Home />;
}
