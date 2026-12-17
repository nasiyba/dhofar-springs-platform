# Dhofar Springs Management Platform

Map, field visits and maintenance for the springs in the Salalah springs file.
React, TypeScript, Vite and the ArcGIS Maps SDK, with the layout of the Smart Agriculture GIS Platform in blue.

## Run it
Needs Node.js 18 or later and an internet connection (for imagery).

    npm install
    npm run dev

Open the address it prints, usually http://localhost:5173

## Add a drone orthophoto

    py -3.13 -m pip install rasterio pillow
    py -3.13 tools/tile_ortho.py "C:\path\to\ortho.tif" minhal

The second word is the spring id in `src/data/springs.json`. Tiles go to `public/ortho`.

## Add a 3D model

    py -3.13 tools/make_3d.py minhal --ortho "C:\path\ortho.tif" --dsm "C:\path\dsm.tif" --dtm "C:\path\dtm.tif"

Files go to `public/model3d`. The spring then gets a **View in 3D** button.

## Publish to GitHub Pages
In the repository settings, open Pages and set Source to GitHub Actions. Every push to `main` then builds and publishes the site.
Everyone with the link can see it. The made-up demo readings show there with a small "Example data" label.

## Where things are
- `src/data/springs.json`: the 15 springs, one location each. Ain Umran in the file is now Ain Hamran; Ain Sarit and Ain Nar were removed
- `src/data/sampleReadings.json`: made-up monthly readings for five springs, for the demo. They carry an "Example data" label on the website only. Set `VITE_DEMO_READINGS: "off"` in `.github/workflows/deploy.yml` to remove them from the website
- `public/photos` and `src/data/photos.json`: spring photos, matched by spring id
- `src/components/SpringMap.tsx`: imagery map (Esri World Imagery, no API key)
- `src/lib/logic.ts`: condition colours and flow trend
- `src/lib/store.tsx`: saves records in the browser; replace this to connect PostGIS or ArcGIS services
- `src/styles/springs.css`: additions. The other stylesheets come from the agriculture platform with greens shifted to blue

## Data credits
GeoNames (CC BY), OpenStreetMap contributors (ODbL), Mapcarta, showcaves.com (Ain Jarziz), AF Tours (Ain Hamran). Imagery: Esri World Imagery.
Locations are approximate and are not an official inventory.
