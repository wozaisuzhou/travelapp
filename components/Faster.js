'use client';

import { useEffect, useState } from 'react';
import { fasterWays } from '../lib/faster';
import { LANGUAGES } from '../lib/i18n';
import { VEHICLES } from '../lib/vehicles';

// 各段排队一个个查，公共路线服务器有频率限制。查过的记下来，再打开窗口不用重查
let queue = Promise.resolve();
const done = new Map();

function lookUp(key, from, to, mode, codes, wanted) {
  const job = queue.then(async () => {
    // 轮到时窗口已经关了就不查了
    if (!done.has(key) && wanted()) done.set(key, await fasterWays(from, to, mode, codes));
    return done.get(key);
  });
  queue = job.catch(() => {});
  return job;
}

// 打开路线详情就自动比较。飞机要转地面交通时，说明在哪个机场落地、还要走多久
export default function Faster({ from, to, mode, codes, names, lang, onChoose }) {
  const t = LANGUAGES[lang];
  const [state, setState] = useState({ busy: true });
  const [attempt, setAttempt] = useState(0);
  const key = `${mode}|${from.lng},${from.lat}|${to.lng},${to.lat}|${codes ?? ''}`;

  useEffect(() => {
    let stale = false;
    setState({ busy: true });
    lookUp(key, from, to, mode, codes, () => !stale).then(
      (result) => !stale && result && setState(result),
      () => !stale && setState({ failed: true }),
    );
    return () => {
      stale = true;
    };
  }, [key, attempt]);

  if (state.busy) return <p className="hint">{t.faster.checking}</p>;
  if (state.failed || !state.now) {
    return (
      <p className="hint">
        {t.lookupFailed} <button onClick={() => { done.delete(key); setAttempt(attempt + 1); }}>{t.retry}</button>
      </p>
    );
  }

  // 飞机要分三段看：去机场、飞行、下机后。地面段超过一小时的加粗
  const ground = (start, end, hours) => (
    <li className={hours >= 1 ? 'far' : undefined}>
      🚗 {start} → {end}：{t.duration(hours)}
    </li>
  );
  const plan = (way) =>
    way.mode === 'plane' && (
      <ol className="segments">
        {ground(names[0], way.from, way.access)}
        <li>✈️ {way.from} → {way.to}：{t.faster.air(t.duration(way.air), t.duration(way.wait))}</li>
        {ground(way.to, names[1], way.egress)}
      </ol>
    );
  return (
    <div className="faster">
      <p>
        {VEHICLES[mode].emoji} {t.faster.now(t.duration(state.now.hours))}
      </p>
      {plan(state.now)}
      {state.ways.map((way) => (
        <div key={way.mode}>
          {VEHICLES[way.mode].emoji} <b>{t[way.mode]}：{t.faster.door(t.duration(way.hours))}</b>{' '}
          <button onClick={() => onChoose(way.mode)}>{t.faster.use}</button>
          {plan(way)}
        </div>
      ))}
    </div>
  );
}
