import { motion } from 'framer-motion';
import { Check, Scale, ArrowUpRight, Map as MapIcon } from 'lucide-react';
import {
  CATEGORY_LABELS,
  EXPRESS_POLICY_LABELS,
  type PassItem,
} from '../types/pass';
import {
  formatCny,
  formatJpy,
  getMinAdultPrice,
  getMinDailyPrice,
} from '../data';
import { HighlightText } from './HighlightText';

interface PassTableProps {
  passes: PassItem[];
  searchQuery: string;
  currency: 'JPY' | 'CNY';
  cnyRate: number;
  compareIds: string[];
  onSelect: (pass: PassItem) => void;
  onViewOnMap: (pass: PassItem) => void;
  onToggleCompare: (passId: string) => void;
  onCompareLimit: () => void;
}

export function PassTable({
  passes,
  searchQuery,
  currency,
  cnyRate,
  compareIds,
  onSelect,
  onViewOnMap,
  onToggleCompare,
  onCompareLimit,
}: PassTableProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="overflow-hidden rounded-2xl border border-[#E7E5E0] bg-white shadow-[0_2px_12px_-4px_rgba(28,25,23,0.06)]"
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#E7E5E0] bg-[#FAF9F6] text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
              <th className="py-3.5 pl-5 pr-3">通票名称 / 发行方</th>
              <th className="px-3 py-3.5">有效期 / 特急规则</th>
              <th className="px-3 py-3.5 text-right">成人起步价</th>
              <th className="px-3 py-3.5 text-right">最低日均</th>
              <th className="px-3 py-3.5">核心包含线路</th>
              <th className="px-3 py-3.5">避坑 / 排除</th>
              <th className="py-3.5 pl-3 pr-5 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1EFEA]">
            {passes.map((pass) => {
              const minPrice = getMinAdultPrice(pass);
              const minDaily = getMinDailyPrice(pass);
              const isCompared = compareIds.includes(pass.id);
              const canAdd = compareIds.length < 4;

              return (
                <tr
                  key={pass.id}
                  onClick={() => onSelect(pass)}
                  className={`group cursor-pointer transition-colors duration-150 ${
                    isCompared
                      ? 'bg-[#1B365D]/[0.06] hover:bg-[#1B365D]/[0.1]'
                      : 'hover:bg-[#F3F1EC]/80'
                  }`}
                >
                  <td className="py-4 pl-5 pr-3">
                    <div className="flex items-start gap-3">
                      <span
                        className="mt-1 h-9 w-1 shrink-0 rounded-full transition-transform group-hover:scale-y-110"
                        style={{ backgroundColor: pass.brandColor }}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold text-[#A8A29E]">
                            {pass.code}
                          </span>
                          <span className="font-bold text-[#1C1917] transition-colors group-hover:text-[#1B365D]">
                            <HighlightText text={pass.name} query={searchQuery} />
                          </span>
                          {pass.updateTag && (
                            <span className="rounded-full bg-[#C9402C]/10 px-2 py-0.5 text-[10px] font-semibold text-[#C9402C]">
                              {pass.updateTag}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-[#78716C]">
                          <HighlightText text={pass.issuer} query={searchQuery} /> ·{' '}
                          <HighlightText text={pass.jaName} query={searchQuery} />
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="whitespace-nowrap px-3 py-4">
                    <div className="text-xs font-semibold text-[#1C1917]">
                      {pass.validitySummary}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#78716C]">
                      <span>{CATEGORY_LABELS[pass.category]}</span>
                      <span className="text-[#D6D3CD]">·</span>
                      <span
                        className={
                          pass.expressPolicy === 'included'
                            ? 'font-medium text-emerald-700'
                            : pass.expressPolicy === 'surcharge_needed'
                              ? 'font-medium text-amber-700'
                              : ''
                        }
                      >
                        {EXPRESS_POLICY_LABELS[pass.expressPolicy]}
                      </span>
                    </div>
                  </td>

                  <td className="whitespace-nowrap px-3 py-4 text-right">
                    <div className="text-[15px] font-extrabold text-[#1C1917]">
                      {currency === 'JPY'
                        ? formatJpy(minPrice)
                        : formatCny(minPrice, cnyRate)}
                      {pass.variants.length > 1 && (
                        <span className="ml-0.5 text-[11px] font-normal text-[#A8A29E]">
                          起
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#78716C]">
                      {currency === 'JPY'
                        ? `约 ${formatCny(minPrice, cnyRate)} RMB`
                        : formatJpy(minPrice)}
                    </div>
                  </td>

                  <td className="whitespace-nowrap px-3 py-4 text-right text-xs font-bold text-[#1B365D]">
                    {minDaily
                      ? currency === 'JPY'
                        ? `${formatJpy(minDaily)}/日`
                        : `${formatCny(minDaily, cnyRate)}/日`
                      : '—'}
                  </td>

                  <td className="max-w-xs px-3 py-4">
                    <p className="line-clamp-2 text-xs leading-relaxed text-[#44403C]">
                      <HighlightText
                        text={pass.includedLines.join('；')}
                        query={searchQuery}
                      />
                    </p>
                  </td>

                  <td className="max-w-[210px] px-3 py-4">
                    <p className="line-clamp-2 text-xs leading-relaxed text-[#78716C]">
                      {pass.exclusions[0] ?? pass.surchargeNotes[0] ?? '—'}
                    </p>
                  </td>

                  <td
                    className="whitespace-nowrap py-4 pl-3 pr-5 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1.5">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.92 }}
                        onClick={() => {
                          if (!isCompared && !canAdd) {
                            onCompareLimit();
                            return;
                          }
                          onToggleCompare(pass.id);
                        }}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-all ${
                          isCompared
                            ? 'bg-[#1B365D] text-white hover:bg-[#142847]'
                            : canAdd
                              ? 'border border-[#E7E5E0] bg-white text-[#57534E] hover:border-[#1B365D] hover:bg-[#1B365D]/8 hover:text-[#1B365D]'
                              : 'border border-[#E7E5E0] bg-white text-[#A8A29E] hover:border-amber-300 hover:text-amber-700'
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
                      <button
                        type="button"
                        onClick={() => onViewOnMap(pass)}
                        aria-label={`在地图查看 ${pass.name}`}
                        title="在地图查看覆盖范围"
                        className="rounded-full p-1.5 text-[#78716C] transition-all hover:bg-[#1B365D]/10 hover:text-[#1B365D]"
                      >
                        <MapIcon className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelect(pass)}
                        aria-label={`查看 ${pass.name} 详情`}
                        className="rounded-full p-1.5 text-[#78716C] transition-all group-hover:bg-[#1B365D]/10 group-hover:text-[#1B365D]"
                      >
                        <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}
