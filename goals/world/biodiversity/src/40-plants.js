// Trees, bonsai, shrubs and tall grass. A tree is limbs (tapered tubes) with leaf cards at the twigs; the season's colors and
// how many leaves are left come from the palette, so one mesh serves the whole year.
const TREE = { rnd: null, o: null, az: 0, cx: 0, cy: 0, cz: 0, cr: 1 };
function perp(dx, dy, dz, o) { let ax = -dz, ay = 0, az = dx; if (abs(dy) > .95) { ax = 1; az = 0; } const l = hypot(ax, ay, az); ax /= l; ay /= l; az /= l; o[0] = ax; o[1] = ay; o[2] = az; o[3] = dy * az - dz * ay; o[4] = dz * ax - dx * az; o[5] = dx * ay - dy * ax; }
const _pb = new Float32Array(6);
function leafCluster(x, y, z, n, size) {
  const T = TREE, o = T.o, r = T.rnd;
  for (let i = 0; i < n; i++) {
    const s = size * (.7 + .6 * r()), px = x + (r() - .5) * size * o.puff, py = y + (r() - .5) * size * o.puff * .7, pz = z + (r() - .5) * size * o.puff;
    // the card's own plane: flat pads for pines and maples, any way up for others
    let nx = r() - .5, ny = (r() - .5) * (1 - o.flat) + o.flat * 1.2, nz = r() - .5; const nl = hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    perp(nx, ny, nz, _pb);
    const a = r() * TAU, ca = cos(a) * s * .5, sa = sin(a) * s * .5, ux = _pb[0] * ca + _pb[3] * sa, uy = _pb[1] * ca + _pb[4] * sa, uz = _pb[2] * ca + _pb[5] * sa, wx = _pb[3] * ca - _pb[0] * sa, wy = _pb[4] * ca - _pb[1] * sa, wz = _pb[5] * ca - _pb[2] * sa;
    // shade it as part of a rounded crown
    let sx = (px - T.cx) / T.cr, sy = (py - T.cy) / T.cr + .35, sz = (pz - T.cz) / T.cr; const d = hypot(sx, sy - .35, sz), sl = hypot(sx, sy, sz) || 1;
    mat(MAT.LEAF, o.sp, floor(r() * 255)); const v = .5 - o.vary * .5 + o.vary * r(); rgb(v, v, v); B.ao = clamp(.5 + .55 * d, .5, 1); if (o.flat > .4) B.ao *= clamp(.8 + (py - y) / (size * o.puff * .35) * .3, .62, 1);
    card(px, py, pz, ux, uy, uz, wx, wy, wz, sx / sl * .6 + nx * .4, sy / sl * .6 + abs(ny) * .4, sz / sl * .6 + nz * .4);
  }
  B.ao = 1;
}
function limb(x, y, z, dx, dy, dz, len, rad, depth) {
  const T = TREE, o = T.o, r = T.rnd, segs = depth ? (o.lod ? 2 : 3) : (o.lod ? 4 : 7), pts = [], nd = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs; pts.push(x, y, z, max(rad * (1 - u * (1 - (depth ? .14 : o.taper))), (depth ? .0028 : .006) * o.h)); nd.push(x, y, z, dx, dy, dz);
    if (i < segs) { const b = depth ? o.bend : o.tbend; dx += (r() - .5) * b; dy += (r() - .5) * b + (depth ? o.up : 0); dz += (r() - .5) * b; const l = hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; x += dx * len / segs; y += dy * len / segs; z += dz * len / segs; }
  }
  if (!(o.lod > 1 && depth > 0)) { mat(MAT.TEX, TX.BARK, o.barkF); col(depth && o.bark2 ? o.bark2 : o.bark, 1); tube(pts, depth ? (o.lod ? 3 : 5) : (o.lod ? 5 : 8), false); }
  if (!depth && o.snag && !o.lod) for (let k = 0; k < o.snag; k++) { // stubs of dead branches up the bare trunk
    const fi = (.22 + .6 * r() * o.base) * segs, i = min(floor(fi), segs - 1), f = fi - i, a = i * 6, b = a + 6, px = mix(nd[a], nd[b], f), py = mix(nd[a + 1], nd[b + 1], f), pz = mix(nd[a + 2], nd[b + 2], f);
    const an = r() * TAU, L = .5 + r() * 1.3, rr = rad * (1 - fi / segs * (1 - o.taper)); tube([px + cos(an) * rr * .6, py, pz + sin(an) * rr * .6, .05, px + cos(an) * (rr + L * .6), py + L * .18, pz + sin(an) * (rr + L * .6), .032, px + cos(an) * (rr + L), py + L * .45, pz + sin(an) * (rr + L), .012], 4, true); }
  if (depth < o.depth) {
    const n = depth ? o.nSub : o.nBranch;
    for (let k = 0; k < n; k++) {
      const uu = clamp((k + r() * 1.5 - .3) / n, 0, .999), u = depth ? .35 + .65 * uu : o.base + (1 - o.base) * uu, fi = min(u * segs, segs - .001), i = floor(fi), f = fi - i, a = i * 6, b = a + 6;
      const px = mix(nd[a], nd[b], f), py = mix(nd[a + 1], nd[b + 1], f), pz = mix(nd[a + 2], nd[b + 2], f), ex = nd[a + 3], ey = nd[a + 4], ez = nd[a + 5];
      perp(ex, ey, ez, _pb); T.az += 1.9 + r() * 1.6; const ca = cos(T.az), sa = sin(T.az), sx = _pb[0] * ca + _pb[3] * sa, sy = _pb[1] * ca + _pb[4] * sa, sz = _pb[2] * ca + _pb[5] * sa;
      const tilt = o.spread * (depth ? 1 : mix(1.12, o.topTilt, uu)), ct = cos(tilt), st = sin(tilt);
      limb(px, py, pz, ex * ct + sx * st, ey * ct + sy * st, ez * ct + sz * st, len * o.lenK * (depth ? 1 : mix(1, o.topK, uu)) * (.8 + .4 * r()), rad * (1 - u * (1 - (depth ? .14 : o.taper))) * o.radK, depth + 1);
    }
  }
  if (depth >= o.leafFrom) {
    const n = depth === o.depth ? o.leafN : max(1, o.leafN >> 1);
    for (let k = 0; k < n; k++) { const fi = segs * (n === 1 ? 1 : .45 + .55 * k / (n - 1)), i = min(floor(fi), segs - 1), f = fi - i, a = i * 6, b = a + 6; leafCluster(mix(nd[a], nd[b], f), mix(nd[a + 1], nd[b + 1], f), mix(nd[a + 2], nd[b + 2], f), o.cards, o.leafS); }
  } else if (depth === 0 && o.leafFrom <= 1) leafCluster(x, y, z, o.cards, o.leafS);
}
const TDEF = { taper: .35, bend: .25, tbend: .08, up: .06, base: .35, nBranch: 7, nSub: 3, depth: 2, spread: 1, topTilt: .5, lenK: .5, topK: .55, radK: .55, leafFrom: 2, leafN: 2, cards: 3, leafS: 1.2, puff: 1, flat: 0, bark: 0x6a5a4a, sway: .5, crown: .62, lod: 0, fruit: 0, vary: .2, barkF: 0, snag: 0 };
function makeTree(opt, seed) {
  const m = meshBegin(), o = Object.assign({}, TDEF, opt), T = TREE; mIdent(B.M); B.vis = 0; B.ds = false;
  T.o = o; T.rnd = RNG(seed * 7919 + 13); T.az = seed; T.cx = 0; T.cz = 0; T.cy = o.h * o.crown; T.cr = o.h * (1 - o.crown) * 1.25;
  B.windH = o.h; B.windAmp = o.sway;
  limb(0, -.15, 0, (T.rnd() - .5) * .06, 1, (T.rnd() - .5) * .06, o.h * (o.depth ? .92 : 1), o.r, 0);
  if (o.fruit) { // fruit that shows in autumn
    B.vis = VIS.AUTUMN; mat(MAT.FLAT, 80, 1); const r = T.rnd;
    for (let i = 0; i < 26; i++) { const a = r() * TAU, rr = T.cr * (.55 + .4 * r()) * .8, y = T.cy + (r() - .6) * T.cr * .9; col(o.fruit + (floor(r() * 3) << 9)); sph(cos(a) * rr, y, sin(a) * rr, .055, .052, .055, 6, 4); }
    B.vis = 0;
  }
  B.windH = 0; B.wind = 0;
  return meshEnd(m);
}
const TKIND = {
  broad: { h: 15, r: .34, sp: 6, leafS: 2.1, cards: 4, nBranch: 9, nSub: 3, spread: .82, topTilt: .45, up: .1, bend: .32, tbend: .12, bark: 0x5e5246 },
  conifer: { h: 17, r: .3, sp: 0, vary: .4, depth: 1, leafFrom: 1, nBranch: 30, base: .12, spread: 1.55, topTilt: 1.05, lenK: .27, topK: .12, up: -.1, bend: .12, leafN: 3, cards: 2, leafS: 1.7, flat: .5, puff: .6, bark: 0x5a4636, crown: .45, taper: .15 },
  pine: { h: 26, r: .46, sp: 0, depth: 2, leafFrom: 2, nBranch: 19, nSub: 5, base: .5, spread: 1.22, topTilt: .55, lenK: .2, topK: .5, up: .1, bend: .36, tbend: .1, leafN: 3, cards: 8, leafS: 1.05, flat: .55, puff: 1.3, bark: 0x5e4a3c, bark2: 0x8a5c3e, crown: .78, taper: .3, sway: .3, vary: .5, snag: 8 },
  larch: { h: 15, r: .26, sp: 7, depth: 1, leafFrom: 1, nBranch: 30, base: .2, spread: 1.4, topTilt: 1, lenK: .3, topK: .15, up: -.04, bend: .2, leafN: 4, cards: 3, leafS: 1.25, flat: .35, puff: .9, vary: .35, bark: 0x6a5444, crown: .5, taper: .15 },
  maple: { h: 4.2, r: .13, sp: 2, base: .22, nBranch: 6, nSub: 4, spread: 1.05, topTilt: .7, lenK: .62, topK: .7, up: .02, bend: .4, tbend: .25, leafN: 3, cards: 6, leafS: .6, flat: .6, puff: .75, bark: 0x5a4a40, crown: .6, sway: .25, vary: .34 },
  ginkgo: { h: 9, r: .2, sp: 3, base: .25, nBranch: 9, nSub: 3, spread: .7, topTilt: .4, lenK: .38, topK: .5, up: .1, leafN: 2, cards: 3, leafS: 1.3, bark: 0x6a6258, crown: .58 },
  cherry: { h: 5.6, r: .17, sp: 5, base: .3, nBranch: 6, nSub: 4, spread: .95, topTilt: .55, lenK: .6, topK: .7, up: .03, bend: .35, leafN: 2, cards: 4, leafS: 1.15, puff: 1.2, bark: 0x4a3830, crown: .62, sway: .3 },
  orchard: { h: 2.9, r: .09, sp: 8, base: .3, nBranch: 6, nSub: 3, spread: 1, topTilt: .6, lenK: .55, topK: .75, up: .04, bend: .35, leafN: 2, cards: 4, leafS: .8, puff: 1.1, bark: 0x5a4a3c, crown: .6, sway: .15 },
  birch: { h: 13, r: .16, sp: 9, base: .4, nBranch: 9, nSub: 3, spread: .75, topTilt: .4, lenK: .34, topK: .6, up: -.02, leafN: 2, cards: 3, leafS: 1.5, bark: 0xbfbbae, barkF: 8, crown: .66 },
};
function treeLOD(kind, sp, seed, lod, extra) {
  const k = Object.assign({}, TKIND[kind], { sp, lod }, extra);
  if (lod === 1) { k.nSub = max(2, k.nSub - 1); k.cards = max(2, k.cards - 1); k.leafS *= 1.35; k.nBranch = ceil(k.nBranch * .8); }
  if (lod === 2) { k.nSub = 2; k.cards = 1; k.leafN = min(k.leafN, 2); k.leafS *= 2.1; k.nBranch = ceil(k.nBranch * .5); }
  return makeTree(k, seed);
}

// A shrub: a mound of cards
function makeShrub(sp, seed, w, h) {
  const m = meshBegin(), r = RNG(seed * 31 + 7), T = TREE; mIdent(B.M); B.vis = 0;
  T.o = Object.assign({}, TDEF, { sp, puff: 1, flat: .2 }); T.rnd = r; T.cx = 0; T.cy = h * .2; T.cz = 0; T.cr = w; B.windH = h * 3; B.windAmp = .1;
  for (let i = 0; i < 46; i++) { const a = r() * TAU, u = r(), rr = sqrt(u) * w * .86, y = h * (.16 + .84 * sqrt(1 - u) * (.72 + .28 * r())); leafCluster(cos(a) * rr, y, sin(a) * rr, 1, w * (sp === 10 ? .4 : .5)); }
  B.windH = 0; return meshEnd(m);
}

// Bonsai in its pot. Species: 0 pine, 1 juniper, 2 maple, 3 ginkgo, 4 azalea
function bonsaiMesh(sp, seed) {
  const m = meshBegin(), r = RNG(seed * 977 + 3), T = TREE; mIdent(B.M); B.vis = 0; B.ds = false; B.ao = 1; B.wind = 0;
  // pot
  const oval = seed % 3 === 0, pw = .26 + r() * .06, pd = oval ? pw * .7 : .17 + r() * .04, ph = .08 + r() * .03, glaze = [0x26384a, 0x5a3a2a, 0x3a4a3a, 0xd8cfbf, 0x6a2a22][seed % 5];
  mat(MAT.FLAT, 50, 3); col(glaze);
  if (oval) { PUSH(); SC(1, 1, pd / pw); lathe([[pw * .8, .02], [pw * .92, .03], [pw, ph], [pw * 1.04, ph + .012], [pw * .93, ph + .012], [pw * .9, ph - .02]], 16, 0, 0, 0); POP(); }
  else { boxB(-pw, .02, -pd, pw, ph, pd, 51); boxB(-pw - .012, ph, -pd - .012, pw + .012, ph + .014, pd + .012); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) boxB(sx * pw * .7 - .02, 0, sz * pd * .7 - .02, sx * pw * .7 + .02, .02, sz * pd * .7 + .02);
  mat(MAT.ROCK, TX.SOIL, 0); col(0x5a4a3a); PUSH(); SC(1, 1, pd / pw); cyl(0, ph - .03, 0, pw * (oval ? .92 : 1.25), pw * (oval ? .92 : 1.25), .012, 12); POP();
  B.vis = VIS.WINTER; mat(MAT.TEX, TX.WEAVE, 2); col(0xb89a6a); if (oval) { PUSH(); SC(1, 1, pd / pw); cyl(0, .015, 0, pw * 1.06, pw * 1.08, ph + .03, 16, 0); POP(); } else boxB(-pw - .02, .015, -pd - .02, pw + .02, ph + .04, pd + .02, 51); B.vis = 0;
  // trunk: thick at the base, tapering through an S-curve
  const h = (.42 + r() * .2) * (sp === 3 ? 1.25 : 1), lean = (r() - .5) * .5, pts = [], nd = [], N = 9, ph0 = r() * TAU, br = .05 + r() * .02;
  for (let i = 0; i <= N; i++) { const u = i / N, sw = sp === 3 ? .03 : .11 + (sp === 1 ? .05 : 0); const x = sin(u * 5.2 + ph0) * sw * (1 - u * .5) + lean * u * h, z = cos(u * 4.1 + ph0 * 1.7) * sw * .7 * (1 - u * .4), y = ph - .02 + u * h;
    pts.push(x, y, z, br * pow(1 - u, 1.25) + .006); nd.push(x, y, z); }
  mat(MAT.TEX, TX.BARK); col(sp === 1 ? 0x8a6a52 : sp === 2 ? 0x8a8478 : 0x5a4636); B.uvs = 6; tube(pts, 8, true);
  if (sp === 1) { col(0xd8d2c4); tube([nd[18], nd[19], nd[20], .012, nd[18] - .1, nd[19] + .12, nd[20] + .05, .008, nd[18] - .13, nd[19] + .25, nd[20] + .02, .003], 5, true); } // jin: a bleached dead spur
  // roots flaring over the soil
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + r(); tube([nd[0] + cos(a) * .01, ph + .03, nd[2] + sin(a) * .01, br * .5, nd[0] + cos(a) * br * 1.6, ph - .005, nd[2] + sin(a) * br * 1.6, br * .22, nd[0] + cos(a) * br * 2.6, ph - .03, nd[2] + sin(a) * br * 2.6, br * .1], 5, false); }
  // branches, each ending in a pad of foliage
  T.o = Object.assign({}, TDEF, { sp, puff: sp === 2 || sp === 4 ? 1.3 : 1, flat: sp === 3 ? .1 : sp === 4 ? .3 : .85 }); T.rnd = r; T.cx = lean * h * .6; T.cz = 0; T.cy = ph + h * .6; T.cr = h * .7;
  const nb = sp === 3 ? 7 : 5 + (seed & 1), ls = sp === 0 ? .2 : sp === 3 ? .15 : .17;
  for (let k = 0; k < nb; k++) {
    const u = .3 + .62 * k / (nb - 1), i = min(floor(u * N), N - 1), bx = nd[i * 3], by = nd[i * 3 + 1], bz = nd[i * 3 + 2], a = k * 2.4 + ph0, L = h * (sp === 3 ? .22 : .62) * (1 - u * .62) * (.8 + .4 * r()), up = sp === 3 ? .7 : -.06 + .1 * r();
    const ex = bx + cos(a) * L, ey = by + L * up + .02, ez = bz + sin(a) * L * .8, mx = (bx + ex) / 2 + (r() - .5) * .04, my = (by + ey) / 2 + L * .14, mz = (bz + ez) / 2 + (r() - .5) * .04, rb = br * (1 - u) * .5 + .005;
    mat(MAT.TEX, TX.BARK); col(0x5a4636); B.uvs = 6; tube([bx, by, bz, rb, mx, my, mz, rb * .7, ex, ey, ez, rb * .35], 5, false); B.uvs = 1;
    leafCluster(ex, ey + .02, ez, sp === 3 ? 5 : 9, ls * (1 + (1 - u) * .5)); leafCluster(mx + (ex - bx) * .15, my + .02, mz + (ez - bz) * .15, 4, ls * .9);
  }
  leafCluster(nd[N * 3], nd[N * 3 + 1] + .03, nd[N * 3 + 2], sp === 3 ? 6 : 10, ls * 1.1);
  B.uvs = 1; B.ao = 1;
  return meshEnd(m);
}

let grassMesh;
function buildGrassMesh() {
  grassMesh = meshBegin(); mIdent(B.M); B.vis = 0; B.ds = true; mat(MAT.GRASS); const r = RNG(9);
  B.windH = .8; B.windAmp = .55;
  for (let i = 0; i < 24; i++) {
    const a = r() * TAU, d = sqrt(r()) * .3, x = cos(a) * d, z = sin(a) * d, h = (.2 + r() * .46) * (1 - d * .9), w = .004 + r() * .004, lx = (r() - .5) * .5, lz = (r() - .5) * .5, fa = r() * TAU, fx = cos(fa) * w, fz = sin(fa) * w, v = .4 + .2 * r();
    rgb(v, v, v);
    const P = u => [x + lx * u * u * h, u * h, z + lz * u * u * h];
    const p0 = P(0), p1 = P(.5), p2 = P(1), nx = -fz / w, nz = fx / w;
    const a0 = vtx(p0[0] - fx, p0[1], p0[2] - fz, nx, .3, nz, 0, 0), b0 = vtx(p0[0] + fx, p0[1], p0[2] + fz, nx, .3, nz, 1, 0), a1 = vtx(p1[0] - fx * .7, p1[1], p1[2] - fz * .7, nx, .3, nz, 0, .5), b1 = vtx(p1[0] + fx * .7, p1[1], p1[2] + fz * .7, nx, .3, nz, 1, .5), t = vtx(p2[0], p2[1], p2[2], nx, .3, nz, .5, 1);
    quad(a0, b0, b1, a1); tri(a1, b1, t);
  }
  B.windH = 0; B.ds = false; meshEnd(grassMesh);
}

// Fill a run of instances: position, turn, size and a tint
function instAt(i, x, y, z, yaw, s, r, g, b, ph) { const o = i * 24; mTRS(instData.subarray(o, o + 16), x, y, z, yaw, s); instData[o + 16] = r; instData[o + 17] = g; instData[o + 18] = b; instData[o + 19] = 1; instData[o + 20] = ph; }
function scatter(mesh, list, flags) { if (!list.length) return; const i0 = allocInst(list.length); list.forEach((t, k) => instAt(i0 + k, t[0], groundY(t[0], t[1]) + (t[5] || 0), t[1], t[2], t[3], t[4][0], t[4][1], t[4][2], t[0] * .7 + t[1])); addDraw(mesh, i0, list.length, flags); }

function buildPlants() {
  const r = RNG(2024), tint = () => { const v = .82 + r() * .36; return [v * (.94 + r() * .12), v, v * (.94 + r() * .12)]; };
  // forest: a jittered grid over the hills, thinning toward the low sun
  const kinds = [['broad', 6], ['broad', 11], ['broad', 9], ['conifer', 0], ['larch', 7], ['birch', 9]], protos = kinds.map(([k, sp], i) => [0, 1].map(v => [1, 2].map(lod => treeLOD(k, sp, i * 10 + v + 1, lod)))), lists = kinds.map(() => [0, 1].map(() => [[], []]));
  for (let gz = -250; gz < 330; gz += 6.2) for (let gx = -270; gx < 300; gx += 6.2) {
    const x = gx + r() * 5, z = gz + r() * 5, d = hypot(x - 8, z - 28); if (d > 285) continue;
    const f = forestAt(x, z); if (f < .25 + r() * .5 || hypot(x + 60, z - 14) < 25) continue; // (the pine grove keeps its floor, not the broadleaves)
    if (d > 150 && r() < (d - 150) / 260) continue;
    const n = fbm(x / 70 + 5, z / 70 + 2, 2), q = r(); let k = n > .56 ? 3 : q < .5 ? 0 : q < .68 ? 1 : q < .82 ? 2 : q < .9 ? 4 : 5; if (n > .5 && n <= .56 && q < .5) k = 3;
    lists[k][r() < .5 ? 0 : 1][d < 128 ? 0 : 1].push([x, z, r() * TAU, .6 + r() * r() * 1.1 + r() * .25, tint()]);
  }
  kinds.forEach((_, k) => [0, 1].forEach(v => { scatter(protos[k][v][0], lists[k][v][0], F_MAIN | F_PRE | F_SH1 | F_SH2 | F_REFL); scatter(protos[k][v][1], lists[k][v][1], F_MAIN | F_PRE | F_SH2 | F_REFL); }));
  // tall pines west of the lawn, which the low sun shines through
  const pines = [0, 1, 2].map(i => treeLOD('pine', 0, 40 + i, 0, { h: 24 + i * 2.6 }));
  const PINE = [[-47, 5], [-53, 13.5], [-45.5, 21], [-55, 25], [-48, 31.5], [-57, 37], [-49, 46], [-58.5, 54.5], [-66, 0], [-78.5, 2], [-24.5, 36.5], [-18.5, 41], [-41, -22], [-49, -12], [30.5, -27.5], [42.5, -19.5], [44, 2], [47, 16], [-12, -27], [7, -41], [55, 40], [10, 47]];
  [0, 1, 2].forEach(i => scatter(pines[i], PINE.filter((_, k) => k % 3 === i).map(p => [p[0], p[1], r() * TAU, .85 + r() * .3, tint()]), F_ALL));
  // garden trees
  const G = (kind, sp, seeds, pts, extra, sc = 1) => { const ms = seeds.map(s => treeLOD(kind, sp, s, 0, extra)); ms.forEach((m, i) => scatter(m, pts.filter((_, k) => k % ms.length === i).map(p => [p[0], p[1], r() * TAU, sc * (.85 + r() * .3), tint()]), F_ALL)); };
  G('maple', 2, [51, 52, 53], [[17.4, 9], [31.6, 8.4], [39.6, 10.8], [42.2, 18.5], [31, 22.6], [16.4, 26.2], [38.6, 31], [20.5, -5.5], [12.4, 12.6], [44.5, 27], [-33, -11.5]]);
  G('ginkgo', 3, [61, 62], [[43.5, 6.5], [15, 33.5], [-19.5, -12.5], [8.5, -34], [46, 36], [-19, 39.5]]);
  G('cherry', 5, [71, 72], [[-29, 12], [12.5, 25], [5, 35], [-12, 35.5], [23.5, -28.5], [6, -31.5], [-17.6, -11.5], [28, -24]]);
  G('larch', 7, [81, 82], [[37.2, -18.5], [31, -22.5], [41.5, -9.5], [28, -27.5], [-36, -14]], {}, .75);
  G('birch', 9, [91, 92], [[-47, 34], [-33.5, -12], [48, 9], [52, 24], [-5.5, 44], [18, 44.5], [-26, 44]], {}, .8);
  // the dwarf orchard: apples, figs and persimmons
  const orch = [0xc8281c, 0x5a2a5e, 0xe8761a].map((f, i) => treeLOD('orchard', 8, 100 + i, 0, { fruit: f })), ol = [[], [], []];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) ol[(i + j * 2) % 3].push([-43.5 + i * 5, 15.5 + j * 5, r() * TAU, .9 + r() * .2, tint()]);
  orch.forEach((m, i) => scatter(m, ol[i], F_ALL));
  // azaleas and evergreen shrubs: by the porch, along the terrace walls, around the tea house
  const az = [makeShrub(4, 1, .75, .7), makeShrub(4, 2, .9, .8), makeShrub(10, 3, .7, .75)], sl = [[], [], []];
  const S = (x, z, k) => sl[k ?? floor(r() * 2)].push([x, z, r() * TAU, .8 + r() * .5, tint()]);
  for (let x = -7.6; x <= 7.7; x += 1.25) if (abs(x) > 1.9) S(x, 1.75 + r() * .15);
  for (let z = -9.8; z < -1.6; z += 1.3) { S(11.2, z); S(-8.7, z, 2); }
  for (let x = 17; x < 44; x += 1.9 + r()) { if (SD.granite(x, W1(x)) < -1.2 && SD.stream(x, W1(x)) > 2.4) S(x, W1(x) - .75 - r() * .3); if (SD.granite(x, W2(x)) < -1.2 && SD.stream(x, W2(x)) > 2.4 && r() < .7) S(x, W2(x) - .8, r() < .5 ? 2 : 0); }
  for (const p of [[11.4, -22.6], [10.9, -24.4], [20.9, -22], [21.2, -24.6], [21.2, -27.4], [10.9, -27.6], [14, -21.3], [18.6, -21.2], [-20.4, -.3], [-31.8, 0], [-32, -3], [-20, -6.5], [-20.2, -3.4], [29.4, -9.8], [32.9, -13.9], [7.6, 21.9], [10.4, 19.2], [-14, 4.6]]) S(p[0], p[1]);
  az.forEach((m, i) => scatter(m, sl[i], F_ALL));
  // tall grass in the meadow, reeds at the shore
  const gl = [];
  for (let gz = -48; gz < 112; gz += .62) for (let gx = -72; gx < 80; gx += .62) {
    const x = gx + r() * .62, z = gz + r() * .62; if (hypot(x - 8, z - 30) > 80) continue;
    const dl = SD.lake(x, z); if (dl > -.2) continue;
    if (SD.lawn(x, z) > -.5 || SD.cobble(x, z) > -.3 || SD.granite(x, z) > -.3 || SD.gravel(x, z) > -.4 || SD.raked(x, z) > -.3 || SD.soil(x, z) > -.2 || SD.house(x, z) > -.9) continue;
    const ds = SD.stream(x, z); if (ds < 1.6) continue;
    const f = forestAt(x, z); if (f > .55 && r() < .8) continue;
    if (abs(x - HATCH.x) < 2.4 && abs(z - HATCH.z) < 1.9) continue;
    const garden = x > 14.5 && x < 46 && z > -2 && z < 36, reed = dl > -2.2, bank = ds < 2.7; if (garden && !bank && r() < .9) continue; if (bank && r() < .45) continue;
    if (!bank && fbm(x / 9, z / 9, 2) < (reed ? .46 : .38) + r() * .2) continue;
    const v = .8 + r() * .5; gl.push([x, z, r() * TAU, reed ? 1.6 + r() * 1 : bank ? .9 + r() * .6 : garden ? .7 + r() * .3 : .8 + r() * .7, [v * (.9 + r() * .3), v, v * .9]]);
  }
  buildGrassMesh(); scatter(grassMesh, gl, F_MAIN);
}
