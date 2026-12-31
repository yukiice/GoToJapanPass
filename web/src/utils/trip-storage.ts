import { readPreferences, type TripPreferences } from '../data/trip-preferences';
import { readDate, readTime } from '../data/trip-calendar';
import { readTravelers, type Travelers } from '../data/travelers';
import { ALL_PASSES } from '../data';
import { STATION_BY_ID } from '../data/map-topology';
import type { TripStop } from '../data/station-trip-engine';

const STORAGE_KEY = 'gtjp_trip_state_v1';
export const DRAFT_LIMIT = 8;
export const DRAFTS_STORAGE_KEY = 'gtjp_trip_drafts_v1';
const VALID_PASS_IDS = new Set(ALL_PASSES.map((p) => p.id));

export interface SavedTripDraft {
  id: string;
  name: string;
  preferences?: TripPreferences;
  startDate?: string;
  stops: TripStop[];
  tripDays: number;
  fareOverrides: Record<string, number>;
  travelers: Travelers;
  updatedAt: number;
}

export interface PersistedTripState {
  preferences?: TripPreferences;
  startDate?: string;
  stops: TripStop[];
  tripDays: number;
  fareOverrides?: Record<string, number>;
  travelers?: Travelers;
  currency?: 'JPY' | 'CNY';
  cnyRate?: number;
}

export interface DecodedShareState {
  preferences?: TripPreferences;
  startDate?: string;
  stops: TripStop[];
  tripDays: number;
  travelers: Travelers;
  passIds: string[];
  fareOverrides: Record<string, number>;
}

/** Encode stops like "1:nrt,1:tokyo,3:kawaguchiko" into a compact shareable URL */
export function buildShareTripUrl(params: {
  preferences?: TripPreferences;
  startDate?: string;
  stops: TripStop[];
  tripDays: number;
  travelers?: Travelers;
  passIds?: string[];
  fareOverrides?: Record<string, number>;
}): string {
  const url = new URL(window.location.href);
  url.search = '';
  if (params.stops.length > 0) {
    url.searchParams.set(
      'trip',
      params.stops.map((s) => `${s.day}:${s.stationId}`).join(',')
    );
  }
  const prefs = readPreferences(params.preferences);
  if (Object.keys(prefs).length) url.searchParams.set('prefs', JSON.stringify(prefs));
  if (readDate(params.startDate)) url.searchParams.set('start', params.startDate!);
  const rides = params.stops.flatMap((s, i) =>
    i && (s.time || s.local) ? [i + '~' + (s.time ?? '') + '~' + (s.local ? 'l' : '')] : []);
  if (rides.length) url.searchParams.set('rides', rides.join(','));
  url.searchParams.set('days', String(params.tripDays));
  const { adults, children } = readTravelers(params.travelers);
  if (adults !== 1) url.searchParams.set('adults', String(adults));
  if (children) url.searchParams.set('children', String(children));
  if (params.passIds && params.passIds.length > 0) {
    url.searchParams.set('passes', params.passIds.slice(0, 4).join(','));
  }
  if (params.fareOverrides) {
    const entries = Object.entries(params.fareOverrides).filter(
      ([, v]) => typeof v === 'number' && Number.isFinite(v) && v >= 0
    );
    if (entries.length > 0) {
      url.searchParams.set(
        'ov',
        entries.map(([k, v]) => `${k}=${Math.round(v)}`).join(',')
      );
    }
  }
  return url.toString();
}

function normalizeDates(stops: TripStop[], days: number) {
  let last = 1;
  const ordered = stops.map((stop, i) => {
    last = Math.min(21, Math.max(last, Math.round(stop.day) || 1));
    const time = i ? readTime(stop.time) : undefined;
    return { stationId: stop.stationId, day: last, ...(time ? { time } : {}),
      ...(i && stop.local === true ? { local: true } : {}) };
  });
  return { stops: ordered, tripDays: Math.max(last, Math.min(21, Number.isFinite(days) ? Math.round(days) : 5)) };
}

function validStop(s: TripStop) {
  return !!s && typeof s.stationId === 'string' && Object.hasOwn(STATION_BY_ID, s.stationId)
    && Number.isFinite(s.day);
}

function validFares(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(Object.entries(raw)
    .filter(([key, n]) => /^seq-\d+-[a-z0-9-]+$/i.test(key) && Number.isFinite(n) && n >= 0 && n <= 500000)
    .map(([key, n]) => [key, Math.round(n)]));
}

// Remove only the imported snapshot after it has been saved locally. Keep
// unrelated parameters, the deployment subpath, history state and fragment.
export function consumeShareParams() {
  const url = new URL(window.location.href);
  for (const key of ['trip', 'prefs', 'start', 'rides', 'days', 'passes', 'ov', 'adults', 'children']) url.searchParams.delete(key);
  if (url.href !== window.location.href) {
    try { window.history.replaceState(window.history.state, '', url); } catch { /* restricted embedded browser */ }
  }
}

/** Decode ?trip=1:nrt,2:maihama&days=5&passes=jr-tokyo-wide-pass from current URL */
export function parseShareStateFromUrl(): DecodedShareState | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const rawTrip = params.get('trip');
    const rawPasses = params.get('passes');
    if (!rawTrip && !rawPasses) return null;

    const rawDays = Number(params.get('days') ?? '5');
    const travelers = readTravelers({
      adults: Number(params.get('adults') ?? '1'), children: Number(params.get('children') ?? '0'),
    });

    const stops: TripStop[] = [];
    if (rawTrip) {
      for (const token of rawTrip.split(',')) {
        const trimmed = token.trim();
        if (!trimmed) continue;
        const [maybeDay, maybeId] = trimmed.includes(':')
          ? trimmed.split(':')
          : ['1', trimmed];
        const sid = (maybeId ?? '').trim();
        const day = Math.max(1, Math.min(21, Number(maybeDay) || 1));
        if (Object.hasOwn(STATION_BY_ID, sid)) {
          stops.push({ stationId: sid, day });
        }
      }
    }

    for (const entry of (params.get('rides') ?? '').split(',')) {
      const [pos, time, kind] = entry.split('~');
      const index = Number(pos);
      if (!Number.isInteger(index) || index < 1 || !stops[index]) continue;
      stops[index].time = readTime(time);
      if (kind === 'l') stops[index].local = true;
    }

    const passIds: string[] = [];
    if (rawPasses) {
      for (const pid of rawPasses.split(',')) {
        const clean = pid.trim();
        if (VALID_PASS_IDS.has(clean)) passIds.push(clean);
      }
    }

    const fareOverrides: Record<string, number> = {};
    const rawOv = params.get('ov');
    if (rawOv) {
      for (const part of rawOv.split(',')) {
        const [k, vStr] = part.split('=');
        const v = Number(vStr);
        if (k && Number.isFinite(v) && v >= 0 && v <= 500000) {
          fareOverrides[k.trim()] = Math.round(v);
        }
      }
    }

    if (stops.length === 0 && passIds.length === 0) return null;
    let preferences: TripPreferences = {};
    try { preferences = readPreferences(JSON.parse(params.get('prefs') ?? '{}')); } catch { /* Keep valid stops. */ }
    return { preferences, startDate: readDate(params.get('start')), ...normalizeDates(stops, rawDays), travelers, passIds: passIds.slice(0, 4), fareOverrides: validFares(fareOverrides) };
  } catch {
    return null;
  }
}

export function loadPersistedTripState(): PersistedTripState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedTripState>;
    const stops = Array.isArray(parsed.stops) ? parsed.stops.filter(validStop) : [];
    return {
      preferences: readPreferences(parsed.preferences),
      startDate: readDate(parsed.startDate),
      ...normalizeDates(stops, parsed.tripDays ?? 5),
      travelers: readTravelers(parsed.travelers),
      fareOverrides: validFares(parsed.fareOverrides),
      currency:
        parsed.currency === 'CNY' || parsed.currency === 'JPY'
          ? parsed.currency
          : undefined,
      cnyRate:
        typeof parsed.cnyRate === 'number' && parsed.cnyRate > 0
          ? parsed.cnyRate
          : undefined,
    };
  } catch {
    return null;
  }
}

export function savePersistedTripState(state: PersistedTripState): boolean {
  try {
    const preferences = readPreferences(state.preferences);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      ...state, preferences: Object.keys(preferences).length ? preferences : undefined,
    }));
    return true;
  } catch {
    return false;
  }
}

export function loadSavedDrafts(): SavedTripDraft[] {
  try {
    const raw = window.localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list
      .filter(
        (d): d is SavedTripDraft =>
          Boolean(d) &&
          typeof d.id === 'string' &&
          typeof d.name === 'string' &&
          Array.isArray(d.stops) &&
          typeof d.tripDays === 'number'
      )
      .map((d) => ({
        ...d,
        preferences: readPreferences(d.preferences),
        startDate: readDate(d.startDate),
        ...normalizeDates(d.stops.filter(validStop), d.tripDays),
        travelers: readTravelers(d.travelers),
        fareOverrides: validFares(d.fareOverrides),
      }))
      .filter((d) => d.stops.length > 0)
      .slice(0, DRAFT_LIMIT);
  } catch {
    return [];
  }
}

export function saveSavedDrafts(drafts: SavedTripDraft[]): boolean {
  if (drafts.length > DRAFT_LIMIT) return false;
  try {
    window.localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
    return true;
  } catch {
    return false;
  }
}
