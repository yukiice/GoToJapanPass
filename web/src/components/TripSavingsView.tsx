import { findPlaces, parseRoute, shortName, type RouteQuery } from '../data/place-search';
import { useEffect, useMemo, useState } from 'react';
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
  Route,
  Search,
  MapPin,
  Share2,
  CalendarDays,
  ChevronUp,
  ChevronDown,
  SlidersHorizontal,
  FileText,
  Printer,
  Columns3,
  Check,
  X,
  Clock,
  ExternalLink,
  BookmarkCheck,
  Gift,
  Users,
  RefreshCw,
  FolderHeart,
  Save,
} from 'lucide-react';
import { formatCny, formatJpy } from '../data';
import {
  LEG_BY_ID,
  TRIP_LEGS_CATALOG,
  TRIP_TEMPLATES,
  convertClassicLegsToStops,
  evaluateTripSavings,
  type SelectedTripLeg,
} from '../data/trip-planner';
import { MAP_STATIONS, STATION_BY_ID } from '../data/map-topology';
import {
  MAP_STOP_PRESETS,
  buildLegsFromStopSequence,
  evaluateCustomStationTrip,
  formatDurationZh,
  type PassActivationWindow,
  type TripStop,
} from '../data/station-trip-engine';
import { getPassBookingGuide } from '../data/booking-channels';
import { getCombinedPlanPerks } from '../data/pass-perks';
import { getStationOperators } from '../data/operator-meta';
import type { SavedTripDraft } from '../utils/trip-storage';

function getActivationWindows(plan: unknown): PassActivationWindow[] {
  if (
    plan &&
    typeof plan === 'object' &&
    'activationWindows' in plan &&
    Array.isArray((plan as { activationWindows?: unknown }).activationWindows)
  ) {
    return (plan as { activationWindows: PassActivationWindow[] })
      .activationWindows;
  }
  return [];
}
import type { PassItem, RegionId } from '../types/pass';

interface TripSavingsViewProps {
  onPreviewRoute: (route: RouteQuery) => void;
  currency: 'JPY' | 'CNY';
  cnyRate: number;
  fxUpdatedLabel?: string;
  isRefreshingFx?: boolean;
  onRefreshFxRate: () => void;
  tripStops: TripStop[];
  tripDays: number;
  fareOverrides: Record<string, number>;
  savedDrafts: SavedTripDraft[];
  onSaveDraft: (customName?: string) => void;
  onLoadDraft: (draft: SavedTripDraft) => void;
  onDeleteDraft: (draftId: string) => void;
  onAddTripStop: (stationId: string) => void;
  onRemoveTripStopAt: (index: number) => void;
  onUpdateTripStopDay: (index: number, day: number) => void;
  onMoveTripStop: (index: number, delta: -1 | 1) => void;
  onSetLegFareOverride: (legId: string, jpy: number | null) => void;
  onResetAllFareOverrides: () => void;
  onClearTripStops: () => void;
  onSetTripStops: (stops: TripStop[], days?: number) => void;
  onSetTripDays: (days: number) => void;
  onShareTrip: (explicitPassIds?: string[]) => void;
  onExportMarkdown: () => void;
  onPrintItinerary: () => void;
  onViewPlanOnMap: (passIds: string[]) => void;
  onViewTripPlanOnMap: (passIds: string[]) => void;
  onInspectPass: (pass: PassItem) => void;
  onComparePasses: (passIds: string[]) => void;
}

const DAY_OPTIONS = [1, 2, 3, 5, 6, 7, 10, 14];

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
  fxUpdatedLabel,
  isRefreshingFx = false,
  onRefreshFxRate,
  tripStops,
  tripDays,
  fareOverrides,
  savedDrafts,
  onSaveDraft,
  onLoadDraft,
  onDeleteDraft,
  onPreviewRoute,
  onAddTripStop,
  onRemoveTripStopAt,
  onUpdateTripStopDay,
  onMoveTripStop,
  onSetLegFareOverride,
  onResetAllFareOverrides,
  onClearTripStops,
  onSetTripStops,
  onSetTripDays,
  onShareTrip,
  onExportMarkdown,
  onPrintItinerary,
  onViewPlanOnMap,
  onViewTripPlanOnMap,
  onInspectPass,
  onComparePasses,
}: TripSavingsViewProps) {
  const [plannerMode, setPlannerMode] = useState<'stations' | 'classic'>(
    'stations'
  );

  // Sync mode automatically if user arrives with stops built on the map
  useEffect(() => {
    if (tripStops.length > 0) {
      setPlannerMode('stations');
    }
  }, [tripStops.length]);

  // Station search input state
  const [stopQuery, setStopQuery] = useState('');
  const [activePresetId, setActivePresetId] = useState<string>('');
  const [editingLegId, setEditingLegId] = useState<string | null>(null);
  const [fareDraft, setFareDraft] = useState<string>('');
  const [pinnedPlanIds, setPinnedPlanIds] = useState<string[]>([]);
  const [focusedDay, setFocusedDay] = useState<number | null>(null);
  // Strictly defaults to 1 adult + 0 children (optional family calculator)
  const [adults, setAdults] = useState<number>(1);
  const [children, setChildren] = useState<number>(0);

  // Classic 33-leg mode state
  const [activeTemplateId, setActiveTemplateId] = useState<string>(
    TRIP_TEMPLATES[0].id
  );
  const [classicDays, setClassicDays] = useState<number>(
    TRIP_TEMPLATES[0].tripDays
  );
  const [selectedLegs, setSelectedLegs] = useState<SelectedTripLeg[]>(
    TRIP_TEMPLATES[0].legs
  );
  const [legRegionTab, setLegRegionTab] = useState<RegionId | 'all'>('kanto');

  const [showPresets, setShowPresets] = useState(false);
  const preview = useMemo(() => parseRoute(stopQuery), [stopQuery]);
  const matchedStations = useMemo(() => findPlaces(stopQuery).map(hit => hit.station), [stopQuery]);
  const addStation = (id: string) => {
    setActivePresetId('');
    setShowPresets(false);
    onAddTripStop(id);
    setStopQuery('');
  };
  const openPreview = (route: RouteQuery) => {
    onPreviewRoute(route);
    setStopQuery('');
  };
  const lastStop = tripStops.at(-1);
  const firstStop = tripStops[0];
  const stationLegs = useMemo(
    () => buildLegsFromStopSequence(tripStops, fareOverrides),
    [tripStops, fareOverrides]
  );
  const stationEval = useMemo(
    () => evaluateCustomStationTrip(stationLegs, tripDays),
    [stationLegs, tripDays]
  );

  const estimatedLegCount = stationLegs.filter(l => !l.isCustomFare && l.fareSource === 'estimate').length;
  const usesEstimatedFare = stationLegs.some((leg, i) =>
    !leg.isCustomFare && leg.fareSource === 'estimate' &&
    stationEval.bestPlan && stationEval.bestPlan.legBreakdown[i].status !== 'uncovered');
  const customFareCount = useMemo(
    () => stationLegs.filter((l) => l.isCustomFare).length,
    [stationLegs]
  );

  // Classic 33-leg evaluation
  const classicEval = useMemo(
    () => evaluateTripSavings(selectedLegs, classicDays),
    [selectedLegs, classicDays]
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
    setClassicDays(tpl.tripDays);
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

  const isStationsMode = plannerMode === 'stations';
  const activeEval = isStationsMode ? stationEval : classicEval;
  const activeDays = isStationsMode ? tripDays : classicDays;
  const activeLegCount = isStationsMode
    ? stationLegs.length
    : selectedLegs.length;

  const bestPlan = activeEval.bestPlan;
  const isSingleAdult = adults === 1 && children === 0;
  const groupMultiplier = adults + children * 0.5;
  const headcountLabel = isSingleAdult
    ? '1 人'
    : children > 0
      ? `${adults} 成人 + ${children} 儿童`
      : `${adults} 成人`;

  const scaleCashJpy = (singleAdultJpy: number) =>
    isSingleAdult ? singleAdultJpy : Math.round(singleAdultJpy * groupMultiplier);

  const scalePlanForGroup = (plan: (typeof activeEval.plans)[number]) => {
    if (isSingleAdult) {
      return {
        passCostJpy: plan.passCostJpy,
        surchargeJpy: plan.surchargeJpy,
        uncoveredCashJpy: plan.uncoveredCashJpy,
        totalCostJpy: plan.totalCostJpy,
        savingJpy: plan.savingJpy,
      };
    }
    const passCostJpy = plan.passCostJpy * adults + plan.childPassCostJpy * children;
    const surchargeJpy = Math.round(plan.surchargeJpy * groupMultiplier);
    const uncoveredCashJpy = Math.round(plan.uncoveredCashJpy * groupMultiplier);
    const totalCostJpy = passCostJpy + surchargeJpy + uncoveredCashJpy;
    const cashGroupJpy = scaleCashJpy(activeEval.cashTotalJpy);
    return {
      passCostJpy,
      surchargeJpy,
      uncoveredCashJpy,
      totalCostJpy,
      savingJpy: cashGroupJpy - totalCostJpy,
    };
  };

  const groupCashTotalJpy = scaleCashJpy(activeEval.cashTotalJpy);
  const bestGroupTotals = bestPlan ? scalePlanForGroup(bestPlan) : null;
  const bestSavesMoney = Boolean(bestPlan && bestGroupTotals && bestGroupTotals.savingJpy > 0);
  const savePercent =
    bestSavesMoney && bestGroupTotals && groupCashTotalJpy > 0
      ? Math.round((bestGroupTotals.savingJpy / groupCashTotalJpy) * 100)
      : 0;
  const bestPlanPerks = bestPlan
    ? getCombinedPlanPerks(bestPlan.passes.map((p) => p.id))
    : { totalBonusJpy: 0, items: [] };

  // Keep side-by-side pinned plans valid & pre-populated with Top 2 candidate plans
  const activePlanIdsKey = activeEval.plans.map((p) => p.id).join('|');
  useEffect(() => {
    const validIds = new Set(activeEval.plans.map((p) => p.id));
    setPinnedPlanIds((prev) => {
      const kept = prev.filter((id) => validIds.has(id));
      if (kept.length >= 2) return kept.slice(0, 3);
      const defaults = activeEval.plans
        .slice(0, 2)
        .map((p) => p.id)
        .filter((id) => !kept.includes(id));
      return [...kept, ...defaults].slice(0, 3);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlanIdsKey]);

  const togglePinPlan = (planId: string) => {
    setPinnedPlanIds((prev) => {
      if (prev.includes(planId)) {
        return prev.filter((id) => id !== planId);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), planId];
      }
      return [...prev, planId];
    });
  };

  const comparedPlans = useMemo(
    () =>
      pinnedPlanIds
        .map((id) => activeEval.plans.find((p) => p.id === id))
        .filter((p): p is (typeof activeEval.plans)[number] => Boolean(p)),
    [pinnedPlanIds, activeEval.plans]
  );

  const openLegFareEditor = (legId: string, currentJpy: number) => {
    if (editingLegId === legId) {
      setEditingLegId(null);
      return;
    }
    setEditingLegId(legId);
    setFareDraft(String(currentJpy));
  };

  const commitLegFareDraft = (legId: string) => {
    const parsed = Number(fareDraft.replace(/[^\d]/g, ''));
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 500000) {
      onSetLegFareOverride(legId, Math.round(parsed));
    }
    setEditingLegId(null);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-5"
    >
      {isStationsMode && stationLegs.length > 0 && (
        <button type="button" aria-label="查看比价明细" onClick={() => document.getElementById('trip-verdict')?.scrollIntoView({ behavior: 'smooth' })}
          className="sticky top-[60px] z-20 flex w-full items-center justify-between gap-3 rounded-2xl bg-[#1B365D] px-4 py-3 text-left text-white shadow-lg transition hover:bg-[#244774] lg:hidden">
          <span className="min-w-0">
            <span className="block truncate text-xs text-white/80">{tripStops.map(stop => shortName(STATION_BY_ID[stop.stationId])).join(' → ')}</span>
            {bestSavesMoney && bestPlan && <span className="mt-1 block truncate text-xs font-medium">
              {bestPlan.passes.map(pass => pass.name).join(' + ')}
            </span>}
            <span className="mt-1 block text-sm font-bold">
              {bestSavesMoney && bestGroupTotals ? '用券 ' + fmt(bestGroupTotals.totalCostJpy) + ' · 单买 ' + fmt(groupCashTotalJpy) : '建议单买 · ' + fmt(groupCashTotalJpy)}
            </span>
          </span>
          <span className="shrink-0 text-right text-xs">
            {bestSavesMoney && bestGroupTotals && <strong className="block text-emerald-200">预计省 {fmt(bestGroupTotals.savingJpy)}</strong>}
            {estimatedLegCount > 0 && <span className="block text-amber-200">含里程估价</span>}
            查看明细 ↓
          </span>
        </button>
      )}
      {/* Mode Switcher & Compact Controls Bar (never leaves orphan 3rd row on desktop) */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-[#E7E5E0] bg-white px-3 py-3 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.05)] sm:px-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="relative grid w-full grid-cols-2 rounded-2xl border border-[#E7E5E0] bg-[#FAF9F6] p-1 sm:inline-flex sm:w-fit sm:rounded-full">
          {(
            [
              {
                id: 'stations',
                label: tripStops.length ? `我的行程（${tripStops.length} 站）` : `自由行程 · ${MAP_STATIONS.length} 站`,
                Icon: Route,
              },
              {
                id: 'classic',
                label: '热门干线快算（33 段）',
                Icon: Calculator,
              },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = plannerMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setPlannerMode(id)}
                className={`relative inline-flex min-w-0 items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-bold leading-tight transition-colors sm:rounded-full sm:px-3 sm:text-xs ${
                  active
                    ? 'text-white'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="planner-mode-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-[#1B365D] sm:rounded-full"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                <span className="relative z-10 truncate">{label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Optional Family Headcount (defaults strictly to 1 adult) & Live FX Refresh */}
          <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#E7E5E0] bg-[#FAF9F6] px-2.5 py-1 text-[11px]">
            <span className="inline-flex items-center gap-1 font-bold text-[#1B365D]">
              <Users className="h-3.5 w-3.5" />
              人数
            </span>
            <div className="inline-flex items-center gap-1">
              <span className="text-[#57534E]">成人</span>
              <button
                type="button"
                disabled={adults <= 1}
                onClick={() => setAdults((n) => Math.max(1, n - 1))}
                aria-label="减少成人"
                className="rounded p-0.5 text-[#57534E] hover:bg-[#EDEAE4] disabled:opacity-30"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="w-4 text-center font-mono font-extrabold text-[#1C1917]">
                {adults}
              </span>
              <button
                type="button"
                disabled={adults >= 8}
                onClick={() => setAdults((n) => Math.min(8, n + 1))}
                aria-label="增加成人"
                className="rounded p-0.5 text-[#57534E] hover:bg-[#EDEAE4] disabled:opacity-30"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
            <div className="inline-flex items-center gap-1 border-l border-[#E7E5E0] pl-2">
              <span className="text-[#57534E]">儿童</span>
              <button
                type="button"
                disabled={children <= 0}
                onClick={() => setChildren((n) => Math.max(0, n - 1))}
                aria-label="减少儿童"
                className="rounded p-0.5 text-[#57534E] hover:bg-[#EDEAE4] disabled:opacity-30"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="w-4 text-center font-mono font-extrabold text-[#1C1917]">
                {children}
              </span>
              <button
                type="button"
                disabled={children >= 6}
                onClick={() => setChildren((n) => Math.min(6, n + 1))}
                aria-label="增加儿童"
                className="rounded p-0.5 text-[#57534E] hover:bg-[#EDEAE4] disabled:opacity-30"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
            {!isSingleAdult && (
              <button
                type="button"
                onClick={() => {
                  setAdults(1);
                  setChildren(0);
                }}
                className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#C9402C] ring-1 ring-inset ring-rose-200 hover:bg-rose-50"
              >
                重置1人
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onRefreshFxRate}
            disabled={isRefreshingFx}
            title="拉取当日最新 JPY→CNY 实时参考汇率"
            className="inline-flex items-center gap-1 rounded-full border border-[#E7E5E0] bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-semibold text-[#57534E] transition hover:border-[#1B365D]/40 hover:bg-white hover:text-[#1B365D] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3 w-3 ${isRefreshingFx ? 'animate-spin text-[#1B365D]' : ''}`}
            />
            <span>100円≈¥{cnyRate.toFixed(2)}</span>
            {fxUpdatedLabel && (
              <span className="hidden text-[10px] text-emerald-700 sm:inline">
                ({fxUpdatedLabel})
              </span>
            )}
          </button>

          {isStationsMode && tripStops.length > 0 && (
            <>
              <button
                type="button"
                onClick={() =>
                  onShareTrip(
                    stationEval.bestPlan && stationEval.bestPlan.savingJpy > 0
                      ? stationEval.bestPlan.passes.map((p) => p.id)
                      : []
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-[#1B365D]/25 bg-[#1B365D]/[0.06] px-3 py-1.5 text-xs font-bold text-[#1B365D] transition hover:bg-[#1B365D] hover:text-white"
              >
                <Share2 className="h-3.5 w-3.5" />
                分享链接
              </button>
              {stationLegs.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={onExportMarkdown}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E5E0] bg-[#FAF9F6] px-3 py-1.5 text-xs font-bold text-[#44403C] transition hover:border-[#1B365D]/40 hover:bg-white hover:text-[#1B365D]"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    复制 Markdown
                  </button>
                  <button
                    type="button"
                    onClick={onPrintItinerary}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E5E0] bg-[#FAF9F6] px-3 py-1.5 text-xs font-bold text-[#44403C] transition hover:border-[#1B365D]/40 hover:bg-white hover:text-[#1B365D]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    打印 / 存 PDF
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols) */}
        <div className="min-w-0 space-y-4 lg:col-span-7">
          {isStationsMode ? (
            <>
              {/* Station Search & Append Picker */}
              <section className="rounded-2xl border border-[#E7E5E0] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.05)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#1C1917]">
                      <Search className="h-4 w-4 text-[#1B365D]" />
                      {lastStop ? '下一站去哪里？' : '从哪里出发？'}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#78716C]">
                      {lastStop ? '第 ' + lastStop.day + ' 天 · 从' + shortName(STATION_BY_ID[lastStop.stationId]) + '出发' : '搜索车站或景点，按出行顺序加站。'}
                    </p>
                  </div>
                  {tripStops.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setActivePresetId('');
                        onClearTripStops();
                      }}
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[#78716C] transition hover:bg-rose-50 hover:text-[#C9402C]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      清空站点
                    </button>
                  )}
                </div>

                <div className="relative mt-3">
                  <div className="flex items-center gap-2 rounded-xl border border-[#DFDDD6] bg-[#FAF9F6] px-3.5 py-2 focus-within:border-[#1B365D] focus-within:bg-white focus-within:ring-4 focus-within:ring-[#1B365D]/10">
                    <Search className="h-4 w-4 shrink-0 text-[#78716C]" />
                    <input
                      type="text"
                      value={stopQuery}
                      onChange={(e) => setStopQuery(e.target.value)}
                      onKeyDown={event => {
                        if (event.nativeEvent.isComposing) return;
                        if (event.key === 'Escape') setStopQuery('');
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          if (preview) openPreview(preview);
                          else if (matchedStations.length) addStation(matchedStations[0].id);
                        }
                      }}
                      placeholder={lastStop ? '输入下一站，如 京都、USJ' : '输入出发地，或「关西机场到京都」'}
                      className="w-full bg-transparent text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none"
                    />
                    {stopQuery && (
                      <button
                        type="button"
                        onClick={() => setStopQuery('')}
                        className="text-xs font-semibold text-[#78716C] hover:text-[#1C1917]"
                      >
                        清空
                      </button>
                    )}
                  </div>

                  {preview && (
                    <button type="button" className="mt-2 w-full rounded-xl bg-[#1B365D]/5 px-3 py-3 text-left text-sm font-bold text-[#1B365D] transition hover:bg-[#1B365D]/10" onClick={() => openPreview(preview)}>
                      查看比价 · {shortName(preview.from)} {preview.roundTrip ? '↔' : '→'} {shortName(preview.to)}
                    </button>
                  )}
                  {stopQuery.trim() && !preview && !matchedStations.length && (
                    <p className="mt-2 text-xs text-stone-500">没有匹配的站点，请尝试附近车站或分别输入两地。</p>
                  )}
                  {!stopQuery && tripStops.length >= 2 && firstStop.stationId !== lastStop?.stationId && (
                    <button className="mt-2 rounded-full bg-[#1B365D]/5 px-3 py-2 text-xs font-semibold text-[#1B365D] transition hover:bg-[#1B365D]/10" onClick={() => addStation(firstStop.stationId)}>
                      ↩ 添加返程至{shortName(STATION_BY_ID[firstStop.stationId])}
                    </button>
                  )}
                  {matchedStations.length > 0 && (
                    <div className="mt-2 grid grid-cols-1 gap-1.5 rounded-xl border border-[#E7E5E0] bg-white p-2 shadow-md sm:grid-cols-2">
                      {matchedStations.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => addStation(st.id)}
                          className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition hover:bg-[#FAF9F6]"
                        >
                          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#C9402C]" />
                              <span className="truncate text-xs font-bold text-[#1C1917]">
                                {st.name}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1 pl-5">
                              {getStationOperators(st.id)
                                .slice(0, 3)
                                .map((op) => (
                                  <span
                                    key={op.shortName}
                                    className="rounded px-1 py-0.2 text-[9px] font-bold text-white"
                                    style={{ backgroundColor: op.color }}
                                  >
                                    {op.shortName}
                                  </span>
                                ))}
                            </div>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#C9402C]/10 px-2 py-0.5 text-[10px] font-bold text-[#C9402C]">
                            <Plus className="h-3 w-3" />
                            加站
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 1-Click Scenic Multi-Stop Presets */}
                <div className="mt-4 border-t border-[#F1EFEA] pt-3.5">
                  <button type="button" aria-expanded={showPresets} onClick={() => setShowPresets(v => !v)}
                    className="flex w-full items-center gap-2 text-xs font-bold text-stone-600 transition hover:text-[#1B365D]">
                    <Sparkles className="h-4 w-4 text-[#C9402C]" />
                    参考行程
                    <span className="ml-auto font-medium">{showPresets ? '收起 ↑' : '全部 ' + MAP_STOP_PRESETS.length + ' 条 ↓'}</span>
                  </button>
                  {showPresets && tripStops.length > 0 && <p className="mt-2 text-xs text-amber-800">选用模板会替换当前行程，请先保存草稿。</p>}
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(showPresets ? MAP_STOP_PRESETS : tripStops.length ? [] : MAP_STOP_PRESETS.slice(0, 3)).map((preset) => {
                      const active = activePresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setShowPresets(false);
                            setActivePresetId(preset.id);
                            onSetTripStops(preset.stops, preset.tripDays);
                          }}
                          className={`flex flex-col rounded-xl border p-3 text-left transition-all ${
                            active
                              ? 'border-[#1B365D] bg-[#1B365D] text-white shadow-sm'
                              : 'border-[#E7E5E0] bg-[#FAF9F6] text-[#1C1917] hover:border-[#1B365D]/40 hover:bg-[#F3F1EC]'
                          }`}
                        >
                          <span className="text-xs font-bold">
                            {preset.name}
                          </span>
                          <span
                            className={`mt-1 line-clamp-1 text-[11px] ${
                              active ? 'text-white/75' : 'text-[#78716C]'
                            }`}
                          >
                            {preset.subtitle}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Local Saved Trip Drafts Vault (Save & switch multiple plans without losing edits) */}
                <details className="mt-3 border-t border-stone-100 pt-3">
                  <summary className="text-xs font-semibold text-stone-600 transition hover:text-[#1B365D]">行程草稿（{savedDrafts.length}）{tripStops.length > 0 ? ' · 保存或切换' : ''}</summary>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#57534E]">
                      <FolderHeart className="h-3.5 w-3.5 text-[#1B365D]" />
                      本地行程草稿箱（可保存多套备选方案随时切换）
                    </span>
                    {tripStops.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onSaveDraft()}
                        className="inline-flex items-center gap-1 rounded-full bg-[#1B365D]/10 px-2.5 py-1 text-[11px] font-bold text-[#1B365D] transition hover:bg-[#1B365D] hover:text-white"
                      >
                        <Save className="h-3 w-3" />
                        存为草稿方案
                      </button>
                    )}
                  </div>
                  {savedDrafts.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {savedDrafts.map((draft) => (
                        <div
                          key={draft.id}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E7E5E0] bg-[#FAF9F6] pl-3 pr-1.5 py-1 text-[11px] font-semibold text-[#1C1917] transition hover:border-[#1B365D]/40 hover:bg-white"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActivePresetId('');
                              onLoadDraft(draft);
                            }}
                            className="inline-flex items-center gap-1.5 text-left hover:text-[#1B365D]"
                          >
                            <span>{draft.name}</span>
                            <span className="font-mono text-[10px] text-[#78716C]">
                              {draft.stops.length}站/{draft.tripDays}日
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteDraft(draft.id)}
                            aria-label={`删除草稿 ${draft.name}`}
                            className="rounded-full p-0.5 text-[#A8A29E] transition hover:bg-rose-50 hover:text-[#C9402C]"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-[#A8A29E]">
                      暂无草稿。点击「存为草稿方案」即可将当前路线留底，切换其他模板也不怕覆盖。
                    </p>
                  )}
                </details>

                {/* Trip Days Selector */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1EFEA] pt-3.5">
                  <span className="text-xs font-semibold text-[#57534E]">
                    行程天数
                  </span>
                  <div className="inline-flex rounded-full border border-[#E7E5E0] bg-[#FAF9F6] p-0.5">
                    {DAY_OPTIONS.map((d) => {
                      const active = tripDays === d;
                      return (
                        <button
                          key={d}
                          type="button"
                          disabled={tripStops.some(stop => stop.day > d)}
                          onClick={() => onSetTripDays(d)}
                          className={`relative rounded-full px-2 py-1 text-xs font-semibold transition-colors ${
                            active
                              ? 'text-white'
                              : 'text-[#78716C] hover:text-[#1C1917]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="station-days-pill"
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

              {/* Ordered Multi-Day Stops & Per-Leg Rail Fare Breakdown */}
              <section className="rounded-2xl border border-[#E7E5E0] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.05)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[#1C1917]">
                      按天行程连线（{tripStops.length} 站 · {stationLegs.length}{' '}
                      段交通）
                    </h3>
                    {customFareCount > 0 && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                        已微调 {customFareCount} 段票价
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLegId(null);
                            onResetAllFareOverrides();
                          }}
                          className="underline hover:text-[#C9402C]"
                        >
                          全部恢复
                        </button>
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {stationEval.totalDurationMinutes > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF9F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#57534E] ring-1 ring-inset ring-[#E7E5E0]">
                        <Clock className="h-3 w-3 text-[#1B365D]" />
                        总车程约 {formatDurationZh(stationEval.totalDurationMinutes)}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-[#57534E]">
                      单买估算：
                      <strong className="ml-1 text-sm font-extrabold text-[#1C1917]">
                        {fmt(stationEval.cashTotalJpy)}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Daily Travel Pace & Overload Alerts */}
                {stationEval.dailyPace.length > 0 && (
                  <div className="mt-3 rounded-xl border border-[#EFECE6] bg-[#FAF9F6] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1 font-bold text-[#1C1917]">
                        <Clock className="h-3.5 w-3.5 text-[#1B365D]" />
                        每日车程耗时与行程节奏诊断
                      </span>
                      <span className="text-[10px] text-[#78716C]">
                        绿色轻松 · 靛蓝适中 · 琥珀偏紧(3h+) · 朱红赶路预警(4.5h+)
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {stationEval.dailyPace.map((dp) => {
                        const isDayFocused = focusedDay === dp.day;
                        const dayCost = scaleCashJpy(dp.totalCashJpy);
                        const toneClass =
                          dp.paceLevel === 'overload'
                            ? 'border-[#C9402C]/40 bg-rose-50 text-[#C9402C]'
                            : dp.paceLevel === 'tight'
                              ? 'border-amber-300 bg-amber-50 text-amber-800'
                              : dp.paceLevel === 'moderate'
                                ? 'border-[#1B365D]/20 bg-white text-[#1B365D]'
                                : 'border-emerald-200 bg-emerald-50/70 text-emerald-800';
                        return (
                          <button
                            key={dp.day}
                            type="button"
                            onClick={() =>
                              setFocusedDay((prev) =>
                                prev === dp.day ? null : dp.day
                              )
                            }
                            title={`点击高亮查看第 ${dp.day} 天行程段（参考单买 ${fmt(dayCost)}）`}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${toneClass} ${
                              isDayFocused
                                ? 'ring-2 ring-[#1B365D] ring-offset-1'
                                : 'hover:opacity-90'
                            }`}
                          >
                            <span className="font-mono font-extrabold">
                              D{dp.day}
                            </span>
                            <span>{formatDurationZh(dp.totalMinutes)}</span>
                            {dayCost > 0 && (
                              <span className="font-mono text-[10px] opacity-85">
                                {fmt(dayCost)}
                              </span>
                            )}
                            <span className="rounded bg-white/80 px-1.5 py-0.2 text-[10px] font-bold">
                              {dp.paceLabel}
                            </span>
                          </button>
                        );
                      })}
                      {focusedDay !== null && (
                        <button
                          type="button"
                          onClick={() => setFocusedDay(null)}
                          className="rounded-lg bg-[#1B365D] px-2 py-1 text-[10.5px] font-bold text-white"
                        >
                          显示全部天数
                        </button>
                      )}
                    </div>
                    {/* Daily Cost Share Proportional Bar */}
                    {stationEval.cashTotalJpy > 0 &&
                      stationEval.dailyPace.length > 0 && (
                        <div className="mt-2.5">
                          <div className="mb-1 flex items-center justify-between text-[10px] text-[#78716C]">
                            <span className="font-semibold text-[#57534E]">
                              每日交通费占比（点击色块可聚焦当日）
                            </span>
                            <span className="font-mono">
                              合计 {fmt(scaleCashJpy(stationEval.cashTotalJpy))}
                            </span>
                          </div>
                          <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#EAE6DE]">
                            {stationEval.dailyPace.map((dp, i) => {
                              const share =
                                stationEval.cashTotalJpy > 0
                                  ? (dp.totalCashJpy / stationEval.cashTotalJpy) *
                                    100
                                  : 0;
                              if (share <= 0) return null;
                              const barColors = [
                                'bg-[#1B365D]',
                                'bg-[#2C5F8A]',
                                'bg-[#C9402C]',
                                'bg-[#D97706]',
                                'bg-[#0F766E]',
                                'bg-[#4338CA]',
                                'bg-[#9F1239]',
                                'bg-[#57534E]',
                              ];
                              const colorClass = barColors[i % barColors.length];
                              const isFocused = focusedDay === dp.day;
                              return (
                                <button
                                  key={dp.day}
                                  type="button"
                                  onClick={() =>
                                    setFocusedDay((prev) =>
                                      prev === dp.day ? null : dp.day
                                    )
                                  }
                                  style={{ width: `${Math.max(4, share)}%` }}
                                  title={`第 ${dp.day} 天：${fmt(scaleCashJpy(dp.totalCashJpy))}（占 ${Math.round(share)}%）`}
                                  aria-label={`聚焦第 ${dp.day} 天，占比 ${Math.round(share)}%`}
                                  className={`h-full transition-opacity ${colorClass} ${
                                    focusedDay !== null && !isFocused
                                      ? 'opacity-30 hover:opacity-75'
                                      : 'hover:brightness-110'
                                  } ${i > 0 ? 'border-l border-white/60' : ''}`}
                                />
                              );
                            })}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-[#78716C]">
                            {stationEval.dailyPace.map((dp, i) => {
                              const share =
                                stationEval.cashTotalJpy > 0
                                  ? Math.round(
                                      (dp.totalCashJpy /
                                        stationEval.cashTotalJpy) *
                                        100
                                    )
                                  : 0;
                              const dotColors = [
                                'bg-[#1B365D]',
                                'bg-[#2C5F8A]',
                                'bg-[#C9402C]',
                                'bg-[#D97706]',
                                'bg-[#0F766E]',
                                'bg-[#4338CA]',
                                'bg-[#9F1239]',
                                'bg-[#57534E]',
                              ];
                              return (
                                <button
                                  key={dp.day}
                                  type="button"
                                  onClick={() =>
                                    setFocusedDay((prev) =>
                                      prev === dp.day ? null : dp.day
                                    )
                                  }
                                  className={`inline-flex items-center gap-1 transition hover:text-[#1C1917] ${
                                    focusedDay === dp.day
                                      ? 'font-bold text-[#1B365D]'
                                      : ''
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-1.5 w-1.5 rounded-full ${dotColors[i % dotColors.length]}`}
                                  />
                                  <span className="font-mono">
                                    D{dp.day} {share}%
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    {stationEval.dailyPace.some((dp) => Boolean(dp.advice)) && (
                      <div className="mt-2 space-y-1 border-t border-dashed border-[#E7E5E0] pt-2">
                        {stationEval.dailyPace
                          .filter((dp) => Boolean(dp.advice))
                          .map((dp) => (
                            <div
                              key={dp.day}
                              className={`flex items-start gap-1.5 text-[11px] leading-snug ${
                                dp.paceLevel === 'overload'
                                  ? 'font-semibold text-[#C9402C]'
                                  : 'text-amber-800'
                              }`}
                            >
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span>{dp.advice}</span>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )}

                {tripStops.length === 0 ? (
                  <div className="mt-3 rounded-xl border border-dashed border-[#D6D3CD] bg-[#FAF9F6] py-8 text-center text-xs text-[#78716C]">
                    暂未添加站点。可在上方搜索景点加站、点击上方经典模板，或在「地图找券」页直接点选地图景点加入行程。
                  </div>
                ) : (
                  <div className="mt-3 space-y-1.5">
                    {tripStops.map((stop, idx) => {
                      const st = STATION_BY_ID[stop.stationId];
                      if (!st) return null;
                      const leg = stationLegs[idx];
                      const breakdown =
                        stationEval.bestPlan && stationEval.bestPlan.savingJpy > 0
                          ? stationEval.bestPlan.legBreakdown[idx]
                          : undefined;

                      const isDimmedByDay =
                        focusedDay !== null &&
                        stop.day !== focusedDay &&
                        (!leg || leg.day !== focusedDay);

                      return (
                        <div
                          key={`${stop.stationId}-${idx}`}
                          className={`transition-opacity ${
                            isDimmedByDay ? 'opacity-35' : 'opacity-100'
                          }`}
                        >
                          <div
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                              focusedDay !== null && stop.day === focusedDay
                                ? 'border-[#1B365D] bg-[#1B365D]/[0.05]'
                                : 'border-[#E7E5E0] bg-[#FAF9F6]'
                            }`}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C9402C] font-mono text-xs font-extrabold text-white">
                                {idx + 1}
                              </span>
                              <select
                                value={stop.day}
                                onChange={(e) => {
                                  setActivePresetId('');
                                  onUpdateTripStopDay(idx, Number(e.target.value));
                                }}
                                aria-label={`调整第 ${idx + 1} 站天数`}
                                className="shrink-0 rounded-md bg-[#1B365D]/10 px-2 py-1 font-mono text-[11px] font-bold text-[#1B365D] focus:outline-none"
                              >
                                {Array.from(
                                  { length: Math.max(tripDays, stop.day) },
                                  (_, dIdx) => dIdx + 1
                                ).map((d) => (
                                  <option key={d} value={d}>
                                    第 {d} 天
                                  </option>
                                ))}
                              </select>
                              <div className="min-w-0">
                                <div className="truncate text-xs font-bold text-[#1C1917]">
                                  {st.name}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-[#78716C]">
                                  <span>{st.jaName}</span>
                                  {getStationOperators(st.id)
                                    .slice(0, 3)
                                    .map((op) => (
                                      <span
                                        key={op.shortName}
                                        className="rounded px-1 py-0.2 text-[9px] font-bold text-white"
                                        style={{ backgroundColor: op.color }}
                                      >
                                        {op.shortName}
                                      </span>
                                    ))}
                                </div>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-0.5">
                              {idx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActivePresetId('');
                                    onMoveTripStop(idx, -1);
                                  }}
                                  aria-label={`上移 ${st.name}`}
                                  className="rounded p-1 text-[#A8A29E] transition hover:bg-[#EDEAE4] hover:text-[#1C1917]"
                                >
                                  <ChevronUp className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {idx < tripStops.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActivePresetId('');
                                    onMoveTripStop(idx, 1);
                                  }}
                                  aria-label={`下移 ${st.name}`}
                                  className="rounded p-1 text-[#A8A29E] transition hover:bg-[#EDEAE4] hover:text-[#1C1917]"
                                >
                                  <ChevronDown className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setActivePresetId('');
                                  onRemoveTripStopAt(idx);
                                }}
                                aria-label={`移除第 ${idx + 1} 站 ${st.name}`}
                                className="rounded-full p-1.5 text-[#A8A29E] transition hover:bg-rose-50 hover:text-[#C9402C]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {leg && (
                            <div className="my-1 ml-4 border-l-2 border-dashed border-[#D6D3CD] pl-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#57534E]">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="inline-flex flex-wrap items-center gap-1">
                                    <span className="font-mono text-[10px] font-bold text-[#78716C]">
                                      D{leg.day}
                                    </span>
                                    {leg.operators.map((op) => (
                                      <span
                                        key={op.shortName}
                                        className="rounded px-1.5 py-0.2 text-[9.5px] font-bold text-white"
                                        style={{ backgroundColor: op.color }}
                                      >
                                        {op.shortName}
                                      </span>
                                    ))}
                                    <strong className="text-[#1B365D]">
                                      {leg.modeLabel}
                                    </strong>{' '}
                                    · 约 {formatDurationZh(leg.durationMinutes)}（
                                    {leg.distanceKm} km）· {leg.isCustomFare ? '手动价格' : leg.fareSource === 'estimate' ? '里程估价' : leg.fareSource === 'official' ? '官方参考' : '单买参考'}{' '}
                                    <strong
                                      className={
                                        leg.isCustomFare
                                          ? 'text-amber-800'
                                          : 'text-[#1C1917]'
                                      }
                                    >
                                      {fmt(leg.oneWayJpy)}
                                    </strong>
                                    {leg.sourceUrl && <a href={leg.sourceUrl} target="_blank" rel="noreferrer" className="ml-1 underline hover:text-[#C9402C]">票价来源</a>}
                                    {leg.isCustomFare && (
                                      <span className="ml-1 text-[10px] text-[#A8A29E] line-through">
                                        {fmt(leg.estimatedOneWayJpy)}
                                      </span>
                                    )}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openLegFareEditor(leg.id, leg.oneWayJpy)
                                    }
                                    className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold transition ${
                                      leg.isCustomFare
                                        ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                                        : 'bg-[#F5F3EF] text-[#78716C] hover:bg-[#1B365D]/10 hover:text-[#1B365D]'
                                    }`}
                                  >
                                    <SlidersHorizontal className="h-2.5 w-2.5" />
                                    {leg.isCustomFare ? '已微调' : '微调票价'}
                                  </button>
                                </div>
                                {breakdown && (
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      breakdown.status === 'included'
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : breakdown.status === 'surcharge'
                                          ? 'bg-amber-50 text-amber-800'
                                          : 'bg-[#F5F3EF] text-[#78716C]'
                                    }`}
                                  >
                                    {breakdown.status === 'included'
                                      ? `全包（${breakdown.coveredByPassName}）`
                                      : breakdown.status === 'surcharge'
                                        ? `补特急券 ${fmt(breakdown.surchargeJpy)}`
                                        : '需单买车票'}
                                  </span>
                                )}
                              </div>

                              {/* Inline Per-Leg Fare Override Editor */}
                              {editingLegId === leg.id && (
                                <div className="mt-1.5 rounded-xl border border-[#1B365D]/20 bg-[#FAF9F6] p-2.5 text-[11px] shadow-xs">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <label className="font-semibold text-[#44403C]">
                                      本段实付单程（JPY）：
                                    </label>
                                    <div className="flex items-center gap-1">
                                      <span className="font-mono font-bold text-[#78716C]">
                                        ¥
                                      </span>
                                      <input
                                        type="number"
                                        min={0}
                                        max={500000}
                                        step={100}
                                        value={fareDraft}
                                        onChange={(e) =>
                                          setFareDraft(e.target.value)
                                        }
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            commitLegFareDraft(leg.id);
                                          } else if (e.key === 'Escape') {
                                            setEditingLegId(null);
                                          }
                                        }}
                                        className="w-24 rounded-lg border border-[#D6D3CD] bg-white px-2 py-1 font-mono text-xs font-bold text-[#1C1917] focus:border-[#1B365D] focus:outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          commitLegFareDraft(leg.id)
                                        }
                                        className="rounded-lg bg-[#1B365D] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#142847]"
                                      >
                                        应用
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingLegId(null)}
                                        aria-label="关闭调价面板"
                                        className="rounded-lg p-1 text-[#78716C] hover:bg-[#EDEAE4] hover:text-[#1C1917]"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onSetLegFareOverride(
                                          leg.id,
                                          leg.estimatedOneWayJpy + 1500
                                        );
                                        setEditingLegId(null);
                                      }}
                                      className="rounded-full border border-[#E7E5E0] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#44403C] transition hover:border-[#1B365D] hover:text-[#1B365D]"
                                    >
                                      +¥1,500 特急/指定席
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onSetLegFareOverride(
                                          leg.id,
                                          leg.estimatedOneWayJpy + 3000
                                        );
                                        setEditingLegId(null);
                                      }}
                                      className="rounded-full border border-[#E7E5E0] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#44403C] transition hover:border-[#1B365D] hover:text-[#1B365D]"
                                    >
                                      +¥3,000 绿色车厢
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onSetLegFareOverride(leg.id, 1500);
                                        setEditingLegId(null);
                                      }}
                                      className="rounded-full border border-[#E7E5E0] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#44403C] transition hover:border-[#1B365D] hover:text-[#1B365D]"
                                    >
                                      改高速巴士 ¥1,500
                                    </button>
                                    {leg.isCustomFare && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onSetLegFareOverride(leg.id, null);
                                          setEditingLegId(null);
                                        }}
                                        className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-[#C9402C] transition hover:bg-rose-100"
                                      >
                                        恢复原估 {fmt(leg.estimatedOneWayJpy)}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          ) : (
            <>
              {/* Classic 33-Leg Mode: Templates + Selected Legs + Catalog */}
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

                {/* Classic Days Selector */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1EFEA] pt-3.5">
                  <span className="text-xs font-semibold text-[#57534E]">
                    行程天数
                  </span>
                  <div className="inline-flex rounded-full border border-[#E7E5E0] bg-[#FAF9F6] p-0.5">
                    {DAY_OPTIONS.map((d) => {
                      const active = classicDays === d;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setClassicDays(d)}
                          className={`relative rounded-full px-2 py-1 text-xs font-semibold transition-colors ${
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

              <section className="rounded-2xl border border-[#E7E5E0] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.05)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#1C1917]">
                    已选行程路线（{selectedLegs.length} 段）
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedLegs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const stops = convertClassicLegsToStops(
                            selectedLegs,
                            classicDays
                          );
                          if (stops.length < 2) return;
                          onSetTripStops(stops, classicDays);
                          setPlannerMode('stations');
                          onViewTripPlanOnMap(
                            classicEval.bestPlan &&
                              classicEval.bestPlan.savingJpy > 0
                              ? classicEval.bestPlan.passes.map((p) => p.id)
                              : []
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[#1B365D] px-3 py-1 text-[11px] font-bold text-white shadow-2xs transition hover:bg-[#142947]"
                      >
                        <MapIcon className="h-3 w-3" />
                        转为自由连线并在地图查看 →
                      </button>
                    )}
                    <span className="text-xs font-semibold text-[#57534E]">
                      单买合计：
                      <strong className="ml-1 text-sm font-extrabold text-[#1C1917]">
                        {fmt(classicEval.cashTotalJpy)}
                      </strong>
                    </span>
                  </div>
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
            </>
          )}
        </div>

        {/* RIGHT COLUMN: Real-Time Verdict & Ranked Pass Recommendations (5 cols) */}
        <div id="trip-verdict" className="min-w-0 scroll-mt-44 space-y-4 lg:col-span-5">
          <section className="overflow-hidden rounded-2xl border border-[#E7E5E0] bg-white shadow-[0_6px_24px_-10px_rgba(27,54,93,0.16)]">
            <div className="bg-[#1B365D] px-5 py-4 text-white">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/80">
                  <Calculator className="h-4 w-4" />
                  {isSingleAdult
                    ? `单人比价（${activeDays} 日行程）`
                    : `同行比价（${headcountLabel} · ${activeDays} 日）`}
                </span>
                {bestSavesMoney && (
                  <span className="rounded-full bg-emerald-400 px-2.5 py-0.5 text-[11px] font-extrabold text-[#1C1917]">
                    预计省 {savePercent}%
                  </span>
                )}
              </div>

              {isStationsMode && stationLegs.length > 0 && (
                <p className="mt-2 text-xs leading-relaxed text-white/80">
                  {estimatedLegCount > 0 && '含 ' + estimatedLegCount + ' 段里程估价，可在行程里修改。'}
                  {usesEstimatedFare && bestSavesMoney && bestGroupTotals &&
                    <span className="block text-amber-200">若用券覆盖的路段实际单买合计比估价低 {fmt(bestGroupTotals.savingJpy)}，两种方案就会持平。</span>}
                  按出行日估算，小时券以首次启用时间为准。请核对席别和乘车资格。
                </p>
              )}
              {activeLegCount === 0 ? (
                <div className="mt-3 text-sm text-white/80">
                  {isStationsMode
                    ? '添加至少两个地点，即可比较单买、通票和组合方案。'
                    : '添加路线即可查看比价。'}
                </div>
              ) : bestSavesMoney && bestPlan && bestGroupTotals ? (
                <div className="mt-3">
                  <div className="text-xs text-white/75">推荐方案</div>
                  <div className="mt-1 text-lg font-extrabold leading-snug">
                    {bestPlan.passes.map((p) => p.name).join(' + ')}
                  </div>
                  {getActivationWindows(bestPlan).length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {getActivationWindows(bestPlan).map((win) => (
                        <span
                          key={win.passId}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-400/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-200 ring-1 ring-inset ring-emerald-300/30"
                        >
                          <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                          {bestPlan.passes.length > 1
                            ? `${win.passName.replace(/（.*?）/g, '')}：${win.label}`
                            : `${win.variantLabel} · ${win.label}`}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-white/10 px-3.5 py-2.5">
                    <div>
                      <div className="text-[11px] text-white/70">
                        {isSingleAdult
                          ? '使用方案总支出（含补票/未覆盖段）'
                          : `${headcountLabel}方案总支出（儿童按半价/官方儿童价）`}
                      </div>
                      <div className="text-2xl font-extrabold">
                        {fmt(bestGroupTotals.totalCostJpy)}
                      </div>
                      <div className="text-[11px] text-white/70">
                        {fmtSub(bestGroupTotals.totalCostJpy)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-emerald-300">
                        对比全单买 {fmt(groupCashTotalJpy)}
                      </div>
                      <div className="text-xl font-extrabold text-emerald-300">
                        省 {fmt(bestGroupTotals.savingJpy)}
                      </div>
                    </div>
                  </div>
                  {bestPlanPerks.items.length > 0 && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-xl bg-amber-400/18 px-3 py-2 text-[11px] text-amber-100 ring-1 ring-inset ring-amber-300/30">
                      <Gift className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                      <div className="leading-snug">
                        <strong className="font-bold text-amber-200">
                          附带非车票景点/体验福利：
                        </strong>
                        {bestPlanPerks.items.map((x) => x.badgeText).join('；')}
                        （未计入上方纯交通差额，实玩再多省约{' '}
                        {fmt(scaleCashJpy(bestPlanPerks.totalBonusJpy))}）
                      </div>
                    </div>
                  )}

                  <div className="mt-3.5 flex flex-wrap gap-2">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() =>
                        isStationsMode
                          ? onViewTripPlanOnMap(bestPlan.passes.map((p) => p.id))
                          : onViewPlanOnMap(bestPlan.passes.map((p) => p.id))
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#1B365D] shadow-sm transition hover:bg-[#FAF9F6]"
                    >
                      <MapIcon className="h-4 w-4" />
                      {isStationsMode
                        ? '在地图叠加行程与推荐通票'
                        : '在地图上查看推荐覆盖'}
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
                    建议单独购票
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-white/80">
                    当前行程单买合计约{' '}
                    <strong>{fmt(groupCashTotalJpy)}</strong>
                    ，暂未匹配到更省的票种。
                  </p>
                </div>
              )}
            </div>

            {/* Honest National JR Pass Anti-Ripoff Benchmark (scaled to active headcount) */}
            {activeEval.nationalJrBenchmark && activeLegCount > 0 && (() => {
              const natScaled = scalePlanForGroup(activeEval.nationalJrBenchmark);
              return (
                <div className="border-t border-[#F1EFEA] bg-[#FAF9F6] px-5 py-3">
                  <div className="flex items-start gap-2 text-xs">
                    {natScaled.savingJpy > 0 ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C9402C]" />
                    )}
                    <div className="leading-relaxed text-[#44403C]">
                      <strong className="font-bold text-[#1C1917]">
                        全国版 JR Pass 对比（{headcountLabel}）：
                      </strong>
                      {natScaled.savingJpy > 0 ? (
                        <span className="text-emerald-700">
                          买全国 JR Pass 可回本并省{' '}
                          <strong>{fmt(natScaled.savingJpy)}</strong>
                          （仍建议对照下方区域通票看是否更省）。
                        </span>
                      ) : (
                        <span className="text-[#C9402C]">
                          本行程买全国版 JR Pass（起步 ¥50,000/成人）将
                          <strong>
                            多花 {fmt(Math.abs(natScaled.savingJpy))}
                          </strong>
                          。
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </section>

          {/* 2026 Official Booking & Seat Reservation Direct Guide for Recommended Plan */}
          {bestSavesMoney && bestPlan && activeLegCount > 0 && (
            <section className="rounded-2xl border border-[#1B365D]/20 bg-white p-5 shadow-[0_2px_10px_-4px_rgba(27,54,93,0.08)]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-[#1B365D]">
                  <BookmarkCheck className="h-4 w-4 text-[#C9402C]" />
                  推荐方案 2026 购票与指定席预约直达
                </h3>
                <span className="text-[10.5px] font-semibold text-[#78716C]">
                  官方入口 · 防踩坑
                </span>
              </div>
              <div className="mt-3 space-y-3">
                {bestPlan.passes.map((pass) => {
                  const guide = getPassBookingGuide(pass);
                  return (
                    <div
                      key={pass.id}
                      className="rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-xs font-extrabold text-[#1C1917]">
                          {pass.name}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            guide.seatPolicy.level === 'required'
                              ? 'bg-rose-50 text-[#C9402C]'
                              : guide.seatPolicy.level === 'recommended'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {guide.seatPolicy.badge}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {guide.officialLinks.map((lnk) => (
                          <a
                            key={lnk.url}
                            href={lnk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#1B365D]/25 bg-white px-2.5 py-1 text-[11px] font-bold text-[#1B365D] transition hover:bg-[#1B365D] hover:text-white"
                          >
                            {lnk.label}
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ))}
                      </div>

                      <div className="mt-2 space-y-1 text-[11px] leading-relaxed text-[#57534E]">
                        <div>
                          <strong className="text-[#1C1917]">预约窗口：</strong>
                          {guide.seatPolicy.advanceWindow}
                        </div>
                        <div>
                          <strong className="text-[#1C1917]">取票/刷码：</strong>
                          {guide.pickupMethod}
                        </div>
                        {guide.actionTips[0] && (
                          <div className="rounded-lg bg-white/80 px-2.5 py-1.5 text-[10.5px] font-medium text-[#44403C] ring-1 ring-inset ring-[#E7E5E0]">
                            💡 {guide.actionTips[0]}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Top 5 Candidate Plans Breakdown */}
          {activeEval.plans.length > 0 && (
            <section className="rounded-2xl border border-[#E7E5E0] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.05)]">
              <h3 className="text-sm font-bold text-[#1C1917]">
                候选通票 / 组合横向账单（Top {activeEval.plans.length}）
              </h3>
              <div className="mt-3 space-y-2.5">
                {activeEval.plans.map((plan, idx) => {
                  const gp = scalePlanForGroup(plan);
                  const isSaving = gp.savingJpy > 0;
                  const planPerks = getCombinedPlanPerks(
                    plan.passes.map((p) => p.id)
                  );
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
                          {getActivationWindows(plan).length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {getActivationWindows(plan).map((win) => (
                                <span
                                  key={win.passId}
                                  className="inline-flex items-center gap-1 rounded bg-[#1B365D]/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-[#1B365D]"
                                >
                                  <CalendarDays className="h-3 w-3" />
                                  {plan.passes.length > 1
                                    ? `${win.passName.replace(/（.*?）/g, '')}：${win.label}`
                                    : win.label}
                                </span>
                              ))}
                            </div>
                          )}
                          {planPerks.items.length > 0 && (
                            <div className="mt-1.5 inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                              <Gift className="h-3 w-3 shrink-0 text-[#C9402C]" />
                              {planPerks.items[0].badgeText}
                            </div>
                          )}
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                            isSaving
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-[#C9402C]'
                          }`}
                        >
                          {isSaving
                            ? `省 ${fmt(gp.savingJpy)}`
                            : `贵 ${fmt(Math.abs(gp.savingJpy))}`}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#E7E5E0] pt-2 text-[11px] text-[#57534E]">
                        <span>
                          通票 {fmt(gp.passCostJpy)}
                          {gp.surchargeJpy > 0
                            ? ` + 补票 ${fmt(gp.surchargeJpy)}`
                            : ''}
                          {gp.uncoveredCashJpy > 0
                            ? ` + 未覆盖 ${fmt(gp.uncoveredCashJpy)}`
                            : ''}{' '}
                          ={' '}
                          <strong className="text-[#1C1917]">
                            {fmt(gp.totalCostJpy)}
                          </strong>
                        </span>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => togglePinPlan(plan.id)}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                              pinnedPlanIds.includes(plan.id)
                                ? 'bg-[#1B365D] text-white'
                                : 'border border-[#E7E5E0] bg-white text-[#57534E] hover:border-[#1B365D]/40 hover:text-[#1B365D]'
                            }`}
                          >
                            {pinnedPlanIds.includes(plan.id) ? (
                              <>
                                <Check className="h-3 w-3" />
                                对比中
                              </>
                            ) : (
                              <>
                                <Columns3 className="h-3 w-3" />
                                并排对比
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              isStationsMode
                                ? onViewTripPlanOnMap(
                                    plan.passes.map((p) => p.id)
                                  )
                                : onViewPlanOnMap(plan.passes.map((p) => p.id))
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
      </div>

      {/* Full-Width Side-by-Side Plan Comparison Matrix */}
      {activeLegCount > 0 && comparedPlans.length > 0 && (
        <section className="max-w-full overflow-hidden rounded-2xl border border-[#E7E5E0] bg-white p-4 shadow-[0_2px_12px_-4px_rgba(28,25,23,0.06)] sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#1C1917]">
                <Columns3 className="h-4 w-4 text-[#1B365D]" />
                多方案并排对比（全程单买 vs 已选 {comparedPlans.length} 套候选方案）
              </h3>
              <p className="mt-0.5 text-xs text-[#78716C]">
                在右侧「候选通票榜单」点击「并排对比」可自由替换对比列（最多同时对比 3 套方案，全部按 1 位成人实付核算）
              </p>
            </div>
            {isStationsMode && stationLegs.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onExportMarkdown}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E7E5E0] bg-[#FAF9F6] px-3 py-1 text-xs font-bold text-[#44403C] transition hover:border-[#1B365D]/40 hover:text-[#1B365D]"
                >
                  <FileText className="h-3.5 w-3.5" />
                  导出 Markdown 对比表
                </button>
              </div>
            )}
          </div>

          <div className="mt-4 w-full max-w-full overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E5E0] bg-[#FAF9F6]">
                  <th className="sticky left-0 z-10 w-32 bg-[#FAF9F6] px-3 py-2.5 text-[11px] font-bold text-[#78716C] shadow-[2px_0_4px_-2px_rgba(28,25,23,0.08)]">
                    对比维度
                  </th>
                  <th className="px-3 py-2.5 font-extrabold text-[#44403C]">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-[#E7E5E0] px-1.5 py-0.5 text-[10px] font-bold text-[#44403C]">
                        基准
                      </span>
                      全程单买 / IC卡
                    </div>
                  </th>
                  {comparedPlans.map((plan) => {
                    const isTop =
                      bestPlan &&
                      plan.id === bestPlan.id &&
                      plan.savingJpy > 0;
                    return (
                      <th
                        key={plan.id}
                        className={`px-3 py-2.5 align-top ${
                          isTop ? 'bg-emerald-50/60' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1">
                              {isTop && (
                                <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                                  最省钱
                                </span>
                              )}
                              <span className="font-extrabold text-[#1C1917]">
                                {plan.passes.map((p) => p.name).join(' + ')}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[10px] font-medium text-[#78716C]">
                              {plan.variantLabels.join(' ＋ ')}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => togglePinPlan(plan.id)}
                            aria-label="移出对比"
                            title="移出对比"
                            className="rounded p-0.5 text-[#A8A29E] transition hover:bg-white hover:text-[#C9402C]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFEA]">
                <tr>
                  <td className="sticky left-0 z-10 bg-white px-3 py-2.5 font-semibold text-[#57534E] shadow-[2px_0_4px_-2px_rgba(28,25,23,0.08)]">
                    {headcountLabel}总支出
                  </td>
                  <td className="px-3 py-2.5 font-mono text-sm font-extrabold text-[#1C1917]">
                    {fmt(groupCashTotalJpy)}
                    <div className="text-[10px] font-normal text-[#78716C]">
                      {fmtSub(groupCashTotalJpy)}
                    </div>
                  </td>
                  {comparedPlans.map((plan) => {
                    const gp = scalePlanForGroup(plan);
                    const isBest =
                      bestPlan &&
                      plan.id === bestPlan.id &&
                      gp.savingJpy > 0;
                    return (
                      <td
                        key={plan.id}
                        className={`px-3 py-2.5 font-mono text-sm font-extrabold ${
                          isBest
                            ? 'bg-emerald-50/40 text-emerald-800'
                            : 'text-[#1C1917]'
                        }`}
                      >
                        {fmt(gp.totalCostJpy)}
                        <div className="text-[10px] font-normal text-[#78716C]">
                          {fmtSub(gp.totalCostJpy)}
                        </div>
                      </td>
                    );
                  })}
                </tr>

                <tr>
                  <td className="sticky left-0 z-10 bg-white px-3 py-2.5 font-semibold text-[#57534E] shadow-[2px_0_4px_-2px_rgba(28,25,23,0.08)]">
                    对比单买差额
                  </td>
                  <td className="px-3 py-2.5 text-[#78716C]">基准（¥0）</td>
                  {comparedPlans.map((plan) => {
                    const gp = scalePlanForGroup(plan);
                    const isSaving = gp.savingJpy > 0;
                    const pct =
                      groupCashTotalJpy > 0
                        ? Math.round(
                            (Math.abs(gp.savingJpy) / groupCashTotalJpy) * 100
                          )
                        : 0;
                    return (
                      <td key={plan.id} className="px-3 py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                            isSaving
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-[#C9402C]'
                          }`}
                        >
                          {isSaving
                            ? `立省 ${fmt(gp.savingJpy)}（-${pct}%）`
                            : `倒贵 ${fmt(Math.abs(gp.savingJpy))}`}
                        </span>
                      </td>
                    );
                  })}
                </tr>

                <tr>
                  <td className="sticky left-0 z-10 bg-white px-3 py-2.5 font-semibold text-[#57534E] shadow-[2px_0_4px_-2px_rgba(28,25,23,0.08)]">
                    建议启用窗口
                  </td>
                  <td className="px-3 py-2.5 text-[#78716C]">
                    随刷随走 · 无需换票
                  </td>
                  {comparedPlans.map((plan) => {
                    const wins = getActivationWindows(plan);
                    return (
                      <td key={plan.id} className="px-3 py-2.5">
                        {wins.length > 0 ? (
                          <div className="flex flex-col gap-1">
                            {wins.map((w) => (
                              <span
                                key={w.passId}
                                className="inline-flex w-fit items-center gap-1 rounded bg-[#1B365D]/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-[#1B365D]"
                              >
                                <CalendarDays className="h-3 w-3 shrink-0" />
                                {plan.passes.length > 1
                                  ? `${w.passName.replace(/（.*?）/g, '')}：${w.label}`
                                  : w.label}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[#78716C]">
                            行程期内按规则启用
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>

                <tr>
                  <td className="sticky left-0 z-10 bg-white px-3 py-2.5 font-semibold text-[#57534E] shadow-[2px_0_4px_-2px_rgba(28,25,23,0.08)]">
                    费用明细构成
                  </td>
                  <td className="px-3 py-2.5 text-[#57534E]">
                    全部 {activeLegCount} 段按实单买
                  </td>
                  {comparedPlans.map((plan) => {
                    const gp = scalePlanForGroup(plan);
                    return (
                      <td
                        key={plan.id}
                        className="px-3 py-2.5 text-[11px] leading-relaxed text-[#57534E]"
                      >
                        <div>通票面值：{fmt(gp.passCostJpy)}</div>
                        {gp.surchargeJpy > 0 && (
                          <div className="text-amber-800">
                            特急补票：{fmt(gp.surchargeJpy)}
                          </div>
                        )}
                        {gp.uncoveredCashJpy > 0 && (
                          <div>未覆盖段：{fmt(gp.uncoveredCashJpy)}</div>
                        )}
                      </td>
                    );
                  })}
                </tr>

                <tr>
                  <td className="sticky left-0 z-10 bg-white px-3 py-2.5 font-semibold text-[#57534E] shadow-[2px_0_4px_-2px_rgba(28,25,23,0.08)]">
                    行程覆盖率
                  </td>
                  <td className="px-3 py-2.5 text-[#78716C]">—</td>
                  {comparedPlans.map((plan) => {
                    const covCount =
                      'coveredLegCount' in plan
                        ? plan.coveredLegCount
                        : activeLegCount;
                    const totCount =
                      'totalLegCount' in plan
                        ? plan.totalLegCount
                        : activeLegCount;
                    const pct =
                      totCount > 0 ? Math.round((covCount / totCount) * 100) : 0;
                    return (
                      <td key={plan.id} className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#EDEAE4]">
                            <div
                              className="h-full rounded-full bg-[#1B365D]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="font-mono text-[11px] font-bold text-[#1C1917]">
                            {covCount}/{totCount} 段（{pct}%）
                          </span>
                        </div>
                      </td>
                    );
                  })}
                </tr>

                <tr>
                  <td className="sticky left-0 z-10 bg-white px-3 py-2.5 font-semibold text-[#57534E] shadow-[2px_0_4px_-2px_rgba(28,25,23,0.08)]">
                    快捷操作
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-[#78716C]">
                    Suica / ICOCA 即可
                  </td>
                  {comparedPlans.map((plan) => (
                    <td key={plan.id} className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          isStationsMode
                            ? onViewTripPlanOnMap(plan.passes.map((p) => p.id))
                            : onViewPlanOnMap(plan.passes.map((p) => p.id))
                        }
                        className="inline-flex items-center gap-1 rounded-full bg-[#1B365D] px-3 py-1 text-[11px] font-bold text-white transition hover:bg-[#142847]"
                      >
                        <MapIcon className="h-3 w-3" />
                        在地图画线对比
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}
    </motion.div>
  );
}
