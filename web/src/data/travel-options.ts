import type { SourcedFare } from './sourced-fares';

export const LOCAL_SERVICES: Record<string, SourcedFare> = {};

function local(pair: string, modeLabel: string, jpy: number, minutes: number, corridors: string,
  from: string, to: string, via = '', note = '') {
  const query = new URLSearchParams({ from, to, type: '1', ticket: 'normal', al: '0', ex: '0',
    shin: '0', hb: '0', lb: '0', sr: '0', hh: '10', mm: '00', m1: '0', m2: '0' });
  if (via) query.set('via', via);
  LOCAL_SERVICES[pair.split('|').sort().join('|')] = {
    origin: pair.split('|')[0], modeLabel, jpy, minutes, corridors, note,
    url: 'https://transit.yahoo.co.jp/search/result?' + query,
    checkedAt: '2026-12-27',
  };
}

// Fare and elapsed time of the selected example, not a live timetable.
local('kix|namba', '南海机场急行', 970, 52, 'private-nankai-airport', '関西空港', 'なんば(南海線)');
local('shinjuku|hakone-yumoto', '小田急普通车 · 小田原换乘', 1270, 122, 'private-odakyu-odawara', '新宿', '箱根湯本');
local('asakusa|nikko', '东武普通车 · 需换乘', 1400, 161, 'private-tobu-nikko', '浅草', '東武日光');
local('nrt|tokyo', 'JR 成田线快速', 1410, 90, 'jr-nex', '成田空港(鉄道)', '東京', '千葉');
local('nrt|ueno', '京成本线 · 无特急费', 1060, 82, 'private-keisei-local', '成田空港(鉄道)', '京成上野');
local('nrt|nippori', '京成本线 · 无特急费', 1060, 78, 'private-keisei-local', '成田空港(鉄道)', '日暮里');
local('hnd|tokyo', '京急 + JR · 品川换乘', 540, 38, 'private-keikyu-haneda jr-yamanote', '羽田空港第１・第２ターミナル(京急)', '東京', '品川');
local('shinjuku|kawaguchiko', 'JR 普通车 + 富士急行', 2580, 153, 'jr-chuo-kanto private-fujikyu', '新宿', '河口湖', '大月', '在大月换乘富士急行，部分班次还需在高尾换乘。');
local('tokyo|odawara', 'JR 东海道线普通车', 1600, 84, 'jr-tokaido-kanto', '東京', '小田原');
local('kix|osaka', 'JR 关空快速', 1180, 78, 'jrw-kansai-core', '関西空港', '大阪');
local('osaka|shin-osaka', 'JR 京都线', 180, 4, 'jrw-kansai-core', '大阪', '新大阪');
local('osaka|tennoji', 'JR 大阪环状线', 240, 18, 'jrw-kansai-core', '大阪', '天王寺');
