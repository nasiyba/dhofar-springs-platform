import { useEffect, useRef, useState } from "react";
import Map from "@arcgis/core/Map";
import Basemap from "@arcgis/core/Basemap";
import TileLayer from "@arcgis/core/layers/TileLayer";
import FeatureLayer from "@arcgis/core/layers/FeatureLayer";
import WebTileLayer from "@arcgis/core/layers/WebTileLayer";
import TileInfo from "@arcgis/core/layers/support/TileInfo";
import GroupLayer from "@arcgis/core/layers/GroupLayer";
import GraphicsLayer from "@arcgis/core/layers/GraphicsLayer";
import Graphic from "@arcgis/core/Graphic";
import Extent from "@arcgis/core/geometry/Extent";
import MapView from "@arcgis/core/views/MapView";
import { geographicToWebMercator } from "@arcgis/core/geometry/support/webMercatorUtils";
import { CONDITION_COLOR, type Assessment } from "@/lib/logic";
import { orthoTiles, type Ortho } from "@/lib/orthos";
import type { Condition } from "@/lib/types";

/** Width kept free for the panels on the right. */
const SIDE = 360;
const ESRI = "https://services.arcgisonline.com/ArcGIS/rest/services";
/** Esri World Imagery with place names on top. No API key needed. */
const imagery = () => new Basemap({
  title: "Satellite imagery",
  baseLayers: [new TileLayer({ url: `${ESRI}/World_Imagery/MapServer`, title: "World Imagery" })],
  referenceLayers: [new TileLayer({ url: `${ESRI}/Reference/World_Boundaries_and_Places/MapServer`, title: "Places and boundaries" })],
});

const point = (o: { lat: number; lon: number }) => ({ type: "point", longitude: o.lon, latitude: o.lat }) as any;
const pinSymbol = (c: Condition) => ({ type: "simple-marker", size: 15, color: CONDITION_COLOR[c], outline: c ? { color: "#ffffff", width: 2 } : { color: "#1d6fc4", width: 3 } }) as any;
const orthoExtent = (o: Ortho) => geographicToWebMercator(new Extent({ xmin: o.west, ymin: o.south, xmax: o.east, ymax: o.north, spatialReference: { wkid: 4326 } })) as Extent;
function startExtent(items: Assessment[]) {
  const xs = items.map((i) => i.spring.lon), ys = items.map((i) => i.spring.lat);
  if (!xs.length) return new Extent({ xmin: 53.3, ymin: 16.7, xmax: 54.5, ymax: 17.3, spatialReference: { wkid: 4326 } });
  return new Extent({ xmin: Math.min(...xs) - 0.05, ymin: Math.min(...ys) - 0.05, xmax: Math.max(...xs) + 0.05, ymax: Math.max(...ys) + 0.05, spatialReference: { wkid: 4326 } });
}

interface Props { orthos: Record<string, Ortho>; showOrtho: boolean; items: Assessment[]; selectedId: string | null; onSelect: (id: string | null) => void }

export function SpringMap({ orthos, showOrtho, items, selectedId, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const ref = useRef<{ view: MapView; drone: GroupLayer; labels: FeatureLayer; pins: GraphicsLayer; marks: GraphicsLayer } | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "nogl">("loading");
  const [imageryFailed, setImageryFailed] = useState(false);
  // Map events read the latest props through this ref, so the map is built once.
  const live = useRef({ onSelect }); live.current = { onSelect };

  useEffect(() => {
    // Markers and names are separate layers: names wait for Esri's web fonts,
    // and the markers must show even when those fonts are slow or blocked.
    const pins = new GraphicsLayer({ title: "Springs" });
    const labels = new FeatureLayer({
      title: "Spring names", copyright: "Spring points: GeoNames, © OpenStreetMap contributors", source: [], objectIdField: "OBJECTID", geometryType: "point", spatialReference: { wkid: 4326 }, popupEnabled: false,
      fields: [{ name: "OBJECTID", type: "oid" }, { name: "name", type: "string" }],
      renderer: { type: "simple", symbol: { type: "simple-marker", size: 14, color: [0, 0, 0, 0], outline: { color: [0, 0, 0, 0], width: 0 } } } as any,
      labelingInfo: [{ labelExpressionInfo: { expression: "$feature.name" }, labelPlacement: "above-center", symbol: { type: "text", color: "#ffffff", haloColor: "#0b2442", haloSize: 1.6, font: { family: "Noto Sans", size: 10.5, weight: "bold" } } }] as any,
    });
    const drone = new GroupLayer({ title: "Drone orthophotos" });
    const marks = new GraphicsLayer({ title: "Selected spring", listMode: "hide" });
    const basemap = imagery();
    const roomy = window.matchMedia("(min-width: 1181px)").matches; // same breakpoint as springs.css
    // The padding also narrows Esri's credit bar, so the stylesheet widens it again.
    box.current!.style.setProperty("--map-side", roomy ? `${SIDE}px` : "0px");
    const view = new MapView({
      container: box.current!, map: new Map({ basemap, layers: [drone, labels, marks, pins] }), extent: startExtent(items),
      // Leaves room for the panels on the right and the cards on top.
      padding: roomy ? { right: SIDE, top: 200 } : {},
      constraints: { minZoom: 7, maxZoom: 22 }, popupEnabled: false, ui: { components: ["attribution"] },
    });
    ref.current = { view, drone, labels, pins, marks };
    let dead = false;
    view.when(() => !dead && setStatus("ready"), (err: unknown) => { if (dead) return; console.error("The map could not start", err); setStatus(document.createElement("canvas").getContext("webgl2") ? "error" : "nogl"); });
    (basemap.baseLayers.getItemAt(0) as TileLayer).load().catch(() => !dead && setImageryFailed(true));
    view.on("click", async (e) => {
      const hit = await view.hitTest(e, { include: [pins] });
      const g = hit.results.find((r): r is __esri.GraphicHit => r.type === "graphic");
      live.current.onSelect(g?.graphic.attributes.springId ?? null);
    });
    // Tools load after the map is usable, as in the agriculture platform.
    void Promise.all([
      import("@arcgis/core/widgets/Zoom"), import("@arcgis/core/widgets/Home"), import("@arcgis/core/widgets/Expand"), import("@arcgis/core/widgets/BasemapGallery"),
      import("@arcgis/core/widgets/LayerList"), import("@arcgis/core/widgets/DistanceMeasurement2D"), import("@arcgis/core/widgets/Fullscreen"), import("@arcgis/core/widgets/ScaleBar"),
    ]).then(([Z, H, E, B, LL, D, F, S]) => {
      if (dead) return;
      const tool = (content: any, expandIcon: string, expandTooltip: string) => new E.default({ view, content, expandIcon, expandTooltip, group: "tools" });
      view.ui.add([
        new Z.default({ view }), new H.default({ view }), tool(new B.default({ view }), "basemap", "Change basemap"),
        tool(new LL.default({ view }), "layers", "Layers"), tool(new D.default({ view }), "measure-line", "Measure distance"), new F.default({ view }),
      ], "top-left");
      view.ui.add(new S.default({ view, unit: "metric" }), "bottom-left");
    }).catch((err) => console.warn("Map tools could not be loaded", err));
    return () => { dead = true; view.destroy(); ref.current = null; };
  }, []);

  useEffect(() => {
    const r = ref.current; if (!r) return;
    r.pins.removeAll();
    r.pins.addMany(items.map(({ spring: s, condition }) => new Graphic({ geometry: point(s), symbol: pinSymbol(condition), attributes: { springId: s.id, name: s.nameEn } })));
    let stop = false;
    void (async () => {
      await r.labels.load(); if (stop) return;
      const old = await r.labels.queryFeatures(); if (stop) return;
      await r.labels.applyEdits({ deleteFeatures: old.features, addFeatures: items.map(({ spring: s }) => new Graphic({ geometry: point(s), attributes: { name: s.nameEn } })) });
    })().catch((err) => console.error(err));
    return () => { stop = true; };
  }, [items]);

  useEffect(() => {
    const r = ref.current; if (!r) return;
    r.drone.removeAll();
    r.drone.addMany(Object.entries(orthos).map(([id, o]) => {
      // Levels stop at the sharpest tiles, so the map enlarges those when zoomed in further.
      const tileInfo = TileInfo.create({ size: 256, numLODs: o.maxZoom + 1 });
      return new WebTileLayer({
        title: `${items.find((i) => i.spring.id === id)?.spring.nameEn ?? id}${o.date ? `, ${o.date}` : ""}`, urlTemplate: orthoTiles(id), tileInfo,
        minScale: tileInfo.lods[o.minZoom].scale * 1.01, fullExtent: orthoExtent(o),
      });
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orthos]);
  useEffect(() => { if (ref.current) ref.current.drone.visible = showOrtho; }, [showOrtho]);

  const selected = items.find((i) => i.spring.id === selectedId)?.spring;
  useEffect(() => {
    const r = ref.current; if (!r) return;
    r.marks.removeAll(); if (!selected) return;
    r.marks.add(new Graphic({ geometry: point(selected), symbol: { type: "simple-marker", size: 30, color: [86, 199, 251, 0.25], outline: { color: "#56c7fb", width: 3 } } as any }));
  }, [selected]);

  // Zoom only when a different spring is selected, not when its record changes.
  useEffect(() => {
    const r = ref.current; if (!r || !selected || status !== "ready") return;
    const ortho = orthos[selected.id];
    if (ortho) { void r.view.goTo(orthoExtent(ortho).expand(1.1), { duration: 900 }).catch(() => undefined); return; }
    void r.view.goTo({ center: [selected.lon, selected.lat], zoom: Math.max(r.view.zoom, 15) }, { duration: 900 }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, status, orthos]);

  return (
    <div className="agri-map-shell">
      <div ref={box} className="agri-map-container" />
      {status === "loading" && <div className="agri-map-overlay"><div className="agri-map-spinner" /><p>Loading map…</p></div>}
      {status === "error" && <div className="agri-map-overlay agri-map-overlay--error"><p>Some map files did not load. Check the internet connection, then try again.</p><button className="btn btn--primary" onClick={() => window.location.reload()}>Reload</button></div>}
      {status === "nogl" && <div className="agri-map-overlay agri-map-overlay--error"><p>The map needs graphics acceleration. Turn it on in the browser settings under System, then restart the browser.</p></div>}
      {status === "ready" && imageryFailed && <div className="agri-map-overlay agri-map-overlay--error"><p>Satellite imagery could not load. Check the internet connection.</p></div>}
    </div>
  );
}
