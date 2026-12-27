import { FavoriteButton } from './Favorites';
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  CheckCircle2,
  AlertCircle,
  Ban,
  Ticket,
  Users,
  Calendar,
  MapPin,
  Scale,
  Check,
  Minus,
  Plus,
  Calculator,
  Copy,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Clock,
  BookmarkCheck,
  Gift,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  ELIGIBILITY_LABELS,
  EXPRESS_POLICY_LABELS,
  REGION_LABELS,
  type PassItem,
} from '../types/pass';
import { formatCny, formatJpy } from '../data';
import { SOURCED_FARES } from '../data/sourced-fares';
import { getPassBookingGuide } from '../data/booking-channels';
import { getPassPerks } from '../data/pass-perks';
import { JapanPassMap } from './JapanPassMap';

interface PassDetailDrawerProps {
  pass: PassItem | null;
  currency: 'JPY' | 'CNY';
  cnyRate: number;
  isCompared: boolean;
  canAddCompare: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  positionLabel?: string;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onToggleCompare: (passId: string) => void;
  onCompareLimit: () => void;
  onCopied: (passName: string) => void;
  onDestinationClick: (dest: string) => void;
  onExpandToMap: (pass: PassItem) => void;
}

export function PassDetailDrawer({
  pass,
  currency,
  cnyRate,
  isCompared,
  canAddCompare,
  hasPrev,
  hasNext,
  positionLabel,
  onPrev,
  onNext,
  onClose,
  onToggleCompare,
  onCompareLimit,
  onCopied,
  onDestinationClick,
  onExpandToMap,
}: PassDetailDrawerProps) {
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [justCopied, setJustCopied] = useState(false);

  // Reset selected variant, headcount (1 adult), and copy state when opening a different pass
  useEffect(() => {
    setSelectedVariantIdx(0);
    setAdults(1);
    setChildren(0);
    setJustCopied(false);
  }, [pass?.id]);

  // Keyboard shortcuts (Escape / ArrowLeft / ArrowRight) & scroll lock
  useEffect(() => {
    if (!pass) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && hasPrev) {
        onPrev();
      } else if (e.key === 'ArrowRight' && hasNext) {
        onNext();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [pass, onClose, hasPrev, hasNext, onPrev, onNext]);

  const activeVariant = pass
    ? (pass.variants[selectedVariantIdx] ?? pass.variants[0])
    : null;
  const hasSeparateChildPrice = activeVariant?.childJpy !== undefined;
  const shuttle = pass?.id === 'okinawa-shuttle-two';
  const childUnitJpy = shuttle
    ? SOURCED_FARES['churaumi-aquarium|oka'].childJpy! * 2
    : activeVariant?.childJpy ?? activeVariant?.adultJpy ?? 0;
  const totalJpy = activeVariant
    ? activeVariant.adultJpy * adults + childUnitJpy * children
    : 0;

  const handleCopySummary = async () => {
    if (!pass || !activeVariant) return;
    const summary = [
      `【${pass.name}】(${pass.jaName})`,
      `• 发行方：${pass.issuer} | 有效期：${pass.validitySummary}`,
      `• 参考价（${activeVariant.label}）：成人 ${formatJpy(activeVariant.adultJpy)}（约 ${formatCny(activeVariant.adultJpy, cnyRate)} RMB）${
        activeVariant.childJpy ? ` / 儿童 ${formatJpy(activeVariant.childJpy)}` : ''
      }`,
      `• 包含线路：${pass.includedLines.join('；')}`,
      pass.surchargeNotes.length > 0
        ? `• 补票提示：${pass.surchargeNotes.join('；')}`
        : '',
      pass.exclusions.length > 0
        ? `• 不包含：${pass.exclusions.join('；')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      setJustCopied(true);
      onCopied(pass.name);
      window.setTimeout(() => setJustCopied(false), 1800);
    } catch {
      onCopied(pass.name);
    }
  };

  return (
    <AnimatePresence>
      {pass && activeVariant && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${pass.name} 详情`}
          className="fixed inset-0 z-50 flex justify-end"
        >
          {/* Blurred warm backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 cursor-pointer bg-[#1C1917]/40 backdrop-blur-[3px]"
            onClick={onClose}
          />

          {/* Spring slide-over sheet */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-[#FAF9F6] shadow-2xl"
          >
            {/* Brand rail accent */}
            <div
              className="h-1.5 w-full shrink-0"
              style={{ backgroundColor: pass.brandColor }}
            />

            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[#E7E5E0] bg-white px-6 py-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="rounded px-1.5 py-0.5 font-mono text-[11px] font-bold text-white"
                    style={{ backgroundColor: pass.brandColor }}
                  >
                    {pass.code}
                  </span>
                  <span className="text-xs font-medium text-[#78716C]">
                    {CATEGORY_LABELS[pass.category]} ·{' '}
                    {EXPRESS_POLICY_LABELS[pass.expressPolicy]}
                  </span>
                  <FavoriteButton item={'pass:' + pass.id} />
                  {pass.updateTag && (
                    <span className="rounded-full bg-[#C9402C]/10 px-2 py-0.5 text-[11px] font-semibold text-[#C9402C]">
                      {pass.updateTag}
                    </span>
                  )}
                </div>
                <h2 className="mt-2 text-xl font-extrabold tracking-tight text-[#1C1917]">
                  {pass.name}
                </h2>
                <p className="mt-0.5 text-xs text-[#78716C]">
                  {pass.jaName}
                  {pass.enName ? ` · ${pass.enName}` : ''}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={handleCopySummary}
                  title="复制通票价目与线路摘要"
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all ${
                    justCopied
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                      : 'border-[#E7E5E0] bg-[#FAF9F6] text-[#57534E] hover:border-[#1B365D]/40 hover:bg-[#1B365D]/8 hover:text-[#1B365D]'
                  }`}
                >
                  {justCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      已复制
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      复制摘要
                    </>
                  )}
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={onClose}
                  aria-label="关闭详情"
                  className="rounded-full border border-[#E7E5E0] bg-[#FAF9F6] p-2 text-[#57534E] transition-all hover:border-[#1C1917]/30 hover:bg-[#EDEAE4] hover:text-[#1C1917]"
                >
                  <X className="h-4 w-4" />
                </motion.button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {/* Key metadata trio */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-[#E7E5E0] bg-white p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#78716C]">
                    <Calendar className="h-3.5 w-3.5 text-[#1B365D]" />
                    有效期
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#1C1917]">
                    {pass.validitySummary}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E7E5E0] bg-white p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#78716C]">
                    <Users className="h-3.5 w-3.5 text-[#1B365D]" />
                    购买资格
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#1C1917]">
                    {ELIGIBILITY_LABELS[pass.eligibility]}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E7E5E0] bg-white p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#78716C]">
                    <Ticket className="h-3.5 w-3.5 text-[#1B365D]" />
                    发行方与形态
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#1C1917]">
                    {pass.issuer}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#78716C]">
                    {pass.ticketFormats.join(' / ')}
                  </div>
                </div>
              </div>

              {/* Price Table + Interactive Group Calculator */}
              <section className="overflow-hidden rounded-2xl border border-[#E7E5E0] bg-white">
                <div className="flex items-center justify-between border-b border-[#F1EFEA] px-4 py-3">
                  <h3 className="text-sm font-bold text-[#1C1917]">
                    官方价目表（点选规格可实时算总价）
                  </h3>
                  <span className="text-[11px] text-[#78716C]">
                    儿童一般为 6–11 岁
                  </span>
                </div>

                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#F1EFEA] bg-[#FAF9F6] text-[11px] font-semibold text-[#78716C]">
                      <th className="px-4 py-2.5">版本 / 规格</th>
                      <th className="px-3 py-2.5 text-right">成人</th>
                      <th className="px-3 py-2.5 text-right">儿童</th>
                      <th className="px-4 py-2.5 text-right">日均约</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F5F3EF]">
                    {pass.variants.map((v, idx) => {
                      const isSelected = idx === selectedVariantIdx;
                      const daily =
                        v.days && v.days > 0
                          ? Math.round(v.adultJpy / v.days)
                          : null;
                      return (
                        <tr
                          key={v.label}
                          onClick={() => setSelectedVariantIdx(idx)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[#1B365D]/[0.07]'
                              : 'hover:bg-[#F5F3EF]'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                  isSelected
                                    ? 'border-[#1B365D] bg-[#1B365D] text-white'
                                    : 'border-[#D6D3CD] bg-white'
                                }`}
                              >
                                {isSelected && <Check className="h-2.5 w-2.5" />}
                              </span>
                              <div>
                                <div className="font-semibold text-[#1C1917]">
                                  {v.label}
                                </div>
                                {v.note && (
                                  <div className="text-[11px] text-[#78716C]">
                                    {v.note}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right">
                            <div className="font-bold text-[#1C1917]">
                              {currency === 'JPY'
                                ? formatJpy(v.adultJpy)
                                : formatCny(v.adultJpy, cnyRate)}
                            </div>
                            <div className="text-[11px] text-[#78716C]">
                              {currency === 'JPY'
                                ? `约 ${formatCny(v.adultJpy, cnyRate)}`
                                : formatJpy(v.adultJpy)}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right text-xs text-[#57534E]">
                            {v.childJpy
                              ? currency === 'JPY'
                                ? formatJpy(v.childJpy)
                                : formatCny(v.childJpy, cnyRate)
                              : '—'}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-bold text-[#1B365D]">
                            {daily
                              ? currency === 'JPY'
                                ? `${formatJpy(daily)}/日`
                                : `${formatCny(daily, cnyRate)}/日`
                              : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* Interactive Group Cost Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-[#E7E5E0] bg-[#FAF9F6] px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#1B365D]">
                      <Calculator className="h-3.5 w-3.5" />
                      同行算价
                    </span>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[#57534E]">成人</span>
                      <div className="inline-flex items-center overflow-hidden rounded-lg border border-[#E7E5E0] bg-white">
                        <button
                          type="button"
                          disabled={adults <= (children === 0 ? 1 : 0)}
                          onClick={() =>
                            setAdults((n) =>
                              Math.max(children === 0 ? 1 : 0, n - 1)
                            )
                          }
                          aria-label="减少成人数"
                          className="p-1.5 text-[#57534E] transition hover:bg-[#F5F3EF] hover:text-[#1C1917] disabled:opacity-30"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-6 text-center font-mono font-bold text-[#1C1917]">
                          {adults}
                        </span>
                        <button
                          type="button"
                          disabled={adults >= 8}
                          onClick={() => setAdults((n) => Math.min(8, n + 1))}
                          aria-label="增加成人数"
                          className="p-1.5 text-[#57534E] transition hover:bg-[#F5F3EF] hover:text-[#1C1917] disabled:opacity-30"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[#57534E]">儿童</span>
                      <div className="inline-flex items-center overflow-hidden rounded-lg border border-[#E7E5E0] bg-white">
                        <button
                          type="button"
                          disabled={children <= 0}
                          onClick={() => {
                            setChildren((n) => {
                              const next = Math.max(0, n - 1);
                              if (next === 0 && adults === 0) setAdults(1);
                              return next;
                            });
                          }}
                          aria-label="减少儿童数"
                          className="p-1.5 text-[#57534E] transition hover:bg-[#F5F3EF] hover:text-[#1C1917] disabled:opacity-30"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-6 text-center font-mono font-bold text-[#1C1917]">
                          {children}
                        </span>
                        <button
                          type="button"
                          disabled={children >= 6}
                          onClick={() => setChildren((n) => Math.min(6, n + 1))}
                          aria-label="增加儿童数"
                          className="p-1.5 text-[#57534E] transition hover:bg-[#F5F3EF] hover:text-[#1C1917] disabled:opacity-30"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-[11px] text-[#78716C]">
                      预计总计（{activeVariant.label}）
                    </div>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={totalJpy}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.14 }}
                        className="flex items-baseline justify-end gap-2"
                      >
                        <span className="text-lg font-extrabold text-[#1C1917]">
                          {formatJpy(totalJpy)}
                        </span>
                        <span className="text-xs font-semibold text-[#1B365D]">
                          约 {formatCny(totalJpy, cnyRate)} RMB
                        </span>
                      </motion.div>
                    </AnimatePresence>
                    {children > 0 && !hasSeparateChildPrice && (
                      <div className="mt-0.5 text-[10px] text-amber-700">
                        {shuttle ? '儿童按那霸机场至美丽海水族馆往返普通票计算' : '该规格无独立儿童票，儿童暂按成人价计'}
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* Embedded Live Mini Coverage Map */}
              <section className="overflow-hidden rounded-2xl border border-[#E7E5E0] bg-white">
                <div className="flex items-center justify-between border-b border-[#F1EFEA] px-4 py-2.5">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#1C1917]">
                    <MapPin className="h-4 w-4 text-[#1B365D]" />
                    覆盖线路地图预览
                  </h3>
                  <span className="text-[11px] text-[#78716C]">
                    可缩放拖拽 · 悬停线路看补票规则
                  </span>
                </div>
                <JapanPassMap
                  selectedPassIds={[pass.id]}
                  compact
                  onExpandToFullMap={() => onExpandToMap(pass)}
                  className="h-[240px] w-full"
                />
              </section>

              {/* Included lines */}
              <section className="rounded-2xl border border-[#E7E5E0] bg-white p-5">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  包含线路与覆盖范围
                </h3>
                <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#44403C]">
                  {pass.includedLines.map((line, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Surcharge & Exclusions */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {pass.surchargeNotes.length > 0 && (
                  <section className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <AlertCircle className="h-4 w-4 text-amber-600" />
                      补票与使用提示
                    </h3>
                    <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-amber-950/90">
                      {pass.surchargeNotes.map((note, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-600" />
                          <span>{note}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {pass.exclusions.length > 0 && (
                  <section className="rounded-2xl border border-rose-200/70 bg-rose-50/40 p-4">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold text-[#9F1239]">
                      <Ban className="h-4 w-4 text-[#C9402C]" />
                      不包含与避坑提醒
                    </h3>
                    <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#881337]/90">
                      {pass.exclusions.map((ex, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#C9402C]" />
                          <span>{ex}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>

              {/* Attraction Free-Entry & Discount Perks (if applicable) */}
              {(() => {
                const perkData = getPassPerks(pass.id);
                if (!perkData) return null;
                return (
                  <section className="rounded-2xl border border-amber-200 bg-amber-50/45 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-amber-950">
                        <Gift className="h-4 w-4 text-[#C9402C]" />
                        附带景点免票与体验福利
                      </h3>
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
                        {perkData.badgeText}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-amber-950/85">
                      {perkData.headline}
                    </p>
                    <div className="mt-3 space-y-2">
                      {perkData.perks.map((item) => (
                        <div
                          key={item.name}
                          className="flex items-start justify-between gap-3 rounded-xl border border-amber-200/70 bg-white/90 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#1C1917]">
                              {item.name}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#57534E]">
                              {item.detail}
                            </div>
                          </div>
                          {item.estValueJpy && (
                            <span className="shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[10.5px] font-bold text-emerald-700">
                              约值{' '}
                              {currency === 'JPY'
                                ? formatJpy(item.estValueJpy)
                                : formatCny(item.estValueJpy, cnyRate)}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })()}

              {/* 2026 Official Booking & Seat Reservation Direct Guide */}
              {(() => {
                const guide = getPassBookingGuide(pass);
                return (
                  <section className="rounded-2xl border border-[#1B365D]/20 bg-white p-5 shadow-[0_2px_12px_-6px_rgba(27,54,93,0.12)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-[#1B365D]">
                        <BookmarkCheck className="h-4 w-4 text-[#C9402C]" />
                        2026 官方购票与指定席预约指引
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                          guide.seatPolicy.level === 'required'
                            ? 'bg-rose-50 text-[#C9402C]'
                            : guide.seatPolicy.level === 'recommended'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {guide.seatPolicy.badge}
                      </span>
                    </div>

                    {/* Official Direct Links */}
                    <div className="mt-3 space-y-2">
                      {guide.officialLinks.map((lnk) => (
                        <a
                          key={lnk.url}
                          href={lnk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex items-center justify-between gap-3 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] px-3.5 py-2.5 transition hover:border-[#1B365D] hover:bg-[#1B365D]/[0.04]"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#1B365D] group-hover:underline">
                              {lnk.label}
                            </div>
                            <div className="mt-0.5 text-[11px] leading-snug text-[#57534E]">
                              {lnk.note}
                            </div>
                          </div>
                          <ExternalLink className="h-4 w-4 shrink-0 text-[#78716C] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#1B365D]" />
                        </a>
                      ))}
                    </div>

                    {/* Reservation Window & Pickup Details */}
                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="rounded-xl bg-[#FAF9F6] p-3 text-xs">
                        <div className="flex items-center gap-1 font-bold text-[#1C1917]">
                          <Clock className="h-3.5 w-3.5 text-[#1B365D]" />
                          预约窗口与规则
                        </div>
                        <div className="mt-1 text-[11px] font-semibold text-[#1B365D]">
                          {guide.seatPolicy.advanceWindow}
                        </div>
                        <p className="mt-1 leading-relaxed text-[#57534E]">
                          {guide.seatPolicy.detail}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#FAF9F6] p-3 text-xs">
                        <div className="flex items-center gap-1 font-bold text-[#1C1917]">
                          <Ticket className="h-3.5 w-3.5 text-[#1B365D]" />
                          取票 / 刷卡实操
                        </div>
                        <p className="mt-1 leading-relaxed text-[#57534E]">
                          {guide.pickupMethod}
                        </p>
                      </div>
                    </div>

                    {guide.actionTips.length > 0 && (
                      <ul className="mt-3 space-y-1.5 border-t border-dashed border-[#E7E5E0] pt-2.5 text-xs text-[#44403C]">
                        {guide.actionTips.map((tip) => (
                          <li key={tip} className="flex items-start gap-1.5 leading-relaxed">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C9402C]" />
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })()}

              {/* Destinations */}
              <section className="rounded-2xl border border-[#E7E5E0] bg-white p-5">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#1C1917]">
                  <MapPin className="h-4 w-4 text-[#1B365D]" />
                  适用大区与可达目的地
                  <span className="text-xs font-normal text-[#A8A29E]">
                    （点击目的地反查其它可用通票）
                  </span>
                </h3>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {pass.regions.map((r) => (
                    <span
                      key={r}
                      className="rounded-lg bg-[#1B365D] px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      {REGION_LABELS[r]}
                    </span>
                  ))}
                  {pass.keyDestinations.map((dest) => (
                    <motion.button
                      key={dest}
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => {
                        onDestinationClick(dest);
                        onClose();
                      }}
                      className="rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#44403C] transition-all hover:border-[#1B365D] hover:bg-[#1B365D] hover:text-white"
                    >
                      {dest}
                    </motion.button>
                  ))}
                </div>
              </section>
            </div>

            {/* Footer with Prev / Next pass switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E5E0] bg-white px-6 py-4">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!hasPrev}
                  onClick={onPrev}
                  title="上一款（快捷键 ←）"
                  className="inline-flex items-center gap-1 rounded-full border border-[#E7E5E0] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#57534E] transition hover:border-[#1B365D]/40 hover:bg-[#EDEAE4] hover:text-[#1C1917] disabled:opacity-35"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  上一款
                </button>
                <button
                  type="button"
                  disabled={!hasNext}
                  onClick={onNext}
                  title="下一款（快捷键 →）"
                  className="inline-flex items-center gap-1 rounded-full border border-[#E7E5E0] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#57534E] transition hover:border-[#1B365D]/40 hover:bg-[#EDEAE4] hover:text-[#1C1917] disabled:opacity-35"
                >
                  下一款
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
                {positionLabel && (
                  <span className="ml-1 font-mono text-[11px] text-[#A8A29E]">
                    {positionLabel}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {
                    if (!isCompared && !canAddCompare) {
                      onCompareLimit();
                      return;
                    }
                    onToggleCompare(pass.id);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-all ${
                    isCompared
                      ? 'bg-[#1B365D] text-white hover:bg-[#142847]'
                      : canAddCompare
                        ? 'border border-[#D6D3CD] bg-white text-[#1C1917] hover:border-[#1B365D] hover:bg-[#1B365D]/8 hover:text-[#1B365D]'
                        : 'border border-[#E7E5E0] bg-[#FAF9F6] text-[#A8A29E] hover:border-amber-300 hover:text-amber-700'
                  }`}
                >
                  {isCompared ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      已加入对比
                    </>
                  ) : (
                    <>
                      <Scale className="h-3.5 w-3.5" />
                      加入对比
                    </>
                  )}
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={onClose}
                  className="rounded-full bg-[#1C1917] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#1B365D]"
                >
                  完成
                </motion.button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
