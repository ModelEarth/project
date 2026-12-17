// The water's pipes, and arrows that move along them the way the water flows: more and faster with more water. start() begins again
// from the intake: each flow's water reaches its end before the next begins, so the process is seen in order. An illustration of
// the process, not a measurement of it.
import { FLOWS, flow as flowOf, flowPath } from './process-flow.js';
import { surfaceAt } from './geographic-scene.js';
import { Geometry, aim, identity, norm, sub } from './geometry.js';

/** A flow's path as close points above the ground, and how far along each is */
export function trace(f, intake) {
  const path = flowPath(f, intake), pts = [];
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
    for (let k = i > 1 ? 1 : 0; k <= n; k++) {
      const t = k / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, lift = (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * t;
      pts.push([x, (f.water ? 0 : surfaceAt(x, z)) + .5 + lift, z]);
    }
  }
  return measure(pts);
}
function measure(pts) { const far = [0]; for (let i = 1; i < pts.length; i++) far.push(far[i - 1] + Math.hypot(...sub(pts[i], pts[i - 1]))); return { pts, far, length: far.at(-1) }; }
export const speedOf = (flow) => 5 + flow / 11; // units a second, for show
/** Between arrows, in units */
export const gapOf = (flow) => 13 - 6 * Math.min(1, flow / 250);

/** When each flow begins, in seconds after start() */
export function begins(list, state) {
  const at = {}, find = (id) => (at[id] ??= Math.max(0, ...list.find((r) => r.id === id).after.map((a) => { const r = list.find((x) => x.id === a); return find(a) + r.length / speedOf(state[r.flow]); })));
  list.forEach((r) => find(r.id)); return at;
}
/** A point along a traced path, and which way it's going */
export function along(r, d) {
  let i = 1; while (i < r.far.length - 1 && r.far[i] < d) i++;
  const t = Math.min(1, (d - r.far[i - 1]) / (r.far[i] - r.far[i - 1] || 1));
  return { at: r.pts[i - 1].map((v, k) => v + (r.pts[i][k] - v) * t), way: norm(sub(r.pts[i], r.pts[i - 1])) };
}

/** indoors: the short flows inside the buildings, as [flow id, points] (plant-model.js) */
export function createWater(gpu, indoors, reduced) {
  const arrows = Object.fromEntries(FLOWS.map((f) => { const g = new Geometry(); g.arrow(f.color, .95); return [f.id, gpu.upload(g)]; }));
  const routes = {};
  for (const intake of ['pdf', 'built']) routes[intake] = FLOWS.map((f) => {
    const t = trace(f, intake), pipe = new Geometry();
    for (let i = 1; i < t.pts.length; i++) pipe.rod(t.pts[i - 1], t.pts[i], .36, f.color, 8, .35, false);
    const v = new Float32Array(pipe.v);
    return { ...f, ...t, v, pipe: gpu.upload({ v }), phase: 0 };
  });
  const inner = indoors.map(([id, pts]) => ({ id, flow: flowOf(id).flow, ...measure(pts), phase: 0 }));
  let front = null; // seconds since start(), while the water is still arriving
  return {
    routes,
    start() { front = reduced ? null : 0; for (const l of Object.values(routes)) for (const r of l) r.phase = 0; },
    /** tint(id): a flow's highlight. scale: the arrows' size, smaller up close */
    draw(state, { intake, hidden, playing, selected, open }, dt, tint, scale = 1) {
      const list = routes[intake], at = front === null ? null : begins(list, state), moving = playing && !reduced;
      if (at && playing) { front += dt; if (list.every((r) => (front - at[r.id]) * speedOf(state[r.flow]) > r.length)) front = null; }
      const reached = (r) => (at && front !== null ? (front - at[r.id]) * speedOf(state[r.flow]) : Infinity);
      for (const r of list) {
        if (hidden.has(r.id)) continue;
        gpu.draw(r.pipe, identity, tint(r.id));
        const flow = state[r.flow]; if (flow < 1) continue;
        const gap = gapOf(flow); if (moving) r.phase = (r.phase + dt * speedOf(flow)) % gap;
        const size = (.62 + .5 * Math.sqrt(flow / 250)) * (selected === r.id ? 1.2 : 1) * scale;
        for (let d = r.phase; d < Math.min(reached(r), r.length); d += gap) { const { at: p, way } = along(r, d); gpu.draw(arrows[r.id], aim(p, way, size)); }
      }
      if (open) for (const r of inner) {
        const flow = state[r.flow]; if (hidden.has(r.id) || flow < 1 || reached(list.find((x) => x.id === r.id)) <= 0) continue;
        if (moving) r.phase = (r.phase + dt * (1 + flow / 45)) % 2.6;
        for (let d = r.phase; d < r.length; d += 2.6) { const { at: p, way } = along(r, d); gpu.draw(arrows[r.id], aim(p, way, .3)); }
      }
    },
  };
}
