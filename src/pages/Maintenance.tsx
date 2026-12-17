import { useState } from "react";
import { Link } from "react-router-dom";
import { Header } from "@/components/Header";
import { WorkForm } from "@/components/Forms";
import { fmt, fmtDate, today } from "@/lib/logic";
import { useStore } from "@/lib/store";
import { STATUSES, type Work, type WorkStatus } from "@/lib/types";

const NEXT: Record<WorkStatus, [WorkStatus, string]> = { Planned: ["In progress", "Start"], "In progress": ["Completed", "Mark completed"], Completed: ["In progress", "Reopen"] };

export function Maintenance() {
  const { data, update } = useStore();
  const [form, setForm] = useState<{ work?: Work } | null>(null);
  return (
    <>
      <Header title="Maintenance"><button className="btn btn--primary" onClick={() => setForm({})}>Add work</button></Header>
      <div className="content-area page-shell">
        <section className="page-intro"><div><h2>Maintenance works</h2><p>Plan each job, record the contractor and cost, and move it from planned to completed.</p></div><div className="page-intro-metric"><strong>{data.works.filter((w) => w.status !== "Completed").length}</strong><span>open works</span></div></section>
        <div className="board">
          {STATUSES.map((st) => { const list = data.works.filter((w) => w.status === st); return (
            <section className="panel" key={st}><div className="panel-title">{st} ({list.length})</div>
              {list.map((w) => <article key={w.id}><Link to="/" state={{ springId: w.springId }}>{data.springs.find((s) => s.id === w.springId)?.nameEn ?? w.springId}</Link><p>{w.title}</p>
                <small>{[fmtDate(w.date), w.contractor, w.cost !== null && `${fmt(w.cost)} OMR`].filter(Boolean).join(", ")} {w.url?.startsWith("https://") && <a href={w.url} target="_blank" rel="noreferrer">Source</a>}</small>
                <div><button className="text-button" onClick={() => update((d) => ({ ...d, works: d.works.map((x) => (x.id === w.id ? { ...x, status: NEXT[st][0], date: today() } : x)) }), `Moved to ${NEXT[st][0].toLowerCase()}`)}>{NEXT[st][1]}</button><button className="text-button" onClick={() => setForm({ work: w })}>Edit</button><button className="text-button" onClick={() => update((d) => ({ ...d, works: d.works.filter((x) => x.id !== w.id) }), "Work deleted")}>Delete</button></div></article>)}
              {!list.length && <p className="empty-state">No works here.</p>}
            </section>); })}
        </div>
      </div>
      {form && <WorkForm work={form.work} onClose={() => setForm(null)} />}
    </>
  );
}
