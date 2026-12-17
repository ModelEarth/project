// The 3D view: the camera, labels, highlights and what a click lands on. What's drawn comes from geographic-scene.js,
// plant-model.js and water-animation.js, its light and weather from environment.js, and what's selected from component-interactions.js.
import { west, east, north, south } from './carlsbad-map.js';
import { COMPONENTS, component, flow, flowPath, resolve } from './process-flow.js';
import { addGeography, surfaceAt } from './geographic-scene.js';
import { addLamps, addPlant, indoorFlows, LAMPS, PLANT_BUILDINGS, WINDSOCK } from './plant-model.js';
import { atmosphere, bakeField } from './environment.js';
import { placeAt } from './component-interactions.js';
import { along, createWater } from './water-animation.js';
import { Geometry, aim, cross, hit, identity, move, lookAt, multiply, norm, perspective, sub } from './geometry.js';
import { createGpuScene } from './webgpu.js';
import { createFlightControls } from '../../energy/flight.js';

const FOV = .7, HIGHLIGHT = [.5, .93, 1], LOW = .6, HIGH = 70;
export const CAMERAS = {
  overview: { target: [-42, 4, 12], distance: 290, yaw: -.2, pitch: .8 },
  top: { target: [-67, 0, 0], distance: 385, yaw: 0, pitch: 1.55 },
  isometric: { target: [-20, 4, 4], distance: 300, yaw: Math.PI / 4, pitch: .615 },
  plant: { target: [76, 8, -6], distance: 125, yaw: -.75, pitch: .42 },
  coast: { target: [-112, 3, 14], distance: 95, yaw: 1.25, pitch: .17 },
};

export async function createWorld(canvas, { store, labels, covered, onManual, onLost, onFlightChange, onStats, reduced }) {
  const edges = { west, east, north, south };
  const gpu = await createGpuScene(canvas, new URL('carlsbad-aerial.jpg', import.meta.url), edges, bakeField(LAMPS), onLost);
  const land = new Geometry(), parts = new Map();
  const part = (id, when = 'always') => { const k = `${id} ${when}`; if (!parts.has(k)) parts.set(k, { id, when, g: new Geometry() }); return parts.get(k).g; };
  addGeography(land, part, PLANT_BUILDINGS);
  const counts = addPlant(part); addLamps(land);
  const keep = (id, when, g) => { const v = new Float32Array(g.v); return { id, when, v, mesh: gpu.upload({ v }) }; };
  const ground = keep(null, 'always', land), meshes = [...parts.values()].map((p) => keep(p.id, p.when, p.g));
  const water = createWater(gpu, indoorFlows(), reduced);
  const sock = new Geometry(); sock.rod([0, 0, 0], [0, 0, .62], .34, '#ff7a1f', 8, .12, false); const cuff = gpu.upload(sock);
  const shown = (s) => meshes.filter((m) => m.when === 'always' || m.when === s.intake || m.when === (s.open ? 'inside' : 'shell'));

  let camera = { ...CAMERAS.overview, target: [...CAMERAS.overview.target] }, goal = { ...CAMERAS.overview, target: [...CAMERAS.overview.target] }, rate = 2.6, riding = null, spinning = false, vp = identity, drag = null, pinch = 0, seconds = 0, shift = 0, eye = [0, 100, 0], look = [0, 0, 0];
  const events = new AbortController(), on = (name, f, o) => canvas.addEventListener(name, f, { ...o, signal: events.signal });
  const copy = (v) => ({ ...v, target: [...v.target] });
  /** The person takes the camera: it eases after the goal that they move, quickly */
  const manual = () => { onManual(); riding = null; if (rate < 10) { goal = copy(camera); rate = 13; } };
  const fingers = new Map();
  // energy/flight.js's number keys name Clean Energy's places: these are this scene's, in the same order.
  const KEYS = { solar: 'screens', bridge: 'filters', campus: 'ro', walkway: 'product', bots: 'pond', grid: 'ocean' };
  const flight = createFlightControls(canvas, { onManual: manual, onChange: onFlightChange, onStats, onSelect: (k) => store.select(KEYS[k]),
    canOccupy: ([x, y, z]) => y > surfaceAt(x, z) + .6, bounds: [[west, east], [LOW, HIGH], [north, south]] });
  const resize = () => {
    const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 1.6), fit = (v) => Math.min(gpu.maxDimension, Math.max(1, Math.round(v * d)));
    if (canvas.width !== fit(r.width)) canvas.width = fit(r.width);
    if (canvas.height !== fit(r.height)) canvas.height = fit(r.height);
  };
  const watch = new ResizeObserver(resize); watch.observe(canvas); resize();
  const within = (v, a, b) => Math.min(b, Math.max(a, v)), tilt = (v) => within(v, .08, 1.55), zoom = (v) => within(v, 6, 440);

  // ---- What's under a point of the canvas: a flow, a component, or null
  const screen = (p) => { const q = [0, 1, 3].map((r) => vp[r] * p[0] + vp[4 + r] * p[1] + vp[8 + r] * p[2] + vp[12 + r]); return [(q[0] / q[2] + 1) * canvas.clientWidth / 2, (1 - q[1] / q[2]) * canvas.clientHeight / 2, q[2]]; };
  function pick(cx, cy) {
    const s = store.state, w = canvas.clientWidth, h = canvas.clientHeight, t = Math.tan(FOV / 2);
    const z = norm(sub(eye, look)), x = norm(cross([0, 1, 0], z)), y = cross(z, x), a = (cx / w * 2 - 1 - shift) * t * w / h, b = (1 - cy / h * 2) * t;
    const ray = norm([0, 1, 2].map((i) => x[i] * a + y[i] * b - z[i]));
    let best = hit(ground.v, eye, ray), id = null;
    if (best < Infinity) id = placeAt(eye[0] + ray[0] * best, eye[2] + ray[2] * best);
    for (const m of shown(s)) { const d = hit(m.v, eye, ray); if (d < best + .01) { best = d; id = m.id; } }
    // Pipes are thin, so one counts from a few pixels away, unless something is in front of it
    let near = 8;
    for (const r of water.routes[s.intake]) if (!s.hidden.has(r.id)) for (let i = 1; i < r.pts.length; i++) {
      const [p, q] = [screen(r.pts[i - 1]), screen(r.pts[i])]; if (p[2] <= 0 || q[2] <= 0) continue;
      const dx = q[0] - p[0], dy = q[1] - p[1], k = within(((cx - p[0]) * dx + (cy - p[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(cx - p[0] - dx * k, cy - p[1] - dy * k);
      if (d < near && Math.hypot(...sub(r.pts[i], eye)) < best + .8) { near = d; id = r.id; }
    }
    return id;
  }

  on('pointerdown', (e) => { if (flight.active) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; if (fingers.size > 1) { drag = null; return; } drag = { x: e.clientX, y: e.clientY, from: [e.clientX, e.clientY], id: e.pointerId, pan: e.button === 2 || e.shiftKey, moved: false }; canvas.setPointerCapture(e.pointerId); canvas.focus({ preventScroll: true }); });
  on('pointermove', (e) => {
    if (flight.active) return;
    if (fingers.size === 2 && fingers.has(e.pointerId)) { // pinch to zoom
      fingers.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) { manual(); goal.distance = zoom(goal.distance * pinch / Math.max(1, d)); } pinch = d; return;
    }
    if (drag?.id !== e.pointerId) return;
    if (!drag.moved) { if (Math.hypot(e.clientX - drag.from[0], e.clientY - drag.from[1]) < 5) return; drag.moved = true; manual(); }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    if (!drag.pan) { goal.yaw -= dx * .007; goal.pitch = tilt(goal.pitch + dy * .006); return; }
    const s = camera.distance * .0012, c = Math.cos(camera.yaw), n = Math.sin(camera.yaw); // move over the ground
    goal.target[0] = within(goal.target[0] - (dx * c + dy * n) * s, west, east);
    goal.target[2] = within(goal.target[2] + (dx * n - dy * c) * s, north, south);
  });
  on('pointerup', (e) => { fingers.delete(e.pointerId); const d = drag; drag = null; if (d?.id !== e.pointerId || d.moved || d.pan) return; const r = canvas.getBoundingClientRect(); onManual(); store.select(pick(e.clientX - r.left, e.clientY - r.top)); });
  on('pointercancel', (e) => { fingers.delete(e.pointerId); drag = null; });
  on('contextmenu', (e) => e.preventDefault());
  on('wheel', (e) => { if (flight.active) return; e.preventDefault(); manual(); goal.distance = zoom(goal.distance * Math.exp(e.deltaY * .0012)); }, { passive: false });
  on('keydown', (e) => {
    if (flight.active) return;
    const act = { ArrowLeft: () => { goal.yaw -= .2; }, ArrowRight: () => { goal.yaw += .2; }, ArrowUp: () => { goal.pitch = tilt(goal.pitch + .11); }, ArrowDown: () => { goal.pitch = tilt(goal.pitch - .11); },
      '+': () => { goal.distance = zoom(goal.distance * .84); }, '-': () => { goal.distance = zoom(goal.distance * 1.19); } };
    const f = act[e.key === '=' ? '+' : e.key]; if (!f) return;
    e.preventDefault(); manual(); f();
  });

  // ---- Labels over the scene, each a button that selects its component
  const RISE = { filters: 6, ro: 9, product: 8, 'intake-pumps': 5, 'dilution-pumps': 5 };
  const tags = COMPONENTS.map((c) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'place-label'; b.textContent = c.name; b.dataset.id = c.id; b.hidden = true;
    b.addEventListener('click', () => { onManual(); store.select(c.id); }); labels.append(b); return { b, id: c.id };
  });
  // When names would overlap, the selected one wins, then these, in order
  const ORDER = ['ro', 'screens', 'pond', 'filters', 'product', 'ocean', 'lagoon', 'outfall', 'encina', 'intake-pumps', 'dilution-pumps', 'barrier', 'recovery'];
  tags.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  function placeLabels(s) {
    const w = canvas.clientWidth, h = canvas.clientHeight, used = [], blocks = covered();
    for (const { b, id } of [...tags].sort((p, q) => (q.id === s.selected) - (p.id === s.selected))) {
      const [x, z] = resolve(id, s.intake).label, [px, py, d] = screen([x, surfaceAt(x, z) + (RISE[id] || 2.5), z]), half = b.textContent.length * 3.3 + 12;
      const show = d > 0 && px > half && px < w - half && py > 24 && py < h - 6 && !(id === 'recovery' && !s.open) && !(flight.active && d < 4)
        && !blocks.some((r) => px + half > r.left && px - half < r.right && py > r.top && py - 24 < r.bottom) && !used.some(([a, c, o]) => Math.abs(a - px) < half + o && Math.abs(c - py) < 25);
      b.hidden = !show; b.classList.toggle('on', id === s.selected);
      if (show) { used.push([px, py, half]); b.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-100%)`; }
    }
  }

  /** The camera's view of a component or flow */
  function viewOf(id, intake) {
    const c = resolve(id, intake);
    if (c) { const [x, z] = c.label; return { target: [x, surfaceAt(x, z) + 1.5, z], distance: c.view[0], yaw: c.view[1], pitch: c.view[2] }; }
    const pts = flowPath(flow(id), intake), span = (i) => [Math.min(...pts.map((p) => p[i])), Math.max(...pts.map((p) => p[i]))], [a, b] = span(0), [m, n] = span(1), x = (a + b) / 2, z = (m + n) / 2;
    return { target: [x, surfaceAt(x, z), z], distance: within(Math.hypot(b - a, n - m) * 1.5, 50, 260), yaw: -.2, pitch: .85 };
  }
  const turnTo = (yaw) => camera.yaw + Math.atan2(Math.sin(yaw - camera.yaw), Math.cos(yaw - camera.yaw)); // the short way around
  const go = (v) => { flight.stop(); riding = null; goal = copy(v); goal.yaw = turnTo(v.yaw); rate = 2.6; };
  const eyeOf = (v) => { const c = Math.cos(v.pitch); return [v.target[0] + Math.sin(v.yaw) * v.distance * c, v.target[1] + Math.sin(v.pitch) * v.distance, v.target[2] + Math.cos(v.yaw) * v.distance * c]; };

  return {
    counts, pick, get view() { return { yaw: camera.yaw, pitch: camera.pitch, distance: camera.distance, target: [...camera.target] }; },
    visit(id) { go(CAMERAS[id] || viewOf(id, store.state.intake)); },
    restart: water.start,
    /** Follows a flow's water along its pipe, then calls done */
    ride(id, done) { flight.stop(); riding = { r: water.routes[store.state.intake].find((r) => r.id === id), d: 0, done }; },
    get riding() { return !!riding; },
    /** Stops a ride where it is */
    halt() { if (riding) { riding = null; goal = copy(camera); } },
    /** Turns slowly around what's in view */
    spin(on) { spinning = on; },
    toggleFlight() {
      if (flight.active) return flight.stop();
      riding = null; const v = goal, e = eyeOf(v);
      flight.toggle({ eye: [within(e[0], west, east), within(e[1], LOW + .1, HIGH), within(e[2], north, south)], target: v.target, pace: 2.2 });
    },
    stopFlight() { flight.stop(); },
    /** state: model.js. weather: the hour, wind and cloud (environment.js) */
    render(state, weather, dt) {
      const s = store.state; flight.update(dt); if (!reduced) seconds += dt;
      if (riding) {
        const { r, done } = riding; riding.d += dt * 21; const { at } = along(r, Math.min(r.length, riding.d)), ahead = along(r, Math.min(r.length, riding.d + 14)).at, way = [ahead[0] - at[0], ahead[2] - at[2]];
        goal.target = at; goal.distance = 46; goal.pitch = .5; rate = 3.2; if (Math.hypot(...way) > 2) goal.yaw = turnTo(Math.atan2(-way[0], -way[1]) + .55); // from behind, a little to the side
        if (riding.d > r.length + 12) { riding = null; done(); }
      }
      if (spinning && !drag && !riding && !flight.active && !reduced) { goal.yaw += dt * .16; }
      const ease = reduced ? 1 : 1 - Math.exp(-dt * rate);
      for (const k of ['yaw', 'pitch', 'distance']) camera[k] += (goal[k] - camera[k]) * ease; camera.target = camera.target.map((v, i) => v + (goal.target[i] - v) * ease);
      // With the panel open, the view's middle moves to the space beside it
      const aside = !flight.active && s.selected && canvas.clientWidth > 900 ? 380 / canvas.clientWidth : 0; shift += (aside - shift) * (reduced ? 1 : 1 - Math.exp(-dt * 2.6));
      eye = flight.active ? flight.eye : eyeOf(camera); look = flight.active ? flight.target : camera.target;
      if (!flight.active) eye[1] = Math.max(eye[1], surfaceAt(eye[0], eye[2]) + .8);
      const lens = perspective(FOV, canvas.width / canvas.height, .25, 1200); lens[8] = -shift;
      vp = multiply(lens, lookAt(eye, look));
      const draw = shown(s), pulse = reduced ? .28 : .24 + .1 * Math.sin(seconds * 4);
      const chosen = component(s.selected), about = flow(s.selected), linked = chosen && (chosen.in || chosen.out) ? new Set([...(chosen.in || []), ...(chosen.out || [])]) : about && new Set([about.id]);
      const partTint = (id) => (id === s.selected ? [...HIGHLIGHT, pulse] : undefined);
      const air = atmosphere(weather), back = norm(sub(eye, look)), side = norm(cross([0, 1, 0], back)), t = Math.tan(FOV / 2);
      gpu.begin({ vp, eye, shift, right: side.map((v) => v * t * canvas.width / canvas.height), up: cross(back, side).map((v) => v * t), forward: back.map((v) => -v) }, air, seconds, [ground, ...draw].map((m) => m.mesh), `${s.open} ${s.intake}`);
      gpu.draw(ground.mesh, identity);
      for (const m of draw) gpu.draw(m.mesh, m.id === 'barrier' ? move(0, Math.sin(seconds * 1.7) * (.03 + .05 * air.wind), 0) : identity, partTint(m.id)); // the barrier floats
      let end = [WINDSOCK[0], surfaceAt(...WINDSOCK) + 4.2, WINDSOCK[1]]; // the windsock fills, lifts and flutters with the wind
      for (let i = 0; i < 4; i++) {
        const lift = Math.min(1, air.wind * 1.5) * Math.PI / 2, swing = Math.sin(seconds * (2 + air.wind * 4) - i * .9) * (.05 + .1 * air.wind) * i, a = .22 + swing, way = norm([Math.sin(lift) * Math.cos(a), -Math.cos(lift) - .04 * i, Math.sin(lift) * Math.sin(a)]);
        gpu.draw(cuff, aim(end, way, 1.5 - i * .22)); end = end.map((v, k) => v + way[k] * .6 * (1.5 - i * .22));
      }
      water.draw(state, s, dt, (id) => (!linked ? undefined : linked.has(id) ? [1, 1, 1, .12] : [0, 0, 0, -.75]), flight.active ? .6 : within(camera.distance / 150, .55, 1));
      gpu.end(); placeLabels(s);
    },
    screenOf: (x, z) => screen([x, surfaceAt(x, z) + .5, z]),
    get camera() { return flight.active ? { target: flight.eye, yaw: flight.yaw } : camera; },
    destroy() { events.abort(); flight.destroy(); watch.disconnect(); gpu.destroy(); labels.replaceChildren(); },
  };
}
