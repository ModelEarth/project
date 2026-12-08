// The lay of the estate, in meters: x is east, y is up, z is south. The house sits at the origin, its porch facing south
// over the lawn; the bonsai terraces step down to the south-east, where the stream runs to the lake.
const LAKE = { x: 42, z: 72, rx: 30, rz: 26, y: -4.2 };
const SUN_DIR = (() => { const v = [-.85, .158, .36], l = hypot(...v); return v.map(a => a / l); })();
const MOON_DIR = (() => { const v = [.45, .62, .55], l = hypot(...v); return v.map(a => a / l); })();
const STREAM = smoothPoly([[31, -12], [28.5, -5], [26.6, 3], [29, 10], [29.5, 17], [27, 25], [29.5, 32], [32.5, 37], [35.5, 42.5], [37.5, 47.5], [38.5, 50]], 8);
const DRIVE = smoothPoly([[-190, -84], [-150, -70], [-118, -54], [-92, -38], [-70, -30], [-52, -18], [-42, -4], [-36, 6], [-29, 8]], 6);
const WALKS = [ // cobblestone: [points, width]
  [smoothPoly([[-27, 8], [-18, 7.2], [-8, 6.4], [0, 6], [8, 6.6], [15.5, 6]], 5), 2],
  [[[0, 6.4], [0, 2.2]], 2.2],
  [smoothPoly([[9, 6.6], [12.6, 2], [13, -6], [13.4, -14], [15, -20.5]], 5), 1.5],
];
const SLABS = [ // pale granite garden paths
  [smoothPoly([[15.5, 6], [20, 8.5], [24.5, 12.6], [26.7, 13.8]], 5), 1.7],
  [smoothPoly([[32.3, 15.2], [36, 17], [40, 22], [41, 29]], 5), 1.7],
  [smoothPoly([[20, 8.5], [19, 16], [20, 24], [22.5, 31], [24, 38], [24, 46], [25.4, 51.5]], 5), 1.7],
  [smoothPoly([[15.5, 6], [20, 4.4], [24.9, 3.2]], 4), 1.5],
  [smoothPoly([[28.5, 2.9], [32, 1], [33.6, -5], [33.2, -10.5]], 5), 1.5],
];
const RAKED = [[22.6, 17.5, 2.5, 3.6], [36.5, 4.6, 3.4, 2.2], [35.5, 27.5, 4, 3], [18.5, -3, 2.2, 3]];
const HATCH = { x: -10, z: 18, hx: 2, hz: 1.5 }, WELL = { x: 9, z: 20.5 }, GROTTO = { x0: 0, x1: 12, z0: 13, z1: 23, floor: -5.2 };
const bboxOf = (pts, m) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of pts) { a = min(a, p[0]); b = min(b, p[1]); c = max(c, p[0]); d = max(d, p[1]); } return [a - m, b - m, c + m, d + m]; };
for (const L of [WALKS, SLABS]) for (const w of L) w[2] = bboxOf(w[0], 6);
const STREAM_BB = bboxOf(STREAM, 8), DRIVE_BB = bboxOf(DRIVE, 8);
const inBB = (b, x, z) => x > b[0] && z > b[1] && x < b[2] && z < b[3];
const sdPolys = (L, x, z) => { let d = -9; for (const w of L) if (inBB(w[2], x, z)) d = max(d, w[1] / 2 - sdPoly(w[0], x, z)); return d; };

// Signed distances, positive inside, in meters
const SD = {
  lake: (x, z) => { const d = (1 - hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz)) * 26; return abs(d) < 14 && z > 54 ? d + (fbm(x / 13 + 2.7, z / 13 + 8.1, 3) - .5) * 7.5 * sstep(54, 66, z) : d; }, // the far shores wander; the dock's shore is kept true
  stream: (x, z) => inBB(STREAM_BB, x, z) ? sdPoly(STREAM, x, z) : 99,           // plain distance to its center line
  cobble: (x, z) => sdPolys(WALKS, x, z),
  granite: (x, z) => max(sdPolys(SLABS, x, z), min(3.4 - abs(x + 11.8), 3.6 - abs(z + 5)), min(4.6 - abs(x - 16), 4 - abs(z + 25.5))),
  gravel: (x, z) => max(inBB(DRIVE_BB, x, z) ? 1.7 - sdPoly(DRIVE, x, z) : -9, 6.2 - hypot(x + 27, z - 5.5)),
  lawn: (x, z) => { const qx = abs(x + 4) - 9, qz = abs(z - 19.5) - 6.5; return 8 - (hypot(max(qx, 0), max(qz, 0)) + min(max(qx, qz), 0)); },
  raked: (x, z) => { let d = -9; for (const r of RAKED) d = max(d, (1 - hypot((x - r[0]) / r[2], (z - r[1]) / r[3])) * min(r[2], r[3])); return d; },
  soil: (x, z) => max(min(9 - abs(x + 33), 6.5 - abs(z - 41)), .9 - hypot(((x + 46) % 5 + 5) % 5 - 2.5, ((z - 13) % 5 + 5) % 5 - 2.5) - 9 * (x < -46 || x > -26 || z < 13 || z > 33)),
  house: (x, z) => max(min(11.2 - abs(x - 1.3), 6.4 - abs(z + 4.7)), min(5.4 - abs(x + 26), 4.4 - abs(z + 4.2)), min(4.2 - abs(x - 16), 3.6 - abs(z + 25.5))),
};
function streamHalf(t) { return .8 + .22 * sin(t * .21) + .2 * sin(t * .83 + 1) + .1 * sin(t * 2.1) + .5 * sstep(52, 60, t); }
function estateY(x, z) {
  let y = -4 * sstep(26, 46, z);
  const tm = sstep(13.5, 16.5, x) * sstep(52, 45, x);
  if (tm > 0) {
    const w1 = 10 + 1.5 * sin(x * .15), w2 = 22 + 1.5 * sin(x * .13 + 1);
    let c = sstep(33, 46, z);
    const ds = SD.stream(x, z); if (ds < 5) { const s = c * 6, st = (floor(s) + sstep(.72, .98, s - floor(s))) / 6; c = mix(st, c, sstep(2, 5, ds)); }
    y = mix(y, -.8 * sstep(w1 - .28, w1 + .28, z) - .8 * sstep(w2 - .28, w2 + .28, z) - 2.4 * c, tm);
  }
  return y;
}
const SUN_AZ = atan2(SUN_DIR[2], SUN_DIR[0]), SUN_AX = cos(SUN_AZ), SUN_AZ_ = sin(SUN_AZ), SUN_PX = SUN_AZ_, SUN_PZ = -SUN_AX;
function hillsY(x, z) {
  const r = hypot(x - 5, z - 25);
  let h = (fbm(x / 150 + 3.1, z / 150 + 7.7, 4) - .33) * 74 * sstep(60, 300, r);
  h += (fbm(x / 45 + 1.3, z / 45 + 4.2, 3) - .5) * 9 * sstep(55, 140, r);
  h += sstep(180, 560, r) * 52 * (.55 + fbm(x / 260 + 9, z / 260, 3));
  const da = abs(((atan2(z - 25, x - 5) - SUN_AZ + PI * 3) % TAU) - PI);
  h *= mix(.3, 1, sstep(.16, .8, da));
  // far ridgelines, which the haze turns into layers
  h += sstep(250, 600, r) * 120 * (.35 + fbm(x / 210 + 4, z / 210 + 1, 3)) * mix(.28, 1, sstep(.12, .7, da));
  h += sstep(230, 300, r) * (fbm(x / 17, z / 17, 2) - .3) * 7; // the canopy's own bumps, where trees are no longer drawn one by one
  return max(h, -1) + 1.2 * sstep(70, 110, r);
}
// The ground's height
function groundY(x, z) {
  const r = hypot(x - 5, z - 20), dl = SD.lake(x, z);
  const em = max(sstep(112, 70, r), sstep(-34, -6, dl));
  let y = em >= 1 ? estateY(x, z) : mix(hillsY(x, z), estateY(x, z), em);
  if (dl > -4) y = mix(y, LAKE.y - .25 - 2.4 * sstep(0, 10, dl), sstep(-3.5, 1.2, dl));
  const ds = SD.stream(x, z);
  if (ds < 4) { const hw = streamHalf(polyT[0]); y -= .55 * sstep(hw + .8, hw * .35, ds) * sstep(1.5, -1, dl); }
  const dp = hypot(x - 31, z + 12); if (dp < 4) y -= .8 * sstep(3.1, 1.9, dp);
  return y;
}
function groundN(x, z, o) { const e = .35, a = groundY(x - e, z) - groundY(x + e, z), b = groundY(x, z - e) - groundY(x, z + e), l = 1 / hypot(a, 2 * e, b); o[0] = a * l; o[1] = 2 * e * l; o[2] = b * l; return o; }
// How wooded a spot is, 0..1
function forestAt(x, z) {
  const r = hypot(x - 8, z - 28);
  let f = sstep(64, 84, r + (fbm(x / 30, z / 30, 2) - .5) * 30);
  // a ride through the woods toward the low sun, so it reaches the lawn and the house
  // (far enough out the trees return: too low and distant to shade the lawn, they close the view under the sun)
  { const sa = x * SUN_AX + (z - 8) * SUN_AZ_; f *= 1 - .93 * sstep(39, 29, abs(x * SUN_PX + (z - 8) * SUN_PZ + .5)) * sstep(10, 30, sa) * sstep(215, 185, sa); }
  f = max(f, sstep(46, 54, hypot(x + 60, z - 14) < 22 ? 60 : 0));
  // (the wood comes down to the water on the far shore)
  f *= sstep(z > 66 ? .5 : 3, z > 66 ? 3 : 9, -SD.lake(x, z)) * sstep(3.5, 7, inBB(DRIVE_BB, x, z) ? sdPoly(DRIVE, x, z) : 99);
  return f;
}

function buildSiteMaps() {
  const N = 1024, A = new Uint8Array(N * N * 4), Bm = new Uint8Array(N * N * 4), enc = d => clamp(127.5 + d * 31.875, 0, 255);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -97.4 + (i + .5) * .2, z = -80.4 + (j + .5) * .2, o = (j * N + i) * 4;
    const dl = SD.lake(x, z), ds = SD.stream(x, z), hs = SD.house(x, z);
    A[o] = enc(SD.cobble(x, z)); A[o + 1] = enc(SD.granite(x, z)); A[o + 2] = enc(SD.gravel(x, z)); A[o + 3] = enc(min(SD.lawn(x, z), -dl - 2));
    Bm[o] = enc(SD.raked(x, z));
    Bm[o + 1] = enc(max(ds < 6 ? streamHalf(polyT[0]) + .7 - ds : -9, 1.25 - abs(dl + .25), 3 - hypot(x - 31, z + 12), dl));
    Bm[o + 2] = enc(max(SD.soil(x, z), min(hs + .5, 1)));
    Bm[o + 3] = clamp(forestAt(x, z), 0, 1) * 255;
  }
  return [A, Bm];
}

let terrainMesh;
function buildTerrain() {
  const N = 400, cx = 8, cz = 22, w = u => sign(u) * (118 * abs(u) + 540 * pow(abs(u), 3.6)), nn = [0, 0, 0];
  terrainMesh = meshBegin();
  mat(MAT.TERRAIN); col(0xffffff, 1); B.wind = 0; B.vis = 0; B.ds = false;
  const base = nv;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = cx + w(i / N * 2 - 1), z = cz + w(j / N * 2 - 1); groundN(x, z, nn);
    vtx(x, groundY(x, z), z, nn[0], nn[1], nn[2], x, z);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = base + j * (N + 1) + i; quad(k, k + N + 1, k + N + 2, k + 1); }
  meshEnd(terrainMesh);
  addDraw(terrainMesh, 0, 1, F_ALL);
  // beyond the modelled hills: three plain ridgelines, each fainter in the haze than the one before
  const rm = meshBegin(); mat(MAT.TERRAIN); B.ao = 1; B.ds = true;
  for (const [R, H, sd] of [[980, 300, 1], [1400, 480, 2], [2100, 800, 3]]) {
    const n = 420, m = 8, b0 = nv;
    for (let i = 0; i <= n; i++) { const a = i / n * TAU, da = abs(((a - SUN_AZ + PI * 3) % TAU) - PI), ca = cos(a), sa = sin(a);
      const h = H * mix(.2, 1, sstep(.15, .8, da)) * (.25 + 1.1 * fbm(ca * 2.4 + sd * 7.3, sa * 2.4 + sd * 3.1, 5));
      for (let j = 0; j <= m; j++) { const u = j / m, y = mix(-40, h, u);
        // spurs and gullies run down the face: each turns the slope a little toward or away from the light
        const g = fbm(ca * 14 + sd * 3.3 + u * 2.6, sa * 14 - u * 2.1 + sd, 3) - .5, tw = a + g * .9, w = clamp(.3 + .95 * fbm(ca * 31 + sd + u * 11, sa * 31 - u * 13, 3), .6, 1);
        rgb(w, w * .98, w * .96); vtx(cx + ca * R, y, cz + sa * R, -cos(tw) * .8, .6, -sin(tw) * .8, 0, u); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const k = b0 + i * (m + 1) + j; quad(k, k + m + 1, k + m + 2, k + 1); }
  }
  B.ds = false; meshEnd(rm); addDraw(rm, 0, 1, F_MAIN | F_REFL);
}
