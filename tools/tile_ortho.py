"""Cut a drone orthophoto (GeoTIFF) into web map tiles for the springs platform.

    py -3.13 -m pip install rasterio pillow
    py -3.13 tools/tile_ortho.py "C:\\path\\to\\ortho.tif" minhal

"minhal" is the spring id in src/data/springs.json. The original file is only read, never changed.
Options: --date 2026-11-19 (found in the file name if left out), --max-zoom 22 for more detail and more files.
"""
import argparse, json, math, re, shutil, sys
from pathlib import Path

try:
    import numpy as np, rasterio
    from PIL import Image
    from rasterio.enums import ColorInterp, Resampling
    from rasterio.transform import from_origin
    from rasterio.vrt import WarpedVRT
    from rasterio.warp import transform_bounds
    from rasterio.windows import Window
except ImportError as e:
    sys.exit(f"Missing package: {e.name}. Run: py -3.13 -m pip install rasterio pillow")

HALF, TILE, BLOCK, MIN_ZOOM = 20037508.342789244, 256, 8, 13
ROOT = Path(__file__).resolve().parent.parent
span = lambda z: 2 * HALF / 2 ** z  # tile width in Web Mercator metres

def save(a, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(a, "RGBA").save(path, "WEBP", quality=82, method=3)

def main():
    p = argparse.ArgumentParser(description="Cut an orthophoto into map tiles")
    p.add_argument("tif"); p.add_argument("spring"); p.add_argument("--date", default=""); p.add_argument("--max-zoom", type=int, default=21)
    a = p.parse_args()
    spring = next((s for s in json.loads((ROOT / "src/data/springs.json").read_text(encoding="utf-8")) if s["id"] == a.spring), None)
    if not spring: sys.exit(f'No spring with the id "{a.spring}" in src/data/springs.json')
    if not Path(a.tif).is_file(): sys.exit(f"File not found: {a.tif}")
    m = re.search(r"(20\d\d)(\d\d)(\d\d)", Path(a.tif).name)
    date = a.date or ("-".join(m.groups()) if m else "")

    with rasterio.open(a.tif) as src:
        if not src.crs: sys.exit("This file has no coordinate system. Define it in ArcGIS Pro first.")
        if src.count < 3 or src.dtypes[0] != "uint8": sys.exit(f"Expected an 8-bit colour image, found {src.count} band(s) of type {src.dtypes[0]}.")
        alpha = src.count >= 4 and src.colorinterp[3] == ColorInterp.alpha
        w, s, e, n = transform_bounds(src.crs, "EPSG:3857", *src.bounds, densify_pts=21)
        west, south, east, north = transform_bounds(src.crs, "EPSG:4326", *src.bounds, densify_pts=21)
        pixel = (e - w) / src.width
        zmax = max(MIN_ZOOM + 1, min(a.max_zoom, round(math.log2(span(0) / TILE / pixel))))
        print(f"Image: {src.width} x {src.height} pixels, {src.crs.to_string()}, about {pixel * math.cos(math.radians(north)) * 100:.1f} cm per pixel")
        if not (west <= spring["lon"] <= east and south <= spring["lat"] <= north):
            dx = ((west + east) / 2 - spring["lon"]) * 111.32 * math.cos(math.radians(north)); dy = ((south + north) / 2 - spring["lat"]) * 110.57
            print(f"Note: the point of {spring['nameEn']} is outside the image, {math.hypot(dx, dy):.1f} km from its centre.")

        size = span(zmax)
        x0, x1 = int((w + HALF) // size), int((e + HALF) // size); y0, y1 = int((HALF - n) // size), int((HALF - s) // size)
        out = ROOT / "public/ortho" / a.spring; tmp = out.with_name(out.name + "_new")
        if tmp.exists(): shutil.rmtree(tmp)
        opts = dict(crs="EPSG:3857", transform=from_origin(x0 * size - HALF, HALF - y0 * size, size / TILE, size / TILE), width=(x1 - x0 + 1) * TILE, height=(y1 - y0 + 1) * TILE,
                    resampling=Resampling.average if size / TILE > 1.5 * pixel else Resampling.bilinear, warp_mem_limit=512)
        if not alpha: opts["add_alpha"] = True
        total, made = (x1 - x0 + 1) * (y1 - y0 + 1), 0
        with WarpedVRT(src, **opts) as vrt:
            bands = [1, 2, 3, 4 if alpha else vrt.count]
            for by in range(y0, y1 + 1, BLOCK):
                for bx in range(x0, x1 + 1, BLOCK):
                    nx, ny = min(BLOCK, x1 + 1 - bx), min(BLOCK, y1 + 1 - by)
                    data = np.moveaxis(vrt.read(bands, window=Window((bx - x0) * TILE, (by - y0) * TILE, nx * TILE, ny * TILE)), 0, -1).copy()
                    data[data[..., 3] == 0] = 0
                    for j in range(ny):
                        for i in range(nx):
                            save(data[j * TILE:(j + 1) * TILE, i * TILE:(i + 1) * TILE], tmp / str(zmax) / str(bx + i) / f"{by + j}.webp")
                    made += nx * ny
                    print(f"\rZoom {zmax}: {made} of {total} tiles", end="", flush=True)
        print()

    # Each lower zoom level is made from the four tiles above it.
    for z in range(zmax - 1, MIN_ZOOM - 1, -1):
        px0, px1, py0, py1 = x0, x1, y0, y1
        x0, x1, y0, y1 = x0 // 2, x1 // 2, y0 // 2, y1 // 2
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                big = Image.new("RGBA", (2 * TILE, 2 * TILE))
                for i in (0, 1):
                    for j in (0, 1):
                        if px0 <= 2 * x + i <= px1 and py0 <= 2 * y + j <= py1:
                            with Image.open(tmp / str(z + 1) / str(2 * x + i) / f"{2 * y + j}.webp") as t: big.paste(t.convert("RGBA"), (i * TILE, j * TILE))
                save(np.asarray(big.resize((TILE, TILE), Image.BOX)), tmp / str(z) / str(x) / f"{y}.webp")

    if out.exists(): shutil.rmtree(out)
    tmp.rename(out)
    index = ROOT / "public/ortho/index.json"
    listing = json.loads(index.read_text(encoding="utf-8")) if index.exists() else {}
    listing[a.spring] = dict(date=date, minZoom=MIN_ZOOM, maxZoom=zmax, west=west, south=south, east=east, north=north)
    index.write_text(json.dumps(listing, indent=2), encoding="utf-8")
    files = list(out.rglob("*.webp"))
    print(f"Done: {len(files)} tiles, {sum(f.stat().st_size for f in files) / 1e6:.0f} MB in {out}")

if __name__ == "__main__":
    main()
