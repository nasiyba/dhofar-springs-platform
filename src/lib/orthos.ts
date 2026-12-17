import { useEffect, useState } from "react";

export interface Ortho { date: string; minZoom: number; maxZoom: number; west: number; south: number; east: number; north: number }

/** Drone orthophotos by spring id. tools/tile_ortho.py writes the tiles and public/ortho/index.json. */
export function useOrthos(): Record<string, Ortho> {
  const [orthos, setOrthos] = useState<Record<string, Ortho>>({});
  useEffect(() => {
    let live = true;
    // No file means no orthophotos yet, so the platform simply works without them.
    fetch(`${import.meta.env.BASE_URL}ortho/index.json`, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : {})).then((x) => live && setOrthos(x)).catch(() => undefined);
    return () => { live = false; };
  }, []);
  return orthos;
}
export const orthoTiles = (id: string) => `${new URL(`${import.meta.env.BASE_URL}ortho/${id}/`, window.location.href).href}{level}/{col}/{row}.webp`;
