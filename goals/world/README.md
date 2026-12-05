# 3D world pages

Each world (`groundwater/`, `aquatic/`) is a page with its own renderer. What they share is here:

| File | What it does |
|---|---|
| `flythru.js`, `flythru.css` | Flies a camera through the world, and its controls |
| `frame.js` | Lets a panel be dragged, and resized from its sides and corners |
| `panels.js`, `panels.css` | The three icons in the upper left (Episodes, Interaction and Goals; Hotspots; Assets) and their panel |
| `assets.js` | Things people add, kept in their browser (`localStorage`), and the fly and asset commands |
| `found.js` | Things a world places that lead to another episode (`found.csv`), and their card |
| `added.js`, `ADDED.md` | Things asked for in the talk circle or by any agent (`<world>_add`), drawn as textured solids that move, and refined on the developer's computer (`<world>_refine`, a critic and a designer, shown on a card). `ADDED.md` is their format, for LLMs. The defaults are `aquatic/added.csv` and `trees.csv` (the scenes) |
| `episodes.js` | The episodes in order, each a goal's story, and its page (its goal's folder) |
| `csv.js` | Reads the .csv files |
| `floorplan.js` | Draws `floorplan.svg` from a world, when it's run by hand |

Each world's folder has `hotspots.csv`, `floorplan.svg`, `assets.csv` and `found.csv`. In a .csv, the first row has the field names, lines that
start with `#` are skipped, a field with a comma is put in double quotes, and a blank field uses its default.

Coordinates are meters: x is east, y is up and z is south. In a page's console, `GroundwaterWorld.camera` or
`AbyssWorld.camera` starts with where the camera is.

## Episodes and the world page

A goal with a story (the Story column of `../world.csv`) is an episode: a 3D world. There are five, in `episodes.js`'s order,
each with a page in its goal's folder: cave (`groundwater/`), kelp (`aquatic/`), canopy (`conservation/`), meridian
(`internet/`) and mars (`space/`). The last three are scenes from the Goals plugin, each on its own: `canopy.js`,
`meridian.js` and `mars.js` in their folders, with `goals-ring.js` here, all written by `build-goals.mjs` in the worlds-plugin
repo. Their `index.html` shows the scene in `#fullscreen`, and their `index.md` isn't loaded.

The plugin itself is `goals-plugin.js`, made by the same build, and this folder's `index.html` shows it:
`/project/goals/world/#story=kelp` opens that episode, and `&tour=1` tours them all from there.

Off the plugin, links to an episode go to its page: the goals menu's squares (`../js/world-goals.js`, each to its goal's
folder), the Episodes tab (`worldPanels({ ..., episodes: "cave" })`), found things, and in a scene's page the [ and ] keys too.
"Tour all episodes" goes to the world page, which tours them. In the plugin, `window.GoalsEpisodes` goes to the episode
without leaving the page, and knows an episode's folder in a link.

## hotspots.csv

| Field | Default | |
|---|---|---|
| `name` | | What it's called in the list and captions |
| `short` | `name` | Its label on the floorplan |
| `kind` | | `to`: fly to it, with the camera pointed at it while passing. `through`: fly along its path. |
| `x`, `y`, `z` | | to: the point the camera is pointed at |
| `pass` | `around` | to: which side to fly by on: `over`, `under`, `north`, `south`, `east` or `west`, two of them (`over west`), or `around` |
| `distance` | 14 | to: meters from it to pass at |
| `height` | 0 | to: meters above y to pass at |
| `range` | 60 | to: meters away at which the camera turns to it |
| `tilt` | 32 | How far down the camera may tilt to look at it, in degrees |
| `speed` | 1 | Times the usual speed there |
| `weight` | 1 | How likely it's picked, beside the others |
| `path` | | through: the points to fly by, in order, as `x y z; x y z` |
| `ways` | both | through: `one` flies the path only in this order |
| `look` | | through: a point to look at, as `x y z` |
| `center` | true | through: false leaves its points where they are. Otherwise they're moved to the middle of a passage. |
| `pin` | where it is | Where its pin goes on the floorplan, as `x z` |
| `says` | | A caption when the camera turns to it, or it's flown into |

A hotspot that the camera has no way to is named in the console.

## floorplan.svg

Its viewBox is in the world's meters (x across, z down), so pins need no conversion. Edit it by hand, or draw it again after a
world changes: `copy(await GroundwaterWorld.floorplan())` (or `AbyssWorld`) in the console, and paste it into the file. Its
colors are CSS variables set in `panels.css`.

## found.csv

What the world places that leads to another episode: always there, listed under Found, pinned on the floorplan, and a place
the fly-through goes. When the camera comes up to one and faces it, a card says what it is and links to its episode.

| Field | |
|---|---|
| `id` | Which model it is, in `found.js` (`MODELS`): fiber, roots, meteorite, outflow, satellite, cable, seed-pod, seep |
| `name`, `short` | What it's called, and its label on the floorplan |
| `x`, `y`, `z` | Where it is. It's moved down onto what's below it, or up to what's above |
| `keep` | `ground` (the default), `ceiling` (it hangs from it), or `open` (where it is) |
| `yaw`, `tilt` | How it's turned, and tipped over, in radians |
| `scale` | Its size, times the model's own |
| `story` | The episode it leads to (`episodes.js`) |
| `says` | What it is, in the hotspots list |

Its light is its episode's goal color. The world draws `worldFound()`'s mesh in its own pass, with its own light and fog: in
groundwater, `FOUND` in `groundwater/assets.js`; in aquatic, `foundThings()` in `aquatic/assets.js`.

## assets.csv

| Field | |
|---|---|
| `id` | Which drawing and mesh it is, in the world's `assets.js` |
| `name`, `short` | What it's called, and its label on the floorplan. Numbers are added: Shark 2. |
| `scale` | Its size, times the mesh's own |
| `max` | How many can be added |
| `keep` | Where it goes: `ground`, `seabed` or `open` water |
| `moves` | `true` when it moves by itself, so its pin and the fly-through follow it |
| `distance` | Meters away that the camera passes it at |
| `says` | Its caption |

A row alone isn't enough for a new kind of asset: it also needs a drawing in `DRAWINGS`, and a mesh and shader, in that world's
`assets.js`. For a new sea animal, add it to `KINDS` (its size, speed and depths) and `MESHES` too, and its body's movement to
`bend` in the shader.

What people add is saved in their own browser only, as `groundwater-assets` or `aquatic-assets`.

What's made from a description (`added.js`) is kept as `<world>-added`, and on the developer's computer the talk circle's
local bridge also writes each one to an `added` folder beside the page (`added/<id>.json`). `.gitignore` here and the
webroot's `.assetsignore` keep those folders out of git and off the site. The bridge has to be restarted to have that route.

## Connecting another world

1. Give `flyThru` the world's distance field, and its hotspots from `loadHotspots("hotspots.csv")`.
2. Call `worldAssets({ world, url, flight, spot, drawing, changed, solid })`. Draw what `changed` hands over.
3. Call `worldFound({ world, url, flight, field, camera, fullscreen })`, and draw its mesh.
4. Call `worldPanels({ fullscreen, world, title, flight, camera, hotspots, plan, assets, episodes, found })`, with its story
   as `episodes` if it's an episode, and the found list.
5. Call `worldTools`, and register the world's own commands through the panels' `tool`, so they're listed under Interaction.
6. Link `flythru.css`, `../css/world-goals.css` and `panels.css` in its page. `aquatic/flight.js` is the shorter example.

New files aren't served until the dev server restarts.
