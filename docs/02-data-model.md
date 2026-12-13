# 全国通用核心数据模型设计

日本旅游交通通票（Pass）的规则极其细腻，仅按“运营商”或“整条线路”建模无法应对真实场景（例如：某条 JR 线只覆盖一半、能坐普通车但特急要补票、跨第三部门铁道仅限过境不可下车、地铁券按 24/48/72 小时计费且附带景点折扣等）。

本数据模型采用 **“底层交通拓扑图 + 声明式覆盖规则 + 附属优惠 POI”** 三层解耦设计，面向日本全国范围，首期直接支撑**地图高亮可视化与规则速查**，并预留了后续**行程省钱计算器**的扩展接口。

---

## 1. 实体关系总览（ER 图）

```mermaid
erDiagram
    REGION ||--o{ OPERATOR : "operates_in"
    REGION ||--o{ PASS : "covers_region"
    OPERATOR ||--o{ LINE : "owns"
    LINE ||--o{ TRACK_SEGMENT : "divided_into"
    STATION_GROUP ||--o{ STATION : "groups"
    STATION ||--o{ TRACK_SEGMENT : "connects"
    LINE ||--o{ STATION : "serves"

    PASS ||--o{ PASS_VARIANT : "has_pricing"
    PASS ||--o{ COVERAGE_RULE : "defines"
    PASS ||--o{ PERK : "includes_benefits"
    PASS ||--o{ REDEMPTION_POINT : "redeemed_at"

    COVERAGE_RULE }o--o| OPERATOR : "targets_operator"
    COVERAGE_RULE }o--o| LINE : "targets_line"
    COVERAGE_RULE }o--o{ TRACK_SEGMENT : "resolves_to"
    REDEMPTION_POINT }o--o| STATION_GROUP : "located_at"
```

---

## 2. 公共基础类型

```ts
/** 多语言文本（面向中文游客，保留日文原名方便现场核对站牌/购票机） */
export interface LocalizedText {
  zh: string;        // 简体中文，如 "新宿" / "东京广域周游券"
  ja: string;        // 日文原名，如 "新宿" / "JR東京広域周遊券"
  en?: string;       // 英文名，如 "Shinjuku" / "JR TOKYO Wide Pass"
  kana?: string;     // 平假名读音，便于检索，如 "しんじゅく"
}

/** 行政与旅游大区（日本全国统一分区编码） */
export type RegionId =
  | 'nationwide'     // 全国
  | 'hokkaido'       // 北海道
  | 'tohoku'         // 东北
  | 'kanto'          // 关东
  | 'chubu'          // 中部 / 北陆 / 甲信越 / 东海
  | 'kansai'         // 关西（近畿）
  | 'chugoku'        // 中国（山阴山阳）
  | 'shikoku'        // 四国
  | 'kyushu'         // 九州
  | 'okinawa';       // 冲绳

/** 交通方式 */
export type TransportMode =
  | 'shinkansen'     // 新干线
  | 'jr_conventional'// JR 在来线
  | 'private_rail'   // 私铁（近铁/小田急/阪急/东武等）
  | 'subway'         // 地铁（东京Metro/都营/大阪地铁等）
  | 'third_sector'   // 第三部门铁道（如 青い森鉄道 / 富士急行 / 伊豆急行）
  | 'monorail'       // 单轨 / 新交通（如 东京单轨 / 百合海鸥号）
  | 'tram'           // 路面电车（如 岚电 / 函馆市电 / 广岛电铁）
  | 'bus'            // 路线巴士 / 观光巴士 / JR 巴士
  | 'ferry'          // 渡轮 / 观光船（如 JR 宫岛渡轮 / 箱根海贼船）
  | 'ropeway';       // 缆车 / 登山索道

/** 列车服务等级（日本特有的乘车券 + 特急券分级） */
export type TrainCategory =
  | 'local'            // 普通 / 各站停车
  | 'rapid'            // 快速 / 急行 / 新快速（通常无需特急券）
  | 'limited_express'  // 特急（通常需另购特急券）
  | 'shinkansen_local' // 新干线非最速车次（如 Hikari / Kodama / Sakura）
  | 'shinkansen_fast'  // 新干线最速车次（如 Nozomi / Mizuho）
  | 'airport_express'  // 机场专线特急（如 N'EX / Haruka / Skyliner / Rapi:t）
  | 'sightseeing_train'// 观光特急/全席指定特色列车（如 富士回游 / 由布院之森）
  | 'green_car'        // 绿色车厢（一等座）
  | 'gran_class'       // Gran Class（特等座）
  | 'sleeper';         // 寝台列车（如 Sunrise 濑户/出云）
```

---

## 3. 第一层：全国交通拓扑模型（地图渲染底座）

这一层独立于任何 Pass，是所有地图可视化与路线计算的共享基础设施。

### 3.1 运营商（`Operator`）

```ts
export interface Operator {
  id: string;                     // e.g. "jr-east", "tokyo-metro", "kintetsu", "odakyu"
  name: LocalizedText;
  shortName: LocalizedText;       // 地图标签简写，如 "JR东日本", "近铁"
  group: 'jr' | 'subway' | 'major_private' | 'local_private' | 'third_sector' | 'bus_ferry';
  regions: RegionId[];
  brandColor: string;             // 官方品牌色，如 "#008803" (JR东)
  officialUrl?: string;
}
```

### 3.2 线路（`Line`）

```ts
export interface Line {
  id: string;                     // e.g. "jr-east-yamanote", "tokaido-shinkansen", "tokyo-metro-ginza"
  operatorId: string;
  name: LocalizedText;
  lineCode?: string;              // 线路字母编号，如 "JY", "G", "M"
  mode: TransportMode;
  color: string;                  // 官方线路色，如 "#9ACD32"
  regions: RegionId[];
  /** 地图分级显示层级：1=全国新干线/主干线, 2=区域干线/大私铁, 3=都市圈地铁/支线 */
  zoomPriority: 1 | 2 | 3;
  /** 是否存在非连续或环线特征 */
  isLoop?: boolean;
  /** 外部数据源关联 ID（用于 ETL 自动更新几何） */
  externalRefs?: {
    mlitN02Name?: string;         // 国土数値情報 N02 对应线路名
    osmRelationId?: number;
  };
}
```

### 3.3 车站枢纽与车站（`StationGroup` & `Station`）

> **设计要点**：日本大城市中，不同公司的同名站往往紧邻但分属不同站体。用 `StationGroup` 聚合它们，可以让地图在低缩放层级只显示一个干净的“新宿”图标，点击后同时展示 JR、小田急、京王、Metro、都营的覆盖情况。

```ts
export interface StationGroup {
  id: string;                     // e.g. "hub-shinjuku", "hub-umeda-osaka"
  name: LocalizedText;
  regionId: RegionId;
  prefecture: string;             // 都道府县，如 "東京都", "大阪府"
  coordinates: [number, number];  // [lng, lat]
  importance: 1 | 2 | 3;          // 1=核心枢纽(东京/大阪/博多), 2=主要旅游节点, 3=普通站
  isAirport?: boolean;            // 机场枢纽标记（成田/羽田/关西/新千岁等）
  stationIds: string[];           // 下属各公司具体车站 ID
}

export interface Station {
  id: string;                     // e.g. "st-jr-shinjuku", "st-odakyu-shinjuku"
  groupId: string;                // 所属 StationGroup
  operatorId: string;
  lineIds: string[];              // 经过的线路
  name: LocalizedText;
  stationCodes?: Record<string, string>; // 各线路站号，如 { "tokyo-metro-ginza": "G09" }
  coordinates: [number, number];  // [lng, lat]
  externalRefs?: {
    ekidataGroupCd?: number;
    mlitStationId?: string;
  };
}
```

### 3.4 区间段（`TrackSegment`）—— 局部高亮的关键

> **为什么必须细分到区间段？**
> 一条线路（如东海道本线、中央本线、北陆新干线）经常横跨多家 JR 或多个 Pass 的边界。将线路按关键站或相邻站切分为 `TrackSegment`，就可以精确地只高亮 Pass 覆盖的那一段，并在边界站自动打出「边界止步」提示。

```ts
export interface TrackSegment {
  id: string;                     // e.g. "seg-tokaido-tokyo-atami"
  lineId: string;
  fromStationId: string;
  toStationId: string;
  /** 沿线顺序经过的站点 ID（用于声明式规则起止站自动展开匹配） */
  orderedStationIds: string[];
  distanceKm?: number;
  /** 指向矢量瓦片或 GeoJSON 中的 Feature ID */
  geometryFeatureId: string;
  /** 供前端构建期快速渲染的简化坐标或边界框 */
  bbox?: [number, number, number, number];
}
```

---

## 4. 第二层：通票与覆盖规则模型（核心业务）

### 4.1 权限等级（`AccessLevel`）

地图渲染样式与用户提示文案直接由 `AccessLevel` 驱动：

| `AccessLevel` | 含义 | 典型日本案例 | 地图默认视觉建议 |
| :--- | :--- | :--- | :--- |
| `full_included` | 全包（乘车券 + 对应列车等级费用全免） | JR 东日本周游券搭东北新干线指定席；东京地铁券搭 Metro/都营 | 实线高饱和高亮 |
| `unreserved_only` | 仅限自由席免费（坐指定席需补差价） | JR 关西地区通票搭 Haruka 自由席（或特定不限次自由席路段） | 实线 + 自由席角标 |
| `reserved_quota` | 含指定席但有次数上限（超次仅自由席或需加购） | JR 西日本部分区域券（限 6 次指定席） | 实线 + 次数徽章 |
| `base_fare_only` | **仅含基本乘车券**，搭特急/新干线需另买特急券 | 近铁周游券搭近铁特急；小田急箱根周游券搭浪漫特快 | **虚线 / 双色线** + 补票提示 |
| `special_surcharge` | 需另购专用追加券方可乘坐 | 全国版 JR Pass 搭乘 `のぞみ(Nozomi)` / `みずほ(Mizuho)` | 点划线 + 追加券提示 |
| `transit_only` | **仅限过境直通**，不可在中途站下车 | 全国版 JR Pass 搭乘青森铁道（仅限八户/野边地/青森上下车） | 细虚线 + 过境警告 |
| `excluded` | 明确排除（即使同公司同区域也不可用） | 关西铁路卡不可搭 JR；部分区域 Pass 排除东海道新干线 | 灰显或禁止标记 |

### 4.2 通票主实体（`Pass`）

```ts
export interface Pass {
  id: string;                     // e.g. "jr-pass-national", "tokyo-subway-ticket", "hakone-freepass"
  name: LocalizedText;
  shortName: LocalizedText;       // 侧边栏/图例简称
  category:
    | 'jr_national'
    | 'jr_regional'
    | 'private_rail'
    | 'subway'
    | 'city_sightseeing'          // 城市交通+景点综合卡（如大阪周游卡）
    | 'airport_transfer';         // 机场往返套票（如 N'EX 往返、Skyliner+地铁联票）

  issuerOperatorIds: string[];    // 发行方运营商
  regions: RegionId[];            // 主要适用大区
  themeColor: string;             // 该 Pass 在地图上的默认主题高亮色

  /** 有效期与计费机制 */
  validity: {
    type: 'consecutive_days' | 'flexible_days' | 'rolling_hours' | 'calendar_day' | 'round_trip';
    /** 示例：flexible_days 时如 "14天内任选5天" */
    windowDays?: number;
    note?: LocalizedText;
  };

  /** 价格与规格变体（天数 / 车厢等级 / 购买渠道） */
  variants: PassVariant[];

  /** 购买与使用资格 */
  eligibility: {
    targetUsers: 'foreign_temporary_visitor' | 'foreign_passport_any' | 'anyone';
    requiresPassport: boolean;
    notes: LocalizedText[];
  };

  /** 票券形式与过闸方式 */
  usage: {
    ticketFormat: ('magnetic_paper' | 'qr_code' | 'ic_card' | 'app_digital')[];
    supportsAutoGate: boolean;    // 能否直接走自动改札机（无需走人工通道）
    seatReservationChannels: ('ticket_machine' | 'midori_no_madoguchi' | 'online_official')[];
    redemptionGuide: LocalizedText;
  };

  /** 核心：线路覆盖声明式规则（按优先级从低到高叠加，后规则可覆盖前规则） */
  coverageRules: CoverageRule[];

  /** 重点避坑提示（展示在通票卡片顶部） */
  pitfalls: LocalizedText[];

  /** 附属优惠政策 ID 列表 */
  perkIds: string[];

  /** 生命周期与数据校验元数据 */
  metadata: {
    status: 'active' | 'deprecated' | 'upcoming';
    replacedByPassId?: string;    // 如 KTP 停售后指向 kansai-railway-pass
    effectiveFrom: string;        // ISO 日期，如 "2024-04-01"
    effectiveTo?: string;
    officialUrl: string;
    lastVerifiedAt: string;       // 最后人工核对日期
  };
}

export interface PassVariant {
  id: string;                     // e.g. "7d-ordinary", "48h"
  label: LocalizedText;           // 如 "7日 普通车厢" / "48小时"
  durationValue: number;          // 7 / 48
  durationUnit: 'days' | 'hours';
  seatClass?: 'ordinary' | 'green';
  prices: {
    adultJpy: number;
    childJpy?: number;            // 通常 6-11 岁
    purchaseChannel: 'official_online' | 'overseas_agency' | 'japan_local';
  }[];
}
```

### 4.3 覆盖规则（`CoverageRule`）

通过**声明式选择器（Target）+ 权限（Access）**来描述规则，极大降低全国数十张通票的数据维护成本：

```ts
export interface CoverageRule {
  id: string;
  /** 规则优先级（数值越大越优先，用于“全局包含 + 局部例外排除/补票”） */
  priority: number;

  /** 规则作用范围（支持按运营商全选、按整线、按起止站区间或按特定列车名） */
  target: {
    operatorIds?: string[];
    modes?: TransportMode[];
    lineIds?: string[];
    /** 精确到线路中的某一段：构建管线自动匹配这两站之间的全部 TrackSegment */
    lineSegmentRange?: {
      lineId: string;
      fromStationId: string;
      toStationId: string;
      /** 边界站是否可出站 */
      includeBoundaryStations?: boolean;
    };
    /** 针对特定列车名称的例外规则（如 ["Nozomi", "Mizuho", "Haruka"]） */
    trainNames?: string[];
  };

  /** 适用的列车服务等级 */
  trainCategories: TrainCategory[];

  /** 权限等级 */
  accessLevel:
    | 'full_included'
    | 'unreserved_only'
    | 'reserved_quota'
    | 'base_fare_only'
    | 'special_surcharge'
    | 'transit_only'
    | 'excluded';

  /** 细化参数 */
  reservedSeatQuota?: number;     // 指定席限次（如 6 次）
  surchargeInfo?: LocalizedText;  // 补票说明（如 "需另购特急券，大阪难波→近铁奈良约520日元"）
  transitAllowedStationIds?: string[]; // 仅 transit_only 时填写允许上下车的车站
  note?: LocalizedText;
}
```

---

## 5. 第三层：附属优惠政策与兑换点模型（POI 图层）

为了满足“方便使用优惠政策”的目标，通票不仅包含交通线路，还关联地图上可见的**优惠 POI** 和**兑换点**：

```ts
export interface Perk {
  id: string;
  passIds: string[];              // 哪些通票可享受该优惠
  type:
    | 'attraction_free'           // 景点免票（如大阪周游卡免费设施）
    | 'attraction_discount'       // 景点门票折扣（如东京地铁券 Chikatoku 优惠）
    | 'shopping_taxfree_coupon'   // 百货/药妆额外折扣或满减券
    | 'dining_discount'           // 餐饮折扣/赠饮
    | 'onsen_discount'            // 温泉设施折扣
    | 'luggage_discount'          // 行李寄存/配送优惠
    | 'rental_discount';          // 租车/自行车优惠

  name: LocalizedText;
  description: LocalizedText;     // 具体优惠内容，如 "出示通票正本享门票 9 折"
  estimatedSavingJpy?: number;    // 预估可省金额（供未来省钱计算器叠加）
  howToClaim: LocalizedText;      // 领取方式（出示实体票 / 扫码领券等）

  location?: {
    coordinates: [number, number];
    nearestStationGroupId?: string;
    regionId: RegionId;
  };
  officialUrl?: string;
}

export interface RedemptionPoint {
  id: string;
  passIds: string[];
  name: LocalizedText;            // 如 "JR东日本旅行服务中心（成田机场第1候机楼）"
  stationGroupId?: string;
  coordinates: [number, number];
  serviceType: ('exchange_voucher' | 'direct_purchase' | 'seat_reservation_machine')[];
  openingHours?: string;          // 如 "08:30 - 20:00"
  tips?: LocalizedText;           // 如 "晚班机抵达可能已关门，建议次日在市区兑换"
}
```

---

## 6. 典型真实场景建模示例（YAML）

以下展示两个极具代表性的复杂通票，验证模型是否能无损表达日本通票的“奇葩规则”：

### 示例 A：全国版 JR Pass（含新干线追加券 + 第三部门过境例外）

```yaml
id: jr-pass-national
name:
  zh: 全国版日本铁路通票（JR Pass）
  ja: ジャパン・レール・パス
  en: JAPAN RAIL PASS
category: jr_national
issuerOperatorIds: [jr-hokkaido, jr-east, jr-central, jr-west, jr-shikoku, jr-kyushu]
regions: [nationwide]
themeColor: "#009944"
validity:
  type: consecutive_days
variants:
  - id: 7d-ordinary
    label: { zh: "7日 普通车厢", ja: "7日間 普通車用" }
    durationValue: 7
    durationUnit: days
    seatClass: ordinary
    prices:
      - adultJpy: 50000
        childJpy: 25000
        purchaseChannel: official_online
coverageRules:
  # 1. 基础规则：全 JR 集团常规铁路与新干线全包
  - id: rule-jr-all
    priority: 10
    target:
      operatorIds: [jr-hokkaido, jr-east, jr-central, jr-west, jr-shikoku, jr-kyushu]
      modes: [shinkansen, jr_conventional]
    trainCategories: [local, rapid, limited_express, shinkansen_local, airport_express]
    accessLevel: full_included

  # 2. 高优先级覆盖：Nozomi / Mizuho 需另购专用券
  - id: rule-nozomi-mizuho
    priority: 50
    target:
      lineIds: [tokaido-shinkansen, sanyo-shinkansen, kyushu-shinkansen]
      trainNames: [Nozomi, Mizuho]
    trainCategories: [shinkansen_fast]
    accessLevel: special_surcharge
    surchargeInfo:
      zh: "不可直接乘坐，需在车站另购「のぞみ・みずほ」专用追加券"
      ja: "「のぞみ」「みずほ」利用専用券の追加購入が必要"

  # 3. 第三部门铁道过境例外（青森铁道）
  - id: rule-aoimori-transit
    priority: 40
    target:
      lineSegmentRange:
        lineId: aoimori-railway-line
        fromStationId: st-aoimori-hachinohe
        toStationId: st-aoimori-aomori
    trainCategories: [local, rapid]
    accessLevel: transit_only
    transitAllowedStationIds: [st-aoimori-hachinohe, st-aoimori-noheji, st-aoimori-aomori]
    note:
      zh: "仅限前往大凑线/JR在来线过境，不可在其他中途站下车"
      ja: "通過利用のみ（八戸・野辺地・青森駅のみ乗降可）"

  # 4. 非铁道包含：JR 西日本宫岛渡轮
  - id: rule-miyajima-ferry
    priority: 20
    target:
      lineIds: [jr-west-miyajima-ferry]
    trainCategories: [local]
    accessLevel: full_included
```

### 示例 B：近铁周游券 5 日版（全线普通免费 + 特急需补特急券 + 附属优惠）

```yaml
id: kintetsu-rail-pass-5d
name:
  zh: 近铁电车周游券 5日券
  ja: 近鉄レールパス 5日間
  en: KINTETSU RAIL PASS 5day
category: private_rail
issuerOperatorIds: [kintetsu, iga-railway]
regions: [kansai, chubu]
themeColor: "#E60012"
validity:
  type: consecutive_days
coverageRules:
  - id: rule-kintetsu-local
    priority: 10
    target:
      operatorIds: [kintetsu, iga-railway]
      modes: [private_rail]
    trainCategories: [local, rapid]
    accessLevel: full_included
  - id: rule-kintetsu-limited-express
    priority: 20
    target:
      operatorIds: [kintetsu]
      modes: [private_rail]
    trainCategories: [limited_express, sightseeing_train]
    accessLevel: base_fare_only
    surchargeInfo:
      zh: "搭乘近铁特急（含 Hinotori / Shimakaze / 青之交响曲）需另购特急券及特别车厢券"
      ja: "特急列車の乗車には別途特急券が必要"
perkIds:
  - perk-kintetsu-abeno-harukas-discount
  - perk-kintetsu-nara-museum-discount
```

---

## 7. 为后续「行程省钱计算器」预留的扩展模型

当 Phase 1 地图可视化完成后，后续接入省钱计算器只需在现有 `StationGroup` 与 `TrackSegment` 之上追加轻量级票价与行程表，**无需重构已有 Pass 模型**：

```ts
/** 节点间参考票价（用于单买 vs 通票总价估算） */
export interface OdFareEstimate {
  fromStationGroupId: string;
  toStationGroupId: string;
  operatorId: string;
  lineId?: string;
  baseFareJpy: number;            // 基本乘车券票价
  limitedExpressFareJpy?: number; // 特急/新干线追加票价
  durationMinutes?: number;
}

/** 用户行程输入项 */
export interface TripLegInput {
  dayIndex: number;               // 第几天（用于匹配连续天数 vs 任选天数）
  fromStationGroupId: string;
  toStationGroupId: string;
  preferredMode?: 'fastest' | 'budget';
  plannedPerkIds?: string[];      // 计划前往的优惠景点
}
```
