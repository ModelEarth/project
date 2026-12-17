// The place: terrain, water, the buildings around the plant, the old power station's grounds and the 200 m ring.
// All of it is mapped (carlsbad-map.js), except the other buildings' heights, which are estimates.
import { unit, west, east, north, south, buildings, ground, groundCols, groundRows, groundStep, ocean, stationGrounds, jetties } from './carlsbad-map.js';

export const WATER_LEVEL = 0, OUTLET = [-157, 32], MIXING = 200 / unit;
/** The ground's height, in units. Water's bed is below 0. */
export function groundAt(x, z) {
  const cx = Math.max(0, Math.min(groundCols - 1.001, (x - west) / groundStep)), cz = Math.max(0, Math.min(groundRows - 1.001, (z - north) / groundStep));
  const c = Math.floor(cx), r = Math.floor(cz), u = cx - c, v = cz - r, h = (i, j) => ground[(r + j) * groundCols + c + i] / 10 / unit;
  return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v;
}
export const surfaceAt = (x, z) => Math.max(WATER_LEVEL, groundAt(x, z));
export const baseOf = (ring) => ring.reduce((s, [x, z]) => s + Math.max(.2, groundAt(x, z)), 0) / ring.length;
export function inside([x, z], ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [e, f] = ring[j]; if ((b > z) !== (f > z) && x < (e - a) * (z - b) / (f - b) + a) c = !c; }
  return c;
}
const onEdge = ([x, z]) => x <= west + .1 || x >= east - .1 || z <= north + .1 || z >= south - .1;

/** land: the scene that's always there. part(id): a component's own geometry. plantBuildings: the ones plant-model.js draws. */
export function addGeography(land, part, plantBuildings) {
  for (let r = 0; r < groundRows - 1; r++) for (let c = 0; c < groundCols - 1; c++) {
    const p = (i, j) => [west + (c + i) * groundStep, ground[(r + j) * groundCols + c + i] / 10 / unit, north + (r + j) * groundStep];
    if ([p(0, 0), p(1, 0), p(0, 1), p(1, 1)].every((q) => q[1] < -1)) continue; // open water
    land.quad(p(0, 0), p(0, 1), p(1, 1), p(1, 0), '#8c8673', -1);
  }
  // Water, close enough together for waves (webgpu.js), and only where there is some
  const size = 2.5;
  for (let x = west; x < east; x += size) for (let z = north; z < south; z += size)
    if ([[0, 0], [size, 0], [0, size], [size, size], [size / 2, size / 2]].some(([i, j]) => groundAt(x + i, z + j) < .1)) land.quad([x, 0, z], [x, 0, z + size], [x + size, 0, z + size], [x + size, 0, z], '#1f6f80', -9);
  // The block's cut edge
  for (const [a, b] of [[[west, south], [east, south]], [[east, south], [east, north]], [[east, north], [west, north]], [[west, north], [west, south]]])
    for (let i = 0, n = 120; i < n; i++) {
      const q = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], [x0, z0] = q(i / n), [x1, z1] = q((i + 1) / n);
      land.quad([x0, -6, z0], [x1, -6, z1], [x1, surfaceAt(x1, z1), z1], [x0, surfaceAt(x0, z0), z0], groundAt((x0 + x1) / 2, (z0 + z1) / 2) < 0 ? '#1d5967' : '#6b5d49');
    }
  for (const [id, ring] of buildings) if (!plantBuildings.has(id)) { const b = baseOf(ring); land.extrude(ring, b - 2, b + (id === 501513141 ? 2.6 : 1.7), '#bcb9ae', '#dfe0dc'); }

  // Trace the bridge deck over the discharge channel from the north-up NAIP tile.
  // Coordinates are normalized image positions from the two bridge approaches.
  const toMap = ([u, v]) => [west + (east - west) * u, north + (south - north) * v];
  const a = toMap([.404, .474]), b = toMap([.451, .598]);
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const halfWidth = 4.5; // about 18 metres overall, estimated from the aerial
  const dx = (b[1] - a[1]) / length * halfWidth, dz = (a[0] - b[0]) / length * halfWidth;
  const deckY = Math.max(2.5, surfaceAt(...a), surfaceAt(...b)) + .08;
  const edge = (p, side, y = deckY) => [p[0] + side * dx, y, p[1] + side * dz];
  land.quad(edge(a, -1), edge(b, -1), edge(b, 1), edge(a, 1), '#464c50');
  for (const side of [-1, 1]) {
    land.quad(edge(a, side, deckY - .45), edge(b, side, deckY - .45), edge(b, side), edge(a, side), '#979695');
    land.rod(edge(a, side, deckY + .25), edge(b, side, deckY + .25), .09, '#d1d0ca', 4);
  }
  land.rod(edge(a, 0, deckY + .035), edge(b, 0, deckY + .035), .055, '#e6c66f', 4);

  // The jetties, raised a little over their mapped outline
  for (const ring of jetties) part('outfall').extrude(ring, -1.5, 1.25, '#857d70', '#9b9385', 0, -6);
  // Dashes along a line, above whatever is under it
  const dashes = (g, pts, color, every, height, r) => {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < .01 || (onEdge(a) && onEdge(b))) continue;
      for (let n = Math.max(1, Math.round(l / every)), k = 0; k < n; k++) {
        const q = (t) => { const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; return [x, surfaceAt(x, z) + height, z]; };
        g.rod(q(k / n), q((k + .55) / n), r, color, 5, .6);
      }
    }
  };
  dashes(part('encina'), [...stationGrounds, stationGrounds[0]], '#ffe08a', 5, .9, .28);
  const ring = Array.from({ length: 121 }, (_, i) => [OUTLET[0] + Math.cos(i / 60 * Math.PI) * MIXING, OUTLET[1] + Math.sin(i / 60 * Math.PI) * MIXING]);
  for (let i = 1; i < ring.length; i++) if ([ring[i - 1], ring[i]].every((p) => inside(p, ocean))) dashes(part('ocean'), [ring[i - 1], ring[i]], '#ffffff', 5.3, .35, .35);
}
