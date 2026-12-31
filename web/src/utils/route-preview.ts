import { LOCAL_SERVICES } from '../data/travel-options';
import { buildLegsFromStopSequence, evaluateCustomStationTrip, routeStopIds } from '../data/station-trip-engine';
import type { TripState } from './trip-edit';

// The exact state shown in the preview is committed in one undoable edit.
// A transfer belongs to the journey's departure day, including at the start
// of the return journey. The previous stop is already present on append.
export function previewRouteChange(
  trip: TripState, from: string, to: string, append: boolean, departure: number, returning?: number, transferFare?: number, local = false, path?: string[]
) {
  const last = append ? trip.stops.at(-1) : undefined;
  const day = Math.min(21, Math.max(last?.day ?? 1, departure));
  const end = returning === undefined ? day : Math.min(21, Math.max(day, returning));
  const outbound = path ?? routeStopIds(from, to);
  const ids = returning !== undefined ? [...outbound, ...outbound.slice(0, -1).reverse()] : outbound;
  const turn = ids.indexOf(to);
  const route = ids.map((stationId, i) => ({ stationId, day: i > turn ? end : day, ...(local && i && LOCAL_SERVICES[[ids[i - 1], stationId].sort().join('|')] ? { local: true } : {}) }));
  const routeLegs = buildLegsFromStopSequence(route);
  const quote = evaluateCustomStationTrip(routeLegs, end, trip.travelers, trip.startDate, trip.preferences);
  const connection = last && last.stationId !== from ? routeStopIds(last.stationId, from) : [];
  const bridge = connection.slice(1, -1).map(stationId => ({ stationId, day }));
  const next: TripState = {
    preferences: trip.preferences,
    startDate: trip.startDate,
    travelers: trip.travelers,
    stops: last ? [...trip.stops, ...bridge, ...route.slice(last.stationId === from ? 1 : 0)] : route,
    tripDays: last ? Math.max(trip.tripDays, end) : end,
    fareOverrides: last ? trip.fareOverrides : {},
  };
  if (!last) return { ids, quote, next, combined: quote, connectionLegs: [] };
  const legs = buildLegsFromStopSequence(next.stops, next.fareOverrides);
  const start = trip.stops.length - 1;
  const length = Math.max(0, connection.length - 1);
  const transfer = legs[start];
  // Only the gap between trips can be manually quoted here. Keep its
  // sequence key so repeated visits never inherit the same price.
  if (length === 1 && transfer?.fareSource === 'missing' && transferFare !== undefined &&
    Number.isInteger(transferFare) && transferFare >= 0 && transferFare <= 500000) {
    next.fareOverrides = { ...next.fareOverrides, [transfer.id]: transferFare };
    legs[start] = { ...transfer, isCustomFare: true, oneWayJpy: transferFare };
  }
  const combined = evaluateCustomStationTrip(legs, next.tripDays, next.travelers, next.startDate, next.preferences);
  return { ids, quote, next, combined, connectionLegs: legs.slice(start, start + length) };
}
