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

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><StoreProvider><App /></StoreProvider></React.StrictMode>
);
