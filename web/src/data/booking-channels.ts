import type { PassItem } from '../types/pass';

export interface BookingLink {
  label: string;
  url: string;
  note: string;
}

export interface PassBookingGuide {
  /** 官方购票 / 线上预约直达入口 */
  officialLinks: BookingLink[];
  /** 指定席 / 观光列车预约要求 */
  seatPolicy: {
    level: 'required' | 'recommended' | 'none';
    badge: string;
    advanceWindow: string;
    detail: string;
  };
  /** 换票 / 刷卡形态实操指引 */
  pickupMethod: string;
  /** 该通票最容易踩坑的预约或乘车提醒 */
  actionTips: string[];
}

/**
 * 2026 官方购票与指定席预约直达指引（覆盖全站日本交通通票）
 */
export function getPassBookingGuide(pass: PassItem): PassBookingGuide {
  const id = pass.id;
  if (id === 'kansai-railway-pass-lite') {
    return {
      officialLinks: [{ label: '关西铁路卡原发行公告（PDF）', url: 'https://www.surutto.com/newsrelease/release/s250220.pdf',
        note: '该版销售截至 2026 年 3 月 31 日，使用截至 2026 年 5 月 31 日。' }],
      seatPolicy: { level: 'none', badge: '历史票种', advanceWindow: '该版已过期', detail: '未确认新版发售，暂不参与行程推荐。' },
      pickupMethod: '旧版已过使用期限。', actionTips: ['请确认运营商最新发行公告。'],
    };
  }

  if (id === 'wakayama-kishigawa-day' || id === 'okinawa-shuttle-two') {
    const bus = id === 'okinawa-shuttle-two';
    return {
      officialLinks: [{
        label: pass.issuer + ' · 使用条件和购票地点',
        url: bus ? 'https://www.okinawa-shuttle.co.jp/timetable/good-value/'
          : 'https://wakayama-dentetsu.co.jp/fare/one-day-pass/',
        note: pass.includedLines[0],
      }],
      seatPolicy: {
        level: 'none', badge: bus ? '仅限有空位时乘车' : '普通列车无需预约',
        advanceWindow: bus ? '乘车前购票' : '可提前购票',
        detail: bus ? '两次券不可预约座位，出发前请确认票面有效期和返程班次。' : '在选定日期内可多次出站。',
      },
      pickupMethod: bus ? '那霸机场旅游咨询处或全家便利店 JTB 终端购买，选全区间两次券。'
        : '和歌山站 9 号站台窗口、伊太祈曾站窗口或贵志站指定商店购买。',
      actionTips: [...pass.surchargeNotes, ...pass.exclusions],
    };
  }

  if (id === 'linimo-day' || id === 'nagoya-subway-24h') {
    const linimo = id === 'linimo-day';
    return {
      officialLinks: [{
        label: pass.issuer + ' · 车票价格与使用条件',
        url: linimo ? 'https://www.linimo.jp/use/2018020914391287.html'
          : 'https://www.kotsu.city.nagoya.jp/rp/ticket/TRP0000310.htm',
        note: pass.includedLines[0],
      }],
      seatPolicy: { level: 'none', badge: '无需预约座位', advanceWindow: '乘车时购买', detail: pass.validitySummary },
      pickupMethod: linimo ? '在 Linimo 各站售票机选择「おトクなきっぷ」，再选一日券。'
        : '在名古屋市营地铁站售票机购买，首次进闸开始计时。',
      actionTips: [...pass.surchargeNotes, ...pass.exclusions],
    };
  }

  if (id === 'sapporo-subway-day' || id === 'fukuoka-subway-day') {
    const sapporo = id === 'sapporo-subway-day';
    return {
      officialLinks: [{
        label: pass.issuer + ' · 票价与购票地点',
        url: sapporo ? 'https://www.city.sapporo.jp/st/s109/23564.html#ichinichi'
          : 'https://subway.city.fukuoka.lg.jp/eng/fare/one/',
        note: pass.includedLines[0],
      }],
      seatPolicy: { level: 'none', badge: '地铁无需预约', advanceWindow: '乘车当天购买', detail: pass.validitySummary },
      pickupMethod: '在市营地铁站自动售票机购买。',
      actionTips: [...pass.surchargeNotes, ...pass.exclusions],
    };
  }

  // 1. 全国版 JR Pass
  if (id === 'jr-pass-national') {
    return {
      officialLinks: [
        {
          label: 'JR Pass 官方直购与线上划座',
          url: 'https://www.japanrailpass-reservation.net/',
          note: '官网直购可在抵日前 30 天免费线上预约新干线指定席（含超大行李席）',
        },
        {
          label: 'JR Pass 规则与车站换票窗口查询',
          url: 'https://japanrailpass.net/cn/',
          note: '查询全国机场/大站兑换点营业时间与 Nozomi/Mizuho 追加券规则',
        },
      ],
      seatPolicy: {
        level: 'recommended',
        badge: '免费划指定席（旺季必约）',
        advanceWindow: '乘车日前 30 天 10:00（日本时间）开放',
        detail:
          '通过官网购买可直接在网站免费预约指定席；通过第三方平台（Klook/KKday）购买则需抵日换票后，在车站绿色指定席售票机扫描二维码划座。',
      },
      pickupMethod:
        '持短期滞在护照原件，在成田/羽田/关西机场或东京/京都/新大阪等 JR 绿色窗口兑换磁卡（支持自动检票机通行）。',
      actionTips: [
        '携带 160–250cm 大件行李乘东海道/山阳/九州新干线，必须提前免费预约「特大行李放置处附带座席」。',
        '默认可免费乘 Hikari / Sakura / Kodama；若要改搭最快的 Nozomi / Mizuho，需在乘车前另买专用追加券。',
      ],
    };
  }

  // 2. JR 东日本体系（含北陆拱形、南北海道、东京广域、N'EX、都区内）
  if (
    id === 'jr-tokyo-wide-pass' ||
    id === 'jr-east-pass-unified' ||
    id === 'hokuriku-arch-pass' ||
    id === 'jr-east-south-hokkaido' ||
    id === 'jr-tohoku-south-hokkaido' ||
    id === 'jr-nex-round-trip'
  ) {
    const specificTips: string[] = [];
    if (id === 'jr-tokyo-wide-pass') {
      specificTips.push(
        '【极易售罄】新宿↔河口湖「富士回游号（Fuji Excursion）」全车指定席，务必提前 30 天 10:00 在 JR-EAST Train Reservation 抢座！'
      );
      specificTips.push(
        '成田特快 N\'EX、轻井泽北陆新干线、越后汤泽 GALA 上越新干线、日光号均可在官网或绿色售票机免费划座。'
      );
    } else if (id === 'hokuriku-arch-pass') {
      specificTips.push(
        '覆盖成田特快 N\'EX、北陆新干线（东京↔敦贺）与特急雷鸟/HARUKA，全线建议提前线上划指定席，避免无座站票。'
      );
    } else if (id === 'jr-nex-round-trip') {
      specificTips.push(
        'N\'EX 全车指定席，抵达成田机场 B1 层 JR 东日本旅行服务中心或紫色/黑色护照售票机即可现场买票并选座，返程 14 天内可随时在市内车站划座。'
      );
    } else {
      specificTips.push(
        '东北/北海道新干线「隼号（Hayabusa）」与秋田新干线「小町号（Komachi）」为全车指定席，上车前必须免费划座！'
      );
    }

    return {
      officialLinks: [
        {
          label: 'JR-EAST Train Reservation（官方购票 & 划座）',
          url: 'https://www.eki-net.com/en/jreast-train-reservation/Top/Index',
          note: '支持未买票先绑定预约指定席，提前 30 天锁定富士回游/东北新干线/N\'EX',
        },
        {
          label: 'JR 东日本中文通票总览',
          url: 'https://www.jreast.co.jp/zh-CHS/multi/pass/',
          note: '查看机场/东京/新宿带护照扫描器的自助取票机位置，省去人工排长队',
        },
      ],
      seatPolicy: {
        level:
          id === 'jr-tokyo-wide-pass' ||
          id === 'jr-nex-round-trip' ||
          id === 'jr-east-south-hokkaido' ||
          id === 'jr-tohoku-south-hokkaido'
            ? 'required'
            : 'recommended',
        badge: '全车指定席列车多 · 强烈建议提前划座',
        advanceWindow: '乘车日前 1 个月 10:00（JST）开放',
        detail:
          '无论在官网还是第三方平台购买，均可在 JR-EAST Train Reservation 免费绑定预订指定席，取票时与通票一并打印。',
      },
      pickupMethod:
        '优先使用带「护照图标」的绿色指定席售票机自助扫描护照 + 取票码（约 2 分钟出票），比人工旅行服务中心快很多。',
      actionTips: specificTips,
    };
  }

  if (id === 'jr-tokunai-pass') {
    return {
      officialLinks: [
        {
          label: 'JR 东日本都区内通票说明',
          url: 'https://www.jreast.co.jp/zh-CHS/multi/pass/tokunai_pass.html',
          note: '无需护照限制，可在东京任意 JR 车站售票机直接购买或写入 Suica',
        },
      ],
      seatPolicy: {
        level: 'none',
        badge: '普通车自由乘坐 · 无需预约',
        advanceWindow: '当天随买随用',
        detail: '仅限东京都 23 区内 JR 普通/快速列车，直接刷卡或插票进站。',
      },
      pickupMethod: '东京任意 JR 车站绿色/黑色自动售票机现场购买（支持绑定到实体 Suica 卡内）。',
      actionTips: ['不包含舞滨（迪士尼，属千叶县）、横滨、镰仓及所有地铁私铁。'],
    };
  }

  if (id === 'jrw-kansai-mini') {
    return {
      officialLinks: [{
        label: 'JR 西日本 · 关西迷你周游券使用范围与兑换地点',
        url: 'https://www.westjr.co.jp/travel-information/en/tickets-passes/jrwest-rail-pass/kansaimini/',
        note: '购买前确认可用线路和兑换车站。',
      }],
      seatPolicy: { level: 'none', badge: '普通、快速及新快速', advanceWindow: '海外预购', detail: pass.surchargeNotes[0] },
      pickupMethod: '在海外指定旅行社购买兑换券，携带护照及兑换凭证至指定车站换票。',
      actionTips: [...pass.surchargeNotes, ...pass.exclusions],
    };
  }

  // 3. JR 西日本体系（含 WEST QR、关西广域、山阳山阴、HARUKA、濑户内等）
  if (id.startsWith('jrw-') || id === 'sanyo-sanin-northern-kyushu') {
    const isWestQr = id === 'jrw-west-qr-kansai-area';
    const isHaruka = id === 'jrw-haruka-one-way';
    return {
      officialLinks: [
        {
          label: 'JR 西日本官方线上预订（Online Train Reservation）',
          url: isWestQr ? 'https://www.westjr.co.jp/global/en/ticket/westqr/kansaiarea/'
            : isHaruka ? 'https://www.westjr.co.jp/travel-information/en/tickets-passes/oneway/haruka/'
            : 'https://www.westjr.co.jp/global/en/ticket/pass/',
          note: isHaruka ? '按目的地选择单程票，往返需分别购票。'
            : isWestQr ? '查看适用车站、扫码乘车和指定席预约方法。'
            : '请按通票适用范围核对列车、座席和取票方法。',
        },
        ...(isWestQr
          ? [
              {
                label: 'WEST QR 手机扫码乘车使用指南',
                url: 'https://www.westjr.co.jp/global/en/ticket/westqr/',
                note: '免排队换实体票，抵日后在手机激活二维码直接刷专用扫码闸机',
              },
            ]
          : []),
      ],
      seatPolicy: {
        level: 'recommended',
        badge: isWestQr
          ? '扫码乘车 · HARUKA 指定席可预约 2 次'
          : isHaruka
            ? '建议换票时顺手划 HARUKA 指定席'
            : '支持绿色售票机多次免费划指定席',
        advanceWindow: '乘车日前 30 天开放线上预约',
        detail: isWestQr
          ? '可通过 WEST QR 使用网站预约两次 HARUKA 普通车指定席。专用车厢满座时可乘自由席。'
          : isHaruka ? '适用 HARUKA 普通车指定席及自由席。前往奈良或神户需换乘 JR 在来线。'
          : '请在通票适用范围内选择列车，在官网或车站绿色售票机办理指定席预约。',
      },
      pickupMethod: isWestQr
        ? '无需线下换票！购买后在手机网页绑定账号，启用当日点击激活二维码直接过扫码闸机。'
        : '关西机场站 2 楼直接找白色/绿色「带护照扫描器」的自助售票机扫码取票，避开人工大长队。',
      actionTips: isHaruka ? ['请确认所购票种的目的地区域及换乘车站。', ...pass.exclusions]
        : isWestQr ? [...pass.surchargeNotes, ...pass.exclusions] : [
        id === 'jrw-kansai-wide' || id === 'jrw-kansai-hiroshima'
          ? '可直乘山阳新干线最快的 Nozomi / Mizuho（新大阪↔冈山/广岛），但注意京都↔新大阪段东海道新干线不可乘（请搭 JR 新快速 29 分钟）。'
          : '京都↔新大阪段新干线属 JR 东海运营，不在 JR 西日本通票内，跨城请改搭 JR 在来线新快速或特急雷鸟/HARUKA。',
        '部分 JR 西日本通票对绿色售票机自助划座次数有上限（如 6 次），超次后仍可到人工绿色窗口继续免费划座。',
      ],
    };
  }

  // 4. JR 东海体系（高山北陆、阿尔卑斯高山松本、伊势熊野、富士山静冈）
  if (id.startsWith('jrc-')) {
    const isAlpine = id === 'jrc-alpine-takayama-matsumoto';
    const isTakayama = id === 'jrc-takayama-hokuriku';
    return {
      officialLinks: [
        {
          label: 'JR 东海官方游客通票指南（Tourist Pass）',
          url: isTakayama ? 'https://touristpass.jp/en/takayama_hokuriku/' : 'https://touristpass.jp/zh-cn/',
          note: '查看 4 款 JR 东海周游券官方最新适用区间、兑换站与浓飞巴士预约规则',
        },
        ...(isTakayama
          ? [
              {
                label: '浓飞巴士（高山↔白川乡↔金泽）时刻与预约',
                url: 'https://www.nouhibus.co.jp/route_bus/shirakawago/',
                note: '白川乡热门班次为全车预约制，务必提前线上或窗口凭通票预约',
              },
            ]
          : []),
      ],
      seatPolicy: {
        level: isTakayama || isAlpine ? 'required' : 'recommended',
        badge: isTakayama
          ? '飞驒特急 + 白川乡巴士均建议/必须预约'
          : isAlpine
            ? '立山黑部登山时段建议提前规划'
            : '含指定席额度（可免费划座）',
        advanceWindow: 'JR 特急与白川乡高速巴士均提前 1 个月开放',
        detail:
          'JR 东海周游券一般需先通过海外授权平台（Klook/KKday/携程等）购买兑换证（MCO），抵日在名古屋/关西机场/富山/金泽等指定柜台换领实体票并划指定席。',
      },
      pickupMethod:
        '须在入境前于海外渠道购得兑换证（不支持日本国内临时现场买），抵日持护照在中部国际机场、名古屋站或京都/新大阪 JR 东海窗口换票。',
      actionTips: [
        isTakayama
          ? '高山↔白川乡↔金泽的浓飞/北铁巴士「预约制班次」必须提前订座，旺季现场排队极易无座；持本券可在窗口免费领预约巴士票。'
          : isAlpine
            ? '立山黑部仅在每年 4 月中旬–11 月底全线开山，换票后凭周游券到立山站或扇泽站售票处换领登山整理券。'
            : '注意 JR 东海全线周游券均【不包含】名古屋↔京都/东京的东海道新干线，请勿误乘！',
      ],
    };
  }

  // 5. JR 北海道体系
  if (id.startsWith('jr-hokkaido')) {
    return {
      officialLinks: [
        {
          label: 'JR 北海道中文通票官网',
          url: 'https://www.jrhokkaido.co.jp/global/chinese/ticket/railpass/index.html',
          note: '查询新千岁机场/札幌站外籍旅客服务处营业时间与冬季临时列车',
        },
        {
          label: 'JR-EAST Train Reservation（同步支持 JR 北海道划座）',
          url: 'https://www.eki-net.com/en/jreast-train-reservation/Top/Index',
          note: '可提前 30 天免费预约特急北斗号（札幌↔登别↔函馆）等全车指定席列车',
        },
      ],
      seatPolicy: {
        level: 'required',
        badge: '北海道主要特急已全面改为全车指定席',
        advanceWindow: '乘车日前 30 天开放预约',
        detail:
          '2024 年起特急「北斗号」「大空号」「十胜号」「铃兰号」均改为全车指定席，持通票必须在车站售票机或官网免费划座后方可乘车。',
      },
      pickupMethod:
        '在新千岁机场 B1 层 JR 外籍旅客服务处（或带护照扫描器的指定席售票机）凭护照原件兑换，并一次性划好未来几天的特急座位。',
      actionTips: [
        '冬季（12–2 月）暴雪易致列车延误，出发前建议关注 JR 北海道实时运行状态，并预留富余时间前往新千岁机场。',
      ],
    };
  }

  // 6. JR 九州体系
  if (id.startsWith('jr-kyushu')) {
    return {
      officialLinks: [
        {
          label: 'JR 九州铁路周游券官方直购与划座',
          url: 'https://www.jrkyushu.co.jp/chinese/railpass/railpass.html',
          note: '官网直购后可在 JR 九州线上系统提前 30 天付费（¥1,000/次）抢约由布院之森等网红观光列车',
        },
      ],
      seatPolicy: {
        level: 'required',
        badge: '由布院之森 / 阿苏男孩全车指定席 · 极难抢',
        advanceWindow: '乘车日前 30 天 10:00（JST）准点开抢',
        detail:
          '普通九州新干线与特急可在抵日后于窗口/绿色售票机免费划座（北九州版限免费划座 6 次）；若想提前线上抢「由布院之森」「阿苏男孩」，需通过官网通道支付少量线上预约手续费。',
      },
      pickupMethod:
        '持护照与预约确认码在博多站、小仓站、熊本站、长崎站或鹿儿岛中央站 JR 九州专属柜台换领实体通票。',
      actionTips: [
        '【避坑】山阳新干线「博多↔小仓」段属 JR 西日本运营，JR 九州周游券不可乘新干线，请改搭 JR 九州特急「音速号 Sonic」（免费且约 45 分钟）。',
        '由布院之森若售罄，同路线普通特急「由布号（Yufu）」同样直达由布院且座位宽松很多。',
      ],
    };
  }

  // 7. JR 四国
  if (id === 'jr-all-shikoku') {
    return {
      officialLinks: [
        {
          label: '全四国铁路周游券官方指南',
          url: 'https://shikoku-railwaytrip.com/cn/pass-information/',
          note: '查询高松/松山/高知/德岛换票柜台及小豆岛渡轮衔接班次',
        },
      ],
      seatPolicy: {
        level: 'recommended',
        badge: '自由席免费乘 · 指定席需另购回数券',
        advanceWindow: '抵日换票时可一并加购指定席回数券',
        detail:
          '通票默认直接乘 JR 四国全部特急列车自由席（平常空位充足）；如要坐面包超人指定席或观光列车「伊予滩物语」，需另购指定席券。',
      },
      pickupMethod: '在高松、松山、德岛、高知站 Warp 柜台或关西机场指定柜台凭护照原件兑换。',
      actionTips: ['高松港↔小豆岛土庄港渡轮已含在券内（限普通渡轮，高速艇除外）。'],
    };
  }

  // 8. 东京双地铁 & 机场快线联票
  if (
    id === 'tokyo-subway-ticket' ||
    id === 'tokyo-metro-24h' ||
    id === 'toei-one-day-pass' ||
    id === 'keisei-skyliner-subway' ||
    id === 'keikyu-haneda-subway'
  ) {
    const isSkyliner = id === 'keisei-skyliner-subway';
    const isKeikyu = id === 'keikyu-haneda-subway';
    return {
      officialLinks: [
        ...(isSkyliner
          ? [
              {
                label: '京成电铁 Skyliner & 地铁联票官网',
                url: 'https://www.keisei.co.jp/keisei/tetudou/skyliner/cn/tickets/coupon.php',
                note: '线上预购后在成田机场京成柜台或 Skyliner 自助机刷二维码 1 分钟出票并选座',
              },
            ]
          : isKeikyu
            ? [
                {
                  label: '京急羽田机场 & 地铁联票官网',
                  url: 'https://www.haneda-tokyo-access.com/cn/ticket/discount/',
                  note: '在羽田机场第 3 航站楼京急旅游服务中心或自助机现场购票/兑换',
                },
              ]
            : [
                {
                  label: 'Tokyo Subway Ticket 官方购票指南',
                  url: 'https://www.tokyometro.jp/cn/ticket/travel/index.html',
                  note: '24/48/72 小时按首次过闸精确滚动计时，性价比极高',
                },
              ]),
      ],
      seatPolicy: {
        level: isSkyliner ? 'required' : 'none',
        badge: isSkyliner
          ? 'Skyliner 全车指定席（换票即选最近班次）'
          : '免预约 · 首次过闸开始倒计时',
        advanceWindow: isSkyliner ? '抵达成田机场现场选最近一班即可' : '随买随用',
        detail: isSkyliner
          ? 'Skyliner 约每 20 分钟一班，抵达机场后再换票划座最灵活，不怕航班延误。'
          : '东京 Metro 与都营地铁全线不需预约，从首次进站刷闸开始精确计算 24/48/72 小时。',
      },
      pickupMethod: isSkyliner
        ? '成田机场 T1/T2 地下京成电铁 Skyliner 自助机或柜台扫描订单 QR 码同时领取 Skyliner 车票与地铁券。'
        : '线上购得 QR 码后，在东京任意 Metro 车站黑色的「旅行者用售票机」扫码秒出实体磁卡，无需排人工窗口！',
      actionTips: [
        '【避坑】东京地铁券不包含 JR 山手线、百合海鸥号（台场）与私铁，规划地铁换乘时优先选 Metro / 都营线路即可零补差。',
      ],
    };
  }

  // 9. Greater Tokyo Pass
  if (id === 'greater-tokyo-pass') {
    return {
      officialLinks: [
        {
          label: 'Greater Tokyo Pass（大东京通票）官网',
          url: 'https://greater-tokyo-pass.jp/sch/',
          note: '查询 13 家关东私铁与地铁详细适用路线及支持电子票的购票方式',
        },
      ],
      seatPolicy: {
        level: 'none',
        badge: '私铁/地铁自由乘 · 付费特急另买座席券',
        advanceWindow: '随买随用（支持手机电子票/IC形态）',
        detail: '含关东 13 家私铁与地铁基本车资，若搭浪漫特快、Skyliner 或东武特急，只需另买特急券。',
      },
      pickupMethod: '支持线上直接购买电子版或在成田/羽田/新宿/浅草等合作私铁游客中心凭护照购领。',
      actionTips: ['不包含任何 JR 线路（如山手线、成田特快 N\'EX）；跑箱根/镰仓/川越/日光+市区地铁极划算。'],
    };
  }

  // 10. 小田急体系（箱根、镰仓、富士箱根）& 江之电 & 富士急
  if (
    id.startsWith('odakyu-') ||
    id === 'enoden-noriorikun' ||
    id === 'fujikyu-mt-fuji-pass'
  ) {
    const isOdakyu = id.startsWith('odakyu-');
    return {
      officialLinks: [
        isOdakyu
          ? {
              label: '小田急电铁官方周游券 & 电子票（EMot）',
              url: 'https://www.odakyu.jp/sc/passes/',
              note: '支持手机 EMot 电子周游券直刷二维码，也可在新宿站西口小田急游客中心购买实体票',
            }
          : id === 'fujikyu-mt-fuji-pass'
            ? {
                label: '富士山周游券（Mt. Fuji Pass）官网',
                url: 'https://bus.fujikyu.co.jp/mtpass/en/',
                note: '含富士急行电车、河口湖/山中湖周游巴士及天上山缆车、游览船',
              }
            : {
                label: '江之电 1 日乘车券（のりおりくん）官网',
                url: 'https://www.enoden.co.jp/tc/tourism/ticket/noriorikun/',
                note: '镰仓/藤泽/江之岛各站自动售票机现场 10 秒即买，支持手机电子票',
              },
        ...(isOdakyu
          ? [
              {
                label: '小田急「浪漫特快 Romancecar」展望席预约',
                url: 'https://www.web-odakyu.com/e-romancecar/?language=zh-cn',
                note: '周游券仅含基本乘车券，想坐舒适直达浪漫特快可在此另买特急券（提前 1 个月）',
              },
            ]
          : []),
      ],
      seatPolicy: {
        level: isOdakyu ? 'recommended' : 'none',
        badge: isOdakyu
          ? '普通急行免预约 · 搭浪漫特快建议提前订座'
          : '巴士/电车自由乘 · 无需预约',
        advanceWindow: isOdakyu ? '浪漫特快提前 30 天 10:00 开放选座' : '当天随买随用',
        detail: isOdakyu
          ? '持周游券坐普通急行往返新宿↔箱根汤本/藤泽完全免费；升级「浪漫特快」单程仅需另加约 ¥1,150–¥1,200 特急券，强烈推荐抢头尾全景展望席！'
          : '全线随到随乘，节假日江之电/河口湖周游巴士建议避开 10:00–12:00 最高峰。',
      },
      pickupMethod: isOdakyu
        ? '推荐通过小田急 EMot 电子票直接在手机激活使用（免排队）；实体票可在新宿站小田急自动售票机/旅游服务中心购买。'
        : '河口湖站/富士山站或江之电各站自动售票机现场购买或扫码兑换。',
      actionTips: [
        isOdakyu
          ? '箱根海贼船、大涌谷空中缆车、登山缆车与登山巴士全部一票包含，遇大风停航时凭周游券可免费改搭替代巴士。'
          : '江之电热门打卡点「镰仓高校前」拍照请注意交通秩序，建议早上 9 点前到达。',
      ],
    };
  }

  // 11. 东武铁道（日光、川越）
  if (id.startsWith('tobu-')) {
    const isNikko = id.includes('nikko');
    return {
      officialLinks: [
        {
          label: '东武铁道官方电子通票（TOBU Digital Ticket）',
          url: 'https://www.tobu.co.jp/cn/ticket/',
          note: '支持手机电子票直接购买与激活，浅草出发逛日光/川越最省钱',
        },
        ...(isNikko
          ? [
              {
                label: '东武特急 SPACIA X / Revaty 线上划座',
                url: 'https://www.tobu.co.jp/cn/express_info/purchase/',
                note: '周游券仅含普通车资，坐浅草直达东武日光旗舰特急 SPACIA X 需另买特急券',
              },
            ]
          : []),
      ],
      seatPolicy: {
        level: isNikko ? 'recommended' : 'none',
        badge: isNikko ? '强烈建议另购 SPACIA X 特急券（提前抢）' : '普通/急行免预约',
        advanceWindow: isNikko ? '乘车日前 1 个月 09:00（JST）开放' : '当天随买随用',
        detail: isNikko
          ? '周游券包含浅草↔下今市/日光基本往返与当地巴士；加购单程约 ¥1,650–¥1,940 特急券即可将单程从 2.5 小时缩至 1 小时 50 分钟！'
          : '池袋出发搭东武东上线急行约 30 分钟直达川越，无需预约。',
      },
      pickupMethod: '推荐直接在官网购买手机电子票；实体票可在浅草站 1 楼东武旅游服务中心或池袋站东武窗口领取。',
      actionTips: [
        isNikko
          ? '若要上中禅寺湖、华严瀑布或鬼怒川温泉，务必选「日光全区域 4 日券」，世界遗产 2 日券不含明智平以上山区巴士。'
          : '选「川越高级版」额外包含小江户巡回巴士，适合逛冰川神社与藏造老街。',
      ],
    };
  }

  // 12. 关东其他私铁（西武、东急、京王、百合海鸥、临海线、京急三崎）
  if (
    id.startsWith('seibu-') ||
    id.startsWith('tokyu-') ||
    id === 'keio-mt-takao-ticket' ||
    id === 'yurikamome-1day' ||
    id === 'rinkai-line-1day' ||
    id === 'keikyu-misaki-maguro'
  ) {
    const linkMap: Record<string, BookingLink> = {
      'seibu-': {
        label: '西武铁道中文通票官网',
        url: 'https://www.seiburailway.jp/railway/ticket/specialticket/',
        note: '池袋/西武新宿旅游信息中心凭护照购领或线上平台扫码兑换',
      },
      'tokyu-': {
        label: '东急电铁官方优惠车票',
        url: 'https://www.tokyu.co.jp/railway/ticket/value-ticket/',
        note: '涩谷/中目黑/横滨等各站自动售票机当天现买现用，或使用 Q SKIP 二维码电子票',
      },
      'keio-mt-takao-ticket': {
        label: '京王电铁高尾山优惠套票',
        url: 'https://www.keio.co.jp/train/ticket/profitable/#section6',
        note: '新宿站京王线自动售票机当天直购（含往返电车+登山缆车/吊椅）',
      },
      'yurikamome-1day': {
        label: '百合海鸥号 1 日券 / 24 小时券',
        url: 'https://www.yurikamome.co.jp/zh/ticket/digital-ticket.html',
        note: '新桥/丰洲等各站售票机现买，或在官网购 24 小时手机二维码电子票',
      },
      'rinkai-line-1day': {
        label: '临海线 1 日乘车券说明',
        url: 'https://www.twr.co.jp/cn/tabid/232/Default.aspx',
        note: '大崎/东京电讯/国际展示场等站售票机现场购买',
      },
      'keikyu-misaki-maguro': {
        label: '京急三崎鲔鱼套票（支持手机电子票）',
        url: 'https://www.keikyu.co.jp/visit/otoku/otoku_maguro/',
        note: '品川/横滨自动售票机或 newcal 手机电子票购买（含往返电车+巴士+金枪鱼料理+体验券）',
      },
    };
    const matchedKey = Object.keys(linkMap).find((k) => id.startsWith(k)) ?? 'tokyu-';
    return {
      officialLinks: [linkMap[matchedKey]],
      seatPolicy: {
        level: 'none',
        badge: '全线随到随乘 · 无需提前预约',
        advanceWindow: '出发当天购买即可',
        detail: '均为日游型短途私铁/单轨通票，直接进出站刷卡或扫码，无需预约座位。',
      },
      pickupMethod: '出发站自动售票机、游客服务中心或官方电子票网页购买（西武部分优惠券需出示非日本护照）。',
      actionTips: ['西武秩父/川越特急（Laview / Red Arrow）若想坐对号座，需另买约 ¥500–¥900 特急券；普通急行免费直达。'],
    };
  }

  // 13. 关西私铁与都市卡（关西铁路卡 Lite、近铁、京阪、阪急、阪神、南海、大阪周游卡、京都/大阪地铁）
  if (
    id === 'kintetsu-rail-pass' ||
    id === 'keihan-sightseeing-pass' ||
    id.startsWith('hankyu-') ||
    id.startsWith('nankai-') ||
    id === 'arima-rokko-pass' ||
    id === 'osaka-amazing-pass' ||
    id === 'osaka-metro-enjoy-eco' ||
    id.startsWith('kyoto-subway')
  ) {
    const isKintetsu = id === 'kintetsu-rail-pass';
    const isNankai = id.startsWith('nankai-');
    const isOsakaAmazing = id === 'osaka-amazing-pass';
    const urlByPass: BookingLink = isKintetsu
        ? {
            label: '近铁电车周游券 & 观光特急预约官网',
            url: 'https://www.kintetsu.co.jp/foreign/chinese-han/ticket/',
            note: '含大阪/奈良/京都/名古屋/伊势志摩近铁全线，特急「青之交响曲/火之鸟」另购特急券',
          }
        : isNankai
          ? {
              label: '南海电铁中文购票（含 Rapi:t / 高野山）',
              url: 'https://www.howto-osaka.com/cn/ticket/',
              note: '支持线上买电子 QR 票，关西机场直达难波最快 34 分钟',
            }
          : isOsakaAmazing
            ? {
                label: '大阪周游卡（Osaka Amazing Pass）电子票官网',
                url: 'https://osaka-amazing-pass.com/ch/',
                note: '2024 起全面升级为手机电子二维码票，一码刷地铁 + 约 40 个热门免费景点',
              }
            : id === 'keihan-sightseeing-pass'
              ? {
                  label: '京阪电车京都·大阪观光乘车券',
                  url: 'https://www.keihan.co.jp/travel/cn/tickets/special/',
                  note: '串联淀屋桥/伏见稻荷/清水五条/祇园四条/宇治，线上预购更优惠',
                }
              : id.startsWith('hankyu-') || id === 'arima-rokko-pass'
                ? {
                    label: '阪急 / 阪神 / 有马六甲官方通票页',
                    url: 'https://www.hankyu.co.jp/ticket/otoku/index.html',
                    note: '支持手机二维码电子票或梅田/京都河原町游客中心领取',
                  }
                : id === 'osaka-metro-enjoy-eco'
                  ? {
                      label: 'Osaka Metro Enjoy Eco Card 说明',
                      url: 'https://subway.osakametro.co.jp/cn/guide/page/enjoy-eco.php',
                      note: '大阪任意地铁站自动售票机现场购买（周末节假日仅 ¥620 超值）',
                    }
                  : {
                      label: '京都市交通局地铁/巴士 1 日券官网',
                      url: 'https://www2.city.kyoto.lg.jp/kotsu/webguide/sc/ticket/regular_1day_card_comm.html',
                      note: '京都站巴士综合案内所、各地铁站售票机现场购买（注意纯巴士 1 日券已停售，请买地铁+巴士版）',
                    };

    return {
      officialLinks: [urlByPass],
      seatPolicy: {
        level: id === 'nankai-rapit-ticket' ? 'required' : isKintetsu ? 'recommended' : 'none',
        badge:
          id === 'nankai-rapit-ticket'
            ? 'Rapi:t 全车指定席 · 扫码即选班次'
            : isKintetsu
              ? '普通/急行免预约 · 特急需另购特急券'
              : '免预约 · 刷码/插卡随乘',
        advanceWindow:
          id === 'nankai-rapit-ticket' || isKintetsu
            ? '乘车日前 1 个月开放线上选座'
            : '当天随买随用',
        detail: isKintetsu
          ? '大阪↔奈良↔京都搭近铁急行仅 35–45 分钟且完全免费；若坐大阪↔名古屋/伊势志摩近铁特急（火之鸟 / Shimakaze），在官网另补特急券即可。'
          : isOsakaAmazing
            ? '部分热门项目（如道顿堀水上观光船、大阪城御座船）需当天尽早到码头扫码预约时段，免得售罄。'
            : '全线随到随乘，使用灵活。',
      },
      pickupMethod: isOsakaAmazing
        ? '全面电子化！直接在官网或授权平台购买后在手机激活二维码，刷闸机与景点入口即可。'
        : '大部分关西私铁卡已支持手机二维码直刷，或在关西机场、难波、梅田、京都河原町游客柜台扫码取票。',
      actionTips: [
        '关西私铁与 JR 站台往往不互通（例如京都站近铁与京阪分处不同区域），导航时请认准对应私铁入口。',
      ],
    };
  }

  // 14. 中部 / 广岛 / 九州 / 冲绳 巴士与地方私铁
  if (id === 'shoryudo-bus-pass') {
    return {
      officialLinks: [
        {
          label: '升龙道巴士周游券官网（名铁集团）',
          url: 'https://www.meitetsu.co.jp/chs/ticket-info/shoryudo.html',
          note: '含名古屋↔高山↔白川乡↔金泽高速巴士及中部机场电车/巴士',
        },
      ],
      seatPolicy: {
        level: 'required',
        badge: '白川乡 / 高山 / 金泽高速巴士必须提前划座',
        advanceWindow: '抵日换领实体票后立即在名铁巴士中心划好全程座位',
        detail:
          '升龙道各段高速巴士为全车指定席，凭周游券到名铁巴士中心 3 楼、高山浓飞巴士中心或金泽站北铁窗口免费换取具体班次座席票。',
      },
      pickupMethod: '线上购买兑换码后，在中部国际机场名铁站或名铁名古屋巴士中心 3 楼兑换。',
      actionTips: ['旺季（红叶季/冬季点灯）白川乡班次极其紧俏，落地第一件事就去巴士窗口一次性划好全部行程班次！'],
    };
  }

  if (id === 'kyushu-sunq-pass') {
    return {
      officialLinks: [
        {
          label: '九州 SUNQ Pass 官方指南',
          url: 'https://www.sunqpass.jp/sc/',
          note: '覆盖九州绝大部分高速巴士、市内公交与部分渡轮（支持手机电子票）',
        },
        {
          label: 'Highwaybus.com（九州高速巴士提前订座）',
          url: 'https://www.highwaybus.com/gp/inbound/index',
          note: '福冈↔由布院、黑川温泉、高千穗等预约制高速巴士可提前 1 个月线上锁座（选现场结算后持 SUNQ 核销）',
        },
      ],
      seatPolicy: {
        level: 'required',
        badge: '由布院 / 黑川温泉 / 高千穗高速巴士必约',
        advanceWindow: '乘车日前 1 个月开放网上订座',
        detail:
          '市内公交下车出示 SUNQ Pass 即可；跨城预约制高速巴士务必提前在 Highwaybus 锁座，上车前在博多/天神巴士总站出示 SUNQ Pass 免费出票。',
      },
      pickupMethod: '推荐通过官网合作平台直接买手机电子版，或在福冈机场国际线/博多巴士总站兑换实体票。',
      actionTips: ['黑川温泉与高千穗峡不通铁路，SUNQ Pass 是前往这两大绝景地的绝对神券。'],
    };
  }

  if (id === 'meitetsu-2day-free') {
    return {
      officialLinks: [
        {
          label: '名铁全线 2 日自由乘车券官网',
          url: 'https://www.meitetsu.co.jp/chs/ticket-info/index.html',
          note: '中部国际机场直达名古屋、犬山城、常滑陶瓷小道全含',
        },
      ],
      seatPolicy: {
        level: 'none',
        badge: '普通/特急一般车厢免预约',
        advanceWindow: '当天现场购买即可',
        detail: '乘全车特别车「μ-SKY」或特急特别车厢需另买 ¥450 μ-Ticket（售票机随买）。',
      },
      pickupMethod: '中部国际机场名铁站、名铁名古屋站或主要名铁车站窗口/售票机购买。',
      actionTips: ['包含 10:00–16:00 以外时段机场普通特急，搭机场快速 μ-SKY 仅加 ¥450 即可 28 分钟直达名古屋。'],
    };
  }

  if (id === 'visit-hiroshima-tourist-pass') {
    return {
      officialLinks: [
        {
          label: '广岛观光周游券（Visit Hiroshima Tourist Pass）',
          url: 'https://www.hiroshima-navi.or.jp/en/post/007036.html',
          note: '含广岛路面电车、宫岛松大汽船及广岛市内观光巴士（支持 MOBIRY 电子票）',
        },
      ],
      seatPolicy: {
        level: 'none',
        badge: '路面电车 / 渡轮随到随乘 · 无需预约',
        advanceWindow: '当天随时在手机购买激活',
        detail: '全线自由上下车，无需划座。',
      },
      pickupMethod: '可在广岛站游客中心购买，或通过 MOBIRY DAYS / Klook 等平台买电子票。',
      actionTips: ['【注意】宫岛渡轮需另付 ¥100 宫岛访问税（部分新票面已含，乘船前留意码头提示）。'],
    };
  }

  if (id === 'nishitetsu-dazaifu-yanagawa') {
    return {
      officialLinks: [
        {
          label: '西铁 太宰府·柳川观光套票官网',
          url: 'https://www.nishitetsu.jp/train/otoku/',
          note: '天神出发 1 日玩转太宰府天满宫 + 柳川游船，含往返电车与游船票',
        },
      ],
      seatPolicy: {
        level: 'none',
        badge: '电车与柳川游船随到随坐 · 无需预约',
        advanceWindow: '出发当天在西铁福冈（天神）站现买即可',
        detail: '直接搭乘西铁天神大牟田线特急/急行即可，无需预约。',
      },
      pickupMethod: '西铁福冈（天神）站游客中心现场购票，或在线预订电子凭证兑换。',
      actionTips: ['建议上午先去柳川乘游船吃蒸鳗鱼饭，下午回程顺路逛太宰府天满宫，路线最顺！'],
    };
  }

  // 15. 冲绳 Yui Rail 单轨电车
  return {
    officialLinks: [
      {
        label: '冲绳都市单轨电车（Yui Rail）官方票价',
        url: 'https://www.yui-rail.co.jp/en/',
        note: '24 小时 / 48 小时滚动作废，从那霸机场直达国际通、首里城',
      },
    ],
    seatPolicy: {
      level: 'none',
      badge: '随买随刷 · 无需预约',
      advanceWindow: '抵达那霸机场站自动售票机现场购买',
      detail: '从购买出票时刻起精确计算 24 / 48 小时，刷票面二维码过闸。',
    },
    pickupMethod: '那霸机场站等任意 Yui Rail 车站自动售票机直接购买二维码纸质票（也可直接刷信用卡/Suica 单次乘车）。',
    actionTips: ['单次票价 ¥250–¥400，24 小时内搭乘 4 次以上即回本；去美丽海水族馆需另乘冲绳高速巴士。'],
  };
}
