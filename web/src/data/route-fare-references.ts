import type { SourcedFare } from './sourced-fares';

// Cash fares from route searches. These are examples for a particular train
// and seat class. Keep them separate from operators' own published tables.
export const ROUTE_FARE_REFERENCES: Record<string, SourcedFare> = {};

interface SearchOptions {
  via?: string;
  bus?: boolean;
  express?: boolean;
  shinkansen?: boolean;
  reserved?: boolean;
  hour?: string;
  note?: string;
  childJpy?: number;
}

function route(pair: string, from: string, to: string, corridors: string, modeLabel: string,
  jpy: number, minutes: number, options: SearchOptions = {}) {
  const ids = pair.split('|');
  const key = [...ids].sort().join('|');
  if (ROUTE_FARE_REFERENCES[key]) throw new Error('Duplicate route fare ' + key);
  // Use the travel date selected on the lookup site.
  const query = new URLSearchParams({
    from, to, type: '1', hh: options.hour ?? '10', mm: '00', m1: '0', m2: '0',
    ticket: 'normal', al: '0', shin: options.shinkansen ? '1' : '0', ex: options.express ? '1' : '0',
    hb: '0', lb: options.bus ? '1' : '0', sr: '0', expkind: options.reserved ? '2' : '1',
  });
  if (options.via) query.set('via', options.via);
  ROUTE_FARE_REFERENCES[key] = {
    jpy, minutes, corridors, modeLabel, origin: ids[0], checkedAt: '2026-12-27',
    url: 'https://transit.yahoo.co.jp/search/result?' + query, childJpy: options.childJpy,
    note: options.note,
  };
}

const reserved = { express: true, reserved: true, note: '按通常期普通车指定席试算，实际价格随乘车日变化。' };
route('nagoya|inuyama', '名鉄名古屋', '犬山', 'private-meitetsu', '名铁犬山线急行普通车', 630, 33);
route('shinjuku|azabudai', '新宿', '神谷町', 'metro-marunouchi-west metro-hibiya',
  '丸之内线 + 日比谷线', 210, 15, { via: '霞ケ関(東京都)', note: '在霞关站内换乘，按一张地铁票计费。' });
route('azabudai|tsukiji', '神谷町', '築地', 'metro-hibiya', '东京 Metro 日比谷线', 180, 10);
route('tsukiji|asakusa', '築地', '浅草', 'metro-hibiya metro-ginza-east',
  '日比谷线 + 银座线', 210, 18, { via: '上野', note: '在上野换乘银座线。' });
route('asakusa|oshiage', '浅草', '押上', 'toei-tokyo-detail', '都营浅草线', 180, 3);
route('oshiage|shibuya', '押上', '渋谷', 'metro-hanzomon', '东京 Metro 半藏门线', 260, 31);
route('shibuya|roppongi', '渋谷', '六本木', 'metro-hanzomon metro-toei-core',
  '半藏门线 + 都营大江户线', 290, 7, { via: '青山一丁目', note: '在青山一丁目换乘，按两社联络票计费。仅限东京 Metro 的券无法覆盖全程。' });
route('roppongi|shinjuku', '六本木', '新宿', 'toei-tokyo-detail', '都营大江户线', 220, 9);
route('tokyo|maihama', '東京', '舞浜', 'jr-keiyo-maihama', 'JR 京叶线', 260, 16);
route('shinjuku|maihama', '新宿', '舞浜', 'jr-chuo-kanto jr-keiyo-maihama', 'JR 中央线 + 京叶线', 440, 30,
  { via: '東京', note: '东京站内换乘京叶线步行较远，请预留换乘时间。' });

// Show the non-express alternative separately so HARUKA savings are compared
// only with a normal reserved-seat ticket on the same train.
for (const [station, name, fare, minutes, local] of [
  ['tennoji', '天王寺', 2350, 32, 1060], ['osaka', '大阪', 2910, 45, 1180],
  ['shin-osaka', '新大阪', 3070, 50, 1340], ['kyoto', '京都', 3590, 78, 1860],
] as const) {
  const transfer = station === 'kyoto' || station === 'shin-osaka' ? '，在大阪换乘 JR 京都线' : '';
  route('kix|' + station, '関西空港', name, 'jrw-haruka', 'JR 特急 HARUKA 指定席', fare, minutes,
    { ...reserved, note: `省钱金额按通常期 HARUKA 指定席比较。也可搭关空快速${transfer}，普通车单程参考价 ${local.toLocaleString('en-US')} 日元。` });
}
route('kix|usj', '関西空港', 'ユニバーサルシティ', 'jrw-kansai-core jrw-yumesaki-usj',
  'JR 关空快速 + 梦咲线', 1180, 68, { via: '西九条', note: '在西九条换乘梦咲线。此路线不乘 HARUKA。' });
route('osaka|usj', '大阪', 'ユニバーサルシティ', 'jrw-yumesaki-usj', 'JR 环状线 + 梦咲线', 200, 14);
route('usj|kyoto', 'ユニバーサルシティ', '京都', 'jrw-yumesaki-usj jrw-kansai-core',
  'JR 梦咲线 + 环状线 + 京都线新快速', 840, 40, { via: '大阪', note: '经西九条、大阪换乘，部分班次可直达大阪。' });
route('kyoto|kinosaki', '京都', '城崎温泉', 'jrw-kinosaki-tango', 'JR 城崎号特急指定席', 5370, 144, reserved);
route('kinosaki|okayama', '城崎温泉', '岡山', 'jrw-kinosaki-tango jrw-bantan shink-sanyo-east',
  '滨风号特急 + 山阳新干线', 7560, 136,
  { via: '姫路', hour: '06', express: true, shinkansen: true, note: '经姬路换乘。按滨风号通常期指定席和光号自由席计，直通姬路的特急班次较少。' });
route('okayama|kurashiki', '岡山', '倉敷', 'jrw-okayama-kurashiki jrw-sanyo-local jrw-hakubi', 'JR 山阳本线普通车', 330, 17);
route('kurashiki|shin-osaka', '倉敷', '新大阪', 'jrw-okayama-kurashiki jrw-sanyo-local shink-sanyo-east',
  'JR 山阳本线 + 山阳新干线自由席', 5940, 64, { via: '岡山', shinkansen: true });
route('kurashiki|wakayama', '倉敷', '和歌山', 'jrw-okayama-kurashiki jrw-sanyo-local shink-sanyo-east jrw-wakayama-shirahama',
  'JR 山阳本线 + 山阳新干线 + 黑潮号', 9100, 125,
  { via: '新大阪', express: true, shinkansen: true, note: '在冈山、新大阪换乘，按樱花号自由席和黑潮号通常期指定席计。' });
route('shin-osaka|wakayama', '新大阪', '和歌山', 'jrw-wakayama-shirahama', 'JR 黑潮号特急指定席', 3030, 64, reserved);
route('wakayama|kix', '和歌山', '関西空港', 'jrw-wakayama-shirahama jrw-kansai-core',
  'JR 纪州路快速 + 关空快速', 880, 44, { via: '日根野', note: '在日根野换乘，留意关空快速的车厢方向。' });
route('osaka|himeji', '大阪', '姫路', 'jrw-kobe-himeji', 'JR 神户线新快速', 1460, 63);
route('kyoto|himeji', '京都', '姫路', 'jrw-kansai-core jrw-kobe-himeji', 'JR 京都线、神户线新快速', 2210, 92);
route('kanazawa|wakura-onsen', '金沢', '和倉温泉', 'jr-nanao-wakura', 'JR 能登篝火号特急自由席', 2370, 59, { express: true });
route('hiroshima|miyajimaguchi', '広島', '宮島口', 'jrw-sanyo-local', 'JR 山阳本线普通车', 420, 27);
route('hiroshima|hiroshima-port', '広島駅', '広島港', 'tram-hiroshima-port', '广岛电铁 5 号线', 240, 32,
  { note: '在广岛港（宇品）下车后步行前往码头。濑户内地区周游券不含这段市电。' });
route('matsuyama-port|matsuyama', '高浜(愛媛県)', '大手町(愛媛県)', 'iyo-takahama', '伊予铁道高滨线', 460, 18,
  { note: '松山观光港与高滨站之间需步行约 10 分钟，大手町站与 JR 松山站之间约 5 分钟。步行时间另计。' });
route('matsuyama|okayama', '松山(愛媛県)', '岡山', 'jrs-shikoku-north jrs-seto-ohashi-south jr-seto-ohashi',
  'JR 潮风号特急自由席', 6820, 170, { express: true });

route('sendai|oishida', '仙台', '大石田', 'jr-tohoku-senzan jr-ou-yamagata', 'JR 仙山线 + 奥羽本线普通车', 1790, 121,
  { via: '山形', note: '在山形站换乘普通车，若选山形新干线需另购特急券。' });
route('sendai|yamagata', '仙台', '山形', 'jr-tohoku-senzan', 'JR 仙山线普通车', 1230, 88);
route('yamagata|oishida', '山形', '大石田', 'jr-ou-yamagata', 'JR 奥羽本线普通车', 720, 51);
route('yamagata|morioka', '山形', '盛岡', 'jr-tohoku-senzan shink-tohoku-north',
  'JR 仙山线 + 东北新干线隼号', 8000, 121, { ...reserved, via: '仙台', shinkansen: true });
route('tokyo|oishida', '東京', '大石田', 'shink-tohoku-south shink-tohoku-mid shink-yamagata',
  '山形新干线翼号指定席', 12780, 172, { ...reserved, hour: '08', shinkansen: true });
route('beppu|aso', '別府(大分県)', '阿蘇', 'jrk-northern jrk-hohi-aso', 'JR 九州横断特急自由席', 4220, 140,
  { express: true, hour: '07', note: '直达班次较少。若选普通车，需在大分等站换乘，耗时和票价均不同。' });
route('hakata|kumamoto', '博多', '熊本', 'shink-kyushu-north', '九州新干线指定席', 5840, 38,
  { ...reserved, shinkansen: true });

// Searches checked on 2026-12-27 for travel on 2027-01-19. Train, seat
// and seasonal supplements vary. Keep the search links date-independent.
route('hiroshima|miyajima', '広島', '宮島口', 'jrw-sanyo-local ferry-miyajima', 'JR 山阳本线 + 宫岛渡轮', 620, 38,
  { note: '链接为广岛至宫岛口的铁路段，合计另含渡轮 200 日元。入岛税另付。' });
route('nrt|tokyo', '成田空港(鉄道)', '東京', 'jr-nex jr-nex-yokohama', 'JR 成田特快 N’EX', 3140, 59,
  { express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('nrt|shinagawa', '成田空港(鉄道)', '品川', 'jr-nex jr-nex-yokohama', 'JR 成田特快 N’EX', 3330, 68,
  { express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('nrt|shibuya', '成田空港(鉄道)', '渋谷', 'jr-nex jr-nex-yokohama', 'JR 成田特快 N’EX', 3330, 80,
  { express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('nrt|shinjuku', '成田空港(鉄道)', '新宿', 'jr-nex jr-nex-yokohama', 'JR 成田特快 N’EX', 3330, 85,
  { express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。', hour: '09' });
route('nrt|yokohama', '成田空港(鉄道)', '横浜', 'jr-nex jr-nex-yokohama', 'JR 成田特快 N’EX', 4480, 90,
  { express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。', hour: '11' });
route('nrt|ofuna', '成田空港(鉄道)', '大船', 'jr-nex jr-nex-yokohama', 'JR 成田特快 N’EX', 4810, 106,
  { express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。', hour: '09' });
route('nrt|ueno', '成田空港(鉄道)', '京成上野', 'private-keisei-skyliner', '京成 Skyliner', 2580, 50,
  { express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('nippori|nrt', '日暮里', '成田空港(鉄道)', 'private-keisei-skyliner', '京成 Skyliner', 2580, 52,
  { express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('hnd|shinagawa', '羽田空港第１・第２ターミナル(京急)', '品川', 'private-keikyu-haneda', '京急羽田线', 330, 21);
route('hamamatsucho|hnd', 'モノレール浜松町', '羽田空港第１ターミナル(東京モノレール・ＪＡＬ利用)', 'jr-tokyo-monorail', '东京单轨电车', 520, 21);
route('hnd|tokyo', '羽田空港第１ターミナル(東京モノレール・ＪＡＬ利用)', '東京', 'jr-tokyo-monorail jr-yamanote', '东京单轨电车 + JR（滨松町换乘）', 720, 33,
  { via: '浜松町' });
route('karuizawa|tokyo', '軽井沢', '東京', 'shink-hokuriku-east shink-joetsu-south shink-tohoku-south', '北陆新干线', 5930, 71,
  { shinkansen: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('echigo-yuzawa|tokyo', '越後湯沢', '東京', 'shink-joetsu-south shink-tohoku-south', '上越新干线', 6700, 73,
  { shinkansen: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('kawaguchiko|shinjuku', '新宿', '河口湖', 'private-fujikyu jr-chuo-kanto', '富士回游指定席', 4200, 116,
  { express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。', hour: '08' });
route('kawaguchiko|tokyo', '東京', '河口湖', 'private-fujikyu jr-chuo-kanto', 'JR 中央线 + 富士回游指定席', 4390, 137,
  { express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。', hour: '08' });
route('kamakura|shinjuku', '鎌倉', '新宿', 'jr-yokosuka-kamakura jr-tokaido-kanto jr-yamanote', 'JR 湘南新宿线', 1040, 58);
route('kamakura-kokomae|shinjuku', '鎌倉高校前', '新宿', 'private-enoden private-odakyu-enoshima private-odakyu-odawara', '小田急 + 江之电（藤泽换乘）', 870, 86,
  { via: '藤沢' });
route('shimoda|tokyo', '東京', '伊豆急下田', 'private-izukyu jr-tokaido-kanto', '踊子号特急', 6660, 159,
  { express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('kyoto|tokyo', '東京', '京都', 'shink-tokaido-chubu shink-tokaido-kanto', '东海道新干线指定席（希望号参考价）', 13970, 135,
  { shinkansen: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。全国 JR Pass 请改乘光号、回声号或樱花号等适用列车，乘希望号须另购追加券，未计入本方案。' });
route('osaka|tokyo', '東京', '大阪', 'jrw-kansai-core shink-tokaido-kyoto-osaka shink-tokaido-chubu shink-tokaido-kanto', '东海道新干线指定席（希望号参考价）', 14520, 168,
  { shinkansen: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。全国 JR Pass 请改乘光号、回声号或樱花号等适用列车，乘希望号须另购追加券，未计入本方案。' });
route('shin-osaka|tokyo', '東京', '新大阪', 'shink-tokaido-kyoto-osaka shink-tokaido-chubu shink-tokaido-kanto', '东海道新干线指定席（希望号参考价）', 14520, 150,
  { shinkansen: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。全国 JR Pass 请改乘光号、回声号或樱花号等适用列车，乘希望号须另购追加券，未计入本方案。' });
route('nagoya|tokyo', '東京', '名古屋', 'shink-tokaido-chubu shink-tokaido-kanto', '东海道新干线指定席（希望号参考价）', 11100, 99,
  { shinkansen: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。全国 JR Pass 请改乘光号、回声号或樱花号等适用列车，乘希望号须另购追加券，未计入本方案。' });
route('shin-aomori|tokyo', '新青森', '東京', 'shink-tohoku-north shink-tohoku-mid shink-tohoku-south', '东北新干线', 17910, 209,
  { shinkansen: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('kanazawa|tokyo', '金沢', '東京', 'shink-hokuriku-west shink-hokuriku-core shink-hokuriku-mid shink-hokuriku-east shink-joetsu-south shink-tohoku-south', '北陆新干线', 14400, 151,
  { shinkansen: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('kanazawa|karuizawa', '軽井沢', '金沢', 'shink-hokuriku-west shink-hokuriku-core shink-hokuriku-mid shink-hokuriku-east', '北陆新干线', 11560, 101,
  { shinkansen: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('kanazawa|kyoto', '京都', '金沢', 'shink-hokuriku-west shink-hokuriku-core jrw-thunderbird', '北陆新干线+雷鸟', 7520, 113,
  { shinkansen: true, express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('kanazawa|osaka', '大阪', '金沢', 'shink-hokuriku-west shink-hokuriku-core jrw-thunderbird', '北陆新干线+雷鸟', 9210, 167,
  { shinkansen: true, express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('nagoya|takayama', '高山', '名古屋', 'jrc-takayama', 'JR 特急飞驒', 5940, 149,
  { express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('kyoto|osaka', '京都', '大阪', 'jrw-kansai-core', 'JR 新快速', 580, 28);
route('nara|osaka', '大阪', '奈良', 'jrw-kansai-core', 'JR 大和路线', 840, 52);
route('kobe|osaka', '三ノ宮', '大阪', 'jrw-kobe-mini jrw-kobe-himeji', 'JR 神户线', 420, 22);
route('kinosaki|osaka', '大阪', '城崎温泉', 'jrw-kinosaki-tango jrw-kansai-core', 'JR 特急东方白鹳', 5940, 159,
  { express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('amanohashidate|kyoto', '京都', '天橋立', 'private-tango-rail jrw-kinosaki-tango', 'JR+丹后特急', 4800, 131,
  { express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('okayama|shin-osaka', '岡山', '新大阪', 'shink-sanyo-east', '山阳新干线樱花号指定席', 5940, 45,
  { shinkansen: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。' });
route('hiroshima|shin-osaka', '広島', '新大阪', 'shink-sanyo-mid shink-sanyo-east', '山阳新干线指定席（希望号参考价）', 10750, 85,
  { shinkansen: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。全国 JR Pass 请改乘光号、回声号或樱花号等适用列车，乘希望号须另购追加券，未计入本方案。' });
route('hiroshima|osaka', '広島', '大阪', 'shink-sanyo-mid shink-sanyo-east jrw-kansai-core', '山阳新干线指定席（希望号参考价）', 10750, 105,
  { shinkansen: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。全国 JR Pass 请改乘光号、回声号或樱花号等适用列车，乘希望号须另购追加券，未计入本方案。' });
route('nakafurano|sapporo', '札幌', '中富良野', 'jr-hokkaido-furano', 'JR 特急至旭川换富良野线', 6760, 166,
  { express: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。', hour: '08' });
route('hakata|kagoshima', '博多', '鹿児島中央', 'shink-kyushu-north shink-kyushu-south', '九州新干线樱花号指定席', 11750, 101,
  { shinkansen: true, reserved: true, note: '按选定班次和席别查得，票价随日期变化。', hour: '08' });

// Last-mile routes, including transfer and walking time where given.
route('hakodate|yunokawa-onsen', '函館駅前', '湯の川温泉', 'tram-hakodate', '函馆市电', 290, 31);
route('hakodate|hakodate-bay', '函館駅前', '十字街', 'tram-hakodate', '函馆市电', 250, 6);
route('hakodate|mt-hakodate', '函館駅前', '十字街', 'tram-hakodate', '函馆市电', 250, 6,
  { note: '十字街下车后步行上坡至山麓站，缆车另付。' });
route('sapporo|jozankei-onsen', '札幌駅/じょうてつバス', '定山渓湯の町/じょうてつバス', 'access-jozankei-onsen', '定铁巴士', 1010, 91,
  { bus: true, note: '在簾舞团地下车换乘往丰平峡温泉方向的巴士，至定山溪汤之町。' });
route('chitose|lake-shikotsu', '千歳', '支笏湖(バス停)', 'access-lake-shikotsu', '北海道中央巴士', 1140, 54,
  { bus: true, note: '千岁站前上车，支笏湖站下车。' });
route('biei|shirogane-blue-pond', '美瑛駅前/道北バス', '白金青い池入口/道北バス', 'access-shirogane-blue-pond', '道北巴士白金线', 800, 22,
  { bus: true, note: '在白金青池入口下车后步行，冬季返程请先查末班车。' });
route('kamikawa|sounkyo-onsen', '上川森のテラスバスタッチ', '層雲峡', 'access-sounkyo-onsen', '道北巴士', 890, 87,
  { bus: true, note: '上川站附近步行至上川森之露台乘车，示例含候车时间。' });
route('kushiro|lake-akan', '釧路駅前バスターミナル/阿寒バス', '阿寒湖バスセンター', 'access-lake-akan', '阿寒巴士', 2750, 123,
  { bus: true, note: '冬季班次示例。钏路站前巴士中心上车。' });
route('obihiro|tokachigawa-onsen', '帯広駅バスターミナル', '十勝川温泉', 'access-tokachigawa-onsen', '十胜巴士45路', 600, 38,
  { bus: true, note: '部分区间需预约。' });
route('shiretoko-shari|utoro-onsen', '知床斜里駅', 'ウトロ温泉バスターミナル', 'access-utoro-onsen', '知床机场联络巴士', 1650, 54,
  { bus: true, note: '斜里巴士总站上车，季节班次请核对运营日期。' });
route('sendai|sendai-jo', '仙台', '国際センター(宮城県)', 'subway-sendai-scenic', '仙台地铁东西线', 210, 12,
  { note: '国际中心站下车，前往城迹需另行步行。' });
route('sendai|akiu-onsen', '仙台', '秋保温泉湯元/宮城交通', 'access-akiu-onsen', 'JR转宫城交通', 990, 58,
  { bus: true, note: '长町站换乘秋保线，至秋保温泉汤元。按全程单买计。' });
route('yamagata|zao-onsen', '山形駅前/山形交通', '蔵王温泉バスターミナル/山形交通', 'access-zao-onsen', '山形交通', 1200, 37,
  { bus: true, note: '山形站前乘藏王温泉线，至巴士总站。缆车另付。' });
route('shiroishi-zao|zao-fox-village', '白石蔵王駅', '蔵王キツネ村', 'access-zao-fox-village', 'Takeya交通', 1000, 41,
  { bus: true, note: '白石藏王山麓循环线，班次少，先核对返程。' });
route('tazawako|nyuto-onsen', '田沢湖駅', '乳頭温泉', 'access-nyuto-onsen', '羽后交通乳头线', 950, 52,
  { bus: true, note: '各旅馆下车站不同，鹤之汤接送需联系旅馆。' });
route('shin-aomori|oirase-keiryu', '新青森', '石ヶ戸休憩所', 'access-oirase-keiryu', 'JR巴士东北', 2820, 147,
  { bus: true, note: '季节线路，按非冬季石户休憩所一带查价，冬季须另查。 参考查询日为2027年6月15日。' });
route('hachinohe|lake-towada', '八戸', '十和田湖(休屋)', 'access-lake-towada', 'JR巴士东北', 3050, 145,
  { bus: true, note: '八户站西口至十和田湖休屋，冬季停运时另选交通。 参考查询日为2027年6月15日。' });
route('shin-aomori|hakkoda-ropeway', '新青森', '八甲田ロープウェー', 'access-hakkoda-ropeway', 'JR巴士东北', 1290, 75,
  { bus: true, note: '在缆车站前下车，缆车另付，留意大雪停运。' });
route('hirosaki|hirosaki-castle', '弘前', '市役所前公園入口/弘南バス', 'access-hirosaki-castle', '弘南巴士', 280, 16,
  { bus: true, note: '在市役所前公园入口下车。' });
route('tazawako|tazawa-lake-shore', '田沢湖', '田沢湖畔/羽後交通', 'access-tazawa-lake-shore', '羽后交通', 400, 16,
  { bus: true, note: '田泽湖畔站下车，继续去辰子像另计。' });
route('aizu-wakamatsu|ouchi-juku', '会津若松', '大内宿', 'private-aizu-rail', '会津铁路转步行', 1060, 113,
  { bus: true, note: '汤野上温泉站后需步行约72分钟。建议另查接驳巴士或出租车，费用另计。' });
route('sendai|matsushima-kaigan', '仙台', '松島海岸', 'jr-tohoku-matsushima', 'JR仙石线', 440, 39,
  { note: '松岛海岸站下车后步行前往码头。' });
route('kakunodate|kakunodate-bukeyashiki', '角館', '角館武家屋敷', 'access-kakunodate-bukeyashiki', '步行', 0, 16,
  { bus: true });
route('ominato|osorezan', '大湊', '恐山菩提寺', 'access-osorezan', 'JR转下北交通', 970, 104,
  { bus: true, note: '在下北站换乘恐山线，冬季停运。 参考查询日为2027年6月15日。' });
route('kanazawa|kenrokuen', '金沢駅', '兼六園下・金沢城', 'access-kenrokuen', '北陆铁道巴士', 220, 17,
  { bus: true, note: '在兼六园下·金泽城下车。' });
route('kanazawa|higashi-chaya', '金沢駅', '橋場町(金沢市)', 'access-higashi-chaya', '北陆铁道巴士', 220, 21,
  { bus: true, note: '在桥场町下车后步行。' });
route('kanazawa|omicho-market', '金沢駅', '武蔵ヶ辻・近江町市場', 'access-omicho-market', '北陆铁道巴士', 220, 13,
  { bus: true, note: '武藏辻·近江町市场站下车。' });
route('fukui|eiheiji', '福井(福井県)', '大本山永平寺', 'access-eiheiji', '越前铁道转京福巴士', 920, 66,
  { bus: true, note: '永平寺口站换乘巴士至永平寺。' });
route('awara-onsen|tojinbo', '芦原温泉駅', '東尋坊', 'access-tojinbo', '京福巴士97路', 790, 43,
  { bus: true });
route('fukui|fukui-dinosaur', '福井(福井県)', '勝山', 'access-fukui-dinosaur', '越前铁道', 820, 54,
  { note: '到胜山站，恐龙博物馆接驳另付。' });
route('takaoka|himi', '高岡', '氷見', 'jr-himi-amaharashi', 'JR冰见线', 330, 28);
route('kurobe-unazuki|unazuki-onsen', '新黒部', '宇奈月温泉', 'access-unazuki-onsen', '富山地方铁道', 740, 30,
  { note: '从新干线站步行至新黑部，换乘至宇奈月温泉。' });
route('iiyama|nozawa-onsen', '飯山', '野沢温泉中央ターミナル', 'access-nozawa-onsen', '野泽温泉Liner', 600, 35,
  { bus: true });
route('nagano|shiga-kogen', '長野', '湯田中', 'access-shiga-kogen', '长野电铁', 1660, 70,
  { note: '仅到汤田中站，前往地狱谷需再搭巴士并步行，巴士另付。' });
route('nagano|togakushi', '長野', '戸隠神社中社', 'access-togakushi', 'Alpico巴士', 1350, 78,
  { bus: true, note: '户隐中社下车，前往奥社另计。' });
route('hotaka|azumino', '穂高駅', '大王わさび農場', 'access-azumino', '步行', 0, 32,
  { bus: true });
route('karuizawa|karuizawa-kyu', '軽井沢駅', '旧軽井沢', 'access-karuizawa-kyu', '步行', 0, 24,
  { bus: true });
route('naka-karuizawa|hoshino-area', '中軽井沢駅', '星野温泉トンボの湯', 'access-hoshino-area', '西武巴士', 180, 13,
  { bus: true, note: '星野温泉蜻蜓之汤下车。' });
route('izu-kogen|mt-omuro', '伊豆高原駅', 'シャボテン公園', 'access-mt-omuro', '东海巴士', 490, 20,
  { bus: true, note: '在仙人掌公园下车，缆车另付。' });
route('shuzenji|shuzenji-onsen', '修善寺駅', '修善寺温泉', 'access-shuzenji-onsen', '东海巴士', 300, 15,
  { bus: true });
route('shimizu|miho-no-matsubara', '清水(静岡県)', '三保松原入口/しずてつジャストライン', 'access-miho-no-matsubara', '静铁巴士', 440, 27,
  { bus: true, note: '三保松原入口下车后步行。' });
route('kanaya|sumatakyo', '金谷', '寸又峡温泉', 'access-sumatakyo', '大井川铁道转巴士', 2230, 159,
  { bus: true, note: '在家山、千头站换乘，班次有限。' });
route('ise|ise-jingu-naiku', '伊勢市', '内宮前/三重交通', 'access-ise-jingu-naiku', '三重交通', 520, 17,
  { bus: true, note: '到内宫前，参道步行。' });
route('ise|okage-yokocho', '伊勢市', '五十鈴川', 'access-okage-yokocho', '近铁山田线', 190, 5,
  { note: '到五十铃川站，继续往内宫需巴士或步行。' });
route('tojinmachi|momochihama', '唐人町', '福岡タワー', 'access-momochihama', '福冈地铁转西铁巴士', 420, 22,
  { bus: true, note: '经藤崎换乘至福冈塔南口。全程按单买计。' });
route('futsukaichi|futsukaichi-onsen', '西鉄二日市', '二日市温泉', 'access-futsukaichi-onsen', '步行', 0, 18,
  { bus: true });
route('tottori|tottori-sakyu', '鳥取', '砂丘会館/日ノ丸自動車', 'access-tottori-sakyu', '日之丸巴士39路', 380, 28,
  { bus: true, note: '砂丘会馆下车，先到砂之美术馆可提前一站下车。' });
route('izumo|izumo-taisha-mae', '電鉄出雲市', '出雲大社前', 'private-ichibata-izumo', '一畑电车', 550, 23,
  { note: '电铁出云市站上车，非直通班次在川迹换乘。' });
route('kurashiki|kurashiki-bikan', '倉敷', '倉敷美観地区', 'access-kurashiki-bikan', '步行', 0, 13,
  { bus: true, note: '仓敷站南口出站，沿中央通前往美观地区。' });
route('fukuyama|tomonoura', '福山駅前/トモテツバス', '鞆港', 'access-tomonoura', 'Tomotetsu巴士', 620, 40,
  { bus: true, note: '鞆线至鞆港。' });
route('takuma-chichibu|chichibugahama', '詫間駅', '父母ヶ浜', 'access-chichibugahama', '三丰市社区巴士', 200, 66,
  { bus: true, note: '示例在西滨换乘，八幡神社下车后步行约15分钟。日落后班次有限。' });
route('takamatsu|marugame', '高松(香川県)', '丸亀', 'jrs-shikoku-north', 'JR予赞线', 630, 24);
route('oboke|iya-vine-bridge', '大歩危駅前', 'かずら橋夢舞台', 'access-iya-vine-bridge', '四国交通', 670, 24,
  { bus: true, note: '在蔓桥梦舞台下车后步行。' });
route('kochi|hirome-market', '高知駅前', '大橋通', 'access-hirome-market', '土佐电交通', 230, 15,
  { bus: true, note: '在播磨屋桥换乘至大桥通。' });
route('asahibashi|american-village', '那覇バスターミナル', '美浜アメリカンビレッジ入口', 'access-american-village', '冲绳巴士120路', 840, 57,
  { bus: true, note: '从旭桥附近步行至县厅北口，美滨美国村入口下车。' });
route('asahibashi|manzamo', '那覇バスターミナル', '恩納村役場前', 'access-manzamo', '冲绳巴士120路', 1570, 114,
  { bus: true, note: '从县厅北口乘车，恩纳村役场前下车后步行。' });
route('akamine|senagajima', '赤嶺', '瀬長島ホテル', 'access-senagajima', '东京巴士Umikaji线', 150, 22,
  { bus: true, note: '至濑长岛酒店。' });
route('asahibashi|naminoue-shrine', '旭橋', '波上宮', 'access-naminoue-shrine', '步行', 0, 16,
  { bus: true });
route('toya|lake-toya-onsen', '洞爺', '洞爺湖温泉/道南バス', 'access-lake-toya-onsen', '道南巴士', 400, 21,
  { bus: true, note: '洞爷站前上车，洞爷湖温泉站下车。' });

route('kagoshima|sakurajima', '鹿児島中央駅前', '水族館口', 'ferry-sakurajima', '鹿儿岛市电转樱岛渡轮', 400, 40,
  { note: '链接为市电段。水族馆口下车后步行至鹿儿岛港，市电和渡轮各 200 日元。' });
