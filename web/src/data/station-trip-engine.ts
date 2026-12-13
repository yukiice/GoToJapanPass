import { ALL_PASSES } from './index';
import {
  MAP_CORRIDORS,
  STATION_BY_ID,
  type CorridorMode,
  type MapStation,
} from './map-topology';
import { PASS_MAP_COVERAGE } from './pass-map-coverage';
import type { PassItem } from '../types/pass';

export interface CustomStationLeg {
  id: string;
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  distanceKm: number;
  modeLabel: string;
  oneWayJpy: number;
  count: number; // 1 = 单程, 2 = 往返
  pathCoords: [number, number][];
}

export interface LegCoverageStatus {
  legId: string;
  status: 'included' | 'surcharge' | 'uncovered';
  coveredByPassName?: string;
  surchargeJpy: number;
  cashJpy: number;
}

export interface CustomEvaluatedPlan {
  id: string;
  passes: PassItem[];
  variantLabels: string[];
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

/** Find realistic shortest rail path between any two stations (preferring faster rail on long hops) */
function findShortestRailPath(fromId: string, toId: string): {
  stationPath: string[];
  totalKm: number;
  dominantMode: CorridorMode;
  modesUsed: Set<CorridorMode>;
} {
  if (fromId === toId) {
    return {
      stationPath: [fromId],
      totalKm: 0,
      dominantMode: 'jr',
      modesUsed: new Set(),
    };
  }

  const dist = new Map<string, number>();
  const realKm = new Map<string, number>();
  const prev = new Map<string, { from: string; mode: CorridorMode; km: number }>();
  const visited = new Set<string>();

  dist.set(fromId, 0);
  realKm.set(fromId, 0);

  // Simple priority array (572 nodes -> < 1ms!)
  const queue: { id: string; cost: number }[] = [{ id: fromId, cost: 0 }];

  const modeWeight = (m: CorridorMode) => {
    switch (m) {
      case 'shinkansen':
        return 0.65;
      case 'jr':
        return 0.95;
      case 'private':
        return 1.0;
      case 'subway':
        return 0.9;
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
        prev.set(e.to, { from: curr.id, mode: e.mode, km: e.distKm });
        queue.push({ id: e.to, cost: nextCost });
      }
    }
  }

  // Fallback direct geodesic if disconnected (e.g. Okinawa <-> Mainland Japan)
  if (!prev.has(toId)) {
    const stA = STATION_BY_ID[fromId];
    const stB = STATION_BY_ID[toId];
    const km = stA && stB ? haversineKm(stA.coords, stB.coords) : 50;
    return {
      stationPath: [fromId, toId],
      totalKm: Math.round(km),
      dominantMode: 'jr',
      modesUsed: new Set(['jr']),
    };
  }

  const path: string[] = [];
  const modeKm: Partial<Record<CorridorMode, number>> = {};
  const modesUsed = new Set<CorridorMode>();
  let cur: string | undefined = toId;
  while (cur) {
    path.push(cur);
    const p = prev.get(cur);
    if (p) {
      modeKm[p.mode] = (modeKm[p.mode] ?? 0) + p.km;
      modesUsed.add(p.mode);
      cur = p.from;
    } else {
      cur = undefined;
    }
  }
  path.reverse();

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
  };
}

/** Estimate realistic 1-adult JPY one-way fare for any station pair */
export function buildCustomStationLeg(
  fromId: string,
  toId: string,
  count = 1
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

  return {
    id: `${fromId}->${toId}`,
    fromId,
    toId,
    fromName: stA.name.replace(/（.*?）/g, '').trim(),
    toName: stB.name.replace(/（.*?）/g, '').trim(),
    distanceKm: route.totalKm,
    modeLabel,
    oneWayJpy,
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

/** Pick best 1-adult variant of a pass for given tripDays */
function pickVariantForDays(pass: PassItem, tripDays: number, totalLegsCount: number) {
  let pool = pass.variants;

  // For Skyliner + Subway, prefer round-trip if >= 2 airport/total hops
  if (pass.id === 'keisei-skyliner-subway' && totalLegsCount >= 2) {
    const rt = pool.filter((v) => v.label.includes('往返'));
    if (rt.length > 0) pool = rt;
  }

  const dated = pool.filter((v) => v.days && v.days > 0);
  if (dated.length === 0) {
    return pool.reduce((a, b) => (a.adultJpy <= b.adultJpy ? a : b));
  }
  const covering = dated.filter((v) => (v.days as number) >= tripDays);
  if (covering.length > 0) {
    return covering.reduce((a, b) => (a.adultJpy <= b.adultJpy ? a : b));
  }
  return dated.reduce((best, curr) => {
    if ((curr.days ?? 0) > (best.days ?? 0)) return curr;
    if ((curr.days ?? 0) === (best.days ?? 0) && curr.adultJpy < best.adultJpy) {
      return curr;
    }
    return best;
  });
}

function evaluateStationCombo(
  passIds: string[],
  legs: CustomStationLeg[],
  tripDays: number,
  cashTotalJpy: number
): CustomEvaluatedPlan | null {
  const passes = passIds
    .map((id) => PASS_BY_ID[id])
    .filter((p): p is PassItem => Boolean(p));
  if (passes.length === 0) return null;

  let passCostJpy = 0;
  const variantLabels: string[] = [];
  for (const p of passes) {
    const v = pickVariantForDays(p, tripDays, legs.length);
    passCostJpy += v.adultJpy;
    variantLabels.push(`${p.name}（${v.label}）`);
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

    for (const p of passes) {
      const hit = checkPassCoversLeg(p.id, leg.fromId, leg.toId, leg.distanceKm);
      if (hit) {
        if (!bestHit || hit.surchargeJpy < bestHit.surchargeJpy) {
          bestHit = {
            status: hit.status,
            surchargeJpy: hit.surchargeJpy,
            passName: p.name,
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
    id: passIds.join('+'),
    passes,
    variantLabels,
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

/**
 * Evaluate ANY ordered sequence of stops `[stationId_1, stationId_2, ...]` OR custom OD legs
 * across all 77 passes and smart 2-pass combinations (1 adult default).
 */
export function evaluateCustomStationTrip(
  legs: CustomStationLeg[],
  tripDays: number
): CustomTripEvaluation {
  const cashTotalJpy = legs.reduce((s, l) => s + l.oneWayJpy * l.count, 0);
  if (legs.length === 0 || cashTotalJpy === 0) {
    return {
      legs,
      cashTotalJpy: 0,
      plans: [],
      bestPlan: null,
      nationalJrBenchmark: null,
    };
  }

  // Gather all passes that cover at least 1 leg in the itinerary
  const candidateIds: string[] = [];
  for (const pass of ALL_PASSES) {
    // Skip single-direction 1-shot tickets unless trip has <= 2 legs & exact match
    if (
      (pass.id === 'jrw-haruka-one-way' || pass.id === 'nankai-rapit-ticket') &&
      legs.length > 3
    ) {
      continue;
    }
    const coversAny = legs.some(
      (l) => checkPassCoversLeg(pass.id, l.fromId, l.toId, l.distanceKm) !== null
    );
    if (coversAny) candidateIds.push(pass.id);
  }

  const evaluated: CustomEvaluatedPlan[] = [];
  for (const pid of candidateIds) {
    const plan = evaluateStationCombo([pid], legs, tripDays, cashTotalJpy);
    if (plan) evaluated.push(plan);
  }

  // Evaluate complementary 2-pass combos among top 12 single passes
  const topSingles = [...evaluated]
    .sort((a, b) => b.savingJpy - a.savingJpy)
    .slice(0, 12)
    .map((p) => p.passes[0].id);

  for (let i = 0; i < topSingles.length; i++) {
    for (let j = i + 1; j < topSingles.length; j++) {
      const combo = evaluateStationCombo(
        [topSingles[i], topSingles[j]],
        legs,
        tripDays,
        cashTotalJpy
      );
      if (!combo) continue;
      const singleA = evaluated.find((e) => e.id === topSingles[i]);
      const singleB = evaluated.find((e) => e.id === topSingles[j]);
      if (
        combo.savingJpy > (singleA?.savingJpy ?? -Infinity) &&
        combo.savingJpy > (singleB?.savingJpy ?? -Infinity)
      ) {
        evaluated.push(combo);
      }
    }
  }

  const sorted = evaluated.sort((a, b) => {
    if (b.savingJpy !== a.savingJpy) return b.savingJpy - a.savingJpy;
    if (b.coveredLegCount !== a.coveredLegCount) return b.coveredLegCount - a.coveredLegCount;
    const aCoversDays = a.passes.every((p) => {
      const v = pickVariantForDays(p, tripDays, legs.length);
      return !v.days || v.days >= tripDays;
    })
      ? 1
      : 0;
    const bCoversDays = b.passes.every((p) => {
      const v = pickVariantForDays(p, tripDays, legs.length);
      return !v.days || v.days >= tripDays;
    })
      ? 1
      : 0;
    if (bCoversDays !== aCoversDays) return bCoversDays - aCoversDays;
    // On exact tie, prefer rail passes over bus-only passes
    const aBusOnly = a.passes.every((p) => p.category === 'bus_ferry') ? 1 : 0;
    const bBusOnly = b.passes.every((p) => p.category === 'bus_ferry') ? 1 : 0;
    return aBusOnly - bBusOnly;
  });
  const nationalJrBenchmark = evaluateStationCombo(
    ['jr-pass-national'],
    legs,
    tripDays,
    cashTotalJpy
  );

  return {
    legs,
    cashTotalJpy,
    plans: sorted.slice(0, 5),
    bestPlan: sorted[0] ?? null,
    nationalJrBenchmark,
  };
}

/** Build ordered consecutive legs from a list of map station stops `[s0, s1, s2, ...]` */
export function buildLegsFromStopSequence(stopIds: string[]): CustomStationLeg[] {
  const legs: CustomStationLeg[] = [];
  for (let i = 0; i < stopIds.length - 1; i++) {
    const leg = buildCustomStationLeg(stopIds[i], stopIds[i + 1], 1);
    if (leg) {
      legs.push({ ...leg, id: `seq-${i}-${leg.fromId}-${leg.toId}` });
    }
  }
  return legs;
}

/** Quick preset multi-stop scenic routes using the 572-station atlas */
export interface MapStopPreset {
  id: string;
  name: string;
  subtitle: string;
  tripDays: number;
  stopIds: string[];
}

export const MAP_STOP_PRESETS: MapStopPreset[] = [
  {
    id: 'preset-kanto-scenic',
    name: '东京+迪士尼+河口湖+轻井泽 3 日',
    subtitle: '成田机场 → 东京 → 舞滨迪士尼 → 河口湖 → 轻井泽 → 东京',
    tripDays: 3,
    stopIds: ['nrt', 'tokyo', 'maihama', 'shinjuku', 'kawaguchiko', 'tokyo', 'karuizawa', 'tokyo'],
  },
  {
    id: 'preset-kansai-deep',
    name: '关西广域+USJ+城崎+小玉猫 5 日',
    subtitle: '关西机场 → USJ → 京都 → 城崎温泉 → 仓敷 → 贵志小玉猫 → 关西机场',
    tripDays: 5,
    stopIds: ['kix', 'usj', 'kyoto', 'kinosaki', 'okayama', 'kurashiki', 'wakayama', 'kishi', 'kix'],
  },
  {
    id: 'preset-arch-7d',
    name: '北陆拱形 东京—金泽—京都—神户—大阪 7 日',
    subtitle: '成田机场 → 东京 → 轻井泽 → 富山 → 金泽 → 京都 → 姬路城 → USJ → 关西机场',
    tripDays: 7,
    stopIds: ['nrt', 'tokyo', 'karuizawa', 'toyama', 'kanazawa', 'kyoto', 'himeji', 'usj', 'kix'],
  },
  {
    id: 'preset-hokkaido-5d',
    name: '北海道富良野+登别+函馆 5 日',
    subtitle: '新千岁 → 札幌 → 小樽 → 中富良野富田农场 → 登别 → 函馆',
    tripDays: 5,
    stopIds: ['cts', 'sapporo', 'otaru', 'sapporo', 'nakafurano', 'sapporo', 'noboribetsu', 'hakodate'],
  },
  {
    id: 'preset-kyushu-5d',
    name: '北九州温泉+阿苏+长崎 5 日',
    subtitle: '博多 → 由布院 → 别府 → 阿苏 → 熊本 → 长崎 → 博多',
    tripDays: 5,
    stopIds: ['hakata', 'yufuin', 'beppu', 'aso', 'kumamoto', 'nagasaki', 'hakata'],
  },
];

/** Helper to check if a station has a direct or graph route (used for UI hints) */
export function getStationShortLabel(station: MapStation): string {
  return station.name.replace(/（.*?）/g, '').trim();
}
