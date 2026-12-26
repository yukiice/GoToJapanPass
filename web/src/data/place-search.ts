import { matchesSearch as matchesText } from './index';
import { MAP_STATIONS, type MapStation } from './map-topology';
import { getPassesCoveringStation } from './pass-map-coverage';
import type { PassItem } from '../types/pass';

const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/\s/g, '');
export const shortName = (station: MapStation) => station.name.split('（')[0].trim();
const extraNames: Record<string, string[]> = {
  ngo: ['中部机场', '名古屋中部机场'], usj: ['日本环球影城', '大阪环球影城'],
  maihama: ['东京迪士尼乐园', '迪斯尼'], 'churaumi-aquarium': ['美丽海水族馆'],
  'fukuoka-airport': ['FUK'], kix: ['大阪关西机场'], cts: ['新千岁'],
  'asahiyama-zoo': ['旭川动物园'],
};
const places = MAP_STATIONS.map(station => ({
  station,
  names: [shortName(station), ...shortName(station).split('/'), station.jaName,
    ...station.jaName.split('・'), station.id, ...(extraNames[station.id] ?? [])].map(normalize),
  aliases: (station.aliases ?? []).map(alias => ({ alias, value: normalize(alias) })),
  full: normalize(station.name),
}));

interface PlaceHit { station: MapStation; score: number; matchedAlias?: string }
export function findPlaces(input: string, limit = 8): PlaceHit[] {
  const raw = normalize(input);
  const q = raw.replace(/(车站|車站|站|駅|station)$/, '') || raw;
  if (!q) return [];
  const hits: PlaceHit[] = [];
  for (const { station, names, aliases, full } of places) {
    const alias = aliases.find(a => a.value === q) ?? aliases.find(a => a.value.includes(q));
    const score = names.includes(q) || full === raw ? 0
      : alias?.value === q ? 1
      : names.some(n => n.startsWith(q)) ? 2
      : names.some(n => n.includes(q)) || alias ? 3
      : full.includes(q) ? 4 : -1;
    if (score >= 0) hits.push({ station, score, matchedAlias: !full.includes(q) ? alias?.alias : undefined });
  }
  return hits.sort((a, b) => a.score - b.score || a.station.tier - b.station.tier).slice(0, limit);
}

export function exactPlace(input: string) {
  const [first, second] = findPlaces(input, 2);
  if (!first || first.score > 1 || first.score === second?.score) return;
  return first.station;
}

// Keep the dependency on coverage outside data/index.ts, which initializes the catalog.
let previousQuery = '';
let previousCoverage: Set<string> | undefined;
export function matchesSearch(pass: PassItem, input: string) {
  if (input !== previousQuery) {
    previousQuery = input;
    const place = exactPlace(input);
    previousCoverage = place ? new Set(getPassesCoveringStation(place.id).map(h => h.pass.id)) : undefined;
  }
  return previousCoverage ? previousCoverage.has(pass.id) : matchesText(pass, input);
}

export interface RouteQuery { from: MapStation; to: MapStation; roundTrip: boolean }
export function parseRoute(input: string): RouteQuery | undefined {
  const value = input.trim().replace(/^从/, '');
  const parts = value.replace(/往返$/, '').split(/往返|到|至|→|↔|⇒|->|—|\s+to\s+/i);
  if (parts.length !== 2) return;
  const from = exactPlace(parts[0]);
  const to = exactPlace(parts[1]);
  if (!from || !to || from.id === to.id) return;
  return { from, to, roundTrip: /往返|↔/.test(value) };
}
