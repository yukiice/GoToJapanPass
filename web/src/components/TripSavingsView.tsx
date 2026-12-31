import { TripComposer } from './TripComposer';
import { TripBudget, PerkBudget } from './TripBudget';
import type { TripPreferences } from '../data/trip-preferences';
import { dayInfo, readDate, readTime, travelDate } from '../data/trip-calendar';
import { TripDrafts } from './TripDrafts';
import { SOLO, travelersLabel, type Travelers } from '../data/travelers';
import { looksLikeItinerary, preserveTripRows } from '../utils/itinerary-input';
import { findPlaces, parseRoute, shortName, type RouteQuery } from '../data/place-search';
import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ClipboardList,
  Undo2,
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
} from 'lucide-react';
import { formatCny, formatJpy } from '../data';
import {
  LEG_BY_ID,
  TRIP_LEGS_CATALOG,
  TRIP_TEMPLATES,
  convertClassicLegsToStops,
  evaluateTripSavings,
  classicRideFare,
  type SelectedTripLeg,
} from '../data/trip-planner';
import { MAP_STATIONS, STATION_BY_ID } from '../data/map-topology';
import {
  MAP_STOP_PRESETS,
  childFare,
  groupLegFare,
  needsFare,
  formatDurationZh,
  type CustomTripEvaluation,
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
  onImport: (text: string, afterImport: () => void) => void;
  currency: 'JPY' | 'CNY';
  cnyRate: number;
  fxUpdatedLabel?: string;
  isRefreshingFx?: boolean;
  onRefreshFxRate: () => void;
  tripStops: TripStop[];
  tripDays: number;
  evaluation: CustomTripEvaluation;
  onPreferences: (value: TripPreferences) => void;
  onStartDate: (date?: string) => void;
  onRideTime: (index: number, time?: string) => void;
  onTravelersChange: (next: Travelers) => void;
  savedDrafts: SavedTripDraft[];
  onSaveDraft: (customName?: string) => boolean;
  onLoadDraft: (draft: SavedTripDraft) => void;
  onDeleteDraft: (draftId: string) => boolean;
  onAddTripStop: (stationId: string, day?: number) => void;
  onRemoveTripStopAt: (index: number) => void;
  onUpdateTripStopDay: (index: number, day: number) => void;
  onMoveTripStop: (index: number, delta: -1 | 1) => void;
  onSetLegFareOverride: (legId: string, jpy: number | null) => void;
  onResetAllFareOverrides: () => void;
  onClearTripStops: () => void;
  onSetTripStops: (stops: TripStop[], days?: number) => void;
  onUndoTrip?: () => void;
  onSetTripDays: (days: number) => void;
  onShareTrip: (explicitPassIds?: string[]) => void;
  onExportMarkdown: () => void;
  onPrintItinerary: () => void;
  onViewPlanOnMap: (passIds: string[]) => void;
  onViewTripPlanOnMap: (passIds: string[]) => void;
  onInspectPass: (pass: PassItem) => void;
  onComparePasses: (passIds: string[]) => void;
}

const QUICK_DAYS = [1, 2, 3, 5, 7, 14];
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
  evaluation: stationEval,
  onPreferences, onStartDate, onRideTime,
  onTravelersChange,
  savedDrafts,
  onSaveDraft,
  onLoadDraft,
  onDeleteDraft,
  onPreviewRoute,
  onImport,
  onAddTripStop,
  onRemoveTripStopAt,
  onUpdateTripStopDay,
  onMoveTripStop,
  onSetLegFareOverride,
  onResetAllFareOverrides,
  onClearTripStops,
  onSetTripStops,
  onSetTripDays,
  onUndoTrip,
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
  const { travelers, legs: stationLegs } = stationEval;
  const { adults, children } = travelers;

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
  const bulkInput = looksLikeItinerary(stopQuery);
  const openImport = () => onImport(stopQuery, clearSelection);
  const preview = useMemo(() => parseRoute(stopQuery), [stopQuery]);
  const clearSelection = () => {
    setStopQuery('');
    setActivePresetId('');
    setShowPresets(false);
    setFocusedDay(null);
    setEditingLegId(null);
    setPinnedPlanIds([]);
  };
  const matchedStations = useMemo(() => findPlaces(stopQuery).map(hit => hit.station), [stopQuery]);
  const lastStop = tripStops.at(-1);
  const [appendDay, setAppendDay] = useState<number>();
  useEffect(() => setAppendDay(undefined), [tripStops]);
  const dayToAdd = Math.max(lastStop?.day ?? 1, appendDay ?? 1);
  const addStation = (id: string) => {
    setActivePresetId('');
    setShowPresets(false);
    onAddTripStop(id, dayToAdd);
    setStopQuery('');
  };
  const openPreview = (route: RouteQuery) => {
    onPreviewRoute({ ...route, day: dayToAdd });
    setStopQuery('');
  };
  const firstStop = tripStops[0];
  const date = stationEval.startDate;
  const timeConflict = stationLegs.some((leg, i) => leg.time && stationLegs.slice(0, i).some(prev =>
    prev.day === leg.day && prev.time && prev.time > leg.time!));
  const estimatedLegCount = stationLegs.filter(l => !l.isCustomFare && l.fareSource === 'estimate').length;
  const referenceCount = stationLegs.filter(l => !l.isCustomFare && l.fareSource === 'reference').length;
  const customFareCount = useMemo(
    () => stationLegs.filter((l) => l.isCustomFare).length,
    [stationLegs]
  );

  // Classic 33-leg evaluation
  const classicEval = useMemo(
    () => evaluateTripSavings(selectedLegs, classicDays, travelers, stationEval.preferences.visitor),
    [selectedLegs, classicDays, travelers, stationEval.preferences.visitor]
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

  const isSingleAdult = adults === 1 && children === 0;
  const headcountLabel = isSingleAdult ? '1 人' : travelersLabel(travelers);
  const groupCashTotalJpy = activeEval.cashTotalJpy;
  const pendingFares = isStationsMode ? stationEval.missingFares : 0;
  const missingLeg = stationLegs.find(needsFare);
  const dayShare = (cash: number) => groupCashTotalJpy ? cash / groupCashTotalJpy * 100 : 0;
  const stationBestPlan = stationEval.bestPlan;
  const bestPlan = activeEval.bestPlan;
  const held = isStationsMode && stationEval.preferences.held;
  const usesEstimatedFare = stationLegs.some((leg, i) =>
    !leg.isCustomFare && leg.fareSource === 'estimate' &&
    stationBestPlan && stationBestPlan.legBreakdown[i].status !== 'uncovered');
  const bestSavesMoney = Boolean(bestPlan && bestPlan.savingJpy > 0);
  // Compare the bundle against each constituent on its own, with its own best
  // activation window. The saving vs cash alone can hide a marginal second pass.
  const singleAlternative = isStationsMode && bestPlan?.passes.length === 2
    ? stationEval.singlePlans
      .filter(plan => plan.passes.length === 1 && bestPlan.passes.some(pass => pass.id === plan.id))
      .map(plan => ({ plan, total: plan.totalCostJpy }))
      .sort((a, b) => a.total - b.total)[0]
    : undefined;
  const additionalPass = singleAlternative && bestPlan?.passes.find(pass => pass.id !== singleAlternative.plan.id);
  const savePercent =
    bestSavesMoney && bestPlan && groupCashTotalJpy > 0
      ? Math.round((bestPlan.savingJpy / groupCashTotalJpy) * 100)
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
    setFareDraft(stationLegs.some(l => l.id === legId && needsFare(l)) ? '' : String(currentJpy));
  };

  const validFare = /^\d+$/.test(fareDraft) && Number(fareDraft) <= 500000;
  const commitLegFareDraft = (legId: string) => {
    if (!validFare) return;
    onSetLegFareOverride(legId, Number(fareDraft));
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
          className="sticky top-[calc(var(--header-height,57px)+3px)] z-20 flex w-full items-center justify-between gap-3 rounded-2xl bg-[#1B365D] px-4 py-3 text-left text-white shadow-lg transition hover:bg-[#244774] lg:hidden">
          <span className="min-w-0">
            <span className="block truncate text-xs text-white/80">{tripStops.map(stop => shortName(STATION_BY_ID[stop.stationId])).join(' → ')}</span>
            {bestSavesMoney && bestPlan && <span className="mt-1 block truncate text-xs font-medium">
              {bestPlan.passes.map(pass => pass.name).join(' + ')}
            </span>}
            <span className="mt-1 block text-sm font-bold">
              {pendingFares ? pendingFares + ' 段待补价 · 已知 ' + fmt(groupCashTotalJpy) : held ? '已购通票 · 另付 ' + fmt(bestPlan?.totalCostJpy ?? groupCashTotalJpy) : bestSavesMoney && bestPlan ? '用券 ' + fmt(bestPlan.totalCostJpy) + ' · 单买 ' + fmt(groupCashTotalJpy) : '建议单买 · ' + fmt(groupCashTotalJpy)}
            </span>
          </span>
          <span className="shrink-0 text-right text-xs">
            {bestSavesMoney && bestPlan && <strong className="block text-emerald-200">预计省 {fmt(bestPlan.savingJpy)}</strong>}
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
                onClick={() => onTravelersChange({ ...travelers, adults: adults - 1 })}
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
                onClick={() => onTravelersChange({ ...travelers, adults: adults + 1 })}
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
                onClick={() => onTravelersChange({ ...travelers, children: children - 1 })}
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
                onClick={() => onTravelersChange({ ...travelers, children: children + 1 })}
                aria-label="增加儿童"
                className="rounded p-0.5 text-[#57534E] hover:bg-[#EDEAE4] disabled:opacity-30"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
            {!isSingleAdult && (
              <button
                type="button"
                onClick={() => onTravelersChange(SOLO)}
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
                    bestPlan && bestSavesMoney
                      ? bestPlan.passes.map((p) => p.id)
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

      {!isStationsMode && stationEval.preferences.held && <p className="text-xs text-amber-800">热门干线快算按新购票种比较。切回自由行程可查看已购通票的另付金额。</p>}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols) */}
        <div className="min-w-0 space-y-4 lg:col-span-7">
          {isStationsMode ? (
            <>
              <TripBudget evaluation={stationEval} onChange={onPreferences} fmt={fmt} />
              {missingLeg && <section role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                <strong>{missingLeg.fromName} → {missingLeg.toName} 暂无票价</strong>
                <p className="mt-1 text-xs leading-relaxed">有 {pendingFares} 段交通需自行安排。补齐后再比较全程费用，已另行支付可填 0。车程不含自理段。</p>
                <button type="button" onClick={() => {
                  setEditingLegId(missingLeg.id);
                  setFareDraft('');
                  requestAnimationFrame(() => document.getElementById('leg-fare-input')?.focus());
                }} className="mt-2 rounded-lg bg-[#1B365D] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#264c81]">补填成人票价</button>
              </section>}
              {/* Station Search & Append Picker */}
              <section className="rounded-2xl border border-[#E7E5E0] bg-white p-5 shadow-[0_2px_10px_-4px_rgba(28,25,23,0.05)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#1C1917]">
                      <Search className="h-4 w-4 text-[#1B365D]" />
                      {lastStop ? '下一站去哪里？' : '从哪里出发？'}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#78716C]">
                      {lastStop ? <>从{shortName(STATION_BY_ID[lastStop.stationId])}出发 · <select
                        value={dayToAdd} aria-label="下一站出发日" onChange={e => setAppendDay(Number(e.target.value))}
                        className="rounded-md bg-[#1B365D]/[0.07] px-2 py-1 text-xs font-semibold text-[#1B365D] transition hover:bg-[#1B365D]/15">
                        {Array.from({ length: 22 - lastStop.day }, (_, i) => i + lastStop.day).map(d =>
                          <option key={d} value={d}>第 {d} 天{d > tripDays ? ' · 延长行程' : ''}</option>)}
                      </select></> : '搜索车站或景点，按出行顺序加站。'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <button type="button" onClick={openImport}
                      className="inline-flex items-center gap-1 rounded-full bg-[#1B365D]/[0.07] px-3 py-2 text-xs font-semibold text-[#1B365D] transition hover:bg-[#1B365D]/15">
                      <ClipboardList size={14}/>粘贴行程
                    </button>
                    {onUndoTrip && <button type="button" onClick={() => { clearSelection(); onUndoTrip(); }}
                      className="inline-flex items-center gap-1 rounded-full px-2 py-2 text-xs font-semibold text-[#1B365D] transition hover:bg-stone-100">
                      <Undo2 size={14}/>撤销
                    </button>}
                    {tripStops.length > 0 && (
                      <button type="button" onClick={() => { clearSelection(); onClearTripStops(); }}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-2 text-xs font-semibold text-[#78716C] transition hover:bg-rose-50 hover:text-[#C9402C]">
                        <RotateCcw size={13}/>清空站点
                      </button>
                    )}
                  </div>
                </div>

                <div className="relative mt-3">
                  <div className="flex items-center gap-2 rounded-xl border border-[#DFDDD6] bg-[#FAF9F6] px-3.5 py-2 focus-within:border-[#1B365D] focus-within:bg-white focus-within:ring-4 focus-within:ring-[#1B365D]/10">
                    <Search className="h-4 w-4 shrink-0 text-[#78716C]" />
                    <input
                      type="text"
                      value={stopQuery}
                      onPaste={e => preserveTripRows(e, setStopQuery)}
                      onChange={(e) => setStopQuery(e.target.value)}
                      onKeyDown={event => {
                        if (event.nativeEvent.isComposing) return;
                        if (event.key === 'Escape') setStopQuery('');
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          if (bulkInput) openImport();
                          else if (preview) openPreview(preview);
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

                  {bulkInput && <button type="button" onClick={openImport}
                    className="mt-2 w-full rounded-xl bg-[#1B365D]/5 px-3 py-3 text-left text-sm font-bold text-[#1B365D] transition hover:bg-[#1B365D]/10">
                    按天导入这段行程 →
                  </button>}
                  {!bulkInput && preview && (
                    <button type="button" className="mt-2 w-full rounded-xl bg-[#1B365D]/5 px-3 py-3 text-left text-sm font-bold text-[#1B365D] transition hover:bg-[#1B365D]/10" onClick={() => openPreview(preview)}>
                      查看比价 · {shortName(preview.from)} {preview.roundTrip ? '↔' : '→'} {shortName(preview.to)}
                    </button>
                  )}
                  {stopQuery.trim() && !bulkInput && !preview && !matchedStations.length && (
                    <p className="mt-2 text-xs text-stone-500">没有匹配的站点，请尝试附近车站或分别输入两地。</p>
                  )}
                  {!stopQuery && tripStops.length >= 2 && firstStop.stationId !== lastStop?.stationId && (
                    <button className="mt-2 rounded-full bg-[#1B365D]/5 px-3 py-2 text-xs font-semibold text-[#1B365D] transition hover:bg-[#1B365D]/10" onClick={() => addStation(firstStop.stationId)}>
                      ↩ 添加返程至{shortName(STATION_BY_ID[firstStop.stationId])}
                    </button>
                  )}
                  {!bulkInput && matchedStations.length > 0 && (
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

                <TripComposer current={stationEval} replace={!!tripStops.length} fmt={fmt} apply={(stops, days) => {
                  clearSelection();
                  setActivePresetId('');
                  onSetTripStops(stops, days);
                }}/>
                {/* 1-Click Scenic Multi-Stop Presets */}
                <div className="mt-4 border-t border-[#F1EFEA] pt-3.5">
                  <button type="button" aria-expanded={showPresets} onClick={() => setShowPresets(v => !v)}
                    className="flex w-full items-center gap-2 text-xs font-bold text-stone-600 transition hover:text-[#1B365D]">
                    <Sparkles className="h-4 w-4 text-[#C9402C]" />
                    参考行程
                    <span className="ml-auto font-medium">{showPresets ? '收起 ↑' : '全部 ' + MAP_STOP_PRESETS.length + ' 条 ↓'}</span>
                  </button>
                  {showPresets && tripStops.length > 0 && <p className="mt-2 text-xs text-amber-800">套用模板将替换当前行程，本次打开期间可撤销。</p>}
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(showPresets ? MAP_STOP_PRESETS : tripStops.length ? [] : MAP_STOP_PRESETS.slice(0, 3)).map((preset) => {
                      const active = activePresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            clearSelection();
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

                <TripDrafts drafts={savedDrafts} fmt={fmt} canSave={tripStops.length > 0}
                  onSave={onSaveDraft} onDelete={onDeleteDraft}
                  onLoad={draft => { clearSelection(); onLoadDraft(draft); }}/>

                {/* Trip Days Selector */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1EFEA] pt-3.5">
                  <span className="text-xs font-semibold text-[#57534E]">
                    行程天数
                  </span>
                  <div className="inline-flex items-center gap-0.5 rounded-full border border-[#E7E5E0] bg-[#FAF9F6] p-0.5">
                    {QUICK_DAYS.map(d => (
                      <button key={d} type="button" disabled={tripStops.some(stop => stop.day > d)}
                        aria-pressed={tripDays === d} onClick={() => onSetTripDays(d)}
                        className={'rounded-full px-2 py-1.5 text-xs font-semibold transition disabled:opacity-35 ' +
                          (tripDays === d ? 'bg-[#1B365D] text-white' : 'text-stone-600 hover:bg-stone-200')}>
                        {d}日
                      </button>
                    ))}
                    <select aria-label="选择行程天数" value={QUICK_DAYS.includes(tripDays) ? '' : tripDays} onChange={e => onSetTripDays(Number(e.target.value))}
                      className="rounded-full bg-white px-2 py-1.5 text-xs font-semibold text-[#1B365D] shadow-sm transition hover:bg-stone-100">
                      <option value="" disabled>更多</option>
                      {Array.from({ length: 21 }, (_, i) => i + 1).map(d => <option key={d} disabled={tripStops.some(stop => stop.day > d)} value={d}>{d} 天</option>)}
                    </select>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
                  <label htmlFor="start-date" className="font-semibold">出发日期（选填）</label>
                  <div className="flex items-center gap-2">
                    <input id="start-date" type="date" min="2000-01-01" max="2099-12-31"
                      value={date ?? ''} onChange={event => onStartDate(readDate(event.target.value))}
                      className="min-w-0 rounded-lg border border-stone-200 bg-[#FAF9F6] px-2 py-1.5 text-[#1B365D]" />
                    {date && <button onClick={() => onStartDate()} className="text-xs hover:underline">清除日期</button>}
                  </div>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-stone-500">
                  {date ? dayInfo(date).label + ' 出发。' : '选日期后可匹配周末票和日本节假日票。'}已收录 2026、2027 年日本假日。
                  填齐相关路段的出发时间后，小时券从首次进站起算。缺少时间时按天估算。
                </p>
                {timeConflict && <p role="alert" className="mt-1 text-xs text-amber-800">同一天的出发时间有倒序，小时券暂按天估算。</p>}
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
                    {!!stationLegs.length && <button type="button" onClick={() => onViewTripPlanOnMap([])}
                      className="inline-flex items-center gap-1 rounded-full bg-[#1B365D] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#274D7F]">
                      <MapIcon size={14}/>分天看地图
                    </button>}
                    {stationEval.totalDurationMinutes > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF9F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#57534E] ring-1 ring-inset ring-[#E7E5E0]">
                        <Clock className="h-3 w-3 text-[#1B365D]" />
                        总车程约 {formatDurationZh(stationEval.totalDurationMinutes)}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-[#57534E]">
                      {pendingFares ? '已知费用' : isSingleAdult ? '单买估算' : '同行单买合计'}
                      <strong className="ml-1 text-sm font-extrabold text-[#1C1917]">
                        {fmt(groupCashTotalJpy)}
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
                        const dayCost = dp.totalCashJpy;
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
                              合计 {fmt(groupCashTotalJpy)}
                            </span>
                          </div>
                          <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#EAE6DE]">
                            {stationEval.dailyPace.map((dp, i) => {
                              const share = dayShare(dp.totalCashJpy);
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
                                  title={`第 ${dp.day} 天：${fmt(dp.totalCashJpy)}（占 ${Math.round(share)}%）`}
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
                              const share = Math.round(dayShare(dp.totalCashJpy));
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
                        stationBestPlan && bestSavesMoney
                          ? stationBestPlan.legBreakdown[idx]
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
                                title="调整日期时会同步相邻站点，保持行程顺序"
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
                                      D{leg.day} {date && dayInfo(travelDate(date, leg.day)!).label}
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                    <label className="inline-flex items-center gap-1">
                                      出发
                                      <input type="time" aria-label={`第 ${idx + 1} 段出发时间`}
                                        className="w-24 min-w-0 rounded-md border border-stone-200 bg-white p-1 text-xs"
                                        value={leg.time ?? ''} onChange={event => onRideTime(idx + 1, readTime(event.target.value))}/>
                                    </label>
                                    {leg.time && <button type="button" onClick={() => onRideTime(idx + 1, undefined)}
                                      className="rounded-full p-1.5 hover:bg-stone-200" aria-label={`清除第 ${idx + 1} 段时间`}><X size={14} /></button>}
                                    </span>
                                    <span className="sr-only">线路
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
                                    {leg.routeSteps.length > 0 && <>· 约 {formatDurationZh(leg.durationMinutes)}（{leg.distanceKm} km）</>}
                                    {needsFare(leg) ? <strong className="text-amber-800">费用待补充</strong> : <>
                                      · {leg.isCustomFare ? '手动价格' : leg.fareSource === 'estimate' ? '里程估价' : leg.fareSource === 'official' ? '官方参考' : '单买参考'}{' '}
                                      <strong
                                        className={
                                          leg.isCustomFare
                                            ? 'text-amber-800'
                                            : 'text-[#1C1917]'
                                        }
                                      >
                                        {!isSingleAdult && '成人 '}{fmt(leg.oneWayJpy)}
                                      </strong>
                                      {children > 0 && (
                                        <span>儿童{leg.isCustomFare || leg.childOneWayJpy === undefined ? '约' : ''} {fmt(childFare(leg))}</span>
                                      )}
                                      {!isSingleAdult && <strong> · 合计 {fmt(groupLegFare(leg, travelers))}</strong>}
                                    </>}
                                    {leg.sourceUrl && <a href={leg.sourceUrl} target="_blank" rel="noreferrer" className="ml-1 underline hover:text-[#C9402C]">{leg.fareSource === 'reference' ? 'Yahoo! 路线参考' : '运营商票价'} · {leg.fareCheckedAt}</a>}
                                    {leg.fareNote && <span className="w-full leading-relaxed text-stone-600">{leg.fareNote}</span>}
                                    {leg.isCustomFare && leg.fareSource !== 'missing' && (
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
                                    {needsFare(leg) ? '补填票价' : leg.isCustomFare ? '已微调' : '微调票价'}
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
                                      ? breakdown.cashJpy > 0 ? `成人已覆盖，儿童另购 ${fmt(breakdown.cashJpy)}` : `全包（${breakdown.coveredByPassName}）`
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
                                      成人单程票价（JPY）
                                    </label>
                                    <div className="flex items-center gap-1">
                                      <span className="font-mono font-bold text-[#78716C]">
                                        ¥
                                      </span>
                                      <input
                                        type="number"
                                        min={0}
                                        max={500000}
                                        step={1}
                                        inputMode="numeric"
                                        className="w-24 scroll-mt-48 rounded-lg border border-[#D6D3CD] bg-white px-2 py-1 font-mono text-xs font-bold text-[#1C1917] focus:border-[#1B365D] focus:outline-none"
                                        id="leg-fare-input"
                                        aria-label="本段实付单程（JPY）"
                                        aria-invalid={!validFare}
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
                                      />
                                      <button
                                        type="button"
                                        disabled={!validFare}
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
                                  {!!fareDraft && !validFare && <p role="alert" className="mt-2 text-[#AD3322]">请填写 0 至 500,000 之间的整数日元金额。</p>}
                                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                    {leg.fareSource !== 'missing' && <>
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
                                    </>}
                                    {leg.isCustomFare && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onSetLegFareOverride(leg.id, null);
                                          setEditingLegId(null);
                                        }}
                                        className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-[#C9402C] transition hover:bg-rose-100"
                                      >
                                        {leg.fareSource === 'missing' ? '撤回补价' : '恢复原估 ' + fmt(leg.estimatedOneWayJpy)}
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
                      按{travelersLabel(travelers)}实时估算，也可在下方自由增减你的路线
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
                        {fmt(groupCashTotalJpy)}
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
                        const subtotal = classicRideFare(leg, travelers) * sel.count;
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
                                单次 {fmt(classicRideFare(leg, travelers))} × {sel.count}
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
                            {leg.modeLabel} · 单次约 {fmt(classicRideFare(leg, travelers))}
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
          {isStationsMode && <PerkBudget evaluation={stationEval} onChange={onPreferences} fmt={fmt} />}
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
                  {referenceCount > 0 && `含 ${referenceCount} 段参考价，实际票价随班次和席别变化。`}
                  {usesEstimatedFare && bestSavesMoney && bestPlan && (
                    <span className="block text-amber-200">若用券覆盖段的单买合计下调 {fmt(bestPlan.savingJpy)}，用券和单买就会持平。</span>
                  )}
                  小时券按首次进站起算，时间不全时按天估算。请核对席别和乘车资格。
                </p>
              )}
              {children > 0 && activeLegCount > 0 && (
                <p className="mt-2 text-xs text-white/80">儿童优先按公布票价计算，缺少儿童价或手动改价时按成人半价估算。</p>
              )}
              {pendingFares ? (
                <p className="mt-3 text-sm font-semibold text-amber-200">已知费用 {fmt(groupCashTotalJpy)}，请先补齐 {pendingFares} 段自理交通的票价。</p>
              ) : activeLegCount === 0 ? (
                <div className="mt-3 text-sm text-white/80">
                  {isStationsMode
                    ? '添加至少两个地点，即可比较单买、通票和组合方案。'
                    : '添加路线即可查看比价。'}
                </div>
              ) : bestSavesMoney && bestPlan ? (
                <div className="mt-3">
                  <div className="text-xs text-white/75">{held ? '已购通票 · 仅计算另付费用' : '推荐方案'}</div>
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
                        {held ? '全程另付（补票和未覆盖路段）' : isSingleAdult
                          ? '使用方案总支出（含补票/未覆盖段）'
                          : `${headcountLabel}方案总支出（含补票和另购车票）`}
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
                        对比全单买 {fmt(groupCashTotalJpy)}
                      </div>
                      <div className="text-xl font-extrabold text-emerald-300">
                        省 {fmt(bestPlan.savingJpy)}
                      </div>
                    </div>
                  </div>
                  {singleAlternative && additionalPass && (
                    <p className="mt-2 rounded-xl bg-white/10 px-3 py-2 text-xs leading-relaxed text-white/90">
                      只买{singleAlternative.plan.passes[0].name}，其余单买共 {fmt(singleAlternative.total)}。
                      {singleAlternative.total > bestPlan.totalCostJpy
                        ? <>加购{additionalPass.name.split('（')[0]}后，<strong className="text-emerald-200">再省 {fmt(singleAlternative.total - bestPlan.totalCostJpy)}</strong>。若减少乘车次数，请重新比价。</>
                        : '按当前人数，单券方案更合适或价格持平。'}
                    </p>
                  )}
                  {children > 0 && bestPlan.passes.some(pass => pass.id === 'okinawa-shuttle-two') && (
                    <p className="mt-2 text-xs text-white/80">巴士两次券按每位成人独立使用计算，儿童普通票已计入总额。</p>
                  )}
                  {bestPlanPerks.items.length > 0 && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-xl bg-amber-400/18 px-3 py-2 text-[11px] text-amber-100 ring-1 ring-inset ring-amber-300/30">
                      <Gift className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                      <div className="leading-snug">
                        <strong className="font-bold text-amber-200">
                          景点及体验优惠
                        </strong>
                        {bestPlanPerks.items.map((x) => x.badgeText).join('；')}
                        <p className="mt-1">交通差额未计景点优惠。请按实际游玩项目单独核算。</p>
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
                    {held ? '已购通票未抵扣本次行程' : '建议单独购票'}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-white/80">
                    当前行程单买合计约{' '}
                    <strong>{fmt(groupCashTotalJpy)}</strong>
                    {held ? '，请核对启用日期及适用区间。' : '，暂未匹配到更省的票种。'}
                  </p>
                </div>
              )}
            </div>

            {/* Honest National JR Pass Anti-Ripoff Benchmark (scaled to active headcount) */}
            {activeEval.nationalJrBenchmark && activeLegCount > 0 && (() => {
              const nationalPlan = activeEval.nationalJrBenchmark;
              return (
                <div className="border-t border-[#F1EFEA] bg-[#FAF9F6] px-5 py-3">
                  <div className="flex items-start gap-2 text-xs">
                    {nationalPlan.savingJpy > 0 ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C9402C]" />
                    )}
                    <div className="leading-relaxed text-[#44403C]">
                      <strong className="font-bold text-[#1C1917]">
                        全国版 JR Pass 对比（{headcountLabel}）：
                      </strong>
                      {nationalPlan.savingJpy > 0 ? (
                        <span className="text-emerald-700">
                          买全国 JR Pass 可回本并省{' '}
                          <strong>{fmt(nationalPlan.savingJpy)}</strong>
                          （仍建议对照下方区域通票看是否更省）。
                        </span>
                      ) : (
                        <span className="text-[#C9402C]">
                          本行程买全国版 JR Pass（起步 ¥50,000/成人）将
                          <strong>
                            多花 {fmt(Math.abs(nationalPlan.savingJpy))}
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
                  const isSaving = plan.savingJpy > 0;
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
                          ={' '}
                          <strong className="text-[#1C1917]">
                            {fmt(plan.totalCostJpy)}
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
                在右侧「候选通票榜单」点击「并排对比」可自由替换对比列（最多同时对比 3 套方案，按{travelersLabel(travelers)}核算）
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
                    const isBest =
                      bestPlan &&
                      plan.id === bestPlan.id &&
                      plan.savingJpy > 0;
                    return (
                      <td
                        key={plan.id}
                        className={`px-3 py-2.5 font-mono text-sm font-extrabold ${
                          isBest
                            ? 'bg-emerald-50/40 text-emerald-800'
                            : 'text-[#1C1917]'
                        }`}
                      >
                        {fmt(plan.totalCostJpy)}
                        <div className="text-[10px] font-normal text-[#78716C]">
                          {fmtSub(plan.totalCostJpy)}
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
                    const isSaving = plan.savingJpy > 0;
                    const pct =
                      groupCashTotalJpy > 0
                        ? Math.round(
                            (Math.abs(plan.savingJpy) / groupCashTotalJpy) * 100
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
                            ? `立省 ${fmt(plan.savingJpy)}（-${pct}%）`
                            : `倒贵 ${fmt(Math.abs(plan.savingJpy))}`}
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
                    return (
                      <td
                        key={plan.id}
                        className="px-3 py-2.5 text-[11px] leading-relaxed text-[#57534E]"
                      >
                        <div>通票面值：{fmt(plan.passCostJpy)}</div>
                        {plan.surchargeJpy > 0 && (
                          <div className="text-amber-800">
                            特急补票：{fmt(plan.surchargeJpy)}
                          </div>
                        )}
                        {plan.uncoveredCashJpy > 0 && (
                          <div>未覆盖段：{fmt(plan.uncoveredCashJpy)}</div>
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
