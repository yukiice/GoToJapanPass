import { travelersLabel, type Travelers } from '../data/travelers';
import { ChevronRight } from 'lucide-react';
import { formatCny, formatJpy } from '../data';
import { STATION_BY_ID, type MapStation } from '../data/map-topology';
import { shortName, type RouteQuery } from '../data/place-search';
import { ACCESS_ORIGINS } from '../data/sourced-fares';
import { buildLegsFromStopSequence, formatDurationZh, groupLegFare, routeStopIds } from '../data/station-trip-engine';

interface Props {
  target: MapStation;
  travelers: Travelers;
  currency: 'JPY' | 'CNY';
  cnyRate: number;
  onPreviewRoute: (route: RouteQuery) => void;
}

export function AccessOptions({ target, travelers, currency, cnyRate, onPreviewRoute }: Props) {
  const origins = ACCESS_ORIGINS[target.id];
  if (!origins) return null;
  return (
    <div className="w-full shrink-0 divide-y divide-[#E7E5E0] border-y border-[#E7E5E0] bg-[#FAF9F6]">
      {travelers.adults + travelers.children > 1 && (
        <p className="px-4 py-1.5 text-[11px] text-stone-600">以下为{travelersLabel(travelers)}的单程合计</p>
      )}
      {origins.map(id => {
        const from = STATION_BY_ID[id];
        const ids = routeStopIds(id, target.id);
        const legs = buildLegsFromStopSequence(ids);
        const jpy = legs.reduce((sum, leg) => sum + groupLegFare(leg, travelers), 0);
        const minutes = legs.reduce((sum, leg) => sum + leg.durationMinutes, 0);
        const service = legs.length > 2 ? `分 ${legs.length} 段乘车` : legs.length > 1 ? '经' + shortName(STATION_BY_ID[ids[1]]) + '换乘' : legs[0].modeLabel;
        const reference = legs.some(leg => leg.fareSource !== 'official' || (travelers.children > 0 && leg.childOneWayJpy === undefined));
        return (
          <button key={id} type="button" onClick={() => onPreviewRoute({ from, to: target, roundTrip: false })}
            className="flex w-full items-center justify-between gap-2 px-4 py-2 text-left text-xs text-[#1B365D] transition hover:bg-[#F2EFE8]">
            <span>
              <strong>从{shortName(from)}出发</strong>
              <span className="mt-0.5 block text-[11px] text-stone-600">
                {service} · 约{formatDurationZh(minutes)}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1 font-bold text-[#AD3322]">
              单程{reference && '约'} {currency === 'JPY' ? formatJpy(jpy) : formatCny(jpy, cnyRate)}
              <ChevronRight size={14} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
