# Plan: hotspots panel, floorplan, assets, and the fly-through in the Aquatic world

**Built.** `README.md` has how it works now. Where it differs from the plan below: the aquatic floorplan has no
kelp dots, since the world frees its kelp data after loading. Animals steer around rock but not around each other, and the
fly-through doesn't treat them as solid. The manta rays' pin stays where hotspots.csv puts it.

Not checked: a real phone or touch screen, the talk circle docked in the upper left, the agents column, and spoken commands.

## The request, verbatim

> Add a panel with a list of clickable hotspots adjacent to a floorplan styple overview with the same hotspot locations that
> are also clickable. Short names on the hotspots on the floorplan. Share all of the functionality created for the aquatic
> flythru with the http://cloudroot.localhost/project/goals/world/aquatic/ page. Manage the list of hotspots as a .csv file in
> each folder. The floorplans can be their own files also. Open the hotspots panels with an icon in a div that contains
> goalsTabsIcon. Place the new icons to the right of the goalsTabsIcon icon. Also add an assestsIcon there and have it reveal
> a panels that includes a log cabin that can be added to the groundwater world. For the aquatic page, include various
> underwater animals in the assets, including sharks and octopus that have their own body movements when added to the world.

"The aquatic flythru" is read as the fly-through built for **groundwater**, since aquatic has none yet.

## Decided (the user's answers)

1. **goalsTabsIcon.** "Don't show the goals tabs on the other pages, but add the goalsTabsIcon icon in the upper left to reveal
   each page's unique MCP extra commands." So each world page gets a div `#worldIcons` in the upper left with its own
   `#goalsTabsIcon`, which opens a **Commands panel** (step 2a), then `#hotspotsIcon` and `#assetsIcon` to its right. No Goals
   tabs there. The Goals page itself is left alone: it has no 3D world.
2. **A click on a hotspot flies there** (`flight.visit(name)`), and a double-click jumps there.
3. **Added assets stay** for that visitor (localStorage, per world). "Yes, with Remove and Remove all in a select menu with a
   check list of the assets, So individual assets can be unchecked." See step 5.
4. **Aquatic's talk circle** starts as the lower-right icon (`data-talk-icon="lower-right"`), as groundwater's does.

"assestsIcon" is taken as a typo: the id is `assetsIcon`.

## Where things stand

Pushed and live (project e4c4320, engine 77799b6, CloudRoot 2505786): the groundwater world with its fly-through.

- `world/flythru.js` (343 lines, ES module): `flyThru({ fullscreen, cam, field, sample, escape, changed, sees })` and
  `loadHotspots(url)`. Returns map, start, stop, step(dt), hold, visit(name), setSpeed, setZoom, openPanel, spots, hotspot,
  inside, travel, on, zoom, speed. `map(list)` builds the roadmap and returns the names of unreachable hotspots.
- `world/flythru.css`: `#flyThru`. Hidden in `html.playMode`, while `.voice-chat-ui[data-open]`, when closed with its X.
- `groundwater/hotspots.yaml`: 16 hotspots (10 to, 6 through). Field notes are in its header.
- `groundwater/world.js`: `around(x,y,z)` (distance field with trees, stalactites, windmill, cutaway), `way(i)` (random
  roadmap points), `center(p)`, `plan()`, `takeOff()`, `flyAnew()`, `caption(text)`, key F, `window.GroundwaterWorld`.
- engine: the voice widget's slot "above" its row; the talk circle's `.talk-circle-center` button dispatches
  `talk-circle:center` when `#fullscreen[data-talk-center]` is set.

Uncommitted in project: `aquatic/*` (all of the aquatic world's integration), `goals/css/goals.css` (Letterpress) and this file.
`world/data/` stays untracked.

Axes in both worlds: x east, y up, z south, meters. Yaw 0 looks along -z; `yaw = atan2(dx, -dz)`, so flythru.js works in
aquatic as it is.

## Rules that apply

- Commit or push only when asked; show what will be committed first. No AI attribution lines. No `world/data/`.
- `alert()` text on one line, parts separated with ` | `.
- Nothing outside the CloudRoot webroot is run or changed. No `npx wrangler deploy`.
- New files aren't served until the dev server restarts: stop the running background shell (last one b9t7wfdeu) with TaskStop,
  then `cd worker && npm run dev` in the background. Never two. Edited files: `fetch(url,{cache:'reload'})`, then reload.
- Aquatic: WebGPU, no engine, MIT notice stays, no per-frame allocations, everything procedural (no model or image files).
- Scope every style to its own ids. Localsite's header, the voice widget and the talk circle aren't restyled.

## Files

| File | What |
|---|---|
| `world/flythru.js`, `.css` | `loadHotspots` reads .csv. Moving hotspots and added obstacles (below) |
| `world/csv.js` (new) | `parseCsv(text)`: quoted fields, commas and newlines inside quotes, `#` comment lines skipped |
| `world/panels.js`, `panels.css` (new) | `#worldIcons`, the hotspots panel with the floorplan, the assets panel |
| `world/assets.js` (new) | Shared: reads assets.csv, places, moves, removes and remembers assets, mesh builders' helpers |
| `world/README.md` (new) | Fields of hotspots.csv and assets.csv, and how to connect a new world |
| `groundwater/hotspots.csv` | Replaces hotspots.yaml (deleted once the CSV gives the same 16 spots) |
| `groundwater/floorplan.svg`, `assets.csv`, `assets.js` | Its plan, its list (log cabin), its mesh and shader |
| `aquatic/hotspots.csv`, `floorplan.svg`, `assets.csv`, `assets.js` | Same for aquatic (animals) |
| `aquatic/world.js`, `world.css`, `index.html` | Connects flythru, panels and assets |

## Step 1. hotspots.csv

Columns: `name,short,kind,x,y,z,pass,distance,height,range,tilt,speed,weight,path,ways,look,center,says`

- `short`: the floorplan label, about 10 characters ("Falls", "Bat cave", "Lake").
- `x,y,z`: the point looked at (kind to). `path` and `look` as `x y z; x y z; …`. Empty cells take the defaults in `map()`.
- Multi-word `pass` without commas (`over west`).
- `loadHotspots(url)` turns rows into the same objects the YAML gave, so `map()` doesn't change. Remove its YAML loader.
- A path hotspot's pin on the plan is at the middle of its path; optional `map_x,map_z` columns move a pin that overlaps.
- Check: the 16 spots are deep-equal to the YAML's (a Node script in the scratchpad) before hotspots.yaml is deleted.
- Update `prompt-groundwater.md` and the comments that name hotspots.yaml.

## Step 2. Icons and the hotspots panel (world/panels.js)

- `#worldIcons`: a div in `#fullscreen`, upper left, with the look of `.goals-tabs-icon` (project/goals/css/goals.css line 332:
  40px round, rgba(10,12,20,.5), blur, left 16px, or 76px while the talk circle's icon is in the upper left). The world pages
  don't load goals.css, so panels.css carries that look, scoped to `#worldIcons`. `TABS_ICON` is in goals.js line ~1043.
- goalsTabsIcon keeps goals.js's `TABS_ICON` drawing and class `goals-tabs-icon`, so it's the same icon as on Goals.
- Order: goalsTabsIcon, hotspotsIcon (map pin), assetsIcon (box/plus). `aria-expanded`, titles, focus rings. Hidden with
  `html:is(.beanPanelOpen, .pagetabsOpen)`, as goalsTabsIcon is. The agents column (`.talk-circle-agents-col`) is in the upper
  left below the talk icon's spot: check it clears the icons and an open panel.
- `#gw-panel` is centered at the top with `max-width: calc(100% - 140px)`: widen its margin so it clears three icons, and test
  at 700–1100px wide.
- Hotspots panel: the list at the left, the floorplan beside it (stacked under ~720px, at most ~70% of the height,
  scrolls inside). Opens under the icons, with an X. One of the three panels (Commands, Hotspots, Assets) is open at a time. Hides in
  `html.playMode` like `#flyThru`.
- List rows: name, and what it is (fly to / fly through). A hover on a row lights its pin, and on a pin its row.
- Pins: `<g>` buttons (tabindex, Enter/Space) drawn over the SVG at (x, z), with the short name. Nudge labels that overlap.
- The one it's flying to is marked in both (`flight.hotspot`). A camera marker with a view cone moves on the plan, updated at
  10 per second by transform only while the panel is open.
- Click → `flight.visit(name)`. When there's no way (`map()` said so, or visit returns false) → jump: a new
  `flight.jump(name)` through the world's own fade, at the hotspot's first stop, looking at it.
- The panels are all `#worldPanel` with a section each, so their place, X and hiding are the same.
- A page action for voice: `groundwater_fly_to` and `aquatic_fly_to` (registerPageTool, as the other actions are).

## Step 2a. The Commands panel (goalsTabsIcon)

- It lists the commands only this page has: the MCP tools it registers with localsite.js `registerPageTool` (kept in
  `window.pageTools`, and offered to the browser's own agent by WebMCP, `modelContext.registerTool`). Not the ones every
  page shares (talk-circle.js show_voices, move_talk_circle…, voice-chat.js set_voices, trivia.js, localsite.js's own): those
  are already in the talk circle's ⓘ commands tabs.
- How it tells them apart: each world registers through one helper in panels.js, `worldTool(tool)`, which calls registerPageTool and
  adds the name to the page's own list. The extra fields aren't put on the tool itself, since WebMCP gets the same object. Move
  groundwater's and aquatic's existing tools to it.
- Each command shows its name in plain words, its tool name in small type (`groundwater_level`), its description, and
  controls made from its inputSchema: an enum as buttons, a number with minimum and maximum as a slider, a boolean as a
  toggle, and Run for the rest. They call the tool's own `execute(input)`, and what it returns shows below it (role=status).
- Groundwater today: groundwater_view, groundwater_level, groundwater_cutaway, groundwater_sound. Aquatic: aquatic_view,
  aquatic_sound. This plan adds `_fly_to`, `_flight` (start, stop, speed), `_add_asset` and `_remove_asset` to each.
- A line at the top says Claude can run these too, by voice or from an MCP-aware browser. The list updates when a tool is added.
- Titles: "Show this page's commands" / "Hide…", `aria-expanded`, `aria-controls`.

## Step 3. Floorplans (own .svg files)

- `viewBox` in meters, x east and z south, so pins need no conversion: groundwater about `-130 -110 260 260`, aquatic
  `-152 -152 304 304`.
- Style: architect's plan. Pale lines on dark blue, thick cut walls, thin fixtures, a north arrow and a scale bar (feet).
  Themeable by `currentColor`/CSS variables, under about 40 KB.
- Groundwater: plateau and cliff edge (wall), lowland, river and stream, lake, sinkhole; the caves below the plateau as
  dashed rooms; wells as fixtures.
- Aquatic: canyon walls at about y = -38, ledges, the ship, whale sculpture, kelp as hatching, cave opening.
- Made once from the world's own data: a helper on each world's API (`floorplan()`) samples a slice of the field and
  traces it (marching squares, simplified) to SVG path text. The output is saved as the file, then tidied by hand. The helper
  stays for when the world changes. No tracing at run time.

## Step 4. The fly-through in Aquatic

`aquatic/world.js` is readable code above and below one 93 KB minified line (line 114). Make changes in that line as small
exact replacements with a script that asserts each old string occurs once, and note them in `aquatic/PLAN.md`. Names there:

- Camera state: Float64Array `R`: `R[Ce],R[Oe],R[Me]` = x,y,z (indices 0,1,2), `R[w0]`=yaw (3), `R[h0]`=pitch (4), velocity
  `R[$t],R[Zt],R[Qt]` (13–15), time `R[pn]`. `er(ex,ey,ez,ax,ay,az)` sets the camera; `Yt` = the six viewpoints
  `[[10,1.3,7,-9,-31,-10],[50,1.3,34,58,-23,8],[-26,2.2,-100,0,-9,-108],[-55,1.5,-18,-60,-30,8],[10,1.2,-62,6,-22,-90],
  [3,1.6,62,1,-28,100]]` (their y is above the seabed, raised at load by `I.gy`), in VIEWS order whale, ship, kelp, sponges,
  boulders, cave. `jt` is the original's own 60-second path (x,y,z,ax,ay,az): good coordinates for hotspots and paths.
- Frame: `function Br(t)`: dt `c` in seconds, then input, then `R[w0]=u,R[h0]=f,…,Jo()` (collision), then `Rr()` (draw).
  Hook: after `Jo()`, call `flight.step(c)` through a `cam` adapter with getters/setters onto `R`. Looking by mouse adds to
  `Nn/Fn` inside Br: call `flight.hold()` when `C0||O0` or the touch offsets are non-zero. `h`, `A`, `E` are the key inputs:
  non-zero → `flight.stop()`.
- Field of view: `Rr()` uses `Dt` (tan of half the angle) in `i[0..]`, `i[39]`, `i[43]`. Make it `Dt*lens/zoom`. Check first
  whether `Dt` is used elsewhere (march, culling, resize).
- Limits: radius 150 in xz, y from -52 to -1.2.
- **The distance field is short.** `ht(i,j,k)` / `Er(t)` read bricks (`Is`, `b0`; origin `it,gt,et`, cell `Re`, offset `x0`)
  clamped to about ±1 m, **positive inside** rock (collision is `wt+.5>0`). flyThru needs meters to the nearest obstacle,
  negative inside. So at load build a coarse field: sample `Er`'s value on a ~1.5 m grid over the volume, and make signed distances from it
  with a two-pass chamfer (or jump flood) in a Float32Array, trilinear when read, using the fine value within 1 m. Expose the
  sampler from inside the minified function. Time it: target under 300 ms, or do it in slices while the loading bar moves.
- Obstacles beyond the rock: props, the ship, the sculpture (`I.solids`, `I.props`, `I.big` kelp). Check which are in the
  bricks. Add the rest as capsules, as `near()`/`around()` do in groundwater (move those two into flythru.js as shared helpers).
  Kelp: pass between, so a thin radius.
- Water surface: keep below y = -1.5.
- No fade in aquatic: add one (a black overlay div over the canvas is enough) for `takeOff`, `jump` and `escape`.
- Also: `#abyss-caption` (as `#gw-caption`), key F, `data-talk-center` (flythru.js sets it), prefers-reduced-motion, a
  random start from the six viewpoints, the help line, sleep while `paused`, and no panel keys moving the camera (`.voice-chat-ui`
  is in ELSEWHERE; add `#worldIcons, #worldPanel`).
- world.js is a classic deferred script: make it `type="module"`, or load flythru.js with `import()`. The second keeps the
  script as it is.
- `aquatic/hotspots.csv`, first list: to: Whale fluke, Sunken ship, Kelp forest, Barrel sponges, Floating boulders, Manta
  rays (moving, see below), Magenta seabed. through: Ship's hull, Cave, Kelp lanes, Canyon run (from `jt`).

Moving hotspots: a hotspot's `at` may be a function or `{x,y,z}` that's updated (an added shark, the mantas). `lookOn()` reads it
each time; its stops are rebuilt when it's picked, if it moves.

## Step 5. Assets panel and placing

- `assets.csv` columns: `id,name,short,scale,max,keep,moves,says` (`keep`: ground, seabed, open, surface). Groundwater: `log-cabin`.
- At the top, a card for each kind with a small drawing (inline SVG made for it), Add, and how many are placed.
- Below, a select menu ("3 assets in this world ▾") that opens a check list of the placed assets, each with its number when there
  are several of a kind ("Shark 2"):
  - A checked one is in the world. Unchecking it takes it out at once (not drawn, no pin, no hotspot, not an obstacle), and it
    stays in the list, so checking it again puts it back where it was.
  - **Remove** deletes the unchecked ones for good (disabled when none is unchecked). **Remove all** deletes every one, after a
    second click to confirm in place of a dialog ("Remove all 3?").
  - A click on a name flies to it. Keyboard: it's a disclosure button and a group of checkboxes; Esc closes it.
- Add places it in view: along the camera's direction, at the nearest spot that fits (ground: slope under ~12°, above the water table,
  clear of trees and river by `column(x,z,1)`, not within the well or cut areas; seabed: flat and clear; open: field > 3 m).
  It can also be dragged from the panel onto the floorplan, or a placed one's pin dragged to move it.
- Each placed asset: gets a pin on the floorplan, is a hotspot (`says`, name) and, if solid, an obstacle for the flight (a
  capsule in the obstacle grid; re-run `map()` only if a placed solid blocks links: otherwise just drop those links).
- Remembered in `localStorage["<world>-assets"]` as `[{id,x,y,z,yaw,seed,on}]` (`on`: whether it's checked), with try/catch.
- Page actions: `groundwater_add_asset`, `aquatic_add_asset` (enum from the CSV), and `_remove_asset` (by name, or all).

## Step 6. The log cabin (groundwater/assets.js)

- One procedural mesh, built in JS as `machines()` is (position, normal, color+kind; 40-byte stride): stacked round logs with crossed notched
  corners, gable ends, plank door, two windows with warm light, shingle roof with overhang, stone chimney, porch with posts
  and steps, stone footing that reaches down a slope. About 6 by 5 m, under ~12k triangles.
- Pipeline like `mach` (`vm`/`fm` in THINGS, MSAA and reversed depth as `solid()` sets) plus an instance buffer (position, yaw,
  scale, seed), `discard` past `u.cut.x` as fm does. Procedural wood grain, rings on log ends, moss near the ground,
  light from `litT` and the sun, as `rock()` does. Wet darkening in the rain half. Chimney smoke: a few more puffs in the
  existing puffs pass.
- Bakes aren't redone, so it casts no baked shadow: add a soft contact shadow under it (a term in `rock()` from up to 4 cabin
  positions in the uniforms, or a blob decal).
- Shape-check it once with one contact sheet (4 views), not a recording.

## Step 7. Sea animals (aquatic/assets.js)

Animals: **shark**, **octopus**, sea turtle, dolphin, jellyfish, moray eel, whale, crab. Each a procedural mesh (lofted rings, as
the world's own `tn`/manta builders) with a body coordinate per vertex, and its own motion in the vertex shader:

| Animal | Body movement | Travel |
|---|---|---|
| Shark | side-to-side wave growing to the tail, tail beat tied to speed, pectorals tilt and the body banks in turns | patrols, wide turns, bursts now and then |
| Octopus | mantle pulses, 8 arms each with its own phase curl and trail; jets backward, arms streaming; crawls with arms reaching on the seabed; color shifts | crawl ↔ jet, rests on rocks |
| Sea turtle | front flippers stroke (down fast, up slow), rear ones steer, head lifts | slow glides, rises to the surface and back |
| Dolphin | up-and-down wave, fluke beat | fast arcs, in pairs |
| Jellyfish | bell contracts and opens in a ring wave, tentacles lag behind | drifts up on each pulse, sinks between |
| Moray eel | long traveling wave the whole body through | in and out of rock near its home |
| Whale | slow vertical fluke, pectoral sweep, jaw line | long straight passes in open water |
| Crab | 8 legs in alternating gait, claws lift | sideways on the seabed |

- Movement: small state per animal in preallocated Float32Arrays (position, heading, speed, phase, mode, timers), stepped on the CPU
  each frame, steering by the same field as the flight (look ahead, turn from rock, stay in its depth band), never closer than
  ~4 m to the camera. Pose values go in the instance buffer; the bending is all in the vertex shader. At most ~24 animals.
- Pipeline: copy how the mantas are drawn (`vsManta`/`fsManta` pipeline `Ro`, instance buffer `Io`, in `Rr()` after the props), using the
  same common WGSL chunk (`struct G`, `fog`, `sunE`, `amb`, `shadow4`, `caus`, `zone`, `vol`, `fin`) and bind group 0 `ao`. Expose from the
  minified function: device `Y`, the common chunk, the layout, format/depth/sample settings, and a hook in `Rr()` just after the
  mantas' draw: `extra&&extra(z)`. Vertex buffers for the mantas are 16-byte packed (`rr`); the animals use their own.
- Animal shadows: none in this pass (the shadow map is static, unless the mantas are in it: check).
- Colors and patterns procedural (countershading, spots, shell scutes).
- Check motion by two renders of each animal half a second apart, side by side in one contact sheet.

## Step 8. Checks (kept small)

- CSV: 16 groundwater spots equal to the YAML's. Aquatic: `map()` reports no lost hotspots.
- Flights run numerically with `flight.step()` in a loop, as for groundwater: 6 × 240 s each world at 1×, 2 at 3×, 1 backward:
  0 steps inside an obstacle, never stuck, hotspots reached, share of head-on views under 8 m.
- Groundwater again with 3 cabins, aquatic with 12 animals: 0 collisions with the cabin, no animal inside rock over 5 minutes.
- Click each list row and each pin (by script), plus a few real clicks. Keyboard on pins. Add, drag, uncheck, check, Remove, Remove all, reload: assets come back, unchecked ones still unchecked.
- Commands panel: only the page's own tools, each runs from its controls, and a tool registered later appears.
- Frame time before and after: groundwater with 3 cabins, aquatic with 12 animals, against aquatic's own H stats. Allocation-free frames.
- Icons and panels at 1600, 1100, 700 and 400px wide, light and dark, with the talk circle docked in each corner, and while
  the bean panel or page tabs are open.
- At most: one contact sheet for the cabin, two for the animals, one for each panel. No recordings.

## Order and size

1. CSV, parser, README (small). 2. Icons, Commands panel, and hotspots panel with the groundwater floorplan. 3. Aquatic fly-through (the riskiest: field,
minified hooks). 4. Aquatic floorplan and hotspots. 5. Assets panel with the log cabin. 6. Aquatic pipeline hook with the shark
and octopus first, then the other animals. 7. Checks, `aquatic/PLAN.md` and `prompt-groundwater.md` updates.

Each step leaves both pages working.

## Not in this pass

- Committing or pushing (only when asked; aquatic's earlier files are still uncommitted and go with it).
- Assets shared between visitors, cabins in aquatic, animals in groundwater, shadows re-baked for added assets.
