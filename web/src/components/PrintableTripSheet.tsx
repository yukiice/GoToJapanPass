import { perkEstimate, scheduleWarnings } from '../data/trip-insights';
import { travelersLabel } from '../data/travelers';
import { formatCny, formatJpy } from '../data';
import { getPassBookingGuide } from '../data/booking-channels';
import { getCombinedPlanPerks } from '../data/pass-perks';
import { STATION_BY_ID } from '../data/map-topology';
import {
  formatDurationZh,
  groupLegFare,
  needsFare,
  type CustomTripEvaluation,
  type TripStop,
} from '../data/station-trip-engine';

interface PrintableTripSheetProps {
  stops: TripStop[];
  tripDays: number;
  evaluation: CustomTripEvaluation;
  currency: 'JPY' | 'CNY';
  cnyRate: number;
}

/**
 * Ink-friendly A4 printable itinerary & pass activation sheet.
 * Hidden on screen (`hidden print:block`), rendered cleanly on `window.print()`.
 */
export function PrintableTripSheet({
  stops,
  tripDays,
  evaluation,
  currency,
  cnyRate,
}: PrintableTripSheetProps) {
  if (stops.length === 0) return null;

  const fmt = (jpy: number) =>
    currency === 'JPY' ? formatJpy(jpy) : formatCny(jpy, cnyRate);
  const fmtSub = (jpy: number) =>
    currency === 'JPY'
      ? `约 ${formatCny(jpy, cnyRate)}`
      : formatJpy(jpy);

  const { missingFares } = evaluation;
  const best = evaluation.bestPlan;
  const perks = perkEstimate(evaluation);
  const savesMoney = Boolean(best && best.savingJpy > 0);
  const savePct =
    savesMoney && best && evaluation.cashTotalJpy > 0
      ? Math.round((best.savingJpy / evaluation.cashTotalJpy) * 100)
      : 0;

  return (
    <div className="print-sheet hidden print:block">
      <div className="mx-auto max-w-[820px] bg-white px-6 py-5 text-[#1C1917]">
        {/* Editorial Print Header */}
        <div className="flex items-end justify-between border-b-2 border-[#1B365D] pb-3">
          <div>
            <div className="text-[11px] font-bold tracking-wider text-[#C9402C]">
              GOTOJAPANPASS · 2026 日本交通省钱攻略单
            </div>
            <h1 className="mt-1 text-xl font-extrabold text-[#1C1917]">
              {evaluation.startDate && evaluation.startDate + ' 出发 · '}{tripDays} 日自由行交通明细与通票启用指南（{travelersLabel(evaluation.travelers)}）
            </h1>
            {evaluation.preferences.held && <p className="text-xs">已购通票模式，以下仅计另付费用。</p>}
            {perks && <p className="text-xs">{perks.plan.passes[0].name} · 含已选景点优惠后{perks.saving >= 0 ? '省' : '多付'} {fmt(Math.abs(perks.saving))}</p>}
            {scheduleWarnings(evaluation.legs).map((s, i) => <p key={i} className="text-xs">{s}</p>)}
            {evaluation.legs.some(l => !l.routeSteps.length) && <p className="mt-1 text-[10px]">自理路段不计入车程和通票覆盖，未补价的费用不计入合计。</p>}
            {evaluation.travelers.children > 0 && <p className="mt-1 text-[10px]">缺少儿童价或手动改价时，儿童票按成人半价估算。</p>}
          </div>
          <div className="text-right text-xs text-[#57534E]">
            <div>
              共 {stops.length} 站 · {evaluation.legs.length} 段交通 · 车程约{' '}
              {formatDurationZh(evaluation.totalDurationMinutes)}
            </div>
            <div className="mt-0.5 text-[10px]">
              导出日期：{new Date().toLocaleDateString('zh-CN')}
            </div>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-4 grid grid-cols-3 gap-3">
          <div className="rounded-lg border border-[#D6D3CD] p-3">
            <div className="text-[10px] font-semibold text-[#78716C]">
              {missingFares ? '已知交通费用小计' : '全程单买 / IC 卡参考总价'}
            </div>
            <div className="mt-1 text-lg font-extrabold">
              {fmt(evaluation.cashTotalJpy)}
            </div>
            <div className="text-[10px] text-[#78716C]">
              {fmtSub(evaluation.cashTotalJpy)}
            </div>
          </div>
          <div className="rounded-lg border border-[#1B365D] bg-[#FAF9F6] p-3">
            <div className="text-[10px] font-semibold text-[#1B365D]">
              {missingFares ? '待确认' : evaluation.preferences.held ? '已购通票另付金额' : savesMoney ? '推荐通票方案总支出' : '购票建议'}
            </div>
            <div className="mt-1 text-lg font-extrabold text-[#1B365D]">
              {missingFares ? missingFares + ' 段待补价' : savesMoney && best ? fmt(best.totalCostJpy) : evaluation.preferences.held ? fmt(evaluation.cashTotalJpy) : '直接刷 IC 卡 / 单买'}
            </div>
            <div className="text-[10px] text-[#57534E]">
              {savesMoney && best
                ? `通票 ${fmt(best.passCostJpy)}${best.surchargeJpy > 0 ? ` + 补票 ${fmt(best.surchargeJpy)}` : ''}${best.uncoveredCashJpy > 0 ? ` + 未覆盖 ${fmt(best.uncoveredCashJpy)}` : ''}`
                : missingFares ? '补齐后可比较全程费用' : evaluation.preferences.held ? '未匹配有效覆盖区间' : '无需购买大额周游券'}
            </div>
          </div>
          <div className="rounded-lg border border-emerald-600/40 bg-emerald-50/40 p-3">
            <div className="text-[10px] font-semibold text-emerald-800">
              预计节省
            </div>
            <div className="mt-1 text-lg font-extrabold text-emerald-800">
              {savesMoney && best ? `省 ${fmt(best.savingJpy)}` : missingFares ? '—' : '¥0'}
            </div>
            <div className="text-[10px] text-emerald-700">
              {savesMoney ? `相比单买直降 ${savePct}%` : missingFares ? '暂缓比价' : '避免盲买通票倒亏'}
            </div>
          </div>
        </div>

        {/* Recommended Pass & Activation Windows */}
        {savesMoney && best && (
          <div className="mt-4 rounded-lg border border-[#D6D3CD] p-3.5">
            <div className="text-xs font-extrabold text-[#1B365D]">
              一、推荐购票清单与建议启用日期
            </div>
            <div className="mt-2 space-y-2">
              {best.activationWindows.map((win, i) => {
                const p = best.passes[i];
                const guide = p ? getPassBookingGuide(p) : null;
                return (
                  <div
                    key={win.passId}
                    className="flex items-start justify-between gap-3 border-b border-dashed border-[#E7E5E0] pb-2 last:border-0 last:pb-0"
                  >
                    <div>
                      <div className="text-xs font-bold text-[#1C1917]">
                        ☐ {win.passName}（{win.variantLabel}）
                      </div>
                      {guide && (
                        <div className="mt-0.5 text-[10px] text-[#57534E]">
                          预约与取票：{guide.seatPolicy.badge} · {guide.pickupMethod}
                        </div>
                      )}
                      {p?.surchargeNotes?.[0] && (
                        <div className="mt-0.5 text-[10px] text-[#57534E]">
                          乘车提示：{p.surchargeNotes[0]}
                        </div>
                      )}
                    </div>
                    <div className="shrink-0 rounded border border-[#1B365D]/40 px-2 py-0.5 text-[11px] font-bold text-[#1B365D]">
                      {win.label}
                    </div>
                  </div>
                );
              })}
            </div>
            {(() => {
              const planPerks = getCombinedPlanPerks(best.passes.map((p) => p.id));
              if (planPerks.items.length === 0) return null;
              return (
                <div className="mt-2 border-t border-dashed border-[#D6D3CD] pt-2 text-[10.5px] text-amber-900">
                  <strong>附带景点/体验福利：</strong>
                  {planPerks.items.map((pk) => pk.badgeText).join('；')}
                </div>
              );
            })()}
          </div>
        )}

        {/* Day-by-Day Leg Table */}
        <div className="mt-4">
          <div className="text-xs font-extrabold text-[#1B365D]">
            二、按天行程站点与单段票价核对表
          </div>
          <div className="mt-1 text-[10px] text-[#57534E]">
            路线串联：
            {stops
              .map((s) => {
                const st = STATION_BY_ID[s.stationId];
                return `D${s.day} ${st ? st.name.replace(/（.*?）/g, '').trim() : s.stationId}`;
              })
              .join(' → ')}
          </div>

          <table className="mt-2 w-full border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-y border-[#1C1917] bg-[#FAF9F6]">
                <th className="whitespace-nowrap px-2 py-1.5 font-bold">天数</th>
                <th className="px-2 py-1.5 font-bold">行程区间</th>
                <th className="px-2 py-1.5 font-bold">交通方式</th>
                <th className="whitespace-nowrap px-2 py-1.5 text-right font-bold">单买参考</th>
                <th className="px-2 py-1.5 font-bold">通票覆盖 / 补票</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E0]">
              {evaluation.legs.map((leg, idx) => {
                const bd = savesMoney && best ? best.legBreakdown[idx] : undefined;
                return (
                  <tr key={leg.id}>
                    <td className="px-2 py-1.5 font-mono font-bold">
                      D{leg.day} {leg.time}
                    </td>
                    <td className="px-2 py-1.5 font-semibold">
                      {leg.fromName} → {leg.toName}
                    </td>
                    <td className="px-2 py-1.5 text-[#57534E]">
                      {leg.operators.length > 0 && (
                        <strong className="mr-1 text-[#1C1917]">
                          [{leg.operators.map((o) => o.shortName).join('·')}]
                        </strong>
                      )}
                      {leg.modeLabel}{!!leg.routeSteps.length && <>（约 {formatDurationZh(leg.durationMinutes)} / {leg.distanceKm}km）</>}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono font-bold">
                      {needsFare(leg) ? '待补价' : fmt(groupLegFare(leg, evaluation.travelers))}
                      {!leg.isCustomFare && leg.fareSource === 'estimate' && '（里程估价）'}
                      {!leg.isCustomFare && leg.fareSource === 'reference' && '（参考价）'}
                      {leg.isCustomFare && (
                        <span className="ml-1 text-[9px] font-normal text-amber-700">
                          (已微调)
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      {!leg.routeSteps.length ? '交通自理' : !bd
                        ? '刷 IC 卡 / 单买'
                        : bd.status === 'included'
                          ? bd.cashJpy > 0 ? `成人已覆盖，儿童另购 ${fmt(bd.cashJpy)}` : `✓ 全包（${bd.coveredByPassName}）`
                          : bd.status === 'surcharge'
                            ? `⚠ 补特急券 ${fmt(bd.surchargeJpy)}`
                            : '需另行单买'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Top Candidate Comparison */}
        {evaluation.plans.length > 0 && (
          <div className="mt-4">
            <div className="text-xs font-extrabold text-[#1B365D]">
              三、候选通票方案横向对比（Top {Math.min(4, evaluation.plans.length)}）
            </div>
            <table className="mt-2 w-full border-collapse text-left text-[10.5px]">
              <thead>
                <tr className="border-y border-[#A8A29E] bg-[#FAF9F6]">
                  <th className="px-2 py-1 font-bold">方案</th>
                  <th className="px-2 py-1 font-bold">建议启用窗口</th>
                  <th className="px-2 py-1 text-right font-bold">总支出</th>
                  <th className="px-2 py-1 text-right font-bold">对比单买</th>
                  <th className="px-2 py-1 text-center font-bold">覆盖段数</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E0]">
                {evaluation.plans.slice(0, 4).map((p, idx) => (
                  <tr key={p.id}>
                    <td className="px-2 py-1 font-semibold">
                      #{idx + 1} {p.passes.map((x) => x.name).join(' + ')}
                    </td>
                    <td className="px-2 py-1 text-[#57534E]">
                      {p.activationWindows.map((w) => w.label).join(' / ')}
                    </td>
                    <td className="px-2 py-1 text-right font-mono font-bold">
                      {fmt(p.totalCostJpy)}
                    </td>
                    <td className="px-2 py-1 text-right font-bold">
                      {p.savingJpy > 0
                        ? `省 ${fmt(p.savingJpy)}`
                        : `贵 ${fmt(Math.abs(p.savingJpy))}`}
                    </td>
                    <td className="px-2 py-1 text-center font-mono">
                      {p.coveredLegCount}/{p.totalLegCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
