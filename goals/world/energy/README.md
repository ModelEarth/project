# Clean Energy — Sunhollow Commons

Reviewable first scene for Goal 7. Everything changed is inside `goals/world/energy/`; shared modules, other goals, and global episode registries are unchanged.

## What is built

- Dependency-free procedural WebGPU neighborhood: eight homes with rooftop solar, thin solar parking canopies over cars, three wind turbines, an office datacenter, grid gateway, and a visible underground battery vault.
- Two yellow industrial quadrupeds use jointed legs and arm-mounted grippers to move battery packs from an underground exchange to the datacenter via twin freight lifts. Their delivery animation illustrates transport independently of the energy balance.
- Day/night lighting, turbine animation, directional energy-flow particles, orbit/zoom controls, a seven-stop camera tour, and an underground close-up.
- Time slider, day presets, playback, wind and cloud controls, and four learning scenarios.
- Deterministic microgrid with AC power balance, battery capacity/reserve and power limits, charging/discharging efficiency, grid imports/exports, and live explanations.
- Keyboard and touch/pointer controls, reduced-motion behavior, page tools, and a useful controls-only fallback when WebGPU is unavailable. No external assets, packages, trackers or camera permission.

## Preview

Open `preview.html` in a browser with WebGPU enabled. If the browser blocks WebGPU or pointer lock for local files, serve the scene over localhost or HTTPS instead. It includes the scene and all standalone controls; shared world panels are omitted in this offline version. Project navigation links expect the normal website context.

For the normal modular page and shared panels:

```sh
node goals/world/energy/tools/preview.mjs
```

Open `http://127.0.0.1:8898/project/goals/world/energy/`. The optional first argument changes the port. This read-only server binds to loopback and serves only this checkout under `/project/`. Alternatively serve the project using the team's existing webroot. Do not open the modular `index.html` through `file://`, because browsers block its module imports.

Rebuild the offline preview after editing source:

```sh
node goals/world/energy/tools/build-preview.mjs
```

## Files and shared integration

| File | Purpose |
| --- | --- |
| `index.html`, `energy.css` | Responsive page, controls, explanations and assumptions |
| `model.mjs` | Pure production, dispatch and repeatable day-preview calculations |
| `renderer.js` | Procedural geometry, camera and animation |
| `webgpu.js` | WGSL shaders, pipeline, buffers and scene submission |
| `flight.js` | First-person keyboard, pointer-lock and touch controls |
| `energy.js` | UI, tour, common interaction API and shared-panel adapter |
| `hotspots.csv`, `floorplan.svg` | Shared hotspot list and map |
| `model.test.mjs`, `controls.test.mjs` | Model invariants and interaction-state tests |
| `preview.html` | Generated offline review copy |

The normal page imports existing `../panels.js`, the `loadHotspots` export from `../flythru.js`, and existing shared CSS. Its orbit camera has a small local adapter for the panels' visit/jump actions. It does not use shared flyThru's collision/pathfinding engine. No shared file has been modified. The map shows the camera target in orbit mode and the viewer position in first person. **First person** starts free flight through the model. Use WASD to move, Q/E to move down/up, Shift to accelerate, and mouse look (drag when pointer lock is unavailable). On touch, drag one finger to look and two fingers to move. Keys 1–6 jump to the six named locations and return to the guided camera. Esc or the first-person toggle returns to orbit. H shows frame cadence in FPS. Movement is bounded by the scene extents and has no object collision.

`window.EnergyWorld` exposes `setTime(hour)`, `setWeather({wind, cloud})`, `preset(name)`, `visit(place)`, `tour(on)`, `pause()`, and a read-only state snapshot. `pause()` stops day playback; `tour(false)` stops the camera tour. Weather uses m/s and a 0–1 cloud fraction. These actions are suitable for the team's future gesture adapter. Shared panels expose the time, scenario and visit actions as page tools. Standalone controls continue to work if the shared panels cannot load.

## Utility cutaway and battery delivery

The surface follows the two motifs in Loren’s message: photovoltaic tarps stretched over parked cars and quadrupeds delivering batteries to office datacenters. The walkable electrical gallery and freight lifts are proposed scene details. **Utility cutaway** opens the front wall beneath the parking deck. The amber feeder shows the carport’s 24/60 share of total solar output. The green feeder reverses between charging and discharge. **Follow a battery** tracks a courier to the receiving bay. Electrical flows follow the simulation independently of the illustrative delivery cycle.

## Simulation assumptions

60 kW solar (illustrative 36 kW rooftops + 24 kW canopies), 30 kW wind, 120 kWh battery, 35 kW AC charge/discharge limit, 10% reserve, 95% efficiency each direction, and 50% initial state of charge at midnight. The illustrative aggregate demand curve covers all eight homes and the small datacenter. Wind cuts in at 3 m/s, reaches rated output at 12 m/s and cuts out at 25 m/s. These are teaching assumptions, not a turbine specification or a site forecast.

Solar and wind serve demand first; surplus charges storage then exports. Shortfalls discharge storage then import. The battery never charges and discharges simultaneously. Each time preview replays from midnight at 30-second integration steps using constant selected weather. Changing wind/cloud recomputes the entire day's history. Day playback repeats the same initial state at midnight, rather than implying continuous multiday storage. Metrics show instantaneous bus power and current stored energy.

Open **Utility cutaway** and select **10:00** from the default weather settings to see the battery charge. Select **Evening demand** to see it discharge. **Sunny afternoon** shows surplus exports once the battery fills. **Windy night** shows wind generation after sunset. **Low renewables** shows the grid supplying the shortfall at the battery reserve.

## Validation

```sh
node --test goals/world/energy/model.test.mjs goals/world/energy/controls.test.mjs goals/world/energy/flight.test.mjs
node --input-type=module --check < goals/world/energy/energy.js
node --input-type=module --check < goals/world/energy/renderer.js
```

Fourteen tests cover power balance over 1,728 time/weather combinations, battery limits and losses, renewable operating limits, deterministic scrubbing, presets, tour progression/interruption, playback, reset, invalid API input, and first-person keyboard, touch, and pointer-lock transitions. The automated tests exercise the simulation and scripted controls. Browser/GPU rendering, real pointer lock, mobile feel and shared panels still need review. This environment blocked the loopback preview server.

## Coordination follow-ups

This checkout was based on local project commit `84dc998` from December 8. Check current upstream before opening a PR.

The live [Scene & Asset Builder](https://model.earth/project/builder/) calls for procedural WebGPU and a self-contained `index.html`, plus shared navigation, procedural audio, and a GPU timing report. The scene uses WebGPU and provides first-person controls. The offline bundle remains `preview.html` while the normal page loads shared project panels. A self-contained production `index.html`, procedural audio, allocation profiling and GPU timing/visual reports remain follow-ups.

- Agree the scene title, visual style and educational assumptions with Loren using the shared description/builder workflow.
- Coordinate historical timeline/ECharts work with Gary and Harsha. No historical indicators or fabricated real-world statistics have been added.
- Register Energy in the current Buzz/episode workflow after agreeing the latest registry/build conventions. No claim of Buzz registration is made.
- Connect the team's shared gesture controller to the existing EnergyWorld actions; this page does not duplicate motion recognition.
- The cutaway is conceptual, not an underground battery facility design. Costs, carbon savings, datacenter thermal behavior and mobile battery inventory are outside this first model.

Nothing has been published or sent to anyone.
