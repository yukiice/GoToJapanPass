import { routeChoices } from '../data/station-trip-engine';
import { ServiceChoices } from './ServiceChoices';
import { travelersLabel } from '../data/travelers';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Clock, Pencil, Plus, Route, X } from 'lucide-react';
import { formatCny, formatJpy } from '../data';
import { findPlaces, shortName, type RouteQuery } from '../data/place-search';
import { previewRouteChange } from '../utils/route-preview';
import type { TripState } from '../utils/trip-edit';
import { formatDurationZh, groupLegFare, needsFare } from '../data/station-trip-engine';
import { STATION_BY_ID, type MapStation } from '../data/map-topology';

interface Props {
  query: RouteQuery;
  trip: TripState;
  currency: 'JPY' | 'CNY';
  cnyRate: number;
  onAdd: (trip: TripState) => void;
  onClose: () => void;
}

export function RoutePreview({ query, trip, currency, cnyRate, onAdd, onClose }: Props) {
  const { travelers } = trip;
  const lastStop = trip.stops.at(-1);
  const [append, setAppend] = useState(!!lastStop);
  const [departure, setDeparture] = useState(query.day ?? lastStop?.day ?? 1);
  const [returnDay, setReturnDay] = useState(departure);
  const firstDay = append && lastStop ? lastStop.day : 1;
  const lastStation = lastStop && STATION_BY_ID[lastStop.stationId];
  const dialog = useRef<HTMLDialogElement>(null);
  const [from, setFrom] = useState(query.from);
  const [to, setTo] = useState(query.to);
  const [manualFare, setManualFare] = useState('');
  const transferFare = /^\d+$/.test(manualFare) && Number(manualFare) <= 500000 ? Number(manualFare) : undefined;
  const [editing, setEditing] = useState<'from' | 'to'>();
  const [text, setText] = useState('');
  const [roundTrip, setRoundTrip] = useState(query.roundTrip);
  const choices = findPlaces(text, 5).filter(hit => hit.station.id !== (editing === 'from' ? to : from).id);
  function choose(station: MapStation) {
    if (editing === 'from') {
      setManualFare('');
      setFrom(station);
    }
    else setTo(station);
    setEditing(undefined);
  }
  function endpoint(side: 'from' | 'to', station: MapStation) {
    const { landmark } = station;
    return (
      <button aria-label={side === 'from' ? '修改出发地' : '修改目的地'}
        onClick={() => { setEditing(side); setText(''); }}
        className="rounded-lg py-1 transition hover:bg-stone-100 hover:text-[#C9402C]">
        {landmark || shortName(station)} <Pencil className="inline text-stone-500" size={12}/>
        {landmark && <span className="mt-0.5 block text-xs font-medium text-stone-600">{shortName(station)}站</span>}
      </button>
    );
  }
  const pair = from.id + '|' + to.id;
  const [choice, setChoice] = useState({ pair, index: 0 });
  const choicesByService = useMemo(() => routeChoices(from.id, to.id).map(({ ids, local }) =>
    previewRouteChange(trip, from.id, to.id, append, departure, roundTrip ? returnDay : undefined, transferFare, local, ids)
  ), [trip, from, to, append, departure, roundTrip, returnDay, transferFare]);
  const index = choice.pair === pair ? choice.index : 0;
  const { ids, quote: result, combined, next, connectionLegs } = choicesByService[index];
  const connectionFare = connectionLegs.reduce((sum, l) => sum + groupLegFare(l, travelers), 0);
  const connectionTime = connectionLegs.reduce((sum, l) => sum + l.durationMinutes, 0);
  const manualConnection = connectionLegs.some(l => !l.routeSteps.length);
  const missingConnection = connectionLegs.some(needsFare);
  const crossDay = roundTrip && returnDay !== departure;
  const leg = result.legs[0];
  const outbound = result.legs.slice(0, ids.indexOf(to.id));
  const hasTransfer = outbound.length > 1;
  const estimated = outbound.some(item => item.fareSource === 'estimate');
  const published = outbound.every(item => item.fareSource === 'official' && (!travelers.children || item.childOneWayJpy !== undefined));
  const best = result.bestPlan;
  const fmt = (value: number) => currency === 'JPY' ? formatJpy(value) : formatCny(value, cnyRate);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const canRoute = result.legs.length > 0 && result.missingFares === 0;
  return (
    <dialog ref={dialog} aria-labelledby="route-title" onCancel={onClose}
      onClick={event => { if (event.target === dialog.current) onClose(); }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[min(92vw,460px)] overflow-hidden rounded-3xl bg-[#FAF9F6] text-[#1B365D] shadow-2xl backdrop:bg-[#122641]/40 backdrop:backdrop-blur-sm">
      <div className="flex max-h-[90dvh] flex-col">
        <div className="flex shrink-0 items-center justify-between px-5 pt-4 sm:px-6">
          <h2 id="route-title" className="flex items-center gap-2 text-sm font-bold"><Route size={17}/> 路线比价 · {travelersLabel(travelers)}</h2>
          <button onClick={onClose} aria-label="关闭路线比价" className="rounded-full p-2 transition hover:bg-stone-200"><X size={18}/></button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-3 sm:px-6">
          <div className="my-5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center text-lg font-extrabold">
            {endpoint('from', from)}
            <button aria-label="交换起终点" onClick={() => { setManualFare(''); setFrom(to); setTo(from); setEditing(undefined); }} className="rounded-full border border-stone-200 bg-white p-2.5 transition hover:border-[#1B365D] hover:text-[#C9402C]"><ArrowLeftRight size={18}/></button>
            {endpoint('to', to)}
          </div>
          {editing && (
            <div className="mb-4 rounded-xl border border-stone-200 bg-white p-2 text-sm">
              <div className="flex items-center gap-2">
                <input autoFocus key={editing} value={text} onChange={e => setText(e.target.value)}
                  placeholder={editing === 'from' ? '输入新出发地' : '输入新目的地'}
                  onKeyDown={e => {
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === 'Escape') { e.preventDefault(); setEditing(undefined); }
                    if (e.key === 'Enter' && choices.length) { e.preventDefault(); choose(choices[0].station); }
                  }}
                  className="min-w-0 flex-1 rounded-lg bg-[#FAF9F6] px-3 py-2"/>
                <button onClick={() => setEditing(undefined)} className="p-2 transition hover:text-[#C9402C]">取消</button>
              </div>
              {choices.map(({ station }) => <button key={station.id} onClick={() => choose(station)}
                className="block w-full truncate rounded-lg px-3 py-2 text-left transition hover:bg-stone-100">{station.name}</button>)}
              {text.trim() && !choices.length && <p className="p-2 text-stone-600">请选择与另一端不同的车站或景点。</p>}
            </div>
          )}
          <div className="grid grid-cols-2 rounded-full bg-[#EDEAE4] p-1">
            {[false, true].map(rt => <button key={String(rt)} aria-pressed={rt === roundTrip} onClick={() => setRoundTrip(rt)}
              className={'rounded-full py-2 text-sm font-semibold transition ' + (rt === roundTrip ? 'bg-white shadow-sm' : 'text-stone-600 hover:text-[#C9402C]')}>{rt ? crossDay ? '跨日往返' : '当天往返' : '单程'}</button>)}
          </div>
          {canRoute ? <>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
              <label className="flex items-center gap-1">出发
                <select aria-label="路线出发日" value={departure} onChange={event => {
                  const day = Number(event.target.value);
                  setDeparture(day);
                  setReturnDay(crossDay ? Math.max(day, returnDay) : day);
                }} className="rounded-lg border border-stone-200 bg-white px-2 py-1.5">
                  {Array.from({ length: 22 - firstDay }, (_, i) => firstDay + i).map(d =>
                    <option key={d} value={d}>第 {d} 天</option>)}
                </select>
              </label>
              {roundTrip && <label className="flex items-center gap-1">返程
                <select aria-label="路线返程日" value={returnDay} onChange={e => setReturnDay(Number(e.target.value))}
                  className="rounded-lg border border-stone-200 bg-white px-2 py-1.5">
                  {Array.from({ length: 22 - departure }, (_, i) => departure + i).map(d =>
                    <option key={d} value={d}>{d === departure ? '当天' : '第 ' + d + ' 天'}</option>)}
                </select>
              </label>}
            </div>
            {choicesByService.length > 1 && <ServiceChoices key={pair} options={choicesByService.map(c => c.quote)}
              index={index} onChange={index => setChoice({ pair, index })} fmt={fmt} />}
            <div className="my-4 rounded-2xl border border-stone-200 bg-white p-4 text-sm">
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span>{outbound.length > 2 ? `分 ${outbound.length} 段乘车` : hasTransfer ? '在' + shortName(STATION_BY_ID[ids[1]]) + '换乘' : leg.modeLabel}</span>
                <span className="flex shrink-0 items-center gap-1 text-xs text-stone-600">
                  <Clock size={14}/>{roundTrip ? '往返约 ' : '单程约 '}{formatDurationZh(result.totalDurationMinutes)}
                </span>
              </div>
              {hasTransfer && (
                <div className="mt-2 space-y-2 text-xs">
                  <p className="text-stone-600">各段车程相加，换乘步行与候车需另留时间。</p>
                  {outbound.map(item => (
                    <div key={item.id} className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold">{shortName(STATION_BY_ID[item.fromId])} → {shortName(STATION_BY_ID[item.toId])}</div>
                        <div className="mt-0.5 text-stone-600">{item.modeLabel} · {formatDurationZh(item.durationMinutes)}</div>
                      </div>
                      <span className="shrink-0">{item.fareSource !== 'official' && '约 '}{fmt(groupLegFare(item, travelers))}{roundTrip && ' × 2'}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-3 flex justify-between border-t border-stone-100 pt-3">
                <span>{estimated ? '含里程估价' : published ? '公布票价' : hasTransfer ? '含参考价' : '单买参考价'}{roundTrip ? ' · 往返' : ''}</span><b>{fmt(result.cashTotalJpy)}</b>
              </div>
              {best && <div className="mt-2 flex justify-between gap-2"><span>{trip.preferences?.held ? '持券另付' : '用券总计'}</span><b>{fmt(best.totalCostJpy)}</b></div>}
            </div>
            <div className="text-lg font-bold">{trip.preferences?.held ? '已购通票 · ' : choicesByService.length > 1 && '新购方案 · '}{trip.preferences?.held ? '另付 ' + fmt(best?.totalCostJpy ?? result.cashTotalJpy) : best ? '预计节省 ' + fmt(best.savingJpy) : '建议单独购票'}</div>
            <p className="mt-1 text-sm leading-relaxed text-stone-600">{best ? best.variantLabels.join(' + ') : trip.preferences?.held ? '已购通票未覆盖此段，请核对票种和启用时间。' : '当前路线没有找到更省的适用通票。'}</p>
            {crossDay && best && <p className="mt-1 text-xs text-stone-600">{best.activationWindows.map(w => w.label).join('，')}</p>}
            {travelers.children > 0 && <p className="mt-2 text-xs text-stone-600">缺少儿童价时按成人半价估算。</p>}
            {best && estimated && <p className="mt-2 text-xs leading-relaxed text-amber-800">
              如果实际单买总价低于 {fmt(best.totalCostJpy)}，单买更划算。加入行程后可修改估价。
            </p>}
            {hasTransfer && <p className="mt-2 text-xs leading-relaxed text-stone-600">车程不含步行和候车时间。加入行程会保留换乘站。</p>}
            {outbound.map(item => item.fareNote && <p key={item.id} className="mt-2 text-xs leading-relaxed text-stone-600">{item.fareNote}</p>)}
            <div className="mt-2 space-y-1 text-xs leading-relaxed text-stone-500">
              {outbound.map(item => item.sourceUrl && (
                <a key={item.id} className="block underline hover:text-[#C9402C]" href={item.sourceUrl} target="_blank" rel="noreferrer">
                  {hasTransfer && item.modeLabel + ' · '}
                  {item.fareSource === 'reference' ? 'Yahoo! 路线参考' : item.modeLabel.startsWith('名铁') ? '名铁普通车票价依据 · 特别车厢另付费' : '运营商票价'} · {item.fareCheckedAt}
                </a>
              ))}
              {outbound.some(item => item.fareSource === 'reference' && item.sourceUrl) && <p>查询结果随班次和席别变化。</p>}
            </div>
          </> : <p className="mt-4 text-sm">目前没有连通这两地的陆路或渡轮数据，请分段查询。</p>}
        </div>
        {canRoute && <div className="shrink-0 border-t border-stone-200 px-5 pb-4 pt-3 sm:px-6">
          {lastStation && (
            <div className="mb-3 max-h-[36dvh] space-y-2 overflow-y-auto overscroll-contain text-xs">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-200/70 p-1">
                {[true, false].map(mode => <button key={String(mode)} aria-pressed={append === mode}
                  onClick={() => {
                    if (append === mode) return;
                    const day = mode ? lastStop.day : 1;
                    setAppend(mode);
                    setDeparture(day);
                    setReturnDay(Math.min(21, day + returnDay - departure));
                  }}
                  className={'rounded-lg py-2 font-semibold transition ' + (append === mode ? 'bg-white shadow-sm' : 'text-stone-600 hover:text-[#C9402C]')}>
                  {mode ? '接在行程后' : '替换当前行程'}
                </button>)}
              </div>
              {!append ? <p className="leading-relaxed text-amber-800">确认后将替换原站点和手动票价，可撤销恢复。</p>
                : <>
                  {manualConnection ? <div className="rounded-lg bg-amber-50 px-3 py-2 text-amber-950">
                    <p className="leading-relaxed">{shortName(lastStation)} → {shortName(from)} 缺少衔接交通数据，需自理。已另付可填 0。</p>
                    <label className="mt-1.5 flex flex-wrap items-center gap-2 font-semibold">成人单程（日元）
                      <input inputMode="numeric" aria-label="自理衔接段成人票价" placeholder="填写票价" value={manualFare}
                        onChange={e => setManualFare(e.target.value.trim())} aria-invalid={!!manualFare && missingConnection}
                        className="w-28 rounded-md border border-amber-200 bg-white px-2 py-1.5 text-sm text-stone-900"/>
                    </label>
                    {!!manualFare && missingConnection && <p role="alert">请填写 0 至 500,000 的整数。</p>}
                    {!missingConnection && <p className="mt-1">衔接合计 {fmt(connectionFare)}，未计入车程。</p>}
                  </div> : !!connectionLegs.length && <p className="leading-relaxed text-stone-600">
                    从{shortName(lastStation)}连接至{shortName(from)} · 约 {formatDurationZh(connectionTime)} · 单买{connectionLegs.some(l => l.fareSource === 'estimate') && '约'} {fmt(connectionFare)}
                  </p>}
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span>加入后 · 全程 {next.tripDays} 天</span>
                    {combined.missingFares ? <strong>{combined.missingFares} 段待补价</strong> :
                      <strong className="text-sm">{combined.bestPlan ? '用券' : '单买'} {fmt(combined.bestPlan?.totalCostJpy ?? combined.cashTotalJpy)}</strong>}
                  </div>
                  {combined.bestPlan && <p className="leading-relaxed text-stone-600">
                    {combined.bestPlan.passes.map(pass => pass.name).join(' + ')} · 单买 {fmt(combined.cashTotalJpy)} · 省 {fmt(combined.bestPlan.savingJpy)}
                  </p>}
                </>}
            </div>
          )}
          <button disabled={!!editing || missingConnection} onClick={() => onAdd(next)} className="flex w-full items-center justify-center gap-1 rounded-xl bg-[#1B365D] py-3 text-sm font-bold text-white transition hover:bg-[#264c81] disabled:opacity-50"><Plus size={16}/>{lastStation && !append ? '确认替换并查看明细' : '加入行程并查看明细'}</button>
        </div>}
      </div>
    </dialog>
  );
}
