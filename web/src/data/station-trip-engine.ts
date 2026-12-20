import { ALL_PASSES } from './index';
import {
  CORRIDOR_BY_ID,
  MAP_CORRIDORS,
  STATION_BY_ID,
  type CorridorMode,
  type MapStation,
} from './map-topology';
import {
  getPrimaryOperatorBadge,
  type OperatorBadge,
} from './operator-meta';
import { PASS_MAP_COVERAGE } from './pass-map-coverage';
import type { PassItem } from '../types/pass';

export interface TripStop {
  stationId: string;
  day: number; // 1-based trip day (Day 1, Day 2, ...)
}

export interface CustomStationLeg {
  id: string;
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  day: number;
  distanceKm: number;
  durationMinutes: number;
  modeLabel: string;
  operators: OperatorBadge[];
  oneWayJpy: number;
  estimatedOneWayJpy: number;
  isCustomFare?: boolean;
  count: number; // 1 = 单程, 2 = 往返
  pathCoords: [number, number][];
}

export type PaceLevel = 'relaxed' | 'moderate' | 'tight' | 'overload';

export interface DailyPaceSummary {
  day: number;
  legCount: number;
  totalMinutes: number;
  totalKm: number;
  totalCashJpy: number;
  paceLevel: PaceLevel;
  paceLabel: string;
  advice?: string;
}

export function formatDurationZh(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `${m}分钟`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${h}小时` : `${h}h${rem}m`;
}

export interface LegCoverageStatus {
  legId: string;
  status: 'included' | 'surcharge' | 'uncovered';
  coveredByPassName?: string;
  surchargeJpy: number;
  cashJpy: number;
}

export interface PassActivationWindow {
  passId: string;
  passName: string;
  variantLabel: string;
  startDay: number;
  endDay: number;
  isSubWindow: boolean;
  label: string;
}

export interface CustomEvaluatedPlan {
  id: string;
  passes: PassItem[];
  variantLabels: string[];
  activationWindows: PassActivationWindow[];
  passCostJpy: number;
  uncoveredCashJpy: number;
  surchargeJpy: number;
  totalCostJpy: number;
  savingJpy: number;
  coveredLegCount: number;
  totalLegCount: number;
  legBreakdown: LegCoverageStatus[];
}

export interface CustomTripEvaluation {
  legs: CustomStationLeg[];
  cashTotalJpy: number;
  totalDurationMinutes: number;
  dailyPace: DailyPaceSummary[];
  plans: CustomEvaluatedPlan[];
  bestPlan: CustomEvaluatedPlan | null;
  nationalJrBenchmark: CustomEvaluatedPlan | null;
}

interface GraphEdge {
  to: string;
  corridorId: string;
  mode: CorridorMode;
  distKm: number;
}

const PASS_BY_ID: Record<string, PassItem> = Object.fromEntries(
  ALL_PASSES.map((p) => [p.id, p])
);

const MODE_LABELS: Record<CorridorMode, string> = {
  shinkansen: '新干线',
  jr: 'JR 铁道',
  private: '私铁',
  subway: '城市地铁',
  bus: '观光/高速巴士',
  ferry: '渡轮',
  ropeway: '缆车/山地线',
};

/** Haversine distance in km with Japan rail curvature factor */
function haversineKm(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Exact 2026 official 1-adult one-way fare anchors (undirected pairs) */
const EXACT_FARE_ANCHORS: Record<string, { jpy: number; modeLabel: string }> = {
  'nrt|tokyo': { jpy: 3070, modeLabel: 'JR 成田特快 N\'EX' },
  'nrt|shinjuku': { jpy: 3250, modeLabel: 'JR 成田特快 N\'EX' },
  'nrt|shibuya': { jpy: 3250, modeLabel: 'JR 成田特快 N\'EX' },
  'nrt|shinagawa': { jpy: 3070, modeLabel: 'JR 成田特快 N\'EX' },
  'nrt|ueno': { jpy: 2580, modeLabel: '京成 Skyliner' },
  'nrt|nippori': { jpy: 2580, modeLabel: '京成 Skyliner' },
  'hnd|shinagawa': { jpy: 330, modeLabel: '京急羽田线' },
  'hnd|hamamatsucho': { jpy: 520, modeLabel: '东京单轨电车' },
  'hnd|tokyo': { jpy: 680, modeLabel: '机场线+JR' },
  'maihama|tokyo': { jpy: 230, modeLabel: 'JR 京叶线' },
  'maihama|shinjuku': { jpy: 410, modeLabel: 'JR 都市线' },
  'oshiage|shibuya': { jpy: 250, modeLabel: '东京 Metro 半藏门线' },
  'karuizawa|tokyo': { jpy: 6020, modeLabel: '北陆新干线' },
  'echigo-yuzawa|tokyo': { jpy: 6990, modeLabel: '上越新干线' },
  'kawaguchiko|shinjuku': { jpy: 4130, modeLabel: '富士回游特急' },
  'kawaguchiko|tokyo': { jpy: 4130, modeLabel: 'JR+富士急特急' },
  'hakone-yumoto|shinjuku': { jpy: 2470, modeLabel: '小田急浪漫特快' },
  'kamakura|shinjuku': { jpy: 950, modeLabel: 'JR 湘南新宿线' },
  'kamakura-kokomae|shinjuku': { jpy: 1050, modeLabel: '小田急+江之电' },
  'asakusa|nikko': { jpy: 2900, modeLabel: '东武特急 SPACIA' },
  'nikko|shinjuku': { jpy: 4090, modeLabel: 'JR 日光号特急' },
  'shimoda|tokyo': { jpy: 6500, modeLabel: '踊子号特急' },
  'kyoto|tokyo': { jpy: 14170, modeLabel: '东海道新干线' },
  'osaka|tokyo': { jpy: 14720, modeLabel: '东海道新干线' },
  'shin-osaka|tokyo': { jpy: 14720, modeLabel: '东海道新干线' },
  'nagoya|tokyo': { jpy: 11300, modeLabel: '东海道新干线' },
  'sendai|tokyo': { jpy: 11410, modeLabel: '东北新干线' },
  'shin-aomori|tokyo': { jpy: 17670, modeLabel: '东北新干线' },
  'oishida|tokyo': { jpy: 12950, modeLabel: '山形新干线' },
  'kanazawa|tokyo': { jpy: 14380, modeLabel: '北陆新干线' },
  'kanazawa|karuizawa': { jpy: 11540, modeLabel: '北陆新干线' },
  'kanazawa|kyoto': { jpy: 7600, modeLabel: '北陆新干线+雷鸟' },
  'kanazawa|osaka': { jpy: 9410, modeLabel: '北陆新干线+雷鸟' },
  'nagoya|takayama': { jpy: 6140, modeLabel: 'JR 特急飞驒' },
  'shirakawago|takayama': { jpy: 2600, modeLabel: '浓飞高速巴士' },
  'kanazawa|shirakawago': { jpy: 2600, modeLabel: '北铁/浓飞巴士' },
  'shinano-omachi|toyama': { jpy: 10940, modeLabel: '立山黑部阿尔卑斯线' },
  'kix|kyoto': { jpy: 3430, modeLabel: 'JR 特急 HARUKA' },
  'kix|shin-osaka': { jpy: 2590, modeLabel: 'JR 特急 HARUKA' },
  'kix|osaka': { jpy: 2430, modeLabel: 'JR 关空特急' },
  'kix|namba': { jpy: 1450, modeLabel: '南海 Rapi:t 特急' },
  'osaka|usj': { jpy: 190, modeLabel: 'JR 梦咲线' },
  'kyoto|osaka': { jpy: 580, modeLabel: 'JR 新快速' },
  'nara|osaka': { jpy: 820, modeLabel: 'JR/近铁快车' },
  'kobe|osaka': { jpy: 420, modeLabel: 'JR/私铁' },
  'kinosaki|osaka': { jpy: 5600, modeLabel: 'JR 特急东方白鹳' },
  'amanohashidate|kyoto': { jpy: 4590, modeLabel: 'JR+丹后特急' },
  'okayama|shin-osaka': { jpy: 6230, modeLabel: '山阳新干线' },
  'hiroshima|shin-osaka': { jpy: 10630, modeLabel: '山阳新干线' },
  'hiroshima|osaka': { jpy: 10630, modeLabel: '山阳新干线' },
  'hiroshima|miyajima': { jpy: 620, modeLabel: 'JR+宫岛渡轮' },
  'cts|sapporo': { jpy: 1150, modeLabel: 'JR 快速 Airport' },
  'otaru|sapporo': { jpy: 750, modeLabel: 'JR 函馆本线' },
  'noboribetsu|sapporo': { jpy: 4780, modeLabel: 'JR 特急北斗' },
  'hakodate|noboribetsu': { jpy: 7790, modeLabel: 'JR 特急北斗' },
  'hakodate|sapporo': { jpy: 9440, modeLabel: 'JR 特急北斗' },
  'asahikawa|sapporo': { jpy: 5220, modeLabel: 'JR 特急紫丁香' },
  'furano|sapporo': { jpy: 5900, modeLabel: 'JR 富良野特急' },
  'nakafurano|sapporo': { jpy: 5800, modeLabel: 'JR 富良野特急' },
  'hakata|yufuin': { jpy: 5690, modeLabel: 'JR 由布院之森' },
  'beppu|hakata': { jpy: 6230, modeLabel: 'JR 特急音速' },
  'hakata|kumamoto': { jpy: 5230, modeLabel: '九州新干线' },
  'hakata|nagasaki': { jpy: 6050, modeLabel: '西九州新干线' },
  'hakata|kagoshima': { jpy: 10940, modeLabel: '九州新干线' },
};

/** Official realistic one-way duration anchors in minutes (undirected pairs) */
const EXACT_DURATION_ANCHORS: Record<string, number> = {
  'nrt|tokyo': 53,
  'nrt|shinjuku': 82,
  'nrt|shibuya': 76,
  'nrt|shinagawa': 68,
  'nrt|ueno': 41,
  'nrt|nippori': 36,
  'hnd|shinagawa': 15,
  'hnd|hamamatsucho': 18,
  'hnd|tokyo': 28,
  'maihama|tokyo': 16,
  'maihama|shinjuku': 42,
  'oshiage|shibuya': 31,
  'karuizawa|tokyo': 68,
  'echigo-yuzawa|tokyo': 77,
  'kawaguchiko|shinjuku': 115,
  'kawaguchiko|tokyo': 125,
  'hakone-yumoto|shinjuku': 85,
  'kamakura|shinjuku': 58,
  'kamakura-kokomae|shinjuku': 78,
  'asakusa|nikko': 110,
  'nikko|shinjuku': 120,
  'shimoda|tokyo': 160,
  'kyoto|tokyo': 135,
  'osaka|tokyo': 150,
  'shin-osaka|tokyo': 147,
  'nagoya|tokyo': 95,
  'sendai|tokyo': 92,
  'shin-aomori|tokyo': 195,
  'oishida|tokyo': 205,
  'kanazawa|tokyo': 150,
  'kanazawa|karuizawa': 105,
  'kanazawa|kyoto': 135,
  'kanazawa|osaka': 160,
  'nagoya|takayama': 145,
  'shirakawago|takayama': 50,
  'kanazawa|shirakawago': 75,
  'shinano-omachi|toyama': 360,
  'kix|kyoto': 75,
  'kix|shin-osaka': 50,
  'kix|osaka': 52,
  'kix|namba': 38,
  'osaka|usj': 12,
  'kyoto|osaka': 29,
  'nara|osaka': 45,
  'kobe|osaka': 22,
  'kinosaki|osaka': 165,
  'amanohashidate|kyoto': 130,
  'okayama|shin-osaka': 48,
  'hiroshima|shin-osaka': 82,
  'hiroshima|osaka': 88,
  'hiroshima|miyajima': 42,
  'cts|sapporo': 37,
  'otaru|sapporo': 34,
  'noboribetsu|sapporo': 75,
  'hakodate|noboribetsu': 155,
  'hakodate|sapporo': 225,
  'asahikawa|sapporo': 85,
  'furano|sapporo': 120,
  'nakafurano|sapporo': 115,
  'hakata|yufuin': 135,
  'beppu|hakata': 120,
  'hakata|kumamoto': 38,
  'hakata|nagasaki': 85,
  'hakata|kagoshima': 85,
};

function estimateDurationMinutes(
  stA: MapStation,
  stB: MapStation,
  km: number,
  mode: CorridorMode
): number {
  const exact = EXACT_DURATION_ANCHORS[anchorKey(stA.id, stB.id)];
  if (exact !== undefined) return exact;

  if (stA.region === 'okinawa' && stB.region === 'okinawa') {
    return Math.max(8, Math.round(6 + km / 0.45));
  }
  if (stA.region === 'okinawa' || stB.region === 'okinawa') {
    return 155; // Cross-sea domestic flight + airport buffer
  }
  switch (mode) {
    case 'shinkansen':
      return Math.max(18, Math.round(12 + km / 3.3));
    case 'jr':
      return km > 60
        ? Math.round(10 + km / 1.32)
        : Math.max(8, Math.round(6 + km / 0.85));
    case 'private':
      return Math.max(8, Math.round(7 + km / 0.92));
    case 'subway':
      return Math.max(7, Math.round(5 + km / 0.52));
    case 'bus':
      return Math.max(12, Math.round(10 + km / 0.78));
    case 'ferry':
      return Math.max(15, Math.round(14 + km / 0.45));
    case 'ropeway':
      return Math.max(12, Math.round(8 + km / 0.25));
  }
}

function anchorKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Build static adjacency list over all 572 stations & 149 corridors */
const FULL_GRAPH: Map<string, GraphEdge[]> = new Map();
for (const corridor of MAP_CORRIDORS) {
  const ids = corridor.stationIds;
  for (let i = 0; i < ids.length - 1; i++) {
    const u = ids[i];
    const v = ids[i + 1];
    if (u === v) continue;
    const stU = STATION_BY_ID[u];
    const stV = STATION_BY_ID[v];
    if (!stU || !stV) continue;
    const distKm = Math.max(0.6, haversineKm(stU.coords, stV.coords) * 1.15);

    if (!FULL_GRAPH.has(u)) FULL_GRAPH.set(u, []);
    if (!FULL_GRAPH.has(v)) FULL_GRAPH.set(v, []);
    FULL_GRAPH.get(u)!.push({ to: v, corridorId: corridor.id, mode: corridor.mode, distKm });
    FULL_GRAPH.get(v)!.push({ to: u, corridorId: corridor.id, mode: corridor.mode, distKm });
  }
}

/** Precompute corridor-mode lookup and pass-subgraph adjacency caches */
const PASS_CORRIDOR_SETS: Record<
  string,
  { included: Set<string>; surcharge: Set<string>; all: Set<string> }
> = {};

for (const pass of ALL_PASSES) {
  const cov = PASS_MAP_COVERAGE[pass.id];
  const inc = new Set(cov?.included ?? []);
  const sur = new Set([...(cov?.surcharge ?? []), ...(cov?.specialSurcharge ?? [])]);
  const all = new Set([...inc, ...sur]);
  PASS_CORRIDOR_SETS[pass.id] = { included: inc, surcharge: sur, all };
}

/** Find realistic shortest rail path between any two stations (disallowing Shinkansen detours on urban hops < 42km) */
function findShortestRailPath(fromId: string, toId: string): {
  stationPath: string[];
  totalKm: number;
  dominantMode: CorridorMode;
  modesUsed: Set<CorridorMode>;
  operators: OperatorBadge[];
} {
  if (fromId === toId) {
    return {
      stationPath: [fromId],
      totalKm: 0,
      dominantMode: 'jr',
      modesUsed: new Set(),
      operators: [],
    };
  }

  const stFrom = STATION_BY_ID[fromId];
  const stTo = STATION_BY_ID[toId];
  const directKm =
    stFrom && stTo ? haversineKm(stFrom.coords, stTo.coords) : 50;
  const allowShinkansenPriority = directKm >= 42;

  const dist = new Map<string, number>();
  const realKm = new Map<string, number>();
  const prev = new Map<
    string,
    { from: string; mode: CorridorMode; km: number; corridorId: string }
  >();
  const visited = new Set<string>();

  dist.set(fromId, 0);
  realKm.set(fromId, 0);

  // Simple priority array (762 nodes -> < 1.5ms!)
  const queue: { id: string; cost: number }[] = [{ id: fromId, cost: 0 }];

  const modeWeight = (m: CorridorMode) => {
    switch (m) {
      case 'shinkansen':
        return allowShinkansenPriority ? 0.65 : 4.5;
      case 'jr':
        return 0.95;
      case 'private':
        return 1.0;
      case 'subway':
        return 0.85;
      case 'bus':
        return 1.35;
      case 'ferry':
        return 1.5;
      case 'ropeway':
        return 1.8;
    }
  };

  while (queue.length > 0) {
    let minIdx = 0;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].cost < queue[minIdx].cost) minIdx = i;
    }
    const curr = queue.splice(minIdx, 1)[0];
    if (visited.has(curr.id)) continue;
    visited.add(curr.id);
    if (curr.id === toId) break;

    const edges = FULL_GRAPH.get(curr.id) ?? [];
    for (const e of edges) {
      if (visited.has(e.to)) continue;
      const nextCost = curr.cost + e.distKm * modeWeight(e.mode) + 0.4;
      if (nextCost < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, nextCost);
        realKm.set(e.to, (realKm.get(curr.id) ?? 0) + e.distKm);
        prev.set(e.to, {
          from: curr.id,
          mode: e.mode,
          km: e.distKm,
          corridorId: e.corridorId,
        });
        queue.push({ id: e.to, cost: nextCost });
      }
    }
  }

  // Fallback direct geodesic if disconnected (e.g. Okinawa <-> Mainland Japan)
  if (!prev.has(toId)) {
    return {
      stationPath: [fromId, toId],
      totalKm: Math.round(directKm),
      dominantMode: 'jr',
      modesUsed: new Set(['jr']),
      operators: [],
    };
  }

  const path: string[] = [];
  const modeKm: Partial<Record<CorridorMode, number>> = {};
  const modesUsed = new Set<CorridorMode>();
  const opKmMap = new Map<string, { badge: OperatorBadge; km: number }>();

  let cur: string | undefined = toId;
  while (cur) {
    path.push(cur);
    const p = prev.get(cur);
    if (p) {
      modeKm[p.mode] = (modeKm[p.mode] ?? 0) + p.km;
      modesUsed.add(p.mode);
      const corr = CORRIDOR_BY_ID[p.corridorId];
      if (corr) {
        const badge = getPrimaryOperatorBadge(corr.operator);
        const existing = opKmMap.get(badge.shortName);
        if (existing) {
          existing.km += p.km;
        } else {
          opKmMap.set(badge.shortName, { badge, km: p.km });
        }
      }
      cur = p.from;
    } else {
      cur = undefined;
    }
  }
  path.reverse();

  const operators = Array.from(opKmMap.values())
    .sort((a, b) => b.km - a.km)
    .map((x) => x.badge)
    .slice(0, 2);

  let dominantMode: CorridorMode = 'jr';
  let maxM = -1;
  for (const [m, km] of Object.entries(modeKm) as [CorridorMode, number][]) {
    if (km > maxM) {
      maxM = km;
      dominantMode = m;
    }
  }

  return {
    stationPath: path,
    totalKm: Math.round((realKm.get(toId) ?? 1) * 10) / 10,
    dominantMode,
    modesUsed,
    operators,
  };
}

/** Estimate realistic 1-adult JPY one-way fare for any station pair */
export function buildCustomStationLeg(
  fromId: string,
  toId: string,
  count = 1,
  day = 1
): CustomStationLeg | null {
  const stA = STATION_BY_ID[fromId];
  const stB = STATION_BY_ID[toId];
  if (!stA || !stB || fromId === toId) return null;

  const route = findShortestRailPath(fromId, toId);
  const pathCoords: [number, number][] = route.stationPath
    .map((id) => STATION_BY_ID[id]?.coords)
    .filter((c): c is [number, number] => Boolean(c));

  const exact = EXACT_FARE_ANCHORS[anchorKey(fromId, toId)];
  let oneWayJpy: number;
  let modeLabel: string;

  if (exact) {
    oneWayJpy = exact.jpy;
    modeLabel = exact.modeLabel;
  } else {
    const km = route.totalKm;
    const m = route.dominantMode;
    modeLabel = MODE_LABELS[m];

    if (stA.region === 'okinawa' && stB.region === 'okinawa') {
      oneWayJpy = Math.min(400, Math.max(250, Math.round((230 + km * 14) / 10) * 10));
      modeLabel = '冲绳单轨电车';
    } else if (stA.region === 'okinawa' || stB.region === 'okinawa') {
      // Cross-sea flight/ferry not covered by rail passes
      oneWayJpy = 18000;
      modeLabel = '跨海交通（不含于铁路通票）';
    } else if (m === 'ropeway') {
      oneWayJpy = Math.round((1000 + km * 120) / 10) * 10;
    } else if (m === 'ferry') {
      oneWayJpy = Math.round((240 + km * 48) / 10) * 10;
    } else if (m === 'subway' || (km <= 14 && (m === 'private' || m === 'jr'))) {
      oneWayJpy = Math.min(460, Math.max(190, Math.round((170 + km * 19) / 10) * 10));
    } else if (m === 'shinkansen' && km >= 45) {
      oneWayJpy = Math.round((2500 + km * 27) / 10) * 10;
    } else if (m === 'bus') {
      oneWayJpy = Math.round((450 + km * 23) / 10) * 10;
    } else if (km <= 65) {
      oneWayJpy = Math.round((240 + km * 21) / 10) * 10;
    } else {
      // Regional limited express JR / private rail
      oneWayJpy = Math.round((1150 + km * 25) / 10) * 10;
      if (m === 'jr') modeLabel = 'JR 特急/在来线';
    }
  }

  const durationMinutes = estimateDurationMinutes(
    stA,
    stB,
    route.totalKm,
    route.dominantMode
  );

  return {
    id: `${fromId}->${toId}`,
    fromId,
    toId,
    fromName: stA.name.replace(/（.*?）/g, '').trim(),
    toName: stB.name.replace(/（.*?）/g, '').trim(),
    day,
    distanceKm: route.totalKm,
    durationMinutes,
    modeLabel,
    operators: route.operators,
    oneWayJpy,
    estimatedOneWayJpy: oneWayJpy,
    isCustomFare: false,
    count,
    pathCoords,
  };
}

/**
 * Check via real subgraph BFS whether a pass covers traveling from `fromId` to `toId`.
 * Returns:
 * - `'included'` if reachable purely on the pass's `included` corridors
 * - `'surcharge'` if reachable using `included + surcharge` corridors (with estimated surcharge)
 * - `null` if NOT reachable within the pass network!
 */
const PASS_REACH_CACHE = new Map<string, { status: 'included' | 'surcharge'; surchargeJpy: number } | null>();

function checkPassCoversLeg(
  passId: string,
  fromId: string,
  toId: string,
  distKm: number
): { status: 'included' | 'surcharge'; surchargeJpy: number } | null {
  const key = `${passId}|${anchorKey(fromId, toId)}`;
  if (PASS_REACH_CACHE.has(key)) return PASS_REACH_CACHE.get(key) ?? null;

  const sets = PASS_CORRIDOR_SETS[passId];
  if (!sets || sets.all.size === 0) {
    PASS_REACH_CACHE.set(key, null);
    return null;
  }

  // Helper BFS over allowed corridor set
  const canReach = (allowedCorridors: Set<string>): boolean => {
    const visited = new Set<string>([fromId]);
    const queue: string[] = [fromId];
    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++];
      if (curr === toId) return true;
      const edges = FULL_GRAPH.get(curr);
      if (!edges) continue;
      for (const e of edges) {
        if (!allowedCorridors.has(e.corridorId)) continue;
        if (!visited.has(e.to)) {
          visited.add(e.to);
          queue.push(e.to);
        }
      }
    }
    return false;
  };

  // Special case: JR Pass National covers Tokaido/Sanyo/Kyushu Shinkansen via Hikari/Sakura at ¥0 surcharge
  if (passId === 'jr-pass-national') {
    if (canReach(sets.all)) {
      const res = { status: 'included' as const, surchargeJpy: 0 };
      PASS_REACH_CACHE.set(key, res);
      return res;
    }
    PASS_REACH_CACHE.set(key, null);
    return null;
  }

  if (canReach(sets.included)) {
    const res = { status: 'included' as const, surchargeJpy: 0 };
    PASS_REACH_CACHE.set(key, res);
    return res;
  }

  if (sets.surcharge.size > 0 && canReach(sets.all)) {
    // Realistic express surcharge estimation only for medium/long private-rail express hops
    const surchargeJpy =
      distKm < 25 ? 0 : Math.min(1800, Math.round((500 + distKm * 10) / 100) * 100);
    const res = { status: 'surcharge' as const, surchargeJpy };
    PASS_REACH_CACHE.set(key, res);
    return res;
  }

  PASS_REACH_CACHE.set(key, null);
  return null;
}

interface ChosenPassWindow {
  pass: PassItem;
  variantLabel: string;
  adultJpy: number;
  startDay: number;
  endDay: number;
  isDated: boolean;
  windowDays: number;
}

function formatActivationLabel(
  startDay: number,
  endDay: number,
  effectiveTripDays: number,
  isDated: boolean
): { label: string; isSubWindow: boolean } {
  if (!isDated) {
    return { label: '按次/不限连续日使用', isSubWindow: false };
  }
  if (startDay <= 1 && endDay >= effectiveTripDays) {
    return { label: `覆盖全程（第 1–${effectiveTripDays} 天）`, isSubWindow: false };
  }
  if (startDay === endDay) {
    return { label: `建议第 ${startDay} 天启用`, isSubWindow: true };
  }
  return { label: `建议第 ${startDay}–${endDay} 天启用`, isSubWindow: true };
}

/**
 * Sliding-window optimizer: for a single pass, find the (variant, [startDay..endDay])
 * that maximizes net savings over `legs` (optionally focusing only on `focusMask`).
 */
function findBestWindowForPass(
  pass: PassItem,
  legs: CustomStationLeg[],
  effectiveTripDays: number,
  focusMask?: boolean[]
): { chosen: ChosenPassWindow; netSaving: number } | null {
  let pool = pass.variants;
  if (pass.id === 'keisei-skyliner-subway') {
    const nrtHops = legs.filter((l) => l.fromId === 'nrt' || l.toId === 'nrt').length;
    if (nrtHops >= 2) {
      const rt = pool.filter((v) => v.label.includes('往返'));
      if (rt.length > 0) pool = rt;
    }
  }

  let best: { chosen: ChosenPassWindow; netSaving: number; covered: number } | null = null;
  const legHits = legs.map((l) =>
    checkPassCoversLeg(pass.id, l.fromId, l.toId, l.distanceKm)
  );

  for (const variant of pool) {
    const isDated = Boolean(variant.days && variant.days > 0);
    const windowDays = isDated ? (variant.days as number) : effectiveTripDays;
    const maxStart = Math.max(1, effectiveTripDays - windowDays + 1);

    for (let startDay = 1; startDay <= maxStart; startDay++) {
      const endDay = isDated
        ? Math.min(effectiveTripDays, startDay + windowDays - 1)
        : effectiveTripDays;
      let grossSaved = 0;
      let covered = 0;

      for (let i = 0; i < legs.length; i++) {
        if (focusMask && !focusMask[i]) continue;
        const leg = legs[i];
        if (isDated && (leg.day < startDay || leg.day > endDay)) continue;
        const hit = legHits[i];
        if (!hit) continue;
        const benefit = (leg.oneWayJpy - hit.surchargeJpy) * leg.count;
        if (benefit > 0) {
          grossSaved += benefit;
          covered += 1;
        }
      }

      const netSaving = grossSaved - variant.adultJpy;
      if (
        !best ||
        netSaving > best.netSaving ||
        (netSaving === best.netSaving && covered > best.covered)
      ) {
        best = {
          chosen: {
            pass,
            variantLabel: variant.label,
            adultJpy: variant.adultJpy,
            startDay,
            endDay,
            isDated,
            windowDays,
          },
          netSaving,
          covered,
        };
      }
    }
  }

  return best ? { chosen: best.chosen, netSaving: best.netSaving } : null;
}

function evaluateChosenWindows(
  chosenList: ChosenPassWindow[],
  legs: CustomStationLeg[],
  effectiveTripDays: number,
  cashTotalJpy: number
): CustomEvaluatedPlan | null {
  if (chosenList.length === 0) return null;

  let passCostJpy = 0;
  const variantLabels: string[] = [];
  const activationWindows: PassActivationWindow[] = [];

  for (const ch of chosenList) {
    passCostJpy += ch.adultJpy;
    variantLabels.push(`${ch.pass.name}（${ch.variantLabel}）`);
    const fmtWin = formatActivationLabel(
      ch.startDay,
      ch.endDay,
      effectiveTripDays,
      ch.isDated
    );
    activationWindows.push({
      passId: ch.pass.id,
      passName: ch.pass.name,
      variantLabel: ch.variantLabel,
      startDay: ch.startDay,
      endDay: ch.endDay,
      isSubWindow: fmtWin.isSubWindow,
      label: fmtWin.label,
    });
  }

  let uncoveredCashJpy = 0;
  let surchargeJpy = 0;
  let coveredLegCount = 0;
  const legBreakdown: LegCoverageStatus[] = [];

  for (const leg of legs) {
    let bestHit: {
      status: 'included' | 'surcharge';
      surchargeJpy: number;
      passName: string;
    } | null = null;

    for (const ch of chosenList) {
      if (ch.isDated && (leg.day < ch.startDay || leg.day > ch.endDay)) {
        continue;
      }
      const hit = checkPassCoversLeg(
        ch.pass.id,
        leg.fromId,
        leg.toId,
        leg.distanceKm
      );
      if (hit) {
        if (!bestHit || hit.surchargeJpy < bestHit.surchargeJpy) {
          bestHit = {
            status: hit.status,
            surchargeJpy: hit.surchargeJpy,
            passName: ch.pass.name,
          };
        }
      }
    }

    if (bestHit) {
      coveredLegCount += 1;
      const scTotal = bestHit.surchargeJpy * leg.count;
      surchargeJpy += scTotal;
      legBreakdown.push({
        legId: leg.id,
        status: bestHit.status,
        coveredByPassName: bestHit.passName,
        surchargeJpy: scTotal,
        cashJpy: 0,
      });
    } else {
      const cashTotal = leg.oneWayJpy * leg.count;
      uncoveredCashJpy += cashTotal;
      legBreakdown.push({
        legId: leg.id,
        status: 'uncovered',
        surchargeJpy: 0,
        cashJpy: cashTotal,
      });
    }
  }

  const totalCostJpy = passCostJpy + uncoveredCashJpy + surchargeJpy;
  return {
    id: chosenList.map((c) => c.pass.id).join('+'),
    passes: chosenList.map((c) => c.pass),
    variantLabels,
    activationWindows,
    passCostJpy,
    uncoveredCashJpy,
    surchargeJpy,
    totalCostJpy,
    savingJpy: cashTotalJpy - totalCostJpy,
    coveredLegCount,
    totalLegCount: legs.length,
    legBreakdown,
  };
}

function computeDailyPace(legs: CustomStationLeg[]): {
  totalDurationMinutes: number;
  dailyPace: DailyPaceSummary[];
} {
  const byDay = new Map<
    number,
    { legCount: number; minutes: number; km: number; cashJpy: number }
  >();
  let totalDurationMinutes = 0;

  for (const leg of legs) {
    const mins = leg.durationMinutes * leg.count;
    totalDurationMinutes += mins;
    const prev = byDay.get(leg.day) ?? {
      legCount: 0,
      minutes: 0,
      km: 0,
      cashJpy: 0,
    };
    prev.legCount += 1;
    prev.minutes += mins;
    prev.km = Math.round((prev.km + leg.distanceKm * leg.count) * 10) / 10;
    prev.cashJpy += leg.oneWayJpy * leg.count;
    byDay.set(leg.day, prev);
  }

  const dailyPace: DailyPaceSummary[] = Array.from(byDay.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([day, agg]) => {
      let paceLevel: PaceLevel = 'relaxed';
      let paceLabel = '轻松';
      let advice: string | undefined;

      if (agg.minutes > 270) {
        paceLevel = 'overload';
        paceLabel = '赶路预警';
        advice = `第 ${day} 天纯乘车约 ${formatDurationZh(agg.minutes)}，建议拆成两天或就近住宿一晚，减少折返`;
      } else if (agg.minutes > 185) {
        paceLevel = 'tight';
        paceLabel = '车程偏紧';
        advice = `第 ${day} 天纯乘车约 ${formatDurationZh(agg.minutes)}，建议提前预约特急班次并留足换乘时间`;
      } else if (agg.minutes > 95) {
        paceLevel = 'moderate';
        paceLabel = '适中';
      }

      return {
        day,
        legCount: agg.legCount,
        totalMinutes: agg.minutes,
        totalKm: agg.km,
        totalCashJpy: agg.cashJpy,
        paceLevel,
        paceLabel,
        advice,
      };
    });

  return { totalDurationMinutes, dailyPace };
}

/**
 * Evaluate ANY ordered multi-day station legs across all 77 passes and smart 2-pass combos
 * with automatic sliding-window activation day optimization (1 adult default).
 */
export function evaluateCustomStationTrip(
  legs: CustomStationLeg[],
  tripDays: number
): CustomTripEvaluation {
  const { totalDurationMinutes, dailyPace } = computeDailyPace(legs);
  const cashTotalJpy = legs.reduce((s, l) => s + l.oneWayJpy * l.count, 0);
  if (legs.length === 0 || cashTotalJpy === 0) {
    return {
      legs,
      cashTotalJpy: 0,
      totalDurationMinutes,
      dailyPace,
      plans: [],
      bestPlan: null,
      nationalJrBenchmark: null,
    };
  }

  const maxLegDay = legs.reduce((m, l) => Math.max(m, l.day), 1);
  const effectiveTripDays = Math.max(tripDays, maxLegDay);

  const singleWinners = new Map<
    string,
    { plan: CustomEvaluatedPlan; chosen: ChosenPassWindow }
  >();

  for (const pass of ALL_PASSES) {
    if (
      (pass.id === 'jrw-haruka-one-way' || pass.id === 'nankai-rapit-ticket') &&
      legs.length > 3
    ) {
      continue;
    }
    const coversAny = legs.some(
      (l) => checkPassCoversLeg(pass.id, l.fromId, l.toId, l.distanceKm) !== null
    );
    if (!coversAny) continue;

    const bestWin = findBestWindowForPass(pass, legs, effectiveTripDays);
    if (!bestWin) continue;
    const plan = evaluateChosenWindows(
      [bestWin.chosen],
      legs,
      effectiveTripDays,
      cashTotalJpy
    );
    if (plan) {
      singleWinners.set(pass.id, { plan, chosen: bestWin.chosen });
    }
  }

  const evaluated: CustomEvaluatedPlan[] = Array.from(singleWinners.values()).map(
    (w) => w.plan
  );

  // Complementary 2-pass combos with independent sliding windows!
  const topSingles = [...singleWinners.values()]
    .sort((a, b) => b.plan.savingJpy - a.plan.savingJpy)
    .slice(0, 14);

  const seenCombos = new Set<string>();
  for (let i = 0; i < topSingles.length; i++) {
    const primary = topSingles[i];
    const uncoveredMask = primary.plan.legBreakdown.map(
      (b) => b.status === 'uncovered'
    );
    const hasUncovered = uncoveredMask.some(Boolean);

    for (let j = i + 1; j < topSingles.length; j++) {
      const secondary = topSingles[j];
      const comboKey = [primary.chosen.pass.id, secondary.chosen.pass.id]
        .sort()
        .join('+');
      if (seenCombos.has(comboKey)) continue;
      seenCombos.add(comboKey);

      const candidates: ChosenPassWindow[][] = [
        [primary.chosen, secondary.chosen],
      ];
      if (hasUncovered) {
        const compSec = findBestWindowForPass(
          secondary.chosen.pass,
          legs,
          effectiveTripDays,
          uncoveredMask
        );
        if (compSec) candidates.push([primary.chosen, compSec.chosen]);
      }

      let bestComboPlan: CustomEvaluatedPlan | null = null;
      for (const pair of candidates) {
        const p = evaluateChosenWindows(
          pair,
          legs,
          effectiveTripDays,
          cashTotalJpy
        );
        if (p && (!bestComboPlan || p.savingJpy > bestComboPlan.savingJpy)) {
          bestComboPlan = p;
        }
      }

      if (
        bestComboPlan &&
        bestComboPlan.savingJpy > primary.plan.savingJpy &&
        bestComboPlan.savingJpy > secondary.plan.savingJpy
      ) {
        evaluated.push(bestComboPlan);
      }
    }
  }

  const sorted = evaluated.sort((a, b) => {
    if (b.savingJpy !== a.savingJpy) return b.savingJpy - a.savingJpy;
    if (b.coveredLegCount !== a.coveredLegCount)
      return b.coveredLegCount - a.coveredLegCount;
    const aBusOnly = a.passes.every((p) => p.category === 'bus_ferry') ? 1 : 0;
    const bBusOnly = b.passes.every((p) => p.category === 'bus_ferry') ? 1 : 0;
    return aBusOnly - bBusOnly;
  });

  const jrNatPass = PASS_BY_ID['jr-pass-national'];
  let nationalJrBenchmark: CustomEvaluatedPlan | null = null;
  if (jrNatPass) {
    const win = findBestWindowForPass(jrNatPass, legs, effectiveTripDays);
    if (win) {
      nationalJrBenchmark = evaluateChosenWindows(
        [win.chosen],
        legs,
        effectiveTripDays,
        cashTotalJpy
      );
    }
  }

  return {
    legs,
    cashTotalJpy,
    totalDurationMinutes,
    dailyPace,
    plans: sorted.slice(0, 5),
    bestPlan: sorted[0] ?? null,
    nationalJrBenchmark,
  };
}

/** Build ordered consecutive legs from either string[] or TripStop[], with optional per-leg JPY fare overrides */
export function buildLegsFromStopSequence(
  stops: Array<string | TripStop>,
  fareOverrides?: Record<string, number>
): CustomStationLeg[] {
  const normalized: TripStop[] = stops.map((s) =>
    typeof s === 'string' ? { stationId: s, day: 1 } : s
  );
  const legs: CustomStationLeg[] = [];
  for (let i = 0; i < normalized.length - 1; i++) {
    const fromStop = normalized[i];
    const toStop = normalized[i + 1];
    const legDay = Math.max(fromStop.day, toStop.day);
    const leg = buildCustomStationLeg(
      fromStop.stationId,
      toStop.stationId,
      1,
      legDay
    );
    if (leg) {
      const legId = `seq-${i}-${leg.fromId}-${leg.toId}`;
      const overrideVal = fareOverrides?.[legId];
      const hasOverride =
        typeof overrideVal === 'number' &&
        Number.isFinite(overrideVal) &&
        overrideVal >= 0;
      legs.push({
        ...leg,
        id: legId,
        estimatedOneWayJpy: leg.oneWayJpy,
        oneWayJpy: hasOverride ? Math.round(overrideVal) : leg.oneWayJpy,
        isCustomFare: hasOverride,
      });
    }
  }
  return legs;
}

/** Quick preset multi-day scenic routes using the 572-station atlas */
export interface MapStopPreset {
  id: string;
  name: string;
  subtitle: string;
  tripDays: number;
  stops: TripStop[];
}

export const MAP_STOP_PRESETS: MapStopPreset[] = [
  {
    id: 'preset-tokyo-6d-combo',
    name: '东京 6 日混搭：2 日市区 + 3 日广域远郊',
    subtitle: '实测滑窗优化：D1–2 东京地铁 + D3–5 河口湖/轻井泽/越后汤泽广域券',
    tripDays: 6,
    stops: [
      { stationId: 'shinjuku', day: 1 },
      { stationId: 'azabudai', day: 1 },
      { stationId: 'tsukiji', day: 1 },
      { stationId: 'asakusa', day: 1 },
      { stationId: 'oshiage', day: 2 },
      { stationId: 'shibuya', day: 2 },
      { stationId: 'roppongi', day: 2 },
      { stationId: 'shinjuku', day: 2 },
      { stationId: 'kawaguchiko', day: 3 },
      { stationId: 'tokyo', day: 3 },
      { stationId: 'karuizawa', day: 4 },
      { stationId: 'tokyo', day: 4 },
      { stationId: 'echigo-yuzawa', day: 5 },
      { stationId: 'tokyo', day: 5 },
      { stationId: 'maihama', day: 6 },
    ],
  },
  {
    id: 'preset-kanto-scenic',
    name: '东京+迪士尼+河口湖+轻井泽 3 日',
    subtitle: '成田机场 → 东京 → 舞滨迪士尼 → 河口湖 → 轻井泽 → 东京',
    tripDays: 3,
    stops: [
      { stationId: 'nrt', day: 1 },
      { stationId: 'tokyo', day: 1 },
      { stationId: 'maihama', day: 1 },
      { stationId: 'shinjuku', day: 2 },
      { stationId: 'kawaguchiko', day: 2 },
      { stationId: 'tokyo', day: 2 },
      { stationId: 'karuizawa', day: 3 },
      { stationId: 'tokyo', day: 3 },
    ],
  },
  {
    id: 'preset-kansai-deep',
    name: '关西广域+USJ+城崎+小玉猫 5 日',
    subtitle: '关西机场 → USJ → 京都 → 城崎温泉 → 仓敷 → 贵志小玉猫 → 关西机场',
    tripDays: 5,
    stops: [
      { stationId: 'kix', day: 1 },
      { stationId: 'usj', day: 1 },
      { stationId: 'kyoto', day: 2 },
      { stationId: 'kinosaki', day: 3 },
      { stationId: 'okayama', day: 4 },
      { stationId: 'kurashiki', day: 4 },
      { stationId: 'wakayama', day: 5 },
      { stationId: 'kishi', day: 5 },
      { stationId: 'kix', day: 5 },
    ],
  },
  {
    id: 'preset-hokkaido-5d',
    name: '北海道富良野+登别+函馆 5 日',
    subtitle: '新千岁 → 札幌 → 小樽 → 中富良野富田农场 → 登别 → 函馆',
    tripDays: 5,
    stops: [
      { stationId: 'cts', day: 1 },
      { stationId: 'sapporo', day: 1 },
      { stationId: 'otaru', day: 2 },
      { stationId: 'sapporo', day: 2 },
      { stationId: 'nakafurano', day: 3 },
      { stationId: 'sapporo', day: 3 },
      { stationId: 'noboribetsu', day: 4 },
      { stationId: 'hakodate', day: 5 },
    ],
  },
  {
    id: 'preset-kyushu-5d',
    name: '北九州温泉+阿苏+长崎 5 日',
    subtitle: '博多 → 由布院 → 别府 → 阿苏 → 熊本 → 长崎 → 博多',
    tripDays: 5,
    stops: [
      { stationId: 'hakata', day: 1 },
      { stationId: 'yufuin', day: 1 },
      { stationId: 'beppu', day: 2 },
      { stationId: 'aso', day: 3 },
      { stationId: 'kumamoto', day: 3 },
      { stationId: 'nagasaki', day: 4 },
      { stationId: 'hakata', day: 5 },
    ],
  },
  {
    id: 'preset-hokuriku-arch-7d',
    name: '北陆拱形：东京—金泽—京都—神户 7 日',
    subtitle: '成田机场 → 东京 → 轻井泽 → 金泽 → 和仓温泉 → 京都 → 大阪 → 姬路 → 关西机场',
    tripDays: 7,
    stops: [
      { stationId: 'nrt', day: 1 },
      { stationId: 'tokyo', day: 1 },
      { stationId: 'karuizawa', day: 2 },
      { stationId: 'kanazawa', day: 3 },
      { stationId: 'wakura-onsen', day: 3 },
      { stationId: 'kanazawa', day: 4 },
      { stationId: 'kyoto', day: 5 },
      { stationId: 'osaka', day: 6 },
      { stationId: 'himeji', day: 6 },
      { stationId: 'osaka', day: 7 },
      { stationId: 'kix', day: 7 },
    ],
  },
  {
    id: 'preset-shoryudo-5d',
    name: '中部升龙道：高山—白川乡—金泽 5 日',
    subtitle: '中部机场 → 名古屋 → 高山 → 白川乡合掌村 → 金泽 → 名古屋',
    tripDays: 5,
    stops: [
      { stationId: 'ngo', day: 1 },
      { stationId: 'nagoya', day: 1 },
      { stationId: 'takayama', day: 2 },
      { stationId: 'shirakawago', day: 3 },
      { stationId: 'kanazawa', day: 3 },
      { stationId: 'takayama', day: 4 },
      { stationId: 'nagoya', day: 5 },
      { stationId: 'ngo', day: 5 },
    ],
  },
  {
    id: 'preset-setouchi-hiroshima-5d',
    name: '广岛—宫岛—松山道后—冈山 5 日',
    subtitle: '关西机场 → 新大阪 → 广岛 → 宫岛 → 松山道后 → 冈山 → 仓敷',
    tripDays: 5,
    stops: [
      { stationId: 'kix', day: 1 },
      { stationId: 'shin-osaka', day: 1 },
      { stationId: 'hiroshima', day: 2 },
      { stationId: 'miyajima', day: 2 },
      { stationId: 'matsuyama', day: 3 },
      { stationId: 'dogo-onsen', day: 3 },
      { stationId: 'okayama', day: 4 },
      { stationId: 'kurashiki', day: 4 },
      { stationId: 'shin-osaka', day: 5 },
    ],
  },
  {
    id: 'preset-tohoku-snow-5d',
    name: '东北温泉赏雪：银山—山形—盛冈—新青森 5 日',
    subtitle: '东京 → 仙台 → 大石田(银山) → 山形 → 盛冈 → 新青森 → 东京（JR 干线）',
    tripDays: 5,
    stops: [
      { stationId: 'tokyo', day: 1 },
      { stationId: 'sendai', day: 1 },
      { stationId: 'oishida', day: 2 },
      { stationId: 'yamagata', day: 3 },
      { stationId: 'morioka', day: 4 },
      { stationId: 'shin-aomori', day: 4 },
      { stationId: 'tokyo', day: 5 },
    ],
  },
];

/** Helper to check if a station has a direct or graph route (used for UI hints) */
export function getStationShortLabel(station: MapStation): string {
  return station.name.replace(/（.*?）/g, '').trim();
}
