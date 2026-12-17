// The plant: each component's own 3D geometry, by its id in process-flow.js. Outlines are mapped. The equipment is illustrative,
// except its numbers where process-flow.js gives a source. part(id, when): when is always, shell (roofs on), inside (roofs off),
// pdf or built (the intake's two designs).
import { unit, buildings } from './carlsbad-map.js';
import { baseOf, groundAt } from './geographic-scene.js';

const MAIN = 501513128, PRODUCT = 1308033480;
// The filter block's roof, traced from the aerial: the mapped outline there (way 1204979185) covers only part of it.
const filterBlock = [[61, -53.5], [79, -60], [97, -17.5], [78.5, -10.5]];
export const PLANT_BUILDINGS = new Set([MAIN, PRODUCT, 1204979185]);
const ringOf = (id) => buildings.find((b) => b[0] === id)[1];
const PUMP_HOUSES = { 'intake-pumps': [-52, 22], 'dilution-pumps': [-62, 28] }, HOUSE = { w: 5, d: 4, h: 2.2 }, MAIN_HEIGHT = 35 * .3048 / unit;
const houseRing = ([x, z]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + i * HOUSE.w / 2, z + j * HOUSE.d / 2]);
const pondRing = [[-97, -17], [-90, -22], [-82, -21], [-79, -14], [-76, 4], [-82, 12], [-96, 8], [-93, -4]];
/** Outlines from above, which the 2D map draws too */
export const footprints = { ro: ringOf(MAIN), product: ringOf(PRODUCT), filters: filterBlock, pond: pondRing, 'intake-pumps': houseRing(PUMP_HOUSES['intake-pumps']), 'dilution-pumps': houseRing(PUMP_HOUSES['dilution-pumps']) };
/** The PDF's barrier, a tilted box around the wedgewire screens, and the built one's floating line */
export const BARRIER = { pdf: [[-63, -27], [-43, -30], [-40, -8], [-60, -5]], built: Array.from({ length: 14 }, (_, i) => [-68 + i * 1.9, 4 - Math.sin(i / 13 * Math.PI) * 5]) };
export const SCREENS = { pdf: Array.from({ length: 5 }, (_, i) => [-57 + i * 2.6, -15.2 - i * .4]), built: Array.from({ length: 11 }, (_, i) => [-65 + i * 1.3, 9.6 + i * .32]) };
const TANKS = [[99.5, 41], [104.5, 39]];

/** A building's own axes: along its length (u) and across it (v), in units */
function frame(a, b, d) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), W = Math.hypot(d[0] - a[0], d[1] - a[1]);
  const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], v = [(d[0] - a[0]) / W, (d[1] - a[1]) / W];
  return { L, W, u, v, at: (s, t) => [a[0] + u[0] * s + v[0] * t, a[1] + u[1] * s + v[1] * t] };
}
/** A box turned to a building's axes */
function turned(g, f, y, s, t, ds, h, dt, color, e = 0) {
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => f.at(s + i * ds / 2, t + j * dt / 2)), P = (i, up) => [c[i][0], y + up * h, c[i][1]];
  g.quad(P(3, 1), P(2, 1), P(1, 1), P(0, 1), color, e);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; g.quad(P(i, 0), P(j, 0), P(j, 1), P(i, 1), color, e); }
}

// ---- For the scene's life at night and in the wind. Illustrative: no source gives these.
const along = (a, b, n) => Array.from({ length: n }, (_, i) => [a[0] + (b[0] - a[0]) * i / (n - 1), a[1] + (b[1] - a[1]) * i / (n - 1)]);
export const LAMPS = [...along([-57.5, 99], [-125, -52], 11), ...along([34, -36], [61, 30], 5), ...along([87, 47], [116, 39.5], 3), ...along([99, -18], [114, 18], 3), ...along([-48, 28], [20, 30], 4), [81, 22], [-70, 22], [-72, -12], [-100, -10], [57, -57], [-30, 60], [8, 56]]
  .filter(([x, z]) => groundAt(x, z) > 0);
export const WINDSOCK = [46, 22];
export function addLamps(g) {
  for (const [x, z] of LAMPS) { const y = groundAt(x, z); g.rod([x, y - .3, z], [x, y + 3.1, z], .07, '#596468', 5); g.box(x, y + 3.2, z, .75, .22, .4, '#ffe2ae', -8); }
  const [x, z] = WINDSOCK, y = groundAt(x, z); g.rod([x, y - .3, z], [x, y + 4.4, z], .09, '#e8ecec', 6);
}
/** The short flows inside the filters and the membrane racks, as [flow id, points], seen when the roofs are lifted */
export function indoorFlows() {
  const f = frame(filterBlock[0], filterBlock[3], filterBlock[1]), fy = baseOf(filterBlock) + 2.5, line = (fr, y, s0, s1, t) => [s0, s1].map((s) => { const [x, z] = fr.at(s, t); return [x, y, z]; });
  const flows = [['seawater', line(f, fy, 1, f.L - 1, f.W * .25)], ['seawater', line(f, fy, 1, f.L - 1, f.W * .75)], ['filtered', line(f, fy + .5, 1, f.L - 1, f.W * .5)]];
  const ring = footprints.ro, hall = frame(ring[0], ring[1], ring.at(-1)), y = baseOf(ring) + .12;
  for (let rack = 0; rack < 7; rack++) for (const [t0, t1] of [[1.3, 5.3], [12.7, 16.7]]) {
    const s = 1 + rack * 8.05, head = t0 < 9 ? t1 + .75 : t0 - .75, end = t0 < 9 ? t0 - .4 : t1 + .4;
    flows.push(['filtered', line(hall, y + .65, s + 7, s + .2, head)], ['brine', line(hall, y + 3.25, s + .2, s + 7, head)], ['fresh', line(hall, y + 1.9, s + .2, s + 7, end)]);
  }
  return flows;
}

export function addPlant(part) {
  const counts = { vessels: 0, devices: 0 };
  // ---- Intake, as the PDF draws it: cylinders of wedgewire in the lagoon, and pipes to the shore
  const pdf = part('screens', 'pdf');
  SCREENS.pdf.forEach(([x, z], i) => {
    for (let k = 0; k < 2; k++) {
      const zz = z - 3.4 * k; pdf.rod([x, .25, zz], [x + .3, .25, zz - 2.4], .62, '#c9d6db', 12);
      for (let b = 0; b < 4; b++) pdf.rod([x + .05 + b * .07, .25, zz - .25 - b * .6], [x + .08 + b * .07, .25, zz - .4 - b * .6], .72, '#5b7986', 12);
    }
    pdf.rod([x, .15, z], [-60 + i * 1.3, .15, 9], .24, '#7fa9bb', 6);
  });
  const float = (g, pts, close) => {
    for (let i = close ? 0 : 1; i < pts.length; i++) {
      const a = pts.at(i - 1), b = pts[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.3);
      for (let k = 0; k < n; k++) g.box(a[0] + (b[0] - a[0]) * (k + .5) / n, .14, a[1] + (b[1] - a[1]) * (k + .5) / n, .85, .4, .5, '#ffb02e', .15);
    }
  };
  float(part('barrier', 'pdf'), BARRIER.pdf, true); float(part('barrier', 'built'), BARRIER.built, false);
  // ---- The intake as built: eleven traveling screens on the shore
  const built = part('screens', 'built');
  SCREENS.built.forEach(([x, z], i) => { built.box(x, .9, z, .9, 2.6, 1.6, i === 10 ? '#8b9aa0' : '#4f7f91'); built.box(x, 2.3, z, 1.1, .25, 1.8, '#d8b65c'); });
  built.box(-58.5, .4, 12.6, 16, 1.6, 1.4, '#a9a89e');
  // ---- Pump houses, with their pumps beside them
  for (const [id, [x, z]] of Object.entries(PUMP_HOUSES)) {
    const g = part(id), b = Math.max(.4, groundAt(x, z)), color = id === 'intake-pumps' ? '#2f8cff' : '#1746c9';
    g.box(x, b + HOUSE.h / 2 - .5, z, HOUSE.w, HOUSE.h + 1, HOUSE.d, '#c3c9c6'); g.box(x, b + HOUSE.h + .12, z, HOUSE.w + .4, .25, HOUSE.d + .4, '#5f737c');
    for (let i = 0; i < 4; i++) { const px = x - 1.8 + i * 1.2, pz = z + HOUSE.d / 2 + .9; g.rod([px, b - .3, pz], [px, b + 1, pz], .36, color, 10); g.rod([px, b + 1, pz], [px, b + 1.7, pz], .24, '#dfe7ea', 10); }
  }

  // ---- Pretreatment: two rows of eleven cells, as the PDF draws them
  const filters = frame(filterBlock[0], filterBlock[3], filterBlock[1]), fy = baseOf(filterBlock), fh = 2.6, cell = filters.L / 11, walls = part('filters'), beds = part('filters', 'inside');
  turned(walls, filters, fy - 1, filters.L / 2, filters.W / 2, filters.L, 1.6, filters.W, '#aaa99f');
  for (let i = 0; i <= 11; i++) turned(walls, filters, fy, Math.min(filters.L - .2, Math.max(.2, i * cell)), filters.W / 2, .4, fh, filters.W, '#c3c2b8');
  for (const t of [.2, filters.W / 2, filters.W - .2]) turned(walls, filters, fy, filters.L / 2, t, filters.L, fh, .4, '#c3c2b8');
  for (let i = 0; i < 11; i++) for (const t of [.25, .75]) {
    turned(beds, filters, fy, (i + .5) * cell, filters.W * t, cell - .4, 1.1, filters.W / 2 - .4, '#a3977a');
    turned(beds, filters, fy + 1.1, (i + .5) * cell, filters.W * t, cell - .4, .7, filters.W / 2 - .4, '#3fb3c0', .25);
  }
  turned(part('filters', 'shell'), filters, fy + fh, filters.L / 2, filters.W / 2, filters.L + .4, .25, filters.W + .4, '#dfe0dc', -6);

  // ---- Reverse osmosis: 14 racks of 144 vessels (2,016), with pumps and the energy recovery devices between them
  const ring = footprints.ro, hall = frame(ring[0], ring[1], ring.at(-1)), y = baseOf(ring), floor = y + .12, ro = part('ro', 'inside'), erd = part('recovery', 'inside');
  part('ro', 'shell').extrude(ring, y - 2, y + MAIN_HEIGHT, '#d5d8d6', '#dfe0dc');
  turned(ro, hall, y - .3, hall.L / 2, hall.W / 2, hall.L - .3, .42, hall.W - .3, '#8f979a');
  const tube = (s, t0, t1, h, r) => {
    const A = hall.at(s, t0), B = hall.at(s, t1), at = (P, k) => { const a = k / 6 * Math.PI * 2, o = Math.cos(a) * r; return [P[0] + hall.u[0] * o, h + Math.sin(a) * r, P[1] + hall.u[1] * o]; };
    for (let k = 0; k < 6; k++) {
      ro.quad(at(A, k), at(A, k + 1), at(B, k + 1), at(B, k), '#eef1ee');
      if (k > 0 && k < 5) { ro.triangle(at(A, 0), at(A, k + 1), at(A, k), '#41606e'); ro.triangle(at(B, 0), at(B, k), at(B, k + 1), '#41606e'); }
    }
  };
  for (let rack = 0; rack < 7; rack++) for (const [t0, t1] of [[1.3, 5.3], [12.7, 16.7]]) {
    const s0 = 1 + rack * 8.05, head = t0 < 9 ? t1 + .35 : t0 - .35;
    for (let col = 0; col < 18; col++) for (let row = 0; row < 8; row++) { tube(s0 + .35 + col * .38, t0, t1, floor + .45 + row * .38, .15); counts.vessels++; }
    for (const s of [s0, s0 + 7.2]) for (const t of [t0 + .5, t1 - .5]) turned(ro, hall, floor, s, t, .14, 3.5, .14, '#3d7f9c');
    turned(ro, hall, floor + .5, s0 + 3.6, head, 7, .3, .3, '#19d3e6', .3); turned(ro, hall, floor + 3.1, s0 + 3.6, head, 7, .3, .3, '#ff8a2b', .3);
  }
  for (let i = 0; i < 72; i++) for (const t of [8, 8.9]) { const [x, z] = hall.at(1.8 + i * .74, t); erd.rod([x, floor + .15, z], [x, floor + 1.3, z], .2, '#f0a35e', 8, .12); counts.devices++; }
  for (let i = 0; i < 7; i++) { turned(ro, hall, floor, 4.6 + i * 8.05, 10.4, 2.6, .9, .9, '#2c6f9b'); turned(ro, hall, floor, 6.9 + i * 8.05, 10.4, 1.1, 1.2, 1.2, '#8ea3ab'); }

  // ---- Product water: the mapped building, the vessels on its deck, and two illustrative tanks
  const p = part('product'), b = baseOf(footprints.product), top = b + 3.2;
  p.extrude(footprints.product, b - 2, top, '#b9c7cf', '#dfe0dc');
  for (let i = 0; i < 4; i++) p.rod([110 + i * 1.1, top + 1, 35.6 + i * 2.1], [117 + i * .9, top + 1, 32.6 + i * 2.1], .85, '#7fb6d6', 12);
  for (const [x, z] of TANKS) { p.rod([x, top - .1, z], [x, top + 2.6, z], 1.9, '#d7ecf7', 20); p.rod([x, top + 2.6, z], [x, top + 2.8, z], 1.5, '#8fb9cd', 20); }

  // ---- The pond's edge, so that it can be picked and highlighted
  pondRing.forEach((q, i) => { const a = pondRing.at(i - 1); part('pond').rod([a[0], .25, a[1]], [q[0], .25, q[1]], .3, '#e6bb7e', 6, .3); });
  return counts;
}
