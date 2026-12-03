# Plan: the Aquatic world in #fullscreen with the talk circle

Goal: `project/goals/world/aquatic/` shows the WebGPU underwater world ("Abyssal Garden") inside the page's `#fullscreen`,
under the localsite header, with the talk circle over it. It starts on its own, with no "Dive in" button.

## Done

Steps 0 to 6 are in place. Where the result differs from the plan below:

- Detail level: kept in `sessionStorage`, not `localStorage`, so an interrupted load can't lower it for good (step 4.8).
- Mouse: a drag looks around, and a click without a drag enters mouse look (step 4.4).
- Sound: no AudioContext until it's turned on (M or the talk circle). It drops to 10% during a conversation (step 4.7).
- Also paused while the Earth map covers the world (`.earthShown`), not only out of view (step 4.9).
- Step 5 is done as page actions, `aquatic_view` and `aquatic_sound` (localsite.js `registerPageTool`). The viewpoints are
  named in world.js `VIEWS`: whale, ship, kelp, sponges, boulders, cave.
- Touch screens: `#fullscreen` is 64px shorter, leaving a strip to scroll the page by.

Since then, the fly-through, panels and animals were added (`../PLAN.md`, `../README.md`): `flight.js` and `assets.js`, which
world.js calls through `keepRock` (the rock's vertices, as it loads), `onTurn` (mouse look), `onFrame` and `onDraw` (in its main
pass, after the fish and mantas). `registerTools` gets the panels' `tool`, so the world's commands are listed under Commands.

Not yet checked: mouse look on a real click (the automated Chrome window refuses pointer lock, on the original too), a real
touch screen, a spoken conversation, and the scripted 60-second fly-through.

## Where things stood before

- `index.html` (99,513 bytes) is the world as downloaded: one minified file, with a `<style>`, the markup and one plain
  `<script>` (an async IIFE). It's uncommitted; git still holds the old page, which loaded `index.md` into `#readmeDiv`.
- `index.md`: the goal icon, the `[Project Goals](../../#tab=goals)` link and the Goal 14 text.
- `prompt.md`: the prompt the world was built from. Leave it as is.
- Source: https://github.com/Noniv/abyssal-garden, **MIT**. Its copyright notice and a credit link have to stay.

## 0. First, read how the world was made

Read `prompt.md` before changing anything. It's the prompt the world was built from, and its constraints are the ones
these changes must not break:

- WebGPU with no engine (no Three.js or Babylon.js). Everything is procedural: no textures, models or sound files.
- **Zero per-frame JS allocations**, with every buffer allocated up front. New code in the frame loop (input guards,
  the pause check, the resize check) can't create objects, arrays or closures per frame.
- Its frame-time target (≤ 11 ms average at 2560×1440) and its verification method: six fixed camera poses checked by a
  visual critic, plus GPU timestamp queries and a frame-time log from a scripted 60-second fly-through. Its H key
  (stats, `#i`) shows the timings, so compare them before and after the changes.
- The scene list (kelp, god rays, caustics, the ship hull, the whale-fluke sculpture, mantas, fish schools) and the six
  viewpoints behind keys 1–6, which step 5 names for the talk circle.

Then skim the source for how each piece is made: the WGSL shaders in the script's template strings, the load stages
(the `Ft("…")` status lines, such as "Carving canyons…"), the viewpoint table `Yt` and the frame loop `Br`. Note
anything there the integration touches. `../groundwater/prompt-groundwater.md` reuses this prompt's approach for the next world.

## 1. Files

- `abyssal-garden.html`: the untouched download, saved first, so a newer upstream version can be diffed against it.
- `world.css`: the world's `<style>`, scoped (step 3).
- `world.js`: the world's `<script>`, with the changes below. Load it with `<script src="world.js" defer>`.
- `index.html`: rewritten as a localsite page (step 2).
- `LICENSE` or a header comment in `world.js`: the MIT notice from the upstream repo.

New files aren't served until the dev server restarts (the asset manifest is built at startup):
`kill $(lsof -tiTCP:3701 -sTCP:LISTEN); pkill -f "node scripts/dev.mjs"`, then `cd worker && npm run dev` in the background.
Never start a second one while one runs.

## 2. index.html

From the prior page, with local paths (not https://model.earth) and dark mode, as `project/goals/index.html` does:

```html
<link type="text/css" rel="stylesheet" href="/localsite/css/base.css" id="/localsite/css/base.css" />
<script type="text/javascript" src="/localsite/js/localsite.js?showheader=true&defaultlook=dark"></script>
<script>loadMarkdown("index.md", "readmeDiv", "_parent");</script>
<link rel="stylesheet" href="world.css">
<script src="world.js" defer></script>
```

Body:

```html
<div id="fullscreen" data-talk="talk-circle.yaml">
  <div id="abyss" class="l">  <!-- the world's old <body>: its state classes go here -->
    <canvas id="abyss-c"></canvas>
    <div id="abyss-m">…loading bar and status only…</div>
    <p id="abyss-i"></p>       <!-- H: stats -->
  </div>
</div>
<p class="abyss-credit">Abyssal Garden by Noniv (MIT), <a href="https://github.com/Noniv/abyssal-garden">GitHub</a></p>
<div class="content contentpadding"><div id="readmeDiv"></div></div>
```

- `#fullscreen` without `.fullscreen-fixed`: it's the window's height below the header (base.css), so `index.md` stays
  readable by scrolling below the world. If the world should fill the window behind the header, as Goals does, add
  `class="fullscreen-fixed"` and put `index.md` in a panel over it instead.
- `data-talk="talk-circle.yaml"` gives the circle (localsite.js `initFullscreenTalk`, on localhost and the
  `agentsBackend()` hosts). Start with an empty `data-talk` (engine/talk-circle.yaml's questions), then add an aquatic
  `talk-circle.yaml` beside the page. Use `data-talk-icon="lower-right"` if the circle should start as a small icon,
  leaving the view open.
- Title: "Aquatic Life - Project Goals".

## 3. world.css: scope it so it doesn't restyle the header

The `<style>` targets `html`, `body`, `canvas`, `h1`, `p`, `button`, `a`, `svg` and `:focus-visible` globally, plus
one-letter ids. Before keeping a rule, check it doesn't change localsite's header, footer or talk circle.

- `html{…}` and `body{position:fixed;…}` become rules on `#abyss`: `position:absolute; inset:0; overflow:hidden;`
  with its background. Its `font` goes on `#abyss` only.
- Drop the portrait rule that rotates `body` on touch screens (`@media(orientation:portrait)and (pointer:coarse)`), or
  move it to `#abyss`.
- Every tag rule gets `#abyss` in front: `#abyss canvas`, `#abyss h1`, `#abyss button`, `#abyss :focus-visible`…
- Rename the ids with an `abyss-` prefix, in CSS, markup and JS. The script reads `ct("b"|"c"|"d"|"i"|"o"|"q"|"s"|"w")`
  (`ct = id => document.getElementById(id)`). The CSS also uses `#m #a #l #p #g #k #h #f`.
- State classes (`.l` loading, `.m` menu, `.g` swimming, `.p` pointer locked, `.e` error) are now on `#abyss`, so
  `body:not(.g) canvas` becomes `#abyss:not(.g) canvas`, and so on.
- The talk circle and voice widget have to sit above the canvas: check their z-index over `#abyss`.

## 4. world.js: changes to the script

Minified names as of this download:

1. **Body classes.** `ls=document.body` → `ls=document.getElementById("abyss")`, and in the final
   `.catch(st=>{…document.body.className="l e"…})` too. As written, `className=` replaces all of body's classes,
   including localsite's `dark`.
2. **Start without "Dive in".** After loading, it calls `s0(!0)` (show the menu) and focuses `Gn` (the `#d` button).
   Call `s0(!1)` instead, going straight to swimming (class `g`). Don't call `t1()`: it requests pointer lock and, on
   touch, `requestFullscreen` + orientation lock, and those need a click. Remove `#d`, the detail picker `#q`, the key
   help `#k`, the touch hint `#h`, the footer `#f` (its links move to the credit line) and the menu button `#o`. Keep the
   loading bar `#p`/`#b` and the status `#s`/`#w` until the world is ready, then fade `#abyss-m` out.
3. **No menu after that.** `pointerlockchange` runs `s0(!document.pointerLockElement)`, so leaving mouse look opens the
   menu: make it only toggle class `p`. In the key handler, `Escape` (`s0(!0)`) just leaves pointer lock, which the
   browser already does.
4. **Mouse look.** A click on the canvas still runs `qr()` (pointer lock): that click is the gesture it needs. While
   locked, the cursor can't reach the talk circle until Esc. Optional: drag-to-look without lock (the touch path already
   steers by sliding).
5. **Keys only for the world.** The `keydown`/`keyup` listeners are on `window` (WASD, Q/E, Shift, 1–6, M, H). As written,
   typing in the talk circle, voice widget or header search would move the camera. Ignore events whose target is an
   `input`, `textarea`, `select` or `[contenteditable]`, or is inside `.fullscreenTalk` or the localsite header. Also
   ignore them when `#fullscreen` is scrolled out of view.
6. **Size.** `An()` sizes from `tt.clientWidth/clientHeight × devicePixelRatio` on window `resize`. Add a
   `ResizeObserver` on the canvas, since `#fullscreen` changes height when localsite's panels open (`fullscreenPushed`).
7. **Sound vs. the microphone.** `W0()` starts an `AudioContext` on the first key or click, and the ambient sound would
   reach the voice widget's microphone. Start muted on this page (`Wn=!0`, gain 0) and let M toggle it. Better, also
   lower it while the voice widget listens (find the event in engine/js/voice-chat.js).
8. **Detail level.** It's kept in `localStorage.abyssal` and applied with a reload. With `#q` gone, keep the automatic
   choice. A small Low/Medium/High control can come back later, in the page's own style.
9. **Pause when unseen.** `requestAnimationFrame(Br)` runs all the time. Skip rendering (keep calling rAF) while
   `#fullscreen` is off screen (IntersectionObserver) or `document.hidden`. Allocate no memory per frame: the world was
   built for zero per-frame allocations.

## 5. Driving it from the talk circle (second pass)

Expose a small API from world.js so voice answers and talk-circle buttons can move the camera:

```js
window.AbyssWorld = { view(n) { er(...Yt[n - 1]); }, mute(on) {…}, ready: Promise };
```

`Yt` holds the six viewpoints that keys 1–6 jump to (`er(...)`). Give them names in talk-circle.yaml (for example
"sunken ship", "whale fluke", "kelp forest") and map them to `AbyssWorld.view(n)`. Read engine/js/talk-circle.js for how
a yaml entry runs a command before wiring this.

## 6. Check in the browser

At http://cloudroot.localhost/project/goals/world/aquatic/, in Chrome with WebGPU:

- The header and footer show in dark mode. `document.body.classList.contains('dark')` stays true after the world loads.
- The loading bar shows, then the world starts swimming with no button. No console errors.
- The canvas fills `#fullscreen` and resizes with the window and when header panels open.
- Clicking the canvas enters mouse look; Esc leaves it with no menu. WASD/Q/E/Shift/1–6 work.
- Typing into the talk circle or header search doesn't move the camera.
- The talk circle shows over the world, and its clicks don't reach the canvas.
- Scrolling down shows `index.md` (icon, Project Goals link, text) and the credit line.
- No WebGPU (Safari or Firefox, for example): the world's own message shows in `#abyss`, and the rest of the page works.

## Not in this pass

- Committing: only when asked, after showing what will be committed. No AI attribution lines.
- Linking the world from the Goals tab's Aquatic tile: it already goes to `world/aquatic/`.
