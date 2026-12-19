# About scene builds

The scene builder (index.html, with bridge.mjs to run Claude Code on this computer) writes each scene to the webroot's scenes repo: `scenes/<topic>/<scene folder>`. The topic is the location's goal (`water` for Carlsbad, `location` for Atlanta), or else the first checked theme in this order: `ancient`, `garden`, `city`, `holiday`. With no theme it's `new`. Generating a scene again moves the earlier build to `scenes/archive/<topic>/<scene folder><n>`, and the new build starts by copying the data and tools it reuses from there. Only the archive has numbers. Starting the bridge is described in "Builder bridge" in the webroot's AGENTS.md.

## Facts for Scene Builds

A location's facts, and the files later builds reuse, are in `config/<location>/README.md`, 
in a section titled exactly **Facts for Scene Builds**, with the data files beside it. The builder's prompt points to the section by that title (the `FACTS_SECTION` constant in index.html) and tells each build to read it and follow it. Keep the title as it is, and use it for every location. The first is `config/carlsbad/README.md`, for the Carlsbad Desalination Plant, whose builds go to `scenes/water/carlsbad-desalination-plant`.

- Keep the section to facts about the real thing, with their sources. Leave the scene's own code choices out of it (colors, pipe routes, label and camera positions), so a new build makes its own layout from the prompt.
- Name the data files a new build may use, such as map data or a reference aerial, and say what's in them (origin, units, axes, extents, credits).
- For an aerial, say its projection, the extents it covers and whether it's north-up, so a build can line it up with OpenStreetMap roads and buildings. Say which map features are missing from the data (roads, building heights), so a build knows to fetch or estimate them.
- Mark what's documented, measured, assumed or illustrative.
- To keep the section short, point to longer files (.md, .json, .yaml, .pdf) rather than copying them in. A build can open files in `scenes` (its own scene, the other scenes and the archive), `project/builder/config` and `project/goals/world` without asking, and it's told to change only its own scene folder. The rest of the site isn't open to it, so put the files in the location's config folder. Web links are cited as sources, not fetched.

## A scene's own AGENTS.md

A scene's folder can have an `AGENTS.md`, such as `scenes/water/carlsbad-desalination-plant/AGENTS.md`, for what was asked for after the scene was first built: how it starts, what a click does, what a train or road has to follow. When someone asks for a change that later builds should keep, add it there.

- When a scene is generated again, the bridge copies the file from the archived build into the new one. Claude Code is told to read it first, and that it comes before the prompt where they differ. More critic rounds follow it too.
- The Carlsbad prompt also says this itself (`factsFrom` in index.html), for builds made without the bridge.
- Write what the scene has to do, so it still holds when a new build has different code. Facts about the real place go in the location's README.md (above).

## Editing the builder

- index.html holds a copy of bridge.mjs in `<script type="text/plain" id="bridge-src">`, for its Download bridge.mjs button. After editing bridge.mjs, replace that copy with the whole file, so the two stay identical. bridge.mjs must not contain `</script`.
- Restart the bridge after editing bridge.mjs, once no build is running (`/api/health` shows `"running": []`).
- `tools/scene-shots.mjs` takes screenshots of scenes from paths or URLs. It's what the page's Scene screenshots box runs, and it also runs from a terminal. Run `npm install` in tools once.
- Only `index.html`, `bridge.mjs`, `config/` and `tools/` are kept in git here. Other folders, such as `screenshots/`, stay local (project/.gitignore).
