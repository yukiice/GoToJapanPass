import { exactPlace, shortName } from './place-search';
import { STATION_BY_ID } from './map-topology';
import { routeStopIds, type TripStop } from './station-trip-engine';

export const sampleTrip = '大阪住三晚，京都两晚，想去奈良、USJ、岚山，最后从关西机场回国';
export const interests = ['经典', '亲子', '自然', '人文'] as const;
// Each base has a compact local visit followed by four themed day trips.
const bases: Record<string, string[]> = {
  大阪: ['namba', 'nara', 'usj', 'kobe', 'himeji'],
  京都: ['fushimi-inari', 'arashiyama', 'nara', 'arashiyama', 'fushimi-inari'],
  东京: ['shinjuku', 'asakusa', 'maihama', 'hakone-yumoto', 'kamakura'],
  名古屋: ['sakae', 'inuyama', 'ghibli-park', 'inuyama', 'kanayama-atsuta'],
  札幌: ['odori-sapporo', 'otaru', 'asahiyama-zoo', 'biei', 'maruyama-koen'],
  福冈: ['tenjin', 'dazaifu', 'kokura', 'kumamoto', 'dazaifu'],
  广岛: ['hiroshima-peace', 'miyajima', 'kure', 'iwakuni', 'onomichi'],
  仙台: ['shiogama', 'matsushima-kaigan', 'zao-fox-village', 'akiu-onsen', 'yamadera'],
};
export const cities = Object.keys(bases);
const digits = '零一二三四五六七八九';
function numberOf(raw: string) {
  const s = raw.replace(/两/g, '二');
  if (/^\d+$/.test(s)) return Number(s);
  if (s.length === 1 && s !== '十') return digits.indexOf(s);
  const tens = s.match(/^([一二]?)十([一二三四五六七八九]?)$/);
  return tens ? (digits.indexOf(tens[1]) || 1) * 10 + digits.indexOf(tens[2]) : 0;
}

export function composeTrip(input: string) {
  const notes: string[] = [];
  const stops: TripStop[] = [];
  const fail = (message: string) => ({ stops: [] as TripStop[], days: 0, notes: [message] });
  const text = input.normalize('NFKC').replace(/\n/g, ',').replace(/\s/g, '').replace(/博多/g, '福冈');
  const pattern = new RegExp('(' + cities.join('|') + ')(?:住|玩|停留|游玩)?([0-9一二两三四五六七八九十]+)(晚|夜|天|日)', 'g');
  const stays = Array.from(text.matchAll(pattern), ([, city, count, unit]) => ({
    city, id: exactPlace(city)!.id, length: numberOf(count), nights: /晚|夜/.test(unit),
    requests: [] as string[],
  }));
  if (!stays.length) return fail('请写明住宿城市和天数，例如“大阪三晚，京都两晚”。');
  const days = stays.reduce((sum, s) => sum + s.length, 0) + Number(stays.at(-1)!.nights);
  if (days > 21 || stays.some(s => !s.length)) return fail('请把全程安排在 1 至 21 天内。');
  const theme = interests.findIndex(i => text.includes(i));
  let arrival = '', departure = '';
  const used = new Set(stays.map(s => s.id));
  const rest = text.replace(pattern, ',').replace(/经典|自然|亲子|人文/g, ',');
  for (const part of rest.split(/[,、。;和与+→]+/).filter(Boolean)) {
    const token = part.replace(/^(?:还|再|最后|先|然后|想要|想|要|去|游览|从|到|顺便|返回|途经|游玩|逛|打卡)+/, '')
      .replace(/(?:入境|抵达|进出|进|回国|出发|出境|离开|返程|出|往返|游|玩)$/, '');
    if (!token) continue;
    const place = exactPlace(token);
    if (!place) { notes.push('未识别：' + part); continue; }
    if (place.isAirport) {
      const both = /进出|往返/.test(part);
      const inbound = /入境|出发|抵达|进$/.test(part);
      if (both || inbound) {
        if (arrival && arrival !== place.id) notes.push('未安排其他入境机场：' + token);
        else arrival = place.id;
      }
      if (both || !inbound) {
        if (departure && departure !== place.id) notes.push('未安排其他离境机场：' + token);
        else departure = place.id;
      }
      continue;
    }
    if (used.has(place.id)) continue;
    used.add(place.id);
    const distance = (base: string) => {
      const [x,y] = STATION_BY_ID[base].coords;
      return Math.hypot((x - place.coords[0]) * 0.8, y - place.coords[1]);
    };
    const preferred = stays.find(s => bases[s.city].includes(place.id)) ??
      [...stays].sort((a,b) => distance(a.id) - distance(b.id))[0];
    preferred.requests.push(place.id);
  }

  function add(stationId: string, day: number) {
    const last = stops.at(-1)?.stationId;
    if (!last) stops.push({ stationId, day });
    else if (stationId !== last) {
      for (const id of routeStopIds(last, stationId).slice(1)) stops.push({ stationId: id, day });
    }
  }
  if (arrival) add(arrival, 1);
  let day = 1;
  for (const stay of stays) {
    const [local, ...visits] = bases[stay.city];
    const requests = stay.requests.sort((a,b) => Number(b === 'usj') - Number(a === 'usj'));
    const choices = [...new Set([visits[Math.max(0, theme)], ...visits, local])];
    for (let i = 0; i < stay.length; i++, day++) {
      const moving = !i && !!stops.length;
      add(stay.id, day);
      const capacity = stay.length - i;
      const target = i === 0 && (theme <= 0 || capacity > 1) && requests.length < capacity && !used.has(local) && (!moving || stay.city === '京都')
        ? local : requests.shift() ?? (!moving && choices.find(id => !used.has(id)));
      if (target) {
        used.add(target);
        add(target, day);
        add(stay.id, day);
      }
    }
    for (const id of requests) notes.push('天数不足，未安排：' + shortName(STATION_BY_ID[id]));
  }
  if (departure) add(departure, days);
  return { stops, days, notes };
}
