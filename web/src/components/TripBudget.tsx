import { Ticket, Gift } from 'lucide-react';
import { VisitorFilter } from './VisitorFilter';
import { eligibleFor, holdable, type TripPreferences } from '../data/trip-preferences';
import { getPassPerks } from '../data/pass-perks';
import { perkEstimate, scheduleWarnings } from '../data/trip-insights';
import { discountDay, readTime, travelDate } from '../data/trip-calendar';
import type { CustomTripEvaluation } from '../data/station-trip-engine';

interface Props {
  evaluation: CustomTripEvaluation;
  onChange: (value: TripPreferences) => void;
  fmt: (jpy: number) => string;
}
const field = 'min-w-0 max-w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-2 py-2 transition hover:border-[#1B365D]';

export function TripBudget({ evaluation, onChange, fmt }: Props) {
  const prefs = evaluation.preferences;
  const { visitor, held } = prefs;
  const pass = holdable.find(p => p.id === held?.id);
  const warnings = scheduleWarnings(evaluation.legs);
  return <section className="rounded-2xl border border-stone-200 bg-white p-4 text-xs text-[#1B365D]">
    <VisitorFilter value={visitor} onChange={visitor => onChange({ ...prefs, visitor })}/>
    <label className="mt-3 flex items-center justify-between gap-3">
      <span className="inline-flex shrink-0 items-center gap-1 font-semibold"><Ticket size={15}/>已购通票</span>
      <select aria-label="已购通票" className={field + ' flex-1 truncate'} value={held?.id ?? ''} onChange={e => {
        const p = holdable.find(item => item.id === e.target.value);
        const variant = p?.variants.find(v => v.days && (!v.weekendOnly || discountDay(p.id, evaluation.startDate))) ??
          p?.variants.find(v => v.days);
        onChange({ visitor, held: p && variant ? { id: p.id, variant: variant.label, day: 1 } : undefined });
      }}>
        <option value="">尚未购买 · 比较新购方案</option>
        {holdable.filter(p => eligibleFor(p, visitor)).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>
    {pass && held && <div className="mt-3 rounded-xl bg-[#EFF4F9] p-3">
      <div className="flex flex-wrap gap-2">
        <select aria-label="已购票种" value={held.variant} className={field + ' flex-1 basis-36 truncate'}
          onChange={e => onChange({ ...prefs, held: { ...held, variant: e.target.value } })}>
          {pass.variants.filter(v => v.days).map(v => <option key={v.label}>{v.label}</option>)}
        </select>
        <select aria-label="已购券启用日" className={field} value={held.day}
          onChange={e => onChange({ ...prefs, held: { ...held, day: Number(e.target.value) } })}>
          {Array.from({ length: 21 }, (_, i) => <option key={i} value={i + 1}>第 {i + 1} 天启用</option>)}
        </select>
        {held.variant.includes('小时') && <label>启用时间 <input className={field} type="time" value={held.time ?? ''}
          onChange={e => onChange({ ...prefs, held: { ...held, time: readTime(e.target.value) } })}/></label>}
      </div>
      <p className="mt-2 leading-relaxed">按每人持有同款票计算，限成人票种的儿童另付车费。通票购入价不计入另付金额。小时券缺少启用或乘车时间时按天估算。单程、机场套票和次数券请用新购比价。</p>
      {pass.variants.find(v => v.label === held.variant)?.weekendOnly && !discountDay(pass.id, travelDate(evaluation.startDate, held.day)) &&
        <p className="mt-2 text-amber-800">请填写符合优惠条件的出发日期或切换票种，当前未抵扣。</p>}
      {!evaluation.missingFares && evaluation.legs.length > 0 && <p className="mt-1 font-bold" role="status">
        {evaluation.bestPlan ? '覆盖 ' + evaluation.bestPlan.coveredLegCount + ' 段' : '未匹配有效区间，请核对启用日和票种'}
        {' · 全程另付 ' + fmt(evaluation.bestPlan?.totalCostJpy ?? evaluation.cashTotalJpy)}
      </p>}
    </div>}
    {!!warnings.length && <div className="mt-3 rounded-xl bg-amber-50 p-3 leading-relaxed text-amber-900" role="status">
      <b>换乘提醒 · 按预计车程检查，未接入实时班次</b>
      {warnings.map((warning, i) => <p className="mt-1" key={i}>{warning}</p>)}
    </div>}
  </section>;
}

export function PerkBudget({ evaluation, onChange, fmt }: Props) {
  const prefs = evaluation.preferences;
  const plans = evaluation.singlePlans.filter(p => getPassPerks(p.id)?.perks.some(item => item.estValueJpy));
  const plan = plans.find(p => p.id === prefs.perks?.id) ?? plans[0];
  if (!plan || evaluation.missingFares) return null;
  const selected = prefs.perks?.id === plan.id ? prefs.perks.names : [];
  const estimate = perkEstimate(evaluation);
  const update = (id: string, names: string[]) => onChange({ ...prefs, perks: { id, names } });
  return <details className="rounded-2xl border border-stone-200 bg-white p-4 text-xs text-[#1B365D]">
    <summary className="font-bold"><Gift size={15} className="mr-1 inline"/>把景点优惠算进去
      {estimate && <span className="ml-2 text-emerald-700">已选 {estimate.list.length} 项</span>}
    </summary>
    <select aria-label="景点优惠通票" className={field + ' mt-3 w-full truncate'} value={plan.id}
      onChange={e => update(e.target.value, [])}>
      {plans.map(p => <option value={p.id} key={p.id}>{p.passes[0].name}</option>)}
    </select>
    <p className="my-2 leading-relaxed text-stone-600">只勾选有效期内本来会自费的项目，每位成人各算一次。请排除已计入车费的项目，儿童优惠未计入。</p>
    {getPassPerks(plan.id)!.perks.filter(item => item.estValueJpy).map(item =>
      <label key={item.name} className="flex items-start gap-2 border-t border-stone-100 py-2.5 leading-relaxed">
        <input type="checkbox" className="mt-1 accent-[#1B365D]" checked={selected.includes(item.name)}
          onChange={e => update(plan.id, e.target.checked ? [...selected, item.name] : selected.filter(n => n !== item.name))}/>
        <span className="min-w-0 flex-1">{item.name}<small className="block text-stone-500">{item.detail}</small></span>
        <b className="shrink-0">{fmt(item.estValueJpy! * evaluation.travelers.adults)}</b>
      </label>)}
    {estimate && <div className="rounded-xl bg-[#EFF4F9] p-3 leading-relaxed" role="status">
      交通{plan.savingJpy >= 0 ? '省' : '多付'} {fmt(Math.abs(plan.savingJpy))} · 景点约省 {fmt(estimate.bonus)}
      <b className="block text-sm">合计{estimate.saving >= 0 ? '约省' : '多付'} {fmt(Math.abs(estimate.saving))}</b>
      按{plan.variantLabels.join(' + ')}计算。交通方案仍按车费独立比较。
    </div>}
  </details>;
}
