import { formatCny, formatJpy } from '../data';
import { getPassBookingGuide } from '../data/booking-channels';
import { getCombinedPlanPerks } from '../data/pass-perks';
import { STATION_BY_ID } from '../data/map-topology';
import {
  formatDurationZh,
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
  const savesMoney = Boolean(best && best.savingJpy > 0);
  const savePct =
    savesMoney && best && evaluation.cashTotalJpy > 0
      ? Math.round((best.savingJpy / evaluation.cashTotalJpy) * 100)
      : 0;

  lines.push(`# GoToJapanPass 日本交通省钱攻略（${tripDays} 日 · 1 位成人）`);
  lines.push('');

  // Overview summary
  lines.push('## 一、核心省钱结论');
  lines.push('');
  lines.push(
    `- **行程规模**：共 ${stops.length} 站 · ${evaluation.legs.length} 段城际/市内交通 · 预计 ${tripDays} 天 · 累计纯乘车约 ${formatDurationZh(evaluation.totalDurationMinutes)}`
  );
  lines.push(
    `- **全程单买 / IC 卡参考总价**：${fmt(evaluation.cashTotalJpy)}`
  );

  if (savesMoney && best) {
    lines.push(
      `- **推荐最优方案**：**${best.passes.map((p) => p.name).join(' + ')}**`
    );
    lines.push(
      `- **方案实付总支出**：${fmt(best.totalCostJpy)}（通票 ${fmtShort(best.passCostJpy)}${best.surchargeJpy > 0 ? ` + 补特急券 ${fmtShort(best.surchargeJpy)}` : ''}${best.uncoveredCashJpy > 0 ? ` + 未覆盖单买 ${fmtShort(best.uncoveredCashJpy)}` : ''}）`
    );
    lines.push(`- **单人立省**：**${fmt(best.savingJpy)}（省 ${savePct}%）**`);
    lines.push('');
    lines.push('### 最佳通票启用窗口与购票规格');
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
    const fareNote = leg.isCustomFare
      ? `${fmtShort(leg.oneWayJpy)}（已微调，原估 ${fmtShort(leg.estimatedOneWayJpy)}）`
      : fmtShort(leg.oneWayJpy) + (leg.fareSource === 'estimate' ? '（里程估价）' :
        leg.sourceUrl ? '（[票价来源](' + leg.sourceUrl + ')）' : '（参考）');
    const covText = !bd
      ? '单买/IC卡'
      : bd.status === 'included'
        ? `✅ 全包（${bd.coveredByPassName}）`
        : bd.status === 'surcharge'
          ? `⚠️ 需补特急券 ${fmtShort(bd.surchargeJpy)}`
          : '➖ 未覆盖（单买）';
    const opText =
      leg.operators.length > 0
        ? `[${leg.operators.map((o) => o.shortName).join('·')}] `
        : '';
    lines.push(
      `| 第 ${leg.day} 天 | ${leg.fromName} → ${leg.toName} | ${opText}${leg.modeLabel} | 约 ${formatDurationZh(leg.durationMinutes)} / ${leg.distanceKm} km | ${fareNote} | ${covText} |`
    );
  });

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
