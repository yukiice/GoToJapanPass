import { tripColor } from '../data/trip-colors';
import { eligibleFor } from '../data/trip-preferences';
import { FavoriteButton } from './Favorites';
import { travelersLabel } from '../data/travelers';
import { looksLikeItinerary, preserveTripRows } from '../utils/itinerary-input';
import { AccessOptions } from './AccessOptions';
import { exactPlace, findPlaces, matchesSearch, parseRoute, shortName, type RouteQuery } from '../data/place-search';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  X,
  MapPin,
  Layers,
  Check,
  ArrowUpRight,
  Scale,
  Plane,
  ChevronRight,
  Compass,
  Sparkles,
  Route,
  Plus,
  Trash2,
  Calculator,
  Share2,
  CalendarDays,
  ChevronUp,
  ChevronDown,
  FileText,
  Printer,
  Clock,
  AlertTriangle,
  Gift,
  TrainFront,
  MousePointerClick,
  Ticket,
} from 'lucide-react';
import {
  ALL_PASSES,
  formatCny,
  formatJpy,
  getMinAdultPrice,
} from '../data';
import {
  MAP_STATIONS,
  STATION_BY_ID,
  type MapStation,
  type SpotCategory,
} from '../data/map-topology';
import { getPassesCoveringStation } from '../data/pass-map-coverage';
import { getPassPerks } from '../data/pass-perks';
import { getStationExchangePoints } from '../data/exchange-counters';
import {
  getStationLines,
  getStationOperators,
} from '../data/operator-meta';
import {
  MAP_STOP_PRESETS,
  routeChoices,
  buildLegsFromStopSequence,
  evaluateCustomStationTrip,
  groupLegFare,
  needsFare,
  type CustomTripEvaluation,
  formatDurationZh,
  type TripStop,
} from '../data/station-trip-engine';
import {
  EXPRESS_POLICY_LABELS,
  type PassItem,
  type RegionId,
} from '../types/pass';
import type { MapOperatorFilter, MapSpotFilter } from './JapanPassMap';
const JapanPassMap = lazy(() => import('./JapanPassMap').then(m => ({ default: m.JapanPassMap })));
import { HighlightText } from './HighlightText';

export type MapPanelContext =
  | { kind: 'none' }
  | { kind: 'station'; stationId: string }
  | { kind: 'search'; query: string }
  | { kind: 'passes'; title: string; passIds: string[] }
  | { kind: 'trip' };

interface HomeMapViewProps {
  onPreviewRoute: (route: RouteQuery) => void;
  onImport: (text: string) => void;
  currency: 'JPY' | 'CNY';
  cnyRate: number;
  /** 当前地图上画出的通票 ID（支持 0~4 款叠加） */
  mapPassIds: string[];
  /** 外部控制的弹出面板状态（支持从 Tab B 或省钱算账跳回主页时直接弹出） */
  panelContext: MapPanelContext;
  /** 用户在地图上串联的按天行程停靠站点顺序（与 Tab 3 双向同步） */
  tripStops: TripStop[];
  tripDays: number;
  evaluation: CustomTripEvaluation;
  onAddTripStop: (stationId: string) => void;
  onRemoveTripStopAt: (index: number) => void;
  onUpdateTripStopDay: (index: number, day: number) => void;
  onMoveTripStop: (index: number, delta: -1 | 1) => void;
  onClearTripStops: () => void;
  onSetTripStops: (stops: TripStop[], days?: number) => void;
  onSetTripDays: (days: number) => void;
  onUndoTrip?: () => void;
  onShareTrip: (explicitPassIds?: string[]) => void;
  onExportMarkdown: () => void;
  onPrintItinerary: () => void;
  onSetPanelContext: (ctx: MapPanelContext) => void;
  onSetMapPassIds: (ids: string[]) => void;
  onToggleMapPass: (passId: string) => void;
  onInspectPass: (pass: PassItem) => void;
  onComparePasses: (passIds: string[]) => void;
  onGoToAllPasses: () => void;
  onGoToSavingsTab: () => void;
}

const PASS_BY_ID: Record<string, PassItem> = Object.fromEntries(
  ALL_PASSES.map((p) => [p.id, p])
);

const SPOT_BADGE_META: Record<
  SpotCategory,
  { label: string; className: string }
> = {
  scenic: { label: '景区', className: 'bg-sky-50 text-sky-700' },
  shrine: { label: '寺社', className: 'bg-rose-50 text-[#C9402C]' },
  onsen: { label: '温泉', className: 'bg-amber-50 text-amber-800' },
  theme_park: { label: '乐园', className: 'bg-fuchsia-50 text-fuchsia-700' },
  ski: { label: '滑雪', className: 'bg-cyan-50 text-cyan-800' },
};

const QUICK_PLACES: { label: string; stationId: string }[] = [
  { label: '东京迪士尼', stationId: 'maihama' },
  { label: 'USJ 环球影城', stationId: 'usj' },
  { label: '清水寺', stationId: 'kiyomizu-gojo' },
  { label: '镰仓高校前', stationId: 'kamakura-kokomae' },
  { label: '河口湖 / 富士山', stationId: 'kawaguchiko' },
  { label: '上高地', stationId: 'kamikochi' },
  { label: '白川乡', stationId: 'shirakawago' },
  { label: '银山温泉', stationId: 'ginzan-onsen' },
  { label: '富田农场', stationId: 'nakafurano' },
  { label: '由布院', stationId: 'yufuin' },
];

const REGION_JUMP_CHIPS: { label: string; region: RegionId | 'all' }[] = [
  { label: '全国', region: 'all' },
  { label: '关东', region: 'kanto' },
  { label: '关西', region: 'kansai' },
  { label: '中部北陆', region: 'chubu' },
  { label: '北海道', region: 'hokkaido' },
  { label: '东北', region: 'tohoku' },
  { label: '中国山阴', region: 'chugoku' },
  { label: '四国', region: 'shikoku' },
  { label: '九州', region: 'kyushu' },
  { label: '冲绳', region: 'okinawa' },
];

const SPOT_FILTER_CHIPS: {
  id: MapSpotFilter;
  label: string;
  dotColor: string;
  activeClass: string;
}[] = [
  {
    id: 'all',
    label: '全部',
    dotColor: '#1B365D',
    activeClass: 'bg-[#1C1917] text-white border-[#1C1917]',
  },
  {
    id: 'onsen',
    label: '温泉',
    dotColor: '#D97706',
    activeClass: 'bg-amber-600 text-white border-amber-600',
  },
  {
    id: 'shrine',
    label: '寺社',
    dotColor: '#C9402C',
    activeClass: 'bg-[#C9402C] text-white border-[#C9402C]',
  },
  {
    id: 'theme_park',
    label: '乐园',
    dotColor: '#DB2777',
    activeClass: 'bg-pink-600 text-white border-pink-600',
  },
  {
    id: 'ski',
    label: '滑雪',
    dotColor: '#0284C7',
    activeClass: 'bg-sky-600 text-white border-sky-600',
  },
  {
    id: 'scenic',
    label: '景区',
    dotColor: '#0D9488',
    activeClass: 'bg-teal-600 text-white border-teal-600',
  },
  {
    id: 'airport',
    label: '机场',
    dotColor: '#C9402C',
    activeClass: 'bg-rose-700 text-white border-rose-700',
  },
];

const SPOT_FILTER_COUNTS: Record<MapSpotFilter, number> = {
  all: MAP_STATIONS.length,
  onsen: MAP_STATIONS.filter((s) => s.spotType === 'onsen').length,
  shrine: MAP_STATIONS.filter((s) => s.spotType === 'shrine').length,
  theme_park: MAP_STATIONS.filter((s) => s.spotType === 'theme_park').length,
  ski: MAP_STATIONS.filter((s) => s.spotType === 'ski').length,
  scenic: MAP_STATIONS.filter((s) => s.spotType === 'scenic').length,
  airport: MAP_STATIONS.filter((s) => Boolean(s.isAirport)).length,
};

export function HomeMapView({
  currency,
  cnyRate,
  mapPassIds,
  panelContext,
  tripStops,
  tripDays,
  evaluation: tripEval,
  onPreviewRoute,
  onImport,
  onAddTripStop,
  onRemoveTripStopAt,
  onUpdateTripStopDay,
  onMoveTripStop,
  onClearTripStops,
  onSetTripStops,
  onSetTripDays,
  onUndoTrip,
  onShareTrip,
  onExportMarkdown,
  onPrintItinerary,
  onSetPanelContext,
  onSetMapPassIds,
  onToggleMapPass,
  onInspectPass,
  onComparePasses,
  onGoToAllPasses,
  onGoToSavingsTab,
}: HomeMapViewProps) {
  const [originQuery, setOriginQuery] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [activeRegion, setActiveRegion] = useState<RegionId | 'all'>('all');
  const [spotFilter, setSpotFilter] = useState<MapSpotFilter>('all');
  const [operatorFilter, setOperatorFilter] = useState<MapOperatorFilter>('all');
  const [quickPinMode, setQuickPinMode] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const lastCommitAtRef = useRef<number>(0);

  // Close dropdown on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setIsFocused(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // Global "/" shortcut focuses map search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (e.key === 'Escape' && isFocused) {
        setIsFocused(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFocused]);

  // Autocomplete stations matching inputValue (typing does NOT filter/pop until confirmed!)
  const routeSuggestion = useMemo(() => parseRoute(inputValue), [inputValue]);
  const stationSuggestions = useMemo(() => findPlaces(inputValue, 7), [inputValue]);

  const visitor = tripEval.preferences.visitor;
  const available = useMemo(() => ALL_PASSES.filter(p => !p.archived && eligibleFor(p, visitor)), [visitor]);
  // Autocomplete passes matching inputValue
  const passSuggestions = useMemo(() => {
    if (!inputValue.trim()) return [];
    return available.filter((p) => matchesSearch(p, inputValue))
      .sort((a, b) => b.popularity - a.popularity)
      .slice(0, 4);
  }, [inputValue, available]);

  const flatActions = useMemo(() => {
    const trimmed = inputValue.trim();
    if (!trimmed) return [];
    const list: Array<
      | { type: 'search'; term: string }
      | { type: 'station'; station: MapStation }
      | { type: 'pass'; pass: PassItem }
    > = [{ type: 'search', term: trimmed }];
    for (const item of stationSuggestions)
      list.push({ type: 'station', station: item.station });
    for (const p of passSuggestions) list.push({ type: 'pass', pass: p });
    return list;
  }, [inputValue, stationSuggestions, passSuggestions]);

  useEffect(() => {
    setActiveIdx(-1);
  }, [inputValue]);

  // Ensure autocomplete dropdown closes whenever a new panel selection is committed
  useEffect(() => {
    setOriginQuery(null);
    if (panelContext.kind !== 'none') {
      setIsFocused(false);
    }
    if (panelContext.kind !== 'trip') {
      setQuickPinMode(false);
    }
  }, [panelContext]);

  // Action: pick a station on the map or from autocomplete -> quick-add if quickPinMode is ON, else pop passes!
  const handleSelectStation = (station: MapStation) => {
    lastCommitAtRef.current = Date.now();
    setIsFocused(false);
    inputRef.current?.blur();
    if (quickPinMode && panelContext.kind === 'trip') {
      onAddTripStop(station.id);
      return;
    }
    onSetPanelContext({ kind: 'station', stationId: station.id });
    // Keep overlaid passes if user already overlaid something covering this station;
    // otherwise keep map focused cleanly on the station until they click a pass to draw it
    const coveringIds = new Set(
      getPassesCoveringStation(station.id).filter(h => eligibleFor(h.pass, visitor)).map((h) => h.pass.id)
    );
    if (!mapPassIds.some((id) => coveringIds.has(id))) {
      onSetMapPassIds([]);
    }
  };

  // Action: commit search query -> pop matching passes & auto-highlight the top matching pass
  const handleCommitSearch = (raw: string) => {
    const q = raw.trim();
    if (!q) return;
    lastCommitAtRef.current = Date.now();
    setIsFocused(false);
    inputRef.current?.blur();

    // If query matches a station cleanly (exact name/alias OR unique station match when no pass name matches directly),
    // fly directly to that station at fine zoom and pop all covering passes!
    if (looksLikeItinerary(q)) {
      onImport(q);
      return;
    }
    const route = parseRoute(q);
    if (route) {
      onPreviewRoute(route);
      return;
    }
    const exactStation = exactPlace(q);
    const directStation =
      exactStation ??
      (stationSuggestions.length === 1 && passSuggestions.length === 0
        ? stationSuggestions[0].station
        : undefined);

    if (directStation) {
      setInputValue(directStation.name);
      onSetPanelContext({ kind: 'station', stationId: directStation.id });
      onSetMapPassIds([]);
      return;
    }

    setInputValue(q);

    const matched = available.filter((p) => matchesSearch(p, q)).sort(
      (a, b) => b.popularity - a.popularity
    );
    onSetPanelContext({ kind: 'search', query: q });
    if (matched.length > 0) {
      const preferred =
        matched.find((p) => !p.regions.includes('nationwide')) ?? matched[0];
      onSetMapPassIds([preferred.id]);
    } else {
      onSetMapPassIds([]);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown' && flatActions.length > 0) {
      e.preventDefault();
      setIsFocused(true);
      setActiveIdx((i) => (i + 1) % flatActions.length);
      return;
    }
    if (e.key === 'ArrowUp' && flatActions.length > 0) {
      e.preventDefault();
      setIsFocused(true);
      setActiveIdx((i) => (i <= 0 ? flatActions.length - 1 : i - 1));
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIdx >= 0 && flatActions[activeIdx]) {
        const chosen = flatActions[activeIdx];
        if (chosen.type === 'station') {
          setInputValue(chosen.station.name);
          handleSelectStation(chosen.station);
        } else if (chosen.type === 'pass') {
          setIsFocused(false);
          onSetMapPassIds([chosen.pass.id]);
          onSetPanelContext({
            kind: 'passes',
            title: chosen.pass.name,
            passIds: [chosen.pass.id],
          });
        } else {
          handleCommitSearch(chosen.term);
        }
      } else {
        handleCommitSearch(inputValue);
      }
    }
  };

  // Live multi-day itinerary evaluation for map-selected stops
  const tripStopIds = useMemo(
    () => tripStops.map((s) => s.stationId),
    [tripStops]
  );
  const tripLegs = tripEval.legs;

  // Only label a same-day stop when it matches a known connection.
  const transferStops = useMemo(() => new Set(tripLegs.flatMap((leg, i) => {
    const before = tripLegs[i - 1];
    if (!before || before.day !== leg.day || before.fromId === leg.toId) return [];
    return routeChoices(before.fromId, leg.toId).some(({ ids }) => ids.length === 3 && ids[1] === leg.fromId) ? [i] : [];
  })), [tripLegs]);

  // Compute popped panel data
  const panelData = useMemo(() => {
    if (panelContext.kind === 'none' || panelContext.kind === 'trip') return null;

    if (panelContext.kind === 'station') {
      const station = STATION_BY_ID[panelContext.stationId];
      if (!station) return null;
      const hits = getPassesCoveringStation(station.id).filter(h => eligibleFor(h.pass, visitor)).sort(
        (a, b) => getMinAdultPrice(a.pass) - getMinAdultPrice(b.pass)
      );
      return {
        title: station.name,
        subtitle: `${station.jaName} · 共 ${hits.length} 款通票关联此站`,
        isAirport: Boolean(station.isAirport),
        spotType: station.spotType,
        badgeText: '点击通票在地图画线',
        items: hits.map((h) => ({
          pass: h.pass,
          access: h.access,
        })),
      };
    }

    if (panelContext.kind === 'search') {
      const matched = available.filter((p) =>
        matchesSearch(p, panelContext.query)
      ).sort((a, b) => b.popularity - a.popularity);
      return {
        title: `搜索“${panelContext.query}”`,
        subtitle: `共匹配 ${matched.length} 款相关通票`,
        isAirport: false,
        spotType: undefined,
        badgeText: '点击通票在地图画线',
        items: matched.map((p) => ({
          pass: p,
          access:
            p.expressPolicy === 'surcharge_needed'
              ? ('surcharge' as const)
              : ('included' as const),
        })),
      };
    }

    // kind === 'passes'
    const passes = panelContext.passIds
      .map((id) => PASS_BY_ID[id])
      .filter((p): p is PassItem => Boolean(p));
    return {
      title: panelContext.title,
      subtitle: `已选中 ${passes.length} 款通票并在地图高亮`,
      isAirport: false,
      spotType: undefined,
      badgeText: '地图联动展示',
      items: passes.map((p) => ({
        pass: p,
        access:
          p.expressPolicy === 'surcharge_needed'
            ? ('surcharge' as const)
            : ('included' as const),
      })),
    };
  }, [panelContext, available, visitor]);

  const overlaidPasses = mapPassIds
    .map((id) => PASS_BY_ID[id])
    .filter((p): p is PassItem => Boolean(p));

  const selectedStationId =
    panelContext.kind === 'station' ? panelContext.stationId : null;

  const isTripPanelOpen = panelContext.kind === 'trip';
  const [dayFilter, setDayFilter] = useState(0);
  const [hits, setHits] = useState<number[]>([]);
  const [rideIndex, setRideIndex] = useState(0);
  const rideDays = [...new Set(tripLegs.map(leg => leg.day))];
  const tripDay = isTripPanelOpen && rideDays.includes(dayFilter) ? dayFilter : 0;
  const visibleLegs = tripLegs.filter(l => !tripDay || l.day === tripDay);
  const selectedRide = tripLegs[hits[rideIndex]];
  const dayCash = visibleLegs.reduce((n,l) => n + groupLegFare(l, tripEval.travelers), 0);
  useEffect(() => {
    if (!isTripPanelOpen) { setDayFilter(0); setHits([]); }
  }, [isTripPanelOpen]);
  useEffect(() => { setHits([]); }, [tripStops]);
  const isPanelOpen = panelData !== null || isTripPanelOpen;

  const fmtMoney = (jpy: number) =>
    currency === 'JPY' ? formatJpy(jpy) : formatCny(jpy, cnyRate);

  return (
    <div className="relative min-h-[340px] w-full flex-1 overflow-hidden bg-[#EBF0F4]">
      {/* Full-Bleed Interactive Map */}
      <Suspense fallback={<div className="grid h-full place-items-center text-sm text-stone-500">正在加载地图…</div>}>
      <JapanPassMap
        selectedPassIds={mapPassIds}
        activeRegion={activeRegion}
        spotFilter={spotFilter}
        operatorFilter={operatorFilter}
        selectedStationId={selectedStationId}
        focusStationId={selectedStationId}
        tripStopIds={tripStopIds}
        tripLegs={tripEval.legs}
        tripDay={tripDay}
        onTripLegSelect={indices => {
          setHits(indices);
          setRideIndex(0);
          onSetPanelContext({kind: 'trip'});
        }}
        tripCamera={isTripPanelOpen ? quickPinMode ? 'manual' : 'fit' : undefined}
        onStationSelect={handleSelectStation}
        hideBottomHint
        legendPosition="bottom-left"
        controlsShiftLeft={isPanelOpen}
        className="h-full w-full"
      />

      </Suspense>

      {/* Floating Top-Left / Center Search Overlay */}
      <div
        ref={searchBoxRef}
        className={`pointer-events-none absolute left-3 right-3 top-3 z-20 transition-all duration-300 sm:left-4 sm:top-4 ${
          isPanelOpen ? 'lg:right-[416px]' : 'lg:right-4'
        }`}
      >
        <div className="pointer-events-auto mx-auto max-w-xl">
          {/* Spotlight Search Bar */}
          <div
            onClick={() => inputRef.current?.focus()}
            className={`flex cursor-text items-center gap-2 rounded-2xl border bg-white/96 px-3.5 py-2 shadow-[0_10px_32px_-10px_rgba(28,25,23,0.22)] backdrop-blur-md transition-all ${
              isFocused
                ? 'border-[#1B365D] ring-4 ring-[#1B365D]/12'
                : 'border-[#E7E5E0] hover:border-[#1B365D]/45'
            }`}
          >
            <Search className="h-4 w-4 shrink-0 text-[#1B365D]" />
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onFocus={() => {
                if (Date.now() - lastCommitAtRef.current < 350) return;
                setIsFocused(true);
              }}
              onClick={() => setIsFocused(true)}
              onChange={(e) => {
                setInputValue(e.target.value);
                setIsFocused(true);
              }}
              onKeyDown={handleKeyDown}
              onPaste={e => preserveTripRows(e, setInputValue)}
              placeholder={`搜景点、通票或路线，如 关西机场到京都`}
              className="w-full min-w-0 bg-transparent py-1 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none"
            />

            {inputValue && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setInputValue('');
                }}
                aria-label="清空输入"
                className="rounded-full p-1 text-[#A8A29E] transition hover:bg-[#F5F3EF] hover:text-[#1C1917]"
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
                  handleCommitSearch(inputValue);
                }}
                className="shrink-0 rounded-xl bg-[#1B365D] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#142847]"
              >
                搜索
              </motion.button>
            ) : (
              <kbd className="hidden shrink-0 rounded-md border border-[#E7E5E0] bg-[#FAF9F6] px-2 py-0.5 font-mono text-[11px] font-medium text-[#A8A29E] sm:inline-block">
                /
              </kbd>
            )}
          </div>

          {/* Autocomplete Dropdown (only while focused) */}
          <AnimatePresence>
            {isFocused && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.99 }}
                transition={{ duration: 0.14 }}
                className="mt-2 overflow-hidden rounded-2xl border border-[#E7E5E0] bg-white/98 shadow-2xl backdrop-blur-md"
              >
                {inputValue.trim() ? (
                  <div className="max-h-[60vh] overflow-y-auto p-2">
                    {/* Commit full search */}
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIdx(0)}
                      onClick={() => handleCommitSearch(inputValue)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition ${
                        activeIdx === 0
                          ? 'bg-[#1B365D]/[0.09]'
                          : 'hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2 text-[#44403C]">
                        <Search className="h-3.5 w-3.5 shrink-0 text-[#1B365D]" />
                        <span className="shrink-0">{looksLikeItinerary(inputValue) ? '按天导入' : routeSuggestion ? '路线比价' : '搜索'}</span>
                        <strong className="truncate font-bold text-[#1C1917]">{inputValue.trim()}</strong>
                      </span>
                      <span className="shrink-0 text-[11px] font-semibold text-[#1B365D]">
                        回车确认
                      </span>
                    </button>

                    {/* Matching Map Stations / Places */}
                    {stationSuggestions.length > 0 && (
                      <div className="mt-1.5 border-t border-[#F1EFEA] pt-1.5">
                        <div className="px-3 pb-1 text-[10px] font-semibold text-[#78716C]">
                          地图地点联想（点选定位并弹出可用通票）
                        </div>
                        {stationSuggestions.map(({ station: st, matchedAlias }, idx) => {
                          const actionIdx = 1 + idx;
                          const hitsCount = getPassesCoveringStation(
                            st.id
                          ).filter(h => eligibleFor(h.pass, visitor)).length;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onMouseEnter={() => setActiveIdx(actionIdx)}
                              onClick={() => {
                                setInputValue(st.name);
                                handleSelectStation(st);
                              }}
                              className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                                activeIdx === actionIdx
                                  ? 'bg-[#1B365D]/[0.08]'
                                  : 'hover:bg-[#FAF9F6]'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                {st.isAirport ? (
                                  <Plane className="h-3.5 w-3.5 shrink-0 text-[#C9402C]" />
                                ) : (
                                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1B365D]" />
                                )}
                                <span className="truncate text-sm font-semibold text-[#1C1917]">
                                  <HighlightText
                                    text={st.name}
                                    query={inputValue}
                                  />
                                </span>
                                {st.spotType && (
                                  <span
                                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${SPOT_BADGE_META[st.spotType].className}`}
                                  >
                                    {SPOT_BADGE_META[st.spotType].label}
                                  </span>
                                )}
                                {matchedAlias && (
                                  <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                    {matchedAlias}
                                  </span>
                                )}
                                {getStationOperators(st.id)
                                  .slice(0, 2)
                                  .map((op) => (
                                    <span
                                      key={op.shortName}
                                      className="hidden shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-bold text-white sm:inline-block"
                                      style={{ backgroundColor: op.color }}
                                    >
                                      {op.shortName}
                                    </span>
                                  ))}
                                <span className="truncate text-[11px] text-[#A8A29E]">
                                  {st.jaName}
                                </span>
                              </div>
                              <span className="shrink-0 text-xs font-semibold text-[#1B365D]">
                                {hitsCount} 款通票
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Matching Passes */}
                    {passSuggestions.length > 0 && (
                      <div className="mt-1.5 border-t border-[#F1EFEA] pt-1.5">
                        <div className="px-3 pb-1 text-[10px] font-semibold text-[#78716C]">
                          直达通票线路（点选在地图画出覆盖范围）
                        </div>
                        {passSuggestions.map((p, idx) => {
                          const actionIdx =
                            1 + stationSuggestions.length + idx;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onMouseEnter={() => setActiveIdx(actionIdx)}
                              onClick={() => {
                                setIsFocused(false);
                                onSetMapPassIds([p.id]);
                                onSetPanelContext({
                                  kind: 'passes',
                                  title: p.name,
                                  passIds: [p.id],
                                });
                              }}
                              className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                                activeIdx === actionIdx
                                  ? 'bg-[#1B365D]/[0.08]'
                                  : 'hover:bg-[#FAF9F6]'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: p.brandColor }}
                                />
                                <span className="truncate text-sm font-semibold text-[#1C1917]">
                                  <HighlightText
                                    text={p.name}
                                    query={inputValue}
                                  />
                                </span>
                              </div>
                              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#1B365D]">
                                {formatJpy(getMinAdultPrice(p))}起
                                <ChevronRight className="h-3.5 w-3.5 text-[#A8A29E]" />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#1B365D]">
                      <Route size={14} /> 热门路线比价
                      <button type="button" onClick={() => { setIsFocused(false); onImport(''); }}
                        className="ml-auto rounded-lg px-2 py-1 font-semibold text-[#AD3322] transition hover:bg-rose-50">粘贴多日行程</button>
                    </div>
                    <div className="mb-3 flex flex-wrap gap-1.5 border-b border-stone-100 pb-3">
                      {['关西机场 → 京都', '大阪 ↔ USJ', '东京 → 迪士尼'].map(label => (
                        <button key={label} onClick={() => handleCommitSearch(label)} className="rounded-lg bg-[#1B365D]/5 px-2.5 py-2 text-xs font-semibold text-[#1B365D] transition hover:bg-[#1B365D] hover:text-white">
                          {label}
                        </button>
                      ))}
                    </div>
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-[#78716C]">
                      <Sparkles className="h-3.5 w-3.5 text-[#C9402C]" />
                      热门目的地
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_PLACES.map((pl) => {
                        const st = STATION_BY_ID[pl.stationId];
                        if (!st) return null;
                        return (
                          <button
                            key={pl.stationId}
                            type="button"
                            onClick={() => handleSelectStation(st)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#E7E5E0] bg-[#FAF9F6] px-3 py-1 text-xs font-semibold text-[#44403C] transition hover:border-[#1B365D] hover:bg-[#1B365D] hover:text-white"
                          >
                            <MapPin className="h-3 w-3" />
                            {pl.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Compact Region Jump Pills right under search bar */}
          <div className="no-scrollbar mt-2 flex items-center justify-start gap-1.5 overflow-x-auto pb-0.5 pr-4 [mask-image:linear-gradient(to_right,black_90%,transparent)] sm:justify-center sm:pr-0 sm:[mask-image:none]">
            {REGION_JUMP_CHIPS.map((chip) => {
              const active =
                activeRegion === chip.region &&
                mapPassIds.length === 0 &&
                !selectedStationId;
              return (
                <button
                  key={chip.region}
                  type="button"
                  onClick={() => {
                    setActiveRegion(chip.region);
                    onSetMapPassIds([]);
                    onSetPanelContext({ kind: 'none' });
                  }}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur-md transition ${
                    active
                      ? 'bg-[#1B365D] text-white'
                      : 'border border-[#E7E5E0]/90 bg-white/92 text-[#44403C] hover:border-[#1B365D]/40 hover:bg-white hover:text-[#1B365D]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          {/* Scenic Category Spotlight Filter Layer Strip */}
          <div className="no-scrollbar mt-1.5 flex items-center justify-start gap-1.5 overflow-x-auto pb-0.5 pr-4 [mask-image:linear-gradient(to_right,black_90%,transparent)] sm:flex-wrap sm:justify-center sm:overflow-visible sm:pr-0 sm:[mask-image:none]">
            {SPOT_FILTER_CHIPS.map((chip) => {
              const active = spotFilter === chip.id;
              const count = SPOT_FILTER_COUNTS[chip.id];
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() =>
                    setSpotFilter((prev) =>
                      prev === chip.id && chip.id !== 'all' ? 'all' : chip.id
                    )
                  }
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow-xs backdrop-blur-md transition ${
                    active
                      ? chip.activeClass
                      : 'border-[#E7E5E0]/90 bg-white/90 text-[#57534E] hover:border-[#1C1917]/30 hover:bg-white hover:text-[#1C1917]'
                  }`}
                >
                  {chip.id !== 'all' && (
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: active ? '#FFFFFF' : chip.dotColor,
                      }}
                    />
                  )}
                  <span>{chip.label}</span>
                  <span
                    className={`font-mono text-[10px] ${
                      active ? 'text-white/85' : 'text-[#A8A29E]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
            <span className="mx-0.5 hidden h-4 w-px bg-[#D6D3CD] sm:inline-block" />
            {(
              [
                { id: 'JR', label: 'JR线', color: '#008B47' },
                { id: '私铁', label: '私铁', color: '#007ED5' },
                { id: '地铁', label: '地铁', color: '#00A7DB' },
                { id: '观光交通', label: '巴士渡轮', color: '#B45309' },
              ] as const
            ).map((op) => {
              const active = operatorFilter === op.id;
              return (
                <button
                  key={op.id}
                  type="button"
                  onClick={() =>
                    setOperatorFilter((prev) => (prev === op.id ? 'all' : op.id))
                  }
                  title={`高亮全国 ${op.label} 归属线路`}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold shadow-xs backdrop-blur-md transition ${
                    active
                      ? 'border-transparent text-white'
                      : 'border-[#E7E5E0]/90 bg-white/90 text-[#44403C] hover:bg-white hover:text-[#1C1917]'
                  }`}
                  style={active ? { backgroundColor: op.color } : undefined}
                >
                  <TrainFront
                    className="h-3 w-3"
                    style={!active ? { color: op.color } : undefined}
                  />
                  {op.label}
                </button>
              );
            })}
          </div>
          {/* Active Quick-Pin Mode Banner */}
          {quickPinMode && isTripPanelOpen && (
            <div className="mt-2 flex items-center justify-center">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#C9402C] px-3.5 py-1 text-[11px] font-bold text-white shadow-lg">
                <MousePointerClick className="h-3.5 w-3.5 shrink-0" />
                <span>连续选点模式已开启：直接点击地图任意车站即可一路连线</span>
                <button
                  type="button"
                  onClick={() => setQuickPinMode(false)}
                  className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] hover:bg-white/30"
                >
                  完成
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Gentle Onboarding Prompt OR Live Trip Summary Pill (when right panel is closed) */}
      <AnimatePresence>
        {!isPanelOpen && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-none absolute bottom-[68px] left-2.5 right-[60px] z-10 lg:bottom-12 sm:left-1/2 sm:right-auto sm:w-[calc(100%-2rem)] sm:max-w-xl sm:-translate-x-1/2"
          >
            {tripStopIds.length > 0 ? (
              <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border border-[#C9402C]/30 bg-white/96 px-3 py-2 shadow-lg backdrop-blur-md sm:px-3.5 sm:py-2.5">
                <button
                  type="button"
                  onClick={() => onSetPanelContext({ kind: 'trip' })}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-medium text-[#44403C]"
                >
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C9402C] text-[11px] font-extrabold text-white">
                    {tripStopIds.length}
                  </span>
                  <span className="truncate">
                    <span className="hidden sm:inline">我的行程已串 </span>
                    <strong className="text-[#1C1917]">
                      {tripStopIds.length} 站
                    </strong>
                    {tripEval.missingFares > 0 && <span className="ml-1 text-amber-800">· {tripEval.missingFares} 段待补价</span>}
                    {tripEval.cashTotalJpy > 0 && !tripEval.missingFares && (
                      <>
                        <span className="hidden sm:inline">
                          {' '}
                          · 单买约{' '}
                          <strong className="text-[#1B365D]">
                            {fmtMoney(tripEval.cashTotalJpy)}
                          </strong>
                        </span>
                        {tripEval.bestPlan && tripEval.bestPlan.savingJpy > 0 ? (
                          <span className="ml-1 font-extrabold text-emerald-700">
                            · 省 {fmtMoney(tripEval.bestPlan.savingJpy)}
                          </span>
                        ) : (
                          <span className="ml-1 font-bold text-[#1B365D] sm:hidden">
                            · {fmtMoney(tripEval.cashTotalJpy)}
                          </span>
                        )}
                      </>
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetPanelContext({ kind: 'trip' })}
                  className="shrink-0 rounded-full bg-[#C9402C] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#AD3322] sm:px-3 sm:text-xs"
                >
                  查看比价
                </button>
              </div>
            ) : (
              mapPassIds.length === 0 && (
                <div className="pointer-events-auto flex items-center justify-between gap-2.5 rounded-2xl border border-[#E7E5E0] bg-white/95 px-3.5 py-2.5 shadow-lg backdrop-blur-md">
                  <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-[#44403C]">
                    <Compass className="h-4 w-4 shrink-0 text-[#1B365D]" />
                    <span className="truncate">
                      点地图查票，搜两地比价
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSetPanelContext({ kind: 'trip' })}
                      className="inline-flex items-center gap-1 rounded-full bg-[#C9402C]/10 px-2.5 py-1 text-[11px] font-bold text-[#C9402C] transition hover:bg-[#C9402C] hover:text-white"
                    >
                      <Route className="h-3 w-3" />
                      创建行程
                    </button>
                    <button
                      type="button"
                      onClick={onGoToAllPasses}
                      className="hidden text-xs font-bold text-[#1B365D] hover:underline sm:inline-block"
                    >
                      全部 {ALL_PASSES.length} 款 →
                    </button>
                  </div>
                </div>
              )
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pop-Out Map Trip Builder & Real-Time Pass Optimizer Panel */}
      <AnimatePresence>
        {isTripPanelOpen && (
          <motion.aside
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 40 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            className="absolute bottom-9 left-3 right-3 z-30 flex max-h-[54vh] flex-col overflow-hidden rounded-2xl border border-[#E7E5E0] bg-white/98 shadow-2xl backdrop-blur-md lg:left-auto lg:right-4 lg:top-4 lg:max-h-none lg:w-[404px]"
          >
            {/* Trip Panel Header */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-[#E7E5E0] bg-[#FAF9F6] px-3 py-2.5">
              <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-[#1C1917]">
                <Route size={16} className="text-[#C9402C]"/>
                我的行程 <span className="text-xs font-medium text-stone-500">{tripStopIds.length} 站</span>
              </h2>
              <div className="flex shrink-0 items-center gap-1">
                {tripStops.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onShareTrip(
                          tripEval.bestPlan && tripEval.bestPlan.savingJpy > 0
                            ? tripEval.bestPlan.passes.map((p) => p.id)
                            : mapPassIds
                        )
                      }
                      title="复制当前行程与推荐通票分享链接"
                      className="inline-flex items-center gap-1 rounded-full bg-[#1B365D]/10 px-2 py-1 text-[11px] font-bold text-[#1B365D] transition hover:bg-[#1B365D] hover:text-white"
                    >
                      <Share2 className="h-3 w-3" />
                      分享
                    </button>
                    {tripLegs.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={onExportMarkdown}
                          title="复制 Markdown 行程省钱攻略"
                          className="inline-flex items-center gap-1 rounded-full border border-[#E7E5E0] bg-white px-2 py-1 text-[11px] font-semibold text-[#44403C] transition hover:border-[#1B365D] hover:text-[#1B365D]"
                        >
                          <FileText className="h-3 w-3" />
                          MD
                        </button>
                        <button
                          type="button"
                          onClick={onPrintItinerary}
                          title="打印或另存为 PDF 交通攻略单"
                          className="inline-flex items-center justify-center rounded-full border border-[#E7E5E0] bg-white p-1 text-[#44403C] transition hover:border-[#1B365D] hover:text-[#1B365D]"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onClearTripStops();
                        onSetMapPassIds([]);
                      }}
                      className="rounded-full px-2 py-1 text-[11px] font-semibold text-[#78716C] transition hover:bg-rose-50 hover:text-[#C9402C]"
                    >
                      清空
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => onSetPanelContext({ kind: 'none' })}
                  aria-label="关闭行程面板"
                  className="rounded-full border border-[#E7E5E0] bg-white p-1.5 text-[#57534E] transition hover:text-[#1C1917]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {tripLegs.length > 0 && <div className="shrink-0 border-b border-stone-100 bg-white px-3 py-2 text-xs text-[#1B365D]">
              <div className="flex items-center gap-2">
                <select aria-label="地图显示日期" value={tripDay} onChange={e => {setDayFilter(+e.target.value); setQuickPinMode(false); setHits([]);}}
                  className="min-w-0 rounded-lg border border-stone-200 bg-[#FAF9F6] p-1 font-semibold">
                  <option value={0}>全部日期</option>
                  {rideDays.map(day => <option value={day} key={day}>第 {day} 天</option>)}
                </select>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{background: tripDay ? tripColor(tripDay) : 'linear-gradient(90deg,#C9402C,#1B5496,#00765C)'}}/>
                <span>{visibleLegs.length} 段 · {visibleLegs.some(needsFare) ? '待补价' : '单买约 ' + fmtMoney(dayCash)}</span>
                {!selectedRide && <span className="ml-auto text-[10px] text-stone-500">点虚线查价</span>}
              </div>
              {selectedRide && <div className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-[#EFF4F9] p-2">
                <div className="min-w-0 flex-1 leading-relaxed">
                  <strong style={{color: tripColor(selectedRide.day)}}>D{selectedRide.day} · {selectedRide.fromName} → {selectedRide.toName}</strong>
                  <p>{selectedRide.modeLabel} · {needsFare(selectedRide) ? '待补价' : (selectedRide.isCustomFare ? '自填 ' : selectedRide.fareSource === 'estimate' ? '估价 ' : '单买 ') + fmtMoney(groupLegFare(selectedRide,tripEval.travelers))}</p>
                </div>
                {hits.length > 1 && <button type="button" className="shrink-0 hover:underline" onClick={() => setRideIndex((rideIndex+1)%hits.length)}>切换 {rideIndex+1}/{hits.length}</button>}
                <button type="button" aria-label="关闭路线票价" className="p-1 hover:text-[#C9402C]" onClick={() => setHits([])}><X size={14}/></button>
              </div>}
            </div>}
            {/* Days selector & Quick-Pin Mode Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1EFEA] bg-white px-4 py-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[#57534E]">
                  天数
                </span>
                <select aria-label="选择行程天数" value={tripDays} onChange={e => onSetTripDays(Number(e.target.value))}
                  className="rounded-full border border-stone-200 bg-[#FAF9F6] px-2 py-1 text-xs font-semibold text-[#1B365D] transition hover:bg-stone-100">
                  {Array.from({ length: 21 }, (_, i) => i + 1).map(d => <option key={d} value={d} disabled={tripStops.some(stop => stop.day > d)}>{d} 天</option>)}
                </select>
                {onUndoTrip && <button type="button" onClick={onUndoTrip}
                  className="rounded-full px-2 py-1 text-xs font-semibold text-[#1B365D] transition hover:bg-stone-100">撤销</button>}
              </div>
              <button
                type="button"
                onClick={() => { setDayFilter(0); setHits([]); setQuickPinMode(v => !v); }}
                title="开启后直接点击地图站点即可一路连续加站"
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold transition ${
                  quickPinMode
                    ? 'bg-[#C9402C] text-white shadow-xs'
                    : 'border border-[#C9402C]/30 bg-rose-50/70 text-[#C9402C] hover:bg-[#C9402C] hover:text-white'
                }`}
              >
                <MousePointerClick className="h-3 w-3" />
                {quickPinMode ? '连线选点中…' : '点地图加站'}
              </button>
            </div>

            {/* Scrollable Body */}
            <div key={tripDay} className="flex-1 space-y-3 overflow-y-auto p-3.5">
              {/* Verdict Card when >= 2 stops */}
              {!tripDay && tripLegs.length > 0 && (
                <div className="overflow-hidden rounded-xl bg-[#1B365D] p-3.5 text-white shadow-sm">
                  <div className="flex items-center justify-between text-[11px] text-white/75">
                    <span className="inline-flex items-center gap-1">
                      <Calculator className="h-3.5 w-3.5" />
                      {tripEval.preferences.held ? '已购通票 · 仅计另付' : '单买与通票比价'} · {travelersLabel(tripEval.travelers)}
                    </span>
                    {tripEval.bestPlan && tripEval.bestPlan.savingJpy > 0 && (
                      <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-extrabold text-[#1C1917]">
                        立省 {fmtMoney(tripEval.bestPlan.savingJpy)}
                      </span>
                    )}
                  </div>

                  {tripEval.missingFares ? (
                    <button onClick={onGoToSavingsTab} className="mt-2 text-left text-xs font-semibold text-amber-200 transition hover:text-white">
                      {tripEval.missingFares} 段交通自理 · 已知费用 {fmtMoney(tripEval.cashTotalJpy)} · 去补价 →
                    </button>
                  ) : tripEval.bestPlan && tripEval.bestPlan.savingJpy > 0 ? (
                    <>
                      <div className="mt-1.5 text-sm font-extrabold leading-snug">
                        {tripEval.bestPlan.passes.map((p) => p.name).join(' + ')}
                      </div>
                      {/* Optimal Pass Activation Day Window Badges */}
                      <div className="mt-2 flex flex-wrap gap-1">
                        {tripEval.bestPlan.activationWindows.map((win) => (
                          <span
                            key={win.passId}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 ring-1 ring-inset ring-emerald-300/30"
                          >
                            <CalendarDays className="h-3 w-3 shrink-0" />
                            {tripEval.bestPlan!.passes.length > 1
                              ? `${win.passName.replace(/（.*?）/g, '')}：${win.label}`
                              : `${win.variantLabel} · ${win.label}`}
                          </span>
                        ))}
                      </div>
                      <div className="mt-2 flex items-baseline justify-between rounded-lg bg-white/10 px-3 py-2 text-xs">
                        <div>
                          <span className="text-white/70">{tripEval.preferences.held ? '持券另付 ' : '用券总计 '}</span>
                          <strong className="text-base font-extrabold">
                            {fmtMoney(tripEval.bestPlan.totalCostJpy)}
                          </strong>
                        </div>
                        <div className="text-right text-[11px] text-white/75">
                          全单买 {fmtMoney(tripEval.cashTotalJpy)} · 总车程约{' '}
                          {formatDurationZh(tripEval.totalDurationMinutes)}
                        </div>
                      </div>
                      {tripEval.dailyPace.some(
                        (p) => p.paceLevel === 'overload' || p.paceLevel === 'tight'
                      ) && (
                        <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-400/20 px-2.5 py-1.5 text-[10.5px] leading-snug text-amber-100">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                          <span>
                            {tripEval.dailyPace
                              .filter(
                                (p) =>
                                  p.paceLevel === 'overload' ||
                                  p.paceLevel === 'tight'
                              )
                              .map(
                                (p) =>
                                  `D${p.day} ${p.paceLabel}（${formatDurationZh(p.totalMinutes)}）`
                              )
                              .join(' · ')}
                          </span>
                        </div>
                      )}
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onSetMapPassIds(
                              tripEval.bestPlan!.passes.map((p) => p.id)
                            )
                          }
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-white px-3 py-1.5 text-[11px] font-bold text-[#1B365D] transition hover:bg-[#FAF9F6]"
                        >
                          <Layers className="h-3.5 w-3.5" />
                          在地图叠加推荐通票
                        </button>
                        <button
                          type="button"
                          onClick={onGoToSavingsTab}
                          className="rounded-lg border border-white/25 bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-white/20"
                        >
                          详细账单 →
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="mt-1.5">
                      <div className="text-xs font-extrabold text-amber-300">
                        {tripEval.preferences.held ? '已购通票未覆盖本次行程' : '建议单独购票'}
                      </div>
                      <p className="mt-0.5 text-[11px] text-white/80">
                        单买总计约 {fmtMoney(tripEval.cashTotalJpy)}
                        ，暂未找到更省的通票。
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Ordered Stops + Per-Leg Coverage */}
              {tripStopIds.length > 0 ? (
                <div className="rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#1C1917]">
                      {tripDay ? '第 ' + tripDay + ' 天 · ' + travelersLabel(tripEval.travelers) : '行程停靠顺序（点击地图或搜索继续加站）'}
                    </span>
                    <span className="text-[11px] font-semibold text-[#57534E]">
                      {tripDay ? <button type="button" onClick={() => {setDayFilter(0); setHits([]);}}
                        className="text-[#1B365D] hover:underline">查看全程比价 →</button> :
                        (tripEval.missingFares ? '已知 ' : '单买 ') + fmtMoney(tripEval.cashTotalJpy)}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {tripStops.map((stop, idx) => {
                      const st = STATION_BY_ID[stop.stationId];
                      if (!st) return null;
                      if (tripDay && tripLegs[idx]?.day !== tripDay && tripLegs[idx-1]?.day !== tripDay) return null;
                      const leg = !tripDay || tripLegs[idx]?.day === tripDay ? tripLegs[idx] : undefined;
                      const legStatus =
                        tripEval.bestPlan && tripEval.bestPlan.savingJpy > 0
                          ? tripEval.bestPlan.legBreakdown[idx]
                          : undefined;

                      return (
                        <div key={`${stop.stationId}-${idx}`}>
                          <div className="flex items-center justify-between gap-1.5 rounded-lg bg-white px-2 py-1.5 ring-1 ring-inset ring-[#E7E5E0]">
                            <div className="flex min-w-0 flex-1 items-center gap-1.5">
                              <span style={{backgroundColor: tripColor(tripDay || stop.day)}} className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-extrabold text-white">
                                {idx + 1}
                              </span>
                              {tripDay && stop.day !== tripDay ? <span className="shrink-0 text-[10px] font-bold text-[#1B365D]">出发</span> : <select
                                value={stop.day}
                                onChange={(e) =>
                                  onUpdateTripStopDay(idx, Number(e.target.value))
                                }
                                title="调整日期时会同步相邻站点，保持行程顺序"
                                aria-label={`第 ${idx + 1} 站天数`}
                                className="shrink-0 rounded bg-[#1B365D]/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#1B365D] focus:outline-none"
                              >
                                {Array.from(
                                  { length: Math.max(tripDays, stop.day) },
                                  (_, dIdx) => dIdx + 1
                                ).map((d) => (
                                  <option key={d} value={d}>
                                    D{d}
                                  </option>
                                ))}
                              </select>}
                              {transferStops.has(idx) && <span className="shrink-0 rounded bg-amber-50 px-1 text-[10px] text-amber-800">换乘</span>}
                              <span className="truncate text-xs font-bold text-[#1C1917]">
                                {st.name}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-0.5">
                              {idx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onMoveTripStop(idx, -1)}
                                  aria-label={`上移 ${st.name}`}
                                  className="rounded p-0.5 text-[#A8A29E] transition hover:bg-[#F5F3EF] hover:text-[#1C1917]"
                                >
                                  <ChevronUp className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {idx < tripStops.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() => onMoveTripStop(idx, 1)}
                                  aria-label={`下移 ${st.name}`}
                                  className="rounded p-0.5 text-[#A8A29E] transition hover:bg-[#F5F3EF] hover:text-[#1C1917]"
                                >
                                  <ChevronDown className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onRemoveTripStopAt(idx)}
                                aria-label={`移除第 ${idx + 1} 站 ${st.name}`}
                                className="rounded-full p-1 text-[#A8A29E] transition hover:bg-rose-50 hover:text-[#C9402C]"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>

                          {leg && (
                            <div className="my-1 ml-3 flex items-center justify-between gap-2 border-l-2 border-dashed border-[#D6D3CD] pl-3 text-[10px] text-[#78716C]">
                              <span className="inline-flex min-w-0 flex-wrap items-center gap-1">
                                <span style={{color: tripColor(leg.day)}}>D{leg.day}</span>
                                {leg.operators[0] && (
                                  <span
                                    className="rounded px-1 py-0.2 text-[9px] font-bold text-white"
                                    style={{
                                      backgroundColor: leg.operators[0].color,
                                    }}
                                  >
                                    {leg.operators[0].shortName}
                                  </span>
                                )}
                                <span className="truncate">
                                  {leg.modeLabel} ·{' '}
                                  {!!leg.routeSteps.length && <><Clock className="inline h-2.5 w-2.5 align-text-top text-[#78716C]" />{' '}
                                  {formatDurationZh(leg.durationMinutes)} ·{' '}</>}
                                  <strong className="text-[#44403C]">
                                    {needsFare(leg) ? '待补价' : fmtMoney(groupLegFare(leg, tripEval.travelers))}
                                  </strong>
                                </span>
                              </span>
                              {legStatus && (
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 font-bold ${
                                    legStatus.status === 'included'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : legStatus.status === 'surcharge'
                                        ? 'bg-amber-50 text-amber-800'
                                        : 'bg-[#F5F3EF] text-[#78716C]'
                                  }`}
                                >
                                  {legStatus.status === 'included'
                                    ? legStatus.cashJpy > 0 ? `儿童另购 ${fmtMoney(legStatus.cashJpy)}` : '通票全包'
                                    : legStatus.status === 'surcharge'
                                      ? `补券 ${fmtMoney(legStatus.surchargeJpy)}`
                                      : '需单买'}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#D6D3CD] bg-[#FAF9F6] p-4 text-center text-xs text-[#78716C]">
                  尚未添加行程站点。你可以在地图上点选任意城市/景区并点「+ 加入本次行程」，或直接载入下方经典景区串联模板：
                </div>
              )}

              {/* 1-Click Scenic Multi-Stop Presets */}
              <div>
                <div className="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-[#57534E]">
                  <Sparkles className="h-3.5 w-3.5 text-[#C9402C]" />
                  一键试算经典景区多站连线
                </div>
                <div className="space-y-1.5">
                  {MAP_STOP_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onSetTripStops(preset.stops, preset.tripDays);
                        const legs = buildLegsFromStopSequence(preset.stops);
                        const ev = evaluateCustomStationTrip(legs, preset.tripDays, tripEval.travelers, tripEval.startDate, tripEval.preferences);
                        if (ev.bestPlan && ev.bestPlan.savingJpy > 0) {
                          onSetMapPassIds(ev.bestPlan.passes.map((p) => p.id));
                        } else {
                          onSetMapPassIds([]);
                        }
                      }}
                      className="flex w-full flex-col rounded-xl border border-[#E7E5E0] bg-white px-3 py-2 text-left transition hover:border-[#1B365D]/45 hover:bg-[#FAF9F6]"
                    >
                      <span className="text-xs font-bold text-[#1C1917]">
                        {preset.name}
                      </span>
                      <span className="mt-0.5 line-clamp-1 text-[11px] text-[#78716C]">
                        {preset.subtitle}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Pop-Out Matching Passes Panel (Desktop: Right Floating Sheet; Mobile: Bottom Sheet) */}
      <AnimatePresence>
        {!isTripPanelOpen && panelData && (
          <motion.aside
            initial={{ opacity: 0, x: 40, y: 0 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, x: 40, y: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            className={`absolute bottom-9 left-3 right-3 z-30 flex max-h-[54vh] flex-col overflow-hidden rounded-2xl border border-[#E7E5E0] bg-white/98 shadow-2xl backdrop-blur-md lg:left-auto lg:right-4 lg:top-4 lg:max-h-none lg:w-[392px] ${panelData.items.length === 0 ? 'lg:bottom-auto lg:max-h-[calc(100%-52px)]' : ''}`}
          >
            {/* Panel Header */}
            <div className="flex items-start justify-between gap-2 border-b border-[#E7E5E0] bg-[#FAF9F6] px-4 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  {panelData.isAirport ? (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#C9402C] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      <Plane className="h-2.5 w-2.5" />
                      机场
                    </span>
                  ) : panelData.spotType ? (
                    <span
                      className={`inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[10px] font-bold ${SPOT_BADGE_META[panelData.spotType].className}`}
                    >
                      {SPOT_BADGE_META[panelData.spotType].label}
                    </span>
                  ) : (
                    <MapPin className="h-4 w-4 shrink-0 text-[#1B365D]" />
                  )}
                  <h2 className="truncate text-[15px] font-extrabold text-[#1C1917]">
                    {panelData.title}
                  </h2>
                  {selectedStationId && <FavoriteButton item={'station:' + selectedStationId} />}
                </div>
                <p className="mt-0.5 text-xs text-[#78716C]">
                  {panelData.subtitle}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setInputValue('');
                  setIsFocused(false);
                  onSetPanelContext({ kind: 'none' });
                  onSetMapPassIds([]);
                }}
                aria-label="关闭通票面板"
                title="关闭面板并清空当前线路"
                className="rounded-full border border-[#E7E5E0] bg-white p-1.5 text-[#57534E] transition hover:border-[#1C1917]/30 hover:text-[#1C1917]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div key={selectedStationId} className="min-h-0 overflow-y-auto overscroll-contain lg:flex lg:flex-1 lg:flex-col">
            {/* Add-to-Trip Action Strip + Station Railway Operators & Lines (when viewing a station) */}
            {panelContext.kind === 'station' && (() => {
              const target = STATION_BY_ID[panelContext.stationId];
              const origins = findPlaces(originQuery ?? '', 5).filter(hit => hit.station.id !== target.id);
              const compareFrom = (from: MapStation) => {
                setOriginQuery(null);
                onPreviewRoute({ from, to: target, roundTrip: false });
              };
              const stOps = getStationOperators(panelContext.stationId);
              const stLines = getStationLines(panelContext.stationId);
              return (
                <>
                  <div className="flex items-center justify-between gap-2 border-b border-[#F1EFEA] bg-white px-4 py-2">
                    <button
                      type="button"
                      onClick={() => onAddTripStop(panelContext.stationId)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#C9402C] px-3 py-1 text-[11px] font-bold text-white shadow-2xs transition hover:bg-[#AD3322]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {tripStopIds.includes(panelContext.stationId)
                        ? '再次加入'
                        : '加入行程'}
                    </button>
                    {tripStopIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onSetPanelContext({ kind: 'trip' })}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1B365D] hover:underline"
                      >
                        <Route className="h-3.5 w-3.5" />
                        行程 ({tripStopIds.length})
                      </button>
                    )}
                    <button type="button" aria-expanded={originQuery !== null}
                        onClick={() => setOriginQuery(originQuery === null ? '' : null)}
                        className="rounded-full bg-[#1B365D]/5 px-3 py-1.5 text-xs font-bold text-[#1B365D] transition hover:bg-[#1B365D]/10">
                      {originQuery === null ? '查到这里的费用' : '收起'}
                    </button>
                  </div>

                  {originQuery !== null && (
                    <div className="max-h-[30dvh] shrink-0 overflow-y-auto border-b border-stone-100 px-4 py-2">
                      <input autoFocus value={originQuery} placeholder="从哪里出发？输入车站或景点"
                        onChange={event => setOriginQuery(event.target.value)}
                        onKeyDown={event => {
                          if (event.nativeEvent.isComposing) return;
                          if (event.key === 'Enter' && origins[0]) {
                            event.preventDefault();
                            compareFrom(origins[0].station);
                          }
                          if (event.key === 'Escape') setOriginQuery(null);
                        }}
                        className="w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-sm" />
                      {origins.slice(0, 3).map(({station}) => (
                        <button key={station.id} onClick={() => compareFrom(station)} className="block w-full truncate rounded-lg px-2 py-2 text-left text-xs font-semibold text-[#1B365D] transition hover:bg-stone-100">
                          {shortName(station)} → {shortName(target)} · 比价
                        </button>
                      ))}
                      {originQuery.trim() && !origins.length && <p className="mt-2 text-xs text-stone-500">请换一个出发地</p>}
                    </div>
                  )}
                  {originQuery === null && (
                    <AccessOptions travelers={tripEval.travelers} target={target} currency={currency} cnyRate={cnyRate} onPreviewRoute={onPreviewRoute} />
                  )}
                  {/* Station Railway Company Ownership & Serving Lines */}
                  {originQuery === null && stOps.length > 0 && (
                    <div className="shrink-0 border-b border-[#F1EFEA] bg-[#FAF9F6]/70 px-4 py-2.5 lg:max-h-[28dvh] lg:overflow-y-auto">
                      <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold text-[#57534E]">
                        <span className="inline-flex items-center gap-1">
                          <TrainFront className="h-3.5 w-3.5 text-[#1B365D]" />
                          交通运营商（{stOps.length} 家）
                        </span>
                        <span className="text-[10px] font-normal text-[#78716C]">
                          不同公司通票互不通用
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {stOps.map((op) => (
                          <span
                            key={op.shortName}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs"
                            style={{ backgroundColor: op.color }}
                          >
                            {op.name}
                          </span>
                        ))}
                      </div>
                      {stLines.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {stLines.slice(0, 5).map((ln) => (
                            <span
                              key={ln.corridorId}
                              className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#44403C] ring-1 ring-inset ring-[#E7E5E0]"
                            >
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: ln.operatorColor }}
                              />
                              <span className="max-w-[165px] truncate">
                                {ln.lineName}
                              </span>
                            </span>
                          ))}
                          {stLines.length > 5 && (
                            <span className="px-1 py-0.5 text-[10px] text-[#78716C]">
                              +{stLines.length - 5} 条线
                            </span>
                          )}
                        </div>
                      )}
                      {(() => {
                        const exchanges = getStationExchangePoints(
                          panelContext.stationId
                        );
                        if (exchanges.length === 0) return null;
                        return (
                          <div className="mt-2.5 space-y-1.5 border-t border-dashed border-[#E7E5E0] pt-2">
                            <div className="flex items-center gap-1 text-[10.5px] font-bold text-[#1B365D]">
                              <Ticket className="h-3.5 w-3.5 text-[#C9402C]" />
                              本站通票兑换窗口 / 护照自助机
                            </div>
                            {exchanges.map((ex) => (
                              <div
                                key={ex.counterName}
                                className="rounded-lg bg-white px-2.5 py-1.5 text-[10.5px] ring-1 ring-inset ring-[#E7E5E0]"
                              >
                                <div className="flex flex-wrap items-center gap-1 font-bold text-[#1C1917]">
                                  <span>{ex.counterName}</span>
                                  {ex.hasPassportMachine && (
                                    <span className="rounded bg-emerald-50 px-1.5 py-0.2 text-[9px] font-bold text-emerald-700">
                                      支持护照自助机
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 text-[10px] text-[#78716C]">
                                  {ex.hoursHint} · {ex.tips}
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </>
              );
            })()}

            {/* Active Drawn Pass Chips Bar */}
            {originQuery === null && overlaidPasses.length > 0 && (
              <div className="border-b border-[#F1EFEA] bg-white px-4 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1B365D]">
                    <Layers className="h-3.5 w-3.5" />
                    地图已画线（{overlaidPasses.length}/4）
                  </span>
                  <div className="flex items-center gap-1.5">
                    {overlaidPasses.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => onComparePasses(mapPassIds)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#1B365D] px-2.5 py-0.5 text-[11px] font-semibold text-white transition hover:bg-[#142847]"
                      >
                        <Scale className="h-3 w-3" />
                        对比价目
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSetMapPassIds([])}
                      className="text-[11px] font-medium text-[#78716C] hover:text-[#C9402C]"
                    >
                      清线
                    </button>
                  </div>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {overlaidPasses.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1 rounded-full bg-[#FAF9F6] px-2 py-0.5 text-[11px] font-semibold text-[#1C1917] ring-1 ring-inset ring-[#E7E5E0]"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: p.brandColor }}
                      />
                      <span className="max-w-[125px] truncate">{p.name}</span>
                      <button
                        type="button"
                        onClick={() => onToggleMapPass(p.id)}
                        aria-label={`取消画出 ${p.name}`}
                        className="text-[#A8A29E] hover:text-[#C9402C]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Matching Passes List */}
            <div className="flex-1 divide-y divide-[#F5F3EF] p-2.5 lg:min-h-24 lg:overflow-y-auto">
              {panelData.items.length === 0 ? (
                <div className="px-2 py-2 text-center text-xs leading-relaxed text-stone-500">
                  {panelContext.kind === 'station'
                    ? '暂无关联通票，可查询单买费用或加入行程。'
                    : '未找到匹配结果。试试站名、景点，或输入「大阪到京都」查路线。'}
                </div>
              ) : (
                panelData.items.map(({ pass, access }) => {
                  const isOnMap = mapPassIds.includes(pass.id);
                  const isSolo = isOnMap && mapPassIds.length === 1;
                  const airportTicket = panelContext.kind === 'station'
                    ? pass.variants.find(v => v.airportDestinations?.includes(panelContext.stationId))
                    : undefined;
                  const minPrice = airportTicket?.adultJpy ?? getMinAdultPrice(pass);

                  return (
                    <div
                      key={pass.id}
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        onSetMapPassIds(isSolo ? [] : [pass.id])
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSetMapPassIds(isSolo ? [] : [pass.id]);
                        }
                      }}
                      className={`group flex cursor-pointer items-start justify-between gap-2.5 rounded-xl p-2.5 transition-all ${
                        isOnMap
                          ? 'bg-[#1B365D]/[0.07] ring-1 ring-inset ring-[#1B365D]/20'
                          : 'hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <span
                          className="mt-1 h-9 w-1 shrink-0 rounded-full"
                          style={{ backgroundColor: pass.brandColor }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="shrink-0 whitespace-nowrap font-mono text-[10px] font-bold text-[#A8A29E]">
                              {pass.code}
                            </span>
                            <span className="truncate text-[13px] font-bold text-[#1C1917] group-hover:text-[#1B365D]">
                              {pass.name}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-[#78716C]">
                            <span className="font-extrabold text-[#1C1917]">
                              {currency === 'JPY'
                                ? formatJpy(minPrice)
                                : formatCny(minPrice, cnyRate)}
                              {!airportTicket && pass.variants.length > 1 ? '起' : ''}
                            </span>
                            <span>
                              {pass.validitySummary.replace(/（.*?）/g, '')}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span
                              className={`rounded px-1.5 py-0.5 font-semibold ${
                                access === 'included'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {access === 'included'
                                ? (panelContext.kind === 'station' ? '覆盖此站' : '包含线路')
                                : access === 'surcharge'
                                  ? '特急需补券'
                                  : '部分需追加券'}
                            </span>
                            <span className="truncate text-[#A8A29E]">
                              {EXPRESS_POLICY_LABELS[pass.expressPolicy]}
                            </span>
                          </div>
                          {(() => {
                            const perk = getPassPerks(pass.id);
                            if (!perk) return null;
                            return (
                              <div className="mt-1 inline-flex max-w-full items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                                <Gift className="h-3 w-3 shrink-0 text-[#C9402C]" />
                                <span className="truncate">{perk.badgeText}</span>
                              </div>
                            );
                          })()}
                        </div>
                      </div>

                      <div
                        className="flex shrink-0 flex-col items-end gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onToggleMapPass(pass.id)}
                          title={isOnMap ? '取消地图画线' : '叠加画出该通票线路'}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                            isOnMap
                              ? 'bg-[#1B365D] text-white hover:bg-[#142847]'
                              : 'border border-[#E7E5E0] bg-white text-[#57534E] hover:border-[#1B365D] hover:text-[#1B365D]'
                          }`}
                        >
                          {isOnMap ? (
                            <>
                              <Check className="h-3 w-3" />
                              已画线
                            </>
                          ) : (
                            <>
                              <Layers className="h-3 w-3" />
                              画线叠加
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => onInspectPass(pass)}
                          className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#78716C] transition hover:text-[#1B365D]"
                        >
                          看详情
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            </div>

            {/* Footer Link to Tab B */}
            <div className="flex items-center justify-between border-t border-[#F1EFEA] bg-[#FAF9F6] px-4 py-2.5 text-[11px]">
              <span className="text-[#78716C]">
                {panelData.items.length ? '点击通票可单独画线，点「画线叠加」多券对比' : '也可搜索「出发地到目的地」查路线'}
              </span>
              <button
                type="button"
                onClick={onGoToAllPasses}
                className="shrink-0 font-bold text-[#1B365D] hover:underline"
              >
                全部通票 →
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
