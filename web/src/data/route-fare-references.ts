import type { SourcedFare } from './sourced-fares';

// Cash fares from route searches. These are examples for a particular train
// and seat class. Keep them separate from operators' own published tables.
export const ROUTE_FARE_REFERENCES: Record<string, SourcedFare> = {};

interface SearchOptions {
  via?: string;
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
    hb: '0', lb: '0', sr: '0', expkind: options.reserved ? '2' : '1',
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
