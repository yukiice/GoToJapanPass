import type { TripPreferences } from '../data/trip-preferences';
import type { Travelers } from '../data/travelers';
import type { TripStop } from '../data/station-trip-engine';

export interface TripState {
  preferences?: TripPreferences;
  startDate?: string;
  travelers: Travelers;
  stops: TripStop[];
  tripDays: number;
  fareOverrides: Record<string, number>;
}

// A fare belongs to a specific traversal. Matching by station name alone
// would copy it to unrelated rides on repeated visits.
export function editStopOrder(current: TripState, index: number, delta: -1 | 0 | 1): TripState {
  const order = current.stops.map((_, i) => i);
  const target = index + delta;
  if (!current.stops[index] || !current.stops[target]) return current;
  if (delta === 0) order.splice(index, 1);
  else [order[index], order[target]] = [target, index];

  const stops: TripStop[] = [];
  const fareOverrides: Record<string, number> = {};
  for (const [position, oldIndex] of order.entries()) {
    const stop = current.stops[oldIndex];
    const last = stops.at(-1);
    if (last?.stationId === stop.stationId) continue;
    const sameRide = last && order[position - 1] === oldIndex - 1;
    if (sameRide) {
      const suffix = '-' + last.stationId + '-' + stop.stationId;
      const fare = current.fareOverrides['seq-' + (oldIndex - 1) + suffix];
      if (fare !== undefined) fareOverrides['seq-' + (stops.length - 1) + suffix] = fare;
    }
    // Moving a station changes the destination for that time slot.
    stops.push({
      stationId: stop.stationId,
      day: delta === 0 ? stop.day : current.stops[position].day,
      ...(sameRide && stop.local ? { local: true } : {}),
      ...(sameRide && stop.time ? { time: stop.time } : {}),
    });
  }
  return { ...current, stops, fareOverrides };
}

// Changing a middle date may move a block of adjacent stops. Keep the chosen
// date and only adjust earlier/later stops that would otherwise go backwards.
export function moveStopDay(trip: TripState, index: number, day: number): TripState {
  if (!trip.stops[index] || !Number.isInteger(day) || day < 1 || day > 21 || trip.stops[index].day === day) return trip;
  const stops = trip.stops.map((stop, i) => {
    const adjusted = i < index ? Math.min(day, stop.day) : i > index ? Math.max(day, stop.day) : day;
    return adjusted === stop.day ? stop : { ...stop, day: adjusted };
  });
  return { ...trip, stops, tripDays: Math.max(trip.tripDays, day) };
}
