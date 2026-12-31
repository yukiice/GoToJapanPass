import { useState } from 'react';
import { formatDurationZh, type CustomTripEvaluation } from '../data/station-trip-engine';
import { isSingleRide } from '../data/ticket-rules';

interface Props {
  options: CustomTripEvaluation[];
  onChange: (index: number) => void;
  index: number;
  fmt: (value: number) => string;
}

export function ServiceChoices({ options, onChange, index, fmt }: Props) {
  const [held, setHeld] = useState('');
  const passes = new Map(options.flatMap(option => option.singlePlans.flatMap(plan => {
    const pass = plan.passes[0];
    return !isSingleRide(pass) && pass.category !== 'airport' ? [[pass.id, pass.name] as const] : [];
  })));
  const owned = options[0].preferences.held;
  const id = owned?.id ?? (passes.has(held) ? held : '');
  const costs = options.map(option => {
    const plan = option.singlePlans.find(item => item.id === id);
    return id ? plan ? plan.uncoveredCashJpy + plan.surchargeJpy : option.cashTotalJpy : option.cashTotalJpy;
  });
  const minCost = Math.min(...costs);
  const minTime = Math.min(...options.map(opt => opt.totalDurationMinutes));
  return <fieldset className="mt-3 rounded-2xl border border-stone-200 bg-white p-3 text-xs">
    <legend className="px-1 text-xs font-bold">路线选择</legend>
    {!owned && passes.size > 0 && <label className="mb-2 flex items-center gap-2 text-stone-600">
      <span className="shrink-0">已有通票</span>
      <select aria-label="已有通票" value={id} onChange={e => setHeld(e.target.value)}
        className="min-w-0 flex-1 truncate rounded-lg bg-stone-100 p-1.5">
        <option value="">未持有 · 比较单买</option>
        {[...passes].map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>}
    <div className="space-y-1">
      {options.map((option, i) => (
        <button type="button" key={i} aria-pressed={index === i} onClick={() => onChange(i)}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-transparent px-2.5 py-2 text-left transition hover:bg-stone-100 aria-pressed:border-[#1B365D] aria-pressed:bg-[#EFF4F9]">
          <span className="min-w-0">
            <strong>{option.legs.slice(0, option.legs.at(-1)?.toId === option.legs[0].fromId
              ? option.legs.length / 2 : option.legs.length).map(l => l.modeLabel).join(' + ')}</strong>
            {option.legs.length > 1 && option.legs[1].toId !== option.legs[0].fromId &&
              <span className="mt-1 block">经{option.legs[0].toName}</span>}
            <span className="mt-1 block text-[11px] text-stone-600">
              约 {formatDurationZh(option.totalDurationMinutes)}
              {option.totalDurationMinutes === minTime && ' · 最快'}
              {costs[i] === minCost && (id ? ' · 持券最省' : ' · 单买最低')}
            </span>
          </span>
          <span className="shrink-0 font-semibold tabular-nums">{id ? '另付 ' : ''}{fmt(costs[i])}</span>
        </button>
      ))}
    </div>
    {!owned && id && <p className="mt-2 leading-relaxed text-stone-600">假定同行人均持有适用且有效的票种。这里只比较另付金额，下方及加入行程后仍按新购方案算账。</p>}
  </fieldset>;
}
