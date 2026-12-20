export interface ExchangePoint {
  stationId: string;
  counterName: string;
  operatorLabel: string;
  hasPassportMachine: boolean;
  hoursHint: string;
  tips: string;
}

/**
 * 2026 日本高频机场与大枢纽「通票兑换窗口 & 护照扫描自助机」实操速查表
 */
export const EXCHANGE_POINTS_BY_STATION: Record<string, ExchangePoint[]> = {
  nrt: [
    {
      stationId: 'nrt',
      counterName: 'JR 东日本旅行服务中心（T1 / T2·T3 B1F）',
      operatorLabel: 'JR 东日本 / JR Pass',
      hasPassportMachine: true,
      hoursHint: '约 08:30–19:00（T1/T2 含自助护照机）',
      tips: '排队超长时，优先找带「Passport 图标」的黑色/绿色自助指定席机扫码自取（仅需 2 分钟）。',
    },
    {
      stationId: 'nrt',
      counterName: '京成 Skyliner 柜台 & 自助换票机（B1F）',
      operatorLabel: '京成电铁',
      hasPassportMachine: true,
      hoursHint: '首班–末班车运营时段',
      tips: '购买 Skyliner + 地铁联票的 QR 码可直接在自助机出票并选最近一班对号座。',
    },
  ],
  hnd: [
    {
      stationId: 'hnd',
      counterName: 'JR 东日本旅行服务中心（T3 2F 到达大厅）',
      operatorLabel: 'JR 东日本 / JR Pass',
      hasPassportMachine: true,
      hoursHint: '约 06:45–20:00',
      tips: '晚间航班抵达若人工窗口关门，可改用东京单轨/京急进城后次日在东京/新宿站兑换。',
    },
    {
      stationId: 'hnd',
      counterName: '京急旅游服务中心（T3 2F 闸机旁）',
      operatorLabel: '京急电铁 / 地铁联票',
      hasPassportMachine: false,
      hoursHint: '约 07:00–22:00',
      tips: '可现场购领京急羽田机场 & 东京地铁联票。',
    },
  ],
  kix: [
    {
      stationId: 'kix',
      counterName: 'JR 西日本关西机场站绿色窗口 & 护照自助机（2F 连廊）',
      operatorLabel: 'JR 西日本 / JR Pass',
      hasPassportMachine: true,
      hoursHint: '约 05:30–23:00',
      tips: '绿色/白色带护照扫描仪的自助机可同时兑换关西广域券与顺手划 HARUKA 指定席。',
    },
    {
      stationId: 'kix',
      counterName: '南海电铁关西机场站售票处 / QR 闸机',
      operatorLabel: '南海电铁',
      hasPassportMachine: true,
      hoursHint: '首班–末班车运营时段',
      tips: 'Rapi:t 电子票支持手机直接选班次刷二维码进站。',
    },
  ],
  cts: [
    {
      stationId: 'cts',
      counterName: 'JR 北海道外籍旅客服务处（B1F 检票口旁）',
      operatorLabel: 'JR 北海道',
      hasPassportMachine: true,
      hoursHint: '约 08:30–19:00',
      tips: '务必在此一次性划好未来几天的特急北斗号/大空号指定席（现为全车指定席）。',
    },
  ],
  ngo: [
    {
      stationId: 'ngo',
      counterName: '名铁旅游广场 / 中部机场 Central Japan Travel Center',
      operatorLabel: '名铁 / 升龙道巴士',
      hasPassportMachine: false,
      hoursHint: '约 09:00–19:00',
      tips: '升龙道巴士券兑换后，请至名铁名古屋巴士中心 3F 预约白川乡/高山具体班次。',
    },
  ],
  'fukuoka-airport': [
    {
      stationId: 'fukuoka-airport',
      counterName: '国际线航站楼巴士总站售票柜台（1F）',
      operatorLabel: 'SUNQ 巴士',
      hasPassportMachine: false,
      hoursHint: '约 08:00–20:00',
      tips: 'JR 九州铁路通票需先乘免费接驳车+地铁 5 分钟到博多站兑换。',
    },
  ],
  oka: [
    {
      stationId: 'oka',
      counterName: 'Yui Rail 那霸机场站自动售票机（2F 连廊）',
      operatorLabel: '冲绳单轨电车',
      hasPassportMachine: false,
      hoursHint: '首班–末班车运营时段',
      tips: '机器现场购买 24h / 48h 二维码纸质券，从出票起精确倒计时。',
    },
  ],
  tokyo: [
    {
      stationId: 'tokyo',
      counterName: 'JR 东日本旅行服务中心（丸之内北口）& 东海窗口',
      operatorLabel: 'JR 东日本 / JR 东海',
      hasPassportMachine: true,
      hoursHint: '约 07:30–20:30',
      tips: 'JR 东海周游券（高山北陆/阿尔卑斯等）需认准「八重洲中央口」侧 JR 东海窗口，别排错丸之内侧。',
    },
  ],
  shinjuku: [
    {
      stationId: 'shinjuku',
      counterName: 'JR 东日本旅行服务中心（新南口/东口）& 小田急游客中心（西口）',
      operatorLabel: 'JR 东日本 / 小田急',
      hasPassportMachine: true,
      hoursHint: 'JR 约 08:00–19:00；小田急约 08:00–18:00',
      tips: '箱根/江之岛周游券推荐提前在手机 EMot 买电子版免排队；富士回游务必早划座。',
    },
  ],
  ueno: [
    {
      stationId: 'ueno',
      counterName: 'JR 上野站中央检票口绿色自助机 & 京成上野站',
      operatorLabel: 'JR 东日本 / 京成电铁',
      hasPassportMachine: true,
      hoursHint: '约 05:30–23:00',
      tips: '东京 Metro 黑色游客售票机可秒扫 QR 码换取 Tokyo Subway Ticket。',
    },
  ],
  kyoto: [
    {
      stationId: 'kyoto',
      counterName: 'JR 西日本绿色窗口（中央口）& JR 东海窗口（八条口）',
      operatorLabel: 'JR 西日本 / JR 东海',
      hasPassportMachine: true,
      hoursHint: '约 05:30–23:00',
      tips: '关西广域/HARUKA 找中央口 JR 西日本自助机；全国 JR Pass 也能在此换票。',
    },
  ],
  'shin-osaka': [
    {
      stationId: 'shin-osaka',
      counterName: 'JR 西日本绿色窗口 & 护照自助指定席机（3F）',
      operatorLabel: 'JR 西日本 / JR 东海',
      hasPassportMachine: true,
      hoursHint: '约 05:30–23:30',
      tips: '新大阪站自助机多、排队通常比关西机场与京都站更短。',
    },
  ],
  hakata: [
    {
      stationId: 'hakata',
      counterName: 'JR 九州外籍旅客专属窗口（中央口大厅）',
      operatorLabel: 'JR 九州 / JR 西日本',
      hasPassportMachine: true,
      hoursHint: '约 07:00–21:00',
      tips: '可同时划由布院之森/音速号座位；博多—小仓请走 JR 九州在来线窗口而非山阳新干线。',
    },
  ],
  nagoya: [
    {
      stationId: 'nagoya',
      counterName: 'JR 东海绿色窗口（太阁通口）& 名铁巴士中心（3F）',
      operatorLabel: 'JR 东海 / 名铁巴士',
      hasPassportMachine: true,
      hoursHint: '约 06:00–22:00',
      tips: '持高山北陆/升龙道券往白川乡，建议先到名铁巴士中心 3F 现场核销并锁座。',
    },
  ],
  asakusa: [
    {
      stationId: 'asakusa',
      counterName: '东武浅草站旅游服务中心（1F）',
      operatorLabel: '东武铁道',
      hasPassportMachine: false,
      hoursHint: '约 07:20–19:00',
      tips: '支持日光/川越周游券实体兑换，或直接手机使用 TOBU Digital Ticket 电子票。',
    },
  ],
  sapporo: [
    {
      stationId: 'sapporo',
      counterName: 'JR 北海道外籍旅客服务处（西检票口）',
      operatorLabel: 'JR 北海道',
      hasPassportMachine: true,
      hoursHint: '约 08:30–19:00',
      tips: '支持自助机扫描护照直接划定富良野/旭川/登别/函馆指定席。',
    },
  ],
};

export function getStationExchangePoints(stationId: string): ExchangePoint[] {
  return EXCHANGE_POINTS_BY_STATION[stationId] ?? [];
}
