import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calculator,
  Plus,
  Minus,
  Trash2,
  Map as MapIcon,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  Scale,
  RotateCcw,
} from 'lucide-react';
import { formatCny, formatJpy } from '../data';
import {
  LEG_BY_ID,
  TRIP_LEGS_CATALOG,
  TRIP_TEMPLATES,
  evaluateTripSavings,
  type SelectedTripLeg,
} from '../data/trip-planner';
import type { PassItem, RegionId } from '../types/pass';

interface TripSavingsViewProps {
  currency: 'JPY' | 'CNY';
  cnyRate: number;
  onViewPlanOnMap: (passIds: string[]) => void;
  onInspectPass: (pass: PassItem) => void;
  onComparePasses: (passIds: string[]) => void;
}

const DAY_OPTIONS = [2, 3, 5, 7, 10, 14];

const LEG_REGION_TABS: { id: RegionId | 'all'; label: string }[] = [
  { id: 'kanto', label: '关东' },
  { id: 'kansai', label: '关西' },
  { id: 'chubu', label: '跨区 / 中部' },
  { id: 'hokkaido', label: '北海道' },
  { id: 'kyushu', label: '九州' },
  { id: 'chugoku', label: '广岛 / 山阳' },
];

export function TripSavingsView({
  currency,
  cnyRate,
  onViewPlanOnMap,
  onInspectPass,
  onComparePasses,
}: TripSavingsViewProps) {
  const [activeTemplateId, setActiveTemplateId] = useState<string>(
    TRIP_TEMPLATES[0].id
  );
  const [tripDays, setTripDays] = useState<number>(TRIP_TEMPLATES[0].tripDays);
  const [selectedLegs, setSelectedLegs] = useState<SelectedTripLeg[]>(
    TRIP_TEMPLATES[0].legs
  );
  const [legRegionTab, setLegRegionTab] = useState<RegionId | 'all'>('kanto');

  const evaluation = useMemo(
    () => evaluateTripSavings(selectedLegs, tripDays),
    [selectedLegs, tripDays]
  );

  const catalogForTab = useMemo(() => {
    if (legRegionTab === 'chubu') {
      return TRIP_LEGS_CATALOG.filter(
        (l) => l.region === 'chubu' || l.region === 'nationwide'
      );
    }
    return TRIP_LEGS_CATALOG.filter((l) => l.region === legRegionTab);
  }, [legRegionTab]);

  const applyTemplate = (templateId: string) => {
    const tpl = TRIP_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    setActiveTemplateId(tpl.id);
    setTripDays(tpl.tripDays);
    setSelectedLegs(tpl.legs.map((l) => ({ ...l })));
  };

  const addLeg = (legId: string) => {
    setActiveTemplateId('');
    setSelectedLegs((prev) => {
      const existing = prev.find((l) => l.legId === legId);
      if (existing) {
        return prev.map((l) =>
          l.legId === legId ? { ...l, count: Math.min(7, l.count + 1) } : l
        );
      }
      const catalogItem = LEG_BY_ID[legId];
      const defaultCount = catalogItem?.supportsRoundTrip ? 2 : 1;
      return [...prev, { legId, count: defaultCount }];
    });
  };

  const updateLegCount = (legId: string, delta: number) => {
    setActiveTemplateId('');
    setSelectedLegs((prev) =>
      prev
        .map((l) =>
          l.legId === legId ? { ...l, count: Math.min(10, l.count + delta) } : l
        )
        .filter((l) => l.count > 0)
    );
  };

  const removeLeg = (legId: string) => {
    setActiveTemplateId('');
    setSelectedLegs((prev) => prev.filter((l) => l.legId !== legId));
  };

  const fmt = (jpy: number) =>
    currency === 'JPY' ? formatJpy(jpy) : formatCny(jpy, cnyRate);

  const fmtSub = (jpy: number) =>
    currency === 'JPY'
      ? `约 ${formatCny(jpy, cnyRate)} RMB`
      : formatJpy(jpy);

  const bestPlan = evaluation.bestPlan;
  const bestSavesMoney = bestPlan && bestPlan.savingJpy > 0;
  const savePercent =
    bestSavesMoney && evaluation.cashTotalJpy > 0
      ? Math.round((bestPlan.savingJpy / evaluation.cashTotalJpy) * 100)
      : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="grid grid-cols-1 gap-5 lg:grid-cols-12"
    >
      {/* LEFT COLUMN: Itinerary Builder (7 cols) */}
      <div className="space-y-4 lg:col-span-7">
        {/* 1. Classic Itinerary Templates */}
        <section className="rounded-2xl border border-[#E7E5E0] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.05)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#1C1917]">
                <Sparkles className="h-4 w-4 text-[#C9402C]" />
                一键载入经典日本行程模板
              </h2>
              <p className="mt-0.5 text-xs text-[#78716C]">
                按 1 位成人单价实时估算，也可在下方自由增减你的路线
              </p>
            </div>
            {selectedLegs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveTemplateId('');
                  setSelectedLegs([]);
                }}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[#78716C] transition hover:bg-rose-50 hover:text-[#C9402C]"
              >
                <RotateCcw className="h-3 w-3" />
                清空行程
              </button>
            )}
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {TRIP_TEMPLATES.map((tpl) => {
              const active = activeTemplateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl.id)}
                  className={`flex flex-col rounded-xl border p-3 text-left transition-all ${
                    active
                      ? 'border-[#1B365D] bg-[#1B365D] text-white shadow-sm'
                      : 'border-[#E7E5E0] bg-[#FAF9F6] text-[#1C1917] hover:border-[#1B365D]/40 hover:bg-[#F3F1EC]'
                  }`}
                >
                  <span className="text-xs font-bold">{tpl.name}</span>
                  <span
                    className={`mt-1 line-clamp-1 text-[11px] ${
                      active ? 'text-white/75' : 'text-[#78716C]'
                    }`}
                  >
                    {tpl.subtitle}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Trip Days Selector */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1EFEA] pt-3.5">
            <span className="text-xs font-semibold text-[#57534E]">
              预计行程天数（用于匹配通票有效期）
            </span>
            <div className="inline-flex rounded-full border border-[#E7E5E0] bg-[#FAF9F6] p-0.5">
              {DAY_OPTIONS.map((d) => {
                const active = tripDays === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setTripDays(d)}
                    className={`relative rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'text-white'
                        : 'text-[#78716C] hover:text-[#1C1917]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="trip-days-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 460,
                          damping: 34,
                        }}
                        className="absolute inset-0 rounded-full bg-[#1B365D]"
                      />
                    )}
                    <span className="relative z-10">{d}日</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 2. Selected Legs List */}
        <section className="rounded-2xl border border-[#E7E5E0] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.05)]">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1C1917]">
              已选行程路线（{selectedLegs.length} 段）
            </h3>
            <span className="text-xs font-semibold text-[#57534E]">
              单买合计：
              <strong className="ml-1 text-sm font-extrabold text-[#1C1917]">
                {fmt(evaluation.cashTotalJpy)}
              </strong>
            </span>
          </div>

          {selectedLegs.length === 0 ? (
            <div className="mt-3 rounded-xl border border-dashed border-[#D6D3CD] bg-[#FAF9F6] py-8 text-center text-xs text-[#78716C]">
              尚未添加路线，请点击上方经典模板或从下方路线库中添加。
            </div>
          ) : (
            <div className="mt-3 divide-y divide-[#F1EFEA]">
              <AnimatePresence initial={false}>
                {selectedLegs.map((sel) => {
                  const leg = LEG_BY_ID[sel.legId];
                  if (!leg) return null;
                  const subtotal = leg.oneWayJpy * sel.count;
                  return (
                    <motion.div
                      key={sel.legId}
                      layout
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, height: 0 }}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-[#F5F3EF] px-1.5 py-0.5 text-[10px] font-semibold text-[#57534E]">
                            {leg.modeLabel}
                          </span>
                          <span className="truncate text-xs font-bold text-[#1C1917]">
                            {leg.label}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#78716C]">
                          单次 {fmt(leg.oneWayJpy)} × {sel.count}
                          {leg.supportsRoundTrip
                            ? sel.count === 1
                              ? '（单程）'
                              : sel.count === 2
                                ? '（往返）'
                                : '次'
                            : '日/次'}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <div className="inline-flex items-center overflow-hidden rounded-lg border border-[#E7E5E0] bg-[#FAF9F6]">
                          <button
                            type="button"
                            onClick={() => updateLegCount(sel.legId, -1)}
                            aria-label={`减少 ${leg.label}`}
                            className="p-1.5 text-[#57534E] transition hover:bg-[#EDEAE4] hover:text-[#1C1917]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-6 text-center font-mono text-xs font-bold text-[#1C1917]">
                            {sel.count}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateLegCount(sel.legId, 1)}
                            aria-label={`增加 ${leg.label}`}
                            className="p-1.5 text-[#57534E] transition hover:bg-[#EDEAE4] hover:text-[#1C1917]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <span className="w-20 text-right text-xs font-extrabold text-[#1C1917]">
                          {fmt(subtotal)}
                        </span>

                        <button
                          type="button"
                          onClick={() => removeLeg(sel.legId)}
                          aria-label={`删除 ${leg.label}`}
                          className="rounded-full p-1 text-[#A8A29E] transition hover:bg-rose-50 hover:text-[#C9402C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </section>

        {/* 3. Add More Routes Library */}
        <section className="rounded-2xl border border-[#E7E5E0] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.05)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#1C1917]">
              添加路线到行程
            </h3>
            <div className="flex flex-wrap gap-1">
              {LEG_REGION_TABS.map((t) => {
                const active = legRegionTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setLegRegionTab(t.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'bg-[#1B365D] text-white'
                        : 'bg-[#FAF9F6] text-[#57534E] hover:bg-[#EDEAE4] hover:text-[#1C1917]'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {catalogForTab.map((leg) => {
              const already = selectedLegs.find((s) => s.legId === leg.id);
              return (
                <button
                  key={leg.id}
                  type="button"
                  onClick={() => addLeg(leg.id)}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-all ${
                    already
                      ? 'border-[#1B365D]/40 bg-[#1B365D]/[0.05]'
                      : 'border-[#E7E5E0] bg-[#FAF9F6] hover:border-[#1B365D]/40 hover:bg-[#F3F1EC]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[#1C1917]">
                      {leg.label}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#78716C]">
                      {leg.modeLabel} · 单次约 {fmt(leg.oneWayJpy)}
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-white px-2 py-1 text-[11px] font-bold text-[#1B365D] ring-1 ring-inset ring-[#E7E5E0]">
                    <Plus className="h-3 w-3" />
                    {already ? `已加(${already.count})` : '添加'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* RIGHT COLUMN: Real-Time Verdict & Ranked Pass Recommendations (5 cols) */}
      <div className="space-y-4 lg:col-span-5">
        {/* Verdict Hero Card */}
        <section className="overflow-hidden rounded-2xl border border-[#E7E5E0] bg-white shadow-[0_6px_24px_-10px_rgba(27,54,93,0.16)]">
          <div className="bg-[#1B365D] px-5 py-4 text-white">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/80">
                <Calculator className="h-4 w-4" />
                单人最优省钱结论（{tripDays} 日行程）
              </span>
              {bestSavesMoney && (
                <span className="rounded-full bg-emerald-400 px-2.5 py-0.5 text-[11px] font-extrabold text-[#1C1917]">
                  立省 {savePercent}%
                </span>
              )}
            </div>

            {selectedLegs.length === 0 ? (
              <div className="mt-3 text-sm text-white/80">
                请在左侧添加行程路线，自动为你比价全部 77 款通票。
              </div>
            ) : bestSavesMoney && bestPlan ? (
              <div className="mt-3">
                <div className="text-xs text-white/75">推荐方案</div>
                <div className="mt-1 text-lg font-extrabold leading-snug">
                  {bestPlan.passes.map((p) => p.name).join(' + ')}
                </div>
                <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-white/10 px-3.5 py-2.5">
                  <div>
                    <div className="text-[11px] text-white/70">
                      使用方案总支出（含补票/未覆盖段）
                    </div>
                    <div className="text-2xl font-extrabold">
                      {fmt(bestPlan.totalCostJpy)}
                    </div>
                    <div className="text-[11px] text-white/70">
                      {fmtSub(bestPlan.totalCostJpy)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-emerald-300">
                      对比全单买 {fmt(evaluation.cashTotalJpy)}
                    </div>
                    <div className="text-xl font-extrabold text-emerald-300">
                      省 {fmt(bestPlan.savingJpy)}
                    </div>
                  </div>
                </div>

                <div className="mt-3.5 flex flex-wrap gap-2">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() =>
                      onViewPlanOnMap(bestPlan.passes.map((p) => p.id))
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#1B365D] shadow-sm transition hover:bg-[#FAF9F6]"
                  >
                    <MapIcon className="h-4 w-4" />
                    在地图上查看推荐覆盖
                  </motion.button>
                  {bestPlan.passes.length >= 2 ? (
                    <button
                      type="button"
                      onClick={() =>
                        onComparePasses(bestPlan.passes.map((p) => p.id))
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
                    >
                      <Scale className="h-3.5 w-3.5" />
                      对比价目
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onInspectPass(bestPlan.passes[0])}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
                    >
                      看详情
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <div className="text-base font-extrabold text-amber-300">
                  建议直接刷 IC 卡 / 单买车票！
                </div>
                <p className="mt-1 text-xs leading-relaxed text-white/80">
                  当前行程单买合计约{' '}
                  <strong>{fmt(evaluation.cashTotalJpy)}</strong>
                  ，购买任何大额周游券反而更贵，直接用 Suica / ICOCA / 官网单程票最省心省钱。
                </p>
              </div>
            )}
          </div>

          {/* Honest National JR Pass Anti-Ripoff Benchmark */}
          {evaluation.nationalJrBenchmark && selectedLegs.length > 0 && (
            <div className="border-t border-[#F1EFEA] bg-[#FAF9F6] px-5 py-3">
              <div className="flex items-start gap-2 text-xs">
                {evaluation.nationalJrBenchmark.savingJpy > 0 ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C9402C]" />
                )}
                <div className="leading-relaxed text-[#44403C]">
                  <strong className="font-bold text-[#1C1917]">
                    全国版 JR Pass 实测标尺：
                  </strong>
                  {evaluation.nationalJrBenchmark.savingJpy > 0 ? (
                    <span className="text-emerald-700">
                      买全国 JR Pass 可回本并省{' '}
                      <strong>
                        {fmt(evaluation.nationalJrBenchmark.savingJpy)}
                      </strong>
                      （仍建议对照下方区域通票看是否更省）。
                    </span>
                  ) : (
                    <span className="text-[#C9402C]">
                      本行程买全国版 JR Pass（起步 ¥50,000）将<strong>倒亏{' '}
                      {fmt(Math.abs(evaluation.nationalJrBenchmark.savingJpy))}
                      </strong>，切勿盲买！
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Top 5 Candidate Plans Breakdown */}
        {evaluation.plans.length > 0 && (
          <section className="rounded-2xl border border-[#E7E5E0] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.05)]">
            <h3 className="text-sm font-bold text-[#1C1917]">
              候选通票 / 组合横向账单（Top {evaluation.plans.length}）
            </h3>
            <div className="mt-3 space-y-2.5">
              {evaluation.plans.map((plan, idx) => {
                const isSaving = plan.savingJpy > 0;
                return (
                  <div
                    key={plan.id}
                    className={`rounded-xl border p-3.5 transition ${
                      idx === 0 && isSaving
                        ? 'border-emerald-300 bg-emerald-50/35'
                        : 'border-[#E7E5E0] bg-[#FAF9F6]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-[#1C1917] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                            #{idx + 1}
                          </span>
                          <span className="text-xs font-bold text-[#1C1917]">
                            {plan.passes.map((p) => p.name).join(' + ')}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-[#78716C]">
                          {plan.variantLabels.join(' ＋ ')}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                          isSaving
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-[#C9402C]'
                        }`}
                      >
                        {isSaving
                          ? `省 ${fmt(plan.savingJpy)}`
                          : `贵 ${fmt(Math.abs(plan.savingJpy))}`}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#E7E5E0] pt-2 text-[11px] text-[#57534E]">
                      <span>
                        通票 {fmt(plan.passCostJpy)}
                        {plan.surchargeJpy > 0
                          ? ` + 补票 ${fmt(plan.surchargeJpy)}`
                          : ''}
                        {plan.uncoveredCashJpy > 0
                          ? ` + 未覆盖 ${fmt(plan.uncoveredCashJpy)}`
                          : ''}{' '}
                        = <strong className="text-[#1C1917]">{fmt(plan.totalCostJpy)}</strong>
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onViewPlanOnMap(plan.passes.map((p) => p.id))
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-[#E7E5E0] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#1B365D] transition hover:bg-[#1B365D] hover:text-white"
                        >
                          <MapIcon className="h-3 w-3" />
                          地图看覆盖
                        </button>
                        {plan.passes.length === 1 && (
                          <button
                            type="button"
                            onClick={() => onInspectPass(plan.passes[0])}
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#78716C] hover:text-[#1B365D]"
                          >
                            详情
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </motion.div>
  );
}
