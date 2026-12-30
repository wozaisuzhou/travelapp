// 到站时在地图上弹出相框，依次放照片和短视频。返回取消函数
import { CLIP_SECONDS, PHOTO_SECONDS } from './media';

export function showcase(container, items, onDone) {
  const box = document.createElement('div');
  box.className = 'showcase';
  container.append(box);
  let timer;
  let url;
  let index = -1;

  function next() {
    clearTimeout(timer);
    if (url) URL.revokeObjectURL(url);
    url = undefined;
    const item = items[++index];
    if (!item) {
      box.remove();
      return onDone();
    }
    const figure = document.createElement('figure');
    const view = document.createElement({ video: 'video', image: 'img', card: 'div' }[item.type]);
    if (item.type === 'video') Object.assign(view, { muted: true, autoplay: true, playsInline: true });
    if (item.type === 'card') {
      view.className = 'emoji';
      view.textContent = item.emoji;
    } else {
      url = URL.createObjectURL(item.blob);
      view.src = url;
    }
    const caption = document.createElement('figcaption');
    caption.textContent = item.label;
    figure.append(view, caption);
    if (item.credit) {
      const credit = document.createElement('small');
      credit.textContent = item.credit;
      figure.append(credit);
    }
    box.replaceChildren(figure);
    timer = setTimeout(next, (item.type === 'video' ? CLIP_SECONDS : PHOTO_SECONDS) * 1000);
    if (item.type === 'video') view.onended = next;
  }
  box.onclick = next; // 点一下跳到下一张
  next();

  return () => {
    clearTimeout(timer);
    if (url) URL.revokeObjectURL(url);
    box.remove();
  };
}
