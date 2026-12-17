import { Search } from "lucide-react";
import type { ReactNode } from "react";
import type { Assessment } from "@/lib/logic";
import { CONDITIONS } from "@/lib/types";
import { ExampleLabel } from "./ExampleLabel";

export interface Filters { search: string; wilayat: string; condition: string }
export const NO_FILTERS: Filters = { search: "", wilayat: "", condition: "" };
export function matches(a: Assessment, f: Filters) {
  const s = a.spring, q = f.search.trim().toLowerCase();
  return (!q || [s.nameEn, s.nameAr, s.ref, s.wilayat].some((x) => x.toLowerCase().includes(q))) && (!f.wilayat || s.wilayat === f.wilayat) &&
    (!f.condition || (f.condition === "none" ? !a.condition : a.condition === f.condition));
}

export function Header({ title, filters, onChange, wilayats = [], children }: { title: string; filters?: Filters; onChange?: (f: Filters) => void; wilayats?: string[]; children?: ReactNode }) {
  const set = (p: Partial<Filters>) => onChange?.({ ...filters!, ...p });
  return (
    <header className="header">
      <div className="header-top-row">
        <h1 className="header-title">{title}</h1>
        <div className="header-actions">
          {children}
          {filters && <label className="header-search"><Search size={14} /><input aria-label="Search springs" placeholder="Search spring, ID, wilayat…" value={filters.search} onChange={(e) => set({ search: e.target.value })} /></label>}
        </div>
      </div>
      {filters && (
        <div className="filter-row">
          <select className="filter-select" aria-label="Wilayat" value={filters.wilayat} onChange={(e) => set({ wilayat: e.target.value })}><option value="">All Wilayats</option>{wilayats.map((w) => <option key={w}>{w}</option>)}</select>
          <select className="filter-select" aria-label="Condition" value={filters.condition} onChange={(e) => set({ condition: e.target.value })}><option value="">All Conditions</option>{CONDITIONS.map((c) => <option key={c}>{c}</option>)}<option value="none">Not recorded</option></select>
          {Object.values(filters).some(Boolean) && <button className="filter-reset" onClick={() => onChange?.(NO_FILTERS)}>Reset filters</button>}
          <ExampleLabel />
        </div>
      )}
    </header>
  );
}
