import { NavLink } from "react-router-dom";
import { ClipboardList, Droplet, HelpCircle, LayoutGrid, Wrench } from "lucide-react";
import { DEMO_SITE } from "@/lib/store";

const ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutGrid },
  { to: "/springs", label: "Springs", icon: Droplet },
  { to: "/visits", label: "Field Visits", icon: ClipboardList },
  { to: "/maintenance", label: "Maintenance", icon: Wrench },
];
const cls = ({ isActive }: { isActive: boolean }) => `sidebar-link${isActive ? " active" : ""}`;

export function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="sidebar-brand-mark"><img src={`${import.meta.env.BASE_URL}assets/ministry-logo.png`} alt="Sultanate of Oman, Ministry of Agriculture, Fisheries Wealth and Water Resources" className="sidebar-brand-logo" /></div>
        <div className="sidebar-brand-text">Dhofar Springs<span>Management Platform</span></div>
      </div>
      <nav className="sidebar-nav">
        {ITEMS.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === "/"} className={cls}><Icon size={16} strokeWidth={2} />{label}</NavLink>)}
      </nav>
      <div className="sidebar-footer">
        <NavLink to="/help" className={cls}><HelpCircle size={16} strokeWidth={2} />Help</NavLink>
        <div className="sidebar-credit">GISHUB.2026{DEMO_SITE && " · Demo"}</div>
      </div>
    </aside>
  );
}
