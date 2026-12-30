'use client';

import { CATEGORIES, CURRENCIES, STOP_COSTS, formatMoney } from '../lib/budget';
import { LANGUAGES } from '../lib/i18n';

export function MoneyInput({ value, placeholder = '—', label, onChange }) {
  return (
    <input
      className="money"
      inputMode="numeric"
      aria-label={label}
      value={value ?? ''}
      placeholder={placeholder}
      onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '').slice(0, 9)) || undefined)}
    />
  );
}

// 某个城市的费用。keys 决定显示哪几项
export function StopCosts({ title, costs, keys = STOP_COSTS, emoji, total, money, lang, onChange }) {
  const t = LANGUAGES[lang];
  return (
    <details className="stop-costs">
      <summary>💰 {title} {total > 0 && <b>{money(total)}</b>}</summary>
      {keys.map((key) => (
        <label key={key}>
          {key === 'transport' ? emoji : CATEGORIES[key]} {t.costs[key]}
          <MoneyInput value={costs?.[key]} onChange={(amount) => onChange(key, amount)} />
        </label>
      ))}
    </details>
  );
}

// 总览：按类别和城市汇总，可以直接改总数
export default function Budget({ summary, currency, final, lang, nameOf, onChange }) {
  const t = LANGUAGES[lang];
  const money = (amount) => formatMoney(amount, currency, t.htmlLang);
  const { byCategory, places, sum, total } = summary;
  const difference = total - sum;

  return (
    <details className="budget">
      <summary>💰 {t.budget} {total > 0 && <span>{money(total)}</span>}</summary>
      <label>
        {t.currency}
        <select value={currency} onChange={(e) => onChange({ currency: e.target.value, final })}>
          {CURRENCIES.map((code) => <option key={code}>{code}</option>)}
        </select>
      </label>
      {sum === 0 && <p className="hint">{t.budgetHint}</p>}
      {byCategory.map(([key, amount]) => (
        <p key={key}><span>{CATEGORIES[key]} {t.costs[key]}</span><span>{money(amount)}</span></p>
      ))}
      {places.length > 1 && <hr />}
      {places.length > 1 && places.map(({ place, index, total: amount }) => (
        <p key={index}><span>📍 {nameOf(place)}</span><span>{money(amount)}</span></p>
      ))}
      {sum > 0 && <p className="sum"><span>{t.budgetSum}</span><span>{money(sum)}</span></p>}
      <label>
        {t.budgetTotal}
        <MoneyInput value={final} placeholder={String(sum)} onChange={(amount) => onChange({ currency, final: amount })} />
      </label>
      {final && sum > 0 && difference !== 0 && (
        <p className="hint">
          {(difference > 0 ? t.budgetSpare : t.budgetOver)(money(Math.abs(difference)))}
        </p>
      )}
    </details>
  );
}
