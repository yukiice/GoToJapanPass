import { travelersLabel, type Travelers } from '../data/travelers';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ClipboardList, X } from 'lucide-react';
import { STATION_BY_ID } from '../data/map-topology';
import { shortName } from '../data/place-search';
import { formatDurationZh, type TripStop } from '../data/station-trip-engine';
import { previewItinerary } from '../utils/trip-import';

const example = 'D1 关西机场 → 京都\nD2 京都 → USJ → 大阪\nD3 大阪 → 关西机场';
interface Props {
  travelers: Travelers;
  initialText: string;
  lastStop?: TripStop;
  fmt: (jpy: number) => string;
  onConfirm: (stops: TripStop[], days: number, append: boolean) => void;
  onClose: () => void;
}

export function ItineraryImport({ travelers, initialText, lastStop, fmt, onConfirm, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(initialText);
  const [append, setAppend] = useState(!!lastStop && lastStop.day < 21);
  const [result, setResult] = useState<ReturnType<typeof previewItinerary>>();
  const preview = result && 'preview' in result ? result.preview : undefined;
  const error = result && 'error' in result ? result : undefined;
  const change = (value: string) => { setText(value); setResult(undefined); };
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  function check() {
    const next = previewItinerary(text, append ? lastStop : undefined, travelers);
    setResult(next);
    if ('error' in next && next.line && input.current) {
      const rows = text.split(/[\n;；]/);
      const start = rows.slice(0, next.line - 1).reduce((sum, row) => sum + row.length + 1, 0);
      const row = rows[next.line - 1] ?? '';
      const at = next.token ? row.indexOf(next.token) : -1;
      input.current.focus();
      input.current.setSelectionRange(start + Math.max(0, at), start + (at >= 0 ? at + next.token!.length : row.length));
    }
  }
  return (
    <dialog ref={dialog} aria-labelledby="import-title" onCancel={onClose}
      onClick={e => { if (e.target === dialog.current) onClose(); }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[min(92vw,520px)] overflow-hidden rounded-3xl bg-[#FAF9F6] text-[#1B365D] shadow-2xl backdrop:bg-[#122641]/40 backdrop:backdrop-blur-sm">
      <div className="flex max-h-[90dvh] flex-col">
        <div className="flex shrink-0 items-center justify-between px-5 pt-4">
          <h2 id="import-title" className="flex items-center gap-2 font-bold">
            <ClipboardList size={18}/>{preview ? '核对行程' : '粘贴行程'}
          </h2>
          <button type="button" aria-label="关闭行程导入" onClick={onClose} className="rounded-full p-2 transition hover:bg-stone-200"><X size={18}/></button>
        </div>
        <div key={preview ? 'preview' : 'edit'} className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-4 pt-2">
          {!preview ? <>
            <p className="text-sm leading-relaxed text-stone-600">每天一行，地点之间用箭头、逗号或「到」隔开。也可以写「大阪往返 USJ」。</p>
            <textarea ref={input} aria-label="按天粘贴行程" value={text} rows={5}
              onChange={e => change(e.target.value)} placeholder={example} spellCheck={false}
              className="mt-3 block w-full resize-y rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base leading-7 text-stone-900 placeholder:text-stone-400 focus:border-[#1B365D] focus:outline-none focus:ring-2 focus:ring-[#1B365D]/10"/>
            {error && <p role="alert" className="mt-2 break-words text-xs leading-relaxed text-[#AD3322]">{error.line && '第 ' + error.line + ' 行 · '}{error.error}</p>}
            <div className="mt-2 flex items-center justify-between gap-2 text-xs text-stone-500">
              <span>仅在本机识别，最多 21 天</span>
              <button type="button" className="rounded-lg px-2 py-1.5 font-semibold text-[#1B365D] transition hover:bg-stone-200"
                onClick={() => change(text ? '' : example)}>{text ? '清空输入' : '试用关西示例'}</button>
            </div>
            {lastStop && <div className="mt-4 border-t border-stone-200 pt-4">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-200/75 p-1">
                {[true, false].map(mode => <button key={String(mode)} type="button" aria-pressed={append === mode}
                  disabled={mode && lastStop.day >= 21} onClick={() => { setAppend(mode); setResult(undefined); }}
                  className={'rounded-lg py-2 text-sm font-semibold transition disabled:opacity-40 ' + (mode === append ? 'bg-white shadow-sm' : 'text-stone-600 hover:text-[#C9402C]')}>
                  {mode ? '接在行程后' : '替换当前行程'}
                </button>)}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-stone-600">{append
                ? '粘贴内容的第 1 天对应行程第 ' + (lastStop.day + 1) + ' 天，自动从' + shortName(STATION_BY_ID[lastStop.stationId]) + '接到首站。'
                : '确认后将替换当前站点和手动票价，可在本次打开期间撤销。'}</p>
            </div>}
          </> : <>
            <div className="rounded-2xl bg-[#1B365D] px-4 py-3 text-white">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs">{append ? '新增路段' : '全程'}单买 · {travelersLabel(travelers)}</span>
                <strong className="text-xl">{fmt(preview.cash)}</strong>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-white/85">
                {append ? '新增 ' : ''}{preview.stops.length} 站{preview.transfers > 0 && '，含自动补入的 ' + preview.transfers + ' 个换乘站'}
                {preview.references > 0 && ' · ' + preview.references + ' 段参考价'}
                {preview.estimates > 0 && <span className="text-amber-200"> · {preview.estimates} 段里程估价</span>}
              </p>
            </div>
            {preview.connection && <p className="mt-3 text-xs text-amber-800">已计入衔接路段「{preview.connection}」。</p>}
            <ol className="mt-3 space-y-2">
              {preview.days.map(day => <li key={day.day} className="rounded-xl border border-stone-200 bg-white px-3 py-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <strong>第 {day.day} 天</strong>
                  <span className="text-stone-600">{day.ids.length > 1 ? '约 ' + formatDurationZh(day.minutes) + ' · ' + fmt(day.cash) : '当天无乘车路段'}</span>
                </div>
                <p className="mt-1 text-sm font-medium leading-relaxed">{day.ids.map(id => shortName(STATION_BY_ID[id])).join(' → ')}</p>
              </li>)}
            </ol>
            <p className="mt-3 text-xs leading-relaxed text-stone-600">车程不含步行和候车。{travelers.children > 0 && '缺少儿童价时按成人半价估算。'}确认后按当前人数比较单买与通票费用。</p>
          </>}
        </div>
        <div className="flex shrink-0 gap-2 border-t border-stone-200 px-5 py-4">
          {preview && <button type="button" onClick={() => setResult(undefined)} className="flex items-center gap-1 rounded-xl px-3 text-sm font-bold transition hover:bg-stone-200"><ArrowLeft size={15}/>修改</button>}
          <button type="button" disabled={!text.trim()} onClick={() => preview ? onConfirm(preview.stops, preview.tripDays, append) : check()}
            className="flex-1 rounded-xl bg-[#1B365D] px-3 py-3 text-sm font-bold text-white transition hover:bg-[#264c81] disabled:opacity-40">
            {preview ? append ? '确认追加并比价' : lastStop ? '确认替换并比价' : '导入并比价' : '预览行程'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
