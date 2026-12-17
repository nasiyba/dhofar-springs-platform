import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { ClipboardCheck, TriangleAlert, Hourglass, MapPinned, Waves, Wrench } from "lucide-react";
import { useStore } from "@/lib/store";
import { CONDITION_COLOR, conditionLabel } from "@/lib/logic";
import { CONDITIONS } from "@/lib/types";
import { useModelIndex } from "@/lib/model3d";
import { useOrthos } from "@/lib/orthos";
import { Header, matches, NO_FILTERS } from "@/components/Header";
import { SpringMap } from "@/components/SpringMap";
import { SpringPanel } from "@/components/SpringPanel";
import { SpringForm, VisitForm, WorkForm } from "@/components/Forms";

export function Dashboard() {
  const { data, visits, assessments } = useStore();
  const incoming = (useLocation().state as { springId?: string } | null)?.springId ?? null;
  const [filters, setFilters] = useState(NO_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(incoming);
  const [form, setForm] = useState<"visit" | "work" | "edit" | null>(null);
  useEffect(() => { if (incoming) setSelectedId(incoming); }, [incoming]);

  const orthos = useOrthos();
  const models = useModelIndex();
  const [showOrtho, setShowOrtho] = useState(true);

  const items = useMemo(() => assessments.filter((a) => matches(a, filters)), [assessments, filters]);
  const selected = items.find((a) => a.spring.id === selectedId) ?? null;
  const wilayats = [...new Set(data.springs.map((s) => s.wilayat))];
  const cards = [
    { label: "Poor or damaged", value: items.filter((a) => a.condition === "Poor" || a.condition === "Damaged").length, icon: TriangleAlert },
    { label: "Springs with flow data", value: items.filter((a) => a.visits.some((v) => v.flow !== null)).length, icon: Waves },
    { label: "Waiting for first visit", value: items.filter((a) => !a.visits.length).length, icon: Hourglass },
    { label: "Field visits logged", value: visits.filter((v) => items.some((a) => a.spring.id === v.springId)).length, icon: ClipboardCheck },
    { label: "Open works", value: data.works.filter((w) => w.status !== "Completed" && items.some((a) => a.spring.id === w.springId)).length, icon: Wrench },
    { label: "Wilayats", value: new Set(items.map((a) => a.spring.wilayat)).size, icon: MapPinned },
  ];

  return (
    <div className="dashboard-stage">
      <div className="hero-map-wrap">
        <div className="hero-map-fill">
          <SpringMap orthos={orthos} showOrtho={showOrtho} items={items} selectedId={selected?.spring.id ?? null} onSelect={setSelectedId} />
        </div>
        <div className="dashboard-header-overlay"><Header title="Dhofar Springs Management Platform" filters={filters} onChange={setFilters} wilayats={wilayats} /></div>
        <div className="hero-overlay-top">
          <div className="kpi-row">
            <div className="kpi-hero-card"><span className="kpi-hero-label">Springs on the map</span><span className="kpi-hero-value">{items.length}</span><span className="kpi-hero-sub">in Dhofar</span></div>
            {cards.map(({ label, value, icon: Icon }) => <div className="kpi-pill-card" key={label}><span className="kpi-pill-icon"><Icon size={15} strokeWidth={2.2} /></span><span className="kpi-pill-text"><span className="kpi-pill-value">{value}</span><span className="kpi-pill-label">{label}</span></span></div>)}
          </div>
        </div>
        <div className="side-stack">
          <div className="panel">
            <div className="panel-title">Spring condition</div>
            <div className="legend-list">
              {[...CONDITIONS, "" as const].map((c) => <div key={c}><i style={{ background: CONDITION_COLOR[c], borderColor: c ? "#fff" : "#1d6fc4" }} />{conditionLabel(c)}<b>{items.filter((a) => a.condition === c).length}</b></div>)}
            </div>
          </div>
          <SpringPanel has3d={Boolean(selected && models[selected.spring.id])} ortho={selected ? orthos[selected.spring.id] : undefined} showOrtho={showOrtho} onToggleOrtho={() => setShowOrtho((v) => !v)} item={selected} onClose={() => setSelectedId(null)} onVisit={() => setForm("visit")} onWork={() => setForm("work")} onEdit={() => setForm("edit")} />
        </div>
      </div>
      {form === "visit" && <VisitForm springId={selected?.spring.id} onClose={() => setForm(null)} />}
      {form === "work" && <WorkForm springId={selected?.spring.id} onClose={() => setForm(null)} />}
      {form === "edit" && selected && <SpringForm spring={selected.spring} onClose={() => setForm(null)} />}
    </div>
  );
}
