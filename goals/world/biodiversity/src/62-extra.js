// Water, glass, and the small things in the air. The water and glass are meshes drawn after everything solid; the snow, petals,
// mist and spray are quads the vertex shader places from the clock, so the frame loop only fills a small table of emitters.
const NEM = 32, emF = new Float32Array(NEM * 20), emN = new Uint16Array(NEM), X = { sum: 0, bed: null, towers: [], koi: [], jump: null, risers: [] };
function em(i, n, x, y, z, amount, vx, vy, vz, spread, life, grav, size, grow, r, g, b, kind, e0 = 0, e1 = 0, e2 = 0, e3 = 0) {
  const o = i * 20, f = emF; emN[i] = amount > .004 ? n : 0;
  f[o] = x; f[o + 1] = y; f[o + 2] = z; f[o + 3] = amount; f[o + 4] = vx; f[o + 5] = vy; f[o + 6] = vz; f[o + 7] = spread; f[o + 8] = life; f[o + 9] = grav; f[o + 10] = size; f[o + 11] = grow;
  f[o + 12] = r; f[o + 13] = g; f[o + 14] = b; f[o + 15] = kind; f[o + 16] = e0; f[o + 17] = e1; f[o + 18] = e2; f[o + 19] = e3;
}
const POOL = [31, -12];
// each runnel, from a tower's basin to the pool, in short pieces that follow the ground
function runnels(fn) {
  for (const tw of TOWERS) {
    const c = cos(tw[2]), n = sin(tw[2]), o = 1.52 * TOWER_S, ax = tw[0] + c * o, az = tw[1] - n * o, d = hypot(POOL[0] - tw[0], POOL[1] - tw[1]) - o - 2.3, N = ceil(d / .5);
    for (let i = 0; i < N; i++) { const u0 = i / N * d, u1 = (i + 1) / N * d, x0 = ax + c * u0, z0 = az - n * u0, x1 = ax + c * u1, z1 = az - n * u1; fn(x0, groundY(x0, z0), z0, x1, groundY(x1, z1), z1, n, c, u0); }
  }
}
function buildWater() {
  for (const tw of TOWERS) tw[2] = atan2(tw[1] - POOL[1], POOL[0] - tw[0]); // each tower's spout faces the pool it feeds
  B.vis = 0; B.ao = 1; B.wind = 0; B.ds = false; B.uvs = 1;
  // solid parts: the runnels' stone curbs with a lit strip under their lips, and footprints for the holiday snow
  let m = meshBegin(); mIdent(B.M);
  runnels((x0, y0, z0, x1, y1, z1, px, pz) => {
    for (const s of [-1, 1]) {
      const a = .1 * s, b = .24 * s, h = .09;
      stone(120);
      Q(x0 + px * a, y0 + h, z0 + pz * a, x1 + px * a, y1 + h, z1 + pz * a, x1 + px * b, y1 + h, z1 + pz * b, x0 + px * b, y0 + h, z0 + pz * b, 0, 1, 0);
      Q(x0 + px * b, y0 + h, z0 + pz * b, x1 + px * b, y1 + h, z1 + pz * b, x1 + px * b, y1 - .15, z1 + pz * b, x0 + px * b, y0 - .15, z0 + pz * b, px * s, 0, pz * s);
      Q(x0 + px * a, y0 + h, z0 + pz * a, x1 + px * a, y1 + h, z1 + pz * a, x1 + px * a, y1 - .1, z1 + pz * a, x0 + px * a, y0 - .1, z0 + pz * a, -px * s, 0, -pz * s);
      mat(MAT.EMIT, 7); col(0x5cc4ff); const e = .095 * s;
      Q(x0 + px * e, y0 + .058, z0 + pz * e, x1 + px * e, y1 + .058, z1 + pz * e, x1 + px * e, y1 + .078, z1 + pz * e, x0 + px * e, y0 + .078, z0 + pz * e, -px * s, 0, -pz * s);
    }
    mat(MAT.TEX, TX.COBBLE, 2); col(0x6a6a68); Q(x0 - px * .1, y0 - .02, z0 - pz * .1, x1 - px * .1, y1 - .02, z1 - pz * .1, x1 + px * .1, y1 - .02, z1 + pz * .1, x0 + px * .1, y0 - .02, z0 + pz * .1, 0, 1, 0);
  });
  B.vis = VIS.HOLIDAY; mat(MAT.FLAT, 230, 2); col(0x93a0bb);
  for (const [w, off] of [[WALKS[0][0], 0], [WALKS[1][0], .3], [WALKS[2][0], -.2]]) {
    let acc = 0, k = 0;
    for (let i = 0; i < w.length - 1; i++) { const a = w[i], b = w[i + 1], l = hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
      for (; acc < l; acc += .68, k++) { const s = k & 1 ? 1 : -1, x = a[0] + tx * acc - tz * (s * .16 + off), z = a[1] + tz * acc + tx * (s * .16 + off);
        PUSH(); TR(x, groundY(x, z) + .014, z); RY(atan2(-tz, tx) + s * .12); SC(1, 1, .42); cyl(.05, 0, 0, .1, .1, .003, 9); cyl(-.11, 0, 0, .062, .062, .003, 8); POP(); }
      acc -= l; }
  }
  B.vis = 0; meshEnd(m); addDraw(m, 0, 1, F_MAIN | F_PRE);
  // the water itself
  m = meshBegin(); mIdent(B.M);
  mat(MAT.WATER, 0); rgb(0, 0, 0); B.ao = 1;
  { const c = vtx(LAKE.x, LAKE.y, LAKE.z, 0, 1, 0, 0, 0), N = 48; let p = 0;
    for (let i = 0; i <= N; i++) { const a = i / N * TAU, v = vtx(LAKE.x + cos(a) * LAKE.rx * 1.14, LAKE.y, LAKE.z + sin(a) * LAKE.rz * 1.14, 0, 1, 0, 0, 0); if (i) tri(c, p, v); p = v; } }
  // the stream: a ribbon along its course, resting a little above its bed; where the bed drops, the water is marked white
  { const P = []; let acc = 0;
    for (let i = 0; i < STREAM.length - 1; i++) { const a = STREAM[i], b = STREAM[i + 1], l = hypot(b[0] - a[0], b[1] - a[1]), n = ceil(l / .3);
      for (let j = 0; j < n; j++) { const f = j / n; P.push([mix(a[0], b[0], f), mix(a[1], b[1], f), acc + l * f, 0, 0]); } acc += l; }
    P.push([STREAM[STREAM.length - 1][0], STREAM[STREAM.length - 1][1], acc, 0, 0]);
    for (const p of P) p[3] = max(groundY(p[0], p[1]) + .3, LAKE.y + .012);
    for (let i = 0; i < P.length; i++) { const a = P[max(i - 1, 0)], b = P[min(i + 1, P.length - 1)]; P[i][4] = clamp((a[3] - b[3]) / (b[2] - a[2]) * 1.8, 0, 1); }
    for (let i = 1; i < P.length; i++) P[i][4] = max(P[i][4], P[i - 1][4] * .84);
    mat(MAT.WATER, 1); let prev = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], a = P[max(i - 1, 0)], b = P[min(i + 1, P.length - 1)], l = hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, hw = streamHalf(p[2]) + .8;
      rgb(p[4], max(sstep(-.8, .5, SD.lake(p[0], p[1])), sstep(3.1, 2.3, hypot(p[0] - POOL[0], p[1] - POOL[1]))), tx * .5 + .5); B.ao = tz * .5 + .5; const base = nv; // (green: where it has run out into the lake and is drawn no more)
      for (let k = 0; k < 5; k++) { const u = k / 2 - 1; vtx(p[0] - tz * u * hw, p[3] - abs(u) * .03, p[1] + tx * u * hw, 0, 1, 0, u, p[2]); }
      if (i) for (let k = 0; k < 4; k++) quad(prev + k, base + k, base + k + 1, prev + k + 1);
      prev = base;
    }
    X.fallY = [9.4, 21.3].map(z => { let b = P[0]; for (const p of P) if (abs(p[1] - z) < abs(b[1] - z)) b = p; return [b[0], b[3] - .3, b[1]]; });
  }
  // the pool the towers feed, where the stream rises
  { mat(MAT.WATER, 3); rgb(0, 0, 0); B.ao = 1; const y = groundY(POOL[0], POOL[1]) + .55, c = vtx(POOL[0], y, POOL[1], 0, 1, 0, 0, 0); let p = 0;
    for (let i = 0; i <= 20; i++) { const a = i / 20 * TAU, v = vtx(POOL[0] + cos(a) * 3.3, y, POOL[1] + sin(a) * 3.3, 0, 1, 0, 0, 0); if (i) tri(c, p, v); p = v; } }
  mat(MAT.WATER, 2);
  runnels((x0, y0, z0, x1, y1, z1, px, pz, u) => { Q(x0 - px * .1, y0 + .04, z0 - pz * .1, x0 + px * .1, y0 + .04, z0 + pz * .1, x1 + px * .1, y1 + .04, z1 + pz * .1, x1 - px * .1, y1 + .04, z1 - pz * .1, 0, 1, 0, 0, u); });
  meshEnd(m); addDraw(m, 0, 1, F_TRANS);
  proto('koi', () => { mat(MAT.FLAT, 60, 1); col(0xe8651a); sph(0, 0, 0, .17, .05, .045, 10, 6); col(0xf4f0e6); sph(.06, .014, 0, .085, .045, .04, 8, 5); col(0xe8651a); B.ds = true;
    T3(-.14, 0, 0, -.28, .06, 0, -.28, -.06, 0, 0, 0, 1); T3(0, .04, 0, -.07, .1, 0, .05, .045, 0, 0, 0, 1); B.ds = false; });
}
// the pieces that move: koi, the sprinkler's risers
function buildExtraDyn() {
  for (let i = 0; i < 9; i++) X.koi.push({ d: dyn(PROTO.koi, F_MAIN), ph: i * 2.4, pool: i > 5 });
  X.jump = dyn(PROTO.koi, F_MAIN | F_REFL);
  X.bed = OBJS.filter(o => o.kind === 'garden bed')[1]; X.towers = OBJS.filter(o => o.kind === 'water tower');
  for (let i = 0; i < 3; i++) X.risers.push(dyn(PROTO.sprk, F_MAIN | F_SH0));
  X.poolY = groundY(POOL[0], POOL[1]) + .55; X.cascY = groundY(33.6, 39.6) + .45;
}

function initExtraPipes(plScene, vbl) {
  const m = R.mod.scene, blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
  const ds = { format: 'depth32float', depthCompare: 'greater', depthWriteEnabled: false }, ms = { count: R.msaa }, tg = [{ format: 'rgba16float', blend }];
  R.pTrans = device.createRenderPipeline({ layout: plScene, vertex: { module: m, entryPoint: 'vs', buffers: vbl }, fragment: { module: m, entryPoint: 'fsTrans', targets: tg }, primitive: { cullMode: 'none' }, depthStencil: ds, multisample: ms });
  R.bglEm = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: {} }] });
  R.emBuf = device.createBuffer({ size: emF.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  R.bgEm = device.createBindGroup({ layout: R.bglEm, entries: [{ binding: 0, resource: { buffer: R.emBuf } }] });
  R.pPart = device.createRenderPipeline({ layout: device.createPipelineLayout({ bindGroupLayouts: [R.bglScene, R.bglPass, R.bglEm] }), vertex: { module: m, entryPoint: 'vsPart' }, fragment: { module: m, entryPoint: 'fsPart', targets: tg }, depthStencil: ds, multisample: ms });
}
function updateExtra(q) { q.writeBuffer(R.emBuf, 0, emF); }
function drawExtra(p) {
  p.setPipeline(R.pTrans); drawList(p, LISTS.trans.S); drawList(p, LISTS.trans.D);
  p.setPipeline(R.pPart); p.setBindGroup(2, R.bgEm);
  for (let i = 0; i < NEM; i++) if (emN[i] || R.warm) { p.draw(6, emN[i] || 1, 0, i << 13); R.draws++; }
}

const KOI_T = 11, XS = new Float64Array(3); // summer's sprinklers easing in; what the fixed emitters were last set for; a frame count
function animateExtra(t, dt) {
  const E = Ecur, nk = S.nightK, se = S.holiday ? 3 : S.season, ly = LAKE.y;
  XS[0] += ((se === 1 ? 1 : 0) - XS[0]) * (dt ? 1 - exp(-dt * 1.8) : 1);
  const sum = XS[0], spring = E[E_.petals], snow = E[E_.snow];
  // a koi breaks the surface now and then, near the dock
  const kk = floor(t / KOI_T), age = t - kk * KOI_T - 4, kx = 30.5 + (kk * 7.3) % 8, kz = 58.5 + (kk * 4.7) % 7, ka = kk * 2.4, live = 1 - sstep(.5, 1, E[E_.ice]);
  GF[G_.koi] = kx; GF[G_.koi + 1] = kz; GF[G_.koi + 2] = live > .5 ? age : -1; GF[G_.koi + 3] = E[E_.leaves] - E[E_.petals];
  { const m = X.jump.m, u = (age + .55) / .55; // out of the water at -0.55 s, back in at 0
    if (u > 0 && u < 1 && live > .5) { mTRS(m, kx + cos(ka) * (u - 1) * .7, ly - .05 + sin(u * PI) * .42, kz - sin(ka) * (u - 1) * .7, ka, 1.5); mRZ(m, (.5 - u) * 2.2); mRX(m, .5); X.jump.t[3] = 1; } else X.jump.t[3] = -1; }
  for (let i = 0; i < X.koi.length; i++) { const k = X.koi[i], m = k.d.m, a = t * (.16 + i * .013) + k.ph, r = k.pool ? 1.1 + .5 * sin(k.ph) : 2.2 + (i % 3) * 1.3, cx = k.pool ? POOL[0] : 31 + (i % 2) * 5, cz = k.pool ? POOL[1] : 60 + (i % 3) * 2.5;
    const x = cx + cos(a) * r * (1 + .25 * sin(a * 2.3)), z = cz + sin(a * 1.13) * r, dx = -sin(a) * r, dz = cos(a * 1.13) * r * 1.13;
    mTRS(m, x, (k.pool ? X.poolY : ly) - .16, z, atan2(-dz, dx), .9 + (i % 3) * .25); mRY(m, sin(t * 3 + i) * .18); }
  // Emitters that stay put are set again only when the season, the hour or the layout changes, and otherwise every eighth frame
  const key = E[E_.snowfall] + spring * 3 + E[E_.leaves] * 7 + snow * 11 + E[E_.ice] * 13 + E[E_.spirit] * 17 + nk * 19 + sum * 23;
  XS[2] = (XS[2] + 1) % 8; const slow = S.edit || R.warm || key !== XS[1] || XS[2] === 0; XS[1] = key;
  if (slow) {
  // the sprinkler's risers stand along one bed
  const bed = X.bed, bc = cos(bed.yaw), bn = sin(bed.yaw), bs = bed.s;
  for (let j = 0; j < 3; j++) { const lx = (j - 1) * 1.55 * bs, lz = .95 * bs, x = bed.x + lx * bc + lz * bn, z = bed.z - lx * bn + lz * bc, y = groundY(x, z); mTRS(X.risers[j].m, x, y, z, 0, 1);
    em(4 + j, 300, x, y + .55, z, sum * .55 * (1 - .6 * nk), 2.3, 3.6, 0, .28, 1.2, 9.8, .028, .6, .85, .92, 1, 0, j & 1 ? -1.9 : 1.9, 0, .03, .12); }
  // weather
  em(0, 7000, 0, 0, 0, E[E_.snowfall], .35, -1.15, .2, .3, 34, 18, .021, 0, .92, .95, 1, 1);
  em(1, 700, 0, 0, 0, spring * .95, .5, -.5, .3, .55, 30, 14, .03, 2.2, .62, .4, .46, 2, 1.05, 1.35, 1.25);
  em(2, 260, 0, 0, 0, E[E_.leaves], .75, -.75, .4, .7, 26, 12, .06, 2.6, .26, .09, .02, 2, 1.5, 2.2, 1);
  }
  // the bots
  { const b = DYN.heron.b.tip; em(3, 200, b[0], b[1], b[2], b[3] * .42, b[4] * 1.5, b[5] * 1.5 - .1, b[6] * 1.5, .32, 1.5, .55, .05, 5, .7, .86, 1, 0, 0, .09 * nk, .02, .5); }
  { const b = DYN.drone.b.tip; em(13, 3, b[0], b[1], b[2], b[3], 0, 0, 0, 0, .5, 9.8, .013, 0, .8, .92, 1, 0, 0, .04 * nk); }
  { const p = DYN.pod; em(14, 60, p.x, p.y - .15 * p.s, p.z, p.b.k > .5 ? .9 : 0, 0, -.3, 0, .14, .42, 7, .011, 0, .95, .6, .18, 0, 0, .03 + .05 * nk, .14 * p.s); }
  { const p = DYN.plow, c = cos(p.yaw), n = sin(p.yaw); em(15, 120, p.x + c * .1, p.y + .03, p.z - n * .1, snow > .5 && p.b.k > .5 ? .75 : 0, n * 1.3, 1.25, c * 1.3, .4, .6, 6.5, .03, 1.6, .95, .97, 1, 0, 0, 0, .06, .1); }
  if (slow) {
  // the towers breathe out a little vapor, more on spring's misty mornings; a thread of drops falls from each spout
  for (let j = 0; j < 3; j++) { const o = X.towers[j], c = cos(o.yaw), n = sin(o.yaw), s = o.s;
    em(7 + j, 130, o.x, o.y + 3.25 * s, o.z, (.026 + .06 * spring) * (1 - .5 * nk), 0, .3, 0, .09, 5.5, -.01, .11 * s, 4.5, .62, .64, .68, 0, 0, 0, .3, .7);
    em(19 + j, 10, o.x + c * .97 * s, o.y + .68 * s, o.z - n * .97 * s, 1 - sstep(.5, 1, E[E_.ice]), c * .2, 0, -n * .2, .02, .26, 9.8, .014, 0, .8, .92, 1, 0); }
  // chimney smoke in the cold
  em(10, 70, -4.8, 9.75, -6.75, snow * .34, .1, .85, .05, .12, 7.5, -.03, .34, 4.5, .6, .6, .63, 0, 0, 0, .25, 1.1);
  // spray where the stream drops over the terrace walls and down the cascade
  const flow = 1 - .6 * sstep(.5, 1, E[E_.ice]);
  for (let j = 0; j < 2; j++) { const f = X.fallY[j]; em(11 + j, 300, f[0], f[1] + .12, f[2] + .35, .1 * flow, 0, .8, .2, .5, .7, 3.5, .02, 1.8, .9, .94, 1, 0, 0, 0, .9, .3); }
  em(23, 420, 33.6, X.cascY, 39.6, .08 * flow, 0, .6, .15, .45, .8, 3, .02, 1.8, .9, .94, 1, 0, 0, 0, 9, .3);
  em(17, 14, 31, ly, 57, sum * (1 - nk), 0, 0, 0, 0, 0, 0, .034, 0, .08, .45, .5, 3, 0, 0, 16);
  // mist on the lake on spring mornings; at Christmas, the fog of the spirit Yet to Come at the lake's far end
  em(22, 70, 40, ly + .7, 66, spring * .1 * (1 - .5 * nk), .05, 0, .02, .05, 18, 0, 4.2, .5, .92, .94, 1, 0, 0, 0, 36, .2);
  em(18, 80, 57, ly + 1.3, 91, E[E_.spirit] * .2, .05, 0, .03, .08, 16, 0, 3.4, .6, .5, .56, .72, 0, 0, 0, 20, .3);
  }
  em(16, 70, kx, ly + .03, kz, live > .5 && age > -.05 && age < .45 ? 1 : 0, 0, 1.7, 0, .95, .55, 8, .022, .6, .85, .93, 1, 0, 0, 0, .14);
  const sp = E[E_.spirit];
  if (sp > .01) {
    pushLight(22, 2.6, 16, 13, .8 * sp, .86 * sp, 1.05 * sp, 1.3 * sp); pushLight(36, 1.6, 9, 12, .7 * sp, .76 * sp, .95 * sp, 1.1 * sp); pushLight(35, 0, 25, 11, .5 * sp, .56 * sp, .7 * sp, .9 * sp); // Past: silver over the old bonsai
    pushLight(16, 3.2, -20.5, 13, 3 * sp, 2 * sp, .7 * sp, 1.1 * sp);                                                       // Present: gold at the back house
    pushLight(56, ly + 1.5, 88, 15, .1 * sp, .14 * sp, .26 * sp, 1.2 * sp);                                                 // Yet to Come: a dim cold light in the fog
  }
}
