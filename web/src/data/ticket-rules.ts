import type { PassItem, PriceVariant } from '../types/pass';

export function singleRideVariant(pass: PassItem, from: string, to: string) {
  const other = from === 'kix' ? to : to === 'kix' ? from : undefined;
  return other ? pass.variants.find(v => v.airportDestinations?.includes(other)) : undefined;
}

export function isSingleRide(pass: PassItem) {
  return pass.variants.some(v => v.airportDestinations);
}

// Only offer a restricted fare for a confirmed eligible date.
export function eligibleVariant(pass: PassItem, variant: PriceVariant, stops: Set<string>, discount = false) {
  if (variant.weekendOnly && !discount) return false;
  if (variant.origin && !stops.has(variant.origin)) return false;
  if (pass.id === 'kintetsu-rail-pass' && (variant.days ?? 0) < 5) {
    return !['nagoya', 'ise', 'toba', 'kashikojima', 'kuwana', 'yoshino'].some(id => stops.has(id));
  }
  if (pass.id === 'kyushu-sunq-pass' && variant.label.startsWith('北九州')) {
    return !['kagoshima', 'miyazaki', 'kirishima-jingu', 'nichinan-obi'].some(id => stops.has(id));
  }
  return true;
}

// A missing child price normally means an estimate. These tickets explicitly
// require children to purchase a regular fare instead.
export function isAdultOnly(passId: string): boolean {
  return passId === 'osaka-amazing-pass' || passId === 'okinawa-shuttle-two' || passId === 'seibu-kawagoe-pass';
}

// Only ordinary local products for which separate purchases can cover
// different days. Never repeat a regional rail, tourist bundle or airport pass.
export const REPEATABLE_LOCAL_PASSES = new Set([
  'jr-tokunai-pass', 'tokyo-subway-ticket', 'tokyo-metro-24h', 'toei-one-day-pass',
  'yurikamome-1day', 'rinkai-line-1day', 'enoden-noriorikun', 'linimo-day',
  'wakayama-kishigawa-day', 'osaka-metro-enjoy-eco', 'kyoto-subway-bus-1day',
  'kyoto-subway-1day', 'okinawa-yui-rail-pass', 'nagoya-subway-24h',
  'sapporo-subway-day', 'fukuoka-subway-day',
]);
