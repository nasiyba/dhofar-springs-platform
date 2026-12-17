import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useStore } from "@/lib/store";
import { isNum, today, uid } from "@/lib/logic";
import { CONDITIONS, LEVELS, STATUSES, USES, WILAYATS, type Condition, type Level, type Spring, type Visit, type Work, type WorkStatus } from "@/lib/types";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => (text(f, k) === "" ? null : Number(text(f, k)));

function Modal({ title, onClose, onSave, children }: { title: string; onClose: () => void; onSave: (f: FormData) => string | void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const err = onSave(new FormData(e.currentTarget)); if (err) setError(err); else onClose(); };
  return (
    <dialog ref={ref} className="modal" onClose={onClose}>
      <form onSubmit={submit}>
        <h2>{title}</h2>
        <div className="form-grid">{children}</div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary">Save</button></div>
      </form>
    </dialog>
  );
}
const Field = ({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) => <label className={wide ? "wide" : ""}><span>{label}</span>{children}</label>;
const Num = ({ name, value, min, max, unit }: { name: string; value?: number | null; min?: number; max?: number; unit?: string }) => <input type="number" step="any" name={name} defaultValue={value ?? ""} min={min} max={max} placeholder={unit} />;
const SpringSelect = ({ value }: { value?: string }) => {
  const { data } = useStore();
  return <Field label="Spring" wide><select name="springId" defaultValue={value}>{data.springs.slice().sort((a, b) => a.nameEn.localeCompare(b.nameEn)).map((s) => <option key={s.id} value={s.id}>{s.nameEn}</option>)}</select></Field>;
};

export function VisitForm({ springId, onClose }: { springId?: string; onClose: () => void }) {
  const { update } = useStore();
  return (
    <Modal title="Log field visit" onClose={onClose} onSave={(f) => {
      const v: Visit = { id: uid(), springId: text(f, "springId"), date: text(f, "date"), flow: num(f, "flow"), temp: num(f, "temp"), ec: num(f, "ec"), ph: num(f, "ph"), condition: text(f, "condition") as Condition, observer: text(f, "observer"), note: text(f, "note") };
      if (!v.date || v.date > today()) return "Enter a date that is not in the future.";
      if (![v.flow, v.temp, v.ec, v.ph].some(isNum) && !v.condition) return "Record a flow, a water reading or the condition.";
      update((d) => ({ ...d, visits: [...d.visits, v] }), "Visit saved");
    }}>
      <SpringSelect value={springId} />
      <Field label="Date"><input type="date" name="date" defaultValue={today()} max={today()} required /></Field>
      <Field label="Condition"><select name="condition"><option value="">Not recorded</option>{CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select></Field>
      <Field label="Flow (L/s)"><Num name="flow" min={0} /></Field>
      <Field label="Temperature (°C)"><Num name="temp" min={0} max={100} /></Field>
      <Field label="Conductivity (µS/cm)"><Num name="ec" min={0} /></Field>
      <Field label="pH"><Num name="ph" min={0} max={14} /></Field>
      <Field label="Observer"><input name="observer" /></Field>
      <Field label="Note"><input name="note" /></Field>
    </Modal>
  );
}

export function WorkForm({ work, springId, onClose }: { work?: Work; springId?: string; onClose: () => void }) {
  const { update } = useStore();
  return (
    <Modal title={work ? "Edit work" : "Add work"} onClose={onClose} onSave={(f) => {
      const w: Work = { ...work, id: work?.id ?? uid(), springId: text(f, "springId"), status: text(f, "status") as WorkStatus, date: text(f, "date"), title: text(f, "title"), contractor: text(f, "contractor"), cost: num(f, "cost") };
      if (!w.title) return "Describe the work.";
      update((d) => ({ ...d, works: work ? d.works.map((x) => (x.id === w.id ? w : x)) : [...d.works, w] }), "Work saved");
    }}>
      <SpringSelect value={work?.springId ?? springId} />
      <Field label="Work" wide><input name="title" defaultValue={work?.title} /></Field>
      <Field label="Status"><select name="status" defaultValue={work?.status}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
      <Field label="Date"><input type="date" name="date" defaultValue={work?.date ?? today()} /></Field>
      <Field label="Contractor"><input name="contractor" defaultValue={work?.contractor} /></Field>
      <Field label="Cost (OMR)"><Num name="cost" value={work?.cost} min={0} /></Field>
    </Modal>
  );
}

export function SpringForm({ spring, onClose }: { spring: Spring; onClose: () => void }) {
  const { update } = useStore();
  return (
    <Modal title={`Edit ${spring.nameEn}`} onClose={onClose} onSave={(f) => {
      const lat = num(f, "lat"), lon = num(f, "lon"), nameEn = text(f, "nameEn");
      if (!nameEn) return "Enter the name in English.";
      if (lat === null || lon === null || lat < 16 || lat > 20 || lon < 51 || lon > 57) return "Enter a latitude from 16 to 20 and a longitude from 51 to 57.";
      const s: Spring = { ...spring, nameEn, nameAr: text(f, "nameAr"), wilayat: text(f, "wilayat"), lat, lon, elev: num(f, "elev"), condition: text(f, "condition") as Condition, flood: text(f, "flood") as Level, uses: f.getAll("uses").map(String), note: text(f, "note") };
      if (lat !== spring.lat || lon !== spring.lon) s.locSource = "Entered by hand";
      update((d) => ({ ...d, springs: d.springs.map((x) => (x.id === s.id ? s : x)) }), "Spring saved");
    }}>
      <Field label="Name in English"><input name="nameEn" defaultValue={spring.nameEn} /></Field>
      <Field label="Name in Arabic"><input name="nameAr" dir="rtl" defaultValue={spring.nameAr} /></Field>
      <Field label="Wilayat"><select name="wilayat" defaultValue={spring.wilayat}>{WILAYATS.map((w) => <option key={w}>{w}</option>)}</select></Field>
      <Field label="Elevation (m)"><Num name="elev" value={spring.elev} /></Field>
      <Field label="Latitude"><Num name="lat" value={spring.lat} /></Field>
      <Field label="Longitude"><Num name="lon" value={spring.lon} /></Field>
      <Field label="Condition"><select name="condition" defaultValue={spring.condition}><option value="">Not recorded</option>{CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select></Field>
      <Field label="Flood exposure"><select name="flood" defaultValue={spring.flood}><option value="">Not recorded</option>{LEVELS.map((c) => <option key={c}>{c}</option>)}</select></Field>
      <fieldset className="wide"><legend>Uses</legend>{USES.map((u) => <label key={u}><input type="checkbox" name="uses" value={u} defaultChecked={spring.uses.includes(u)} />{u[0].toUpperCase() + u.slice(1)}</label>)}</fieldset>
      <Field label="Note" wide><input name="note" defaultValue={spring.note} /></Field>
    </Modal>
  );
}
