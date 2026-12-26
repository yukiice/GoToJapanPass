import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Clock, Pencil, Plus, Route, X } from 'lucide-react';
import { formatCny, formatJpy } from '../data';
import { findPlaces, shortName, type RouteQuery } from '../data/place-search';
import { buildLegsFromStopSequence, evaluateCustomStationTrip, formatDurationZh } from '../data/station-trip-engine';
import type { MapStation } from '../data/map-topology';

interface Props {
  query: RouteQuery;
  currency: 'JPY' | 'CNY';
  cnyRate: number;
  lastStation?: MapStation;
  onAdd: (ids: string[]) => void;
  onClose: () => void;
}

export function RoutePreview({ query, currency, cnyRate, lastStation, onAdd, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [from, setFrom] = useState(query.from);
  const [to, setTo] = useState(query.to);
  const [editing, setEditing] = useState<'from' | 'to'>();
  const [text, setText] = useState('');
  const [roundTrip, setRoundTrip] = useState(query.roundTrip);
  const choices = findPlaces(text, 5).filter(hit => hit.station.id !== (editing === 'from' ? to : from).id);
  function choose(station: MapStation) {
    if (editing === 'from') setFrom(station);
    else setTo(station);
    setEditing(undefined);
  }
  function endpoint(side: 'from' | 'to', station: MapStation) {
    return (
      <button aria-label={side === 'from' ? '修改出发地' : '修改目的地'}
        onClick={() => { setEditing(side); setText(''); }}
        className="rounded-lg py-1 transition hover:bg-stone-100 hover:text-[#C9402C]">
        {shortName(station)} <Pencil className="inline text-stone-500" size={12}/>
      </button>
    );
  }
  const ids = useMemo(() => roundTrip ? [from.id, to.id, from.id] : [from.id, to.id], [from, to, roundTrip]);
  const result = useMemo(() => evaluateCustomStationTrip(buildLegsFromStopSequence(ids), 1), [ids]);
  const leg = result.legs[0];
  const best = result.bestPlan;
  const fmt = (value: number) => currency === 'JPY' ? formatJpy(value) : formatCny(value, cnyRate);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const canRoute = result.legs.every(l => l.routeSteps.length > 0);
  return (
    <dialog ref={dialog} aria-labelledby="route-title" onCancel={onClose}
      onClick={event => { if (event.target === dialog.current) onClose(); }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[min(92vw,460px)] overflow-auto rounded-3xl bg-[#FAF9F6] text-[#1B365D] shadow-2xl backdrop:bg-[#122641]/40 backdrop:backdrop-blur-sm">
      <div className="p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 id="route-title" className="flex items-center gap-2 text-sm font-bold"><Route size={17}/> 路线比价 · 1 成人</h2>
          <button onClick={onClose} aria-label="关闭路线比价" className="rounded-full p-2 transition hover:bg-stone-200"><X size={18}/></button>
        </div>
        <div className="my-5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center text-lg font-extrabold">
          {endpoint('from', from)}
          <button aria-label="交换起终点" onClick={() => { setFrom(to); setTo(from); setEditing(undefined); }} className="rounded-full border border-stone-200 bg-white p-2.5 transition hover:border-[#1B365D] hover:text-[#C9402C]"><ArrowLeftRight size={18}/></button>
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
            className={'rounded-full py-2 text-sm font-semibold transition ' + (rt === roundTrip ? 'bg-white shadow-sm' : 'text-stone-600 hover:text-[#C9402C]')}>{rt ? '当天往返' : '单程'}</button>)}
        </div>
        {canRoute ? <>
          <div className="my-4 rounded-2xl border border-stone-200 bg-white p-4 text-sm">
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span>{leg.modeLabel}</span><span className="flex shrink-0 items-center gap-1 text-xs text-stone-600"><Clock size={14}/>单程约 {formatDurationZh(leg.durationMinutes)}</span>
            </div>
            <div className="mt-3 flex justify-between border-t border-stone-100 pt-3">
              <span>{leg.fareSource === 'estimate' ? '按里程估价' : '单买参考价'}{roundTrip ? ' · 2 程' : ''}</span><b>{fmt(result.cashTotalJpy)}</b>
            </div>
            {best && <div className="mt-2 flex justify-between gap-2"><span>用券总计</span><b>{fmt(best.totalCostJpy)}</b></div>}
          </div>
          <div className="text-lg font-bold">{best ? '预计节省 ' + fmt(best.savingJpy) : '建议单独购票'}</div>
          <p className="mt-1 text-sm leading-relaxed text-stone-600">{best ? best.variantLabels.join(' + ') : '当前路线没有找到更省的适用通票。'}</p>
          {best && leg.fareSource === 'estimate' && <p className="mt-2 text-xs leading-relaxed text-amber-800">
            如果实际单买总价低于 {fmt(best.totalCostJpy)}，单买更划算。加入行程后可修改估价。
          </p>}
          <p className="mt-2 text-xs leading-relaxed text-stone-500">
            {leg.sourceUrl ? <a className="underline hover:text-[#C9402C]" href={leg.sourceUrl} target="_blank" rel="noreferrer">{leg.modeLabel.startsWith('名铁') ? '名铁普通车票价依据 · 特别车厢另付费'
                : leg.modeLabel.startsWith('旭川') ? '动物园官方交通指南 · 旭川站前 6 号站台'
                : '查看运营商票价及适用条件'}</a> :
              '按所示交通方式试算，未接入实时班次。购票前请核对日期、席别和使用资格。'}
          </p>
          {lastStation && lastStation.id !== from.id && <p className="mt-3 text-xs text-amber-800">加入后将从上一站「{shortName(lastStation)}」连接至「{shortName(from)}」，这段费用会另计。</p>}
          <button disabled={!!editing} onClick={() => onAdd(ids)} className="mt-5 flex w-full items-center justify-center gap-1 rounded-xl bg-[#1B365D] py-3 text-sm font-bold text-white transition hover:bg-[#264c81] disabled:opacity-50"><Plus size={16}/>加入行程并查看明细</button>
        </> : <p className="mt-4 text-sm">目前没有连通这两地的陆路或渡轮数据，请分段查询。</p>}
      </div>
    </dialog>
  );
}
