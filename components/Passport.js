'use client';

import { iso1A2Code } from '@rapideditor/country-coder';
import { useEffect, useState } from 'react';
import { findCity } from '../lib/cities';
import { cityIconUrl } from '../lib/cityIcons';
import { LANGUAGES } from '../lib/i18n';
import { displayName } from '../lib/names';
import TripTarget from './TripTarget';

// 国旗用两个“区域指示符”字母拼成
const flag = (code) =>
  code ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '🌍';

// 搜索结果自带国家代码；没有的按坐标离线判断，不依赖联网服务
const countryOf = (goal) => goal.country || iso1A2Code([goal.lng, goal.lat])?.toLowerCase() || '';

// 目标本身就是精选城市时，用城市专属图标（景点等仍用国旗）
function goalCity(goal) {
  const city = findCity(goal.lng, goal.lat);
  return city && Object.values(city.name).some((name) => goal.name.startsWith(name)) ? city : null;
}

export default function Passport({ goals, lang, highlight, onFocus, onToggle, onRemove, onExplore, onAddToTrip, hasStop, tripList }) {
  const t = LANGUAGES[lang];
  const [view, setView] = useState('want');
  const [selectedId, setSelectedId] = useState(null);
  const [open, setOpen] = useState({}); // 用户手动展开 / 收起的国家

  // 新添加的目标：切到对应分页并展开它所在的国家
  useEffect(() => {
    const goal = goals.find((g) => g.id === highlight?.id);
    if (!goal) return;
    setView(goal.visited ? 'visited' : 'want');
    setSelectedId(goal.id);
    setOpen((o) => ({ ...o, [countryOf(goal)]: true }));
  }, [highlight]);

  const regions = new Intl.DisplayNames([t.htmlLang], { type: 'region' });
  // 中文界面里大陆和台湾并列时写作“中国大陆”“台湾”
  const countryName = (code) => {
    if (!code) return t.elsewhere;
    return t.htmlLang === 'zh-CN' && code === 'cn' ? '中国大陆' : regions.of(code.toUpperCase());
  };
  const countries = new Set(goals.map(countryOf).filter(Boolean));
  const counts = { want: goals.filter((g) => !g.visited).length, visited: goals.filter((g) => g.visited).length };

  const groups = new Map();
  for (const goal of goals.filter((g) => g.visited === (view === 'visited'))) {
    const code = countryOf(goal);
    groups.set(code, [...(groups.get(code) ?? []), goal]);
  }
  const sorted = [...groups].sort((a, b) => b[1].length - a[1].length);

  function select(goal) {
    setSelectedId(goal.id === selectedId ? null : goal.id);
    onFocus(goal);
  }

  function toggle(goal) {
    onToggle(goal.id);
    // 跟着贴纸翻到另一页，让用户看到盖章
    setView(goal.visited ? 'want' : 'visited');
    setOpen((o) => ({ ...o, [countryOf(goal)]: true }));
  }

  return (
    <div className="passport">
      <p className="stats">{t.stats(goals.length, countries.size)}</p>
      <div className="tabs">
        <button aria-pressed={view === 'want'} onClick={() => setView('want')}>{t.want} {counts.want}</button>
        <button aria-pressed={view === 'visited'} onClick={() => setView('visited')}>{t.visitedTab} {counts.visited}</button>
      </div>

      {goals.length === 0 && <p className="empty">{t.empty}</p>}
      {goals.length > 0 && sorted.length === 0 && <p className="empty">{view === 'want' ? t.allVisited : t.noneVisited}</p>}

      {sorted.map(([code, list], index) => {
        const expanded = open[code] ?? index === 0;
        const selected = list.find((g) => g.id === selectedId);
        return (
          <section key={code}>
            <button className="country" aria-expanded={expanded} onClick={() => setOpen({ ...open, [code]: !expanded })}>
              {expanded ? '▾' : '▸'} {flag(code)} {countryName(code)} <small>{list.length}</small>
            </button>
            {expanded && (
              <div className="stickers">
                {list.map((goal) => {
                  const city = goalCity(goal);
                  return (
                    <button
                      key={goal.id}
                      className={goal.visited ? 'sticker stamped' : 'sticker'}
                      aria-pressed={goal.id === selectedId}
                      title={goal.detail || displayName(goal, lang)}
                      onClick={() => select(goal)}
                    >
                      <span className="art">
                        {city ? <img src={cityIconUrl(city.id)} alt="" /> : flag(code)}
                      </span>
                      <span className="label">{displayName(goal, lang)}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {expanded && selected && (
              <div className="card">
                <b>{displayName(selected, lang)}</b>
                <button className="primary" onClick={() => toggle(selected)}>
                  {selected.visited ? `↩ ${t.undo}` : `✅ ${t.visit}`}
                </button>
                <TripTarget list={tripList} lang={lang} />
                <button disabled={hasStop(selected)} onClick={() => onAddToTrip(selected)}>
                  🧳 {hasStop(selected) ? t.added : t.addToTrip}
                </button>
                <button onClick={() => onExplore(selected)}>🎡 {t.explore}</button>
                <button onClick={() => onRemove(selected.id)} aria-label={t.remove(displayName(selected, lang))}>🗑</button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
