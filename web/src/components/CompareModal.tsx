import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Trash2, Award, ArrowUpRight, Map as MapIcon } from 'lucide-react';
import {
  CATEGORY_LABELS,
  ELIGIBILITY_LABELS,
  EXPRESS_POLICY_LABELS,
  REGION_LABELS,
  type PassItem,
} from '../types/pass';
import {
  formatCny,
  formatJpy,
  getMaxAdultPrice,
  getMinAdultPrice,
  getMinDailyPrice,
} from '../data';

interface CompareModalProps {
  isOpen: boolean;
  passes: PassItem[];
  currency: 'JPY' | 'CNY';
  cnyRate: number;
  onClose: () => void;
  onRemove: (passId: string) => void;
  onClearAll: () => void;
  onInspectPass: (pass: PassItem) => void;
  onCompareOnMap: (passIds: string[]) => void;
}

export function CompareModal({
  isOpen,
  passes,
  currency,
  cnyRate,
  onClose,
  onRemove,
  onClearAll,
  onInspectPass,
  onCompareOnMap,
}: CompareModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  const lowestTotal =
    passes.length > 1
      ? Math.min(...passes.map((p) => getMinAdultPrice(p)))
      : null;

  const dailyList = passes
    .map((p) => getMinDailyPrice(p))
    .filter((d): d is number => d !== null);
  const lowestDaily =
    dailyList.length > 1 ? Math.min(...dailyList) : null;

  return (
    <AnimatePresence>
      {isOpen && passes.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="通票横向对比"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 cursor-pointer bg-[#1C1917]/50 backdrop-blur-[3px]"
            onClick={onClose}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className="relative z-10 flex max-h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-[#E7E5E0] bg-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#E7E5E0] bg-[#FAF9F6] px-6 py-4">
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-[#1C1917]">
                  通票横向对比（{passes.length} 款）
                </h2>
                <p className="text-xs text-[#78716C]">
                  自动标出最低起步价与最低日均成本，点击任意通票标题可直达详情页
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCompareOnMap(passes.map((p) => p.id));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1B365D] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#142847]"
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  在地图叠加对比
                </button>
                <button
                  type="button"
                  onClick={onClearAll}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E7E5E0] bg-white px-3 py-1.5 text-xs font-medium text-[#57534E] transition hover:border-[#C9402C]/40 hover:bg-rose-50 hover:text-[#C9402C]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  清空全部
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭对比弹窗"
                  className="rounded-full border border-[#E7E5E0] bg-white p-1.5 text-[#57534E] transition hover:border-[#1C1917]/30 hover:bg-[#EDEAE4] hover:text-[#1C1917]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="flex-1 overflow-auto p-6">
              <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                <thead>
                  <tr>
                    <th className="w-32 border-b border-[#E7E5E0] pb-4 pr-4 align-top text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                      对比维度
                    </th>
                    {passes.map((pass) => (
                      <th
                        key={pass.id}
                        className="min-w-[215px] border-b border-[#E7E5E0] px-3 pb-4 align-top"
                      >
                        <div
                          className="mb-2.5 h-1.5 w-full rounded-full"
                          style={{ backgroundColor: pass.brandColor }}
                        />
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onInspectPass(pass);
                            }}
                            className="group/title text-left"
                          >
                            <div className="font-mono text-[10px] font-bold text-[#A8A29E]">
                              {pass.code} · {CATEGORY_LABELS[pass.category]}
                            </div>
                            <div className="mt-0.5 inline-flex items-center gap-1 text-sm font-bold text-[#1C1917] transition-colors group-hover/title:text-[#1B365D]">
                              <span>{pass.name}</span>
                              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-0 transition-opacity group-hover/title:opacity-100" />
                            </div>
                            <div className="text-xs font-normal text-[#78716C]">
                              {pass.issuer}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemove(pass.id)}
                            aria-label={`移出 ${pass.name}`}
                            className="rounded-full p-1 text-[#A8A29E] transition hover:bg-rose-50 hover:text-[#C9402C]"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFEA] text-xs leading-relaxed">
                  <tr>
                    <td className="py-4 pr-4 font-semibold text-[#57534E]">
                      成人价格区间
                    </td>
                    {passes.map((pass) => {
                      const min = getMinAdultPrice(pass);
                      const max = getMaxAdultPrice(pass);
                      const isWinner = lowestTotal !== null && min === lowestTotal;
                      return (
                        <td key={pass.id} className="px-3 py-4 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-base font-extrabold text-[#1C1917]">
                              {currency === 'JPY'
                                ? min === max
                                  ? formatJpy(min)
                                  : `${formatJpy(min)} – ${formatJpy(max)}`
                                : min === max
                                  ? formatCny(min, cnyRate)
                                  : `${formatCny(min, cnyRate)} – ${formatCny(max, cnyRate)}`}
                            </span>
                            {isWinner && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                                <Award className="h-3 w-3" />
                                起步最低
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#78716C]">
                            {currency === 'JPY'
                              ? `约 ${formatCny(min, cnyRate)} RMB 起`
                              : `官方 ${formatJpy(min)} 起`}
                          </div>
                          <div className="mt-2 space-y-0.5 text-[11px] text-[#78716C]">
                            {pass.variants.slice(0, 4).map((v) => (
                              <div key={v.label}>
                                {v.label}：{formatJpy(v.adultJpy)}
                              </div>
                            ))}
                            {pass.variants.length > 4 && (
                              <div>…共 {pass.variants.length} 种规格</div>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>

                  <tr className="bg-[#FAF9F6]">
                    <td className="py-4 pr-4 font-semibold text-[#57534E]">
                      最低日均成本
                    </td>
                    {passes.map((pass) => {
                      const daily = getMinDailyPrice(pass);
                      const isWinner =
                        lowestDaily !== null && daily === lowestDaily;
                      return (
                        <td key={pass.id} className="px-3 py-4 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-extrabold text-[#1B365D]">
                              {daily
                                ? currency === 'JPY'
                                  ? `${formatJpy(daily)} / 日`
                                  : `${formatCny(daily, cnyRate)} / 日`
                                : '单程 / 次票'}
                            </span>
                            {isWinner && (
                              <span className="rounded-full bg-[#1B365D] px-2 py-0.5 text-[10px] font-bold text-white">
                                日均最省
                              </span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>

                  <tr>
                    <td className="py-4 pr-4 font-semibold text-[#57534E]">
                      有效期与资格
                    </td>
                    {passes.map((pass) => (
                      <td key={pass.id} className="px-3 py-4 align-top">
                        <div className="font-bold text-[#1C1917]">
                          {pass.validitySummary}
                        </div>
                        <div className="mt-1 text-[#57534E]">
                          {ELIGIBILITY_LABELS[pass.eligibility]}
                        </div>
                        <div className="mt-0.5 text-[#78716C]">
                          {pass.ticketFormats.join(' / ')}
                        </div>
                      </td>
                    ))}
                  </tr>

                  <tr className="bg-[#FAF9F6]">
                    <td className="py-4 pr-4 font-semibold text-[#57534E]">
                      特急与补票政策
                    </td>
                    {passes.map((pass) => (
                      <td key={pass.id} className="px-3 py-4 align-top">
                        <span className="inline-block rounded-md bg-white px-2 py-0.5 font-semibold text-[#1C1917] ring-1 ring-inset ring-[#E7E5E0]">
                          {EXPRESS_POLICY_LABELS[pass.expressPolicy]}
                        </span>
                        {pass.surchargeNotes.length > 0 && (
                          <ul className="mt-2 space-y-1 text-amber-900">
                            {pass.surchargeNotes.map((n, i) => (
                              <li key={i}>• {n}</li>
                            ))}
                          </ul>
                        )}
                      </td>
                    ))}
                  </tr>

                  <tr>
                    <td className="py-4 pr-4 font-semibold text-[#57534E]">
                      适用区域
                    </td>
                    {passes.map((pass) => (
                      <td key={pass.id} className="px-3 py-4 align-top">
                        <div className="flex flex-wrap gap-1">
                          {pass.regions.map((r) => (
                            <span
                              key={r}
                              className="rounded bg-[#F5F3EF] px-2 py-0.5 font-medium text-[#44403C]"
                            >
                              {REGION_LABELS[r]}
                            </span>
                          ))}
                        </div>
                      </td>
                    ))}
                  </tr>

                  <tr className="bg-emerald-50/35">
                    <td className="py-4 pr-4 font-semibold text-emerald-900">
                      包含线路
                    </td>
                    {passes.map((pass) => (
                      <td key={pass.id} className="px-3 py-4 align-top">
                        <ul className="space-y-1.5 text-[#44403C]">
                          {pass.includedLines.map((line, i) => (
                            <li key={i}>✓ {line}</li>
                          ))}
                        </ul>
                      </td>
                    ))}
                  </tr>

                  <tr className="bg-rose-50/30">
                    <td className="py-4 pr-4 font-semibold text-[#9F1239]">
                      不包含 / 避坑
                    </td>
                    {passes.map((pass) => (
                      <td key={pass.id} className="px-3 py-4 align-top">
                        <ul className="space-y-1.5 text-[#881337]/90">
                          {pass.exclusions.map((ex, i) => (
                            <li key={i}>✕ {ex}</li>
                          ))}
                        </ul>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
