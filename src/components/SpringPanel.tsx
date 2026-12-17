import { Link } from "react-router-dom";
import { fmt, fmtDate, type Assessment } from "@/lib/logic";
import { visitValues } from "@/lib/visitText";
import { useStore } from "@/lib/store";
import type { Ortho } from "@/lib/orthos";
import { ExampleLabel } from "./ExampleLabel";
import { FlowChart } from "./FlowChart";
import { SpringPhotos } from "./SpringPhotos";

const sentence = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

interface Props { has3d: boolean; ortho?: Ortho; showOrtho: boolean; onToggleOrtho: () => void; item: Assessment | null; onClose: () => void; onVisit: () => void; onWork: () => void; onEdit: () => void }
export function SpringPanel({ has3d, ortho, showOrtho, onToggleOrtho, item, onClose, onVisit, onWork, onEdit }: Props) {
  const { data } = useStore();
  if (!item) return <div className="panel info-unified-panel"><div className="panel-title">Spring Information</div><p className="empty-state">Click a spring on the map to see its details here.</p></div>;
  const s = item.spring, works = data.works.filter((w) => w.springId === s.id), logged = item.visits;
  const metrics: [string, string][] = [
    ["Condition", item.condition || "Not recorded"],
    ["Wilayat", s.wilayat], ["Elevation", s.elev === null ? "Not recorded" : `about ${fmt(s.elev)} m`],
    ["Flood exposure", s.flood || "Not recorded"], ["Uses", s.uses.length ? sentence(s.uses.join(", ")) : "Not recorded"],
  ];
  return (
    <div className="panel info-unified-panel panel-with-scroll-controls">
      <div className="farm-panel-header"><span className="farm-panel-id">Spring Information</span><button className="farm-panel-close" onClick={onClose}>Clear</button></div>
      <div className="panel-scroll-body" key={s.id}>
        <div className="info-section-kicker">{s.ref}</div>
        <div className="spring-title"><span>{s.nameEn}</span><span lang="ar" dir="rtl">{s.nameAr}</span></div>
        <SpringPhotos springId={s.id} name={s.nameEn} />
        {has3d && <Link to={`/3d/${s.id}`} className="btn btn--primary view-3d">View in 3D</Link>}
        <div className="panel-buttons"><button className="btn btn--primary" onClick={onVisit}>Log visit</button><button className="btn" onClick={onWork}>Add work</button><button className="btn" onClick={onEdit}>Edit</button>{ortho && <button className="btn" aria-pressed={showOrtho} onClick={onToggleOrtho}>{showOrtho ? "Hide" : "Show"} orthophoto</button>}</div>
        {ortho?.date && <p className="panel-note">Drone orthophoto, {fmtDate(ortho.date)}</p>}
        <div className="farm-panel-metrics">{metrics.map(([k, v]) => <div key={k}><div className="farm-panel-metric-label">{k}</div><div className="farm-panel-metric-value">{v}</div></div>)}</div>
        {s.note && <p className="panel-note">{s.note}</p>}
        <p className="panel-note"><b>{s.lat.toFixed(5)}, {s.lon.toFixed(5)}</b></p>
        <h4>Flow {item.visits.some((v) => v.demo) && <ExampleLabel />}</h4><FlowChart visits={item.visits} height={130} />
        {logged.length > 0 && <><h4>Field visits</h4>{logged.slice(0, 5).map((v) => <p className="panel-note" key={v.id}><b>{fmtDate(v.date)}</b> {visitValues(v)}</p>)}</>}
        {works.length > 0 && <><h4>Works</h4>{works.map((w) => <p className="panel-note" key={w.id}><b>{w.status}</b> {w.title}</p>)}</>}
      </div>
    </div>
  );
}
