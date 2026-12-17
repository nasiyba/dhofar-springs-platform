"""Build the 3D model of a spring from a drone survey (orthophoto, DSM and DTM as GeoTIFF).

    py -3.13 -m pip install rasterio pillow numpy
    py -3.13 tools/make_3d.py minhal --ortho "C:\\path\\ortho.tif" --dsm "C:\\path\\dsm.tif" --dtm "C:\\path\\dtm.tif"

"minhal" is the spring id in src/data/springs.json. The original files are only read, never changed.
Options: --around 300 keeps only a 300 m square centred on the spring, which shows more detail.
         --grid 1200 makes a finer model that needs a stronger graphics card (default 900).
"""
import argparse, heapq, json, math, re, shutil, sys
from pathlib import Path

try:
    import numpy as np, rasterio
    from PIL import Image
    from rasterio.enums import ColorInterp, Resampling
    from rasterio.transform import from_origin
    from rasterio.vrt import WarpedVRT
    from rasterio.warp import transform as warp_points, transform_bounds
except ImportError as e:
    sys.exit(f"Missing package: {e.name}. Run: py -3.13 -m pip install rasterio pillow numpy")

ROOT = Path(__file__).resolve().parent.parent
AROUND = ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1))

def heights(path, crs, transform, cols, rows):
    """Heights on the shared grid, NaN where there is no data."""
    with rasterio.open(path) as src:
        if not src.crs: sys.exit(f"{Path(path).name} has no coordinate system. Define it in ArcGIS Pro first.")
        if src.count != 1: sys.exit(f"{Path(path).name} has {src.count} bands. A DSM or DTM has one band of heights.")
        nodata = src.nodata if src.nodata is not None else -10000
        with WarpedVRT(src, crs=crs, transform=transform, width=cols, height=rows, resampling=Resampling.average, src_nodata=nodata, nodata=-99999, dtype="float32") as v:
            z = v.read(1).astype("float64")
    z[(z < -1000) | (z > 9000) | ~np.isfinite(z)] = np.nan
    return z

def runoff(z, limit=70):
    """Steepest-descent runoff paths (D8) after filling hollows. Returns lists of [col, row]."""
    rows, cols = z.shape; valid = np.isfinite(z); fill = np.where(valid, z, np.inf); to = np.full(z.shape, -1, dtype=int); seen = ~valid; heap = []
    for r in range(rows):
        for c in range(cols):
            if valid[r, c] and (r in (0, rows - 1) or c in (0, cols - 1) or not valid[r - 1:r + 2, c - 1:c + 2].all()):
                heapq.heappush(heap, (fill[r, c], r, c)); seen[r, c] = True
    order = []
    while heap:  # from the edge inwards, always the lowest cell first
        h, r, c = heapq.heappop(heap); order.append((r, c))
        for dr, dc in AROUND:
            y, x = r + dr, c + dc
            if 0 <= y < rows and 0 <= x < cols and not seen[y, x]:
                seen[y, x] = True; fill[y, x] = max(z[y, x], h + 1e-4); heapq.heappush(heap, (fill[y, x], y, x))
    for r, c in order:
        best = 0.0
        for dr, dc in AROUND:
            y, x = r + dr, c + dc
            if 0 <= y < rows and 0 <= x < cols and valid[y, x]:
                drop = (fill[r, c] - fill[y, x]) / math.hypot(dr, dc)
                if drop > best: best = drop; to[r, c] = y * cols + x
    acc = np.ones(z.shape)
    for r, c in sorted(order, key=lambda p: -fill[p]):
        if to[r, c] >= 0: acc[divmod(to[r, c], cols)] += acc[r, c]
    channel = valid & (acc >= max(30, len(order) * 0.0025)); fed = np.zeros(z.shape, bool)
    for r, c in zip(*np.nonzero(channel)):
        if to[r, c] >= 0: fed[divmod(to[r, c], cols)] = True
    paths = []
    for r, c in zip(*np.nonzero(channel & ~fed)):
        path = [(c, r)]
        while to[r, c] >= 0: r, c = divmod(int(to[r, c]), cols); path.append((c, r))
        if len(path) > 12: paths.append(path)
    paths.sort(key=len, reverse=True); out = []
    for path in paths[:limit]:
        p = np.array(path, float); k = np.ones(7) / 7; q = np.stack([np.convolve(np.pad(p[:, i], 3, mode="edge"), k, mode="valid") for i in (0, 1)], 1)
        out.append(q[::2])
    return out

def main():
    p = argparse.ArgumentParser(description="Build a 3D model from a drone survey")
    p.add_argument("spring"); p.add_argument("--ortho", required=True); p.add_argument("--dsm", required=True); p.add_argument("--dtm", required=True)
    p.add_argument("--around", type=float, default=0); p.add_argument("--grid", type=int, default=900); p.add_argument("--texture", type=int, default=8192); p.add_argument("--date", default="")
    a = p.parse_args()
    spring = next((s for s in json.loads((ROOT / "src/data/springs.json").read_text(encoding="utf-8")) if s["id"] == a.spring), None)
    if not spring: sys.exit(f'No spring with the id "{a.spring}" in src/data/springs.json')
    for f in (a.ortho, a.dsm, a.dtm):
        if not Path(f).is_file(): sys.exit(f"File not found: {f}")
    m = re.search(r"(20\d\d)(\d\d)(\d\d)", Path(a.ortho).name); date = a.date or ("-".join(m.groups()) if m else "")

    with rasterio.open(a.ortho) as o, rasterio.open(a.dsm) as d, rasterio.open(a.dtm) as t:
        for f in (o, d, t):
            if not f.crs: sys.exit(f"{Path(f.name).name} has no coordinate system. Define it in ArcGIS Pro first.")
        if o.count < 3 or o.dtypes[0] != "uint8": sys.exit("The orthophoto must be an 8-bit colour image.")
        lon = transform_bounds(d.crs, 4326, *d.bounds)[0]
        crs = d.crs if d.crs.is_projected and d.crs.linear_units_factor[1] == 1 else rasterio.crs.CRS.from_epsg(32600 + int((lon + 180) // 6) + 1)
        boxes = [transform_bounds(f.crs, crs, *f.bounds, densify_pts=21) for f in (o, d, t)]
    w, s, e, n = max(b[0] for b in boxes), max(b[1] for b in boxes), min(b[2] for b in boxes), min(b[3] for b in boxes)
    if w >= e or s >= n: sys.exit("The orthophoto, DSM and DTM do not overlap. Check that they are from the same survey.")
    (sx,), (sy,) = warp_points(4326, crs, [spring["lon"]], [spring["lat"]])
    inside = w < sx < e and s < sy < n
    if a.around:
        cx, cy = (sx, sy) if inside else ((w + e) / 2, (s + n) / 2); h = a.around / 2
        w, s, e, n = max(w, cx - h), max(s, cy - h), min(e, cx + h), min(n, cy + h)
    print("Reading heights...", flush=True)

    def grid(w, s, e, n):
        cell = max(e - w, n - s) / (a.grid - 1); cols, rows = max(2, int((e - w) / cell) + 1), max(2, int((n - s) / cell) + 1)
        return cell, cols, rows, from_origin(w, n, cell, cell)
    cell, cols, rows, tf = grid(w, s, e, n)
    dsm = heights(a.dsm, crs, tf, cols, rows); ok = np.isfinite(dsm)
    if not ok.any(): sys.exit("The DSM has no heights in this area.")
    if not a.around:  # trim the empty margin so the detail goes where the survey is
        r, c = np.nonzero(ok.any(1))[0], np.nonzero(ok.any(0))[0]
        w, e, n, s = w + c[0] * cell, w + (c[-1] + 1) * cell, n - r[0] * cell, n - (r[-1] + 1) * cell
        cell, cols, rows, tf = grid(w, s, e, n); dsm = heights(a.dsm, crs, tf, cols, rows)
    dtm = heights(a.dtm, crs, tf, cols, rows)

    print("Preparing the photo...", flush=True)
    k = a.texture / max(cols, rows); tw, th = round(cols * k), round(rows * k)
    with rasterio.open(a.ortho) as src:
        alpha = src.count >= 4 and src.colorinterp[3] == ColorInterp.alpha
        opts = dict(crs=crs, transform=from_origin(w, n, cell * cols / tw, cell * rows / th), width=tw, height=th, resampling=Resampling.average, warp_mem_limit=512)
        if not alpha: opts["add_alpha"] = True
        with WarpedVRT(src, **opts) as v: rgba = np.moveaxis(v.read([1, 2, 3, 4 if alpha else v.count]), 0, -1)
    shown = np.asarray(Image.fromarray(rgba[..., 3]).resize((cols, rows), Image.BOX)) > 127
    dsm[~shown] = np.nan; ok = np.isfinite(dsm)
    if not ok.any(): sys.exit("The orthophoto and DSM have no area in common.")
    gaps = ok & ~np.isfinite(dtm); dtm = np.where(gaps, dsm, dtm); dtm = np.where(ok, np.minimum(dtm, dsm), np.nan)
    if gaps.any(): print(f"Note: the DTM has no data for {gaps.sum() / ok.sum():.0%} of the area. The DSM is used there.")

    print("Calculating runoff paths...", flush=True)
    step = max(1, math.ceil(max(cols, rows) / 360)); coarse = dtm[step // 2::step, step // 2::step]
    paths = [[[round(float(c) * step + step // 2, 1), round(float(r) * step + step // 2, 1)] for c, r in q] for q in runoff(coarse)]

    lo, hi = float(np.nanmin(dtm)), float(np.nanmax(dsm)); rng = max(hi - lo, 0.01)
    pack = lambda z: np.where(ok, np.round((np.where(ok, z, lo) - lo) / rng * 65534), 65535).astype("<u2").tobytes()
    out = ROOT / "public/model3d" / a.spring; tmp = out.with_name(out.name + "_new")
    if tmp.exists(): shutil.rmtree(tmp)
    tmp.mkdir(parents=True)
    (tmp / "heights.bin").write_bytes(pack(dsm) + pack(dtm))
    Image.fromarray(rgba[..., :3]).save(tmp / "photo.jpg", quality=86)
    c, r = (sx - w) / cell, (n - sy) / cell; at = [round(c, 1), round(r, 1)] if 0 <= c < cols - 1 and 0 <= r < rows - 1 and ok[int(r), int(c)] else None
    (tmp / "model.json").write_text(json.dumps(dict(date=date, crs=crs.to_string(), cols=cols, rows=rows, cell=cell, west=w, north=n, minZ=lo, range=rng, spring=at, paths=paths)), encoding="utf-8")
    if out.exists(): shutil.rmtree(out)
    tmp.rename(out)
    index = ROOT / "public/model3d/index.json"; listing = json.loads(index.read_text(encoding="utf-8")) if index.exists() else {}
    listing[a.spring] = dict(date=date); index.write_text(json.dumps(listing, indent=2), encoding="utf-8")

    print(f"Area {ok.sum() * cell * cell / 1e4:.2f} ha, heights {lo:.1f} to {hi:.1f} m, one point every {cell * 100:.0f} cm, {len(paths)} runoff paths")
    if at: print(f"Ground height at {spring['nameEn']}: {dtm[int(at[1]), int(at[0])]:.1f} m in the DTM (the platform shows {spring['elev']} m)")
    else: print(f"Note: the point of {spring['nameEn']} is outside the survey, so the 3D view has no marker for it.")
    print(f"Done: {sum(f.stat().st_size for f in out.iterdir()) / 1e6:.0f} MB in {out}")

if __name__ == "__main__":
    main()
