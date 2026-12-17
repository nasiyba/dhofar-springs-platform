import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { StoreProvider } from "./lib/store";
import "@arcgis/core/assets/esri/themes/light/main.css";
import "./styles/theme.css";
import "./styles/layout.css";
import "./styles/dashboard.css";
import "./styles/mapView.css";
import "./styles/springs.css";

// A page opened while a new version is being published can ask for files that no longer exist.
// Reload once to get the new version. The time limit prevents a reload loop.
window.addEventListener("vite:preloadError", () => {
  try {
    if (Date.now() - Number(sessionStorage.getItem("reloaded-at") ?? 0) < 60_000) return;
    sessionStorage.setItem("reloaded-at", String(Date.now()));
    window.location.reload();
  } catch { /* storage is blocked: the map shows its own message */ }
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><StoreProvider><App /></StoreProvider></React.StrictMode>
);
