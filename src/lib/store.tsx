import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import baseSprings from "@/data/springs.json";
import baseWorks from "@/data/works.json";
import sampleSeries from "@/data/sampleReadings.json";
import { assess, visitsFor, type Assessment } from "./logic";
import type { Condition, Data, Spring, Visit, Work } from "./types";

// Records are kept in this browser (localStorage), as in the agriculture platform.
// To move to PostGIS or ArcGIS services later, replace load() and the save effect.
const KEY = "dhofar-springs-v6";
/** Made-up readings (data/sampleReadings.json). VITE_DEMO_READINGS=off removes them. */
export const DEMO_READINGS = import.meta.env.VITE_DEMO_READINGS !== "off";
/** Shows a small "Example data" label beside them. On for the public website, see .github/workflows/deploy.yml. */
export const EXAMPLE_LABEL = DEMO_READINGS && import.meta.env.VITE_EXAMPLE_LABEL === "on";
export const baseData = (): Data => ({ springs: baseSprings as Spring[], visits: [], works: baseWorks as Work[] });

export function isData(x: any): x is Data {
  return Boolean(x) && Array.isArray(x.springs) && Array.isArray(x.visits) && Array.isArray(x.works) &&
    x.springs.every((s: any) => typeof s?.id === "string" && typeof s.lat === "number" && typeof s.lon === "number" && Array.isArray(s.uses));
}
/** Notes shipped with earlier versions. Notes typed by the user are kept. */
const REMOVED_NOTES = [
  "Named among Dhofar's best-known springs.",
  "Largest yield of the main springs, about 5.52 million m³ a year.",
  "Highest monthly flow on record: about 650 L/s in September 2002.",
  "Published values: about 22 L/s, 29 °C and 596 µS/cm.",
  "One of the four main springs in the ministry's flow monitoring.",
  "Popular for camping and family outings. Flow is lower than Razat and Hamran."
];
/** Brings records saved by an earlier version up to the current list of springs. */
function migrate(old: Data, keepSprings: boolean): Data {
  const base = baseData(), ids = new Set(base.springs.map((s) => s.id));
  const fix = <T extends { springId: string }>(rows: T[]) =>
    rows.map((r) => (r.springId === "umran" ? { ...r, springId: "hamran" } : r)).filter((r) => ids.has(r.springId));
  const springs = base.springs.map((b) => {
    const saved = keepSprings ? old.springs.find((s) => s.id === b.id) : undefined;
    return saved ? { ...saved, elev: saved.elev ?? b.elev, nameAr: saved.nameAr || b.nameAr, note: REMOVED_NOTES.includes(saved.note.trim()) ? "" : saved.note } : b;
  });
  const works = fix(old.works).map((w) => (w.id === base.works[0].id ? { ...w, title: w.title.replace("; confirm current status", "") } : w));
  return { springs, visits: fix(old.visits), works };
}
function load(): Data {
  const read = (key: string) => { try { const x = JSON.parse(localStorage.getItem(key) ?? "null"); return isData(x) ? x : null; } catch { return null; } };
  const now = read(KEY); if (now) return now;
  for (const key of ["dhofar-springs-v5", "dhofar-springs-v4", "dhofar-springs-v3", "dhofar-springs-v2"]) { const saved = read(key); if (saved) return migrate(saved, true); }
  const v1 = read("dhofar-springs-v1"); if (v1) return migrate(v1, false);
  return baseData();
}

/** Never saved or exported with your own records. */
const DEMO: Visit[] = (DEMO_READINGS ? (sampleSeries as any[]) : []).flatMap((s) => {
  const [y, m] = s.start.split("-").map(Number);
  return s.flow.map((flow: number, i: number): Visit => {
    const d = new Date(y, m - 1 + i, 15);
    return {
      id: `demo-${s.springId}-${i}`, springId: s.springId, date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-15`,
      flow, temp: s.temp, ec: s.ec, ph: s.ph, observer: "", note: "", demo: true,
      condition: (i === s.flow.length - 1 ? s.condition[0].toUpperCase() + s.condition.slice(1) : "") as Condition,
    };
  });
});

interface Store {
  data: Data; assessments: Assessment[];
  /** Your visits plus the demo readings. */
  visits: Visit[];
  /** Applies a change. Pass a message to show a notice with Undo. */
  update: (fn: (d: Data) => Data, message?: string) => void;
  notify: (message: string) => void;
}
const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(load);
  const [toast, setToast] = useState<{ text: string; undo?: Data } | null>(null);
  const timer = useRef(0);
  const show = (t: { text: string; undo?: Data }) => { setToast(t); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), t.undo ? 8000 : 4500); };

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(data)); }
    catch { show({ text: "This browser could not save your changes." }); }
  }, [data]);

  const visits = useMemo(() => [...data.visits, ...DEMO], [data.visits]);
  const assessments = useMemo(() => data.springs.map((s) => assess(s, visitsFor(visits, s.id))), [data.springs, visits]);
  const update: Store["update"] = (fn, message) => { const before = data; setData(fn(data)); if (message) show({ text: message, undo: before }); };

  return (
    <Ctx.Provider value={{ data, visits, assessments, update, notify: (text) => show({ text }) }}>
      {children}
      {toast && (
        <div className="toast" role="status">
          {toast.text}
          {toast.undo && <button onClick={() => { setData(toast.undo!); setToast(null); }}>Undo</button>}
        </div>
      )}
    </Ctx.Provider>
  );
}
