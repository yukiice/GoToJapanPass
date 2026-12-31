import type { CustomTripEvaluation, CustomStationLeg } from './station-trip-engine';
import { getPassPerks } from './pass-perks';
import { tripMinute } from './trip-calendar';

export function scheduleWarnings(legs: CustomStationLeg[]) {
  const warnings: string[] = [];
  let arrival: number | undefined;
  for (const leg of legs) {
    const departure = leg.time ? tripMinute(leg.day, leg.time) : undefined;
    const name = '第 ' + leg.day + ' 天 · ' + leg.fromName;
    if (arrival !== undefined && departure !== undefined) {
      const gap = departure - arrival;
      if (gap < 0) warnings.push(name + ' 的出发时间比预计到达早 ' + (-gap) + ' 分钟，请调整。');
      else if (gap < 10) warnings.push(name + ' 只留了 ' + gap + ' 分钟换乘，请确认站内步行时间。');
    }
    arrival = departure !== undefined && leg.durationMinutes > 0 ? departure + leg.durationMinutes : undefined;
    if (arrival !== undefined && departure !== undefined && (arrival >= leg.day * 1440 || departure % 1440 >= 1320 ||
      (departure % 1440 >= 1020 && leg.routeSteps.some(ids => ids.some(id => /^(bus-|access-|ferry-|ropeway-)/.test(id))) && leg.modeLabel !== '步行'))) {
      warnings.push(name + ' → ' + leg.toName + ' 时段偏晚，请提前查末班车或末班船。');
    }
  }
  return warnings;
}

export function perkEstimate(evaluation: CustomTripEvaluation) {
  const selection = evaluation.preferences.perks;
  if (!selection || evaluation.missingFares) return;
  const plan = evaluation.singlePlans.find(p => p.id === selection.id);
  const list = getPassPerks(selection.id)?.perks.filter(item => selection.names.includes(item.name) && item.estValueJpy);
  if (!plan || !list?.length) return;
  const bonus = list.reduce((n, p) => n + (p.estValueJpy ?? 0), 0) * evaluation.travelers.adults;
  return { plan, list, bonus, saving: plan.savingJpy + bonus };
}
