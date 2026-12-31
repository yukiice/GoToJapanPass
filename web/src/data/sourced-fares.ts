import { OSAKA_LINES, OSAKA_ZONES } from './osaka-zones';
// Per adult, one way. Keep the service, fare and source together so a new price
// cannot accidentally be attached to a faster route on a different operator.
interface FareDetails {
  supplement?: number;
  childJpy?: number;
  minutes?: number;
  reverseMinutes?: number;
  note?: string;
}

export interface SourcedFare extends FareDetails {
  origin: string;
  checkedAt: string;
  jpy: number;
  modeLabel: string;
  url: string;
  corridors: string;
}

export const SOURCED_FARES: Record<string, SourcedFare> = {};
const fareBatch = (checkedAt: string) => (url: string, corridors: string, modeLabel: string, fares: Record<string, number>, details: FareDetails = {}) => {
  for (const [pair, jpy] of Object.entries(fares)) {
    const key = pair.split('|').sort().join('|');
    if (SOURCED_FARES[key]) throw new Error('Duplicate fare ' + key);
    SOURCED_FARES[key] = {
      url, corridors, modeLabel, jpy, origin: pair.split('|')[0], checkedAt, ...details,
    };
  }
};

const add = fareBatch('2026-12-26');
const meitetsu = 'https://www.meitetsu.co.jp/eng/airport-access/';
const airport = 'private-meitetsu private-meitetsu-detail';
add(meitetsu, airport, '名铁特急普通车', { 'ngo|nagoya': 980, 'ngo|gifu': 1510 });
add(meitetsu, airport, '名铁特急普通车（金山站）', { 'ngo|kanayama-atsuta': 910 });
add(meitetsu, airport, '名铁准急普通车', { 'ngo|inuyama': 1510 });
add(meitetsu, airport, '名铁普通车（神宫前换乘）', { 'ngo|toyohashi': 1840, 'ngo|okazaki': 1400 });
add('https://www.city.asahikawa.hokkaido.jp/asahiyamazoo/generalinformation/d053767.html',
  'bus-asahiyama-zoo', '旭川电气轨道 41 / 47 路', { 'asahikawa|asahiyama-zoo': 670 },
  { minutes: 40, note: '从旭川站前 6 号站台乘车，巴士需另付费。' });

// Through-service fares include both the base fare and the express ticket.
const tobu = 'https://www.tobu.co.jp/pdf/transit_fare/spacia_JR.pdf';
const through = 'jr-nikko-through tobu-nikko-through';
for (const [origin, tochigi, imaichi, terminus] of [
  ['shinjuku', 3100, 4060, 4140], ['ikebukuro', 2970, 3930, 4010],
  ['urawa', 2680, 3640, 3720], ['omiya', 2590, 3550, 3630],
] as const) {
  add(tobu, through, 'JR・东武直通特急', {
    [origin + '|tochigi']: tochigi, [origin + '|shimo-imaichi']: imaichi, [origin + '|nikko']: terminus,
  });
  add(tobu, through + ' private-tobu-kinugawa', 'JR・东武鬼怒川直通特急', { [origin + '|kinugawa']: terminus });
}

const north = 'https://www.jrhokkaido.co.jp/global/english/ticket/regular/index.html';
const southLine = 'jr-hokkaido-south jr-hokkaido-noboribetsu';
add(north, southLine + ' jr-hokkaido-furano', 'JR 快速 Airport 自由席', {
  'cts|sapporo': 1230, 'cts|otaru': 2040, 'otaru|sapporo': 800,
});
add(north, southLine, 'JR 特急北斗', {
  'sapporo|hakodate': 9770, 'sapporo|toya': 6690, 'sapporo|noboribetsu': 4890,
  'sapporo|shiraoi': 3920, 'hakodate|noboribetsu': 7790,
});
add(north, 'jr-hokkaido-east', 'JR 特急大空', {
  'sapporo|tomamu': 5880, 'sapporo|obihiro': 8120, 'sapporo|kushiro': 10320,
});
add(north, 'jr-hokkaido-furano', 'JR 特急紫丁香', { 'sapporo|asahikawa': 5440 });
add(north, 'jr-hokkaido-furano', 'JR 富良野线普通车', { 'asahikawa|biei': 680, 'asahikawa|furano': 1380 });
add(north, 'jr-hokkaido-furano', '富良野薰衣草特急（仅夏季）', { 'sapporo|furano': 5440 });
add(north, 'jr-hokkaido-furano jr-hokkaido-north', 'JR 特急鄂霍次克', {
  'sapporo|kamikawa': 7130, 'sapporo|abashiri': 10870,
});
add(north, 'jr-hokkaido-furano jr-hokkaido-north', 'JR 特急宗谷', { 'sapporo|wakkanai': 14420 });
add(north, 'jr-hokkaido-north', 'JR 特急佐吕别', { 'asahikawa|wakkanai': 9220 });
add(north, 'shink-hokkaido shink-tohoku-south shink-tohoku-mid shink-tohoku-north', '北海道・东北新干线', {
  'shin-hakodate|shin-aomori': 8050, 'shin-hakodate|sendai': 18280, 'shin-hakodate|tokyo': 23760,
  'shin-aomori|morioka': 6250, 'morioka|sendai': 6790, 'sendai|tokyo': 11410,
});

// Each row lists the zones to all preceding stations, in the order shown.
// In Sapporo the circled 2 and 2 have the same subway-only fare.
function zoneTable(
  url: string, corridor: string, label: string, prices: number[], rows: [string, number[]][],
  childPrices = prices.map(fare => Math.ceil(fare / 20) * 10),
) {
  rows.forEach(([id, zones], i) => {
    if (zones.length !== i) throw new Error('Incomplete fare row ' + id);
    zones.forEach((zone, j) => {
      const fare = prices[zone - 1];
      if (!fare || !childPrices[zone - 1]) throw new Error('Invalid zone for ' + id);
      add(url, corridor, label, { [rows[j][0] + '|' + id]: fare }, { childJpy: childPrices[zone - 1] });
    });
  });
}

zoneTable('https://www.city.sapporo.jp/documents/23572/kusuuhyuo20191001.pdf',
  'subway-sapporo', '札幌市营地铁', [210, 250, 290, 330, 360, 380], [
    ['asabu', []],
    ['sapporo', [2]],
    ['odori-sapporo', [2, 1]],
    ['susukino', [2, 1, 1]],
    ['nakajima-koen', [2, 1, 1, 1]],
    ['miyanosawa', [4, 3, 3, 3, 3]],
    ['kotoni', [4, 2, 2, 2, 2, 1]],
    ['maruyama-koen', [3, 2, 1, 2, 2, 2, 1]],
    ['shin-sapporo', [5, 4, 4, 4, 4, 6, 5, 4]],
    ['fukuzumi', [4, 2, 2, 2, 3, 4, 4, 3, 5]],
  ]);

zoneTable('https://subway.city.fukuoka.lg.jp/fare/pdf/renrakuA4Side.pdf',
  'subway-fukuoka', '福冈市地铁', [210, 260, 300, 340, 360, 380], [
    ['tojinmachi', []],
    ['ohori-koen', [1]],
    ['tenjin', [1, 1]],
    ['nakasu-kawabata', [2, 1, 1]],
    ['gion-fukuoka', [2, 2, 1, 1]],
    ['hakata', [2, 2, 1, 1, 1]],
    ['fukuoka-airport', [3, 3, 2, 2, 2, 2]],
    ['tenjin-minami', [2, 2, 2, 2, 1, 1, 2]],
    ['yakuin', [3, 3, 2, 2, 2, 1, 2, 1]],
  ]);

const tama = 'https://wakayama-dentetsu.co.jp/fare/#normal';
add(tama, 'private-kishi-wakayama', '和歌山电铁贵志川线', { 'wakayama|kishi': 480 },
  { childJpy: 240, minutes: 32, note: '从和歌山站 9 号站台乘车。若中途出站游览，需分段购票。' });
add(tama, 'private-kishi-wakayama', '和歌山电铁贵志川线', { 'wakayama|idakiso': 370 },
  { childJpy: 190, minutes: 18 });
add(tama, 'private-kishi-wakayama', '和歌山电铁贵志川线', { 'idakiso|kishi': 370 },
  { childJpy: 190, minutes: 13 });
add('https://www.iyotetsu.co.jp/railbus/guide/dogo.html', 'tram-iyo-dogo',
  '伊予铁道市电 5 号线（现金）', { 'matsuyama|dogo-onsen': 250 },
  { childJpy: 130, minutes: 25, note: '在 JR 松山站前搭乘市电。交通 IC 卡成人单程 230 日元。' });
add('https://shikokukisen.com/uno-miyanoura/', 'ferry-uno-naoshima', '四国汽船普通渡轮',
  { 'uno-naoshima|naoshima-miyanoura': 370 },
  { childJpy: 190, minutes: 20, note: '往返宇野港与直岛宫浦港。深夜客船另计，携带自行车需另付费。' });
add('https://shikokukisen.com/takamatsu-miyanoura/', 'ferry-takamatsu-naoshima', '四国汽船普通渡轮',
  { 'takamatsu|naoshima-miyanoura': 680 },
  { childJpy: 340, minutes: 50, reverseMinutes: 60, note: '普通渡轮从高松港出发约 50 分钟，返程约 60 分钟。高速客船约 30 分钟，票价另计。' });
add('https://shikokukisen.com/miyanoura-ieura-inujima/', 'ferry-naoshima-teshima', '四国汽船高速客船',
  { 'naoshima-miyanoura|teshima': 820 },
  { childJpy: 410, minutes: 22, note: '船班配合美术馆开放日运行，闭馆时可能不停靠。仅收现金，不载自行车。' });
add('https://www.qkamura.or.jp/ohkuno/access/', 'ferry-okunoshima', '休暇村客船',
  { 'tadanoumi|okunoshima': 360 },
  { minutes: 15, note: '从忠海站步行约 7 分钟到码头，另计候船时间。岛上有前往休暇村的免费接驳车。' });
add('https://www.okinawa-shuttle.co.jp/timetable/', 'bus-okinawa-airport-shuttle', '冲绳机场接驳巴士（特急）',
  { 'oka|churaumi-aquarium': 2400 },
  { childJpy: 1200, minutes: 115, reverseMinutes: 118,
    note: '水族馆对应「纪念公园前」站。按特急班次估时，普通班次约需 3 小时。两次券不能预约，满座无法乘车。' });

// Ordinary fare query for each pair, with the city's published child fare by zone.
// https://www.kotsu.city.nagoya.jp/rp/subway/TRP0000172.htm
zoneTable('https://www.kotsu.city.nagoya.jp/rp/subway/price_list.html',
  'subway-nagoya', '名古屋市营地铁', [210, 240, 270, 310, 340], [
    ['nagoya', []],
    ['fushimi-nagoya', [1]],
    ['sakae', [1, 1]],
    ['higashiyama-koen', [3, 3, 2]],
    ['fujigaoka', [4, 4, 4, 2]],
    ['nagoya-port', [3, 3, 3, 5, 5]],
    ['kanayama-atsuta', [2, 2, 1, 3, 4, 2]],
    ['yabacho', [2, 1, 1, 2, 4, 3, 1]],
    ['nagoya-castle', [2, 1, 1, 3, 4, 3, 2, 1]],
    ['osu-kannon', [1, 1, 1, 3, 4, 3, 1, 1, 2]],
    ['kamimaezu', [2, 1, 1, 3, 4, 3, 1, 1, 1, 1]],
    ['hisaya-odori', [1, 1, 1, 2, 4, 3, 2, 1, 1, 1, 1]],
  ], [100, 120, 130, 150, 170]);

zoneTable('https://www.linimo.jp/use/2018020913465509.html',
  'private-linimo', 'Linimo 磁浮列车', [210, 280, 340, 400, 420], [
    ['fujigaoka', []],
    ['hanamizuki-dori', [1]],
    ['irigaike-koen', [2, 1]],
    ['nagakute-kosenjo', [2, 1, 1]],
    ['geidai-dori', [3, 2, 2, 1]],
    ['koen-nishi', [3, 3, 2, 2, 1]],
    ['ghibli-park', [4, 3, 3, 2, 2, 1]],
    ['toji-shiryokan-minami', [4, 4, 3, 3, 2, 1, 1]],
    ['yakusa', [5, 4, 4, 3, 3, 2, 1, 1]],
  ], [110, 140, 170, 200, 210]);

add('https://www.aonamiline.co.jp/train/an01-nagoya/an01-fare',
  'private-aonami', '青波线', { 'nagoya|legoland-japan': 360 },
  { childJpy: 180, minutes: 24, note: '前往乐高乐园或磁浮铁道馆，在金城埠头站下车。名古屋地铁券不适用。' });
add('https://www.hanagasa-bus-taisei.co.jp/base.html',
  'bus-ginzan', '花笠巴士 · 银山线', { 'oishida|ginzan-onsen': 1000 },
  { childJpy: 500, minutes: 36, note: '巴士需另付费，先到先上车。冬季可能延误，请预留换乘时间，提前核对末班车。' });
add('https://www.sankobus.jp/bus/rindo/jikoku/',
  'bus-sunq-north', '高速巴士 Rindo 号', { 'kumamoto|nagasaki': 4200 },
  { minutes: 245, note: '熊本站前至长崎站前，全车指定席，请提前预约。' });

// Nohi's fares effective 2026-12-01. A through ticket does not include a stopover.
const nohi = 'https://www.nouhibus.co.jp/route_bus/shirakawago/';
const stopover = '直通班次需预约。若在白川乡下车游览，请将白川乡加入行程，分段购票。';
const reserved = '请提前预约座位。冬季可能因积雪或封路延误。';
add(nohi, 'bus-shirakawago', '浓飞巴士 · 高山至白川乡', { 'takayama|shirakawago': 2900 },
  { minutes: 50, note: '部分班次需预约。冬季请预留候车和道路延误时间。' });
for (const [destination, corridor, name, fromVillage, through, minutes, fullMinutes] of [
  ['kanazawa', 'bus-hokutetsu-shirakawago', '金泽站西口', 2900, 4400, 75, 135],
  ['toyama', 'bus-toyama-shirakawago', '富山站', 2400, 3900, 80, 140],
  ['takaoka', 'bus-takaoka-shirakawago', '新高冈站南口', 2200, 3400, 85, 145],
] as const) {
  add(nohi, corridor, '高速巴士 · ' + name, { ['shirakawago|' + destination]: fromVillage },
    { minutes, note: reserved });
  add(nohi, 'bus-shirakawago ' + corridor, '高山直通巴士 · ' + name, { ['takayama|' + destination]: through },
    { minutes: fullMinutes, note: stopover });
}

const checked = fareBatch('2026-12-27');
const kyushu = 'https://www.jrkyushu.co.jp/railway/kaitei/pdf/20241129_fare_revision.pdf';
const northKyushu = 'jrk-fukuoka-wide jrk-northern';
checked(kyushu + '#page=8', northKyushu, 'JR 由布院之森指定席', { 'hakata|yufuin': 6130 },
  { minutes: 134, childJpy: 3060, note: '含由布院之森列车的指定席加价。这班车全车指定席，需提前订座。' });
checked(kyushu + '#page=8', northKyushu + ' shink-nishikyushu', '接力海鸥号 + 西九州新干线指定席',
  { 'hakata|nagasaki': 6490 }, { minutes: 87, childJpy: 3240, note: '在武雄温泉站换乘，通常期指定席合计。' });
checked(kyushu + '#page=8', northKyushu, 'JR 特急音速号指定席',
  { 'hakata|beppu': 6910, 'hakata|oita': 6910 }, { childJpy: 3450 });
checked(kyushu + '#page=8', northKyushu, 'JR 特急海鸥接力号指定席',
  { 'hakata|saga': 2830, 'hakata|takeo-onsen': 3660 });
checked(kyushu + '#page=8', northKyushu + ' shink-nishikyushu', '接力海鸥号 + 西九州新干线指定席',
  { 'hakata|shin-omura': 5160, 'hakata|isahaya': 5600 });
checked(kyushu + '#page=8', northKyushu, 'JR 特急豪斯登堡号指定席', { 'hakata|huis-ten-bosch': 4750 });
checked(kyushu + '#page=8', northKyushu, 'JR 特急绿号指定席', { 'hakata|sasebo': 4750 });
checked(kyushu + '#page=8', northKyushu, 'JR 特急由布号指定席', { 'hakata|hita': 3660, 'hakata|bungo-mori': 4750 });
checked(kyushu + '#page=9', 'jrk-hohi-aso', 'JR 丰肥本线普通车', { 'aso|kumamoto': 1300 },
  { minutes: 78, reverseMinutes: 82, childJpy: 650, note: '通常在肥后大津换乘。乘坐九州横断特急或阿苏男孩号须另购特急券。' });
checked(kyushu + '#page=9', 'jrk-hohi-aso', 'JR 丰肥本线普通车', { 'kumamoto|higo-ozu': 560 });
checked(kyushu + '#page=9', 'jrk-hohi-aso', 'JR 九州横断特急指定席', { 'kumamoto|oita': 6070 });
checked(kyushu + '#page=10', 'jrk-hohi-aso', 'JR 九州横断特急指定席',
  { 'oita|aso': 4150 }, { minutes: 117, childJpy: 2070 });
checked('https://kamenoibus.com/scheduled/sankakuunchin20261017.pdf#page=19',
  'bus-sunq-north', '龟之井巴士 36 路', { 'yufuin|beppu': 1100 },
  { minutes: 50, childJpy: 550, note: '由布院站前巴士中心与别府站西口之间的普通巴士。JR 九州铁路周游券不含此段。' });
checked('https://setonaikaikisen.co.jp/kouro/cruise/', 'ferry-hiroshima-matsuyama', '濑户内海汽船普通渡轮',
  { 'hiroshima-port|matsuyama-port': 6000 },
  { childJpy: 3000, minutes: 160, note: '按不带车登船计算。港口往返市区的交通另计，高速船票价不同。请提前至少 20 分钟到窗口购票。' });
checked('https://jr-miyajimaferry.co.jp/fare/', 'ferry-miyajima', 'JR 西日本宫岛渡轮',
  { 'miyajimaguchi|miyajima': 200 },
  { minutes: 10, childJpy: 100, note: '船票未含宫岛访问税。一般游客入岛时每人另付 100 日元，持通票也需支付，离岛不收。' });

// Suggested departures shown only after the destination search is confirmed.
export const ACCESS_ORIGINS: Record<string, string[]> = {
  'minoo-kayano': ['esaka'],
  'senri-chuo': ['esaka', 'osaka', 'shin-osaka'],
  banpaku: ['senri-chuo', 'osaka', 'shin-osaka'],
  ohara: ['kyoto', 'demachiyanagi', 'yase-hieizan'],
  kibune: ['demachiyanagi', 'kyoto'],
  kurama: ['demachiyanagi', 'kyoto'],
  'yase-hieizan': ['demachiyanagi', 'kyoto'],
  'yunokawa-onsen': ['hakodate'],
  'hakodate-bay': ['hakodate'],
  'mt-hakodate': ['hakodate'],
  'jozankei-onsen': ['sapporo'],
  'lake-shikotsu': ['chitose'],
  'shirogane-blue-pond': ['biei'],
  'sounkyo-onsen': ['kamikawa'],
  'lake-akan': ['kushiro'],
  'tokachigawa-onsen': ['obihiro'],
  'utoro-onsen': ['shiretoko-shari'],
  'sendai-jo': ['sendai'],
  'akiu-onsen': ['sendai'],
  'zao-onsen': ['yamagata'],
  'zao-fox-village': ['shiroishi-zao'],
  'nyuto-onsen': ['tazawako'],
  'oirase-keiryu': ['shin-aomori'],
  'lake-towada': ['hachinohe'],
  'hakkoda-ropeway': ['shin-aomori'],
  'hirosaki-castle': ['hirosaki'],
  'tazawa-lake-shore': ['tazawako'],
  'ouchi-juku': ['aizu-wakamatsu'],
  'matsushima-kaigan': ['sendai'],
  'kakunodate-bukeyashiki': ['kakunodate'],
  'osorezan': ['ominato'],
  'kenrokuen': ['kanazawa'],
  'higashi-chaya': ['kanazawa'],
  'omicho-market': ['kanazawa'],
  'eiheiji': ['fukui'],
  'tojinbo': ['awara-onsen'],
  'fukui-dinosaur': ['fukui'],
  'himi': ['takaoka'],
  'unazuki-onsen': ['kurobe-unazuki'],
  'nozawa-onsen': ['iiyama'],
  'shiga-kogen': ['nagano'],
  'togakushi': ['nagano'],
  'azumino': ['hotaka'],
  'karuizawa-kyu': ['karuizawa'],
  'hoshino-area': ['naka-karuizawa'],
  'mt-omuro': ['izu-kogen'],
  'shuzenji-onsen': ['shuzenji'],
  'miho-no-matsubara': ['shimizu'],
  'sumatakyo': ['kanaya'],
  'ise-jingu-naiku': ['ise'],
  'okage-yokocho': ['ise'],
  'momochihama': ['tojinmachi'],
  'futsukaichi-onsen': ['futsukaichi'],
  'tottori-sakyu': ['tottori'],
  'izumo-taisha-mae': ['izumo'],
  'kurashiki-bikan': ['kurashiki'],
  'tomonoura': ['fukuyama'],
  'chichibugahama': ['takuma-chichibu'],
  'marugame': ['takamatsu'],
  'iya-vine-bridge': ['oboke'],
  'hirome-market': ['kochi'],
  'american-village': ['asahibashi'],
  'manzamo': ['asahibashi'],
  'senagajima': ['akamine'],
  'naminoue-shrine': ['asahibashi'],
  'lake-toya-onsen': ['toya'],
  'kouri-island': ['churaumi-aquarium'],
  'sakurajima': ['kagoshima'],
  'ginzan-onsen': ['tokyo', 'sendai', 'oishida'],
  'hiroshima-port': ['hiroshima', 'matsuyama-port'],
  'matsuyama-port': ['hiroshima-port'],
  matsuyama: ['hiroshima', 'matsuyama-port'],
  'miyajima': ['hiroshima', 'miyajimaguchi'],
  'yufuin': ['hakata', 'beppu'],
  'aso': ['kumamoto', 'beppu'],
  'inuyama': ['nagoya'],
  'wakura-onsen': ['kanazawa'],
  'himeji': ['osaka', 'kyoto'],
  'kinosaki': ['kyoto'],
  'kurashiki': ['okayama', 'shin-osaka'],
  'legoland-japan': ['nagoya'],
  'ghibli-park': ['nagoya', 'fujigaoka'],
  'geidai-dori': ['fujigaoka'],
  'nagoya-castle': ['nagoya'],
  'nagoya-port': ['nagoya'],
  'higashiyama-koen': ['nagoya'],
  shirakawago: ['takayama', 'kanazawa'],
  'asahiyama-zoo': ['sapporo', 'asahikawa'],
  'naoshima-miyanoura': ['uno-naoshima', 'takamatsu'],
  teshima: ['naoshima-miyanoura'],
  okunoshima: ['tadanoumi'],
  'churaumi-aquarium': ['oka'],
  kishi: ['wakayama'],
  idakiso: ['wakayama'],
  'dogo-onsen': ['matsuyama'],
  miyanosawa: ['sapporo'],
  'maruyama-koen': ['sapporo'],
  'ohori-koen': ['hakata', 'fukuoka-airport'],
};

checked('https://www.odakyu.jp/romancecar/charges/', 'private-odakyu-odawara', '小田急浪漫特快',
  { 'shinjuku|hakone-yumoto': 2470 }, { supplement: 1200, minutes: 85, note: '普通票 1,270 日元，另含纸质特急券 1,200 日元。网上无票特急券为 1,150 日元。' });
checked('https://www.tobu.co.jp/railway/special_express/transit_fare/spacia/', 'private-tobu-nikko', '东武特急 Kegon',
  { 'asakusa|nikko': 3050 }, { supplement: 1650, minutes: 110, note: '普通票 1,400 日元，按通常期特急费 1,650 日元计算。淡季 1,450，旺季 1,850。SPACIA X 另计。' });
checked('https://www.alpen-route.com/access_new/fare/person/', 'ropeway-alpine', '立山黑部阿尔卑斯线',
  { 'toyama|shinano-omachi': 14360 }, { childJpy: 7190, minutes: 360, note: '电铁富山至信浓大町，按 2026 年 4 月 15 日起运价。冬季封山，须先查开放日。' });
checked('https://www.nankai.co.jp/traffic/express/rapit.html', 'private-nankai-airport', '南海 Rapi:t 特急',
  { 'kix|namba': 1670 }, { minutes: 38, supplement: 700, note: '单买按普通票 970 日元加标准座 700 日元计算。车内购买另加收费用。' });

checked('https://yanbaru-expressbus.com/santosen/', 'access-kouri-island', '山原急行机场线转三岛线',
  { 'churaumi-aquarium|kouri-island': 850 }, { minutes: 60, reverseMinutes: 45, childJpy: 430, note: '纪念公园前乘机场线（450 日元），在今归仁村役场换三岛线至古宇利岛之站（400 日元）。去程示例 08:45–09:45，回程示例 14:30–15:15。请先查换乘时刻。' });

// Osaka Metro ordinary cash fare. Yumeshima has its own surcharge table.
// https://subway.osakametro.co.jp/guide/fare/fare/price.php
// https://subway.osakametro.co.jp/guide/fare/various_fares/kasan/kasan_unchin.php
const metroFare = fareBatch('2026-12-27');
const metroLines = [...OSAKA_LINES, 'osaka-yumeshima'].join(' ');
const metroChart = 'https://subway.osakametro.co.jp/guide/libray/kusuuhyou/kusuuhyou20261001.pdf';
OSAKA_ZONES.forEach(([id, zones], row) => {
  if (zones.length !== row || /[^0-5]/.test(zones)) throw new Error('Invalid Osaka zone row ' + id);
  for (let col = 0; col < row; col++) {
    const other = OSAKA_ZONES[col][0];
    const zone = Number(zones[col]);
    if (!zone) continue; // Same interchange (Shinsaibashi and Yotsubashi).
    const bay = id === 'yumeshima' || other === 'yumeshima';
    const fare = [0, 190, 240, 290, 340, 390][zone] + (bay ? 90 : 0);
    const key = [other, id].sort().join('|');
    const minutes = key === 'namba|osaka' ? 8 : key === 'namba|shin-osaka' ? 16 : undefined;
    metroFare(metroChart, metroLines, '大阪地铁', { [key]: fare }, {
      minutes, childJpy: Math.ceil(fare / 20) * 10,
      note: [bay && '票价已含梦洲段加算运费。', (id === 'osaka' || other === 'osaka') &&
        '大阪站需步行至梅田、东梅田或西梅田换乘，另留换乘时间。'].filter(Boolean).join(''),
    });
  }
});
