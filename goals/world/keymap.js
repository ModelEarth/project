/* The keys a collection of episodes shares, in one place: which key does what, by e.code, and the lines of the key list
   (the legend) every scene's menu shows for them. It's a set of keys that can be swapped for another: a collection with
   other keys gives useKeymap() a map of the same shape before its scenes start, and every episode in it, its frames too,
   then reads that one.

   - UNIVERSAL: the keys of the Project Goals episodes and Home Garden (WorldSeasons Spring), the default.
       move     forward, back, left, right (the arrow keys), down and up (Q, E)
       look     up, down, left, right: tilt and turn in place (W S A D)
       swap     the key that swaps move and look (Z, controls.js swapKey)
       actions  the other keys, each one action: tour, tourAll (with Shift), fly, prev, next, episodes, goals, overview,
                sound, menu. A scene does what it has of them, and leaves the rest.
       legend   the key list's lines, each { keys, does, short?, when?, unless? }: does may break lines with \n, short is
                its shorter form for a row of chips, "{poses}" in keys
                is the scene's last viewpoint, a line with when shows only where the scene has it (has[when]), and one
                with unless only where it hasn't.
   - keymap(win): the map in use: the one useKeymap() gave this window or the page around it, else UNIVERSAL.
   - useKeymap(map, win): makes map the one in use, for this window and the frames that read it.
   - legend(has, map): the key list's lines for a scene: has says what it has ({ poses: 7, fly: true, overview: true,
     sound: true, mouseLook: true, still: true }), and has.own adds its own lines ({ keys, does }) before Touch, the last,
     each marked own.
   - legendHtml(rows): those lines as a menu's key list markup: <b>keys</b><span>does</span>, for a grid of two columns.
   - legendChips(rows): the same as a row of chips, <i><b>keys</b></i>does, the shared keys in one <p> and the scene's own
     in another, as the scenes from the Wooden Arrow Ring write theirs.
   The Goals plugin's build (build-goals.mjs in worlds-plugin) and WorldSeasons Spring's (build-world.mjs) write every
   scene's key list from these, with its own keys from its patches.js (keyList in worlds-plugin's goals/patch.js).

   controls.js (the arrow keys passed on, Z, turning) and scene-nav.js (the Scene Builder's navigation) read the keys from
   here; scene-nav.js is a classic script, so it reads window.__goalsKeymap, which keymap() sets, and keeps the same keys of
   its own for a page without this file. */

export const UNIVERSAL = Object.freeze({
  id: "universal",
  move: { forward: "ArrowUp", back: "ArrowDown", left: "ArrowLeft", right: "ArrowRight", down: "KeyQ", up: "KeyE" },
  look: { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" },
  swap: "KeyZ",
  actions: { tour: "KeyT", tourAll: "Shift+KeyT", fly: "KeyF", prev: "BracketLeft", next: "BracketRight", episodes: "KeyP", goals: "KeyG", overview: "KeyO", sound: "KeyM", menu: "Escape" },
  legend: [
    { keys: "Arrows", does: "Move (Shift for fast), Q / E down and up.\nIn menus, Left and Right arrows step through.", short: "Move, Q / E down and up" },
    { keys: "A-D W-S", does: "Turn left and right · tilt up and down", short: "Turn · tilt" },
    { keys: "Z", does: "Swap arrows with A-D W-S keys.\nHold Z to swap only while it's held", short: "Swap arrows and A-D W-S" },
    { keys: "Mouse", does: "Drag to look, or click for mouse look. While flying, click where to go", short: "Drag to look, click for mouse look", when: "mouseLook" },
    { keys: "Mouse", does: "Drag to look around", unless: "mouseLook" },
    { keys: "Double-click", does: "Stop all motion and sound, and again to go on", short: "Stop all motion", when: "still" },
    { keys: "1 to {poses}", does: "Viewpoints", when: "poses" },
    { keys: "T", does: "Guided tour: drag or press a key to take over", short: "Guided tour" },
    { keys: "F", does: "Fly-through", when: "fly" },
    { keys: "[ ]", does: "Other episodes" },
    { keys: "P · G", does: "Episodes · goals" },
    { keys: "O", does: "Overview: Map/Plans", short: "Map/Plans", when: "overview" },
    { keys: "Shift T", does: "Tour all episodes" },
    { keys: "M", does: "Sound on or off", short: "Sound", when: "sound" },
    { keys: "Esc", does: "The menu, or close a panel", short: "Menu" },
    { keys: "Touch", does: "One finger looks, two fingers move", short: "One finger looks, two move" },
  ],
});

export function keymap(win = globalThis) {
  if (win.__goalsKeymap) return win.__goalsKeymap;
  let up = null;
  try { up = win.parent !== win ? win.parent.__goalsKeymap : null; } catch { /* another site's page */ }
  return (win.__goalsKeymap = up || UNIVERSAL);
}

export function useKeymap(map, win = globalThis) { win.__goalsKeymap = map; return map; }

/** Whether a key event is this action's key (actions are "KeyT", or "Shift+KeyT" for one that needs Shift). */
export function isKey(e, action, map = keymap()) {
  const k = map.actions[action];
  if (!k) return false;
  const shift = k.startsWith("Shift+");
  return e.code === (shift ? k.slice(6) : k) && (!shift || e.shiftKey);
}

export function legend(has = {}, map = keymap()) {
  const rows = map.legend.filter((r) => (!r.when || has[r.when]) && !(r.unless && has[r.unless])).map((r) => ({ keys: r.keys.replace("{poses}", String(has.poses === 10 ? 0 : has.poses)), does: r.does, ...(r.short ? { short: r.short } : {}) }));
  if (has.own?.length) rows.splice(rows.length - 1, 0, ...has.own.map((r) => ({ ...r, own: true })));
  return rows;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export function legendHtml(rows) {
  return rows.map((r) => `<b>${esc(r.keys)}</b><span>${esc(r.does).replace(/\n/g, "<br>")}</span>`).join("");
}
export function legendChips(rows) {
  const chips = (list) => list.map((r) => `<i><b>${esc(r.keys)}</b></i>${esc(r.short || r.does).replace(/\n/g, " ")} `).join("").trim();
  const own = rows.filter((r) => r.own);
  return `<p>${chips(rows.filter((r) => !r.own))}</p>` + (own.length ? `<p>${chips(own)}</p>` : "");
}
