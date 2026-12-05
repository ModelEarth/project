# Adding things to a 3D world by describing them

Any LLM can add an animal, plant or other thing to a world page by sending a short description in JSON. A person asks in the
talk circle, such as "add five blue fish" or "add a seahorse", and the page draws it in the world, where it moves as that
kind of thing does. `added.js` draws them, and `<world>_add` is the page action (`aquatic_add`; `canopy_add`, `meridian_add`
and `mars_add` in the scenes).

Each thing is described as a 2D drawing, a few polygons and circles, and made solid as it's added: each part is rounded
out on both sides, more where it's wider, as a cut-out would be if it were blown up. A circle becomes a ball, a trunk a log,
and a fin or a leaf stays thin. A part that lies on the first (a stripe, an eye) follows the first's surface. The GPU moves
it in the world, as the underwater world's own fish are. Keep a drawing to what reads at a glance: an outline, a part or
two of another color, and an eye.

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

Each part is a polygon or a circle, in a color, with an optional second color that it fades to at its bottom:

```json
{ "points": "4,28 18,50 4,72 24,57 40,68 62,71 80,64 95,51 80,36 62,29 40,32 24,43", "color": "#8fb8d8", "color2": "#e8f0f4" }
{ "circle": "84,46,3", "color": "#111111" }
```

- A polygon has 3 to 64 points, in order around it. It may be concave, but its edges mustn't cross.
- Up to 12 parts. Later parts are drawn over earlier ones: the body first, then markings, fins and an eye.
- Colors are `#rrggbb`.

In a .csv, `parts` is one field: parts separated by `;`, each its color (or `color/color2`), then its points, or `circle`
and `cx,cy,r`:

```
"#ff7a1a/#ff9a3a 6,32 18,50 6,68 26,58 44,69 66,70 84,62 95,50 84,38 66,30 44,31 26,42; #ffffff 44,31 51,31 51,70 44,69; #111111 circle 86,46,2.5"
```

## Examples

A pufferfish, round with spines and a small tail:

```json
{ "name": "Pufferfish", "says": "a pufferfish, puffed up", "motion": "swim", "size": 0.3, "speed": 0.5, "count": 1, "wave": 0.3,
  "parts": [
    { "points": "4,38 16,50 4,62 22,56", "color": "#c9a24a" },
    { "circle": "56,50,34", "color": "#e8c86a", "color2": "#f6eed0" },
    { "points": "56,14 60,4 62,16 76,22 84,14 82,28 90,40 98,38 90,50", "color": "#b08a3a" },
    { "circle": "76,40,4", "color": "#111111" }
  ] }
```

A manta ray from above, its wings flapping:

```json
{ "name": "Manta ray", "motion": "swim", "view": "top", "size": 4, "speed": 0.6, "wave": 0.8,
  "parts": [ { "points": "96,50 80,40 58,6 40,30 14,46 0,50 14,54 40,70 58,94 80,60", "color": "#2c3440", "color2": "#1c222c" } ] }
```

A young oak in a scene:

```json
{ "name": "Oak", "motion": "sway", "size": 9, "count": 2, "wave": 0.25,
  "parts": [ { "points": "45,100 55,100 54,60 46,60", "color": "#5a4028" }, { "circle": "50,38,32", "color": "#4a7a2a", "color2": "#2e5a1a" } ] }
```

## In code

Without the talk circle, a page's console or another script adds them the same way:

```js
pageTools.find((t) => t.name === "aquatic_add").execute({ name: "Blue fish", like: "fish", color: "#2a6cff", count: 8 })
```

Where WebMCP is on, a browser's own agent sees `aquatic_add` as a tool. In the Buzz plugin, the Goals episodes list it under
Interaction.
