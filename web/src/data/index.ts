import { CITY_SUBWAY_PASSES } from './city-subway-passes';
import type { PassItem } from '../types/pass';
import { JR_PASSES } from './passes-jr';
import { KANTO_PASSES } from './passes-kanto';
import { KANSAI_AND_OTHER_PASSES } from './passes-kansai-others';

export const ALL_PASSES: PassItem[] = [
  ...JR_PASSES,
  ...KANTO_PASSES,
  ...KANSAI_AND_OTHER_PASSES,
  ...CITY_SUBWAY_PASSES,
];

export interface TravelScenario {
  id: string;
  label: string;
  sublabel: string;
  /** 任意命中其一即匹配（独立于用户输入的自由搜索词） */
  matchTerms: string[];
}

export const TRAVEL_SCENARIOS: TravelScenario[] = [
  {
    id: 'tokyo-airports',
    label: '东京机场进出',
    sublabel: '成田 / 羽田',
    matchTerms: ['成田机场', '羽田机场'],
  },
  {
    id: 'kansai-airport',
    label: '关西机场进出',
    sublabel: 'Haruka / Rapi:t',
    matchTerms: ['关西机场'],
  },
  {
    id: 'hakone-fuji',
    label: '箱根 · 河口湖',
    sublabel: '富士山周边',
    matchTerms: ['箱根', '河口湖'],
  },
  {
    id: 'kamakura',
    label: '镰仓 · 江之岛',
    sublabel: '江之电 / 小田急',
    matchTerms: ['镰仓', '江之岛'],
  },
  {
    id: 'nikko-kawagoe',
    label: '日光 · 川越',
    sublabel: '东武 / 西武',
    matchTerms: ['日光', '川越'],
  },
  {
    id: 'tokyo-metro',
    label: '东京市区地铁',
    sublabel: '13 条地铁网',
    matchTerms: ['东京metro', '都营地铁'],
  },
  {
    id: 'keihanshin-nara',
    label: '大阪 · 京都 · 奈良',
    sublabel: '关西黄金三角',
    matchTerms: ['奈良', '关西铁路卡', '京阪', '阪急', '大阪周游卡'],
  },
  {
    id: 'shirakawa-takayama',
    label: '白川乡 · 高山',
    sublabel: '中部合掌村',
    matchTerms: ['白川乡', '高山'],
  },
  {
    id: 'hokuriku-kanazawa',
    label: '北陆新干线 · 金泽',
    sublabel: '拱形 / 富山 / 福井',
    matchTerms: ['北陆新干线', '金泽'],
  },
  {
    id: 'kyushu-yufuin',
    label: '九州 · 由布院',
    sublabel: '温泉 / 阿苏 / SUNQ',
    matchTerms: ['由布院', '九州'],
  },
  {
    id: 'hokkaido',
    label: '北海道',
    sublabel: '札幌 / 函馆 / 富良野',
    matchTerms: ['北海道'],
  },
  {
    id: 'hiroshima-miyajima',
    label: '广岛 · 宫岛',
    sublabel: '山阳 / 濑户内',
    matchTerms: ['广岛', '宫岛'],
  },
];

export function getMinAdultPrice(pass: PassItem): number {
  return Math.min(...pass.variants.map((v) => v.adultJpy));
}

export function getMaxAdultPrice(pass: PassItem): number {
  return Math.max(...pass.variants.map((v) => v.adultJpy));
}

/** 计算所有规格中的最低日均成本（JPY/天） */
export function getMinDailyPrice(pass: PassItem): number | null {
  const dailyRates = pass.variants
    .filter((v) => v.days && v.days > 0)
    .map((v) => Math.round(v.adultJpy / (v.days as number)));
  if (dailyRates.length === 0) return null;
  return Math.min(...dailyRates);
}

/** 缓存正向搜索索引文本（刻意排除 exclusions，避免搜“白川乡”误命中“不含白川乡”） */
const SEARCH_BLOB_CACHE = new Map<string, string>();

export function buildSearchBlob(pass: PassItem): string {
  const cached = SEARCH_BLOB_CACHE.get(pass.id);
  if (cached) return cached;
  const blob = [
    pass.code,
    pass.name,
    pass.jaName,
    pass.enName ?? '',
    pass.issuer,
    pass.validitySummary,
    ...pass.includedLines,
    ...pass.keyDestinations,
    ...(pass.keywords ?? []),
    ...pass.variants.map((v) => `${v.label} ${v.note ?? ''}`),
  ]
    .join(' ')
    .replace(/\s+/g, '')
    .toLowerCase();
  SEARCH_BLOB_CACHE.set(pass.id, blob);
  return blob;
}

/** 支持空格多词 AND、竖线 `|` 多词 OR 检索 */
export function matchesSearch(pass: PassItem, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const blob = buildSearchBlob(pass);
  const andTokens = q.split(/\s+/).filter(Boolean);
  return andTokens.every((token) => {
    const orTerms = token.split('|').filter(Boolean);
    return orTerms.some((term) => blob.includes(term));
  });
}

export function matchesScenario(
  pass: PassItem,
  scenario: TravelScenario | null
): boolean {
  if (!scenario) return true;
  const blob = buildSearchBlob(pass);
  return scenario.matchTerms.some((term) =>
    blob.includes(term.replace(/\s+/g, '').toLowerCase())
  );
}

/** 为卡片内的规格切换条生成更短、更易扫读的标签 */
export function getCompactVariantLabel(label: string): string {
  return label
    .replace(/（官网价）|（官网在线购）|（海外\/官网预购）|（电子 QR）|（电子版）|（普通车厢）|（普通\/快速自由席）|（指定席不限次）|（含指定席）|（单程）|（仅箱根区）|（仅自由区）|（仅 Metro）|（含 4 次指定席）|（连续 2 日）|（连续 3 日）|（浅草出发）|（新宿等全线可用）|（西武全线）|（名铁全线）|（海外预购）|（电子票）|（手机 QR）|（车站票机）|（Q SKIP）|（含交通\+景点设施）|（含交通 \+ 有马温泉泡汤券）|（按出发站浮动）|（品川出发）|（仅成人）|（实体固定价）|（Enjoy Eco）|（Metro \+ Bus）/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatJpy(amount: number): string {
  return `¥${amount.toLocaleString('en-US')}`;
}

export function formatCny(jpy: number, ratePer100Jpy: number): string {
  const cny = Math.round((jpy / 100) * ratePer100Jpy);
  return `¥${cny.toLocaleString('en-US')}`;
}

export interface KeywordSuggestion {
  label: string;
  kind: 'destination' | 'issuer';
  count: number;
}

/** 预提取全站所有热门目的地与发行方，用于输入时快速联想（不触发主列表重排） */
const ALL_DESTINATIONS: string[] = Array.from(
  new Set(ALL_PASSES.flatMap((p) => p.keyDestinations))
);

const ALL_ISSUERS: string[] = Array.from(
  new Set(ALL_PASSES.map((p) => p.issuer))
);

export function getKeywordSuggestions(rawInput: string, match = matchesSearch): KeywordSuggestion[] {
  const q = rawInput.trim().replace(/\s+/g, '').toLowerCase();
  if (!q) return [];

  const results: KeywordSuggestion[] = [];

  for (const dest of ALL_DESTINATIONS) {
    if (dest.replace(/\s+/g, '').toLowerCase().includes(q)) {
      const count = ALL_PASSES.filter((p) => match(p, dest)).length;
      if (count > 0) {
        results.push({ label: dest, kind: 'destination', count });
      }
    }
  }

  for (const issuer of ALL_ISSUERS) {
    if (issuer.replace(/\s+/g, '').toLowerCase().includes(q)) {
      const count = ALL_PASSES.filter((p) => match(p, issuer)).length;
      if (count > 0) {
        results.push({ label: issuer, kind: 'issuer', count });
      }
    }
  }

  // Prefer exact/prefix matches, then higher pass count
  return results
    .sort((a, b) => {
      const aStarts = a.label.toLowerCase().startsWith(q) ? 1 : 0;
      const bStarts = b.label.toLowerCase().startsWith(q) ? 1 : 0;
      if (aStarts !== bStarts) return bStarts - aStarts;
      return b.count - a.count;
    })
    .slice(0, 5);
}
