import { useMemo, useState } from 'react';
import { cities, composeTrip, interests, sampleTrip } from '../data/trip-composer';
import { buildLegsFromStopSequence, evaluateCustomStationTrip, groupLegFare, needsFare, type TripStop, type CustomTripEvaluation } from '../data/station-trip-engine';
import { shortName } from '../data/place-search';
import { STATION_BY_ID } from '../data/map-topology';

export function TripComposer({ current, replace, fmt, apply }: {
  current: CustomTripEvaluation; replace: boolean; fmt: (n: number) => string;
  apply: (stops: TripStop[], days: number) => void;
}) {
  const [text, setText] = useState('');
  const [city, setCity] = useState(cities[0]);
  const [days, setDays] = useState(3);
  const [interest, setInterest] = useState<string>(interests[0]);
  const [draft, setDraft] = useState<ReturnType<typeof composeTrip>>();
  const { travelers, startDate, preferences } = current;
  const preview = useMemo(() => draft?.stops.length
    ? evaluateCustomStationTrip(buildLegsFromStopSequence(draft.stops), draft.days, travelers, startDate, preferences)
    : undefined, [draft, travelers, startDate, preferences]);
  const field = 'rounded-lg border border-stone-200 bg-white px-2 py-2 hover:border-[#1B365D]';
  return <details className="mt-3 rounded-xl border border-[#1B365D]/15 bg-[#F4F7FA] p-3 text-xs text-[#1B365D]">
    <summary className="font-bold">一句话排行程 <span className="ml-1 font-normal text-stone-600">按城市、天数和兴趣生成</span></summary>
    <div className="my-3 flex flex-wrap gap-2">
      <select aria-label="住宿城市" className={field} value={city} onChange={e => { setCity(e.target.value); setDraft(undefined); }}>
        {cities.map(c => <option key={c}>{c}</option>)}
      </select>
      <select aria-label="游玩天数" className={field} value={days} onChange={e => { setDays(+e.target.value); setDraft(undefined); }}>
        {[1,2,3,4,5,6,7].map(n => <option key={n} value={n}>{n} 天</option>)}
      </select>
      <select aria-label="行程兴趣" className={field} value={interest} onChange={e => { setInterest(e.target.value); setDraft(undefined); }}>
        {interests.map(i => <option key={i}>{i}</option>)}
      </select>
      <button type="button" className="font-bold hover:underline" onClick={() => {setText(city + days + '天，' + interest); setDraft(undefined);}}>填入描述</button>
    </div>
    <textarea aria-label="行程描述" rows={2} maxLength={400} value={text} placeholder={sampleTrip}
      className={field + ' w-full leading-relaxed'} onChange={e => {setText(e.target.value); setDraft(undefined);}}/>
    <p className="mt-1 leading-relaxed text-stone-600">支持上方 8 座住宿城市。用逗号分隔地点，每天安排一处，默认回住宿站。机场请标注进或出。</p>
    <div className="mt-2 flex items-center justify-between">
      <button type="button" className="hover:underline" onClick={() => {setText(sampleTrip); setDraft(undefined);}}>试用大阪、京都示例</button>
      <button type="button" className="rounded-lg bg-[#1B365D] px-3 py-2 font-bold text-white hover:bg-[#274D7F]"
        onClick={() => setDraft(composeTrip(text.trim() || city + days + '天，' + interest))}>预览行程</button>
    </div>
    {draft?.notes.map((note,i) => <p key={i} className="mt-2 break-all text-amber-800">{note}</p>)}
    {draft && preview && <div className="mt-3 space-y-2 border-t border-stone-200 pt-3 leading-relaxed" role="status">
      {Array.from({length:draft.days}, (_,i) => {
        const legs = preview.legs.filter(l => l.day === i + 1);
        const route = legs.length ? [legs[0].fromId, ...legs.map(l => l.toId)] : [];
        return <div key={i} className="flex gap-2"><b>D{i+1}</b>
          <span className="min-w-0 flex-1">{route.map(id => shortName(STATION_BY_ID[id])).join(' → ') || '自由活动'}</span>
          <span>{legs.some(needsFare) ? '待补价' : fmt(legs.reduce((sum,l) => sum + groupLegFare(l,travelers),0))}</span></div>;
      })}
      <b className="block">{draft.days} 天 · {preview.missingFares ? '部分路段待补价' : '单买约 ' + fmt(preview.cashTotalJpy)}
        {preview.legs.some(l => l.fareSource === 'estimate') && '（含里程估价）'}</b>
      {preview.bestPlan && (preferences.held || preview.bestPlan.savingJpy > 0) &&
        <p>{preview.bestPlan.passes.map(p => p.name).join(' + ')} · {preferences.held ? '另付' : '合计'} {fmt(preview.bestPlan.totalCostJpy)}</p>}
      {replace && <p className="text-amber-800">套用会替换当前路线，本次打开期间可撤销。</p>}
      <button type="button" className="w-full rounded-lg bg-[#C9402C] p-2 font-bold text-white hover:bg-[#AA3020]"
        onClick={() => { apply(draft.stops, draft.days); setDraft(undefined); }}>套用并编辑行程</button>
    </div>}
  </details>;
}
