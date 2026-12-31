import { MAP_CORRIDORS, type CorridorMode } from './map-topology';

export type OperatorGroup = 'JR' | '私铁' | '地铁' | '观光交通';

export interface OperatorBadge {
  name: string;
  shortName: string;
  group: OperatorGroup;
  color: string;
}

export interface StationLineInfo {
  corridorId: string;
  lineName: string;
  operator: string;
  operatorColor: string;
  group: OperatorGroup;
  mode: CorridorMode;
}

/** Authentic Japanese railway, subway & sightseeing transit operator brand palette */
const OPERATOR_RULES: Array<{
  match: RegExp;
  badge: OperatorBadge;
}> = [
  // JR Group (6 regional companies)
  {
    match: /JR\s*东日本/,
    badge: { name: 'JR 东日本', shortName: 'JR东日本', group: 'JR', color: '#008B47' },
  },
  {
    match: /JR\s*东海/,
    badge: { name: 'JR 东海', shortName: 'JR东海', group: 'JR', color: '#F97316' },
  },
  {
    match: /JR\s*西日本/,
    badge: { name: 'JR 西日本', shortName: 'JR西日本', group: 'JR', color: '#0072BC' },
  },
  {
    match: /JR\s*北海道/,
    badge: { name: 'JR 北海道', shortName: 'JR北海道', group: 'JR', color: '#52A832' },
  },
  {
    match: /JR\s*九州/,
    badge: { name: 'JR 九州', shortName: 'JR九州', group: 'JR', color: '#DC2626' },
  },
  {
    match: /JR\s*四国/,
    badge: { name: 'JR 四国', shortName: 'JR四国', group: 'JR', color: '#0284C7' },
  },
  // Major Subways
  {
    match: /东京\s*Metro/i,
    badge: { name: '东京 Metro', shortName: '东京Metro', group: '地铁', color: '#00A7DB' },
  },
  {
    match: /东京都交通局|都营/,
    badge: { name: '都营地铁', shortName: '都营地铁', group: '地铁', color: '#009944' },
  },
  {
    match: /北大阪急行/,
    badge: { name: '北大阪急行', shortName: '北大阪急行', group: '私铁', color: '#8D3739' },
  },
  {
    match: /Osaka\s*Metro|大阪地铁/i,
    badge: { name: 'Osaka Metro', shortName: '大阪地铁', group: '地铁', color: '#0068B7' },
  },
  {
    match: /京都市交通局/,
    badge: { name: '京都市营地铁', shortName: '京都地铁', group: '地铁', color: '#008B47' },
  },
  {
    match: /札幌市交通局/,
    badge: { name: '札幌市营地铁', shortName: '札幌地铁', group: '地铁', color: '#0E7490' },
  },
  {
    match: /名古屋市交通局/,
    badge: { name: '名古屋地铁', shortName: '名古屋地铁', group: '地铁', color: '#B45309' },
  },
  {
    match: /福冈市交通局/,
    badge: { name: '福冈市营地铁', shortName: '福冈地铁', group: '地铁', color: '#0369A1' },
  },
  {
    match: /仙台市交通局/,
    badge: { name: '仙台市营地铁', shortName: '仙台地铁', group: '地铁', color: '#0F766E' },
  },
  // Kanto Private Railways
  {
    match: /小田急|箱根登山/,
    badge: { name: '小田急电铁', shortName: '小田急', group: '私铁', color: '#007ED5' },
  },
  {
    match: /东武/,
    badge: { name: '东武铁道', shortName: '东武', group: '私铁', color: '#004EA2' },
  },
  {
    match: /西武/,
    badge: { name: '西武铁道', shortName: '西武', group: '私铁', color: '#0068B7' },
  },
  {
    match: /京王/,
    badge: { name: '京王电铁', shortName: '京王', group: '私铁', color: '#C2185B' },
  },
  {
    match: /东急|横滨高速/,
    badge: { name: '东急电铁', shortName: '东急', group: '私铁', color: '#D81B60' },
  },
  {
    match: /京急/,
    badge: { name: '京急电铁', shortName: '京急', group: '私铁', color: '#E11D48' },
  },
  {
    match: /京成/,
    badge: { name: '京成电铁', shortName: '京成', group: '私铁', color: '#005BAC' },
  },
  {
    match: /江之电/,
    badge: { name: '江之岛电铁', shortName: '江之电', group: '私铁', color: '#15803D' },
  },
  {
    match: /富士急/,
    badge: { name: '富士急行', shortName: '富士急', group: '私铁', color: '#1D4ED8' },
  },
  {
    match: /百合海鸥/,
    badge: { name: '百合海鸥号', shortName: '百合海鸥', group: '私铁', color: '#0284C7' },
  },
  {
    match: /临海高速/,
    badge: { name: '东京临海高速', shortName: '临海线', group: '私铁', color: '#0F766E' },
  },
  {
    match: /东京单轨/,
    badge: { name: '东京单轨电车', shortName: '东京单轨', group: '私铁', color: '#0369A1' },
  },
  {
    match: /伊豆急行|伊豆箱根/,
    badge: { name: '伊豆急/箱根铁道', shortName: '伊豆急', group: '私铁', color: '#0284C7' },
  },
  // Kansai / Chubu / Kyushu / Okinawa Private Railways
  {
    match: /近畿日本|近铁/,
    badge: { name: '近畿日本铁道', shortName: '近铁', group: '私铁', color: '#C9402C' },
  },
  {
    match: /京阪/,
    badge: { name: '京阪电铁', shortName: '京阪', group: '私铁', color: '#1D3557' },
  },
  {
    match: /阪急/,
    badge: { name: '阪急电铁', shortName: '阪急', group: '私铁', color: '#7F1D1D' },
  },
  {
    match: /阪神/,
    badge: { name: '阪神电铁', shortName: '阪神', group: '私铁', color: '#1D4ED8' },
  },
  {
    match: /南海/,
    badge: { name: '南海电铁', shortName: '南海', group: '私铁', color: '#EA580C' },
  },
  {
    match: /叡山/,
    badge: { name: '叡山电铁', shortName: '叡山电铁', group: '私铁', color: '#15803D' },
  },
  {
    match: /名古屋铁道|名铁/,
    badge: { name: '名古屋铁道', shortName: '名铁', group: '私铁', color: '#DC2626' },
  },
  {
    match: /西日本铁道|西铁/,
    badge: { name: '西日本铁道', shortName: '西铁', group: '私铁', color: '#0369A1' },
  },
  {
    match: /广岛电铁/,
    badge: { name: '广岛电铁', shortName: '广电', group: '私铁', color: '#15803D' },
  },
  {
    match: /冲绳单轨/,
    badge: { name: '冲绳单轨电车', shortName: 'Yui Rail', group: '私铁', color: '#C9402C' },
  },
  {
    match: /大阪单轨/,
    badge: { name: '大阪单轨电车', shortName: '大阪单轨', group: '私铁', color: '#145A9C' },
  },
  {
    match: /神户电铁|丹后铁道|智头急行|秩父铁道|上信电铁|青森铁道|仙台机场铁道|会津铁道|函馆市|一畑电车|野岩铁道/,
    badge: { name: '地方私铁/第三部门', shortName: '地方私铁', group: '私铁', color: '#4F46E5' },
  },
  {
    match: /伊予铁道/,
    badge: { name: '伊予铁道', shortName: '伊予铁道', group: '私铁', color: '#C2410C' },
  },
  {
    match: /和歌山电铁/,
    badge: { name: '和歌山电铁', shortName: '和歌山电铁', group: '私铁', color: '#B45309' },
  },
  {
    match: /爱知高速交通/,
    badge: { name: '爱知高速交通', shortName: 'Linimo', group: '私铁', color: '#176692' },
  },
  {
    match: /名古屋临海高速铁道/,
    badge: { name: '名古屋临海高速铁道', shortName: '青波线', group: '私铁', color: '#1565A2' },
  },
  // Sightseeing Buses / Ropeways / Ferries
  {
    match: /濑户内海汽船/,
    badge: { name: '濑户内海汽船', shortName: '濑户内海汽船', group: '观光交通', color: '#0E7490' },
  },
  {
    match: /浓飞|北铁|升龙道/,
    badge: { name: '浓飞/北铁巴士', shortName: '浓飞巴士', group: '观光交通', color: '#B45309' },
  },
  {
    match: /SUNQ/,
    badge: { name: 'SUNQ 九州巴士', shortName: 'SUNQ巴士', group: '观光交通', color: '#D97706' },
  },
  {
    match: /立山黑部/,
    badge: { name: '立山黑部贯光', shortName: '立山缆车', group: '观光交通', color: '#0284C7' },
  },
  {
    match: /渡轮|汽船/,
    badge: { name: '海湾观光渡轮', shortName: '观光渡轮', group: '观光交通', color: '#0E7490' },
  },
  {
    match: /巴士/,
    badge: { name: '区域观光巴士', shortName: '观光巴士', group: '观光交通', color: '#92400E' },
  },
];

const GROUP_PRIORITY: Record<OperatorGroup, number> = {
  JR: 0,
  私铁: 1,
  地铁: 2,
  观光交通: 3,
};

/** Parse an operator label (which may list 1 or more operators joined by '/') */
export function parseOperatorBadges(rawOperator: string): OperatorBadge[] {
  if (['四国汽船', '步行'].includes(rawOperator) || (rawOperator.includes('巴士') && !/SUNQ|[/／]/.test(rawOperator))) {
    return [{ name: rawOperator, shortName: rawOperator, group: '观光交通', color: '#0E7490' }];
  }
  const found: OperatorBadge[] = [];
  const seen = new Set<string>();

  for (const rule of OPERATOR_RULES) {
    if (rule.match.test(rawOperator) && !seen.has(rule.badge.shortName)) {
      seen.add(rule.badge.shortName);
      found.push(rule.badge);
    }
  }

  if (found.length === 0) {
    found.push({
      name: rawOperator,
      shortName: rawOperator.split('/')[0].trim().slice(0, 8),
      group: '观光交通',
      color: '#57534E',
    });
  }

  return found.sort(
    (a, b) => GROUP_PRIORITY[a.group] - GROUP_PRIORITY[b.group]
  );
}

/** Primary operator badge for a single corridor or leg */
export function getPrimaryOperatorBadge(rawOperator: string): OperatorBadge {
  return parseOperatorBadges(rawOperator)[0];
}

// Precompute station -> operators & station -> lines indices across all stations
const STATION_OPERATORS_INDEX = new Map<string, OperatorBadge[]>();
const STATION_LINES_INDEX = new Map<string, StationLineInfo[]>();

for (const corridor of MAP_CORRIDORS) {
  const badges = parseOperatorBadges(corridor.operator);
  const primary = badges[0];
  const shortLineName = corridor.name.replace(/（.*?）/g, '').trim();
  const seenStationsInCorridor = new Set<string>();

  for (const sid of corridor.stationIds) {
    if (seenStationsInCorridor.has(sid)) continue;
    seenStationsInCorridor.add(sid);

    const existingLines = STATION_LINES_INDEX.get(sid) ?? [];
    existingLines.push({
      corridorId: corridor.id,
      lineName: shortLineName,
      operator: corridor.operator,
      operatorColor: primary.color,
      group: primary.group,
      mode: corridor.mode,
    });
    STATION_LINES_INDEX.set(sid, existingLines);

    const existingOps = STATION_OPERATORS_INDEX.get(sid) ?? [];
    for (const b of badges) {
      if (!existingOps.some((x) => x.shortName === b.shortName)) {
        existingOps.push(b);
      }
    }
    STATION_OPERATORS_INDEX.set(sid, existingOps);
  }
}

for (const [sid, ops] of STATION_OPERATORS_INDEX.entries()) {
  ops.sort((a, b) => GROUP_PRIORITY[a.group] - GROUP_PRIORITY[b.group]);
  STATION_OPERATORS_INDEX.set(sid, ops);
}

/** Return all distinct railway/metro/bus companies serving a station */
export function getStationOperators(stationId: string): OperatorBadge[] {
  return STATION_OPERATORS_INDEX.get(stationId) ?? [];
}

/** Return all named corridors/lines passing through a station with their operator colors */
export function getStationLines(stationId: string): StationLineInfo[] {
  return STATION_LINES_INDEX.get(stationId) ?? [];
}
