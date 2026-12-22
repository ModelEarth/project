/* The controls every goal world shares, from this one file, so a scene doesn't need its own (controls.md lists them for
   visitors, below the scenes on the world page):
   - keyMode(): which keys move and which turn. By default the arrow keys move (as W, A, S and D did before) and W A S D turn
     the camera in place (A and D) and tilt it (W and S). Swapped, W A S D move and the arrows turn and tilt. The choice is kept
     (localStorage), and a change on one page reaches its frames and the page around them (the storage event): the switch
     in the world page's controls list and Z in a scene stay in step. Returns { swapped, saved, set(on), toggle(), on(f) },
     swapped being saved, or its opposite while Z is held.
   - swapKey(): Z swaps them, and held longer than a tap swaps them only while it's held. Not in a field.
   - arrowKeys(): the keys as keyMode says, in every scene: the keys that move are passed on as W, A, S and D (code, key and
     keyCode), so a scene that reads any of them moves, and the keys that turn turn the camera of a scene that gives
     turnWith() a way to (goals/scene.js, aquatic/flight.js). Without one, both move, as before. Not in a field, a slider or
     the fly-through's direction pad, or the panel's lists, which use the arrows themselves, and not in a scene from the
     Scene Builder, whose shared navigation (scene-nav.js, SceneNav.arrows) reads keyMode itself.
   - turnWith(f): f(yaw, pitch) turns the scene's camera by that much (radians: positive yaw turns right, positive pitch up).
   - stillClock(): "Stop all motion", which a double-click on the world does (flythru.js click), and the button beside the
     fly-through's play button. It holds the page's clock: the time each requestAnimationFrame callback is given stands
     still, so whatever a scene moves by it (its time, its dt) stops, and goes on from there once it's let go. Looking around
     still works, since the scene goes on drawing. Its sound stops too, and starts again with it: that's the fly-through's
     (setStill), through the world's sound button, in every world. Returns { rest(on), get still, rate }, rest being
     flyThru's, and rate how fast the clock goes (1 as it is): goals/scene.js makes it FAST while Shift is held during a
     scene's tour or cinematic mode, so the tour goes faster, with all that moves in it.
   - fast(): whether Shift is held, which speeds up the fly-through (flythru.js) and a tour (above) by FAST, and turning.
   - The fly-through itself (flythru.js), with what a click does while it flies (it goes toward what was clicked, with a
     circle on it), and a tour that hands the camera to it when it's clicked or dragged, is goals/scene.js's in the Goals
     plugin (worlds-plugin), and each world's own in cave and kelp.
   The keys themselves (which move, which turn, which swaps them) are keymap.js's, the set the episodes share: a collection
   with other keys gives it its own map, and these follow.
   The Goals plugin's nav.js calls arrowKeys() in every episode, and scene.js gives stillClock().rest to the fly-through.
   A world page on its own (aquatic/) calls them itself. Each runs once per page however often it's called. */

// Where the arrows are already used: typing, sliders, the fly-through's pad, the panel's lists and its floorplan
const OWN = "input, select, textarea, [contenteditable], [role=slider], #fly-pad, #worldPanel";
import { keymap } from "./keymap.js";

// The keys as keymap.js gives them: the ones that move, each passed on as the letter a scene moves by (W A S D: its code,
// key and keyCode), and the ones that turn and tilt
const keysOf = (win) => {
  const k = keymap(win), m = k.move, l = k.look;
  return { swap: k.swap, AS: { [m.forward]: ["KeyW", "w", 87], [m.left]: ["KeyA", "a", 65], [m.back]: ["KeyS", "s", 83], [m.right]: ["KeyD", "d", 68] }, LOOK: new Set([l.up, l.left, l.down, l.right]), m, l };
};
// Turning, in radians a second, and how much faster with Shift (scene-nav.js has the same)
export const TURN = 1, TILT = .7, TURN_FAST = 2;
const MODE_KEY = "goals-keys", TAP_MS = 300;

export function keyMode(win = window) {
  if (win.__goalsKeys) return win.__goalsKeys;
  let saved = false, held = false;
  try { saved = win.localStorage.getItem(MODE_KEY) === "swap"; } catch { /* not kept */ }
  const subs = new Set(), tell = () => { for (const f of subs) f(m.swapped); };
  const m = win.__goalsKeys = {
    get swapped() { return saved !== held; },
    get saved() { return saved; },
    set(on) {
      if (!on === !saved) return;
      saved = !!on; try { win.localStorage.setItem(MODE_KEY, saved ? "swap" : ""); } catch { /* not kept */ }
      tell();
    },
    toggle() { m.set(!saved); },
    hold(on) { if (!on !== !held) { held = !!on; tell(); } },
    on(f) { subs.add(f); return () => subs.delete(f); },
  };
  win.addEventListener("storage", (e) => { if (e.key === MODE_KEY && (e.newValue === "swap") !== saved) { saved = !saved; tell(); } });
  return m;
}

export function swapKey(win = window) {
  const m = keyMode(win);
  if (win.__goalsSwapKey) return m;
  win.__goalsSwapKey = true;
  const Z = keymap(win).swap;
  let down = 0;
  win.addEventListener("keydown", (e) => {
    if (e.code !== Z || e.repeat || down || e.ctrlKey || e.metaKey || e.altKey || e.target?.closest?.("input, select, textarea, [contenteditable]")) return;
    down = win.performance.now(); m.hold(true); // swapped at once, for as long as it's held
  }, true);
  const up = () => {
    if (!down) return;
    const tap = win.performance.now() - down < TAP_MS; down = 0;
    if (tap) m.toggle(); // a tap keeps it swapped
    m.hold(false);
  };
  win.addEventListener("keyup", (e) => { if (e.code === Z) up(); }, true);
  win.addEventListener("blur", () => { if (down) { down = win.performance.now() - TAP_MS; up(); } }); // held, it goes back
  return m;
}

export function turnWith(f, win = window) { win.__goalsTurn = f; }

export function arrowKeys(win = window) {
  if (win.__goalsArrows) return;
  win.__goalsArrows = true;
  const m = swapKey(win), { AS, LOOK, m: mv, l: lk } = keysOf(win);
  fast(win); // Shift, from now on
  // What each key held became as it went down, so its keyup goes the same way after Z: "turn", a letter's [code, key,
  // keyCode], or null (passed on as it is)
  const sent = new Map(), turning = new Set(), made = new WeakSet(); // made: the letters passed on, which go as they are
  const swap = (e) => {
    const arrow = !!AS[e.code], letter = LOOK.has(e.code);
    if ((!arrow && !letter) || made.has(e) || e.ctrlKey || e.metaKey || e.altKey || win.SceneNav?.arrows) return;
    let how;
    if (sent.has(e.code)) { how = sent.get(e.code); if (e.type === "keyup") sent.delete(e.code); }
    else if (e.target?.closest?.(OWN)) return;
    else {
      how = win.__goalsTurn && (m.swapped ? arrow : letter) ? "turn" : arrow ? AS[e.code] : null;
      if (e.type === "keydown") sent.set(e.code, how);
    }
    if (how === null) return; // a letter that moves, as it is
    e.stopImmediatePropagation(); e.preventDefault(); // and the page doesn't scroll
    if (how === "turn") { if (e.type === "keyup") turning.delete(e.code); else { turning.add(e.code); turn(); } return; }
    const as = new win.KeyboardEvent(e.type, { code: how[0], key: e.shiftKey ? how[1].toUpperCase() : how[1], keyCode: how[2], which: how[2], shiftKey: e.shiftKey, repeat: e.repeat, bubbles: true, cancelable: true, composed: true });
    // keyCode and which, for a scene that reads them, where the browser leaves them out of a made event
    if (as.keyCode !== how[2]) for (const p of ["keyCode", "which"]) Object.defineProperty(as, p, { value: how[2] });
    made.add(as);
    (e.target instanceof win.Node ? e.target : win).dispatchEvent(as);
  };
  win.addEventListener("keydown", swap, true);
  win.addEventListener("keyup", swap, true);
  win.addEventListener("blur", () => { sent.clear(); turning.clear(); });
  // While a key that turns is held: by the time that passes, not the page's clock, so it turns while motion is stopped too
  let last = 0, frame = 0;
  const has = (c) => (turning.has(c) ? 1 : 0);
  const step = () => {
    frame = 0;
    if (!turning.size || !win.__goalsTurn) return;
    const now = win.performance.now(), dt = Math.min(.1, (now - last) / 1000) * (fast(win) ? TURN_FAST : 1); last = now;
    const yaw = has(mv.right) + has(lk.right) - has(mv.left) - has(lk.left), tilt = has(mv.forward) + has(lk.up) - has(mv.back) - has(lk.down);
    if (yaw || tilt) win.__goalsTurn(yaw * TURN * dt, tilt * TILT * dt);
    frame = win.requestAnimationFrame(step);
  };
  const turn = () => { if (!frame) { last = win.performance.now(); frame = win.requestAnimationFrame(step); } };
}

export const FAST = 2.5;

export function stillClock(win = window) {
  if (win.__goalsStill) return win.__goalsStill;
  const raf = win.requestAnimationFrame.bind(win);
  // The time given (given), from the frames' own (last): standing while held, and rate times as fast otherwise. The callbacks
  // of one frame are all given the same.
  let held = false, given = -1, last = 0;
  const time = (t) => {
    if (given < 0) given = t;
    else if (t > last && !held) given += (t - last) * clock.rate;
    if (t > last) last = t;
    return given;
  };
  win.requestAnimationFrame = (f) => raf((t) => f(time(t)));
  const clock = win.__goalsStill = {
    rate: 1,
    rest(on) {
      if (!on === !held) return;
      held = !!on; if (!held) last = Math.max(last, win.performance.now()); // the time it was held isn't counted
    },
    get still() { return held; },
  };
  return clock;
}

export function fast(win = window) {
  if (!win.__goalsShift) {
    const s = win.__goalsShift = { on: false }, set = (e) => { s.on = !!e.shiftKey; };
    for (const t of ["keydown", "keyup", "pointerdown", "pointermove"]) win.addEventListener(t, set, true);
    win.addEventListener("blur", () => { s.on = false; });
  }
  return win.__goalsShift.on;
}
