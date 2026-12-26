import { SOURCED_FARES } from './sourced-fares';
import { eligibleVariant, isSingleRide, singleRideVariant } from './ticket-rules';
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
  // Each step may have multiple equivalent corridors on the same operator and mode.
  routeSteps: string[][];
  fareSource: 'reference' | 'estimate' | 'official';
  sourceUrl?: string;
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
  childPassCostJpy: number;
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

// Keep N'EX fares as reference until the current operator table can be verified.
const NEX_FARES: Record<string, number> = {
  'nrt|tokyo': 3140, 'nrt|shinagawa': 3330, 'nrt|shibuya': 3330, 'nrt|shinjuku': 3330,
  'nrt|yokohama': 4480, 'nrt|ofuna': 4810,
};

/** Reference fares, keyed by sorted station IDs. Only sourced fares are marked official. */
export const EXACT_FARE_ANCHORS: Record<string, { jpy: number; modeLabel: string }> = {
  ...SOURCED_FARES,
  ...Object.fromEntries(Object.entries(NEX_FARES).map(([key, jpy]) =>
    [key, { jpy, modeLabel: "JR 成田特快 N'EX" }])),
  'nrt|ueno': { jpy: 2580, modeLabel: '京成 Skyliner' },
  'nippori|nrt': { jpy: 2580, modeLabel: '京成 Skyliner' },
  'hnd|shinagawa': { jpy: 330, modeLabel: '京急羽田线' },
  'hamamatsucho|hnd': { jpy: 520, modeLabel: '东京单轨电车' },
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
  'shimoda|tokyo': { jpy: 6500, modeLabel: '踊子号特急' },
  'kyoto|tokyo': { jpy: 14170, modeLabel: '东海道新干线' },
  'osaka|tokyo': { jpy: 14720, modeLabel: '东海道新干线' },
  'shin-osaka|tokyo': { jpy: 14720, modeLabel: '东海道新干线' },
  'nagoya|tokyo': { jpy: 11300, modeLabel: '东海道新干线' },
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
  'nara|osaka': { jpy: 820, modeLabel: 'JR 大和路线' },
  'kobe|osaka': { jpy: 420, modeLabel: 'JR 神户线' },
  'kinosaki|osaka': { jpy: 5600, modeLabel: 'JR 特急东方白鹳' },
  'amanohashidate|kyoto': { jpy: 4590, modeLabel: 'JR+丹后特急' },
  'okayama|shin-osaka': { jpy: 6230, modeLabel: '山阳新干线' },
  'hiroshima|shin-osaka': { jpy: 10630, modeLabel: '山阳新干线' },
  'hiroshima|osaka': { jpy: 10630, modeLabel: '山阳新干线' },
  'hiroshima|miyajima': { jpy: 620, modeLabel: 'JR+宫岛渡轮' },
  'nakafurano|sapporo': { jpy: 5800, modeLabel: 'JR 富良野特急' },
  'hakata|yufuin': { jpy: 5690, modeLabel: 'JR 由布院之森' },
  'beppu|hakata': { jpy: 6230, modeLabel: 'JR 特急音速' },
  'hakata|kumamoto': { jpy: 5230, modeLabel: '九州新干线' },
  'hakata|nagasaki': { jpy: 6050, modeLabel: '西九州新干线' },
  'hakata|kagoshima': { jpy: 10940, modeLabel: '九州新干线' },
};

/** Official realistic one-way duration anchors in minutes (undirected pairs) */
const EXACT_DURATION_ANCHORS: Record<string, number> = {
  'asahikawa|asahiyama-zoo': 40,
  'nagoya|ngo': 38,
  'kanayama-atsuta|ngo': 32,
  'gifu|ngo': 67,
  'inuyama|ngo': 84,
  'ngo|toyohashi': 80,
  'ngo|okazaki': 60,
  'nrt|tokyo': 53,
  'nrt|shinjuku': 82,
  'nrt|shibuya': 76,
  'nrt|shinagawa': 68,
  'nrt|ueno': 41,
  'nippori|nrt': 36,
  'hnd|shinagawa': 15,
  'hamamatsucho|hnd': 18,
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

/** Build static adjacency list over the station network */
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

/** Cache covered corridors for per-step ticket checks. */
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
function findShortestRailPath(fromId: string, toId: string, allowed?: Set<string>): {
  routeSteps: string[][];
  stationPath: string[];
  totalKm: number;
  dominantMode: CorridorMode;
  modesUsed: Set<CorridorMode>;
  operators: OperatorBadge[];
} {
  if (fromId === toId) {
    return {
      routeSteps: [],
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

  // Small static network, with no external route service required.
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
      // Through-service shortcuts must never become ordinary transfer edges.
      if (!allowed && e.corridorId.endsWith('-nikko-through')) continue;
      if (allowed && !allowed.has(e.corridorId)) continue;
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
      routeSteps: [],
      stationPath: [fromId, toId],
      totalKm: Math.round(directKm),
      dominantMode: 'jr',
      modesUsed: new Set(['jr']),
      operators: [],
    };
  }

  const path: string[] = [];
  const routeSteps: string[][] = [];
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
      routeSteps.push((FULL_GRAPH.get(p.from) ?? [])
        .filter(edge => edge.to === cur && edge.mode === p.mode &&
          CORRIDOR_BY_ID[edge.corridorId].operator === corr.operator &&
          (allowed ? allowed.has(edge.corridorId) : !edge.corridorId.endsWith('-nikko-through')))
        .map(edge => edge.corridorId));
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
    routeSteps: routeSteps.reverse(),
    stationPath: path,
    totalKm: Math.round((realKm.get(toId) ?? 1) * 10) / 10,
    dominantMode,
    modesUsed,
    operators,
  };
}

// Keep the fare, the line on the map and the usable ticket on the same service.
const SERVICE_CORRIDORS: Record<string, string> = {
  'kix|osaka': 'jrw-haruka', 'kix|kyoto': 'jrw-haruka', 'kix|shin-osaka': 'jrw-haruka',
  'kix|tennoji': 'jrw-haruka', 'kix|namba': 'private-nankai-airport',
  'kix|nara': 'jrw-haruka jrw-kansai-core', 'kix|kobe': 'jrw-haruka jrw-kobe-himeji',
  'kix|usj': 'jrw-kansai-core jrw-yumesaki-usj', 'kyoto|usj': 'jrw-kansai-core jrw-yumesaki-usj',
  'kyoto|osaka': 'jrw-kansai-core', 'nara|osaka': 'jrw-kansai-core',
  'kyoto|nara': 'jrw-kansai-core', 'kobe|osaka': 'jrw-kobe-himeji jrw-kobe-mini',
  'osaka|usj': 'jrw-yumesaki-usj', 'himeji|osaka': 'jrw-kobe-himeji',
  'hiroshima|osaka': 'jrw-kansai-core shink-sanyo-east shink-sanyo-mid',
  'osaka|tokyo': 'jrw-kansai-core shink-tokaido-kyoto-osaka shink-tokaido-chubu shink-tokaido-kanto',
  'nippori|nrt': 'private-keisei-skyliner', 'nrt|ueno': 'private-keisei-skyliner',
  'hamamatsucho|hnd': 'jr-tokyo-monorail', 'hnd|shinagawa': 'private-keikyu-haneda',
  'hnd|tokyo': 'jr-tokyo-monorail jr-yamanote', 'maihama|tokyo': 'jr-keiyo-maihama',
  'maihama|shinjuku': 'jr-chuo-kanto jr-keiyo-maihama',
  'oshiage|shibuya': 'metro-tokyo-core metro-tokyo-detail',
  'hakone-yumoto|shinjuku': 'private-odakyu-odawara',
  'kamakura-kokomae|shinjuku': 'private-odakyu-odawara private-odakyu-enoshima private-enoden',
  'kawaguchiko|shinjuku': 'jr-chuo-kanto private-fujikyu',
  'kawaguchiko|tokyo': 'jr-chuo-kanto private-fujikyu',
  'asakusa|nikko': 'private-tobu-nikko',
  'kamakura|shinjuku': 'jr-yamanote jr-tokaido-kanto jr-yokosuka-kamakura',
  'shimoda|tokyo': 'jr-tokaido-kanto private-izukyu',
  'kanazawa|osaka': 'shink-hokuriku-west shink-hokuriku-core jrw-thunderbird',
  'kanazawa|kyoto': 'shink-hokuriku-west shink-hokuriku-core jrw-thunderbird',
  'kinosaki|osaka': 'jrw-kansai-core jrw-kinosaki-tango',
  'hakata|yufuin': 'jrk-fukuoka-wide jrk-northern',
  'beppu|hakata': 'jrk-fukuoka-wide jrk-northern',
  'hakata|nagasaki': 'jrk-fukuoka-wide jrk-northern shink-nishikyushu',
  'nagoya|takayama': 'jrc-takayama',
  'shinjuku|tokyo': 'jr-chuo-kanto',
};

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

  const pair = anchorKey(fromId, toId);
  const service = NEX_FARES[pair] ? 'jr-nex jr-nex-yokohama'
    : SOURCED_FARES[pair]?.corridors ?? SERVICE_CORRIDORS[pair];
  const sourceUrl = SOURCED_FARES[pair]?.url;
  const route = findShortestRailPath(fromId, toId, service ? new Set(service.split(' ')) : undefined);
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

    if (service?.includes('jrw-haruka')) {
      // No through fare on file. Keep the express component in the estimate.
      modeLabel = pair === 'kix|tennoji' ? 'JR 特急 HARUKA' : 'HARUKA + JR 在来线换乘';
      oneWayJpy = Math.round((1150 + km * 25) / 10) * 10;
    } else if (stA.region === 'okinawa' && stB.region === 'okinawa') {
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
    routeSteps: route.routeSteps,
    fareSource: !exact ? 'estimate' : sourceUrl ? 'official' : 'reference',
    sourceUrl,
  };
}

type LegHit = { status: 'included' | 'surcharge'; surchargeJpy: number };

function checkPassCoversLeg(pass: PassItem, leg: CustomStationLeg): LegHit | null {
  const { routeSteps, fromId, toId } = leg;
  if (!routeSteps.length) return null;
  const sets = PASS_CORRIDOR_SETS[pass.id];
  const endpoints = [fromId, toId];
  if (isSingleRide(pass) && !singleRideVariant(pass, fromId, toId)) return null;
  if (pass.id === 'jr-nex-round-trip' && !NEX_FARES[anchorKey(fromId, toId)]) return null;
  if (pass.id === 'jrw-haruka-one-way' && endpoints.some(id => id === 'nara' || id === 'kobe')) {
    const transfer = endpoints.includes('nara') ? 'jrw-kansai-core' : 'jrw-kobe-himeji';
    if (routeSteps.some(ids => ids.includes('jrw-haruka')) &&
        routeSteps.every(ids => ids.includes(transfer) || ids.includes('jrw-haruka'))) {
      return { status: 'included', surchargeJpy: 0 };
    }
    return null;
  }
  if (pass.id === 'odakyu-enoshima-kamakura' &&
    endpoints.some(id => !['shinjuku', 'machida', 'katase-enoshima',
      ...CORRIDOR_BY_ID['private-enoden'].stationIds].includes(id))) return null;
  if (pass.id === 'jrw-kansai-mini' && routeSteps.some(ids => ids.includes('jrw-haruka'))) return null;
  if (pass.id === 'greater-tokyo-pass' && leg.modeLabel.includes('Skyliner')) return null;
  if (pass.id === 'fukuoka-subway-day' && endpoints.includes('momochihama')) return null;
  if (pass.id === 'osaka-amazing-pass' && endpoints.some(id => ['kobe', 'kyoto', 'arashiyama', 'kawaramachi'].includes(id))) return null;
  // A pass must cover every step of the priced route, including transfers.
  // Connecting the same endpoints by a different service is insufficient.
  if (!routeSteps.every(ids => ids.some(id => sets.all.has(id)))) return null;
  if (routeSteps.every(ids => ids.some(id => sets.included.has(id) ||
    (pass.id === 'jr-pass-national' && id.startsWith('shink-')) ||
    (pass.id === 'meitetsu-2day-free' && leg.fareSource === 'official')))) {
    return { status: 'included', surchargeJpy: 0 };
  }
  const surchargeJpy = leg.distanceKm < 25 ? 0 :
    Math.min(1800, Math.round((500 + leg.distanceKm * 10) / 100) * 100);
  return surchargeJpy < leg.oneWayJpy ? { status: 'surcharge', surchargeJpy } : null;
}

interface ChosenPassWindow {
  pass: PassItem;
  variantLabel: string;
  adultJpy: number;
  childJpy: number;
  startDay: number;
  endDay: number;
  isDated: boolean;
  hits: (LegHit | null)[];
}

function formatActivationLabel(
  startDay: number,
  endDay: number,
  effectiveTripDays: number,
  isDated: boolean
): { label: string; isSubWindow: boolean } {
  if (!isDated) {
    return { label: '按乘次分别购票', isSubWindow: false };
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
): ChosenPassWindow | null {
  const hits = legs.map((leg, i) =>
    focusMask && !focusMask[i] ? null : checkPassCoversLeg(pass, leg));
  if (!hits.some(Boolean)) return null;

  // Airport singles are purchased per ride. A mixed itinerary can use different
  // destinations without applying the cheapest variant to all legs.
  if (isSingleRide(pass)) {
    let adultJpy = 0;
    let childJpy = 0;
    const quantities = new Map<string, number>();
    legs.forEach((leg, i) => {
      const variant = singleRideVariant(pass, leg.fromId, leg.toId);
      if (!hits[i] || !variant || variant.adultJpy >= leg.oneWayJpy) {
        hits[i] = null;
        return;
      }
      quantities.set(variant.label, (quantities.get(variant.label) ?? 0) + leg.count);
      adultJpy += variant.adultJpy * leg.count;
      childJpy += (variant.childJpy ?? Math.round(variant.adultJpy / 2)) * leg.count;
    });
    if (!quantities.size) return null;
    const variantLabel = [...quantities].map(([label, n]) => label + ' × ' + n).join('、');
    return { pass, adultJpy, childJpy, variantLabel, hits, startDay: 1, endDay: effectiveTripDays, isDated: false };
  }

  let best: ChosenPassWindow | null = null;
  let bestSaving = -Infinity;
  for (const variant of pass.variants) {
    const days = variant.days ?? effectiveTripDays;
    for (let startDay = 1; startDay <= Math.max(1, effectiveTripDays - days + 1); startDay++) {
      const endDay = Math.min(effectiveTripDays, startDay + days - 1);
      const active = hits.map((hit, i) =>
        legs[i].day >= startDay && legs[i].day <= endDay ? hit : null);
      const covered = legs.filter((_, i) => active[i]);
      if (!covered.length) continue;
      const stations = new Set(covered.flatMap(l => [l.fromId, l.toId]));
      if (!eligibleVariant(pass, variant, stations)) continue;
      if (variant.origin && [...stations].some(id =>
        ['shinjuku', 'machida'].includes(id) && id !== variant.origin)) continue;
      if (pass.id === 'jr-nex-round-trip') {
        // One departure from Narita and one return, in that order.
        const outward = legs.findIndex((leg, i) => active[i] && leg.fromId === 'nrt');
        if (outward < 0) continue;
        const back = legs.findIndex((leg, i) => i > outward && active[i] && leg.toId === 'nrt');
        const repeated = legs[outward].count === 2;
        if (!repeated && (back < 0 || legs[outward].count !== 1 || legs[back].count !== 1)) continue;
        active.forEach((_, i) => { if (i !== outward && (repeated || i !== back)) active[i] = null; });
      }
      if (pass.id === 'keisei-skyliner-subway' || pass.id === 'keikyu-haneda-subway') {
        const airport = pass.id === 'keisei-skyliner-subway' ? 'nrt' : 'hnd';
        const rides = covered.filter(l => l.fromId === airport || l.toId === airport);
        const limit = variant.label.includes('往返') ? 2 : 1;
        if (rides.reduce((n, l) => n + l.count, 0) > limit ||
          (rides.length === 2 && rides[0].fromId !== airport)) continue;
      }
      if (variant.origin || ['seibu-kawagoe-pass', 'tobu-kawagoe-discount', 'nankai-koyasan-pass',
        'tobu-nikko-world-heritage', 'tobu-nikko-all-area', 'keio-mt-takao-ticket'].includes(pass.id)) {
        const origin = variant.origin ?? covered[0].fromId;
        const out = covered.filter(l => l.fromId === origin).reduce((n, l) => n + l.count, 0);
        const back = covered.filter(l => l.toId === origin).reduce((n, l) => n + l.count, 0);
        if (out > 1 || back > 1) continue;
      }
      const saving = active.reduce((sum, hit, i) => sum +
        (hit ? (legs[i].oneWayJpy - hit.surchargeJpy) * legs[i].count : 0), -variant.adultJpy);
      if (saving <= bestSaving) continue;
      bestSaving = saving;
      best = { pass, variantLabel: variant.label, adultJpy: variant.adultJpy,
        childJpy: variant.childJpy ?? Math.round(variant.adultJpy / 2),
        startDay, endDay, isDated: true, hits: active };
    }
  }
  return best;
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

  for (const [i, leg] of legs.entries()) {
    let bestHit: {
      status: 'included' | 'surcharge';
      surchargeJpy: number;
      passName: string;
    } | null = null;

    for (const ch of chosenList) {
      const hit = ch.hits[i];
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
    childPassCostJpy: chosenList.reduce((n, ch) => n + ch.childJpy, 0),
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
 * Evaluate ANY ordered multi-day station legs across the catalog and smart 2-pass combos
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
    const bestWin = findBestWindowForPass(pass, legs, effectiveTripDays);
    if (!bestWin) continue;
    const plan = evaluateChosenWindows(
      [bestWin],
      legs,
      effectiveTripDays,
      cashTotalJpy
    );
    if (plan) {
      singleWinners.set(pass.id, { plan, chosen: bestWin });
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
        if (compSec) candidates.push([primary.chosen, compSec]);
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
    // Prefer a simple point-to-point ticket when two options cost the same.
    const ticketDiff = Number(b.passes.some(isSingleRide)) - Number(a.passes.some(isSingleRide));
    if (ticketDiff) return ticketDiff;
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
        [win],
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
    bestPlan: sorted[0]?.savingJpy > 0 ? sorted[0] : null,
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

/** Quick preset multi-day scenic routes using the station atlas */
export interface MapStopPreset {
  id: string;
  name: string;
  subtitle: string;
  tripDays: number;
  stops: TripStop[];
}

function preset(id: string, name: string, days: string[][]): MapStopPreset {
  const stops = days.flatMap((ids, i) => ids.map(stationId => ({ stationId, day: i + 1 })));
  const subtitle = stops.map(s => getStationShortLabel(STATION_BY_ID[s.stationId])).join(' → ');
  return { id, name, subtitle, tripDays: days.length, stops };
}

export const MAP_STOP_PRESETS: MapStopPreset[] = [
  preset('osaka-usj', '大阪出发 · 环球影城一日往返', [['osaka', 'usj', 'osaka']]),
  preset('tokyo-disney', '东京亲子 3 日 · 迪士尼与市区', [
    ['nrt', 'tokyo'], ['maihama', 'tokyo'], ['nrt'],
  ]),
  preset('kansai-first', '关西初游 5 日 · 京阪奈与 USJ', [
    ['kix', 'osaka'], ['usj', 'osaka'], ['nara', 'osaka'], ['kyoto'], ['kix'],
  ]),
  preset('sapporo-subway', '札幌一日 · 白色恋人与薄野', [
    ['sapporo', 'miyanosawa', 'maruyama-koen', 'odori-sapporo', 'susukino', 'sapporo'],
  ]),
  preset('asahiyama-day', '札幌出发 · 旭山动物园一日往返', [
    ['sapporo', 'asahikawa', 'asahiyama-zoo', 'asahikawa', 'sapporo'],
  ]),
  preset('fukuoka-city', '福冈一日 · 机场与市区地铁', [
    ['fukuoka-airport', 'hakata', 'ohori-koen', 'tenjin', 'nakasu-kawabata', 'hakata'],
  ]),
  preset('nagoya-inuyama', '中部 3 日 · 名古屋与犬山', [
    ['ngo', 'nagoya'], ['inuyama', 'nagoya'], ['ngo'],
  ]),
  preset('hiroshima-weekend', '大阪出发 · 广岛宫岛 2 日', [
    ['osaka', 'hiroshima'], ['miyajima', 'hiroshima', 'osaka'],
  ]),
  {
    id: 'preset-tokyo-6d-combo',
    name: '东京 6 日混搭：2 日市区 + 3 日广域远郊',
    subtitle: '东京市区 → 河口湖 → 轻井泽 → 越后汤泽',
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
