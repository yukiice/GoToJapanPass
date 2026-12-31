import type { Visitor } from '../data/trip-preferences';

export function VisitorFilter({ value, onChange }: { value?: Visitor; onChange: (v: Visitor) => void }) {
  return <label className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#1B365D]">
    购买资格
    <select aria-label="购买资格" className="min-w-0 max-w-full rounded-lg border border-stone-200 bg-[#FAF9F6] px-2 py-2 transition hover:border-[#1B365D]"
      value={value ?? 'visitor'} onChange={e => onChange(e.target.value as Visitor)}>
      <option value="visitor">外国短期访客 · 全部票种</option>
      <option value="resident">在日居民 · 非日本护照</option>
      <option value="unrestricted">仅看不限国籍票种</option>
    </select>
  </label>;
}
