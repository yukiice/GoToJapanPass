import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  Scale,
  ArrowUpRight,
  AlertCircle,
  Ban,
  CheckCircle2,
  Map as MapIcon,
  Gift,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  EXPRESS_POLICY_LABELS,
  type PassItem,
} from '../types/pass';
import {
  formatCny,
  formatJpy,
  getCompactVariantLabel,
} from '../data';
import { getPassPerks } from '../data/pass-perks';
import { HighlightText } from './HighlightText';

interface PassCardProps {
  pass: PassItem;
  index: number;
  searchQuery: string;
  currency: 'JPY' | 'CNY';
  cnyRate: number;
  isCompared: boolean;
  canAddCompare: boolean;
  onSelect: (pass: PassItem) => void;
  onViewOnMap: (pass: PassItem) => void;
  onToggleCompare: (passId: string) => void;
  onCompareLimit: () => void;
  onDestinationClick: (dest: string) => void;
}

function getShortValidity(summary: string): string {
  return summary
    .replace('首次进站起连续 ', '')
    .replace('首次进站起 ', '')
    .replace(/（.*?）/g, '')
    .trim();
}

export function PassCard({
  pass,
  index,
  searchQuery,
  currency,
  cnyRate,
  isCompared,
  canAddCompare,
  onSelect,
  onViewOnMap,
  onToggleCompare,
  onCompareLimit,
  onDestinationClick,
}: PassCardProps) {
  const [variantIdx, setVariantIdx] = useState(0);
  const inlineVariants = pass.variants.slice(0, 3);
  const currentVariant = pass.variants[variantIdx] ?? pass.variants[0];
  const dailyJpy =
    currentVariant.days && currentVariant.days > 0
      ? Math.round(currentVariant.adultJpy / currentVariant.days)
      : null;

  const isSurcharge =
    pass.expressPolicy === 'surcharge_needed' ||
    pass.expressPolicy === 'mixed';

  const handleCardClick = () => {
    onSelect(pass);
  };

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(pass);
    }
  };

  const handleCompareClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isCompared && !canAddCompare) {
      onCompareLimit();
      return;
    }
    onToggleCompare(pass.id);
  };

  return (
    <motion.article
      layout="position"
      role="button"
      tabIndex={0}
      onClick={handleCardClick}
      onKeyDown={handleCardKeyDown}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{
        duration: 0.26,
        delay: Math.min(index * 0.022, 0.18),
        ease: [0.22, 1, 0.36, 1],
      }}
      whileHover={{ y: -4 }}
      className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border bg-white transition-all duration-200 ${
        isCompared
          ? 'border-[#1B365D] shadow-[0_10px_30px_-12px_rgba(27,54,93,0.24)] ring-1 ring-[#1B365D]/15'
          : 'border-[#E7E5E0] shadow-[0_2px_10px_-4px_rgba(28,25,23,0.06)] hover:border-[#1B365D]/40 hover:shadow-[0_18px_36px_-16px_rgba(27,54,93,0.18)]'
      }`}
    >
      {/* Top authentic Japanese railway brand accent line */}
      <div
        className="h-1.5 w-full shrink-0 transition-opacity group-hover:opacity-95"
        style={{ backgroundColor: pass.brandColor }}
      />

      {/* UPPER STUB: Consistent min-height so ticket perforation lines align evenly across rows */}
      <div className="flex min-h-[214px] flex-col justify-between p-5 pb-4">
        <div>
          {/* Meta row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="inline-flex shrink-0 items-center rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white"
                style={{ backgroundColor: pass.brandColor }}
              >
                {pass.code}
              </span>
              <span className="truncate text-xs font-medium text-[#78716C]">
                <HighlightText text={pass.issuer} query={searchQuery} />
              </span>
              {pass.updateTag && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#C9402C]/10 px-2 py-0.5 text-[10px] font-semibold text-[#C9402C]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#C9402C]" />
                  {pass.updateTag}
                </span>
              )}
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={handleCompareClick}
              title={
                isCompared
                  ? '移出对比'
                  : canAddCompare
                    ? '加入横向对比（最多 4 款）'
                    : '已选满 4 款，点击查看提示'
              }
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${
                isCompared
                  ? 'bg-[#1B365D] text-white shadow-xs hover:bg-[#142847]'
                  : canAddCompare
                    ? 'border border-[#E7E5E0] bg-[#FAF9F6] text-[#57534E] hover:border-[#1B365D] hover:bg-[#1B365D]/8 hover:text-[#1B365D]'
                    : 'border border-[#E7E5E0] bg-[#FAF9F6] text-[#A8A29E] hover:border-amber-300 hover:text-amber-700'
              }`}
            >
              {isCompared ? (
                <>
                  <Check className="h-3 w-3" />
                  已选
                </>
              ) : (
                <>
                  <Scale className="h-3 w-3" />
                  对比
                </>
              )}
            </motion.button>
          </div>

          {/* Title block — fixed 2-line slot so variant pills & ticket perforation align across every row */}
          <div className="mt-2.5">
            <h3 className="line-clamp-2 min-h-[44px] text-[16px] font-bold leading-[22px] tracking-tight text-[#1C1917] transition-colors group-hover:text-[#1B365D]">
              <HighlightText text={pass.name} query={searchQuery} />
            </h3>
            <p className="mt-0.5 truncate text-xs text-[#A8A29E]">
              <HighlightText text={pass.jaName} query={searchQuery} />
            </p>
          </div>

          {/* Inline Variant Switcher (or subtle single-variant indicator so card vertical rhythm stays aligned) */}
          <div className="mt-3 flex min-h-[28px] flex-wrap items-center gap-1">
            {inlineVariants.length > 1 ? (
              <>
                {inlineVariants.map((v, idx) => {
                  const active = idx === variantIdx;
                  return (
                    <button
                      key={v.label}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setVariantIdx(idx);
                      }}
                      className={`relative cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? 'text-[#1B365D]'
                          : 'bg-[#FAF9F6] text-[#78716C] hover:bg-[#EDEAE4] hover:text-[#1C1917]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={`variant-pill-${pass.id}`}
                          transition={{
                            type: 'spring',
                            stiffness: 480,
                            damping: 34,
                          }}
                          className="absolute inset-0 rounded-lg bg-[#1B365D]/12 ring-1 ring-inset ring-[#1B365D]/25"
                        />
                      )}
                      <span className="relative z-10 block max-w-[110px] truncate">
                        {getCompactVariantLabel(v.label)}
                      </span>
                    </button>
                  );
                })}
                {pass.variants.length > 3 && (
                  <span className="rounded-lg px-1.5 py-1 text-[11px] font-medium text-[#A8A29E] transition-colors group-hover:text-[#1B365D]">
                    +{pass.variants.length - 3}种
                  </span>
                )}
              </>
            ) : (
              <span className="inline-flex items-center rounded-lg bg-[#FAF9F6] px-2 py-0.5 text-[11px] font-medium text-[#78716C] ring-1 ring-inset ring-[#EFECE6]">
                {getCompactVariantLabel(currentVariant.label)}
              </span>
            )}
          </div>
        </div>

        {/* Animated Price Display */}
        <div className="mt-3 flex items-end justify-between gap-2">
          <div className="min-h-[42px]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${currentVariant.label}-${currency}`}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
              >
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[24px] font-extrabold leading-none tracking-tight text-[#1C1917]">
                    {currency === 'JPY'
                      ? formatJpy(currentVariant.adultJpy)
                      : formatCny(currentVariant.adultJpy, cnyRate)}
                  </span>
                  <span className="text-[11px] font-medium text-[#78716C]">
                    {currency === 'JPY' ? '日元' : 'RMB 约'}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-[#78716C]">
                  <span>
                    {currency === 'JPY'
                      ? `约 ${formatCny(currentVariant.adultJpy, cnyRate)} RMB`
                      : `官方价 ${formatJpy(currentVariant.adultJpy)}`}
                  </span>
                  {dailyJpy && (
                    <>
                      <span className="text-[#D6D3CD]">·</span>
                      <span className="font-semibold text-[#1B365D]">
                        {currency === 'JPY'
                          ? `${formatJpy(dailyJpy)}/日`
                          : `${formatCny(dailyJpy, cnyRate)}/日`}
                      </span>
                    </>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex flex-col items-end gap-1 text-right">
            <span
              title={pass.validitySummary}
              className="max-w-[148px] truncate rounded-md bg-[#FAF9F6] px-2 py-0.5 text-[11px] font-semibold text-[#44403C] ring-1 ring-inset ring-[#E7E5E0]"
            >
              {getShortValidity(pass.validitySummary)}
            </span>
            <span
              className={`text-[10px] font-semibold ${
                pass.expressPolicy === 'included'
                  ? 'text-emerald-700'
                  : isSurcharge
                    ? 'text-amber-700'
                    : 'text-[#78716C]'
              }`}
            >
              {EXPRESS_POLICY_LABELS[pass.expressPolicy]}
            </span>
          </div>
        </div>
      </div>

      {/* Perforated Japanese Ticket Divider */}
      <div className="relative flex items-center px-4">
        <span className="absolute -left-2.5 h-5 w-5 rounded-full border border-[#E7E5E0] bg-[#FAF9F6] transition-colors group-hover:border-[#1B365D]/35" />
        <div className="w-full border-t border-dashed border-[#E7E5E0]" />
        <span className="absolute -right-2.5 h-5 w-5 rounded-full border border-[#E7E5E0] bg-[#FAF9F6] transition-colors group-hover:border-[#1B365D]/35" />
      </div>

      {/* LOWER STUB: Coverage + Exclusions + Destinations */}
      <div className="flex flex-1 flex-col p-5 pt-4">
        <div className="space-y-2 text-xs leading-relaxed">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <p className="line-clamp-2 text-[#44403C]">
              <HighlightText
                text={pass.includedLines.join('；')}
                query={searchQuery}
              />
            </p>
          </div>

          {isSurcharge && pass.surchargeNotes[0] ? (
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <p className="line-clamp-1 text-amber-800/90">
                {pass.surchargeNotes[0]}
              </p>
            </div>
          ) : pass.exclusions[0] ? (
            <div className="flex items-start gap-2">
              <Ban className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C9402C]/75" />
              <p className="line-clamp-1 text-[#78716C]">
                {pass.exclusions[0]}
              </p>
            </div>
          ) : null}
          {(() => {
            const perk = getPassPerks(pass.id);
            if (!perk) return null;
            return (
              <div className="flex items-start gap-2 rounded-lg bg-amber-50/90 px-2 py-1 text-[11px] font-semibold text-amber-900">
                <Gift className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C9402C]" />
                <span className="line-clamp-1">{perk.badgeText}</span>
              </div>
            );
          })()}
        </div>

        {/* Clickable destination chips */}
        <div className="mt-3.5 flex flex-wrap gap-1">
          {pass.keyDestinations.slice(0, 5).map((dest) => (
            <button
              key={dest}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDestinationClick(dest);
              }}
              title={`搜索所有可到「${dest}」的通票`}
              className="cursor-pointer rounded-md bg-[#F5F3EF] px-2 py-0.5 text-[11px] font-medium text-[#57534E] transition-all hover:bg-[#1B365D] hover:text-white active:scale-95"
            >
              <HighlightText text={dest} query={searchQuery} />
            </button>
          ))}
          {pass.keyDestinations.length > 5 && (
            <span className="px-1 py-0.5 text-[11px] text-[#A8A29E]">
              +{pass.keyDestinations.length - 5}
            </span>
          )}
        </div>

        {/* Footer CTA */}
        <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-[#A8A29E]">
              {CATEGORY_LABELS[pass.category]}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onViewOnMap(pass);
              }}
              title="在地图上查看覆盖线路与避坑段"
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#E7E5E0] bg-[#FAF9F6] px-2 py-0.5 text-[11px] font-semibold text-[#57534E] transition hover:border-[#1B365D] hover:bg-[#1B365D] hover:text-white active:scale-95"
            >
              <MapIcon className="h-3 w-3" />
              地图
            </button>
          </div>
          <span className="inline-flex items-center gap-1 font-semibold text-[#1B365D] transition-all">
            完整线路与价目
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </div>
      </div>
    </motion.article>
  );
}
