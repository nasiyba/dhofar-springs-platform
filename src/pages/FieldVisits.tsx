import { useState } from "react";
import { Header } from "@/components/Header";
import { FlowChart } from "@/components/FlowChart";
import { ExampleLabel } from "@/components/ExampleLabel";
import { VisitForm } from "@/components/Forms";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { fmtDate } from "@/lib/logic";
import { useStore } from "@/lib/store";

export function FieldVisits() {
  const { data, visits, assessments, update } = useStore();
  const withFlow = assessments.filter((a) => a.visits.some((v) => v.flow !== null));
  const [id, setId] = useState("");
  const [open, setOpen] = useState(false);
  const current = withFlow.find((a) => a.spring.id === id) ?? withFlow[0];
  const rows = visits.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).map((v) => ({ ...v, name: data.springs.find((s) => s.id === v.springId)?.nameEn ?? v.springId }));
  const columns: DataTableColumn<(typeof rows)[number]>[] = [
    { key: "date", label: "Date", render: (r) => fmtDate(r.date) }, { key: "name", label: "Spring" }, { key: "flow", label: "Flow (L/s)", align: "right" }, { key: "temp", label: "Temp (°C)", align: "right" },
    { key: "ec", label: "EC (µS/cm)", align: "right" }, { key: "ph", label: "pH", align: "right" }, { key: "condition", label: "Condition" }, { key: "observer", label: "Observer" },
    { key: "id", label: "", sortable: false, render: (r) => !r.demo && <button className="text-button" onClick={() => update((d) => ({ ...d, visits: d.visits.filter((v) => v.id !== r.id) }), "Visit deleted")}>Delete</button> },
  ];
  return (
    <>
      <Header title="Field Visits"><button className="btn btn--primary" onClick={() => setOpen(true)}>Log visit</button></Header>
      <div className="content-area page-shell">
        <section className="page-intro"><div><h2>Flow and water quality <ExampleLabel /></h2><p>Log flow, temperature, conductivity, pH and condition for each visit.</p></div><div className="page-intro-metric"><strong>{visits.length}</strong><span>visits logged</span></div></section>
        <section className="panel page-panel">
          <div className="panel-title">Flow trend <ExampleLabel /></div>
          {current ? <><select className="pill-select" aria-label="Spring" value={current.spring.id} onChange={(e) => setId(e.target.value)}>{withFlow.map((a) => <option key={a.spring.id} value={a.spring.id}>{a.spring.nameEn}</option>)}</select><FlowChart visits={current.visits} height={260} /></> : <p className="empty-state">No flow readings yet. Log the first visit to start a trend.</p>}
        </section>
        <section className="content-card content-card--table"><DataTable rows={rows} columns={columns} searchKeys={["name", "observer", "condition", "date"]} emptyMessage="No visits logged yet." /></section>
      </div>
      {open && <VisitForm springId={current?.spring.id} onClose={() => setOpen(false)} />}
    </>
  );
}
