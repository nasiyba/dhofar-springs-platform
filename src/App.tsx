import { lazy, Suspense } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { Sidebar } from "@/components/Sidebar";
import { Dashboard } from "@/pages/Dashboard";
import { Springs } from "@/pages/Springs";
import { FieldVisits } from "@/pages/FieldVisits";
import { Maintenance } from "@/pages/Maintenance";
import { HelpPage } from "@/pages/HelpPage";

// Loaded only when a 3D model is opened.
const Model3D = lazy(() => import("@/pages/Model3D"));

export default function App() {
  return (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <div className="app-shell">
        <Sidebar />
        <div className="main-column">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/springs" element={<Springs />} />
            <Route path="/visits" element={<FieldVisits />} />
            <Route path="/maintenance" element={<Maintenance />} />
            <Route path="/3d/:id" element={<Suspense fallback={<div className="model-stage" />}><Model3D /></Suspense>} />
            <Route path="/help" element={<HelpPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </div>
    </HashRouter>
  );
}
