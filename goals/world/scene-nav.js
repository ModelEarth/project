/* The default navigation for a scene made with the Scene Builder (project/builder), written once here so each new scene
   doesn't write its own. A classic script, not a module, so it works from a <script src> before the scene's own inline
   script, and inlined: the Goals plugin's build (build-goals.mjs in worlds-plugin) puts this file's text in the scene in
   place of that <script src>. It sets window.SceneNav. A scene uses it when it's there, and its own small fallback
   (W A S D, drag to look, the viewpoints) when it isn't, for example when the page is opened from a file.

     <script src="/project/goals/world/scene-nav.js"></script>
     ...
     const nav = window.SceneNav ? SceneNav.start({ canvas, cam, poses, keys: { KeyT: tour, KeyM: mute, Escape: menu } }) : fallbackNav();
     // each frame, by the time requestAnimationFrame gives it:
     if (!(window.SceneHook && SceneHook.step(dt)) && !touring) nav.step(dt);

   start(o) takes:
     canvas    the scene's canvas
     cam       the camera: { x, y, z, yaw, pitch } in meters and radians. Yaw 0 looks toward -z; positive pitch looks up.
     turn      1 (the default) if positive yaw turns right, -1 if it turns left
     poses     viewpoints, each [x, y, z, lookX, lookY, lookZ]: 1 to 9 and 0 go to them
     speed     meters a second (4), and fast, how much faster with Shift (3.5)
     pitchMax  how far up or down it looks (1.45)
     limit     limit(cam), after each move: keeps the camera in the scene (above the ground, inside its bounds)
     zoom      zoom(k), k from 1 to 6: the wheel zooms in mouse look (the field of view's tangent divided by k)
     moved     moved(): the visitor moved or looked, so a tour can hand the camera back
     paused    paused(): true while nothing should move or look, such as while the menu shows
     menu      the menu's element, or a function that gives it: #menu by default. While it shows, Left and Right go back and
               forward through its buttons
     keys      the scene's own keys by e.code, each a function given the event: { KeyT, KeyM, KeyH, Escape, KeyB, ... }
     unlocked  unlocked(): mouse look ended (Esc leaves it, and the browser doesn't pass that Esc on)
   and returns { step(dt), pose(i), held(code), locked, zoomed, stop() }.

   What it does:
   - The arrow keys move, Q and E down and up, Shift faster, and W A S D turn the camera in place (A and D) and tilt it (W and
     S), faster with Shift. Swapped (controls.js keyMode: Z, or the switch in the world page's controls list), W A S D move
     and the arrows turn and tilt. Z swaps them, and held swaps them only while it's held (controls.js swapKey, which this
     loads beside it, or the Goals plugin's nav.js). Keys are read by e.code, and not in a field. The scene's own keys come
     first, so a scene leaves Z for this.
   - While a menu shows, Left and Right go back and forward instead: through the scene's menu's buttons, and, while the page
     around the scene's frame shows music trivia (engine/js/trivia.js), to its previous and next question or song.
   - A click on the canvas starts mouse look (pointer lock), and another ends it. Dragging also looks. The wheel zooms in
     mouse look. A double-click stops all motion and sound, and another lets it go on (project/goals/world/controls.js
     stillClock, which holds the time requestAnimationFrame gives, so the scene must time everything by it).
   - Touch: one finger looks, two fingers move.
   - Inside the Goals plugin (window.SceneHook is there), goals/scene.js has the mouse and the double-click, so those are
     left to it: the keys, touch and step() still work here. Its keys as keyMode says (controls.js arrowKeys) leave a page
     with this file alone (SceneNav.arrows): this reads keyMode itself.
   Nothing is allocated per frame. */
(() => {
  if (window.SceneNav) return;
  const { sin, cos, atan2, hypot, abs } = Math;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const OWN = "input, select, textarea, [contenteditable], [role=slider], #fly-pad, #worldPanel, #flyThru";
  const ARROW = /^Arrow(Up|Down|Left|Right)$/;
  const TURN = 1, TILT = .7, TURN_FAST = 2; // radians a second, and how much faster with Shift (as controls.js)
  // The keys that move and the ones that turn and tilt, and down and up: keymap.js's (window.__goalsKeymap, the set the
  // episodes share, which it sets when the page has loaded it), or the same keys here
  // (read as start() is called, so a set given after this file has loaded counts)
  let ARROWS, LETTERS, DOWN, UP;
  const readKeys = () => {
    const km = window.__goalsKeymap, mk = km ? km.move : { forward: "ArrowUp", back: "ArrowDown", left: "ArrowLeft", right: "ArrowRight", down: "KeyQ", up: "KeyE" };
    const lk = km ? km.look : { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" };
    ARROWS = [mk.forward, mk.back, mk.left, mk.right]; LETTERS = [lk.up, lk.down, lk.left, lk.right]; DOWN = mk.down; UP = mk.up;
  };
  // Whether W A S D move and the arrows turn (controls.js keyMode), else the arrows move and W A S D turn
  const swapped = () => !!(window.__goalsKeys && window.__goalsKeys.swapped);
  const MENU_ITEMS = "button, a[href], [tabindex]:not([tabindex='-1'])";
  // The page around the scene's frame, when it's this site's: its trivia, if any (engine/js/trivia.js)
  const host = () => { try { return window.parent !== window ? window.parent.Trivia : null; } catch { return null; } };
  const hooked = () => !!window.SceneHook; // the Goals plugin has the mouse
  // controls.js, beside this file, when this was loaded from it (not inlined): the double-click's still clock
  const here = document.currentScript && /^https?:/.test(document.currentScript.src) ? document.currentScript.src : null;
  let shared = null;
  const controls = () => shared || (shared = here ? import(new URL("controls.js", here).href).catch(() => null) : Promise.resolve(null));

  function start(o) {
    readKeys();
    const cv = o.canvas, cam = o.cam, s = o.turn === -1 ? -1 : 1, poses = o.poses || [];
    const speed = o.speed || 4, fast = o.fast || 3.5, pitchMax = o.pitchMax || 1.45, keys = o.keys || {};
    const held = new Set(), touch = { f: 0, s: 0, pts: new Map() }, off = [];
    let drag = false, dragged = 0, px = 0, py = 0, k = 1, wait = 0, last = 0;
    const on = (el, type, f, opt) => { el.addEventListener(type, f, opt); off.push(() => el.removeEventListener(type, f, opt)); };
    const paused = () => !!(o.paused && o.paused());
    const moved = () => { if (o.moved) o.moved(); };
    const locked = () => document.pointerLockElement === cv;

    const look = (dx, dy) => {
      if (paused()) return;
      cam.yaw += s * dx * .0022; cam.pitch = clamp(cam.pitch - dy * .0022, -pitchMax, pitchMax); moved();
    };
    const pose = (i) => {
      const p = poses[i]; if (!p) return false;
      const dx = p[3] - p[0], dy = p[4] - p[1], dz = p[5] - p[2];
      cam.x = p[0]; cam.y = p[1]; cam.z = p[2];
      cam.yaw = atan2(s * dx, -dz); cam.pitch = clamp(atan2(dy, hypot(dx, dz)), -pitchMax, pitchMax);
      if (o.limit) o.limit(cam);
      return true;
    };
    // While the menu shows, a step back (-1) or forward (1) through its buttons, from the one with the focus
    const menuStep = (by) => {
      const m = typeof o.menu === "function" ? o.menu() : o.menu || document.getElementById("menu");
      if (!m || m.hidden || !m.getClientRects().length) return false;
      const items = [...m.querySelectorAll(MENU_ITEMS)].filter((b) => !b.disabled && b.getClientRects().length);
      if (!items.length) return false;
      const i = items.indexOf(document.activeElement), n = items.length;
      items[i < 0 ? (by > 0 ? 0 : n - 1) : (i + by + n) % n].focus();
      return true;
    };
    const lock = () => { try { const p = cv.requestPointerLock && cv.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* drag to look instead */ } };

    // ---- Keys
    on(window, "keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target?.closest?.(OWN)) return;
      const code = e.code;
      if (keys[code]) { if (!e.repeat) keys[code](e); return; }
      if (ARROW.test(code) || ARROWS.includes(code)) {
        e.preventDefault(); // and the page doesn't scroll
        if (code === "ArrowLeft" || code === "ArrowRight") { // back and forward while a menu shows
          const by = code === "ArrowRight" ? 1 : -1, t = host();
          if (menuStep(by)) return;
          if (t && t.showing && t.showing()) { if (!e.repeat) t.arrow(by); return; }
        }
      }
      if (e.repeat) return;
      held.add(code);
      const d = /^Digit(\d)$/.exec(code);
      if (d && pose(d[1] === "0" ? 9 : +d[1] - 1)) moved();
    });
    on(window, "keyup", (e) => held.delete(e.code));
    on(window, "blur", () => held.clear());

    // ---- The mouse: a click for mouse look and another to leave it, a drag to look, the wheel to zoom in mouse look, and a
    // double-click to stop all motion (its first click doesn't start mouse look: that waits to see if a second comes)
    on(cv, "pointerdown", (e) => { if (hooked() || e.pointerType === "touch" || e.button || locked()) return; drag = true; dragged = 0; px = e.clientX; py = e.clientY; });
    on(window, "pointermove", (e) => {
      if (hooked()) return;
      if (locked()) { look(e.movementX, e.movementY); return; }
      if (!drag) return;
      const dx = e.clientX - px, dy = e.clientY - py; px = e.clientX; py = e.clientY; dragged += abs(dx) + abs(dy);
      look(dx, dy);
    });
    on(window, "pointerup", () => { drag = false; });
    on(cv, "click", (e) => {
      if (hooked() || paused() || e.pointerType === "touch" || dragged > 4) return;
      if (locked()) { document.exitPointerLock(); return; }
      if (e.detail > 1) { clearTimeout(wait); return; }
      if (matchMedia("(pointer: fine)").matches) wait = setTimeout(lock, 260);
    });
    on(cv, "dblclick", async () => {
      if (hooked()) return;
      clearTimeout(wait);
      const c = await controls(); if (!c) return;
      const clock = c.stillClock(); clock.rest(!clock.still);
    });
    on(document, "pointerlockchange", () => { if (!locked() && o.unlocked) o.unlocked(); });
    on(cv, "wheel", (e) => {
      if (hooked() || !locked() || !o.zoom) return;
      e.preventDefault(); k = clamp(k * (e.deltaY < 0 ? 1.1 : 1 / 1.1), 1, 6); o.zoom(k);
    }, { passive: false });
    if (here) controls().then((c) => c && c.swapKey && c.swapKey()); // Z, and the choice kept from before

    // ---- Touch: one finger looks, two fingers move
    on(cv, "touchstart", (e) => { e.preventDefault(); for (const t of e.changedTouches) touch.pts.set(t.identifier, [t.clientX, t.clientY]); }, { passive: false });
    on(cv, "touchmove", (e) => {
      e.preventDefault(); const n = touch.pts.size; let dx = 0, dy = 0;
      for (const t of e.changedTouches) { const p = touch.pts.get(t.identifier); if (!p) continue; dx += t.clientX - p[0]; dy += t.clientY - p[1]; p[0] = t.clientX; p[1] = t.clientY; }
      if (n === 1) look(dx * 1.6, dy * 1.6);
      else if (!paused()) { touch.f = clamp(-dy * .08, -1, 1); touch.s = clamp(dx * .08, -1, 1); moved(); }
    }, { passive: false });
    const end = (e) => { for (const t of e.changedTouches) touch.pts.delete(t.identifier); if (touch.pts.size < 2) touch.f = touch.s = 0; };
    on(cv, "touchend", end); on(cv, "touchcancel", end);

    return {
      /** Moves the camera by the keys held and two fingers, dt seconds' worth. It turns by the time that passes, not the
          page's clock, so it turns while all motion is stopped too. */
      step(dt) {
        const now = performance.now(), rt = Math.min(.05, (now - last) / 1000); last = now;
        if (paused()) return;
        const sw = swapped(), mv = sw ? LETTERS : ARROWS, tn = sw ? ARROWS : LETTERS, h = (c) => (held.has(c) ? 1 : 0);
        const f = h(mv[0]) - h(mv[1]) + touch.f, r = h(mv[3]) - h(mv[2]) + touch.s, u = h(UP) - h(DOWN);
        const yaw = h(tn[3]) - h(tn[2]), tilt = h(tn[0]) - h(tn[1]);
        if (!f && !r && !u && !yaw && !tilt) return;
        const shift = held.has("ShiftLeft") || held.has("ShiftRight");
        if (yaw || tilt) {
          const t = rt * (shift ? TURN_FAST : 1);
          cam.yaw += s * yaw * TURN * t; cam.pitch = clamp(cam.pitch + tilt * TILT * t, -pitchMax, pitchMax);
          if (!f && !r && !u) { moved(); return; }
        }
        const d = speed * dt * (shift ? fast : 1), cy = cos(cam.yaw), sy = s * sin(cam.yaw);
        cam.x += (sy * f + cy * r) * d; cam.z += (-cy * f + sy * r) * d; cam.y += u * d;
        if (o.limit) o.limit(cam);
        moved();
      },
      pose,
      held: (code) => held.has(code),
      get locked() { return locked(); },
      get zoomed() { return k; },
      stop() { clearTimeout(wait); while (off.length) off.pop()(); held.clear(); },
    };
  }

  window.SceneNav = { start, version: 2, arrows: true }; // arrows: it has the arrow keys (controls.js arrowKeys leaves them)
})();
