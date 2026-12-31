import { eligibleFor, type Visitor } from './trip-preferences';
import { partyFare, SOLO, type Travelers } from './travelers';
import { eligibleVariant, isAdultOnly, isSingleRide, singleRideVariant } from './ticket-rules';
import { ALL_PASSES } from './index';
import { ROUTE_FARE_REFERENCES } from './route-fare-references';
import { SOURCED_FARES } from './sourced-fares';
import type { PassItem, RegionId } from '../types/pass';

export interface LegPassCoverage {
  passId: string;
  /** 持该通票乘此段仍需补的特急券/追加券费用（0 表示全包免费） */
  surchargeJpy?: number;
}

export interface TripLegCatalogItem {
  id: string;
  region: RegionId;
  label: string;
  modeLabel: string;
  /** 单程成人参考票价（JPY，含常规特急/新干线指定席或区域日均开销） */
  oneWayJpy: number;
  /** 是否支持勾选“往返 ×2”（市区地铁一日等默认单次计） */
  supportsRoundTrip?: boolean;
  coveredBy: LegPassCoverage[];
}

export interface SelectedTripLeg {
  legId: string;
  count: number; // 1 = 单程/1日, 2 = 往返/2日 ...
}

export interface TripTemplate {
  id: string;
  name: string;
  subtitle: string;
  tripDays: number;
  legs: SelectedTripLeg[];
}

/**
 * 日本热门旅游线路成人参考单程票价库（2026 参考标准）
 */
export const TRIP_LEGS_CATALOG: TripLegCatalogItem[] = [
  // ---- 关东 ----
  {
    id: 'nrt-tokyo-nex',
    region: 'kanto',
    label: '成田机场 ↔ 东京站（N’EX 特快）',
    modeLabel: '机场特快',
    oneWayJpy: 3140,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'hokuriku-arch-pass' },
      { passId: 'jr-east-south-hokkaido' },
      { passId: 'jr-east-pass-unified' },
      { passId: 'jr-tokyo-wide-pass' },
      { passId: 'jr-nex-round-trip' },
    ],
  },
  {
    id: 'hnd-tokyo',
    region: 'kanto',
    label: '羽田机场 ↔ 品川 / 东京市区',
    modeLabel: '机场线',
    oneWayJpy: 520,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'hokuriku-arch-pass' },
      { passId: 'jr-east-south-hokkaido' },
      { passId: 'jr-east-pass-unified' },
      { passId: 'jr-tokyo-wide-pass' },
      { passId: 'greater-tokyo-pass' },
      { passId: 'keikyu-haneda-subway' },
    ],
  },
  {
    id: 'tokyo-subway-day',
    region: 'kanto',
    label: '东京市区地铁暴走（1 日约 4–5 次）',
    modeLabel: '城市地铁',
    oneWayJpy: 1050,
    supportsRoundTrip: false,
    coveredBy: [
      { passId: 'tokyo-subway-ticket' },
      { passId: 'keisei-skyliner-subway' },
      { passId: 'keikyu-haneda-subway' },
      { passId: 'greater-tokyo-pass' },
      { passId: 'tokyo-metro-24h' },
    ],
  },
  {
    id: 'tokyo-karuizawa',
    region: 'kanto',
    label: '东京 ↔ 轻井泽（北陆新干线）',
    modeLabel: '新干线',
    oneWayJpy: ROUTE_FARE_REFERENCES['karuizawa|tokyo'].jpy,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'hokuriku-arch-pass' },
      { passId: 'jr-east-south-hokkaido' },
      { passId: 'jr-east-pass-unified' },
      { passId: 'jr-tokyo-wide-pass' },
    ],
  },
  {
    id: 'shinjuku-kawaguchiko',
    region: 'kanto',
    label: '新宿 ↔ 河口湖 / 富士山（富士回游特急）',
    modeLabel: 'JR+富士急特急',
    oneWayJpy: ROUTE_FARE_REFERENCES['kawaguchiko|shinjuku'].jpy,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-tokyo-wide-pass' },
    ],
  },
  {
    id: 'tokyo-echigo-yuzawa',
    region: 'kanto',
    label: '东京 ↔ 越后汤泽 / GALA 汤泽（上越新干线）',
    modeLabel: '新干线',
    oneWayJpy: ROUTE_FARE_REFERENCES['echigo-yuzawa|tokyo'].jpy,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'jr-east-south-hokkaido' },
      { passId: 'jr-east-pass-unified' },
      { passId: 'jr-tokyo-wide-pass' },
    ],
  },
  {
    id: 'tokyo-izu-shimoda',
    region: 'kanto',
    label: '东京 ↔ 热海 / 伊豆急下田（踊子号特急）',
    modeLabel: 'JR+伊豆急特急',
    oneWayJpy: 6500,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-tokyo-wide-pass' },
      { passId: 'jr-east-pass-unified' },
      { passId: 'jr-east-south-hokkaido' },
    ],
  },
  {
    id: 'shinjuku-hakone-loop',
    region: 'kanto',
    label: '新宿 ↔ 箱根往返 + 箱根环线（缆车/海贼船/巴士）',
    modeLabel: '私铁+观光',
    oneWayJpy: 8600,
    supportsRoundTrip: false,
    coveredBy: [
      { passId: 'odakyu-hakone-freepass' },
      { passId: 'odakyu-hakone-kamakura' },
      { passId: 'odakyu-fuji-hakone' },
    ],
  },
  {
    id: 'shinjuku-kamakura-enoden',
    region: 'kanto',
    label: '新宿 ↔ 江之岛 · 镰仓往返 + 江之电全线',
    modeLabel: '私铁+江之电',
    oneWayJpy: 2350,
    supportsRoundTrip: false,
    coveredBy: [
      { passId: 'odakyu-enoshima-kamakura' },
      { passId: 'odakyu-hakone-kamakura' },
    ],
  },
  {
    id: 'tokyo-nikko-all',
    region: 'kanto',
    label: '浅草 / 新宿 ↔ 日光 + 中禅寺湖奥日光巴士往返',
    modeLabel: '铁道+巴士',
    oneWayJpy: 7600,
    supportsRoundTrip: false,
    coveredBy: [
      { passId: 'tobu-nikko-all-area' },
      { passId: 'jr-tokyo-wide-pass', surchargeJpy: 2400 },
    ],
  },
  {
    id: 'tokyo-kawagoe',
    region: 'kanto',
    label: '池袋 / 新宿 ↔ 川越往返 + 巡游巴士',
    modeLabel: '私铁+巴士',
    oneWayJpy: 1550,
    supportsRoundTrip: false,
    coveredBy: [
      { passId: 'tobu-kawagoe-discount' },
      { passId: 'seibu-kawagoe-pass', surchargeJpy: 500 },
      { passId: 'greater-tokyo-pass', surchargeJpy: 500 },
    ],
  },

  // ---- 跨区干线 ----
  {
    id: 'tokyo-kyoto-shinkansen',
    region: 'nationwide',
    label: '东京 ↔ 京都（东海道新干线，持全国券选光号）',
    modeLabel: '新干线',
    oneWayJpy: ROUTE_FARE_REFERENCES['kyoto|tokyo'].jpy,
    supportsRoundTrip: true,
    coveredBy: [{ passId: 'jr-pass-national' }],
  },
  {
    id: 'tokyo-kanazawa-shinkansen',
    region: 'chubu',
    label: '东京 ↔ 金泽（北陆新干线）',
    modeLabel: '新干线',
    oneWayJpy: ROUTE_FARE_REFERENCES['kanazawa|tokyo'].jpy,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'hokuriku-arch-pass' },
    ],
  },
  {
    id: 'kanazawa-kyoto-osaka',
    region: 'chubu',
    label: '金泽 ↔ 大阪（北陆新干线 + 雷鸟特急）',
    modeLabel: '新干线+特急',
    oneWayJpy: ROUTE_FARE_REFERENCES['kanazawa|osaka'].jpy,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'hokuriku-arch-pass' },
      { passId: 'jrw-kansai-hokuriku' },
      { passId: 'jrw-all-area' },
      { passId: 'jrc-takayama-hokuriku' },
    ],
  },
  {
    id: 'nagoya-takayama-shirakawa-kanazawa',
    region: 'chubu',
    label: '名古屋 ↔ 高山 ↔ 白川乡 ↔ 金泽（铁道/高速巴士）',
    modeLabel: '特急+白川乡巴士',
    oneWayJpy: 6140 + SOURCED_FARES['shirakawago|takayama'].jpy + SOURCED_FARES['kanazawa|shirakawago'].jpy,
    supportsRoundTrip: false,
    coveredBy: [
      { passId: 'jrc-takayama-hokuriku' },
    ],
  },
  {
    id: 'tateyama-alpine-crossing',
    region: 'chubu',
    label: '名古屋 ↔ 富山 ↔ 立山黑部穿越 ↔ 松本 ↔ 名古屋',
    modeLabel: '特急+阿尔卑斯路线',
    oneWayJpy: 29500,
    supportsRoundTrip: false,
    coveredBy: [{ passId: 'jrc-alpine-takayama-matsumoto' }],
  },

  // ---- 关西 & 中国 & 四国 ----
  {
    id: 'kix-kyoto-haruka',
    region: 'kansai',
    label: '关西机场 ↔ 京都（HARUKA 特急）',
    modeLabel: '机场特快',
    oneWayJpy: ROUTE_FARE_REFERENCES['kix|kyoto'].jpy,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'hokuriku-arch-pass' },
      { passId: 'jrw-west-qr-kansai-area' },
      { passId: 'jrw-kansai-wide' },
      { passId: 'jrw-kansai-hiroshima' },
      { passId: 'jrw-kansai-hokuriku' },
      { passId: 'jrw-sanyo-sanin' },
      { passId: 'jrw-all-area' },
      { passId: 'jrw-haruka-one-way' },
      { passId: 'jrc-takayama-hokuriku' },
    ],
  },
  {
    id: 'kix-osaka-namba',
    region: 'kansai',
    label: '关西机场 ↔ 大阪难波（南海 Rapi:t）',
    modeLabel: '机场特快',
    oneWayJpy: SOURCED_FARES['kix|namba'].jpy,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'nankai-rapit-ticket' },
      { passId: 'nankai-all-line-2day', surchargeJpy: SOURCED_FARES['kix|namba'].supplement },
      { passId: 'kansai-railway-pass-lite', surchargeJpy: SOURCED_FARES['kix|namba'].supplement },
    ],
  },
  {
    id: 'osaka-kyoto-nara-day',
    region: 'kansai',
    label: '大阪 ↔ 京都 / 奈良 / 神户跨城一日往返',
    modeLabel: '城际电铁',
    oneWayJpy: 1800,
    supportsRoundTrip: false,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'jrw-west-qr-kansai-area' },
      { passId: 'jrw-kansai-wide' },
      { passId: 'jrw-kansai-hiroshima' },
      { passId: 'jrw-kansai-hokuriku' },
      { passId: 'jrw-sanyo-sanin' },
      { passId: 'kansai-railway-pass-lite' },
      { passId: 'kintetsu-rail-pass' },
      { passId: 'hankyu-tourist-pass' },
      { passId: 'keihan-sightseeing-pass' },
    ],
  },
  {
    id: 'osaka-metro-day',
    region: 'kansai',
    label: '大阪市区地铁暴走（1 日约 4 次）',
    modeLabel: '城市地铁',
    oneWayJpy: 960,
    supportsRoundTrip: false,
    coveredBy: [
      { passId: 'osaka-metro-enjoy-eco' },
      { passId: 'osaka-amazing-pass' },
      { passId: 'kansai-railway-pass-lite' },
    ],
  },
  {
    id: 'osaka-kinosaki-amanohashidate',
    region: 'kansai',
    label: '大阪 ↔ 城崎温泉（特急）',
    modeLabel: 'JR+丹后特急',
    oneWayJpy: ROUTE_FARE_REFERENCES['kinosaki|osaka'].jpy,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'jrw-kansai-wide' },
      { passId: 'jrw-kansai-hiroshima' },
      { passId: 'jrw-kansai-hokuriku' },
      { passId: 'jrw-kansai-sanin' },
      { passId: 'jrw-sanyo-sanin' },
      { passId: 'jrw-all-area' },
    ],
  },
  {
    id: 'osaka-okayama-shinkansen',
    region: 'kansai',
    label: '新大阪 ↔ 姬路 / 冈山（山阳新干线）',
    modeLabel: '新干线',
    oneWayJpy: 6230,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'jrw-kansai-wide' },
      { passId: 'jrw-kansai-hiroshima' },
      { passId: 'jrw-kansai-hokuriku' },
      { passId: 'jrw-sanyo-sanin' },
      { passId: 'jrw-setouchi' },
      { passId: 'jrw-all-area' },
      { passId: 'sanyo-sanin-northern-kyushu' },
    ],
  },
  {
    id: 'osaka-hiroshima-miyajima',
    region: 'chugoku',
    label: '新大阪 ↔ 广岛 · 宫岛（山阳新干线 + 渡轮）',
    modeLabel: '新干线+渡轮',
    oneWayJpy: 10950,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'jrw-kansai-hiroshima' },
      { passId: 'jrw-sanyo-sanin' },
      { passId: 'jrw-setouchi' },
      { passId: 'jrw-all-area' },
      { passId: 'sanyo-sanin-northern-kyushu' },
    ],
  },
  {
    id: 'osaka-nagoya-kintetsu',
    region: 'kansai',
    label: '大阪难波 ↔ 名古屋（近铁特急火之鸟）',
    modeLabel: '私铁特急',
    oneWayJpy: 4990,
    supportsRoundTrip: true,
    coveredBy: [{ passId: 'kintetsu-rail-pass', surchargeJpy: 2130 }],
  },

  // ---- 北海道 ----
  {
    id: 'cts-sapporo-otaru',
    region: 'hokkaido',
    label: '新千岁机场 ↔ 小樽（快速 Airport 直通自由席）',
    modeLabel: 'JR 快速',
    oneWayJpy: 2040,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'jr-hokkaido-rail-pass' },
      { passId: 'jr-hokkaido-sapporo-noboribetsu' },
      { passId: 'jr-hokkaido-sapporo-furano' },
      { passId: 'jr-east-south-hokkaido' },
      { passId: 'jr-tohoku-south-hokkaido' },
    ],
  },
  {
    id: 'sapporo-noboribetsu',
    region: 'hokkaido',
    label: '札幌 ↔ 登别（特急北斗号）',
    modeLabel: 'JR 特急',
    oneWayJpy: 4890,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'jr-hokkaido-rail-pass' },
      { passId: 'jr-hokkaido-sapporo-noboribetsu' },
      { passId: 'jr-east-south-hokkaido' },
      { passId: 'jr-tohoku-south-hokkaido' },
    ],
  },
  {
    id: 'sapporo-hakodate',
    region: 'hokkaido',
    label: '札幌 ↔ 函馆（特急北斗号）',
    modeLabel: 'JR 特急',
    oneWayJpy: 9770,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'jr-hokkaido-rail-pass' },
      { passId: 'jr-east-south-hokkaido' },
      { passId: 'jr-tohoku-south-hokkaido' },
    ],
  },
  {
    id: 'sapporo-asahikawa-furano',
    region: 'hokkaido',
    label: '札幌 ↔ 旭川 · 美瑛 · 富良野（特急）',
    modeLabel: 'JR 特急',
    oneWayJpy: 6100,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'jr-hokkaido-rail-pass' },
      { passId: 'jr-hokkaido-sapporo-furano' },
    ],
  },

  // ---- 九州 ----
  {
    id: 'hakata-yufuin',
    region: 'kyushu',
    label: '博多 ↔ 由布院（由布院之森特急）',
    modeLabel: 'JR 特急',
    oneWayJpy: SOURCED_FARES['hakata|yufuin'].jpy,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'jr-kyushu-all' },
      { passId: 'jr-kyushu-northern' },
      { passId: 'sanyo-sanin-northern-kyushu' },
    ],
  },
  {
    id: 'hakata-kumamoto-aso',
    region: 'kyushu',
    label: '博多 ↔ 熊本 ↔ 阿苏（熊本站分段购票）',
    modeLabel: '九州新干线 + 丰肥本线普通车',
    oneWayJpy: ROUTE_FARE_REFERENCES['hakata|kumamoto'].jpy + SOURCED_FARES['aso|kumamoto'].jpy,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'jr-kyushu-all' },
      { passId: 'jr-kyushu-northern' },
      { passId: 'sanyo-sanin-northern-kyushu' },
    ],
  },
  {
    id: 'hakata-nagasaki',
    region: 'kyushu',
    label: '博多 ↔ 长崎（接力特急 + 西九州新干线）',
    modeLabel: '新干线+特急',
    oneWayJpy: SOURCED_FARES['hakata|nagasaki'].jpy,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'jr-kyushu-all' },
      { passId: 'jr-kyushu-northern' },
      { passId: 'sanyo-sanin-northern-kyushu' },
    ],
  },
  {
    id: 'hakata-kagoshima',
    region: 'kyushu',
    label: '博多 ↔ 鹿儿岛中央（九州新干线）',
    modeLabel: '新干线',
    oneWayJpy: ROUTE_FARE_REFERENCES['hakata|kagoshima'].jpy,
    supportsRoundTrip: true,
    coveredBy: [
      { passId: 'jr-pass-national' },
      { passId: 'jr-kyushu-all' },
    ],
  },
  {
    id: 'kurokawa-takachiho-bus',
    region: 'kyushu',
    label: '福冈 / 阿苏 ↔ 黑川温泉 · 高千穗峡（高速巴士）',
    modeLabel: '高速巴士',
    oneWayJpy: 3800,
    supportsRoundTrip: true,
    coveredBy: [{ passId: 'kyushu-sunq-pass' }],
  },
];

export const LEG_BY_ID: Record<string, TripLegCatalogItem> = Object.fromEntries(
  TRIP_LEGS_CATALOG.map((l) => [l.id, l])
);

export const TRIP_TEMPLATES: TripTemplate[] = [
  {
    id: 'tokyo-wide-3d',
    name: '东京周边 3 日滑雪/赏景',
    subtitle: '轻井泽 + 河口湖 + 越后汤泽',
    tripDays: 3,
    legs: [
      { legId: 'tokyo-karuizawa', count: 2 },
      { legId: 'shinjuku-kawaguchiko', count: 2 },
      { legId: 'tokyo-echigo-yuzawa', count: 2 },
    ],
  },
  {
    id: 'tokyo-classic-5d',
    name: '东京经典 5 日自由行',
    subtitle: '成田往返 + 3日地铁 + 箱根 + 镰仓',
    tripDays: 5,
    legs: [
      { legId: 'nrt-tokyo-nex', count: 2 },
      { legId: 'tokyo-subway-day', count: 3 },
      { legId: 'shinjuku-hakone-loop', count: 1 },
      { legId: 'shinjuku-kamakura-enoden', count: 1 },
    ],
  },
  {
    id: 'kansai-wide-5d',
    name: '关西广域 5 日深度游',
    subtitle: '关空 + 城崎/天桥立 + 冈山仓敷 + 奈良京都',
    tripDays: 5,
    legs: [
      { legId: 'kix-kyoto-haruka', count: 2 },
      { legId: 'osaka-kinosaki-amanohashidate', count: 2 },
      { legId: 'osaka-okayama-shinkansen', count: 2 },
      { legId: 'osaka-kyoto-nara-day', count: 2 },
    ],
  },
  {
    id: 'tokyo-kanazawa-osaka-7d',
    name: '东京—金泽—京阪 7 日跨区',
    subtitle: '实测北陆拱形 vs 全国 JR Pass',
    tripDays: 7,
    legs: [
      { legId: 'nrt-tokyo-nex', count: 1 },
      { legId: 'tokyo-kanazawa-shinkansen', count: 1 },
      { legId: 'kanazawa-kyoto-osaka', count: 1 },
      { legId: 'osaka-kyoto-nara-day', count: 2 },
      { legId: 'kix-kyoto-haruka', count: 1 },
    ],
  },
  {
    id: 'kyushu-5d',
    name: '北九州 5 日温泉电车游',
    subtitle: '博多 + 由布院 + 熊本阿苏 + 长崎',
    tripDays: 5,
    legs: [
      { legId: 'hakata-yufuin', count: 2 },
      { legId: 'hakata-kumamoto-aso', count: 2 },
      { legId: 'hakata-nagasaki', count: 2 },
    ],
  },
  {
    id: 'hokkaido-5d',
    name: '北海道 5 日道南经典',
    subtitle: '新千岁 + 札幌小樽 + 登别 + 函馆',
    tripDays: 5,
    legs: [
      { legId: 'cts-sapporo-otaru', count: 2 },
      { legId: 'sapporo-noboribetsu', count: 1 },
      { legId: 'sapporo-hakodate', count: 2 },
    ],
  },
];

export interface EvaluatedPlan {
  id: string;
  passes: PassItem[];
  variantLabels: string[];
  passCostJpy: number;
  childPassCostJpy: number;
  uncoveredCashJpy: number;
  surchargeJpy: number;
  totalCostJpy: number;
  savingJpy: number; // 正数 = 省钱，负数 = 倒亏
  coveredLegCount: number;
  totalLegCount: number;
}

const PASS_BY_ID: Record<string, PassItem> = Object.fromEntries(
  ALL_PASSES.map((p) => [p.id, p])
);

/** 为给定行程天数与机场往返次数挑选该通票最合适的成人价规格 */
function pickBestVariantForDays(
  pass: PassItem,
  tripDays: number,
  selectedLegs: SelectedTripLeg[],
  travelers: Travelers
) {
  const price = (v: PassItem['variants'][number]) => partyFare(travelers, v.adultJpy, v.childJpy);
  const stops = new Set(selectedLegs.flatMap(l => CLASSIC_LEG_STOP_PAIRS[l.legId] ?? []));
  let pool = pass.variants.filter(v => eligibleVariant(pass, v, stops));
  if (!pool.length) return null;

  // 若包含跨城（大阪↔名古屋），近铁优先匹配 5 日全线版
  if (pass.id === 'kintetsu-rail-pass') {
    const hasNagoya = selectedLegs.some((l) => l.legId === 'osaka-nagoya-kintetsu');
    if (hasNagoya) {
      const fullPool = pool.filter((v) => (v.days ?? 0) >= 5);
      if (fullPool.length > 0) pool = fullPool;
    }
  }

  const dated = pool.filter((v) => v.days && v.days > 0);
  if (dated.length === 0) {
    return pool.reduce((a, b) => (price(a) <= price(b) ? a : b));
  }
  // Quick mode has no travel dates. For daily bundles count purchased days.
  // For return journeys assume outbound and return can span the whole trip.
  const requiredDays = Math.max(1, ...selectedLegs.map(({ legId, count }) =>
    LEG_BY_ID[legId].supportsRoundTrip ? (count > 1 ? tripDays : 1) : count));
  const covering = dated.filter(v => (v.days ?? 0) >= requiredDays);
  if (covering.length > 0) {
    return covering.reduce((a, b) => (price(a) <= price(b) ? a : b));
  }
  return null;
}

function evaluateCombo(
  passIds: string[],
  selectedLegs: SelectedTripLeg[],
  tripDays: number,
  cashTotalJpy: number,
  travelers: Travelers
): EvaluatedPlan | null {
  const passes = passIds
    .map((id) => PASS_BY_ID[id])
    .filter((p): p is PassItem => Boolean(p));
  if (passes.length === 0) return null;

  let passCostJpy = 0;
  let childPassCostJpy = 0;
  const variantLabels: string[] = [];
  for (const p of passes) {
    const relevant = selectedLegs.filter(l => LEG_BY_ID[l.legId]?.coveredBy.some(c => c.passId === p.id));
    const rides = relevant.reduce((sum, l) => sum + l.count, 0);
    const [from, to] = CLASSIC_LEG_STOP_PAIRS[relevant[0]?.legId] ?? [];
    const single = isSingleRide(p);
    const v = single ? singleRideVariant(p, from, to) : pickBestVariantForDays(p, tripDays, relevant, travelers);
    if (!v) return null;
    if (p.id === 'keikyu-haneda-subway' && relevant.some(l => l.legId === 'hnd-tokyo' && l.count > 2)) return null;
    if (p.id === 'jr-nex-round-trip' && (rides !== 2 || tripDays > 14)) return null;
    const quantity = single ? rides : 1;
    const childJpy = isAdultOnly(p.id) ? 0 : v.childJpy ?? Math.round(v.adultJpy / 2);
    passCostJpy += partyFare(travelers, v.adultJpy, childJpy) * quantity;
    childPassCostJpy += childJpy * quantity;
    variantLabels.push(p.name + '（' + v.label + '）' + (single ? ' × ' + quantity : ''));
  }

  let uncoveredCashJpy = 0;
  let surchargeJpy = 0;
  let coveredLegCount = 0;

  for (const sel of selectedLegs) {
    const leg = LEG_BY_ID[sel.legId];
    if (!leg) continue;

    // Find lowest surcharge among the passes in this combo that cover this leg
    let bestSurcharge: number | null = null;
    let childSurcharge: number | undefined;
    for (const pid of passIds) {
      const hit = leg.coveredBy.find((c) => c.passId === pid);
      if (hit) {
        const sc = hit.surchargeJpy ?? 0;
        if (!isAdultOnly(pid)) childSurcharge = Math.min(childSurcharge ?? Infinity, Math.round(sc / 2));
        if (bestSurcharge === null || sc < bestSurcharge) {
          bestSurcharge = sc;
        }
      }
    }

    if (bestSurcharge !== null) {
      coveredLegCount += 1;
      surchargeJpy += partyFare(travelers, bestSurcharge, childSurcharge ?? 0) * sel.count;
      if (childSurcharge === undefined) {
        uncoveredCashJpy += (classicRideFare(leg, travelers) - travelers.adults * leg.oneWayJpy) * sel.count;
      }
    } else {
      uncoveredCashJpy += classicRideFare(leg, travelers) * sel.count;
    }
  }

  const totalCostJpy = passCostJpy + uncoveredCashJpy + surchargeJpy;
  return {
    id: passIds.join('+'),
    passes,
    variantLabels,
    passCostJpy,
    childPassCostJpy,
    uncoveredCashJpy,
    surchargeJpy,
    totalCostJpy,
    savingJpy: cashTotalJpy - totalCostJpy,
    coveredLegCount,
    totalLegCount: selectedLegs.length,
  };
}

export interface TripEvaluationResult {
  cashTotalJpy: number;
  plans: EvaluatedPlan[];
  bestPlan: EvaluatedPlan | null;
  nationalJrBenchmark: EvaluatedPlan | null;
}

export function classicRideFare(leg: TripLegCatalogItem, travelers: Travelers): number {
  const pair = CLASSIC_LEG_STOP_PAIRS[leg.id];
  const fare = pair?.length === 2 ? SOURCED_FARES[[...pair].sort().join('|')] : undefined;
  return partyFare(travelers, leg.oneWayJpy, fare?.jpy === leg.oneWayJpy ? fare.childJpy : undefined);
}

export function evaluateTripSavings(
  selectedLegs: SelectedTripLeg[],
  tripDays: number,
  travelers: Travelers = SOLO,
  visitor?: Visitor
): TripEvaluationResult {
  const cashTotalJpy = selectedLegs.reduce((sum, sel) => {
    const leg = LEG_BY_ID[sel.legId];
    return sum + (leg ? classicRideFare(leg, travelers) * sel.count : 0);
  }, 0);

  if (selectedLegs.length === 0 || cashTotalJpy === 0) {
    return {
      cashTotalJpy: 0,
      plans: [],
      bestPlan: null,
      nationalJrBenchmark: null,
    };
  }

  // Gather candidate pass IDs that cover at least 1 selected leg
  const candidatePassIds = new Set<string>();
  for (const sel of selectedLegs) {
    const leg = LEG_BY_ID[sel.legId];
    if (!leg) continue;
    for (const hit of leg.coveredBy) {
      if (!PASS_BY_ID[hit.passId].archived && eligibleFor(PASS_BY_ID[hit.passId], visitor)) candidatePassIds.add(hit.passId);
    }
  }

  const evaluated: EvaluatedPlan[] = [];
  const candList = Array.from(candidatePassIds);

  // 1. Evaluate every single candidate pass
  for (const pid of candList) {
    const plan = evaluateCombo([pid], selectedLegs, tripDays, cashTotalJpy, travelers);
    if (plan) evaluated.push(plan);
  }

  // 2. Evaluate complementary 2-pass combos
  const topSingles = [...evaluated]
    .sort((a, b) => b.savingJpy - a.savingJpy)
    .map((e) => e.passes[0].id);

  for (let i = 0; i < topSingles.length; i++) {
    for (let j = i + 1; j < topSingles.length; j++) {
      const comboPlan = evaluateCombo(
        [topSingles[i], topSingles[j]],
        selectedLegs,
        tripDays,
        cashTotalJpy,
        travelers
      );
      if (!comboPlan) continue;
      // Only keep a 2-pass combo if it actually beats BOTH constituent single passes
      const singleA = evaluated.find((e) => e.id === topSingles[i]);
      const singleB = evaluated.find((e) => e.id === topSingles[j]);
      if (
        comboPlan.savingJpy > (singleA?.savingJpy ?? -Infinity) &&
        comboPlan.savingJpy > (singleB?.savingJpy ?? -Infinity)
      ) {
        evaluated.push(comboPlan);
      }
    }
  }

  const sorted = evaluated.sort((a, b) => b.savingJpy - a.savingJpy);
  const nationalJrBenchmark =
    eligibleFor(PASS_BY_ID['jr-pass-national'], visitor) ? evaluateCombo(['jr-pass-national'], selectedLegs, tripDays, cashTotalJpy, travelers) : null;

  return {
    cashTotalJpy,
    plans: sorted.slice(0, 5),
    bestPlan: sorted[0]?.savingJpy > 0 ? sorted[0] : null,
    nationalJrBenchmark,
  };
}

const CLASSIC_LEG_STOP_PAIRS: Record<string, string[]> = {
  'nrt-tokyo-nex': ['nrt', 'tokyo'],
  'hnd-tokyo': ['hnd', 'tokyo'],
  'tokyo-subway-day': ['shinjuku', 'asakusa', 'ginza'],
  'tokyo-karuizawa': ['tokyo', 'karuizawa'],
  'shinjuku-kawaguchiko': ['shinjuku', 'kawaguchiko'],
  'tokyo-echigo-yuzawa': ['tokyo', 'echigo-yuzawa'],
  'tokyo-izu-shimoda': ['tokyo', 'shimoda'],
  'shinjuku-hakone-loop': ['shinjuku', 'hakone-yumoto', 'owakudani', 'moto-hakone'],
  'shinjuku-kamakura-enoden': ['shinjuku', 'kamakura', 'kamakura-kokomae', 'enoshima'],
  'tokyo-nikko-all': ['asakusa', 'nikko', 'chuzenji'],
  'tokyo-kawagoe': ['ikebukuro', 'kawagoe'],
  'tokyo-kyoto-shinkansen': ['tokyo', 'kyoto'],
  'tokyo-kanazawa-shinkansen': ['tokyo', 'kanazawa'],
  'kanazawa-kyoto-osaka': ['kanazawa', 'osaka'],
  'nagoya-takayama-shirakawa-kanazawa': ['nagoya', 'takayama', 'shirakawago', 'kanazawa'],
  'tateyama-alpine-crossing': ['nagoya', 'toyama', 'murodo', 'matsumoto'],
  'kix-kyoto-haruka': ['kix', 'kyoto'],
  'kix-osaka-namba': ['kix', 'namba'],
  'osaka-kyoto-nara-day': ['osaka', 'kyoto', 'nara'],
  'osaka-metro-day': ['osaka', 'shinsaibashi', 'namba'],
  'osaka-kinosaki-amanohashidate': ['osaka', 'kinosaki'],
  'osaka-okayama-shinkansen': ['shin-osaka', 'okayama'],
  'osaka-hiroshima-miyajima': ['shin-osaka', 'hiroshima', 'miyajima'],
  'osaka-nagoya-kintetsu': ['namba', 'nagoya'],
  'cts-sapporo-otaru': ['cts', 'sapporo', 'otaru'],
  'sapporo-noboribetsu': ['sapporo', 'noboribetsu'],
  'sapporo-hakodate': ['sapporo', 'hakodate'],
  'sapporo-asahikawa-furano': ['sapporo', 'asahikawa', 'furano'],
  'hakata-yufuin': ['hakata', 'yufuin'],
  'hakata-kumamoto-aso': ['hakata', 'kumamoto', 'aso'],
  'hakata-nagasaki': ['hakata', 'nagasaki'],
  'hakata-kagoshima': ['hakata', 'kagoshima'],
  'kurokawa-takachiho-bus': ['hakata', 'kurokawa', 'takachiho'],
};

/** 将热门 33 段快算行程一键转换为按天自由连线（便于投射地图与滑动窗口优化） */
export function convertClassicLegsToStops(
  selectedLegs: SelectedTripLeg[],
  tripDays: number
): { stationId: string; day: number }[] {
  const stops: { stationId: string; day: number }[] = [];
  const totalLegs = Math.max(1, selectedLegs.length);

  selectedLegs.forEach((sel, idx) => {
    const seq = CLASSIC_LEG_STOP_PAIRS[sel.legId];
    if (!seq || seq.length === 0) return;
    const day = Math.min(
      Math.max(1, tripDays),
      Math.floor((idx / totalLegs) * Math.max(1, tripDays)) + 1
    );
    for (const sid of seq) {
      if (stops[stops.length - 1]?.stationId !== sid) {
        stops.push({ stationId: sid, day });
      }
    }
    if (sel.count >= 2 && seq.length >= 2) {
      const origin = seq[0];
      if (stops[stops.length - 1]?.stationId !== origin) {
        stops.push({ stationId: origin, day });
      }
    }
  });

  return stops.slice(0, 24);
}
