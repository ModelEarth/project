# Adding living things to a 3D world

A person asks in the talk circle, such as "add five blue fish" or "add a palm by the water", and the LLM answering them
designs it and adds it with the page action `<world>_add` (`aquatic_add`; `canopy_add`, `meridian_add` and `mars_add` in
the scenes). `added.js` makes it a lit, textured solid and moves it in the world. Any other LLM can do the same with the
description below.

## The prompt

You're adding something alive to a 3D world: an animal, a plant, or a thing as it would be found there. The person gave
you a few words. Before you draw anything, elaborate them into the real thing, as a naturalist would describe it:

- **Its silhouette** from the side (from above for a ray, a starfish or a crab), with true proportions: how long it is
  for its height, where its fins, limbs, leaves or branches join and how far they reach.
- **Its colors**, back to belly or crown to trunk, and the marks that tell it apart: a clownfish's three white bands, a
  tang's yellow tail, a pine's tiers.
- **Its surface:** scales, spots, stripes, mottled skin or leaves, bark, and how it takes the light, from matte bark to a
  wet, glossy fish or eye.
- **How it moves**, as it would in life. A fish's body waves more toward its tail and it banks into its turns, as
  gracefully as the world's own shark. A ray's wings ripple, a jellyfish swells and sinks, a crab creeps, kelp and
  trees bend more toward their tops. Choose its motion, speed and wave from the animal, never from a default.
- **What the person said** about it: how many, how big, its color, where. Keep every one of those.

Then draw that description as parts (below). Everything is procedural: you give outlines, colors, a texture and a shine,
and the world makes the solid, its surface and its motion. No image, texture or model files.

Priorities, in this order when they conflict:

1. **It looks right at a glance:** a silhouette anyone would name, natural colors, a texture on each larger part, and an
   eye on an animal.
2. **It stays light:** at most 12 parts and 64 points a part. Spend points on the outline that shows, not on small detail.
3. **It says no more than it needs:** leave out any field whose default is right.

Before you send it, check that:

- its head faces right (x near 100), and a standing thing stands on y = 100
- no polygon's edges cross, and each part that lies on the body is listed after it
- it fills most of the 100-unit box, and `size` is its real length or height in meters
- the colors are `#rrggbb`, and the eye is the last part

## Three ways to add one

1. **One the world has**, by its name: `{ "name": "Fish" }`. The defaults are in `aquatic/added.csv` (fish, clownfish,
   angelfish, blue tang, seahorse, stingray, starfish, squid, kelp, sea anemone, sea urchin, fan coral) and `trees.csv`
   for the scenes (tree, palm, pine, kapok, fern, banana plant). The underwater world's own models (shark, octopus, sea
   turtle, dolphin, jellyfish, moray eel, whale, crab) are added by name too, as they are.
2. **One changed**: a new name, `like` (the one it starts from) and only what's different:
   `{ "name": "Blue fish", "like": "fish", "color": "#2a6cff", "count": 8 }`
3. **A new one**, with its `parts`: `{ "name": "Pufferfish", "motion": "swim", "size": 0.3, "parts": [ ... ] }`

What's new is kept in the browser, and on the developer's computer it's saved in an `added` folder beside the page, as
`<id>.json` (through the talk circle's local bridge). Git and the site leave that folder out.

## The fields

| Field | Default | |
|---|---|---|
| `name` | | What it's called. Its id is made from it |
| `says` | a `name` | A caption, when the fly-through comes to it |
| `motion` | `swim` | `swim`: loops through the open, its body waving. `crawl`: creeps on the ground. `sway`: rooted, bending in the current or wind. `pulse`: rises and sinks, swelling. `hover`: stays nearly still, turning a little |
| `view` | `side` | `side`: the drawing is its side. `top`: seen from above (a ray, a starfish) |
| `keep` | from `motion` | `open` (in the water or air) or `ground` (on the ground or seabed). swim, pulse and hover are open |
| `size` | 1 | Meters across the drawing's 100-unit box (0.05 to 30) |
| `speed` | 1 | Times its motion's usual pace (0 to 4) |
| `count` | 1 | How many, together: a school, or a stand of trees (1 to 12) |
| `wave` | 0.5 | How much it bends as it moves (0 to 1) |
| `depth` | from `motion` | How round it's made, from flat (0) to round (1). sway 1, pulse 0.9, hover 0.6, swim 0.55, crawl 0.5, and 0.35 seen from above. A fan coral is 0.15 |
| `color`, `color2` | | When changing one: the body's color, and its color at the bottom |
| `parts` | | Its drawing, the body first (below) |

## Drawing its parts

The drawing is in a 100 by 100 box, as an SVG's is: x across, **y down**, from 0 to 100.

- **Facing right.** An animal's head is at the right (x near 100), its tail at the left.
- **Centered** at 50,50, except for what stands: `sway` and a `crawl` seen from the side stand on the box's bottom edge
  (y = 100), so a tree's trunk starts at 50,100.
- **Top view:** the head still at the right, its left and right sides above and below y = 50. A ray's wings flap there.
- Use most of the box: it's the thing's size.

Each part is made solid as it's added: rounded out on both sides, more where it's wider, as a cut-out would be if it were
blown up. A circle becomes a ball, a trunk a log, and a fin or a leaf stays thin. A part that lies on the first (a band,
an eye) follows the first's surface.

| Part field | | |
|---|---|---|
| `points` or `circle` | | A polygon as `x,y x,y ...` (3 to 64 points, in order around it, edges not crossing), or a circle as `cx,cy,r` |
| `color` | | `#rrggbb` |
| `color2` | `color` | What it fades to at its bottom: a fish's pale belly |
| `texture` | `smooth` | `scales`, `spots`, `stripes` (across it, waving a little), `mottled` (skin, coral, leaves) or `bark` (along it) |
| `accent` | a darker `color` | The color of the texture's marks |
| `shine` | 0.3 | From matte (0: bark, coral) to wet or glossy (1: an eye, a dolphin) |

In a .csv, `parts` is one field: parts separated by `;`, each its color (or `color/color2`), then its texture (with
`:accent`) and `shine:` if they're set, then its points, or `circle` and `cx,cy,r`:

```
"#8fb8d8/#e8f0f4 scales:#5f86a3 shine:.6 4,28 18,50 4,72 24,57 40,68 62,71 80,64 95,51 80,36 62,29 40,32 24,43; #111111 shine:1 circle 84,46,3"
```

## Examples

A pufferfish, puffed up, with spines and a small tail:

```json
{ "name": "Pufferfish", "says": "a pufferfish, puffed up", "motion": "swim", "size": 0.3, "speed": 0.5, "wave": 0.3,
  "parts": [
    { "circle": "56,50,34", "color": "#e8c86a", "color2": "#f6eed0", "texture": "spots", "accent": "#8a6a2a", "shine": 0.6 },
    { "points": "4,38 16,50 4,62 22,56", "color": "#c9a24a" },
    { "points": "56,14 60,4 62,16 76,22 84,14 82,28 90,40 98,38 90,50", "color": "#b08a3a" },
    { "circle": "76,40,4", "color": "#111111", "shine": 1 }
  ] }
```

A manta ray from above, its wings rippling:

```json
{ "name": "Manta ray", "motion": "swim", "view": "top", "size": 4, "speed": 0.6, "wave": 0.8,
  "parts": [ { "points": "96,50 80,40 58,6 40,30 14,46 0,50 14,54 40,70 58,94 80,60", "color": "#2c3440", "color2": "#1c222c", "texture": "mottled", "accent": "#1a1f28", "shine": 0.4 } ] }
```

A young oak in a scene:

```json
{ "name": "Oak", "motion": "sway", "size": 9, "count": 2, "wave": 0.25,
  "parts": [
    { "points": "45,100 55,100 54,60 46,60", "color": "#5a4028", "texture": "bark", "accent": "#2e2014", "shine": 0.1 },
    { "circle": "50,38,32", "color": "#4a7a2a", "color2": "#2e5a1a", "texture": "mottled", "accent": "#1e4214", "shine": 0.25 }
  ] }
```

## The review, on the developer's computer

When something new is made from a description (not a default, and not one of the world's own models), the page has it
looked over and refined, up to three rounds. A card at the world's upper right shows it as it goes: each round's picture
(click it to see it larger), the critic's findings as they're written, marked major or minor, what the revision changed,
and a last picture of how it is now. Its Stop button keeps it as it is; closing it lets the review go on, told in the
world's captions.

To refine one that's there, ask for it ("Refine the mermaid: a longer tail, and brighter scales"), which is
`<world>_refine` with `name` and `notes`, or open the ⋮ menu on its card in the Assets panel: **Review and refine** starts
the card, and **Refine with notes…** asks what to change first. Any one with a drawing can be refined, the defaults too:
the revision is kept as an added one, by the same id, in place of the default. The person's notes go to the critic, which
counts what isn't so as major, and to the designer, which keeps to them first.

The same menu's **Delete** (clicked twice) takes a kind off the list, with any of it that were added, and stops its
review. One made here is forgotten: from the browser, and from the `added` folder, which the bridge moves to
`added/deleted/<id>-<time>.json`. A default or one of the world's own models is remembered as deleted (localStorage
`<world>-deleted`), with a revision of it forgotten, and **Bring back** below the cards, or asking for it by name, returns
it as it was. The menu is in panels.js and the delete in assets.js (`drop`, `restore`), so every world with assets has it.

1. **A picture** of it alone, held where it is: from both sides, three-quarters and above, and below that four moments of
   its motion. The talk circle's local bridge saves it beside the page, as `added/<id>-review-<round>.jpg`.
2. **A critic**, the talk circle's Claude asked unspoken (`VoiceChat.consult`), in a run of its own that knows nothing of
   how it was made, reads only that picture and lists what's wrong, most important first, each MAJOR or MINOR.
3. **A designer**, asked the same way with the critic's list and the description, writes the revised `<world>_add`. The
   page puts the revision in place of the old one, where it's listed and placed, and keeps it as before.

One is reviewed at a time. Something new that's added while another is being looked over, or before the talk circle
is ready, waits its turn and starts on its own, so each new one gets its card. `VoiceChat.consult(prompt, tools, { onText, signal })` streams each answer to the card and lets
Stop end it.

It stops when the critic finds nothing above minor, after three rounds, or when the thing is removed. It needs the bridge
(engine/server/local-bridge.mjs, restarted since this was added), so it's in all five worlds on the site on this computer,
but not in Buzz. The picture is `portraitOf` in `added.js`, with each world's way of taking its views: the underwater world
renders them as asked (`sheet` in `aquatic/flight.js`), and a scene poses its camera for each, zoomed so all of it fits, and
reads its canvas in the frame that draws it (`sheet` in worlds-plugin's `goals/scene.js`). A scene's tools are on its
page's list, so the page's talk circle adds and refines there. The browser console shows each round's critique.

## In code

Without the talk circle, a page's console or another script adds them the same way:

```js
pageTools.find((t) => t.name === "aquatic_add").execute({ name: "Blue fish", like: "fish", color: "#2a6cff", count: 8 })
```

Where WebMCP is on, a browser's own agent sees `aquatic_add` as a tool. In the Buzz plugin, the Goals episodes list it under
Interaction.

## Changing how they're made (added.js)

For an agent changing `added.js` itself, not for describing one. It's WebGPU, in each world's own render pass, and
procedural: no texture or model files. Each kind's mesh is made once; its motion and texture are in the shaders, and nothing
is allocated or sent per frame.

Priorities, in this order when they conflict:

1. Visual quality: their light, textures and motion.
2. Steady frames: the worlds' own target (`aquatic/prompt.md`), about 11 ms a frame at 2560×1440, with dozens of things
   added.
3. A small bundle: `added.js` is part of the Goals plugin.

To check a change, render fixed views of what's added with the world's `sheet()` (`AbyssWorld.sheet(views, { zoom })`),
and their motion over a few seconds, and give only those pictures to a critic that hasn't seen the code: it looks for
shimmer, aliasing, popping, banding and anything that doesn't read as what it's meant to be. Fix what it finds until it
reports nothing more than minor.
