import { useMemo, useState } from 'react';
import { Save, Trash2 } from 'lucide-react';
import { buildLegsFromStopSequence, evaluateCustomStationTrip } from '../data/station-trip-engine';
import { travelersLabel } from '../data/travelers';
import { DRAFT_LIMIT, type SavedTripDraft } from '../utils/trip-storage';

interface Props {
  drafts: SavedTripDraft[];
  canSave: boolean;
  fmt: (value: number) => string;
  onSave: (name?: string) => boolean;
  onLoad: (draft: SavedTripDraft) => void;
  onDelete: (id: string) => boolean;
}

function DraftRow({ draft, fmt, onLoad, onDelete }: Pick<Props, 'fmt' | 'onLoad' | 'onDelete'> & { draft: SavedTripDraft }) {
  const [confirm, setConfirm] = useState(false);
  const quote = useMemo(() => {
    const legs = buildLegsFromStopSequence(draft.stops, draft.fareOverrides);
    return evaluateCustomStationTrip(legs, draft.tripDays, draft.travelers, draft.startDate, draft.preferences);
  }, [draft]);
  const saving = quote.bestPlan?.savingJpy ?? 0;
  return (
    <li className="flex items-center gap-1 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] p-1">
      {confirm ? <div className="flex w-full min-w-0 flex-wrap items-center gap-1 px-2 py-1">
        <span className="min-w-0 flex-1 break-all text-xs">删除「{draft.name}」？</span>
        <button type="button" onClick={() => setConfirm(false)} className="rounded-lg px-2 py-2 transition hover:bg-stone-200">取消</button>
        <button type="button" onClick={() => { if (onDelete(draft.id)) setConfirm(false); }}
          className="rounded-lg bg-[#C9402C] px-2.5 py-2 font-bold text-white transition hover:bg-[#AD3322]">确认删除</button>
      </div> : <>
        <button type="button" onClick={() => onLoad(draft)} className="min-w-0 flex-1 rounded-lg p-2 text-left transition hover:bg-white">
          <span className="flex items-start justify-between gap-2 text-xs font-bold text-[#1B365D]">
            <span className="min-w-0 break-all">{draft.name}</span>
            <span className="shrink-0 tabular-nums">{quote.missingFares ? quote.missingFares + ' 段待补价'
              : quote.legs.length ? fmt(quote.bestPlan?.totalCostJpy ?? quote.cashTotalJpy) : '仅起点'}</span>
          </span>
          <span className="mt-1 flex flex-wrap justify-between gap-1 text-stone-600">
            <span>{draft.preferences?.held && '已购 · '}{draft.startDate && draft.startDate + ' · '}{draft.stops.length}站/{draft.tripDays}日 · {travelersLabel(draft.travelers)}</span>
            {saving > 0 && <span className="font-semibold text-emerald-700">用券省 {fmt(saving)}</span>}
          </span>
        </button>
        <button type="button" onClick={() => setConfirm(true)} aria-label={'删除草稿 ' + draft.name}
          className="rounded-full p-2.5 text-stone-500 transition hover:bg-rose-50 hover:text-[#C9402C]"><Trash2 size={14}/></button>
      </>}
    </li>
  );
}

export function TripDrafts({ drafts, canSave, fmt, onSave, onLoad, onDelete }: Props) {
  const [name, setName] = useState('');
  const [open, setOpen] = useState(false);
  const full = drafts.length >= DRAFT_LIMIT;
  return (
    <details onToggle={e => setOpen(e.currentTarget.open)} className="mt-3 border-t border-stone-100 pt-3 text-[11px] text-stone-600">
      <summary className="text-xs font-semibold transition hover:text-[#1B365D]">行程草稿（{drafts.length}/{DRAFT_LIMIT}）{canSave ? ' · 保存或切换' : ''}</summary>
      {open && <>
        {canSave && !full && <form onSubmit={event => {
          event.preventDefault();
          if (onSave(name.trim())) setName('');
        }} className="mt-3 flex items-center gap-2">
          <input aria-label="草稿名称" value={name} maxLength={36} onChange={e => setName(e.target.value)}
            placeholder="名称可留空，按起终点命名"
            className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-[#FAF9F6] px-2.5 py-2.5 text-xs focus:border-[#1B365D] focus:outline-none"/>
          <button type="submit" className="flex shrink-0 items-center gap-1 rounded-lg bg-[#1B365D] px-2.5 py-2.5 font-bold text-white transition hover:bg-[#264c81]"><Save size={13}/>存为草稿方案</button>
        </form>}
        {full && <p className="mt-2 text-amber-800">已存满 {DRAFT_LIMIT} 份。请先删除不再需要的草稿。</p>}
        <p className="mt-2 leading-relaxed">{drafts.length ? '点击切换行程，可撤销。金额按各自的同行人数和当前票价计算。' : '草稿仅保存在本机，可用于比较多套行程。'}</p>
        <ul className="mt-2 space-y-2">{drafts.map(draft =>
          <DraftRow key={draft.id} draft={draft} fmt={fmt} onLoad={onLoad} onDelete={onDelete}/>
        )}</ul>
      </>}
    </details>
  );
}
