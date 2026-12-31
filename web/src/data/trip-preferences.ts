import { ALL_PASSES } from './index';
import { isSingleRide } from './ticket-rules';
import { readTime } from './trip-calendar';
import type { PassItem } from '../types/pass';

export type Visitor = 'visitor' | 'resident' | 'unrestricted';
export interface HeldTicket {
  id: string;
  variant: string;
  day: number;
  time?: string;
}
export interface TripPreferences {
  visitor?: Visitor;
  held?: HeldTicket;
  // Benefits are selected explicitly. Never add a pass's advertised total.
  perks?: { id: string; names: string[] };
}

export function eligibleFor(pass: PassItem, visitor?: Visitor) {
  if (!visitor || visitor === 'visitor') return true;
  return pass.eligibility === 'anyone' || (visitor === 'resident' && pass.eligibility === 'foreign_any');
}

export const holdable = ALL_PASSES.filter(p => !p.archived && !isSingleRide(p) && p.category !== 'airport' &&
  p.id !== 'okinawa-shuttle-two' && p.variants.some(v => v.days));

export function readPreferences(value: unknown): TripPreferences {
  if (!value || typeof value !== 'object') return {};
  const { visitor, held, perks } = value as TripPreferences;
  const out: TripPreferences = {};
  if (visitor === 'resident' || visitor === 'unrestricted' || visitor === 'visitor') out.visitor = visitor;
  const pass = holdable.find(p => p.id === held?.id);
  if (held && pass && eligibleFor(pass, out.visitor) && pass.variants.some(v => v.days && v.label === held.variant)
    && Number.isInteger(held.day) && held.day >= 1 && held.day <= 21) {
    out.held = { id: pass.id, variant: held.variant, day: held.day, time: readTime(held.time) };
  }
  if (perks && Array.isArray(perks.names) && ALL_PASSES.some(p => p.id === perks.id && eligibleFor(p, out.visitor))) {
    out.perks = { id: perks.id, names: [...new Set(perks.names.filter(n => typeof n === 'string' && n.length <= 160))].slice(0, 16) };
  }
  return out;
}
