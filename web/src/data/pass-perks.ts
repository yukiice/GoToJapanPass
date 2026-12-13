export interface PassPerkItem {
  name: string;
  kind: 'free_entry' | 'included_experience' | 'discount' | 'dining';
  estValueJpy?: number;
  detail: string;
}

export interface PassPerksSummary {
  passId: string;
  headline: string;
  /** 单人合理游玩常见可额外省下的非车票价值（日元参考） */
  estimatedBonusJpy: number;
  badgeText: string;
  perks: PassPerkItem[];
}

const PASS_PERKS_DB: Record<string, PassPerksSummary> = {
  'osaka-amazing-pass': {
    passId: 'osaka-amazing-pass',
    headline: '免约 40 个大阪热门景点门票与游船，玩 3 个景点即远超票价！',
    estimatedBonusJpy: 4800,
    badgeText: '含约 40 景点免票（再省 ¥4,800+）',
    perks: [
      {
        name: '梅田蓝天大厦空中庭园展望台',
        kind: 'free_entry',
        estValueJpy: 2000,
        detail: '指定时段前免费入场（15:00 后改享优惠折扣）',
      },
      {
        name: '道顿堀水上观光船（Tombori River Cruise）',
        kind: 'included_experience',
        estValueJpy: 1500,
        detail: '免费乘船 20 分钟游道顿堀（建议当天尽早换乘船时段券）',
      },
      {
        name: '大阪城天守阁 & 大阪城御座船',
        kind: 'free_entry',
        estValueJpy: 1200,
        detail: '凭电子二维码直接扫码免票登阁',
      },
      {
        name: '通天阁 / 天保山大摩天轮 / 圣玛丽亚号观光船',
        kind: 'free_entry',
        estValueJpy: 1800,
        detail: '均可免费任选打卡，串玩海湾与新世界极度超值',
      },
    ],
  },
  'odakyu-hakone-freepass': {
    passId: 'odakyu-hakone-freepass',
    headline: '一票含箱根 8 大海陆空观光交通（海贼船+大涌谷缆车）+ 70 家温泉美术馆折扣',
    estimatedBonusJpy: 3800,
    badgeText: '含海贼船+缆车+70处折扣（值 ¥3,800+）',
    perks: [
      {
        name: '芦之湖箱根海贼观光船（桃源台↔元箱根/箱根町）',
        kind: 'included_experience',
        estValueJpy: 2220,
        detail: '不限次搭乘普通舱位（往返单买即 ¥2,220）',
      },
      {
        name: '箱根空中缆车（早云山↔大涌谷↔桃源台）',
        kind: 'included_experience',
        estValueJpy: 2500,
        detail: '全线无限乘，俯瞰大涌谷火山烟与富士山',
      },
      {
        name: '雕刻之森美术馆 / 箱根玻璃之森 / 小涌园温泉',
        kind: 'discount',
        estValueJpy: 500,
        detail: '出示周游券享约 70 家景点与温泉入场立减 ¥100–¥500',
      },
    ],
  },
  'odakyu-hakone-kamakura': {
    passId: 'odakyu-hakone-kamakura',
    headline: '同时覆盖箱根海贼船/缆车全套体验 + 江之岛镰仓沿线设施折扣',
    estimatedBonusJpy: 4200,
    badgeText: '含箱根海陆空体验+镰仓折扣（值 ¥4,200+）',
    perks: [
      {
        name: '箱根海贼船 + 空中缆车 + 登山缆车全包',
        kind: 'included_experience',
        estValueJpy: 3500,
        detail: '箱根大环线所有观光交通无限次乘坐',
      },
      {
        name: '江之岛展望灯台 / 新江之岛水族馆 / 箱根美术馆群',
        kind: 'discount',
        estValueJpy: 700,
        detail: '箱根与江之岛镰仓双区域约 90 处合作设施门票折扣',
      },
    ],
  },
  'odakyu-fuji-hakone': {
    passId: 'odakyu-fuji-hakone',
    headline: '跨箱根+河口湖双景区：含箱根海贼船缆车 + 河口湖周边设施折扣',
    estimatedBonusJpy: 3800,
    badgeText: '含箱根缆车海贼船+富士优惠（值 ¥3,800+）',
    perks: [
      {
        name: '箱根海贼观光船 & 大涌谷空中缆车',
        kind: 'included_experience',
        estValueJpy: 3500,
        detail: '3 日内箱根 8 大交通工具全免费不限次',
      },
      {
        name: '河口湖天上山缆车 / 富士山景观设施折扣',
        kind: 'discount',
        estValueJpy: 400,
        detail: '凭券享富士五湖与箱根约 90 处景点、餐饮折扣',
      },
    ],
  },
  'fujikyu-mt-fuji-pass': {
    passId: 'fujikyu-mt-fuji-pass',
    headline: '河口湖全能玩乐券：含天上山缆车、游览船与富士急乐园免费入园',
    estimatedBonusJpy: 2600,
    badgeText: '含缆车+游船+乐园优惠（值 ¥2,600+）',
    perks: [
      {
        name: '河口湖富士山全景缆车（天上山公园）',
        kind: 'included_experience',
        estValueJpy: 1000,
        detail: '往返缆车直接包含，山顶全景拍富士山',
      },
      {
        name: '河口湖「天晴号」游览船 / 山中湖白鸟湖号',
        kind: 'included_experience',
        estValueJpy: 1000,
        detail: '免费乘游船环湖打卡逆富士',
      },
      {
        name: '富士急乐园入园 / 富岳风穴 / 鸣泽冰穴 / 富士木之花温泉',
        kind: 'free_entry',
        estValueJpy: 800,
        detail: '含多项指定景点免票或通票折扣',
      },
    ],
  },
  'keikyu-misaki-maguro': {
    passId: 'keikyu-misaki-maguro',
    headline: '吃玩交通三合一神券：直接包一顿正宗三崎金枪鱼正餐 + 游船/温泉体验！',
    estimatedBonusJpy: 3200,
    badgeText: '含金枪鱼正餐+游船/温泉券（值 ¥3,200+）',
    perks: [
      {
        name: '三崎港金枪鱼料理正餐券（Maguro Meal Ticket）',
        kind: 'dining',
        estValueJpy: 2000,
        detail: '约 30 家三崎港与城岛名店任选招牌金枪鱼刺身盖饭/套餐 1 份',
      },
      {
        name: '三崎观光体验/伴手礼任选券（Omoide Ticket）',
        kind: 'included_experience',
        estValueJpy: 1200,
        detail: '可换水中观光船「彩虹鱼号」、日归海景温泉、租单车或三崎特产',
      },
    ],
  },
  'keio-mt-takao-ticket': {
    passId: 'keio-mt-takao-ticket',
    headline: '直接包含高尾山登山缆车/吊椅往返票 + 山麓温泉折扣',
    estimatedBonusJpy: 950,
    badgeText: '含往返登山缆车（值 ¥950）',
    perks: [
      {
        name: '高尾山登山缆车或双人吊椅（往返或单程可选）',
        kind: 'included_experience',
        estValueJpy: 950,
        detail: '套装价比单独买京王往返电车+缆车直接省约 20%',
      },
      {
        name: '高尾山猴园 / 京王高尾山温泉极乐汤',
        kind: 'discount',
        estValueJpy: 200,
        detail: '出示套票享周边设施优惠',
      },
    ],
  },
  'nishitetsu-dazaifu-yanagawa': {
    passId: 'nishitetsu-dazaifu-yanagawa',
    headline: '包含柳川经典护城河摇橹游船票 + 太宰府梅枝饼/景点优惠',
    estimatedBonusJpy: 2200,
    badgeText: '含柳川游船票+梅枝饼优惠（值 ¥2,200+）',
    perks: [
      {
        name: '柳川护城河摇橹观光游船（约 60–70 分钟）',
        kind: 'included_experience',
        estValueJpy: 2000,
        detail: '套票直接包含单程船票与下船接驳巴士',
      },
      {
        name: '太宰府天满宫宝物殿 / 九州国立博物馆 / 梅枝饼折扣',
        kind: 'discount',
        estValueJpy: 300,
        detail: '附赠太宰府与柳川指定店铺和设施折扣券',
      },
    ],
  },
  'jrc-alpine-takayama-matsumoto': {
    passId: 'jrc-alpine-takayama-matsumoto',
    headline: '一票全包立山黑部阿尔卑斯山脉路线 6 大山地登山缆车与高原巴士！',
    estimatedBonusJpy: 10940,
    badgeText: '含立山黑部全线 6 大缆车（值 ¥10,940）',
    perks: [
      {
        name: '立山登山缆车 + 立山高原巴士（雪之大谷）',
        kind: 'included_experience',
        estValueJpy: 4380,
        detail: '春季打卡 20 米雪墙、秋季红叶不限次乘坐',
      },
      {
        name: '立山隧道无轨电车 + 立山空中缆车 + 黑部大坝关电隧道巴士',
        kind: 'included_experience',
        estValueJpy: 6560,
        detail: '跨越日本北阿尔卑斯最高点室堂与黑部大坝全套交通一票全含',
      },
    ],
  },
  'nankai-koyasan-pass': {
    passId: 'nankai-koyasan-pass',
    headline: '含高野山登山缆车、山上巴士 + 金刚峰寺/坛上伽蓝/灵宝馆 8 折门票券',
    estimatedBonusJpy: 1400,
    badgeText: '含登山缆车+世界遗产门票8折（值 ¥1,400+）',
    perks: [
      {
        name: '南海高野山登山缆车 & 南海林间巴士 2 日无限乘',
        kind: 'included_experience',
        estValueJpy: 1000,
        detail: '串联奥之院、坛上伽蓝、大门与宿坊区',
      },
      {
        name: '金刚峰寺 / 金堂 / 根本大塔 / 灵宝馆 20% 折扣 + 土产 9 折',
        kind: 'discount',
        estValueJpy: 500,
        detail: '随券附赠高野山核心寺院拜观折扣券',
      },
    ],
  },
  'arima-rokko-pass': {
    passId: 'arima-rokko-pass',
    headline: '含六甲有马空中缆车 + 有马「金之汤 / 银之汤」免费入浴券 1 张！',
    estimatedBonusJpy: 2600,
    badgeText: '含缆车+金汤/银汤免费泡汤（值 ¥2,600+）',
    perks: [
      {
        name: '有马温泉「金之汤」或「银之汤」免费入浴 1 次',
        kind: 'free_entry',
        estValueJpy: 800,
        detail: '直接使用套票内附泡汤券入馆，无需另买',
      },
      {
        name: '六甲登山缆车 + 六甲有马空中缆车（俯瞰神户夜景）',
        kind: 'included_experience',
        estValueJpy: 1800,
        detail: '一次串起日本三大名泉有马与千万美元六甲山夜景',
      },
    ],
  },
  'tobu-nikko-all-area': {
    passId: 'tobu-nikko-all-area',
    headline: '含中禅寺湖游船/明智平缆车优惠 + 日光江户村/东武世界广场门票折扣',
    estimatedBonusJpy: 1500,
    badgeText: '含日光山区巴士+景点/缆车折扣（值 ¥1,500+）',
    perks: [
      {
        name: '明智平缆车往返折扣 & 中禅寺湖游览船优惠',
        kind: 'discount',
        estValueJpy: 500,
        detail: '出示 4 日全区域通票享日光奥日光多家观光设施特惠',
      },
      {
        name: '日光江户村 / 东武世界广场 / 鬼怒川温泉合作商户折扣',
        kind: 'discount',
        estValueJpy: 1000,
        detail: '享门票立减及浅草/日光特产店 9 折起优惠',
      },
    ],
  },
  'tokyo-subway-ticket': {
    passId: 'tokyo-subway-ticket',
    headline: '凭「CHIKATOKU」出示地铁券，享东京都内 200+ 美术馆、展望台与餐厅专属折扣',
    estimatedBonusJpy: 600,
    badgeText: '附 CHIKATOKU 200+ 景点折扣',
    perks: [
      {
        name: '森美术馆 / 东京国立近代美术馆 / 上野动物园周边设施',
        kind: 'discount',
        estValueJpy: 300,
        detail: '购票时出示有效期内地铁通票即可享门票减免或赠礼',
      },
      {
        name: '东京铁塔 / 六本木 / 浅草合作餐饮与观光店铺',
        kind: 'discount',
        estValueJpy: 300,
        detail: '超过 200 家 CHIKATOKU 合作设施出示即享折扣或赠饮',
      },
    ],
  },
  'tokyo-metro-24h': {
    passId: 'tokyo-metro-24h',
    headline: '同样享有「CHIKATOKU」东京都内 200+ 美术馆、景点与餐饮折扣',
    estimatedBonusJpy: 500,
    badgeText: '附 CHIKATOKU 200+ 景点折扣',
    perks: [
      {
        name: 'CHIKATOKU 东京合作美术馆与展望台优惠',
        kind: 'discount',
        estValueJpy: 500,
        detail: '24 小时有效期内出示车票即享门票立减或礼品',
      },
    ],
  },
  'kyoto-subway-bus-1day': {
    passId: 'kyoto-subway-bus-1day',
    headline: '出示京都 1 日券享二条城、京都铁道博物馆、东映太秦映画村等 60+ 景点门票立减',
    estimatedBonusJpy: 500,
    badgeText: '附京都 60+ 景点门票优惠',
    perks: [
      {
        name: '二条城 / 京都铁道博物馆 / 京都塔 / 京都水族馆',
        kind: 'discount',
        estValueJpy: 500,
        detail: '购票出示当日 1 日券即享 ¥100–¥200 门票折扣',
      },
    ],
  },
  'enoden-noriorikun': {
    passId: 'enoden-noriorikun',
    headline: '凭江之电 1 日券享江之岛展望灯台、新江之岛水族馆、长谷寺周边 20+ 处优惠',
    estimatedBonusJpy: 400,
    badgeText: '附江之岛/镰仓 20+ 处折扣',
    perks: [
      {
        name: '新江之岛水族馆 / 江之岛岩屋 / 展望灯台 / 镰仓文学馆',
        kind: 'discount',
        estValueJpy: 400,
        detail: '沿线购票出示当日券立享门票优惠或饮品折扣',
      },
    ],
  },
  'jrw-setouchi': {
    passId: 'jrw-setouchi',
    headline: '一票包含宫岛渡轮 + 广岛↔松山超级喷射快艇/渡轮 + 冈山/尾道观光巴士！',
    estimatedBonusJpy: 4500,
    badgeText: '含濑户内海渡轮+宫岛航线（值 ¥4,500+）',
    perks: [
      {
        name: '广岛港 / 吴港 ↔ 松山观光港 濑户内海渡轮',
        kind: 'included_experience',
        estValueJpy: 4100,
        detail: '横跨濑户内海直达爱媛松山道后温泉，免买昂贵船票',
      },
      {
        name: 'JR 西日本宫岛渡轮（宫岛口↔严岛神社）',
        kind: 'included_experience',
        estValueJpy: 400,
        detail: '往返严岛神社海上大鸟居免费搭船（另付 ¥100 宫岛税）',
      },
    ],
  },
  'jr-all-shikoku': {
    passId: 'jr-all-shikoku',
    headline: '含高松↔小豆岛土庄港普通渡轮 + 四国 5 社私铁与琴电/伊予铁道',
    estimatedBonusJpy: 1400,
    badgeText: '含小豆岛渡轮+私铁电车（值 ¥1,400+）',
    perks: [
      {
        name: '小豆岛 Ferry（高松港↔土庄港普通渡轮）',
        kind: 'included_experience',
        estValueJpy: 1400,
        detail: '往返小豆岛橄榄公园与天使之路直接免船票',
      },
    ],
  },
  'visit-hiroshima-tourist-pass': {
    passId: 'visit-hiroshima-tourist-pass',
    headline: '含宫岛渡轮 + 广岛市电/观光巴士 + 缩景园/广岛城/和平资料馆折扣券',
    estimatedBonusJpy: 800,
    badgeText: '含宫岛渡轮+市内景点优惠（值 ¥800+）',
    perks: [
      {
        name: '宫岛松大汽船渡轮（宫岛口↔宫岛）',
        kind: 'included_experience',
        estValueJpy: 400,
        detail: '无限次往返严岛神社',
      },
      {
        name: '广岛城 / 缩景园 / 折纸鹤塔门票优惠',
        kind: 'discount',
        estValueJpy: 400,
        detail: '出示周游券享广岛核心景点门票立减',
      },
    ],
  },
  'keihan-sightseeing-pass': {
    passId: 'keihan-sightseeing-pass',
    headline: '串联伏见稻荷/清水寺/宇治，附带平等院、京都塔、宇治抹茶名店 20+ 优惠',
    estimatedBonusJpy: 400,
    badgeText: '附伏见/宇治/京都塔优惠',
    perks: [
      {
        name: '宇治平等院周边 / 伏见酒藏 / 京都塔 / 大阪水上巴士折扣',
        kind: 'discount',
        estValueJpy: 400,
        detail: '出示观光券即可享沿线多处寺院、博物馆与餐饮折扣',
      },
    ],
  },
};

export function getPassPerks(passId: string): PassPerksSummary | null {
  return PASS_PERKS_DB[passId] ?? null;
}

export function getCombinedPlanPerks(passIds: string[]): {
  totalBonusJpy: number;
  items: PassPerksSummary[];
} {
  const seen = new Set<string>();
  const items: PassPerksSummary[] = [];
  let totalBonusJpy = 0;
  for (const pid of passIds) {
    if (seen.has(pid)) continue;
    seen.add(pid);
    const perk = PASS_PERKS_DB[pid];
    if (perk) {
      items.push(perk);
      totalBonusJpy += perk.estimatedBonusJpy;
    }
  }
  return { totalBonusJpy, items };
}
