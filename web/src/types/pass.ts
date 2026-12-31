export type RegionId =
  | 'nationwide'
  | 'hokkaido'
  | 'tohoku'
  | 'kanto'
  | 'chubu'
  | 'kansai'
  | 'chugoku'
  | 'shikoku'
  | 'kyushu'
  | 'okinawa';

export type PassCategory =
  | 'jr_national'
  | 'jr_regional'
  | 'private_rail'
  | 'subway'
  | 'multi_operator'
  | 'airport'
  | 'bus_ferry';

export type ExpressPolicy =
  | 'included'          // 含新干线/特急（无需补特急券，或本身全含）
  | 'surcharge_needed'  // 仅含基本乘车券，搭特急/指定车需另补特急券
  | 'local_only'        // 仅普通/快速/地铁/巴士（无特急概念或不含特急）
  | 'mixed';            // 部分包含、部分需追加券（如全国JR Pass搭Nozomi）

export type EligibilityType =
  | 'foreign_temporary' // 仅限外国短期滞在访客
  | 'foreign_any'       // 持非日本护照（含在日居住外国人）
  | 'anyone';           // 不限国籍

export interface PriceVariant {
  airportDestinations?: string[]; // 关西机场单程票，按目的地及乘次分别计价
  origin?: string;
  weekendOnly?: boolean;
  label: string;        // 如 "7日 普通车厢（官网）" / "新宿出发 2日" / "24小时"
  adultJpy: number;
  childJpy?: number;
  days?: number;        // 折算天数（用于计算日均最低价，如 24h=1, 48h=2, 72h=3, 单程/往返可不填或填1）
  note?: string;        // 如 "官网预购" / "电子版" / "冬季价"
}

export interface PassItem {
  id: string;
  code: string;         // 对应文档编号，如 JR-01, KT-01, KS-01
  name: string;         // 中文名
  jaName: string;       // 日文原名
  enName?: string;      // 英文名
  issuer: string;       // 发行方简名，如 "JR 东日本", "小田急电铁"
  brandColor: string;   // 铁路公司主题色（左侧/顶部视觉条）
  regions: RegionId[];  // 适用区域
  category: PassCategory;
  validitySummary: string; // 如 "连续 3 日" / "24 / 48 / 72 小时" / "14 日内往返 1 次"
  eligibility: EligibilityType;
  ticketFormats: string[]; // 如 ["实体票", "电子 QR"]
  expressPolicy: ExpressPolicy;
  variants: PriceVariant[];
  /** 核心包含线路与覆盖范围（每项一条，便于展示与未来映射地图图层） */
  includedLines: string[];
  /** 关键边界站或核心可达目的地（强化搜索命中，如 "河口湖", "轻井泽", "白川乡"） */
  keyDestinations: string[];
  /** 补票规则（特急券/追加券/指定席限制） */
  surchargeNotes: string[];
  /** 明确排除范围与避坑提醒 */
  exclusions: string[];
  /** 2025-2026 调价/改版标签（可选） */
  updateTag?: string;
  archived?: boolean;
  /** 搜索别名/关键词补充 */
  keywords?: string[];
  /** 推荐权重（越高越靠前） */
  popularity: number;
}

export const REGION_LABELS: Record<RegionId, string> = {
  nationwide: '全国 / 跨区',
  kanto: '关东（东京圈）',
  kansai: '关西（京阪神）',
  chubu: '中部 / 北陆',
  hokkaido: '北海道',
  tohoku: '东北',
  chugoku: '中国（广岛·山阴山阳）',
  shikoku: '四国',
  kyushu: '九州',
  okinawa: '冲绳',
};

export const CATEGORY_LABELS: Record<PassCategory, string> = {
  jr_national: '全国 / 跨社 JR',
  jr_regional: '区域 JR',
  private_rail: '私铁通票',
  subway: '城市地铁',
  multi_operator: '跨社私铁/综合',
  airport: '机场专线',
  bus_ferry: '巴士 / 单轨',
};

export const ELIGIBILITY_LABELS: Record<EligibilityType, string> = {
  foreign_temporary: '仅限外国短期访客',
  foreign_any: '持非日本护照可用',
  anyone: '不限国籍',
};

export const EXPRESS_POLICY_LABELS: Record<ExpressPolicy, string> = {
  included: '含特急/新干线',
  surcharge_needed: '特急需补特急券',
  local_only: '普通/地铁/巴士',
  mixed: '部分车次需追加券',
};
