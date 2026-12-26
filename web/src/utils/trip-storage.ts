import { ALL_PASSES } from '../data';
import { STATION_BY_ID } from '../data/map-topology';
import type { TripStop } from '../data/station-trip-engine';

const STORAGE_KEY = 'gtjp_trip_state_v1';
const DRAFTS_STORAGE_KEY = 'gtjp_trip_drafts_v1';
const VALID_PASS_IDS = new Set(ALL_PASSES.map((p) => p.id));

export interface SavedTripDraft {
  id: string;
  name: string;
  stops: TripStop[];
  tripDays: number;
  fareOverrides: Record<string, number>;
  updatedAt: number;
}

export interface PersistedTripState {
  stops: TripStop[];
  tripDays: number;
  fareOverrides?: Record<string, number>;
  currency?: 'JPY' | 'CNY';
  cnyRate?: number;
}

export interface DecodedShareState {
  stops: TripStop[];
  tripDays: number;
  passIds: string[];
  fareOverrides: Record<string, number>;
}

/** Encode stops like "1:nrt,1:tokyo,3:kawaguchiko" into a compact shareable URL */
export function buildShareTripUrl(params: {
  stops: TripStop[];
  tripDays: number;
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
  url.searchParams.set('days', String(params.tripDays));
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

/** Decode ?trip=1:nrt,2:maihama&days=5&passes=jr-tokyo-wide-pass from current URL */
export function parseShareStateFromUrl(): DecodedShareState | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const rawTrip = params.get('trip');
    const rawPasses = params.get('passes');
    if (!rawTrip && !rawPasses) return null;

    const rawDays = Number(params.get('days') ?? '5');
    const tripDays = [1, 2, 3, 5, 6, 7, 10, 14].includes(rawDays)
      ? rawDays
      : Math.max(1, Math.min(21, Number.isFinite(rawDays) ? Math.round(rawDays) : 5));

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
        if (STATION_BY_ID[sid]) {
          stops.push({ stationId: sid, day });
        }
      }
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
    return { stops, tripDays, passIds: passIds.slice(0, 4), fareOverrides };
  } catch {
    return null;
  }
}

export function loadPersistedTripState(): PersistedTripState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedTripState>;
    const stops = Array.isArray(parsed.stops)
      ? parsed.stops.filter(
          (s): s is TripStop =>
            Boolean(s) &&
            typeof s.stationId === 'string' &&
            Boolean(STATION_BY_ID[s.stationId]) &&
            typeof s.day === 'number' &&
            s.day >= 1
        )
      : [];
    const tripDays =
      typeof parsed.tripDays === 'number' && parsed.tripDays >= 1
        ? parsed.tripDays
        : 5;
    const fareOverrides: Record<string, number> = {};
    if (parsed.fareOverrides && typeof parsed.fareOverrides === 'object') {
      for (const [k, v] of Object.entries(parsed.fareOverrides)) {
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 500000) {
          fareOverrides[k] = Math.round(v);
        }
      }
    }
    return {
      stops,
      tripDays,
      fareOverrides,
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

export function savePersistedTripState(state: PersistedTripState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Gracefully ignore storage quota / private-mode restrictions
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
        stops: d.stops.filter(
          (s) =>
            Boolean(s) &&
            typeof s.stationId === 'string' &&
            Boolean(STATION_BY_ID[s.stationId]) &&
            typeof s.day === 'number'
        ),
        fareOverrides:
          d.fareOverrides && typeof d.fareOverrides === 'object'
            ? d.fareOverrides
            : {},
      }))
      .filter((d) => d.stops.length > 0)
      .slice(0, 8);
  } catch {
    return [];
  }
}

export function saveSavedDrafts(drafts: SavedTripDraft[]): void {
  try {
    window.localStorage.setItem(
      DRAFTS_STORAGE_KEY,
      JSON.stringify(drafts.slice(0, 8))
    );
  } catch {
    // Ignore storage restrictions
  }
}
