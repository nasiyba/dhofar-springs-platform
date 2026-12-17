import type { Condition, Spring, Visit } from "./types";

/** Map colours. An empty condition means nobody has recorded one yet. */
export const CONDITION_COLOR: Record<Condition, string> = { Good: "#2f8fe8", Fair: "#f2b632", Poor: "#e2502f", Damaged: "#8e1f3c", "": "#ffffff" };
export const conditionLabel = (c: Condition) => c || "Not recorded";

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
export const fmt = (n: number, d = 0) => n.toLocaleString("en-US", { maximumFractionDigits: d });
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const toDate = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
export const fmtDate = (s: string) => (s ? toDate(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
export const fmtMonth = (s: string) => toDate(s).toLocaleDateString("en-GB", { month: "short", year: "numeric" });

/** Newest first. */
export function visitsFor(visits: Visit[], springId: string): Visit[] {
  return visits.filter((v) => v.springId === springId).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Latest flow compared with the reading closest to one year earlier (within 46 days). */
export function yearChange(visits: Visit[]): number | null {
  const flows = visits.filter((v) => isNum(v.flow));
  if (!flows.length) return null;
  const target = toDate(flows[0].date); target.setFullYear(target.getFullYear() - 1);
  let best: Visit | null = null, gap = 46 * 864e5;
  for (const v of flows) { const g = Math.abs(+toDate(v.date) - +target); if (g < gap) { gap = g; best = v; } }
  return best && best.flow! > 0 ? ((flows[0].flow! - best.flow!) / best.flow!) * 100 : null;
}
export const changeText = (c: number | null) =>
  c === null ? "No reading from a year earlier" : Math.abs(c) < 1 ? "Level with the same month last year" : `${fmt(Math.abs(c))}% ${c < 0 ? "below" : "above"} the same month last year`;

export interface Assessment { spring: Spring; condition: Condition; change: number | null; visits: Visit[] }
/** The latest visit that recorded a condition wins over the one typed on the spring. */
export function assess(spring: Spring, visits: Visit[]): Assessment {
  return { spring, visits, condition: visits.find((v) => v.condition)?.condition || spring.condition, change: yearChange(visits) };
}
