# foreVR web app

## Run
Serve this folder through a local HTTP server (the app loads JSON data with `fetch`):
- `python -m http.server 8000`
- Open `http://localhost:8000`

Do not open `index.html` directly as a `file://` URL.

## JavaScript organization
The original JavaScript is divided into ordered classic scripts so its original shared top-level declarations remain available across files:
1. `js/01-core-data.js` — state, species registry, file parsing
2. `js/02-models.js` — NFI expansion, biomass, fire-risk model
3. `js/03-visualization.js` — terrain, tree rendering, forest, map, legend
4. `js/04-metrics.js` — stand metrics and comparison
5. `js/05-vr-ui.js` — VR controls, locomotion, terrain follower, tooltips
6. `js/06-main.js` — application initialization and UI wiring

## Required species data
The uploaded source referenced `data/forevr-species-json.json` but did not contain its records. The included file is an empty JSON array so the project structure is complete; replace it with the original species registry JSON to enable species resolution, tree rendering, and species-specific models. No species records have been fabricated.

`data/model-metadata.json` contains the metadata object supplied in the original source.
