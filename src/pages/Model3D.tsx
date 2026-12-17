import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmt, fmtDate } from "@/lib/logic";
import { loadModel, type Model } from "@/lib/model3d";
import { useStore } from "@/lib/store";
import { TerrainScene, type Pick, type Settings } from "@/lib/terrainScene";

const START: Settings = { surface: 1, look: "photo", contours: false, exaggeration: 1, water: null, runoff: false, tour: false };

export default function Model3D() {
  const { id = "" } = useParams(), { data } = useStore();
  const name = data.springs.find((s) => s.id === id)?.nameEn ?? id;
  const box = useRef<HTMLDivElement>(null), label = useRef<HTMLDivElement>(null), scene = useRef<TerrainScene | null>(null), down = useRef<[number, number]>([0, 0]);
  const [model, setModel] = useState<Model | null>(null), [error, setError] = useState(""), [s, setS] = useState(START);
  const [cutting, setCutting] = useState(false), [points, setPoints] = useState<Pick[]>([]);
  const set = (p: Partial<Settings>) => setS((old) => ({ ...old, ...p }));

  useEffect(() => {
    const stop = new AbortController(); setModel(null); setError("");
    loadModel(id, stop.signal).then((m) => !stop.signal.aborted && setModel(m)).catch((e) => { if (!stop.signal.aborted) { console.error(e); setError("There is no 3D model for this spring yet, or it could not be loaded."); } });
    return () => stop.abort();
  }, [id]);
  useEffect(() => {
    if (!model) return;
    try { scene.current = new TerrainScene(box.current!, label.current, model, s); } catch (e) { console.error(e); setError("The 3D view could not start. Check that this browser supports WebGL."); }
    return () => { scene.current?.dispose(); scene.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);
  useEffect(() => { scene.current?.apply(s); }, [s]);
  useEffect(() => { scene.current?.showSection(points); }, [points, s.surface, s.exaggeration]);

  const flood = useMemo(() => (s.water === null || !model ? null : scene.current?.flooded(s.water) ?? null), [s.water, model]);
  const profile = useMemo(() => {
    const t = scene.current; if (!t || !model || points.length < 2) return null;
    const [a, b] = points, length = Math.hypot(b.col - a.col, b.row - a.row) * model.info.cell, z = (g: Float32Array, u: number) => { const h = t.height(g, a.col + (b.col - a.col) * u, a.row + (b.row - a.row) * u); return Number.isNaN(h) ? null : +(h + model.info.minZ).toFixed(2); };
    const rows = Array.from({ length: 201 }, (_, i) => ({ d: +((length * i) / 200).toFixed(2), surface: z(model.dsm, i / 200), ground: z(model.dtm, i / 200) }));
    return { rows, length, rise: (rows[200].ground ?? 0) - (rows[0].ground ?? 0) };
  }, [points, model]);

  const click = (e: React.MouseEvent) => {
    if (!cutting || Math.hypot(e.clientX - down.current[0], e.clientY - down.current[1]) > 5) return;
    const p = scene.current?.pick(e.clientX, e.clientY); if (p) setPoints((old) => (old.length === 1 ? [old[0], p] : [p]));
  };
  const Toggle = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) => <button className={`btn${on ? " btn--primary" : ""}`} aria-pressed={on} onClick={onClick}>{children}</button>;
  const info = model?.info;

  return (
    <div className="model-stage">
      <div ref={box} className={`model-canvas${cutting ? " is-cutting" : ""}`} onPointerDown={(e) => { down.current = [e.clientX, e.clientY]; }} onClick={click} />
      <div ref={label} className="model-label" style={{ visibility: "hidden" }}>{name}</div>
      <header className="model-title"><Link to="/" state={{ springId: id }} className="btn"><ArrowLeft size={14} />Map</Link><div><h1>{name} in 3D</h1>{info?.date && <p>Drone survey, {fmtDate(info.date)}</p>}</div></header>
      {!model && <div className="model-message">{error || "Loading the 3D model…"}</div>}
      {model && error && <div className="model-message">{error}</div>}
      {info && !error && (
        <div className="panel model-controls">
          <h4>Surface</h4>
          <div className="panel-buttons"><Toggle on={s.surface === 1} onClick={() => set({ surface: 1 })}>With vegetation</Toggle><Toggle on={s.surface === 0} onClick={() => set({ surface: 0 })}>Bare ground</Toggle></div>
          <h4>Colour</h4>
          <div className="panel-buttons"><Toggle on={s.look === "photo"} onClick={() => set({ look: "photo" })}>Photo</Toggle><Toggle on={s.look === "height"} onClick={() => set({ look: "height" })}>Height</Toggle><Toggle on={s.contours} onClick={() => set({ contours: !s.contours })}>Contours</Toggle></div>
          <h4>Water</h4>
          <div className="panel-buttons"><Toggle on={s.runoff} onClick={() => set({ runoff: !s.runoff })}>Rain runoff</Toggle><Toggle on={s.water !== null} onClick={() => set({ water: s.water === null ? +(info.range * 0.12).toFixed(1) : null })}>Raise water</Toggle></div>
          {s.runoff && <p className="panel-note">Paths rain would follow, calculated from the DTM.</p>}
          {s.water !== null && <div className="model-slider"><label htmlFor="water">Water level <b>{fmt(s.water + info.minZ, 1)} m</b></label><input id="water" type="range" min={0} max={+(info.range * 0.6).toFixed(1)} step={0.1} value={s.water} onChange={(e) => set({ water: +e.target.value })} />
            {flood && <p className="panel-note"><b>{fmt(flood.area)} m²</b> under water, about <b>{fmt(flood.volume)} m³</b>. Simple level fill, not a flood forecast.</p>}</div>}
          <h4>View</h4>
          <div className="model-slider"><label htmlFor="ex">Height exaggeration <b>{s.exaggeration}×</b></label><input id="ex" type="range" min={1} max={3} step={0.1} value={s.exaggeration} onChange={(e) => set({ exaggeration: +e.target.value })} /></div>
          <div className="panel-buttons"><Toggle on={s.tour} onClick={() => set({ tour: !s.tour })}>Rotate</Toggle><Toggle on={cutting} onClick={() => { setCutting(!cutting); setPoints([]); }}>Cross-section</Toggle><button className="btn" onClick={() => { set({ tour: false }); scene.current?.home(); }}><RotateCcw size={13} /> Reset view</button></div>
        </div>
      )}
      {cutting && !profile && <div className="model-hint">{points.length ? "Click the end point" : "Click the start point on the model"}</div>}
      {profile && info && (
        <div className="panel model-profile">
          <div className="hd"><b>Cross-section, {fmt(profile.length, 1)} m long</b><span><i style={{ background: "#2f8f4e" }} />Vegetation surface <i style={{ background: "#8a5a2b" }} />Bare ground</span></div>
          <ResponsiveContainer width="100%" height={150}><LineChart data={profile.rows} margin={{ top: 8, right: 10, left: -4, bottom: 0 }}><CartesianGrid vertical={false} stroke="#cbd9ea" /><XAxis dataKey="d" type="number" domain={[0, "dataMax"]} unit=" m" tickFormatter={(v) => fmt(v)} tick={{ fontSize: 11, fill: "#516985" }} axisLine={false} tickLine={false} /><YAxis domain={["auto", "auto"]} tickFormatter={(v) => fmt(v)} tick={{ fontSize: 11, fill: "#516985" }} axisLine={false} tickLine={false} /><Tooltip labelFormatter={(v) => `${fmt(+v, 1)} m along the line`} formatter={(v: number, k: string) => [`${fmt(v, 1)} m`, k === "surface" ? "Vegetation surface" : "Bare ground"]} /><Line dataKey="surface" stroke="#2f8f4e" strokeWidth={2} dot={false} isAnimationActive={false} /><Line dataKey="ground" stroke="#8a5a2b" strokeWidth={2.4} dot={false} isAnimationActive={false} /></LineChart></ResponsiveContainer>
          <p className="panel-note">The ground {Math.abs(profile.rise) < 0.05 ? "ends at the same height" : `${profile.rise > 0 ? "rises" : "drops"} ${fmt(Math.abs(profile.rise), 1)} m`} from start to end. Click the model to start a new line.</p>
        </div>
      )}
    </div>
  );
}
