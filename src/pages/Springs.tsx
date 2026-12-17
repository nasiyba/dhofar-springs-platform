import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { Header, matches, NO_FILTERS } from "@/components/Header";
import { fmt } from "@/lib/logic";
import { EXAMPLE_LABEL, useStore } from "@/lib/store";

export function Springs() {
  const { data, assessments } = useStore();
  const [filters, setFilters] = useState(NO_FILTERS);
  const go = useNavigate();
  const rows = assessments.filter((a) => matches(a, filters)).map((a) => ({
    id: a.spring.id, ref: a.spring.ref, nameEn: a.spring.nameEn, nameAr: a.spring.nameAr, wilayat: a.spring.wilayat, elev: a.spring.elev, lat: a.spring.lat, lon: a.spring.lon,
    condition: a.condition || "Not recorded",
  }));
  type Row = (typeof rows)[number];
  const columns: DataTableColumn<Row>[] = [
    { key: "ref", label: "ID" }, { key: "nameEn", label: "Spring" }, { key: "nameAr", label: "Arabic name" }, { key: "wilayat", label: "Wilayat" },
    { key: "elev", label: "Elevation (m)", align: "right", render: (r) => (r.elev === null ? "–" : fmt(r.elev)) },
    { key: "lat", label: "Latitude", align: "right", render: (r) => r.lat.toFixed(5) }, { key: "lon", label: "Longitude", align: "right", render: (r) => r.lon.toFixed(5) },
    { key: "condition", label: EXAMPLE_LABEL ? "Condition (example data)" : "Condition" },
  ];
  return (
    <>
      <Header title="Springs" filters={filters} onChange={setFilters} wilayats={[...new Set(data.springs.map((s) => s.wilayat))]} />
      <div className="content-area page-shell">
        <section className="page-intro"><div><h2>Registered springs</h2><p>Select a row to open the spring on the map.</p></div><div className="page-intro-metric"><strong>{rows.length}</strong><span>springs in view</span></div></section>
        <section className="content-card content-card--table"><DataTable rows={rows} columns={columns} csvFilename="dhofar-springs" onRowClick={(r) => go("/", { state: { springId: r.id } })} emptyMessage="No springs match your filters." /></section>
      </div>
    </>
  );
}
