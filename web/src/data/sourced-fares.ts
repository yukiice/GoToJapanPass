// Per adult, one way. Keep the service, fare and source together so a new price
// cannot accidentally be attached to a faster route on a different operator.
export interface SourcedFare {
  jpy: number;
  modeLabel: string;
  url: string;
  corridors: string;
}

export const SOURCED_FARES: Record<string, SourcedFare> = {};
function add(url: string, corridors: string, modeLabel: string, fares: Record<string, number>) {
  for (const [pair, jpy] of Object.entries(fares)) {
    const key = pair.split('|').sort().join('|');
    if (SOURCED_FARES[key]) throw new Error('Duplicate fare ' + key);
    SOURCED_FARES[key] = { url, corridors, modeLabel, jpy };
  }
}

const meitetsu = 'https://www.meitetsu.co.jp/eng/airport-access/';
const airport = 'private-meitetsu private-meitetsu-detail';
add(meitetsu, airport, '名铁特急普通车', { 'ngo|nagoya': 980, 'ngo|gifu': 1510 });
add(meitetsu, airport, '名铁特急普通车（金山站）', { 'ngo|kanayama-atsuta': 910 });
add(meitetsu, airport, '名铁准急普通车', { 'ngo|inuyama': 1510 });
add(meitetsu, airport, '名铁普通车（神宫前换乘）', { 'ngo|toyohashi': 1840, 'ngo|okazaki': 1400 });
add('https://www.city.asahikawa.hokkaido.jp/asahiyamazoo/generalinformation/d053767.html',
  'bus-asahiyama-zoo', '旭川电气轨道 41 / 47 路', { 'asahikawa|asahiyama-zoo': 670 });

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
