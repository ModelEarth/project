# Plan: animals that keep apart, a manta pin that moves, and kelp on the aquatic floorplan

Nothing here is built yet. `../README.md` explains the files, and `../PLAN.md` is the plan these fixes follow. File names below
without a folder are in this one, except the shared `flythru.js`, `panels.js` and `panels.css`, which are in the folder above.

## The request, verbatim

> Add a new plan with fixes for:
>
> - Animals don't avoid each other, and the fly-through doesn't steer around them.
> - The manta rays' pin stays in one place on the floorplan.
> - The aquatic floorplan doesn't show kelp

Order: 1 (pin), 2 (kelp), 3 (animals), 4 (fly-through). 1 and 2 are small and stand alone. 4 uses what 3 makes.

Keep to: no allocations per frame in aquatic, everything procedural, and Abyssal Garden's MIT notice and credit. Nothing in
groundwater changes, since only aquatic has things that move.

## 1. The manta rays' pin

Cause: `flight.js` already keeps the hotspot's `at` on the first manta (`followManta`, `manta.moves = true`), but `panels.js`
`track()` moves only pins with a `data-key`, which only assets have.

- `pins()`: keep the hotspot or asset on its pin (`g.spot = p.h`). `middle()` still decides where it starts.
- `track()` (each 100 ms): go through `layer.children`, and move each pin whose `spot.moves` is true and isn't being dragged
  to `spot.at`. This replaces the `[data-key]` lookup, for assets too. A hotspot with a `pin` in its .csv stays at that pin.
- Short names: they're placed once, for where the pins were, so a moving pin's name can end up over another. Place the names
  again (not the pins) when a moving pin has gone 40 px since the last time, at most every 2 s. Split that part of `pins()`
  into `names()`.
- Check: open Hotspots for 30 s. The Mantas pin circles (its center is about 1, 3.5 with a radius of 14) and stays on the camera
  marker while the camera follows it. Clicking the pin as it moves flies there. Dragging an asset's pin still works. Keyboard focus
  stays on a pin while names are placed again.

## 2. Kelp on the floorplan

Cause: `floorplan()` read the kelp's instances after loading, and `world.js` has freed them by then
(`for(const t of[I.big,I.bigF,…])t.buf=t.data=0`). So the dots came out empty and were removed.

- **Keep a count, not the instances.** In `world.js`, beside `flight&&flight.keepRock(Pe)` (by then `I` is made and not yet
  freed), add `flight&&flight.keepKelp(I.big)`. In `flight.js`, `keepKelp` counts them into a `Uint16Array` of 104 × 104 cells
  of 3 m (about 22 KB), reading every fourth one.
- `I.big` (`Xn`): 36 bytes each, so `new Float32Array(big.buf)` at `i * 9` has x, y, z in 0 to 2, and byte 32 of each is its type.
  `big` may hold other plants too. **First**, log the counts by type and by height, and compare them with the kelp forest
  (about -13, -104), the lanes and the kelp by the whale's tail. Count only the types that are kelp. If the type doesn't separate
  them, count only those well above the seabed (`seabed(x, z)`), since kelp is the tall one.
- **Drawing.** Outline the thick parts with `trace()` on the smoothed count: a soft fill in a new color `--kelp` (a muted
  green, for example `#4f8a5b`, at 40%), under the rock's outline, so canyon walls stay readable. Where it's thin, single dots
  (`M x z h0` with round caps), as the first version had. Set the threshold from the counts, so it holds at any detail level.
- `panels.css` sets `--kelp` with the other floorplan colors.
- The count depends on the detail level (`sessionStorage.abyssal`). Draw `floorplan.svg` at the highest.
- Make it again with `AbyssWorld.floorplan()`, and keep the file under 20 KB (raise `tolerance` if it's more).
- Check: kelp is drawn at the Kelp forest and Kelp lanes pins and not on bare rock, short names stay readable over it, and the load
  time is the same within 50 ms.

## 3. Animals that keep apart

Where: `assets.js` (this folder's). With at most about 30 animals, comparing all pairs each frame costs little (the whole of `step` was
0.009 ms for 23 animals).

- **Bodies.** Give each kind in `KINDS` a capsule: `long` (half its length) and `wide` (its radius), times its scale. From the
  meshes: shark 2.3 and .6, sea turtle .9 and 1, dolphin 1.5 and .45, moray eel 1.2 and .15, whale 6.4 and 1.7 (its flippers
  reach 4.3). Octopus 1.4, crab .7 and jellyfish .6 are balls, and a jellyfish's tentacles hang 2.4 below it. Capsule ends go in
  one preallocated `Float32Array`, filled once at the start of `step`.
- **`gap(x, y, z, but)`**: meters from a point to the nearest body, less its radius, leaving out the animal `but`. The six
  mantas are in it too, as balls on the paths they already have: `inner.mantas`, 8 numbers each (x, y, z, radius, phase, speed,
  size, seed), by the formula in `followManta`. They don't turn for anyone. Others turn for them.
- **Swimmers** (shark, turtle, dolphin, eel, whale): `clear()` takes the lesser of the rock's distance and `gap`'s, less its own
  size, so the ways tried already go around others. Look ahead to where the other will be in about 1 s (its place plus its
  speed). A body already too near blocks only the ways toward it, or else every way is shut and it would freeze.
- **Apart.** Where two are nearer than their radii and a margin (.6 m), each is eased away from the other, no faster than it
  swims and never into rock (`field`). The smaller gives way: the share is by `wide`, so a whale hardly moves.
- **Jellyfish** use only that easing. **Octopus and crab** don't creep to where `gap` is under their own radius, and an
  octopus's jet picks its way with `gap` too.
- **Placing one**: `spotFor` (`flight.js`) also needs `gap` to be more than the new one's own reach, so an added animal isn't
  put inside another. `spotFor` doesn't know the kind's size, so it asks the zoo: `zoo.reach(kind.id)`. Dragging a pin uses the
  same check. Two that overlap when they're loaded from `localStorage` just ease apart.
- Keep what works now: distances from the camera (`off`), depth bands, home range, no one in rock.
- Check, with 3 of each kind for 5 simulated minutes, twice: once as placed, and once all added within 12 m of one point. The
  least distance between any two bodies is above 0 after the first 10 s, with no new rock hits (the octopus may stay within .04 m of
  the seabed, as now), no one stuck (path lengths within 25% of today's: shark 470, dolphin 880, turtle 195, whale 395, eel
  136 m) and no jump over .5 m in .1 s. `step` stays under .1 ms for 24.

## 4. The fly-through steers around them

Where: `flythru.js` (shared) and `flight.js`. Animals move, so they can't go into the roadmap (`between`, `map`, `weave`,
`recheck`), which is made once. They're gone around on the way instead.

- `flyThru({ …, movers })`: optional, `(x, y, z) => meters to the nearest thing that moves`. Aquatic passes
  `(x, y, z) => zoo.gap(x, y, z)`. With none given (groundwater), nothing changes.
- **Not in where the camera looks.** `ray()`, `open()` and the `clear()` in `lookOn()` stay with `field`, or an animal that's a hotspot
  would block the view of itself. `nearest()` and the roadmap stay with `field` too.
- **Detour.** In the look tick, after the heading is set: if `movers` is under 1.6 m anywhere on the next 2 s of flight, try 12
  headings around the wanted one (±.25 to ±1 rad, level and tilted), and take the one closest to it that's clear of both
  `field` and `movers`. It overrides `toYaw` and `toPitch` for that tick only. The route and its next point are kept, so it
  goes back to the way when it's past.
- **In a passage with no room beside it**: slow down to a stop and wait, up to 4 s. Animals keep off the camera themselves, so
  most move away. After that, treat it as an obstacle, as now (`leg` or `choose`). Waiting must not count in `since` and
  `stuck`, or the flight would think it's trapped and `escape` to another place.
- **Closest approach.** In `step`, never move to where `movers` is under .5 m (as it does for rock at .7), and the push off what's close
  also pushes off a mover, when that doesn't push into rock.
- **Backward** (speed below 0) and hand steering: backward uses the direction it's flying, as `clear` does already. Hand steering gets the
  closest-approach rule only.
- Passing a hotspot that's an animal stays at its `distance` (shark 9 m, whale 18 m), so the detour shouldn't start there. If it does,
  leave the hotspot's own animal out of `movers` beyond 4 m.
- Check: the five flight runs (240 s at 1×, 1×, 1×, 3× and −.8×) with 12 animals (2 whales among them), stepping the zoo in the same loop. 0 rock
  collisions, and least distance to rock no worse than .85 (it was .91). Least distance to any body above .3 m. `escape`
  is called no more than without animals, and hotspots reached stay within 2 of today's 13. With no animals, the numbers are the same as before.
- Check: groundwater's runs once, with 3 cabins, unchanged (0 collisions, least .84).
- Check by eye: fly with a whale and a shark in view, at 1× and 3×. The camera goes around with no jerk, and the turn rate stays
  under its present limit.
- Frame time with 12 animals: 60 fps, within .2 ms of today's.

## Before and after

- Edits to files that exist need a reload without cache. New files, and edited HTML, need a restart of the dev server (stop the
  running one first), since its ETags are made when it starts. No new file is needed here.
- Test assets are removed from `localStorage` (`aquatic-assets`, `groundwater-assets`) and the test tab is closed after.
- Update `../README.md` (moving pins, `movers`, `long` and `wide` for a new animal, `--kelp`), and the two limits named in the
  "Built" note at the top of `../PLAN.md`.
- No commit or push unless asked. `../data/` stays untracked.

## Not in these fixes

- Predators chasing, schools scattering, or fish (the GPU schools) avoiding animals: they're drawn by the shader alone.
- The fly-through avoiding fish schools. They're meant to be flown through.
