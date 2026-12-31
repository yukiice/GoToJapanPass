import { eligibleFor, type HeldTicket, type TripPreferences } from './trip-preferences';
import { discountDay, travelDate, tripMinute } from './trip-calendar';
import { LOCAL_SERVICES } from './travel-options';
import { partyFare, SOLO, type Travelers } from './travelers';
import { ROUTE_FARE_REFERENCES } from './route-fare-references';
import { OSAKA_ZONES } from './osaka-zones';
import { ACCESS_ORIGINS, SOURCED_FARES } from './sourced-fares';
import { eligibleVariant, isAdultOnly, REPEATABLE_LOCAL_PASSES, isSingleRide, singleRideVariant } from './ticket-rules';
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

// Departure time and service belong to the ride arriving at this stop.
export interface RideOptions {
  time?: string;
  local?: boolean;
}

export interface TripStop extends RideOptions {
  stationId: string;
  day: number; // 1-based trip day (Day 1, Day 2, ...)
}

export interface CustomStationLeg extends RideOptions {
  supplement?: number;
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
  fareSource: 'reference' | 'estimate' | 'official' | 'missing';
  sourceUrl?: string;
  fareCheckedAt?: string;
  fareNote?: string;
  childOneWayJpy?: number;
}

export function needsFare(leg: CustomStationLeg) {
  return leg.fareSource === 'missing' && !leg.isCustomFare;
}

export function childFare(leg: CustomStationLeg): number {
  if (!leg.isCustomFare && leg.childOneWayJpy !== undefined) return leg.childOneWayJpy;
  return Math.round(leg.oneWayJpy / 2);
}

export function groupLegFare(leg: CustomStationLeg, travelers: Travelers): number {
  return partyFare(travelers, leg.oneWayJpy, childFare(leg)) * leg.count;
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
  if (minutes <= 0) return '时间待确认';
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
  childUncoveredCashJpy: number;
  uncoveredCashJpy: number;
  surchargeJpy: number;
  totalCostJpy: number;
  savingJpy: number;
  coveredLegCount: number;
  totalLegCount: number;
  legBreakdown: LegCoverageStatus[];
}

export interface CustomTripEvaluation {
  preferences: TripPreferences;
  startDate?: string;
  travelers: Travelers;
  missingFares: number;
  singlePlans: CustomEvaluatedPlan[];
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

const MODE_LABELS: Record<CorridorMode, string> = {
  shinkansen: '新干线',
  jr: 'JR 铁道',
  private: '私铁',
  subway: '城市地铁',
  walk: '步行',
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

const isNex = (key: string) => ROUTE_FARE_REFERENCES[key]?.modeLabel.includes('N’EX');

export const EXACT_FARE_ANCHORS: Record<string, { jpy: number; modeLabel: string }> = {
  ...ROUTE_FARE_REFERENCES,
  ...SOURCED_FARES,
};

/** Official realistic one-way duration anchors in minutes (undirected pairs) */
const EXACT_DURATION_ANCHORS: Record<string, number> = {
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
  'kanazawa|tokyo': 150,
  'kanazawa|karuizawa': 105,
  'kanazawa|kyoto': 135,
  'kanazawa|osaka': 160,
  'nagoya|takayama': 145,
  'shinano-omachi|toyama': 360,
  'kix|namba': 38,
  'kyoto|osaka': 29,
  'nara|osaka': 45,
  'kobe|osaka': 22,
  'kinosaki|osaka': 165,
  'amanohashidate|kyoto': 130,
  'okayama|shin-osaka': 48,
  'hiroshima|shin-osaka': 82,
  'hiroshima|osaka': 88,
  'hiroshima|miyajima': 37,
  'cts|sapporo': 37,
  'otaru|sapporo': 34,
  'noboribetsu|sapporo': 75,
  'hakodate|noboribetsu': 155,
  'hakodate|sapporo': 225,
  'asahikawa|sapporo': 85,
  'furano|sapporo': 120,
  'nakafurano|sapporo': 115,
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
    case 'walk':
      return Math.ceil(km * 15);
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

// A section of a connection can be requested in either direction.
const CONNECTIONS = [
  ...['kurama', 'kibune', 'yase-hieizan'].map(id => ['kyoto', 'tofukuji', 'demachiyanagi', id]),
  ...['osaka', 'shin-osaka', 'esaka'].map(id => [id, 'senri-chuo', 'banpaku']),
  ['miyajima', 'miyajimaguchi', 'hiroshima', 'hiroshima-port', 'matsuyama-port', 'matsuyama', 'dogo-onsen'],
  ['kishi', 'wakayama', 'kix'],
  ['dogo-onsen', 'matsuyama', 'okayama'],
];

// Separate tickets must remain separate legs so that a rail pass cannot
// inadvertently cover the connecting bus or private railway. A through fare
// takes precedence over these suggested interchanges.
function directConnection(from: string, to: string): string[] {
  let via: string | undefined;
  const pair = anchorKey(from, to);
  if (!EXACT_FARE_ANCHORS[pair] || pair === 'hiroshima|miyajima') {
    for (const connection of CONNECTIONS) {
      const start = connection.indexOf(from);
      const end = connection.indexOf(to);
      if (start < 0 || end < 0 || start === end) continue;
      const oneWay = connection.slice(Math.min(start, end), Math.max(start, end) + 1);
      if (start > end) oneWay.reverse();
      return oneWay;
    }
    for (const [destination, origin] of [[from, to], [to, from]]) {
      const gateway = destination === 'ginzan-onsen' ? 'oishida'
        : destination === 'asahiyama-zoo' ? 'asahikawa' : undefined;
      if (gateway && EXACT_FARE_ANCHORS[anchorKey(origin, gateway)] &&
          SOURCED_FARES[anchorKey(gateway, destination)]) {
        via = gateway;
        break;
      }
      if (SOURCED_FARES[anchorKey(destination, 'fujigaoka')]?.corridors === 'private-linimo' &&
          SOURCED_FARES[anchorKey(origin, 'fujigaoka')]?.corridors === 'subway-nagoya') {
        via = 'fujigaoka';
      }
    }
  }
  const stops = via ? [from, via, to] : [from, to];
  return stops;
}

// Known interchange patterns. Only split at a real ticket boundary or an
// explicitly priced interchange, never at an arbitrary node along a line.
const INTERCHANGES = [
  ['tokyo', 'kanda', 'asakusa'], ['tokyo', 'ueno', 'asakusa'],
  ['hakata', 'yakuin', 'dazaifu'], ['hakata', 'tenjin', 'dazaifu'],
  ['kyoto', 'osaka', 'namba'], ['kyoto', 'shin-osaka', 'namba'],
  ['namba', 'nishikujo', 'usj'], ['namba', 'osaka', 'usj'],
  ['tokyo', 'odawara', 'hakone-yumoto'], ['tokyo', 'shinjuku', 'hakone-yumoto'],
  ['sapporo', 'asahikawa', 'biei', 'shirogane-blue-pond'],
  ['shinjuku', 'shinagawa', 'kyoto'], ['shinjuku', 'tokyo', 'kyoto'],
  ['tokyo', 'shin-osaka', 'usj'], ['tokyo', 'osaka', 'usj'],
  ['kyoto', 'shin-osaka', 'hiroshima'], ['kix', 'osaka', 'usj'],
];

function distance(a: string, b: string) {
  return haversineKm(STATION_BY_ID[a].coords, STATION_BY_ID[b].coords);
}

function validInterchange(ids: string[]) {
  if (new Set(ids).size !== ids.length) return false;
  let km = 0;
  for (let i = 1; i < ids.length; i++) {
    if (!EXACT_FARE_ANCHORS[anchorKey(ids[i - 1], ids[i])]) return false;
    km += distance(ids[i - 1], ids[i]);
  }
  return km <= distance(ids[0], ids.at(-1)!) * 1.45 + 12;
}

const osakaMetro = new Set(OSAKA_ZONES.map(([id]) => id));
const gateways: Record<string, string[]> = {
  ...ACCESS_ORIGINS, 'hakone-yumoto': ['odawara', 'shinjuku'],
  'shirogane-blue-pond': ['biei'], biei: ['asahikawa'],
  'minoo-kayano': ['esaka'], 'ghibli-park': ['nagoya', 'fujigaoka'],
  usj: ['osaka', 'shin-osaka'], 'shinjuku': ['tokyo', 'shinagawa'],
};

function interchangePaths(from: string, to: string) {
  const base = directConnection(from, to);
  if (base.length > 2 || !STATION_BY_ID[from] || !STATION_BY_ID[to]) return [base];
  const paths: string[][] = EXACT_FARE_ANCHORS[anchorKey(from, to)] ? [base] : [];
  const push = (ids: string[]) => {
    if (validInterchange(ids) && !paths.some(p => p.join() === ids.join())) paths.push(ids);
  };
  for (const route of INTERCHANGES) {
    if (route[0] === from && route.at(-1) === to) push(route);
    if (route[0] === to && route.at(-1) === from) push([...route].reverse());
  }
  if (paths.length) return paths;
  for (const [origin, dest] of [[from, to], [to, from]]) {
    const hubs = osakaMetro.has(dest) && !osakaMetro.has(origin) ?
      ['osaka', 'shin-osaka', 'namba', 'tennoji'] : gateways[dest] ?? [];
    for (const hub of hubs) {
      if (hub === dest || hub === origin) continue;
      const route = [...directConnection(origin, hub), ...directConnection(hub, dest).slice(1)];
      push(origin === from ? route : route.reverse());
    }
  }
  if (paths.length) return paths;
  // Keep an unpriced trunk separate from a known last-mile bus, ferry or walk.
  // Use only a terminal branch and require the trunk to be connected.
  for (const [origin, dest] of [[from, to], [to, from]]) {
    const edges = FULL_GRAPH.get(dest);
    if (edges?.length !== 1 || !['bus', 'ferry', 'walk'].includes(edges[0].mode)) continue;
    const hub = edges[0].to;
    if (hub !== origin && EXACT_FARE_ANCHORS[anchorKey(hub, dest)] &&
        findShortestRailPath(origin, hub).routeSteps.length) {
      return [origin === from ? [origin, hub, dest] : [dest, hub, origin]];
    }
  }
  return [base];
}

export function routeStopIds(from: string, to: string, roundTrip = false): string[] {
  const stops = interchangePaths(from, to)[0];
  return roundTrip ? [...stops, ...stops.slice(0, -1).reverse()] : [...stops];
}

export function routeChoices(from: string, to: string) {
  return interchangePaths(from, to).flatMap(ids => {
    const choices = [{ ids, local: false }];
    if (ids.some((id, i) => i && LOCAL_SERVICES[anchorKey(id, ids[i - 1])])) choices.push({ ids, local: true });
    return choices;
  });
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

/** Find realistic shortest rail path between any two stations (avoiding Shinkansen priority on urban hops below 70 km) */
function computeRailPath(fromId: string, toId: string, allowed?: Set<string>): {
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
  const allowShinkansenPriority = directKm >= 70;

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
      case 'walk':
        return 6;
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
      const incoming = prev.get(curr.id);
      const transfer = incoming && incoming.corridorId !== e.corridorId ? 2.5 : 0;
      const nextCost = curr.cost + e.distKm * modeWeight(e.mode) + 0.4 + transfer;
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

  // Disconnected components have no known path, fare or running time.
  if (!prev.has(toId)) {
    return {
      routeSteps: [],
      stationPath: [],
      totalKm: 0,
      dominantMode: 'jr',
      modesUsed: new Set(),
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
  'kix|nara': 'jrw-haruka jrw-kansai-core', 'kix|kobe': 'jrw-haruka jrw-kobe-himeji',
  'shinjuku|tokyo': 'jr-chuo-kanto',
};

// Keep recent graph searches across fare, date and traveler edits.
const pathCache = new Map<string, ReturnType<typeof computeRailPath>>();
function findShortestRailPath(from: string, to: string, service = '') {
  const key = from + '|' + to + '|' + service;
  const cached = pathCache.get(key);
  if (cached) {
    pathCache.delete(key);
    pathCache.set(key, cached);
    return cached;
  }
  const result = computeRailPath(from, to, service ? new Set(service.split(' ')) : undefined);
  if (pathCache.size >= 512) pathCache.delete(pathCache.keys().next().value!);
  pathCache.set(key, result);
  return result;
}

export function buildCustomStationLeg(
  fromId: string,
  toId: string,
  count = 1,
  day = 1,
  local = false
): CustomStationLeg | null {
  const stA = STATION_BY_ID[fromId];
  const stB = STATION_BY_ID[toId];
  if (!stA || !stB || fromId === toId) return null;

  const pair = anchorKey(fromId, toId);
  const alternative = local ? LOCAL_SERVICES[pair] : undefined;
  const source = alternative ?? SOURCED_FARES[pair] ?? ROUTE_FARE_REFERENCES[pair];
  const service = source?.corridors ?? SERVICE_CORRIDORS[pair];
  const route = findShortestRailPath(fromId, toId, service);
  const pathCoords: [number, number][] = route.stationPath
    .map(id => [...STATION_BY_ID[id].coords]);

  const exact = source;
  let oneWayJpy: number;
  let modeLabel: string;

  if (!route.routeSteps.length) {
    oneWayJpy = 0;
    modeLabel = '交通自理';
  } else if (exact) {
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
    } else if (stA.region === 'okinawa' && stB.region === 'okinawa' && route.modesUsed.has('bus')) {
      modeLabel = route.modesUsed.size > 1 ? '冲绳单轨 + 巴士' : '冲绳巴士';
      oneWayJpy = Math.round((450 + km * 23) / 10) * 10;
    } else if (stA.region === 'okinawa' && stB.region === 'okinawa') {
      oneWayJpy = Math.min(400, Math.max(250, Math.round((230 + km * 14) / 10) * 10));
      modeLabel = '冲绳单轨电车';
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

  const timetableMinutes = source?.origin === fromId ? source?.minutes : source?.reverseMinutes ?? source?.minutes;
  const durationMinutes = !route.routeSteps.length ? 0 : timetableMinutes ?? estimateDurationMinutes(
    stA,
    stB,
    route.totalKm,
    route.dominantMode
  );

  return {
    local: !!alternative,
    supplement: source?.supplement,
    id: `${fromId}->${toId}`,
    fromId,
    toId,
    fromName: stA.name.replace(/（.*?）/g, '').trim(),
    toName: stB.name.replace(/（.*?）/g, '').trim(),
    day,
    distanceKm: route.totalKm,
    durationMinutes,
    modeLabel,
    operators: route.operators.map(badge => ({ ...badge })),
    oneWayJpy,
    estimatedOneWayJpy: oneWayJpy,
    isCustomFare: false,
    count,
    pathCoords,
    routeSteps: route.routeSteps.map(ids => [...ids]),
    fareSource: !route.routeSteps.length ? 'missing' : !exact ? 'estimate' : !alternative && SOURCED_FARES[pair] ? 'official' : 'reference',
    sourceUrl: source?.url,
    fareCheckedAt: source?.checkedAt,
    fareNote: source?.note ?? (pair === 'hiroshima|miyajima' ? SOURCED_FARES['miyajima|miyajimaguchi'].note : undefined),
    childOneWayJpy: route.routeSteps.length ? source?.childJpy : undefined,
  };
}

type LegHit = { status: 'included' | 'surcharge'; surchargeJpy: number };

function checkPassCoversLeg(pass: PassItem, leg: CustomStationLeg, travelers: Travelers): LegHit | null {
  const { routeSteps, fromId, toId } = leg;
  if (!routeSteps.length) return null;
  const sets = PASS_CORRIDOR_SETS[pass.id];
  const endpoints = [fromId, toId];
  if (leg.local && (isSingleRide(pass) || pass.id === 'jr-nex-round-trip' || pass.id === 'keisei-skyliner-subway')) return null;
  if (isSingleRide(pass) && !singleRideVariant(pass, fromId, toId)) return null;
  if (pass.id === 'jr-nex-round-trip' && !isNex(anchorKey(fromId, toId))) return null;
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
    (pass.id === 'meitetsu-2day-free' && leg.modeLabel.startsWith('名铁') && leg.modeLabel.includes('普通车'))))) {
    return { status: 'included', surchargeJpy: 0 };
  }
  // A private-rail base fare covers an ordinary train. Distance is not
  // evidence that a paid seat was selected. Unknown supplements and
  // cross-company exceptions must not turn into free travel.
  const surchargeJpy = leg.supplement;
  if (!surchargeJpy) {
    const ordinary = leg.local || leg.modeLabel === '私铁' || leg.modeLabel.includes('普通车') ||
      leg.modeLabel.includes('小田急 + 江之电');
    return ordinary && routeSteps.every(ids => ids.some(id =>
      sets.included.has(id) || (id.startsWith('private-') && sets.surcharge.has(id))))
      ? { status: 'included', surchargeJpy: 0 } : null;
  }
  return partyFare(travelers, surchargeJpy) < partyFare(travelers, leg.oneWayJpy, childFare(leg))
    ? { status: 'surcharge', surchargeJpy } : null;
}

interface ChosenPassWindow {
  pass: PassItem;
  variantLabel: string;
  adultJpy: number;
  childJpy: number;
  startDay: number;
  endDay: number;
  isDated: boolean;
  purchaseLabel?: string;
  hits: (LegHit | null)[];
}

function mergePurchases(tickets: ChosenPassWindow[]): ChosenPassWindow {
  if (tickets.length === 1) return tickets[0];
  const first = tickets[0];
  const hits = first.hits.map((_, i) => tickets.find(t => t.hits[i])?.hits[i] ?? null);
  const counts = new Map<string, string[]>();
  for (const ticket of tickets) {
    const starts = counts.get(ticket.variantLabel) ?? [];
    starts.push(ticket.purchaseLabel ?? String(ticket.startDay));
    counts.set(ticket.variantLabel, starts);
  }
  const purchases = [...counts];
  return {
    ...first, hits, endDay: tickets[tickets.length - 1].endDay,
    adultJpy: tickets.reduce((sum, t) => sum + t.adultJpy, 0),
    childJpy: tickets.reduce((sum, t) => sum + t.childJpy, 0),
    variantLabel: purchases.map(([name, starts]) => name + ' × ' + starts.length).join('、'),
    purchaseLabel: purchases.map(([name, starts]) =>
      (purchases.length > 1 ? name + ' ' : '') + (starts[0].includes(':') ? starts.join('、') : '第 ' + starts.join('、') + ' 天分别启用')).join('，'),
  };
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


// Keep all profitable windows for each product, including those that
// are suboptimal alone. A second ticket may already cover its best days.
interface WindowOption {
  ticket: ChosenPassWindow;
  saving: number;
}

// At each ride a product is unused, active in a specific window, or
// exhausted. Histories with the same remaining coverage have identical
// future choices, so retain only the best one. Repeatable city tickets
// become available again after the last ride in the purchased window.
function scheduleTickets(groups: WindowOption[][], legs: CustomStationLeg[], travelers: Travelers) {
  const starts = groups.map(group => {
    const index = new Map<number, number[]>();
    group.forEach(({ ticket }, id) => {
      const first = ticket.hits.findIndex(Boolean);
      const values = index.get(first) ?? [];
      values.push(id);
      index.set(first, values);
    });
    return index;
  });
  const last = groups.map(group => group.map(({ ticket }) =>
    ticket.hits.reduce((prev, hit, i) => hit ? i : prev, -1)));
  const repeat = groups.map(group => REPEATABLE_LOCAL_PASSES.has(group[0].ticket.pass.id));
  type State = { ids: number[]; saved: number; bought: ChosenPassWindow[][] };
  let states: State[] = [{ ids: [-1, -1], saved: 0, bought: [[], []] }];
  for (let i = 0; i < legs.length; i++) {
    const next = new Map<string, State>();
    for (const state of states) {
      const choices = (k: number) => state.ids[k] === -1 ? [-1, ...(starts[k]?.get(i) ?? [])] : [state.ids[k]];
      for (const a of choices(0)) for (const b of choices(1)) {
        const ids = [a, b];
        const bought = [...state.bought];
        let saved = state.saved;
        let adult = legs[i].oneWayJpy;
        let child = childFare(legs[i]);
        for (let k = 0; k < groups.length; k++) {
          const id = ids[k];
          if (id < 0) continue;
          const ticket = groups[k][id].ticket;
          if (state.ids[k] !== id) {
            saved -= partyFare(travelers, ticket.adultJpy, ticket.childJpy);
            bought[k] = [...bought[k], ticket];
          }
          const hit = ticket.hits[i];
          if (hit) {
            adult = Math.min(adult, hit.surchargeJpy);
            if (!isAdultOnly(ticket.pass.id)) child = Math.min(child, Math.round(hit.surchargeJpy / 2));
          }
          if (last[k][id] === i) ids[k] = repeat[k] ? -1 : -2;
        }
        saved += groupLegFare(legs[i], travelers) - partyFare(travelers, adult, child) * legs[i].count;
        const key = ids.join(',');
        const previous = next.get(key);
        if (!previous || saved > previous.saved || (saved === previous.saved &&
          bought[0].length + bought[1].length < previous.bought[0].length + previous.bought[1].length)) {
          next.set(key, { ids, saved, bought });
        }
      }
    }
    states = [...next.values()];
  }
  const winner = states.reduce((best, s) => s.saved > best.saved ? s : best);
  return winner.bought.filter(list => list.length).map(mergePurchases);
}

function findBestWindowForPass(
  pass: PassItem,
  legs: CustomStationLeg[],
  effectiveTripDays: number,
  travelers: Travelers,
  startDate?: string,
  options: WindowOption[] = [],
  focusMask?: boolean[],
  held?: HeldTicket
): ChosenPassWindow | null {
  const hits = legs.map((leg, i) =>
    focusMask && !focusMask[i] ? null : checkPassCoversLeg(pass, leg, travelers));
  if (!hits.some(Boolean)) return null;

  // Each pair of rides consumes one ticket. A leg is either a single
  // journey or a return, and user-edited fares can make singles cheaper.
  if (pass.id === 'okinawa-shuttle-two') {
    const variant = pass.variants[0];
    const selected = hits.map((): LegHit | null => null);
    const singles: number[] = [];
    let quantity = 0;
    legs.forEach((leg, i) => {
      if (!hits[i]) return;
      if (leg.count === 1) singles.push(i);
      if (leg.count === 2 && leg.oneWayJpy * 2 > variant.adultJpy) {
        selected[i] = hits[i];
        quantity++;
      }
    });
    singles.sort((a, b) => legs[b].oneWayJpy - legs[a].oneWayJpy);
    for (let j = 1; j < singles.length; j += 2) {
      const a = singles[j - 1], b = singles[j];
      if (legs[a].oneWayJpy + legs[b].oneWayJpy <= variant.adultJpy) break;
      selected[a] = hits[a];
      selected[b] = hits[b];
      quantity++;
    }
    if (!quantity) return null;
    return { pass, adultJpy: variant.adultJpy * quantity, childJpy: 0,
      variantLabel: variant.label + ' × ' + quantity, hits: selected,
      startDay: 1, endDay: effectiveTripDays, isDated: false };
  }

  // Airport singles are purchased per ride. A mixed itinerary can use different
  // destinations without applying the cheapest variant to all legs.
  if (isSingleRide(pass)) {
    let adultJpy = 0;
    let childJpy = 0;
    const quantities = new Map<string, number>();
    legs.forEach((leg, i) => {
      const variant = singleRideVariant(pass, leg.fromId, leg.toId);
      const cash = partyFare(travelers, leg.oneWayJpy, childFare(leg));
      if (!hits[i] || !variant || partyFare(travelers, variant.adultJpy, variant.childJpy) >= cash) {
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

  const canRepeat = !held && REPEATABLE_LOCAL_PASSES.has(pass.id) && effectiveTripDays > 1;
  const times = legs.map(leg => tripMinute(leg.day, leg.time));
  const timed = legs.every((leg, i) => !hits[i] || !!leg.time) &&
    legs.every((leg, i) => !leg.time || !legs.slice(0, i).some((l, j) => l.time && times[j] > times[i]));
  const seen = new Set<string>();
  const adultOnly = isAdultOnly(pass.id);
  let best: ChosenPassWindow | null = null;
  let bestSaving = -Infinity;
  for (const variant of pass.variants) {
    if (held && held.variant !== variant.label) continue;
    const days = variant.days ?? effectiveTripDays;
    const hours = timed && (!held || held.time) ? Number(variant.label.match(/(24|28|48|72)\s*小时/)?.[1]) : 0;
    const starts = held ? [tripMinute(held.day, hours ? held.time : undefined)] : hours ? legs.flatMap((_, i) => hits[i] ? [times[i]] : []) :
      Array.from({ length: effectiveTripDays }, (_, i) => i * 1440);
    for (const start of starts) {
      const startDay = Math.floor(start / 1440) + 1;
      const expiry = start + (hours || days * 24) * 60;
      const endDay = Math.min(effectiveTripDays, Math.ceil(expiry / 1440));
      const active = hits.map((hit, i) => times[i] >= start && times[i] < expiry ? hit : null);
      const covered = legs.filter((_, i) => active[i]);
      if (!covered.length) continue;
      const stations = new Set(covered.flatMap(l => [l.fromId, l.toId]));
      if (held && variant.origin) stations.add(variant.origin);
      if (!eligibleVariant(pass, variant, stations,
        discountDay(pass.id, travelDate(startDate, startDay)))) continue;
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
      const childJpy = adultOnly ? 0 : variant.childJpy ?? Math.round(variant.adultJpy / 2);
      const saving = active.reduce((sum, hit, i) => {
        if (!hit) return sum;
        const leg = legs[i];
        const saved = adultOnly
          ? travelers.adults * (leg.oneWayJpy - hit.surchargeJpy)
          : partyFare(travelers, leg.oneWayJpy, childFare(leg)) - partyFare(travelers, hit.surchargeJpy);
        return sum + saved * leg.count;
      }, -partyFare(travelers, variant.adultJpy, childJpy));
      const purchaseLabel = held ? '已购 · 第 ' + held.day + ' 天' +
        (hours ? ' ' + held.time + ' 启用（' + hours + ' 小时）' : '起算，按天核算') : hours ? '第 ' + startDay + ' 天 ' + legs[active.findIndex(Boolean)].time +
        ' 启用（' + hours + ' 小时）' : undefined;
      const ticket = { pass, variantLabel: variant.label, adultJpy: variant.adultJpy,
        childJpy, startDay, endDay, isDated: true, hits: active, purchaseLabel };
      const key = variant.label + ':' + active.map(h => h ? '1' : '0').join('');
      if (seen.has(key)) continue;
      seen.add(key);
      if (saving > 0) options.push({ ticket, saving });
      if (saving <= bestSaving) continue;
      bestSaving = saving;
      best = ticket;
    }
  }
  return canRepeat && options.length > 1 ? scheduleTickets([options], legs, travelers)[0] ?? best : best;
}

function evaluateChosenWindows(
  chosenList: ChosenPassWindow[],
  legs: CustomStationLeg[],
  effectiveTripDays: number,
  cashTotalJpy: number,
  travelers: Travelers
): CustomEvaluatedPlan | null {
  if (chosenList.length === 0) return null;

  let passCostJpy = 0;
  const variantLabels: string[] = [];
  const activationWindows: PassActivationWindow[] = [];

  for (const ch of chosenList) {
    passCostJpy += partyFare(travelers, ch.adultJpy, ch.childJpy);
    variantLabels.push(ch.pass.id === 'okinawa-shuttle-two'
      ? `${ch.pass.issuer} · ${ch.variantLabel}`
      : `${ch.pass.name}（${ch.variantLabel}）`);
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
      isSubWindow: !!ch.purchaseLabel || fmtWin.isSubWindow,
      label: ch.pass.id === 'okinawa-shuttle-two' ? '每张限乘两次，儿童另购普通票' : ch.purchaseLabel ?? fmtWin.label,
    });
  }

  let uncoveredCashJpy = 0;
  let childUncoveredCashJpy = 0;
  let surchargeJpy = 0;
  let coveredLegCount = 0;
  const legBreakdown: LegCoverageStatus[] = [];

  for (const [i, leg] of legs.entries()) {
    let bestHit: {
      status: 'included' | 'surcharge';
      surchargeJpy: number;
      passName: string;
      coversChild: boolean;
    } | null = null;

    for (const ch of chosenList) {
      const hit = ch.hits[i];
      if (hit) {
        if (!bestHit || hit.surchargeJpy < bestHit.surchargeJpy) {
          bestHit = {
            status: hit.status,
            surchargeJpy: hit.surchargeJpy,
            passName: ch.pass.name,
            coversChild: !isAdultOnly(ch.pass.id),
          };
        }
      }
    }

    if (!bestHit?.coversChild) childUncoveredCashJpy += childFare(leg) * leg.count;
    if (bestHit) {
      coveredLegCount += 1;
      const scTotal = partyFare(travelers, bestHit.surchargeJpy,
        bestHit.coversChild ? undefined : 0) * leg.count;
      const childCash = bestHit.coversChild ? 0 : travelers.children * childFare(leg) * leg.count;
      uncoveredCashJpy += childCash;
      surchargeJpy += scTotal;
      legBreakdown.push({
        legId: leg.id,
        status: bestHit.status,
        coveredByPassName: bestHit.passName,
        surchargeJpy: scTotal,
        cashJpy: childCash,
      });
    } else {
      const cashTotal = groupLegFare(leg, travelers);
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
    childUncoveredCashJpy,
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

function computeDailyPace(legs: CustomStationLeg[], travelers: Travelers): {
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
    prev.cashJpy += groupLegFare(leg, travelers);
    byDay.set(leg.day, prev);
  }

  const dailyPace: DailyPaceSummary[] = Array.from(byDay.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([day, agg]) => {
      let paceLevel: PaceLevel = 'relaxed';
      let paceLabel = '轻松';
      let advice: string | undefined;

      if (agg.minutes === 0) {
        paceLabel = '待确认';
      } else if (agg.minutes > 270) {
        paceLevel = 'overload';
        paceLabel = '赶路预警';
        advice = `第 ${day} 天纯乘车约 ${formatDurationZh(agg.minutes)}，建议拆成两天或就近住宿一晚，减少折返`;
      } else if (agg.minutes > 185) {
        paceLevel = 'tight';
        paceLabel = '车程偏紧';
        advice = `第 ${day} 天纯乘车约 ${formatDurationZh(agg.minutes)}，建议提前核对班次，留足候车和换乘时间`;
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
  tripDays: number,
  travelers: Travelers = SOLO,
  startDate?: string,
  preferences: TripPreferences = {}
): CustomTripEvaluation {
  const { totalDurationMinutes, dailyPace } = computeDailyPace(legs, travelers);
  const cashTotalJpy = dailyPace.reduce((sum, day) => sum + day.totalCashJpy, 0);
  const missingFares = legs.filter(needsFare).length;
  if (legs.length === 0 || cashTotalJpy === 0 || missingFares) {
    return {
      legs,
      travelers,
      startDate, preferences,
      singlePlans: [],
      missingFares,
      cashTotalJpy,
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
    { plan: CustomEvaluatedPlan; chosen: ChosenPassWindow; options: WindowOption[] }
  >();

  for (const pass of ALL_PASSES) {
    const options: WindowOption[] = [];
    const held = preferences.held;
    if (pass.archived || !eligibleFor(pass, preferences.visitor) || (held && pass.id !== held.id)) continue;
    const bestWin = findBestWindowForPass(pass, legs, effectiveTripDays, travelers, startDate, options, undefined, held);
    if (!bestWin) continue;
    if (held) {
      bestWin.adultJpy = 0;
      bestWin.childJpy = 0;
      bestWin.variantLabel = '已购 · ' + bestWin.variantLabel;
    }
    const plan = evaluateChosenWindows(
      [bestWin],
      legs,
      effectiveTripDays,
      cashTotalJpy,
      travelers
    );
    if (plan) {
      if (!bestWin.isDated && plan.savingJpy > 0) options.push({ ticket: bestWin, saving: plan.savingJpy });
      singleWinners.set(pass.id, { plan, chosen: bestWin, options });
    }
  }

  const singles = [...singleWinners.values()].sort((a, b) => b.plan.savingJpy - a.plan.savingJpy);
  const singlePlans = singles.map(w => w.plan);
  const evaluated = [...singlePlans];

  // A non-positive window can never improve a combination. For disjoint
  // winners their independent optimum is already a tight upper bound.
  const profitable = singles.filter(item => item.options.length);
  for (let i = 0; i < profitable.length; i++) {
    for (let j = i + 1; j < profitable.length; j++) {
      const a = profitable[i], b = profitable[j];
      const overlap = a.chosen.hits.some((hit, k) => hit && b.chosen.hits[k]);
      const candidates = overlap ? [scheduleTickets([a.options, b.options], legs, travelers)]
        : [[a.chosen, b.chosen]];
      // An airport single or a two-ride shuttle ticket can also be bought
      // only for the rides left uncovered by the other product.
      for (const [base, extra] of [[a, b], [b, a]]) {
        if (!overlap || extra.chosen.isDated) continue;
        const fill = findBestWindowForPass(extra.chosen.pass, legs, effectiveTripDays, travelers, startDate, [],
          base.chosen.hits.map(hit => !hit));
        if (fill) candidates.push([base.chosen, fill]);
      }
      let best: CustomEvaluatedPlan | null = null;
      for (const pair of candidates) {
        if (pair.length !== 2) continue;
        const plan = evaluateChosenWindows(pair, legs, effectiveTripDays, cashTotalJpy, travelers);
        if (plan && plan.savingJpy > a.plan.savingJpy && plan.savingJpy > b.plan.savingJpy &&
            (!best || plan.savingJpy > best.savingJpy)) best = plan;
      }
      if (best) evaluated.push(best);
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

  const nationalJrBenchmark = preferences.held ? null : singleWinners.get('jr-pass-national')?.plan ?? null;
  return {
    legs,
    travelers,
    startDate, preferences,
    singlePlans,
    missingFares,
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
      legDay, toStop.local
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
        time: toStop.time,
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
  preset('nagoya-subway', '名古屋一日 · 城堡、大须与水族馆', [
    ['nagoya', 'nagoya-castle', 'sakae', 'osu-kannon', 'nagoya-port', 'nagoya'],
  ]),
  preset('nagoya-ghibli', '名古屋出发 · 吉卜力公园一日往返', [
    ['nagoya', 'fujigaoka', 'ghibli-park', 'fujigaoka', 'nagoya'],
  ]),
  preset('ginzan-onsen', '东京出发 · 银山温泉住一晚', [
    ['tokyo', 'oishida', 'ginzan-onsen'], ['oishida', 'tokyo'],
  ]),
  preset('shirakawago-bus', '高山出发 · 白川乡停留后到金泽', [
    ['takayama', 'shirakawago', 'kanazawa'],
  ]),
  preset('okinawa-aquarium', '冲绳 2 日 · 机场往返美丽海水族馆', [
    ['oka', 'churaumi-aquarium'], ['oka'],
  ]),
  preset('naoshima-day', '宇野港出发 · 直岛一日往返', [
    ['uno-naoshima', 'naoshima-miyanoura', 'uno-naoshima'],
  ]),
  preset('naoshima-teshima', '高松出发 · 直岛与丰岛 2 日', [
    ['takamatsu', 'naoshima-miyanoura'], ['teshima', 'naoshima-miyanoura', 'takamatsu'],
  ]),
  preset('wakayama-tama', '和歌山一日 · 贵志川线看猫站长', [
    ['wakayama', 'idakiso', 'kishi', 'wakayama'],
  ]),
  preset('hiroshima-weekend', '大阪出发 · 广岛宫岛 2 日', [
    ['osaka', 'hiroshima'], ['miyajimaguchi', 'miyajima', 'miyajimaguchi', 'hiroshima', 'osaka'],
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
      { stationId: 'wakayama', day: 5 },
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
    name: '北陆拱形 · 东京—金泽—京都—姬路 7 日',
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
      { stationId: 'miyajimaguchi', day: 2 },
      { stationId: 'miyajima', day: 2 },
      { stationId: 'miyajimaguchi', day: 3 },
      { stationId: 'hiroshima', day: 3 },
      { stationId: 'hiroshima-port', day: 3 },
      { stationId: 'matsuyama-port', day: 3 },
      { stationId: 'matsuyama', day: 3 },
      { stationId: 'dogo-onsen', day: 3 },
      { stationId: 'matsuyama', day: 4 },
      { stationId: 'okayama', day: 4 },
      { stationId: 'kurashiki', day: 4 },
      { stationId: 'shin-osaka', day: 5 },
    ],
  },
  {
    id: 'preset-tohoku-snow-5d',
    name: '东北温泉赏雪：银山—山形—盛冈—新青森 5 日',
    subtitle: '东京 → 仙台 → 大石田换巴士至银山温泉 → 山形 → 盛冈 → 新青森 → 东京（JR 干线）',
    tripDays: 5,
    stops: [
      { stationId: 'tokyo', day: 1 },
      { stationId: 'sendai', day: 1 },
      { stationId: 'oishida', day: 2 },
      { stationId: 'ginzan-onsen', day: 2 },
      { stationId: 'oishida', day: 3 },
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
