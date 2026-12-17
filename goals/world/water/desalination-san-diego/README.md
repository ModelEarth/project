# Desalination in San Diego

An interactive 2D map and an illustrative 3D model of the Claude "Bud" Lewis Carlsbad Desalination Plant, in Carlsbad, San Diego County. They follow seawater from Agua Hedionda Lagoon through the filters and membranes to the drinking water pipeline, and the brine back to the ocean. It's a page of its own. To link it from [Clean Water](../), add `[Desalination in San Diego](desalination-san-diego/)` to `../index.md`.

Select a part or a pipe in either view and it's selected in the other, with the same information panel.

## Files

| File | What it has |
|---|---|
| `process-flow.js` | **The one list of components and water flows**: ids, names, colors, descriptions, sources and routes. Both views and the panel read it |
| `geographic-scene.js` | Terrain, water, surrounding buildings, the former power station's grounds, the 200 m ring |
| `plant-model.js` | Each component's 3D geometry, and the outlines the 2D map uses |
| `calculations.js` | "How these numbers are calculated": each number's kind, source and page, formula, units and assumptions |
| `water-story.js` | Below the scene: how much water becomes drinkable, where the salt goes, and what more salt leads to |
| `water-animation.js` | Pipes, and arrows that move along them the way the water flows |
| `environment.js` | Time of day, wind and cloud, as the light and sky that the scene is drawn with |
| `site-map.js` | The 2D map |
| `component-interactions.js` | What's selected and shown, shared by both views |
| `data-panels.js` | The information panel |
| `report-integration.js`, `data/` | Reports, monitoring stations and measurements. See [data/README.md](data/README.md) |
| `model.js` | The water, salt and energy balance |
| `renderer.js`, `webgpu.js`, `geometry.js` | Camera, picking and labels; the shaders, with the sky, waves and night lighting; vectors and shapes. First person is `../../energy/flight.js` |
| `desalination.js`, `index.html`, `desalination.css` | The page. It also uses `../../energy/energy.css` |
| `carlsbad-map.js`, `carlsbad-aerial.jpg`, `floorplan.svg` | Map data, made by `tools/fetch-map.mjs` |
| `*.test.mjs` | Tests |

Browser files are `.js`, not `.mjs`, because some local servers send `.mjs` as plain text, which browsers won't run. The 3D view is WebGPU without a library, as in Clean Energy. Where WebGPU isn't available, the page shows the 2D map.

After changing a script or style, raise the `?v=` number throughout `index.html`, or browsers may go on using the copy they saved.

Coordinates: x is east, z is south, and 1 unit is 2 m, from 33.1388° N, 117.33695° W.

`window.DesalinationWorld` is for other scripts: `select(id)`, `view('2d')`, `pathway('brine')`, `intake('built')`, `camera('top')`, `set({ plantIntake: 90 })`, `setWeather({ hour: 18, wind: 12, cloud: .4 })`, `tour()`, `state`.

## What's documented and what's illustrative

Each component has a `basis` in `process-flow.js`, and its panel says which it is.

- **Mapped (`gis`):** coastline, lagoon, pond, jetties, building outlines and the power station's grounds (© OpenStreetMap contributors, ODbL), ground heights (USGS 3DEP), the aerial (USDA NAIP). The filter building's outline is traced from the aerial.
- **From the PDF (`pdf`):** [the San Diego Water Board's 2020 maps](https://www.waterboards.ca.gov/sandiego/board_info/agendas/2020/feb/item5/Item5_SD2_Map.pdf) show the intake, pumps and flows, but the schematic isn't to scale, so their positions here are approximate.
- **Illustrative:** the equipment's size, shape and arrangement, pipe routes, product water tanks, and other building heights. Pipes are drawn above ground so they can be seen.
- **Decoration:** time of day, weather, waves, street lamps, lit windows and the windsock. They don't change the simulation.
- **Simulated:** all changing numbers. Nothing is live data from the plant.

The panel marks each kind of number with its own color: purple for simulated or calculated, yellow for documented, green for measured, red for permitted limits, and a dashed gray outline for assumed.

**Brine waste:** the Tentative Order's 50 MGD example has 54 MGD of brine waste. That's the membranes' 50 MGD of concentrate and 4 MGD of filter backwash (Figure C-1). `model.js` keeps them apart as `brine` and `backwash`, and `waste` is their sum.

**Two intakes:** the PDF shows wedgewire screens in the lagoon. The [2026 draft permit](https://www.waterboards.ca.gov/sandiego/board_info/agendas/2026/december/item5/item5_sd1_revised_tentative_order.pdf) describes what was built in 2024, eleven traveling screens on the shore. The page starts with the PDF's, and a switch shows the other.

## From the Clean Energy page

Imported as they are: `flight.js` (first person), `energy.css`, the shared panels, and the scrolling over the scene. Adapted here, since they're written into that page's own scripts: the sun's path and sky colors, the pace of the day, the time presets, the controls that move onto the scene, and the sun's shadows. Its `.mjs` files can't be imported on servers that send them as plain text.

## To do

- Add more published measurements to `data/measurements.csv`. It has only the readings that the Tentative Order summarizes.
- Check whether the Water Board adopted R9-2026-0007 on December 9, 2026, then change "Tentative Order" and "draft permit" on the page.
- Questions in plain language. The page already offers its actions as tools to the shared voice panel (`desalination.js`).
- Compare the layout with Figures 3 and 4 of the Water Authority's 2016 supplemental environmental report.
- The aerial was put together from two saved exports of the same USGS service. `node tools/fetch-map.mjs` replaces it with a single one when the service answers.

## Tests

```sh
node --test
```
