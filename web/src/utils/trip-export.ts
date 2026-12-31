import { perkEstimate, scheduleWarnings } from '../data/trip-insights';
import { travelersLabel } from '../data/travelers';
import { formatCny, formatJpy } from '../data';
import { getPassBookingGuide } from '../data/booking-channels';
import { getCombinedPlanPerks } from '../data/pass-perks';
import { STATION_BY_ID } from '../data/map-topology';
import {
  formatDurationZh,
  groupLegFare,
  needsFare,
  type CustomTripEvaluation,
  type TripStop,
} from '../data/station-trip-engine';

export interface ExportItineraryParams {
  stops: TripStop[];
  tripDays: number;
  evaluation: CustomTripEvaluation;
  currency: 'JPY' | 'CNY';
  cnyRate: number;
  shareUrl?: string;
}

/**
 * Generate a clean, ready-to-paste Markdown travel transit & savings guide
 * (1-adult standard pricing, sliding-window activation schedule, day-by-day leg breakdown).
 */
export function buildItineraryMarkdown({
  stops,
  tripDays,
  evaluation,
  currency,
  cnyRate,
  shareUrl,
}: ExportItineraryParams): string {
  const fmt = (jpy: number) =>
    currency === 'JPY'
      ? `${formatJpy(jpy)}（约 ${formatCny(jpy, cnyRate)}）`
      : `${formatCny(jpy, cnyRate)}（${formatJpy(jpy)}）`;

  const fmtShort = (jpy: number) =>
    currency === 'JPY' ? formatJpy(jpy) : formatCny(jpy, cnyRate);

  const lines: string[] = [];
  const best = evaluation.bestPlan;
  const held = evaluation.preferences.held;
  const savesMoney = Boolean(best && best.savingJpy > 0);
  const savePct =
    savesMoney && best && evaluation.cashTotalJpy > 0
      ? Math.round((best.savingJpy / evaluation.cashTotalJpy) * 100)
      : 0;

  lines.push(`# GoToJapanPass 日本交通省钱攻略（${tripDays} 日 · ${travelersLabel(evaluation.travelers)}）`);
  if (evaluation.travelers.children > 0) lines.push('', '> 缺少儿童价或手动改价时，儿童票按成人半价估算。');
  lines.push('');

  if (evaluation.legs.some(l => !l.routeSteps.length)) lines.push('> 自理路段不计入车程和通票覆盖，未补价的费用不计入合计。', '');
  if (held) lines.push('> 已购 ' + held.variant + '，第 ' + held.day + ' 天' + (held.time ? ' ' + held.time : '') + ' 启用。以下仅计算另付费用，未扣除原购票成本。', '');
  const perks = perkEstimate(evaluation);
  if (perks) lines.push('> ' + perks.plan.passes[0].name + ' · ' + perks.list.map(p => p.name).join('、') +
    '，含景点优惠后相对单买共' + (perks.saving >= 0 ? '省 ' : '多付 ') + fmtShort(Math.abs(perks.saving)), '');
  for (const warning of scheduleWarnings(evaluation.legs)) lines.push('> ' + warning, '');
  // Overview summary
  lines.push('## 一、核心省钱结论');
  lines.push('');
  lines.push(
    `- **行程规模**：共 ${stops.length} 站 · ${evaluation.legs.length} 段城际/市内交通 · 预计 ${tripDays} 天 · 累计纯乘车约 ${formatDurationZh(evaluation.totalDurationMinutes)}`
  );
  lines.push(
    `- **${evaluation.missingFares ? '已知交通费用小计' : '全程单买 / IC 卡参考总价'}**：${fmt(evaluation.cashTotalJpy)}`
  );

  if (evaluation.missingFares) {
    lines.push(`- 有 ${evaluation.missingFares} 段交通待补价，补齐后可比较全程费用。`);
  } else if (savesMoney && best) {
    lines.push(
      `- **${held ? '已购通票' : '推荐方案'}**：**${best.passes.map((p) => p.name).join(' + ')}**`
    );
    lines.push(
      `- **${held ? '全程另付' : '方案实付总支出'}**：${fmt(best.totalCostJpy)}（${held ? '不含已付票款' : '通票 ' + fmtShort(best.passCostJpy)}${best.surchargeJpy > 0 ? ` + 补特急券 ${fmtShort(best.surchargeJpy)}` : ''}${best.uncoveredCashJpy > 0 ? ` + 未覆盖单买 ${fmtShort(best.uncoveredCashJpy)}` : ''}）`
    );
    lines.push(`- **预计节省**：**${fmt(best.savingJpy)}（省 ${savePct}%）**`);
    lines.push('');
    lines.push(held ? '### 已购票种与有效时间' : '### 最佳通票启用窗口与购票规格');
    lines.push('');
    best.activationWindows.forEach((win, i) => {
      const passObj = best.passes[i];
      const guide = passObj ? getPassBookingGuide(passObj) : null;
      const surchargeTip =
        passObj?.surchargeNotes?.[0] ?? '通票包含区间内直接刷卡/走人工通道';
      lines.push(
        `- **${win.passName}**（${win.variantLabel}）→ **${win.label}**`
      );
      if (guide) {
        lines.push(
          `  - 预约规则：${guide.seatPolicy.badge}（${guide.seatPolicy.advanceWindow}）`
        );
        lines.push(`  - 取票方式：${guide.pickupMethod}`);
        if (guide.officialLinks[0]) {
          lines.push(
            `  - 官方直达：[${guide.officialLinks[0].label}](${guide.officialLinks[0].url})`
          );
        }
      }
      lines.push(`  - 乘车提示：${surchargeTip}`);
    });
    const planPerks = getCombinedPlanPerks(best.passes.map((p) => p.id));
    if (planPerks.items.length > 0) {
      lines.push('');
      lines.push('### 附带景点免票与折扣福利（未计入上方纯交通差额）');
      lines.push('');
      for (const pk of planPerks.items) {
        lines.push(`- **${pk.badgeText}**：${pk.headline}`);
      }
    }
  } else if (held) {
    lines.push('- 已购通票未抵扣本次行程，全程另付 ' + fmt(evaluation.cashTotalJpy) + '。请核对启用日期和适用区间。');
  } else {
    lines.push(
      `- **推荐结论**：**直接刷 IC 卡（Suica / ICOCA / PASMO）或单买车票最省钱**，购买大额周游券反而更贵。`
    );
  }

  if (evaluation.nationalJrBenchmark) {
    const nat = evaluation.nationalJrBenchmark;
    lines.push(
      nat.savingJpy > 0
        ? `- **全国版 JR Pass 实测标尺**：可回本并省 ${fmtShort(nat.savingJpy)}（仍建议核对区域券组合是否更优）`
        : `- **全国版 JR Pass 避坑提示**：本行程买全国版 JR Pass（起步 ¥50,000）将**倒亏 ${fmtShort(Math.abs(nat.savingJpy))}**，请勿盲买`
    );
  }

  lines.push('');
  lines.push('## 二、按天行程交通明细');
  if (evaluation.startDate) lines.push('出发日期 ' + evaluation.startDate + '（日本当地时间）', '');
  lines.push('');

  // Stops route chain
  const stopChain = stops
    .map((s) => {
      const st = STATION_BY_ID[s.stationId];
      const name = st ? st.name.replace(/（.*?）/g, '').trim() : s.stationId;
      return `D${s.day} ${name}`;
    })
    .join(' → ');
  if (stopChain) {
    lines.push(`> 路线串联：${stopChain}`);
    lines.push('');
  }

  if (evaluation.dailyPace.length > 0) {
    lines.push(
      `> 每日车程节奏：${evaluation.dailyPace.map((dp) => `D${dp.day} ${formatDurationZh(dp.totalMinutes)}(${dp.paceLabel})`).join(' · ')}`
    );
    lines.push('');
  }

  lines.push('| 天数 | 区间 | 交通方式 | 耗时 / 距离 | 单买参考 | 通票覆盖情况 |');
  lines.push('| :---: | :--- | :--- | ---: | ---: | :--- |');

  evaluation.legs.forEach((leg, idx) => {
    const bd = savesMoney && best ? best.legBreakdown[idx] : undefined;
    const fareNote = needsFare(leg) ? '待补价'
      : leg.fareSource === 'missing' ? fmtShort(groupLegFare(leg, evaluation.travelers)) + '（手动填写）'
      : leg.isCustomFare
      ? `${fmtShort(groupLegFare(leg, evaluation.travelers))}（已微调，原成人单价 ${fmtShort(leg.estimatedOneWayJpy)}）`
      : fmtShort(groupLegFare(leg, evaluation.travelers)) + (leg.fareSource === 'estimate' ? '（里程估价）' :
        leg.sourceUrl ? '（[' + (leg.fareSource === 'reference' ? 'Yahoo! 路线参考' : '运营商票价') + ' · ' + leg.fareCheckedAt + '](' + leg.sourceUrl + ')）' : '（参考）');
    const covText = !leg.routeSteps.length ? '交通自理' : !bd
      ? '单买/IC卡'
      : bd.status === 'included'
        ? bd.cashJpy > 0 ? `成人已覆盖，儿童另购 ${fmtShort(bd.cashJpy)}` : `✅ 全包（${bd.coveredByPassName}）`
        : bd.status === 'surcharge'
          ? `⚠️ 需补特急券 ${fmtShort(bd.surchargeJpy)}`
          : '➖ 未覆盖（单买）';
    const opText =
      leg.operators.length > 0
        ? `[${leg.operators.map((o) => o.shortName).join('·')}] `
        : '';
    const duration = leg.routeSteps.length ? `约 ${formatDurationZh(leg.durationMinutes)} / ${leg.distanceKm} km` : '—';
    lines.push(
      `| 第 ${leg.day} 天${leg.time ? ' ' + leg.time : ''} | ${leg.fromName} → ${leg.toName} | ${opText}${leg.modeLabel} | ${duration} | ${fareNote} | ${covText} |`
    );
  });

  const notes = [...new Set(evaluation.legs.map(leg => leg.fareNote).filter(Boolean))];
  if (notes.length) {
    lines.push('', '### 换乘与费用提醒', ...notes.map(note => '- ' + note));
  }

  if (evaluation.plans.length > 0) {
    lines.push('');
    lines.push(`## 三、候选方案横向对比（Top ${evaluation.plans.length}）`);
    lines.push('');
    lines.push('| 排名 | 通票 / 组合方案 | 建议启用窗口 | 方案总支出 | 对比单买 | 覆盖段数 |');
    lines.push('| :---: | :--- | :--- | ---: | ---: | :---: |');
    evaluation.plans.forEach((plan, idx) => {
      const winText =
        plan.activationWindows
          .map((w) =>
            plan.passes.length > 1
              ? `${w.passName.replace(/（.*?）/g, '')}:${w.label}`
              : w.label
          )
          .join('；') || '-';
      const diffText =
        plan.savingJpy > 0
          ? `省 ${fmtShort(plan.savingJpy)}`
          : `贵 ${fmtShort(Math.abs(plan.savingJpy))}`;
      lines.push(
        `| #${idx + 1} | ${plan.passes.map((p) => p.name).join(' + ')} | ${winText} | ${fmtShort(plan.totalCostJpy)} | ${diffText} | ${plan.coveredLegCount}/${plan.totalLegCount} |`
      );
    });
  }

  if (shareUrl) {
    lines.push('');
    lines.push('---');
    lines.push(`🔗 在线交互地图与实时行程链接：${shareUrl}`);
  }

  return lines.join('\n');
}
