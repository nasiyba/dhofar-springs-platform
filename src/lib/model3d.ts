import { useEffect, useState } from "react";

export interface ModelInfo {
  date: string; crs: string; cols: number; rows: number; cell: number; west: number; north: number;
  minZ: number; range: number; spring: [number, number] | null; paths: [number, number][][];
}
/** Heights in metres above the lowest ground. NaN where the survey has no data. */
export interface Model { info: ModelInfo; dsm: Float32Array; dtm: Float32Array; photo: ImageBitmap | HTMLImageElement }

const folder = `${import.meta.env.BASE_URL}model3d/`;

/** Springs that have a 3D model. tools/make_3d.py writes public/model3d. */
export function useModelIndex(): Record<string, { date: string }> {
  const [index, setIndex] = useState<Record<string, { date: string }>>({});
  useEffect(() => {
    let live = true;
    fetch(`${folder}index.json`, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : {})).then((x) => live && setIndex(x)).catch(() => undefined);
    return () => { live = false; };
  }, []);
  return index;
}

export async function loadModel(id: string, signal: AbortSignal): Promise<Model> {
  const get = async (name: string) => { const r = await fetch(`${folder}${id}/${name}`, { signal, cache: "no-cache" }); if (!r.ok) throw new Error(`${name}: ${r.status}`); return r; };
  const [info, buffer, blob] = await Promise.all([
    get("model.json").then((r) => r.json() as Promise<ModelInfo>), get("heights.bin").then((r) => r.arrayBuffer()), get("photo.jpg").then((r) => r.blob()),
  ]);
  const n = info.cols * info.rows, raw = new Uint16Array(buffer);
  if (raw.length !== 2 * n) throw new Error("The height file does not match the model.");
  const decode = (from: number) => { const out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = raw[from + i] === 65535 ? NaN : (raw[from + i] / 65534) * info.range; return out; };
  return { info, dsm: decode(0), dtm: decode(n), photo: await createImageBitmap(blob, { imageOrientation: "none" }) };
}
