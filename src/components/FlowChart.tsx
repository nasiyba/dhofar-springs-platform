import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { changeText, fmt, fmtDate, fmtMonth, isNum, yearChange } from "@/lib/logic";
import type { Visit } from "@/lib/types";

export function FlowChart({ visits, height = 150 }: { visits: Visit[]; height?: number }) {
  const rows = visits.filter((v) => isNum(v.flow)).slice().reverse();
  if (!rows.length) return <p className="empty-state">No flow readings yet.</p>;
  return (
    <div>
      <p className="chart-finding">{changeText(yearChange(visits))}</p>
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={rows} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#d5e1ef" />
          <XAxis dataKey="date" tickFormatter={fmtMonth} tick={{ fontSize: 11, fill: "#596e85" }} axisLine={false} tickLine={false} minTickGap={50} />
          <YAxis tick={{ fontSize: 11, fill: "#596e85" }} axisLine={false} tickLine={false} />
          <Tooltip labelFormatter={fmtDate} formatter={(v: number) => [`${fmt(v, 1)} L/s`, "Flow"]} />
          <Area dataKey="flow" stroke="#1d6fc4" strokeWidth={2.4} fill="#56c7fb" fillOpacity={0.25} dot={rows.length < 3} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
      <p className="chart-unit">Flow in litres per second</p>
    </div>
  );
}
