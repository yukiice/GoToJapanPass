import type { PassItem, PriceVariant } from '../types/pass';

export function singleRideVariant(pass: PassItem, from: string, to: string) {
  const other = from === 'kix' ? to : to === 'kix' ? from : undefined;
  return other ? pass.variants.find(v => v.airportDestinations?.includes(other)) : undefined;
}

export function isSingleRide(pass: PassItem) {
  return pass.variants.some(v => v.airportDestinations);
}

// A date-free itinerary cannot establish weekend or holiday eligibility.
export function eligibleVariant(pass: PassItem, variant: PriceVariant, stops: Set<string>) {
  if (variant.weekendOnly) return false;
  if (variant.origin && !stops.has(variant.origin)) return false;
  if (pass.id === 'kintetsu-rail-pass' && (variant.days ?? 0) < 5) {
    return !['nagoya', 'ise', 'toba', 'kashikojima', 'kuwana', 'yoshino'].some(id => stops.has(id));
  }
  if (pass.id === 'kyushu-sunq-pass' && variant.label.startsWith('北九州')) {
    return !['kagoshima', 'miyazaki', 'kirishima-jingu', 'nichinan-obi'].some(id => stops.has(id));
  }
  return true;
}
