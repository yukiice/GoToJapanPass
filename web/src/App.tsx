import { eligibleFor, readPreferences } from './data/trip-preferences';
import { VisitorFilter } from './components/VisitorFilter';
import { FavoritesMenu, FavoritesProvider } from './components/Favorites';
import { looksLikeItinerary, preserveTripRows } from './utils/itinerary-input';
import { SOLO } from './data/travelers';
import { editStopOrder, moveStopDay, type TripState } from './utils/trip-edit';
import { AccessOptions } from './components/AccessOptions';
import { getPassesCoveringStation } from './data/pass-map-coverage';
import { exactPlace, shortName, matchesSearch, parseRoute, type RouteQuery } from './data/place-search';
import { RoutePreview } from './components/RoutePreview';
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  X,
  SlidersHorizontal,
  LayoutGrid,
  TableProperties,
  Scale,
  RotateCcw,
  ArrowUpDown,
  Sparkles,
  Compass,
  ChevronRight,
  TrainFront,
  Check,
  ArrowUp,
  MapPin,
  Building2,
  Map as MapIcon,
  Calculator,
  Ticket,
  WifiOff,
  RefreshCw,
} from 'lucide-react';
import {
  ALL_PASSES,
  TRAVEL_SCENARIOS,
  formatCny,
  formatJpy,
  getKeywordSuggestions,
  getMinAdultPrice,
  getMinDailyPrice,
  matchesScenario,
  type TravelScenario,
} from './data';
import {
  CATEGORY_LABELS,
  REGION_LABELS,
  type PassCategory,
  type PassItem,
  type RegionId,
} from './types/pass';
import { PassCard } from './components/PassCard';
import { HighlightText } from './components/HighlightText';
import { Toast, type ToastMessage } from './components/Toast';
import { HomeMapView, type MapPanelContext } from './components/HomeMapView';
import { STATION_BY_ID } from './data/map-topology';
import {
  buildLegsFromStopSequence,
  evaluateCustomStationTrip,
  routeStopIds,
  type TripStop,
} from './data/station-trip-engine';
import {
  buildShareTripUrl,
  consumeShareParams,
  DRAFTS_STORAGE_KEY,
  DRAFT_LIMIT,
  loadPersistedTripState,
  loadSavedDrafts,
  parseShareStateFromUrl,
  savePersistedTripState,
  saveSavedDrafts,
  type SavedTripDraft,
} from './utils/trip-storage';
import { getPassPerks } from './data/pass-perks';
import { buildItineraryMarkdown } from './utils/trip-export';
import { PrintableTripSheet } from './components/PrintableTripSheet';

// Lazy-load secondary heavy views & modals to speed up initial map first-paint
const ItineraryImport = lazy(() =>
  import('./components/ItineraryImport').then(m => ({ default: m.ItineraryImport }))
);
const PassTable = lazy(() =>
  import('./components/PassTable').then((m) => ({ default: m.PassTable }))
);
const PassDetailDrawer = lazy(() =>
  import('./components/PassDetailDrawer').then((m) => ({
    default: m.PassDetailDrawer,
  }))
);
const CompareModal = lazy(() =>
  import('./components/CompareModal').then((m) => ({ default: m.CompareModal }))
);
const TripSavingsView = lazy(() =>
  import('./components/TripSavingsView').then((m) => ({
    default: m.TripSavingsView,
  }))
);

type MainTab = 'map' | 'passes' | 'planner';
type SortOption = 'popular' | 'price_asc' | 'price_desc' | 'daily_asc';
type PassListMode = 'grid' | 'table';
type CurrencyMode = 'JPY' | 'CNY';

const REGION_ORDER: RegionId[] = [
  'nationwide',
  'kanto',
  'kansai',
  'chubu',
  'hokkaido',
  'tohoku',
  'chugoku',
  'shikoku',
  'kyushu',
  'okinawa',
];

const CATEGORY_ORDER: PassCategory[] = [
  'jr_national',
  'jr_regional',
  'multi_operator',
  'private_rail',
  'subway',
  'airport',
  'bus_ferry',
];

export default function App() {
  // 顶层主 Tab：默认主页 = 地图找券（搜索 + 地图）；Tab B = 全部通票；Tab C = 省钱算账
  const [preview, setPreview] = useState<RouteQuery | undefined>();
  const [pendingImport, setPendingImport] = useState<{ text: string; afterImport?: () => void }>();
  const openImport = useCallback((text: string, afterImport?: () => void) => {
    setPendingImport({ text: text.replace(/[;；]/g, '\n'), afterImport });
  }, []);
  const [mainTab, setMainTab] = useState<MainTab>('map');

  // Hydrate initial state from shared URL first, then localStorage
  const initialHydration = useMemo(() => {
    const fromUrl = parseShareStateFromUrl();
    const stored = loadPersistedTripState();
    const localTrip: TripState = {
      preferences: stored?.preferences,
      startDate: stored?.startDate,
      stops: stored?.stops ?? [],
      tripDays: stored?.tripDays ?? 5,
      fareOverrides: stored?.fareOverrides ?? {},
      travelers: stored?.travelers ?? SOLO,
    };
    const sharedTrip = fromUrl?.stops.length ? fromUrl : null;
    return {
      localTrip,
      sharedTrip,
      passIds: fromUrl?.passIds ?? [],
      currency: stored?.currency,
      cnyRate: stored?.cnyRate,
    };
  }, []);

  // Home Map state (default clean map unless opened via a shared trip URL)
  const [mapPassIds, setMapPassIds] = useState<string[]>(initialHydration.passIds);
  const [mapPanelContext, setMapPanelContext] = useState<MapPanelContext>(
    initialHydration.sharedTrip
      ? { kind: 'trip' }
      : initialHydration.passIds.length > 0
        ? {
            kind: 'passes',
            title: '分享的通票方案',
            passIds: initialHydration.passIds,
          }
        : { kind: 'none' }
  );

  // Shared multi-day itinerary state (auto-persisted & synced with Tab 3)
  const [{ current, past }, setEditor] = useState<{ current: TripState; past: TripState[] }>(() => {
    const { sharedTrip, localTrip } = initialHydration;
    if (!sharedTrip) return { current: localTrip, past: [] };
    const { stops, tripDays, fareOverrides, travelers } = sharedTrip;
    return {
      current: { preferences: sharedTrip.preferences, startDate: sharedTrip.startDate, stops, tripDays, fareOverrides, travelers },
      past: localTrip.stops.length ? [localTrip] : [],
    };
  });
  const { preferences, startDate, stops: tripStops, tripDays, fareOverrides, travelers } = current;
  const editTrip = useCallback((edit: (trip: TripState) => TripState) => {
    setEditor(state => {
      const next = edit(state.current);
      if (next === state.current) return state;
      return { current: next, past: [...state.past.slice(-19), state.current] };
    });
  }, []);
  const undoTrip = useCallback(() => {
    setEditor(state => state.past.length
      ? { current: state.past[state.past.length - 1], past: state.past.slice(0, -1) }
      : state);
  }, []);
  const [savedDrafts, setSavedDrafts] = useState<SavedTripDraft[]>(() =>
    loadSavedDrafts()
  );

  useEffect(() => {
    const syncDrafts = (event: StorageEvent) => {
      if (event.key === DRAFTS_STORAGE_KEY || event.key === null) setSavedDrafts(loadSavedDrafts());
    };
    window.addEventListener('storage', syncDrafts);
    return () => window.removeEventListener('storage', syncDrafts);
  }, []);

  // Tab B (All Passes) two-stage search & filters
  const [inputValue, setInputValue] = useState('');
  const [committedQuery, setCommittedQuery] = useState('');
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [spotlightIdx, setSpotlightIdx] = useState(-1);

  const [selectedRegion, setSelectedRegion] = useState<RegionId | 'all'>('all');
  const [selectedCategory, setSelectedCategory] = useState<PassCategory | 'all'>('all');
  const [onlyExpressIncluded, setOnlyExpressIncluded] = useState(false);
  const [onlyBudget, setOnlyBudget] = useState(false);
  const [onlyUpdated, setOnlyUpdated] = useState(false);
  const [onlyWithPerks, setOnlyWithPerks] = useState(false);
  const [onlyDigitalQr, setOnlyDigitalQr] = useState(false);
  const [isFilterTrayOpen, setIsFilterTrayOpen] = useState(false);

  const [sortBy, setSortBy] = useState<SortOption>('popular');
  const [passListMode, setPassListMode] = useState<PassListMode>('grid');
  const [currency, setCurrency] = useState<CurrencyMode>(
    initialHydration.currency ?? 'JPY'
  );
  const [cnyRate, setCnyRate] = useState(initialHydration.cnyRate ?? 4.8);
  const [fxUpdatedLabel, setFxUpdatedLabel] = useState<string | undefined>(
    undefined
  );
  const [isRefreshingFx, setIsRefreshingFx] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const headerRef = useRef<HTMLElement>(null);
  const [swUpdateWorker, setSwUpdateWorker] = useState<ServiceWorker | null>(
    null
  );

  const [activePass, setActivePass] = useState<PassItem | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);

  const [showBackToTop, setShowBackToTop] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const pushToast = useCallback(
    (text: string, tone: 'success' | 'info' = 'success') => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), text, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 2200);
    },
    []
  );

  // Auto-persist itinerary, per-leg fare overrides & currency preferences to localStorage
  const pendingShare = useRef(Boolean(initialHydration.sharedTrip));
  const warnedAboutStorage = useRef(false);
  useEffect(() => {
    const saved = savePersistedTripState({ ...current, currency, cnyRate });
    if (saved && pendingShare.current) {
      consumeShareParams();
      pendingShare.current = false;
    }
    if (!saved && !warnedAboutStorage.current) {
      pushToast('浏览器无法保存行程，刷新前请先复制分享链接', 'info');
      warnedAboutStorage.current = true;
    }
  }, [current, currency, cnyRate, pushToast]);

  // Both banners can wrap. Keep sticky content below the actual header.
  useEffect(() => {
    const header = headerRef.current;
    const shell = header?.parentElement;
    if (!header || !shell) return;
    const observer = new ResizeObserver(() => {
      shell.style.setProperty('--header-height', `${header.offsetHeight}px`);
    });
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const goOffline = () => setIsOffline(true);
    const goOnline = () => setIsOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  // Listen for Service Worker update events dispatched from main.tsx
  useEffect(() => {
    const onSwUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<{ worker?: ServiceWorker }>).detail;
      if (detail?.worker) {
        setSwUpdateWorker(detail.worker);
      }
    };
    window.addEventListener('gtjp-sw-update', onSwUpdate);
    return () => window.removeEventListener('gtjp-sw-update', onSwUpdate);
  }, []);

  const handleApplySwUpdate = useCallback(() => {
    if (!swUpdateWorker) return;
    if ('serviceWorker' in navigator) {
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloaded) return;
        reloaded = true;
        window.location.reload();
      });
    }
    swUpdateWorker.postMessage({ type: 'SKIP_WAITING' });
    setSwUpdateWorker(null);
  }, [swUpdateWorker]);

  const handleRefreshFxRate = useCallback(async () => {
    if (isRefreshingFx) return;
    setIsRefreshingFx(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/JPY', {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('FX HTTP error');
      const data = (await res.json()) as {
        rates?: { CNY?: number };
      };
      const per100 = Number(data?.rates?.CNY) * 100;
      if (Number.isFinite(per100) && per100 > 2 && per100 < 10) {
        const rounded = Math.round(per100 * 100) / 100;
        setCnyRate(rounded);
        setFxUpdatedLabel('今日实时');
        pushToast(`已同步实时参考汇率：100 JPY ≈ ¥${rounded.toFixed(2)} RMB`, 'success');
      } else {
        throw new Error('Invalid FX range');
      }
    } catch {
      pushToast('离线或汇率接口超时，继续使用当前本地参考汇率', 'info');
    } finally {
      window.clearTimeout(timer);
      setIsRefreshingFx(false);
    }
  }, [isRefreshingFx, pushToast]);

  const handleAddTripStop = useCallback((stationId: string, requestedDay?: number) => {
    const st = STATION_BY_ID[stationId];
    if (!st) return;
    const last = tripStops.at(-1);
    if (last?.stationId === stationId) {
      pushToast('上一站已是该站点，请换选下一目的地', 'info');
      return;
    }
    const day = Math.min(21, Math.max(last?.day ?? 1, requestedDay ?? 1));
    const added = last ? routeStopIds(last.stationId, stationId).slice(1) : [stationId];
    editTrip(trip => ({
      ...trip, tripDays: Math.max(trip.tripDays, day), stops: [...trip.stops, ...added.map(id => ({ stationId: id, day }))],
    }));
    if (last && buildLegsFromStopSequence([last.stationId, ...added]).some(l => !l.routeSteps.length)) {
      pushToast('缺少衔接交通数据，请在省钱算账中补填票价', 'info');
      return;
    }
    pushToast(added.length > 1
      ? `已加入第 ${day} 天，经${added.slice(0, -1).map(id => shortName(STATION_BY_ID[id])).join('、')}换乘至${shortName(st)}`
      : `已加入第 ${day} 天（第 ${tripStops.length + 1} 站）：${shortName(st)}`);
  }, [tripStops, editTrip, pushToast]);

  const handleRemoveTripStopAt = useCallback((index: number) => {
    editTrip(trip => editStopOrder(trip, index, 0));
  }, [editTrip]);

  const handleUpdateTripStopDay = useCallback((index: number, day: number) => {
    const needsAdjustment = tripStops.some((stop, i) => i < index ? stop.day > day : i > index && stop.day < day);
    editTrip(trip => moveStopDay(trip, index, day));
    if (needsAdjustment) pushToast('已同步调整相邻站点日期，可撤销', 'info');
  }, [editTrip, tripStops, pushToast]);

  const handleMoveTripStop = useCallback((index: number, delta: -1 | 1) => {
    editTrip(trip => editStopOrder(trip, index, delta));
  }, [editTrip]);

  const handleClearTripStops = useCallback(() => {
    editTrip(trip => ({ ...trip, stops: [], fareOverrides: {} }));
    pushToast('已清空行程，可撤销恢复', 'info');
  }, [editTrip, pushToast]);

  const handleSetTripStops = useCallback((stops: TripStop[], days?: number, append = false) => {
    editTrip(trip => ({
      ...trip,
      stops: append ? [...trip.stops, ...stops] : stops,
      tripDays: days === undefined ? trip.tripDays : append ? Math.max(days, trip.tripDays) : days,
      fareOverrides: append ? trip.fareOverrides : {},
    }));
  }, [editTrip]);

  const setTripDays = useCallback((days: number) => {
    editTrip(trip => trip.tripDays === days || trip.stops.some(s => s.day > days)
      ? trip : { ...trip, tripDays: days });
  }, [editTrip]);

  const handleSetLegFareOverride = useCallback((legId: string, jpy: number | null) => {
    editTrip(trip => {
      const next = { ...trip.fareOverrides };
      if (jpy === null) delete next[legId];
      else next[legId] = Math.max(0, Math.round(jpy));
      return { ...trip, fareOverrides: next };
    });
    pushToast(jpy === null ? '已恢复该段参考价' : `已将该段票价微调为 ${formatJpy(jpy)}，全部通票已实时重算`);
  }, [editTrip, pushToast]);

  const handleResetAllFareOverrides = useCallback(() => {
    editTrip(trip => ({ ...trip, fareOverrides: {} }));
    pushToast('已恢复全部路段默认参考票价', 'info');
  }, [editTrip, pushToast]);

  const handleSaveTripDraft = useCallback(
    (customName?: string) => {
      if (!tripStops.length || savedDrafts.length >= DRAFT_LIMIT) return false;
      const firstSt = STATION_BY_ID[tripStops[0].stationId];
      const lastSt = STATION_BY_ID[tripStops[tripStops.length - 1].stationId];
      const firstName = firstSt
        ? firstSt.name.replace(/（.*?）/g, '').trim()
        : '行程';
      const lastName = lastSt
        ? lastSt.name.replace(/（.*?）/g, '').trim()
        : '';
      const defaultName =
        customName?.trim() ||
        `${firstName}${lastName && lastName !== firstName ? `→${lastName}` : ''} ${tripDays}日`;

      const draft: SavedTripDraft = {
        id: `draft-${Date.now()}`,
        name: defaultName,
        preferences, startDate,
        stops: tripStops.map((s) => ({ ...s })),
        tripDays,
        travelers,
        fareOverrides: { ...fareOverrides },
        updatedAt: Date.now(),
      };
      const next = [draft, ...savedDrafts];
      if (!saveSavedDrafts(next)) {
        pushToast('草稿未保存，请检查浏览器存储权限或复制分享链接', 'info');
        return false;
      }
      setSavedDrafts(next);
      pushToast(`已保存到草稿箱「${defaultName}」`, 'success');
      return true;
    },
    [preferences, startDate, tripStops, tripDays, fareOverrides, travelers, savedDrafts, pushToast]
  );

  const handleLoadTripDraft = useCallback(
    (draft: SavedTripDraft) => {
      editTrip(() => ({ preferences: draft.preferences, startDate: draft.startDate, travelers: draft.travelers, stops: draft.stops, tripDays: draft.tripDays, fareOverrides: draft.fareOverrides }));
      pushToast(`已切换至草稿方案：「${draft.name}」`, 'success');
    },
    [editTrip, pushToast]
  );

  const handleDeleteTripDraft = useCallback(
    (draftId: string) => {
      const next = savedDrafts.filter(d => d.id !== draftId);
      if (!saveSavedDrafts(next)) {
        pushToast('删除失败，请检查浏览器存储权限', 'info');
        return false;
      }
      setSavedDrafts(next);
      pushToast('已删除草稿方案', 'info');
      return true;
    },
    [savedDrafts, pushToast]
  );

  const handleShareTrip = useCallback(
    async (explicitPassIds?: string[]) => {
      const url = buildShareTripUrl({
        preferences, startDate,
        stops: tripStops,
        tripDays,
        passIds: explicitPassIds ?? mapPassIds,
        fareOverrides,
        travelers,
      });
      try {
        await navigator.clipboard.writeText(url);
        pushToast('已复制行程分享链接，发给同行伙伴即可同步打开！', 'success');
      } catch {
        window.prompt('请复制行程分享链接', url);
      }
    },
    [preferences, startDate, tripStops, tripDays, mapPassIds, fareOverrides, travelers, pushToast]
  );

  // Shared live evaluation for Markdown export & printable A4 sheet (from any tab)
  const sharedTripEval = useMemo(() => {
    const legs = buildLegsFromStopSequence(tripStops, fareOverrides);
    return evaluateCustomStationTrip(legs, tripDays, travelers, startDate, preferences);
  }, [tripStops, fareOverrides, tripDays, travelers, startDate, preferences]);

  const handleExportMarkdown = useCallback(async () => {
    if (sharedTripEval.legs.length === 0) {
      pushToast('请先添加至少 2 个站点再导出攻略', 'info');
      return;
    }
    const shareUrl = buildShareTripUrl({
      preferences, startDate,
      stops: tripStops,
      tripDays,
      passIds:
        sharedTripEval.bestPlan && sharedTripEval.bestPlan.savingJpy > 0
          ? sharedTripEval.bestPlan.passes.map((p) => p.id)
          : mapPassIds,
      fareOverrides,
      travelers,
    });
    const md = buildItineraryMarkdown({
      stops: tripStops,
      tripDays,
      evaluation: sharedTripEval,
      currency,
      cnyRate,
      shareUrl,
    });
    try {
      await navigator.clipboard.writeText(md);
      pushToast('已复制完整 Markdown 行程省钱攻略，可直接粘贴到笔记或微信！', 'success');
    } catch {
      // Fallback download .md file if clipboard is unavailable
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `GoToJapanPass-${tripDays}日交通攻略.md`;
      a.click();
      URL.revokeObjectURL(blobUrl);
      pushToast('已下载 Markdown 行程省钱攻略文件！', 'success');
    }
  }, [
    sharedTripEval,
    preferences, startDate,
    tripStops,
    tripDays,
    mapPassIds,
    fareOverrides,
    travelers,
    currency,
    cnyRate,
    pushToast,
  ]);

  const handlePrintItinerary = useCallback(() => {
    if (sharedTripEval.legs.length === 0) {
      pushToast('请先添加至少 2 个站点再打印攻略单', 'info');
      return;
    }
    window.print();
  }, [sharedTripEval.legs.length, pushToast]);

  const openTripPlanOnHomeMap = useCallback(
    (passIds: string[]) => {
      const limited = passIds.slice(0, 4);
      setMapPassIds(limited);
      setMapPanelContext({ kind: 'trip' });
      setMainTab('map');
      pushToast(limited.length ? `已在地图同步叠加行程轨迹与 ${limited.length} 款推荐通票` : '可按日期筛选，点行程虚线查看票价', 'success');
    },
    [pushToast]
  );

  const activeScenario: TravelScenario | null = useMemo(
    () => TRAVEL_SCENARIOS.find((s) => s.id === activeScenarioId) ?? null,
    [activeScenarioId]
  );

  // Back-to-top visibility listener
  useEffect(() => {
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 360);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Global "/" shortcut to focus search in Tab B
  useEffect(() => {
    if (mainTab !== 'passes') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !activePass &&
        !isCompareOpen &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && isSearchFocused) {
        setIsSearchFocused(false);
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mainTab, isSearchFocused, activePass, isCompareOpen]);

  // Close search popover on outside click (Tab B)
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  const committedPlace = useMemo(() => exactPlace(committedQuery), [committedQuery]);
  const noStationPass = useMemo(() => committedPlace && !getPassesCoveringStation(committedPlace.id).length, [committedPlace]);

  // Pre-region filtered list for Tab B (driven ONLY by committedQuery)
  const preRegionPasses = useMemo(() => {
    return ALL_PASSES.filter((pass) => {
      if (!eligibleFor(pass, preferences?.visitor)) return false;
      if (!matchesScenario(pass, activeScenario)) return false;
      if (!matchesSearch(pass, committedQuery)) return false;
      if (selectedCategory !== 'all' && pass.category !== selectedCategory) {
        return false;
      }
      if (onlyExpressIncluded && pass.expressPolicy !== 'included') {
        return false;
      }
      if (onlyBudget && getMinAdultPrice(pass) > 5000) {
        return false;
      }
      if (onlyUpdated && !pass.updateTag) {
        return false;
      }
      if (onlyWithPerks && !getPassPerks(pass.id)) {
        return false;
      }
      if (
        onlyDigitalQr &&
        !pass.ticketFormats.some((f) => /电子|QR|二维码|手机/i.test(f))
      ) {
        return false;
      }
      return true;
    });
  }, [
    preferences?.visitor, activeScenario,
    committedQuery,
    selectedCategory,
    onlyExpressIncluded,
    onlyBudget,
    onlyUpdated,
    onlyWithPerks,
    onlyDigitalQr,
  ]);

  // Tab B autocomplete suggestions
  const bulkInput = looksLikeItinerary(inputValue);
  const routeSuggestion = useMemo(() => parseRoute(inputValue), [inputValue]);
  const keywordSuggestions = useMemo(
    () => getKeywordSuggestions(inputValue, matchesSearch),
    [inputValue]
  );

  const autocompleteMatchCount = useMemo(() => {
    if (!inputValue.trim()) return 0;
    return ALL_PASSES.filter((p) => eligibleFor(p, preferences?.visitor) && matchesSearch(p, inputValue)).length;
  }, [inputValue, preferences?.visitor]);

  const instantHits = useMemo(() => {
    if (!inputValue.trim()) return [];
    return ALL_PASSES.filter((p) => eligibleFor(p, preferences?.visitor) && matchesSearch(p, inputValue))
      .sort((a, b) => b.popularity - a.popularity)
      .slice(0, 5);
  }, [inputValue, preferences?.visitor]);

  const spotlightActions = useMemo(() => {
    const trimmed = inputValue.trim();
    if (!trimmed) return [];
    const actions: Array<
      | { type: 'commit'; term: string }
      | { type: 'keyword'; term: string }
      | { type: 'pass'; pass: PassItem }
    > = [{ type: 'commit', term: trimmed }];
    for (const s of keywordSuggestions) {
      actions.push({ type: 'keyword', term: s.label });
    }
    for (const p of instantHits) {
      actions.push({ type: 'pass', pass: p });
    }
    return actions;
  }, [inputValue, keywordSuggestions, instantHits]);

  useEffect(() => {
    setSpotlightIdx(-1);
  }, [inputValue]);

  const regionCounts = useMemo(() => {
    const counts: Record<RegionId, number> = {
      nationwide: 0,
      hokkaido: 0,
      tohoku: 0,
      kanto: 0,
      chubu: 0,
      kansai: 0,
      chugoku: 0,
      shikoku: 0,
      kyushu: 0,
      okinawa: 0,
    };
    for (const pass of preRegionPasses) {
      for (const r of pass.regions) {
        counts[r] += 1;
      }
    }
    return counts;
  }, [preRegionPasses]);

  const filteredPasses = useMemo(() => {
    const list =
      selectedRegion === 'all'
        ? preRegionPasses
        : preRegionPasses.filter((p) => p.regions.includes(selectedRegion));

    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') {
        return getMinAdultPrice(a) - getMinAdultPrice(b);
      }
      if (sortBy === 'price_desc') {
        return getMinAdultPrice(b) - getMinAdultPrice(a);
      }
      if (sortBy === 'daily_asc') {
        const da = getMinDailyPrice(a) ?? Number.MAX_SAFE_INTEGER;
        const db = getMinDailyPrice(b) ?? Number.MAX_SAFE_INTEGER;
        return da - db;
      }
      return b.popularity - a.popularity;
    });
  }, [preRegionPasses, selectedRegion, sortBy]);

  const activePassIndex = useMemo(() => {
    if (!activePass) return -1;
    return filteredPasses.findIndex((p) => p.id === activePass.id);
  }, [activePass, filteredPasses]);

  const comparedPasses = useMemo(
    () =>
      compareIds
        .map((id) => ALL_PASSES.find((p) => p.id === id))
        .filter((p): p is PassItem => Boolean(p)),
    [compareIds]
  );

  const activeAdvancedFilterCount =
    (preferences?.visitor && preferences.visitor !== 'visitor' ? 1 : 0) +
    (selectedCategory !== 'all' ? 1 : 0) +
    (onlyExpressIncluded ? 1 : 0) +
    (onlyBudget ? 1 : 0) +
    (onlyUpdated ? 1 : 0) +
    (onlyWithPerks ? 1 : 0) +
    (onlyDigitalQr ? 1 : 0);

  const hasAnyFilter =
    committedQuery.trim() !== '' ||
    activeScenarioId !== null ||
    selectedRegion !== 'all' ||
    activeAdvancedFilterCount > 0;

  const commitSearch = useCallback((term: string) => {
    const cleaned = term.trim();
    const route = parseRoute(cleaned);
    if (looksLikeItinerary(cleaned)) {
      openImport(cleaned);
    } else if (route) {
      setPreview(route);
    } else {
      setInputValue(cleaned);
      setCommittedQuery(cleaned);
    }
    setIsSearchFocused(false);
    searchInputRef.current?.blur();
  }, [openImport]);

  const resetAllFilters = () => {
    setInputValue('');
    setCommittedQuery('');
    setActiveScenarioId(null);
    setSelectedRegion('all');
    setSelectedCategory('all');
    setOnlyExpressIncluded(false);
    setOnlyBudget(false);
    setOnlyUpdated(false);
    setOnlyWithPerks(false);
    setOnlyDigitalQr(false);
    if (preferences?.visitor) editTrip(t => ({ ...t, preferences: { ...t.preferences, visitor: undefined } }));
  };

  const toggleCompare = (passId: string) => {
    const target = ALL_PASSES.find((p) => p.id === passId);
    setCompareIds((prev) => {
      if (prev.includes(passId)) {
        if (target) pushToast(`已移出对比：${target.name}`, 'info');
        return prev.filter((id) => id !== passId);
      }
      if (prev.length >= 4) {
        pushToast('最多同时对比 4 款通票，请先移出一款', 'info');
        return prev;
      }
      if (target) pushToast(`已加入对比（${prev.length + 1}/4）：${target.name}`);
      return [...prev, passId];
    });
  };

  const toggleMapPass = useCallback(
    (passId: string) => {
      const target = ALL_PASSES.find((p) => p.id === passId);
      setMapPassIds((prev) => {
        if (prev.includes(passId)) {
          return prev.filter((id) => id !== passId);
        }
        if (prev.length >= 4) {
          pushToast('地图最多同时画线叠加 4 款通票，请先移出一款', 'info');
          return prev;
        }
        if (target) pushToast(`已在地图画出：${target.name}`);
        return [...prev, passId];
      });
    },
    [pushToast]
  );

  // Jump from Tab B / Drawer / Compare / Planner straight to Home Map & pop panel
  const openPassOnHomeMap = useCallback(
    (pass: PassItem) => {
      setActivePass(null);
      setIsCompareOpen(false);
      setMapPassIds([pass.id]);
      setMapPanelContext({
        kind: 'passes',
        title: pass.name,
        passIds: [pass.id],
      });
      setMainTab('map');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      pushToast(`已在地图定位「${pass.name}」覆盖线路`);
    },
    [pushToast]
  );

  const openPassesOnHomeMap = useCallback(
    (ids: string[]) => {
      const unique = Array.from(new Set(ids)).slice(0, 4);
      if (unique.length === 0) return;
      setActivePass(null);
      setIsCompareOpen(false);
      setMapPassIds(unique);
      setMapPanelContext({
        kind: 'passes',
        title:
          unique.length === 1
            ? (ALL_PASSES.find((p) => p.id === unique[0])?.name ?? '通票线路')
            : `多券叠加对比（${unique.length} 款）`,
        passIds: unique,
      });
      setMainTab('map');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      pushToast(`已在地图叠加显示 ${unique.length} 款通票`);
    },
    [pushToast]
  );

  const compareOverlaidPasses = useCallback((ids: string[]) => {
    const unique = Array.from(new Set(ids)).slice(0, 4);
    if (unique.length === 0) return;
    setCompareIds(unique);
    setIsCompareOpen(true);
  }, []);

  const selectScenario = (scenarioId: string) => {
    setActiveScenarioId((prev) => (prev === scenarioId ? null : scenarioId));
    setSelectedRegion('all');
    setIsSearchFocused(false);
  };

  const handleDestinationClick = (dest: string) => {
    setActiveScenarioId(null);
    setSelectedRegion('all');
    setSelectedCategory('all');
    setInputValue(dest);
    setCommittedQuery(dest);
    setIsSearchFocused(false);
    setMainTab('passes');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;

    if (e.key === 'ArrowDown' && spotlightActions.length > 0) {
      e.preventDefault();
      setIsSearchFocused(true);
      setSpotlightIdx((idx) => (idx + 1) % spotlightActions.length);
      return;
    }

    if (e.key === 'ArrowUp' && spotlightActions.length > 0) {
      e.preventDefault();
      setIsSearchFocused(true);
      setSpotlightIdx((idx) =>
        idx <= 0 ? spotlightActions.length - 1 : idx - 1
      );
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (spotlightIdx >= 0 && spotlightActions[spotlightIdx]) {
        const chosen = spotlightActions[spotlightIdx];
        if (chosen.type === 'pass') {
          setActivePass(chosen.pass);
          setIsSearchFocused(false);
          searchInputRef.current?.blur();
        } else {
          commitSearch(chosen.term);
        }
      } else {
        commitSearch(inputValue);
      }
    }
  };

  return (
    <FavoritesProvider onError={() => pushToast('收藏未保存，请检查浏览器存储权限', 'info')}>
      <div
        className={`no-print bg-[#FAF9F6] text-[#1C1917] ${
          mainTab === 'map' ? 'flex h-dvh min-h-0 flex-col' : 'min-h-screen pb-28'
        }`}
      >
      {/* Lightweight Feedback Toast */}
      <Toast toast={toast} />
      {pendingImport && (
        <Suspense fallback={null}>
          <ItineraryImport travelers={travelers} initialText={pendingImport.text} lastStop={tripStops.at(-1)}
            fmt={amount => currency === 'JPY' ? formatJpy(amount) : formatCny(amount, cnyRate)}
            onClose={() => setPendingImport(undefined)}
            onConfirm={(stops, days, append) => {
              pendingImport.afterImport?.();
              handleSetTripStops(stops, days, append);
              setPendingImport(undefined);
              setMainTab('planner');
              window.scrollTo({ top: 0, behavior: 'instant' });
            }}/>
        </Suspense>
      )}
      {preview && (
        <RoutePreview
          query={preview}
          trip={current}
          currency={currency}
          cnyRate={cnyRate}
          onClose={() => setPreview(undefined)}
          onAdd={next => {
            editTrip(() => next);
            setPreview(undefined);
            setMainTab('planner');
            window.scrollTo({ top: 0, behavior: 'instant' });
          }}
        />
      )}

      {/* Top Sticky Navbar with Prominent Main Tabs */}
      <header ref={headerRef} className="sticky top-0 z-30 shrink-0 border-b border-[#E7E5E0]/95 bg-[#FAF9F6]/92 backdrop-blur-md">
        {isOffline && (
          <div className="flex items-center justify-center gap-1.5 bg-amber-100 px-3 py-1 text-[11px] font-semibold text-amber-950">
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#C9402C]" />
            {navigator.serviceWorker?.controller
              ? '离线模式 · 可查通票、看线路和算账，街道底图需联网'
              : '离线模式 · 缓存尚未就绪，请联网后再刷新'}
          </div>
        )}
        {swUpdateWorker && !isOffline && (
          <div className="flex flex-wrap items-center justify-center gap-2 bg-[#1B365D] px-3 py-1.5 text-[11px] font-semibold text-white">
            <span className="inline-flex items-center gap-1.5">
              <RefreshCw className="h-3.5 w-3.5 shrink-0" />
              新版本已就绪，更新后将重新加载页面
            </span>
            <button
              type="button"
              onClick={handleApplySwUpdate}
              className="rounded-full bg-[#C9402C] px-2.5 py-0.5 text-[11px] font-bold text-white transition hover:bg-[#B23624]"
            >
              立即更新
            </button>
            <button
              type="button"
              onClick={() => setSwUpdateWorker(null)}
              aria-label="稍后提醒"
              className="rounded-full px-1.5 py-0.5 text-[11px] text-white/75 transition hover:bg-white/10 hover:text-white"
            >
              稍后
            </button>
          </div>
        )}
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-1 px-2 sm:px-6">
          {/* Brand */}
          <button
            type="button"
            onClick={() => {
              setMainTab('map');
              setMapPassIds([]);
              setMapPanelContext({ kind: 'none' });
            }}
            title="回到地图找券主页"
            className="group hidden min-[380px]:flex shrink-0 items-center gap-2 rounded-xl py-1 text-left transition"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#C9402C] text-xs font-extrabold tracking-tight text-white shadow-xs transition-transform group-hover:scale-105">
              通
            </span>
            <div className="hidden leading-tight md:block">
              <span className="text-[15px] font-extrabold tracking-tight text-[#1C1917] transition-colors group-hover:text-[#1B365D]">
                GoToJapanPass
              </span>
            </div>
          </button>

          {/* Center Main Navigation Tabs */}
          <nav
            aria-label="主导航"
            className="relative inline-flex items-center rounded-full border border-[#E7E5E0] bg-white p-0.5 shadow-2xs"
          >
            {(
              [
                { id: 'map', label: '地图找券', Icon: MapIcon },
                {
                  id: 'passes',
                  label: '全部通票',
                  badge: ALL_PASSES.length,
                  Icon: Ticket,
                },
                { id: 'planner', label: '省钱算账', Icon: Calculator },
              ] as const
            ).map((tab) => {
              const active = mainTab === tab.id;
              const Icon = tab.Icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMainTab(tab.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-xs font-bold transition-colors sm:px-4 ${
                    active
                      ? 'text-white'
                      : 'text-[#57534E] hover:bg-[#FAF9F6] hover:text-[#1C1917]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="main-nav-tab"
                      transition={{
                        type: 'spring',
                        stiffness: 480,
                        damping: 34,
                      }}
                      className="absolute inset-0 rounded-full bg-[#1B365D] shadow-xs"
                    />
                  )}
                  <Icon className="relative z-10 hidden h-3.5 w-3.5 shrink-0 sm:inline-block" />
                  <span className="relative z-10 whitespace-nowrap">
                    {tab.label}
                  </span>
                  {'badge' in tab && (
                    <span
                      className={`relative z-10 hidden rounded-full px-1.5 py-0.2 font-mono text-[10px] sm:inline-block ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[#F5F3EF] text-[#78716C]'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Currency Switcher */}
          <div className="flex shrink-0 items-center gap-1.5">
            <FavoritesMenu onPass={setActivePass} onStation={stationId => {
              setMainTab('map');
              setMapPassIds([]);
              setMapPanelContext({ kind: 'station', stationId });
              window.scrollTo({ top: 0, behavior: 'instant' });
            }} />
            {currency === 'CNY' && (
              <motion.div
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                className="hidden items-center gap-1 rounded-full border border-[#E7E5E0] bg-white px-2 py-1 text-[11px] text-[#78716C] shadow-2xs lg:flex"
              >
                <span>100円≈</span>
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="10"
                  value={cnyRate}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (!Number.isNaN(val) && val > 0) setCnyRate(val);
                  }}
                  aria-label="100日元折合人民币参考汇率"
                  className="w-9 bg-transparent text-center font-mono font-bold text-[#1C1917] focus:outline-none"
                />
                <span>元</span>
                <button
                  type="button"
                  onClick={handleRefreshFxRate}
                  disabled={isRefreshingFx}
                  title="拉取当日最新 JPY→CNY 实时汇率"
                  aria-label="刷新实时汇率"
                  className="ml-0.5 rounded-full p-0.5 text-[#78716C] transition hover:bg-[#F5F3EF] hover:text-[#1B365D] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${isRefreshingFx ? 'animate-spin text-[#1B365D]' : ''}`}
                  />
                </button>
              </motion.div>
            )}

            <div className="relative inline-flex rounded-full border border-[#E7E5E0] bg-white p-0.5 shadow-2xs">
              {(['JPY', 'CNY'] as const).map((mode) => {
                const active = currency === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setCurrency(mode)}
                    className={`relative rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:text-xs ${
                      active
                        ? 'text-white'
                        : 'text-[#78716C] hover:bg-[#FAF9F6] hover:text-[#1C1917]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="currency-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 480,
                          damping: 34,
                        }}
                        className="absolute inset-0 rounded-full bg-[#1C1917]"
                      />
                    )}
                    <span className="relative z-10">
                      {mode === 'JPY' ? '日元' : 'RMB'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* ==================== TAB 1 (主页): 地图找券 ==================== */}
      {mainTab === 'map' && (
        <HomeMapView
          onPreviewRoute={setPreview}
          onImport={openImport}
          currency={currency}
          cnyRate={cnyRate}
          mapPassIds={mapPassIds}
          panelContext={mapPanelContext}
          tripStops={tripStops}
          tripDays={tripDays}
          evaluation={sharedTripEval}
          onAddTripStop={handleAddTripStop}
          onRemoveTripStopAt={handleRemoveTripStopAt}
          onUpdateTripStopDay={handleUpdateTripStopDay}
          onMoveTripStop={handleMoveTripStop}
          onClearTripStops={handleClearTripStops}
          onSetTripStops={handleSetTripStops}
          onSetTripDays={setTripDays}
          onUndoTrip={past.length ? undoTrip : undefined}
          onShareTrip={handleShareTrip}
          onExportMarkdown={handleExportMarkdown}
          onPrintItinerary={handlePrintItinerary}
          onSetPanelContext={setMapPanelContext}
          onSetMapPassIds={setMapPassIds}
          onToggleMapPass={toggleMapPass}
          onInspectPass={setActivePass}
          onComparePasses={compareOverlaidPasses}
          onGoToAllPasses={() => setMainTab('passes')}
          onGoToSavingsTab={() => setMainTab('planner')}
        />
      )}

      {/* ==================== TAB 2 (Tab B): 全部通票 ==================== */}
      {mainTab === 'passes' && (
        <>
          {/* Compact Search Bar & Scenarios Header */}
          <section className="washi-grid border-b border-[#E7E5E0]">
            <div className="mx-auto max-w-4xl px-4 pb-6 pt-7 text-center sm:px-6 sm:pb-7 sm:pt-8">
              <h1 className="text-xl font-extrabold tracking-tight text-[#1C1917] sm:text-2xl">
                日本全国交通通票大全（{ALL_PASSES.length} 款）
              </h1>
              <p className="mt-1.5 text-xs text-[#78716C] sm:text-sm">
                按目的地查覆盖，或输入两地比较单买和用券费用。
              </p>

              {/* Two-stage Spotlight Search Box */}
              <div
                ref={searchBoxRef}
                className="relative mx-auto mt-5 max-w-2xl text-left"
              >
                <div
                  onClick={() => searchInputRef.current?.focus()}
                  className={`flex cursor-text items-center gap-2 rounded-2xl border bg-white px-4 py-2.5 transition-all duration-200 ${
                    isSearchFocused
                      ? 'border-[#1B365D] shadow-[0_12px_32px_-12px_rgba(27,54,93,0.22)] ring-4 ring-[#1B365D]/10'
                      : 'border-[#DFDDD6] shadow-[0_4px_18px_-6px_rgba(28,25,23,0.08)] hover:border-[#1B365D]/40'
                  }`}
                >
                  <Search className="h-5 w-5 shrink-0 text-[#78716C]" />

                  <AnimatePresence>
                    {activeScenario && (
                      <motion.span
                        initial={{ opacity: 0, scale: 0.88 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.88 }}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#1B365D] px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        {activeScenario.label}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveScenarioId(null);
                          }}
                          aria-label={`移除场景 ${activeScenario.label}`}
                          className="ml-0.5 rounded-full p-0.5 transition hover:bg-white/25"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </motion.span>
                    )}
                  </AnimatePresence>

                  <input
                    ref={searchInputRef}
                    type="text"
                    value={inputValue}
                    onFocus={() => setIsSearchFocused(true)}
                    onChange={(e) => {
                      const next = e.target.value;
                      setInputValue(next);
                      setIsSearchFocused(true);
                      if (next === '' && committedQuery !== '') {
                        setCommittedQuery('');
                      }
                    }}
                    onKeyDown={handleSearchKeyDown}
                    onPaste={e => preserveTripRows(e, setInputValue)}
                    placeholder={
                      activeScenario
                        ? '输入关键词后按 Enter 进一步筛选…'
                        : '搜景点、通票或路线，如 关西机场到京都'
                    }
                    className="w-full min-w-0 bg-transparent py-1 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none sm:text-[15px]"
                  />

                  {(inputValue || committedQuery || activeScenario) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInputValue('');
                        setCommittedQuery('');
                        setActiveScenarioId(null);
                      }}
                      aria-label="清空搜索"
                      className="rounded-full p-1 text-[#A8A29E] transition hover:bg-[#EDEAE4] hover:text-[#1C1917]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}

                  {inputValue.trim() ? (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        commitSearch(inputValue);
                      }}
                      className="shrink-0 rounded-xl bg-[#1B365D] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#142847]"
                    >
                      搜索
                    </motion.button>
                  ) : (
                    <kbd className="hidden shrink-0 rounded-md border border-[#E7E5E0] bg-[#FAF9F6] px-2 py-0.5 font-mono text-[11px] font-medium text-[#A8A29E] sm:inline-block">
                      /
                    </kbd>
                  )}
                </div>

                {/* Autocomplete Dropdown */}
                <AnimatePresence>
                  {isSearchFocused && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.99 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.99 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      className="absolute left-0 right-0 top-[calc(100%+8px)] z-40 overflow-hidden rounded-2xl border border-[#E7E5E0] bg-white shadow-[0_20px_50px_-15px_rgba(28,25,23,0.18)]"
                    >
                      {inputValue.trim() ? (
                        <div className="p-2">
                          <button
                            type="button"
                            onMouseEnter={() => setSpotlightIdx(0)}
                            onClick={() => commitSearch(inputValue)}
                            className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                              spotlightIdx === 0
                                ? 'bg-[#1B365D]/[0.09]'
                                : 'hover:bg-[#FAF9F6]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1B365D]/10 text-[#1B365D]">
                                <Search className="h-3.5 w-3.5" />
                              </span>
                              <div className="min-w-0 truncate text-sm">
                                <span className="text-[#57534E]">{bulkInput ? '按天导入 ' : routeSuggestion ? '比价 ' : '搜索 '}</span>
                                <strong className="font-bold text-[#1C1917]">
                                  “{inputValue.trim()}”
                                </strong>

                              </div>
                            </div>
                            <span className="shrink-0 rounded-full bg-[#FAF9F6] px-2.5 py-0.5 text-xs font-semibold text-[#1B365D] ring-1 ring-inset ring-[#E7E5E0]">
                              {bulkInput ? '多日行程' : routeSuggestion ? '查看路线' : '共 ' + autocompleteMatchCount + ' 款'} · 回车确认
                            </span>
                          </button>

                          {keywordSuggestions.length > 0 && (
                            <div className="mt-2 border-t border-[#F1EFEA] pt-2">
                              <div className="px-3 pb-1 text-[11px] font-semibold text-[#78716C]">
                                联想筛选词（点选后筛选列表）
                              </div>
                              <div className="space-y-0.5">
                                {keywordSuggestions.map((item, kIdx) => {
                                  const actionIdx = 1 + kIdx;
                                  const highlighted = spotlightIdx === actionIdx;
                                  return (
                                    <button
                                      key={`${item.kind}-${item.label}`}
                                      type="button"
                                      onMouseEnter={() => setSpotlightIdx(actionIdx)}
                                      onClick={() => commitSearch(item.label)}
                                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                                        highlighted
                                          ? 'bg-[#1B365D]/[0.08]'
                                          : 'hover:bg-[#FAF9F6]'
                                      }`}
                                    >
                                      <div className="flex min-w-0 items-center gap-2.5">
                                        {item.kind === 'destination' ? (
                                          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1B365D]" />
                                        ) : (
                                          <Building2 className="h-3.5 w-3.5 shrink-0 text-[#78716C]" />
                                        )}
                                        <span className="truncate text-sm font-medium text-[#1C1917]">
                                          <HighlightText
                                            text={item.label}
                                            query={inputValue}
                                          />
                                        </span>
                                        <span className="rounded bg-[#F5F3EF] px-1.5 py-0.5 text-[10px] font-medium text-[#78716C]">
                                          {item.kind === 'destination'
                                            ? '目的地'
                                            : '发行方'}
                                        </span>
                                      </div>
                                      <span className="shrink-0 text-xs font-medium text-[#78716C]">
                                        {item.count} 款通票
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {!bulkInput && !routeSuggestion && <div className="mt-2 border-t border-[#F1EFEA] pt-2">
                            <div className="flex items-center justify-between px-3 pb-1 text-[11px] font-semibold text-[#78716C]">
                              <span>相关通票直达（点选直接看详情）</span>
                              <span className="text-[10px] font-normal text-[#A8A29E]">
                                ↑↓ 键盘选择
                              </span>
                            </div>
                            {instantHits.length === 0 ? (
                              <div className="px-3 py-5 text-center text-xs text-[#A8A29E]">
                                暂无匹配「{inputValue.trim()}」的通票
                              </div>
                            ) : (
                              <div className="space-y-0.5">
                                {instantHits.map((p, pIdx) => {
                                  const actionIdx =
                                    1 + keywordSuggestions.length + pIdx;
                                  const highlighted = spotlightIdx === actionIdx;
                                  return (
                                    <button
                                      key={p.id}
                                      type="button"
                                      onMouseEnter={() => setSpotlightIdx(actionIdx)}
                                      onClick={() => {
                                        setActivePass(p);
                                        setIsSearchFocused(false);
                                      }}
                                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                                        highlighted
                                          ? 'bg-[#1B365D]/[0.08]'
                                          : 'hover:bg-[#FAF9F6]'
                                      }`}
                                    >
                                      <div className="flex min-w-0 items-center gap-2.5">
                                        <span
                                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                                          style={{ backgroundColor: p.brandColor }}
                                        />
                                        <div className="min-w-0">
                                          <div className="truncate text-sm font-semibold text-[#1C1917]">
                                            <HighlightText
                                              text={p.name}
                                              query={inputValue}
                                            />
                                          </div>
                                          <div className="truncate text-[11px] text-[#78716C]">
                                            {p.issuer} · {p.validitySummary}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="flex shrink-0 items-center gap-1.5">
                                        <span className="text-xs font-bold text-[#1B365D]">
                                          {formatJpy(getMinAdultPrice(p))} 起
                                        </span>
                                        <ChevronRight
                                          className={`h-3.5 w-3.5 transition-transform ${
                                            highlighted
                                              ? 'translate-x-0.5 text-[#1B365D]'
                                              : 'text-[#A8A29E]'
                                          }`}
                                        />
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>}
                        </div>
                      ) : (
                        <div className="p-3">
                          <div className="mb-2 flex items-center justify-between px-1 text-[11px] font-semibold text-[#78716C]">
                            <span className="inline-flex items-center gap-1.5">
                              <Compass className="h-3.5 w-3.5 text-[#1B365D]" />
                              按常见出行场景一键筛选（全部{' '}
                              {TRAVEL_SCENARIOS.length} 个场景）
                            </span>
                            <span className="text-[10px] font-normal text-[#A8A29E]">
                              点击即筛选
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                            {TRAVEL_SCENARIOS.map((sc) => {
                              const active = activeScenarioId === sc.id;
                              return (
                                <button
                                  key={sc.id}
                                  type="button"
                                  onClick={() => selectScenario(sc.id)}
                                  className={`flex flex-col rounded-xl border px-3 py-2 text-left transition-all ${
                                    active
                                      ? 'border-[#1B365D] bg-[#1B365D] text-white shadow-xs'
                                      : 'border-transparent bg-[#FAF9F6] text-[#1C1917] hover:border-[#1B365D]/30 hover:bg-[#F1EFEA]'
                                  }`}
                                >
                                  <span className="text-xs font-bold">
                                    {sc.label}
                                  </span>
                                  <span
                                    className={`mt-0.5 text-[10px] ${
                                      active ? 'text-white/75' : 'text-[#78716C]'
                                    }`}
                                  >
                                    {sc.sublabel}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Single row of top curated scenarios */}
              <div className="mx-auto mt-3.5 flex max-w-4xl flex-wrap items-center justify-center gap-1.5">
                {TRAVEL_SCENARIOS.slice(0, 6).map((sc) => {
                  const active = activeScenarioId === sc.id;
                  return (
                    <motion.button
                      key={sc.id}
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => selectScenario(sc.id)}
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-all ${
                        active
                          ? 'bg-[#1B365D] text-white shadow-xs hover:bg-[#142847]'
                          : 'border border-[#E7E5E0] bg-white/95 text-[#57534E] hover:border-[#1B365D]/50 hover:bg-[#1B365D]/6 hover:text-[#1B365D]'
                      }`}
                    >
                      {sc.label}
                    </motion.button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setInputValue('');
                    setIsSearchFocused(true);
                    searchInputRef.current?.focus();
                  }}
                  className="shrink-0 rounded-full px-2.5 py-1 text-xs font-medium text-[#78716C] transition hover:bg-[#1B365D]/8 hover:text-[#1B365D]"
                >
                  更多场景…
                </button>
              </div>
            </div>
          </section>

          {/* Region Underline Tabs */}
          <div className="sticky top-[var(--header-height,57px)] z-20 border-b border-[#E7E5E0] bg-[#FAF9F6]/95 backdrop-blur-md">
            <div className="no-scrollbar mx-auto flex max-w-7xl items-center gap-0.5 overflow-x-auto px-4 pr-8 [mask-image:linear-gradient(to_right,black_92%,transparent)] sm:px-6 xl:pr-6 xl:[mask-image:none]">
              <button
                type="button"
                onClick={() => setSelectedRegion('all')}
                className={`relative shrink-0 rounded-t-lg px-3 py-3 text-xs font-semibold transition-colors sm:text-[13px] ${
                  selectedRegion === 'all'
                    ? 'text-[#1B365D]'
                    : 'text-[#78716C] hover:bg-[#1B365D]/[0.05] hover:text-[#1C1917]'
                }`}
              >
                <span>全部区域</span>
                <span className="ml-1 font-mono text-[10px] opacity-65">
                  {preRegionPasses.length}
                </span>
                {selectedRegion === 'all' && (
                  <motion.span
                    layoutId="region-underline"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-full bg-[#1B365D]"
                  />
                )}
              </button>

              {REGION_ORDER.map((r) => {
                const count = regionCounts[r];
                const active = selectedRegion === r;
                return (
                  <button
                    key={r}
                    type="button"
                    disabled={count === 0 && !active}
                    onClick={() => setSelectedRegion(active ? 'all' : r)}
                    className={`relative shrink-0 rounded-t-lg px-3 py-3 text-xs font-semibold transition-colors disabled:opacity-35 sm:text-[13px] ${
                      active
                        ? 'text-[#1B365D]'
                        : 'text-[#78716C] hover:bg-[#1B365D]/[0.05] hover:text-[#1C1917]'
                    }`}
                  >
                    <span>{REGION_LABELS[r].split('（')[0]}</span>
                    <span className="ml-1 font-mono text-[10px] opacity-65">
                      {count}
                    </span>
                    {active && (
                      <motion.span
                        layoutId="region-underline"
                        transition={{
                          type: 'spring',
                          stiffness: 460,
                          damping: 34,
                        }}
                        className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-full bg-[#1B365D]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* All Passes Main Body */}
          <main className="mx-auto max-w-7xl px-4 pt-5 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-[#57534E]">
                  共{' '}
                  <strong className="font-extrabold text-[#1C1917]">
                    {filteredPasses.length}
                  </strong>{' '}
                  款通票
                </span>

                {committedQuery && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#1B365D]/10 px-2.5 py-1 text-xs font-semibold text-[#1B365D]">
                    搜索：“{committedQuery}”
                    <button
                      type="button"
                      onClick={() => {
                        setInputValue('');
                        setCommittedQuery('');
                      }}
                      aria-label="清除搜索筛选"
                      className="rounded-full p-0.5 hover:bg-[#1B365D]/15"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}

                <span className="text-[#D6D3CD]">|</span>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setIsFilterTrayOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    isFilterTrayOpen || activeAdvancedFilterCount > 0
                      ? 'border-[#1B365D] bg-[#1B365D] text-white shadow-xs hover:bg-[#142847]'
                      : 'border-[#E7E5E0] bg-white text-[#44403C] hover:border-[#1B365D]/40 hover:bg-[#1B365D]/[0.04] hover:text-[#1B365D]'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  类型与条件筛选
                  {activeAdvancedFilterCount > 0 && (
                    <span className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[10px] font-bold text-[#1B365D]">
                      {activeAdvancedFilterCount}
                    </span>
                  )}
                </motion.button>

                {hasAnyFilter && (
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    onClick={resetAllFilters}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold text-[#C9402C] transition hover:bg-[#C9402C]/10"
                  >
                    <RotateCcw className="h-3 w-3" />
                    重置全部
                  </motion.button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-full border border-[#E7E5E0] bg-white px-3 py-1.5 text-xs shadow-2xs transition hover:border-[#1B365D]/40">
                  <ArrowUpDown className="h-3.5 w-3.5 text-[#78716C]" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    aria-label="排序方式"
                    className="bg-transparent font-semibold text-[#44403C] focus:outline-none"
                  >
                    <option value="popular">推荐排序</option>
                    <option value="price_asc">最低总价 ↑</option>
                    <option value="price_desc">最高总价 ↓</option>
                    <option value="daily_asc">日均最省 ↑</option>
                  </select>
                </div>

                {/* Card / Table Switcher */}
                <div className="relative inline-flex rounded-full border border-[#E7E5E0] bg-white p-0.5 shadow-2xs">
                  {(
                    [
                      { id: 'grid', label: '车票卡片', Icon: LayoutGrid },
                      { id: 'table', label: '比价表', Icon: TableProperties },
                    ] as const
                  ).map(({ id, label, Icon }) => {
                    const active = passListMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPassListMode(id)}
                        className={`relative inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? 'text-white'
                            : 'text-[#78716C] hover:bg-[#FAF9F6] hover:text-[#1C1917]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="view-pill"
                            transition={{
                              type: 'spring',
                              stiffness: 480,
                              damping: 34,
                            }}
                            className="absolute inset-0 rounded-full bg-[#1C1917]"
                          />
                        )}
                        <Icon className="relative z-10 h-3.5 w-3.5" />
                        <span className="relative z-10 hidden sm:inline">
                          {label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Expandable Filter Tray */}
            <AnimatePresence initial={false}>
              {isFilterTrayOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0, marginTop: 0 }}
                  animate={{ opacity: 1, height: 'auto', marginTop: 12 }}
                  exit={{ opacity: 0, height: 0, marginTop: 0 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="rounded-2xl border border-[#E7E5E0] bg-white p-4 shadow-xs">
                    <VisitorFilter value={preferences?.visitor} onChange={visitor => editTrip(t =>
                      ({ ...t, preferences: readPreferences({ ...t.preferences, visitor }) }))}/>
                    <div className="mt-3 flex flex-col gap-3.5 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                          通票类型
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedCategory('all')}
                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all active:scale-95 ${
                              selectedCategory === 'all'
                                ? 'bg-[#1B365D] text-white'
                                : 'bg-[#FAF9F6] text-[#57534E] ring-1 ring-inset ring-[#E7E5E0] hover:bg-[#EDEAE4] hover:text-[#1C1917]'
                            }`}
                          >
                            全部
                          </button>
                          {CATEGORY_ORDER.map((cat) => {
                            const active = selectedCategory === cat;
                            return (
                              <button
                                key={cat}
                                type="button"
                                onClick={() =>
                                  setSelectedCategory(active ? 'all' : cat)
                                }
                                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all active:scale-95 ${
                                  active
                                    ? 'bg-[#1B365D] text-white'
                                    : 'bg-[#FAF9F6] text-[#57534E] ring-1 ring-inset ring-[#E7E5E0] hover:bg-[#EDEAE4] hover:text-[#1C1917]'
                                }`}
                              >
                                {CATEGORY_LABELS[cat]}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                          特色条件
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            {
                              label: '含特急/新干线免补券',
                              active: onlyExpressIncluded,
                              toggle: () => setOnlyExpressIncluded((v) => !v),
                            },
                            {
                              label: '¥5,000 以下轻量券',
                              active: onlyBudget,
                              toggle: () => setOnlyBudget((v) => !v),
                            },
                            {
                              label: '含景点免票/福利',
                              active: onlyWithPerks,
                              toggle: () => setOnlyWithPerks((v) => !v),
                              accent: true,
                            },
                            {
                              label: '手机电子票 / QR',
                              active: onlyDigitalQr,
                              toggle: () => setOnlyDigitalQr((v) => !v),
                            },
                            {
                              label: '2025–2026 调价/改版',
                              active: onlyUpdated,
                              toggle: () => setOnlyUpdated((v) => !v),
                              accent: true,
                            },
                          ].map((item) => (
                            <button
                              key={item.label}
                              type="button"
                              onClick={item.toggle}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-all active:scale-95 ${
                                item.active
                                  ? item.accent
                                    ? 'bg-[#C9402C] text-white'
                                    : 'bg-[#1B365D] text-white'
                                  : 'bg-[#FAF9F6] text-[#57534E] ring-1 ring-inset ring-[#E7E5E0] hover:bg-[#EDEAE4] hover:text-[#1C1917]'
                              }`}
                            >
                              {item.active ? (
                                <Check className="h-3 w-3" />
                              ) : item.accent ? (
                                <Sparkles className="h-3 w-3 text-[#C9402C]" />
                              ) : null}
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Grid / Table */}
            <div className="mt-5">
              {filteredPasses.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#D6D3CD] bg-white px-3 py-8 text-center"
                >
                  <TrainFront className="h-10 w-10 text-[#D6D3CD]" />
                  <h3 className="mt-3 text-base font-bold text-[#1C1917]">
                    {noStationPass && committedPlace ? `「${shortName(committedPlace)}」暂无关联通票` : '没有找到完全匹配的通票'}
                  </h3>
                  <p className="mt-1 max-w-md text-xs text-[#78716C]">
                    {noStationPass ? '可以在地图上选择出发地，查询单程或往返费用。'
                      : '可尝试切换区域或清空部分筛选条件，或改搜核心城市与线路名。'}
                  </p>
                  {committedPlace && (
                    <div className="mt-4 w-full max-w-md">
                      <AccessOptions travelers={travelers} target={committedPlace} currency={currency} cnyRate={cnyRate} onPreviewRoute={setPreview} />
                      <button type="button" onClick={() => {
                        setMapPassIds([]);
                        setMapPanelContext({ kind: 'station', stationId: committedPlace.id });
                        setMainTab('map');
                        window.scrollTo({ top: 0 });
                      }} className="mt-3 inline-flex items-center gap-1 rounded-full px-4 py-2 text-xs font-bold text-[#1B365D] transition hover:bg-stone-100">
                        <MapPin size={14} />在地图查看{shortName(committedPlace)}
                      </button>
                    </div>
                  )}
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={resetAllFilters}
                    className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#1B365D] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#142847]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    重置全部条件
                  </motion.button>
                </motion.div>
              ) : passListMode === 'grid' ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <AnimatePresence mode="popLayout">
                    {filteredPasses.map((pass, idx) => (
                      <PassCard
                        key={pass.id}
                        pass={pass}
                        index={idx}
                        searchQuery={committedQuery}
                        currency={currency}
                        cnyRate={cnyRate}
                        isCompared={compareIds.includes(pass.id)}
                        canAddCompare={compareIds.length < 4}
                        onSelect={setActivePass}
                        onViewOnMap={openPassOnHomeMap}
                        onToggleCompare={toggleCompare}
                        onCompareLimit={() =>
                          pushToast('最多同时对比 4 款通票，请先移出一款', 'info')
                        }
                        onDestinationClick={handleDestinationClick}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              ) : (
                <Suspense
                  fallback={
                    <div className="rounded-2xl border border-[#E7E5E0] bg-white p-10 text-center text-xs text-[#78716C]">
                      正在加载高密度比价表…
                    </div>
                  }
                >
                  <PassTable
                    passes={filteredPasses}
                    searchQuery={committedQuery}
                    currency={currency}
                    cnyRate={cnyRate}
                    compareIds={compareIds}
                    onSelect={setActivePass}
                    onViewOnMap={openPassOnHomeMap}
                    onToggleCompare={toggleCompare}
                    onCompareLimit={() =>
                      pushToast('最多同时对比 4 款通票，请先移出一款', 'info')
                    }
                  />
                </Suspense>
              )}
            </div>
          </main>
        </>
      )}

      {/* ==================== TAB 3: 省钱算账 ==================== */}
      {mainTab === 'planner' && (
        <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-[#1C1917] sm:text-2xl">
                行程省钱算账
              </h1>
              <p className="mt-1 text-xs text-[#78716C] sm:text-sm">
                添加两站即可比价，也可以直接输入「关西机场到京都」。
              </p>
            </div>
          </div>
          <Suspense
            fallback={
              <div className="rounded-2xl border border-[#E7E5E0] bg-white p-12 text-center text-xs text-[#78716C]">
                正在加载省钱算账引擎…
              </div>
            }
          >
            <TripSavingsView
              onPreviewRoute={setPreview}
              onImport={openImport}
              currency={currency}
              cnyRate={cnyRate}
              fxUpdatedLabel={fxUpdatedLabel}
              isRefreshingFx={isRefreshingFx}
              onRefreshFxRate={handleRefreshFxRate}
              tripStops={tripStops}
              tripDays={tripDays}
              evaluation={sharedTripEval}
              onPreferences={value => editTrip(trip => ({ ...trip, preferences: readPreferences(value) }))}
              onStartDate={date => editTrip(trip => ({ ...trip, startDate: date }))}
              onRideTime={(index, time) => editTrip(trip => ({
                ...trip, stops: trip.stops.map((stop, i) => i === index ? { ...stop, time } : stop),
              }))}
              onTravelersChange={travelers => editTrip(trip => ({ ...trip, travelers }))}
              savedDrafts={savedDrafts}
              onSaveDraft={handleSaveTripDraft}
              onLoadDraft={handleLoadTripDraft}
              onDeleteDraft={handleDeleteTripDraft}
              onAddTripStop={handleAddTripStop}
              onRemoveTripStopAt={handleRemoveTripStopAt}
              onUpdateTripStopDay={handleUpdateTripStopDay}
              onMoveTripStop={handleMoveTripStop}
              onSetLegFareOverride={handleSetLegFareOverride}
              onResetAllFareOverrides={handleResetAllFareOverrides}
              onClearTripStops={handleClearTripStops}
              onSetTripStops={handleSetTripStops}
              onSetTripDays={setTripDays}
              onUndoTrip={past.length ? undoTrip : undefined}
              onShareTrip={handleShareTrip}
              onExportMarkdown={handleExportMarkdown}
              onPrintItinerary={handlePrintItinerary}
              onViewPlanOnMap={openPassesOnHomeMap}
              onViewTripPlanOnMap={openTripPlanOnHomeMap}
              onInspectPass={setActivePass}
              onComparePasses={compareOverlaidPasses}
            />
          </Suspense>
        </main>
      )}

      {/* Scroll-to-Top Floating Button (only on scrollable Tabs B/C) */}
      <AnimatePresence>
        {mainTab !== 'map' && showBackToTop && !activePass && !isCompareOpen && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.85, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 12 }}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="回到顶部"
            title="回到顶部"
            className={`fixed right-5 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-[#E7E5E0] bg-white/95 text-[#1C1917] shadow-lg backdrop-blur-md transition-colors hover:border-[#1B365D] hover:bg-[#1B365D] hover:text-white ${
              comparedPasses.length > 0 && mainTab === 'passes'
                ? 'bottom-24'
                : 'bottom-6'
            }`}
          >
            <ArrowUp className="h-4 w-4" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Spring-Animated Floating Compare Dock (in Tab B All Passes) */}
      <AnimatePresence>
        {mainTab === 'passes' && comparedPasses.length > 0 && !isCompareOpen && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="fixed bottom-5 left-1/2 z-40 w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#1C1917]/95 px-4 py-3 text-white shadow-[0_20px_50px_-12px_rgba(28,25,23,0.45)] backdrop-blur-md">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Scale className="h-4 w-4" />
                  对比栏 {comparedPasses.length}/4
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <AnimatePresence mode="popLayout">
                    {comparedPasses.map((p) => (
                      <motion.span
                        key={p.id}
                        layout
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.85 }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-stone-100"
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: p.brandColor }}
                        />
                        <span className="max-w-[140px] truncate">{p.name}</span>
                        <button
                          type="button"
                          onClick={() => toggleCompare(p.id)}
                          aria-label={`移出 ${p.name}`}
                          className="rounded-full p-0.5 text-stone-400 transition hover:bg-white/20 hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </motion.span>
                    ))}
                  </AnimatePresence>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCompareIds([]);
                    pushToast('已清空对比栏', 'info');
                  }}
                  className="rounded-full px-3 py-1.5 text-xs font-medium text-stone-300 transition hover:bg-white/10 hover:text-white"
                >
                  清空
                </button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => openPassesOnHomeMap(compareIds)}
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  地图叠加
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setIsCompareOpen(true)}
                  className="rounded-full bg-[#C9402C] px-4 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#B23624]"
                >
                  横向对比价目
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Spring Slide-Over Detail Drawer (works seamlessly from ALL 3 tabs!) */}
      {activePass && (
        <Suspense fallback={null}>
          <PassDetailDrawer
            pass={activePass}
            currency={currency}
            cnyRate={cnyRate}
            isCompared={compareIds.includes(activePass.id)}
            canAddCompare={compareIds.length < 4}
            hasPrev={mainTab === 'passes' && activePassIndex > 0}
            hasNext={
              mainTab === 'passes' &&
              activePassIndex >= 0 &&
              activePassIndex < filteredPasses.length - 1
            }
            positionLabel={
              mainTab === 'passes' && activePassIndex >= 0
                ? `${activePassIndex + 1} / ${filteredPasses.length}`
                : undefined
            }
            onPrev={() => {
              if (activePassIndex > 0) {
                setActivePass(filteredPasses[activePassIndex - 1]);
              }
            }}
            onNext={() => {
              if (
                activePassIndex >= 0 &&
                activePassIndex < filteredPasses.length - 1
              ) {
                setActivePass(filteredPasses[activePassIndex + 1]);
              }
            }}
            onClose={() => setActivePass(null)}
            onToggleCompare={toggleCompare}
            onCompareLimit={() =>
              pushToast('最多同时对比 4 款通票，请先移出一款', 'info')
            }
            onCopied={(name) => pushToast(`已复制「${name}」价目与线路摘要`)}
            onDestinationClick={handleDestinationClick}
            onExpandToMap={openPassOnHomeMap}
          />
        </Suspense>
      )}

      {/* Spring Compare Modal */}
      {isCompareOpen && (
        <Suspense fallback={null}>
          <CompareModal
            isOpen={isCompareOpen}
            passes={comparedPasses}
            currency={currency}
            cnyRate={cnyRate}
            onClose={() => setIsCompareOpen(false)}
            onRemove={(id) => {
              setCompareIds((prev) => {
                const next = prev.filter((item) => item !== id);
                if (next.length === 0) setIsCompareOpen(false);
                return next;
              });
            }}
            onClearAll={() => {
              setCompareIds([]);
              setIsCompareOpen(false);
              pushToast('已清空对比栏', 'info');
            }}
            onInspectPass={(p) => setActivePass(p)}
            onCompareOnMap={openPassesOnHomeMap}
          />
        </Suspense>
      )}
      </div>

      {/* Dedicated Clean Printable A4 Itinerary & Pass Activation Sheet */}
      <PrintableTripSheet
        stops={tripStops}
        tripDays={tripDays}
        evaluation={sharedTripEval}
        currency={currency}
        cnyRate={cnyRate}
      />
    </FavoritesProvider>
  );
}
