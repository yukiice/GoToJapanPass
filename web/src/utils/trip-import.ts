import { SOLO, type Travelers } from '../data/travelers';
import { STATION_BY_ID } from '../data/map-topology';
import { exactPlace, shortName } from '../data/place-search';
import { buildLegsFromStopSequence, groupLegFare, routeStopIds, type TripStop } from '../data/station-trip-engine';

import { dayPrefix, separator } from './itinerary-input';

interface DayPreview {
  day: number;
  ids: string[];
  cash: number;
  minutes: number;
}
type ImportPreview = {
  stops: TripStop[];
  tripDays: number;
  days: DayPreview[];
  transfers: number;
  cash: number;
  estimates: number;
  references: number;
  connection?: string;
};
type ImportResult = { error: string; line?: number; token?: string } | { preview: ImportPreview };

// Each row describes travel on one day. At a day boundary the previous
// destination remains the origin, without billing it twice.
export function previewItinerary(text: string, previous?: TripStop, travelers: Travelers = SOLO): ImportResult {
  const rows = text.normalize('NFKC').split(/\r?\n|;/);
  const stops: TripStop[] = [];
  const days: DayPreview[] = [];
  let relativeDay = 0;
  let transfers = 0;
  let estimates = 0;
  let references = 0;
  let connection: string | undefined;
  const offset = previous?.day ?? 0;
  for (const [index, row] of rows.entries()) {
    const line = index + 1;
    let value = row.trim();
    if (!value) continue;
    const label = value.match(dayPrefix);
    const dayNumber = label ? Number(label[1] ?? label[2]) : relativeDay + 1;
    if (dayNumber <= relativeDay) return { line, error: '天数请从 1 开始按顺序递增，同一天的地点放在一行。' };
    const day = offset + dayNumber;
    if (day > 21) return { line, error: '行程最多 21 天，请调整天数或改为新行程。' };
    relativeDay = dayNumber;
    value = value.slice(label?.[0].length ?? 0).replace(/^从\s*/, '');
    const roundTrip = /往返|↔/.test(value);
    const parts = value.replace(/往返$/, '').replace(/往返|↔/g, '→').split(separator)
      .flatMap(part => part.includes('-') && !exactPlace(part) ? part.split('-') : [part]).map(part => part.trim());
    if (roundTrip && parts.length !== 2) return { line, error: '往返请写成「大阪往返 USJ」，多站行程请按顺序列出返程地点。' };
    const ids: string[] = [];
    for (const part of parts) {
      if (!part) return { line, error: '请填写地点，分隔符前后都需要有站名。' };
      const place = exactPlace(part);
      if (!place) return { line, token: part, error: '无法唯一匹配「' + part + '」，请改用完整的车站或景点名。' };
      ids.push(place.id);
    }
    if (roundTrip) ids.push(ids[0]);
    const origin = stops.at(-1) ?? previous;
    if (!days.length && previous && previous.stationId !== ids[0]) {
      connection = shortName(STATION_BY_ID[previous.stationId]) + ' → ' + shortName(STATION_BY_ID[ids[0]]);
    }
    const rowIds = origin ? [origin.stationId] : [];
    for (const id of ids) {
      const from = rowIds.at(-1);
      if (from === id) continue;
      const added = from ? routeStopIds(from, id).slice(1) : [id];
      transfers += added.length - 1;
      rowIds.push(...added);
      stops.push(...added.map(stationId => ({ stationId, day })));
    }
    const legs = buildLegsFromStopSequence(rowIds);
    estimates += legs.filter(l => l.fareSource === 'estimate').length;
    references += legs.filter(l => l.fareSource === 'reference').length;
    const unavailable = legs.find(leg => !leg.routeSteps.length);
    if (unavailable) return { line, error: unavailable.fromName + '与' + unavailable.toName + '之间缺少交通数据，请分段查询。' };
    days.push({
      day, ids: rowIds,
      cash: legs.reduce((n, leg) => n + groupLegFare(leg, travelers), 0),
      minutes: legs.reduce((n, leg) => n + leg.durationMinutes, 0),
    });
  }
  if (stops.length < (previous ? 1 : 2)) return { error: '请至少填写两个不同的地点，或从当前行程继续前往下一站。' };
  return { preview: {
    stops, days, tripDays: offset + relativeDay, transfers, connection,
    cash: days.reduce((total, d) => total + d.cash, 0),
    estimates, references,
  } };
}
