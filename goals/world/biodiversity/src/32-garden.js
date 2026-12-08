// The garden's stonework and woodwork, the underground bay, and the things that can be moved and resized.
const OBJS = [], F_TRANS = 64;
// A movable thing: a mesh drawn with its own transform. `on` stands it on another (a bonsai on its pedestal).
function addObj(kind, mesh, x, z, o = {}) {
  const inst = allocInst(), ob = { kind, mesh, x, z, y: 0, yaw: o.yaw || 0, s: o.s || 1, dy: o.dy || 0, inst, m: instData.subarray(inst * 24, inst * 24 + 16), tint: instData.subarray(inst * 24 + 16, inst * 24 + 24),
    on: o.on || null, light: o.light || null, glass: o.glass || null, hm: null, hov: 0, bot: null, ox: 0, oz: 0, fixed: !!o.fixed, top: o.top ?? mesh.top };
  ob.tint[4] = (OBJS.length * 7.31) % 6.28;
  addDraw(mesh, inst, 1, o.flags ?? F_NEAR);
  if (o.glass) addDraw(o.glass, inst, 1, F_TRANS);
  OBJS.push(ob); placeObj(ob); return ob;
}
function placeObj(ob) {
  if (ob.on) { ob.x = ob.on.x; ob.z = ob.on.z; ob.y = ob.on.y + ob.on.top * ob.on.s; } else ob.y = groundY(ob.x, ob.z) + ob.dy * ob.s;
  mTRS(ob.m, ob.x, ob.y, ob.z, ob.yaw, ob.s);
}
let handleMesh, handle0 = 0;
function buildHandle() { // the brass scale handle that floats over each movable thing
  handleMesh = meshBegin(); mIdent(B.M); B.vis = VIS.EDIT; B.ao = 1;
  mat(MAT.METAL, 0); col(0x808080); lathe([[.0, -.13], [.09, 0], [.0, .13]], 4, 0, 0, 0);
  mat(MAT.EMIT, 10); col(0xffd27a); PUSH(); RX(PI / 2); lathe([[.15, -.012], [.175, 0], [.15, .012], [.135, 0], [.15, -.012]], 20, 0, 0, 0); POP();
  B.vis = 0; meshEnd(handleMesh);
}
function finishObjs() {
  const list = OBJS.filter(o => !o.fixed); handle0 = allocInst(list.length);
  list.forEach((o, i) => { o.hm = instData.subarray((handle0 + i) * 24, (handle0 + i) * 24 + 24); });
  addDraw(handleMesh, handle0, list.length, F_MAIN);
}

const stone = (bias = 60) => { mat(MAT.ROCK, TX.STONE, bias); col(0x8d877c); }, rock = (bias = 0) => { mat(MAT.ROCK, TX.ROCK, bias); col(0x868178); };
const W1 = x => 10 + 1.5 * sin(x * .15), W2 = x => 22 + 1.5 * sin(x * .13 + 1);

function buildHardscape() {
  B.vis = 0; B.ao = 1; B.wind = 0; B.ds = false; mIdent(B.M);
  const rnd = RNG(77);
  // dry-stacked terrace walls, with granite steps where a path comes through and a gap for the stream
  [[W1, 0], [W2, -.8]].forEach(([wf, top]) => {
    let gap = null;
    for (let x = 16.4; x < 45; x += .82) {
      const z = wf(x), path = SD.granite(x, z) > -.35, strm = SD.stream(x, z) < 1.7;
      if (path) { gap = gap || [x, x]; gap[1] = x; }
      if ((!path || x + .82 >= 45) && gap) {
        const xc = (gap[0] + gap[1]) / 2, zc = wf(xc); mat(MAT.TEX, TX.GRANITE); col(0xcfcbc2);
        for (let i = 0; i < 4; i++) boxB(xc - 1.15, top - 1.2, zc - .62 + i * .32, xc + 1.15, top - (i + .5) * .2 + .08, zc - .3 + i * .32);
        stone(90); for (const s of [-1, 1]) boxB(xc + s * 1.15 - .2, top - 1.2, zc - .7, xc + s * 1.15 + .2, top + .3, zc + .75);
        gap = null;
      }
      if (path || strm) continue;
      const tilt = atan(wf(x + .4) - wf(x - .4)) / .8 * .8;
      PUSH(); TR(x, 0, z); RY(-tilt); stone(40 + rnd() * 40);
      const h = .26 + rnd() * .12; boxB(-.43, top - 1.25, -.24 - rnd() * .05, .43, top + h - .1, .26); stone(0); boxB(-.46, top + h - .1, -.3, .46, top + h, .3 + rnd() * .04); POP();
    }
  });
  // stream: lips of flat stone where it drops over the walls, river rock along the banks, stepping stones
  for (let k = 0; k < STREAM.length - 1; k++) { // river rock lining both banks at the waterline, a stone standing in the current here and there
    const a = STREAM[k], b = STREAM[k + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = hypot(dx, dz) || 1, n = ceil(l / .42);
    for (let j = 0; j < n; j++) { const f = (j + rnd() * .6) / n, cx = mix(a[0], b[0], f), cz = mix(a[1], b[1], f); SD.stream(cx, cz); const hw = streamHalf(polyT[0]);
      for (const sd of [-1, 1]) { if (rnd() < mix(.5, .04, sstep(.38, .62, fbm(cx / 1.9 + sd * 7, cz / 1.9, 2)))) continue; const big = rnd() < .08, off = hw * .35 + .62 + rnd() * (big ? .8 : .55), x = cx - dz / l * sd * off, z = cz + dx / l * sd * off, r = big ? .24 + rnd() * .24 : .05 + rnd() * rnd() * .26;
        if (SD.granite(x, z) > -.3 || SD.lake(x, z) > 0) continue;
        rock(rnd() < .45 ? 10 : 80); col([0x8c877e, 0x9a9488, 0x7a7771, 0xa8a297][floor(rnd() * 4)]); blob(x, groundY(x, z) + r * .12, z, r, r * (.5 + rnd() * .3), r * (.7 + rnd() * .5), rnd() * 99, .25, big ? 9 : 7, big ? 6 : 5); }
      if (rnd() < .09 && SD.lake(cx, cz) < -1 && SD.granite(cx, cz) < -1.2) { const r = .22 + rnd() * .16, x = cx + (rnd() - .5) * hw * .7, z = cz + (rnd() - .5) * hw * .7; rock(140); blob(x, groundY(x, z) + .3, z, r, r * .9, r * .8, rnd() * 99, .2, 9, 6); } }
  }
  for (let i = 0; i < 5; i++) { const x = 25.1 + i * .78, z = 3.25 - i * .08 + (i & 1) * .12; rock(120); blob(x, groundY(x, z) + .32 + (SD.stream(x, z) < .6 ? .12 : 0), z, .36, .12, .3, i * 5.1, .12, 10, 6); }
  // mossy boulders about the terraces, raked beds, lawn's edge and shore
  const B0 = [[23.4, 16.6, .7], [22, 18.8, .45], [21.8, 15.9, .3], [36, 4.8, .8], [37.6, 5.3, .4], [35, 27, .9], [36.8, 28.2, .5], [34, 28.4, .35], [18.6, -3.4, .6], [18.2, -1.9, .3],
    [17, 11.5, .9], [43, 13, 1.1], [44.5, 24, 1.3], [40.5, 33, .8], [18, 30, 1], [15.5, 38, 1.2], [-20, 34, 1.1], [-19.4, 2.4, .7], [14, 24.5, .5], [30.5, 37.2, .8], [34.6, 39.5, .9], [31.6, 41, .6], [37.8, 43.8, .8],
    [20, 48, 1.3], [30, 50.5, .9], [47, 47.5, 1.4], [62, 55, 1.6], [70, 78, 1.8], [24, -9, .8], [35.5, -15, .7], [28, -18.5, 1], [39.5, -8, .9], [8, -18, .8], [-14, -14, .9], [46, 2, 1.2], [50, 30, 1.5], [-42, 20, 1.2], [-8, 38, 1], [4, 42, 1.2], [56, 98, 1.6], [22, 86, 1.5]];
  for (const b of B0) { rock(0); blob(b[0], groundY(b[0], b[1]) + b[2] * .25, b[1], b[2], b[2] * (.55 + rnd() * .25), b[2] * (.75 + rnd() * .4), rnd() * 99, .3, 13, 9); }
  // a rim of set stones around each raked bed
  for (const q of RAKED) { const n = round((q[2] + q[3]) * PI / .23); for (let i = 0; i < n; i++) { const a = i / n * TAU + rnd() * .05, x = q[0] + cos(a) * (q[2] + .06), z = q[1] + sin(a) * (q[3] + .06), r = .085 + rnd() * .055;
    rock(170); blob(x, groundY(x, z) + r * .25, z, r, r * .55, r * (.8 + rnd() * .3), rnd() * 99, .22, 7, 5); } }
  // foreground pebbles along the paths and gravel
  for (let i = 0; i < 260; i++) { const x = -30 + rnd() * 76, z = -22 + rnd() * 74; if (abs(SD.granite(x, z)) > .35 && abs(SD.cobble(x, z)) > .3 && abs(SD.raked(x, z)) > .3 && abs(SD.stream(x, z) - 1.3) > .5) continue; if (SD.house(x, z) > -.3) continue;
    const r = .03 + rnd() * .07; rock(200); blob(x, groundY(x, z) + r * .3, z, r, r * .6, r * .8, i, .2, 6, 4); }

  // arched footbridge
  { const ax = 26.7, az = 13.8, bx = 32.3, bz = 15.2, L = hypot(bx - ax, bz - az), y0 = -.82, N = 12, yy = u => y0 + .12 + .62 * sin(u * PI);
    PUSH(); TR(ax, 0, az); RY(atan2(-(bz - az), bx - ax));
    for (let i = 0; i < N; i++) { const u0 = i / N, u1 = (i + 1) / N, x0 = L * u0, x1 = L * u1;
      slab([x0, yy(u0), .78], [x1, yy(u1), .78], [x1, yy(u1), -.78], [x0, yy(u0), -.78], .07, () => { mat(MAT.TEX, TX.PLANK, 1); col(0x8c5a38, 1); }, 0x6a4028);
      mat(MAT.TEX, TX.PLANK, 1); col(0x6a4028); for (const s of [-1, 1]) Q(x0, yy(u0) - .07, s * .7, x1, yy(u1) - .07, s * .7, x1, yy(u1) - .3, s * .7, x0, yy(u0) - .3, s * .7, 0, 0, s); }
    for (const s of [-1, 1]) { const top = [], mid = [];
      for (let i = 0; i <= N; i++) { const u = i / N, x = L * u; top.push(x, yy(u) + .92, s * .72, .035); mid.push(x, yy(u) + .5, s * .72, .022);
        if (i % 2 === 0) { mat(MAT.TEX, TX.PLANK, 1); col(0x7a4a2e); box(x, yy(u) + .46, s * .72, .08, .96, .08); mat(MAT.METAL, 0); col(0x808080); sph(x, yy(u) + .99, s * .72, .06, .06, .06, 8, 5); } }
      mat(MAT.TEX, TX.PLANK, 1); col(0x8c5a38); tube(top, 6); tube(mid, 5); }
    POP(); }
  // dock, on posts into the lake
  { PUSH(); TR(25.4, LAKE.y + .5, 51.5); RY(atan2(-.78, .63));
    mat(MAT.TEX, TX.PLANK, 1); col(0x9a7a58);
    PUSH(); RY(PI / 2); boxB(-.85, -.07, -1.2, .85, 0, 10); POP();
    col(0x6a5038); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { cyl(-1 + i * 2.15, -3, s * .8, .09, .08, 3.35 + (i === 5 ? .5 : 0), 8); }
    for (const s of [-1, 1]) boxB(-1.2, -.2, s * .8 - .05, 10, -.07, s * .8 + .05);
    mat(MAT.METAL, 0); col(0x808080); for (const s of [-1, 1]) sph(9.75, .38, s * .8, .07, .05, .07, 8, 4);
    POP(); }
  // well: fieldstone ring over the lift shaft, with a little shingled roof
  { const x = WELL.x, z = WELL.z; stone(30); lathe([[.99, -.3], [.97, .5], [.92, .82], [.62, .86], [.62, -1.9]], 16, x, 0, z);
    mat(MAT.TEX, TX.PLANK, 1); col(C.wood); for (const s of [-1, 1]) box(x + s * .86, 1.3, z, .11, 2.1, .11); box(x, 2.3, z, 1.9, .1, .1);
    mat(MAT.METAL, 0); col(0x808080); PUSH(); TR(x, 2.12, z); RZ(PI / 2); cyl(0, -.05, 0, .13, .13, .1, 12, 3); POP();
    const sh = () => { mat(MAT.TEX, TX.SHINGLE); col(C.roof, 1); };
    slab([x - 1.15, 2.3, z + .8], [x + 1.15, 2.3, z + .8], [x + 1.15, 2.85, z], [x - 1.15, 2.85, z], .06, sh); slab([x + 1.15, 2.3, z - .8], [x - 1.15, 2.3, z - .8], [x - 1.15, 2.85, z], [x + 1.15, 2.85, z], .06, sh); }
  // hatch frame, ramp and grotto
  { const h = HATCH, G = GROTTO, fy = x => -(x + 12) / 12 * 5.2, cy2 = x => mix(-.45, -2.6, clamp((x + 8) / 8, 0, 1));
    mat(MAT.METAL, 2); col(0x808080, 1); for (const s of [-1, 1]) { boxB(h.x - h.hx - .16, -.05, h.z + s * h.hz - (s < 0 ? .16 : 0), h.x + h.hx + .16, .035, h.z + s * h.hz + (s > 0 ? .16 : 0)); boxB(h.x + s * h.hx - (s < 0 ? .16 : 0), -.05, h.z - h.hz, h.x + s * h.hx + (s > 0 ? .16 : 0), .035, h.z + h.hz); }
    const z0 = 16.5, z1 = 19.5;
    for (let i = 0; i < 6; i++) { const xa = -12 + i * 2, xb = xa + 2, a0 = clamp(.75 - i * .16, .04, 1);
      mat(MAT.TEX, TX.GRANITE, 2); col(0x8f8c86, a0); Q(xa, fy(xa), z0, xb, fy(xb), z0, xb, fy(xb), z1, xa, fy(xa), z1, 0, 1, 0);
      mat(MAT.TEX, TX.STONE, 2); col(0xa39d92, a0); const ta = xa < -8 ? -.02 : cy2(xa), tb = xb <= -8 ? -.02 : cy2(xb);
      for (const [z, s] of [[z0, 1], [z1, -1]]) Q(xa, fy(xa), z, xb, fy(xb), z, xb, tb, z, xa, ta, z, 0, 0, s);
      if (xa >= -8) Q(xa, cy2(xa), z0, xb, cy2(xb), z0, xb, cy2(xb), z1, xa, cy2(xa), z1, 0, -1, 0);
      mat(MAT.EMIT, 3); col(0xff9a2e); for (const [z, s] of [[z0, 1], [z1, -1]]) Q(xa + .1, fy(xa + .1) + .22, z + s * .02, xb - .1, fy(xb - .1) + .22, z + s * .02, xb - .1, fy(xb - .1) + .3, z + s * .02, xa + .1, fy(xa + .1) + .3, z + s * .02, 0, 0, s); }
    mat(MAT.TEX, TX.STONE, 2); col(0xa39d92, .5); Q(-8, -.02, z0, -8, -.02, z1, -8, -.45, z1, -8, -.45, z0, -1, 0, 0);
    // the vaulted grotto
    const zs = [13, 13.6, 14.4, 15.4, 16.5, 17.5, 18.5, 19.5, 20.6, 21.6, 22.4, 23], ay = z => -4 + 2.6 * sqrt(max(1 - ((z - 18) / 5) ** 2, 0)), F = G.floor;
    mat(MAT.TEX, TX.GRANITE, 2); col(0x86837d, .06); Q(G.x0, F, G.z0, G.x1, F, G.z0, G.x1, F, G.z1, G.x0, F, G.z1, 0, 1, 0);
    mat(MAT.TEX, TX.STONE, 2); col(0xa8a297, .05);
    Q(G.x0, F, G.z0, G.x1, F, G.z0, G.x1, -4, G.z0, G.x0, -4, G.z0, 0, 0, 1); Q(G.x0, F, G.z1, G.x1, F, G.z1, G.x1, -4, G.z1, G.x0, -4, G.z1, 0, 0, -1);
    for (let i = 0; i < zs.length - 1; i++) { const a = zs[i], b = zs[i + 1], ya = ay(a), yb = ay(b);
      for (let k = 0; k < 3; k++) Q(G.x0 + k * 4, ya, a, G.x0 + k * 4 + 4, ya, a, G.x0 + k * 4 + 4, yb, b, G.x0 + k * 4, yb, b, 0, -4 - (ya + yb) / 2 - .01, 18 - (a + b) / 2);
      Q(G.x1, F, a, G.x1, F, b, G.x1, yb, b, G.x1, ya, a, -1, 0, 0);
      const door = a >= 16.5 && b <= 19.5; Q(G.x0, door ? -2.6 : F, a, G.x0, door ? -2.6 : F, b, G.x0, yb, b, G.x0, ya, a, 1, 0, 0); }
    // diagnostic pedestals
    for (const [x, z, i] of [[4, 15.6, 0], [7.4, 20.6, 1], [10.2, 16, 2]]) {
      mat(MAT.TEX, TX.GRANITE, 2); col(0xb0aca4, .08); lathe([[.5, 0], [.46, .08], [.3, .16], [.28, .7], [.42, .8], [.42, .86], [0, .86]], 14, x, F, z);
      mat(MAT.EMIT, 8); col(0x66e0ff); lathe([[.36, .0], [.4, .012], [.36, .024]], 16, x, F + .87, z); lathe([[.02, 0], [.3, .9]], 10, x, F + .9, z);
      mat(MAT.METAL, 0); col(0x808080); cyl(x + .55, F, z + .3, .03, .03, 1.3, 6); mat(MAT.EMIT, 8); col(0x66e0ff); box(x + .55, F + 1.45, z + .3, .3, .22, .02); }
    mat(MAT.METAL, 2); col(0x808080, .1); lathe([[.72, -1.5], [.72, -2.15], [.6, -2.15], [.6, -1.5]], 16, WELL.x, 0, WELL.z); mat(MAT.EMIT, 3); col(0xff9a2e); lathe([[.74, -2.16], [.82, -2.14], [.74, -2.12]], 16, WELL.x, 0, WELL.z);
    B.ao = 1; }
  // autumn: woven crates of apples, figs and persimmons in the orchard
  B.vis = VIS.AUTUMN;
  for (const [x, z, ci] of [[-29, 21.5, 0], [-28.2, 22.3, 1], [-37.5, 26.5, 2], [-33.5, 16.5, 0], [-41.5, 21, 2], [-27.5, 30.5, 1], [-31.9, 1.5, 0], [-31.1, 1.9, 2], [-32, 2.5, 1], [-20.6, 1.3, 2]]) {
    const y = groundY(x, z); mat(MAT.TEX, TX.WEAVE); col(0xb08a52); boxB(x - .32, y, z - .24, x + .32, y + .3, z + .24, 51); mat(MAT.TEX, TX.PLANK); col(0x7a5a36); boxB(x - .34, y + .26, z - .26, x + .34, y + .31, z + .26, 51);
    mat(MAT.FLAT, 90, 1); const cs = [0xc0281c, 0x5a2a5a, 0xe8781a][ci];
    for (let i = 0; i < 14; i++) { col(cs + (i % 3) * 0x000800); sph(x - .22 + (i % 5) * .11, y + .27 + (i > 9 ? .06 : 0) + rnd() * .03, z - .15 + floor(i / 5) * .14, .06, .058, .06, 7, 5); } }
  B.vis = 0;
}

// ---- meshes of the movable things, each made at the origin
const PROTO = {};
function proto(name, fn) { const m = meshBegin(); mIdent(B.M); B.vis = 0; B.ao = 1; B.wind = 0; B.ds = false; fn(); meshEnd(m); PROTO[name] = m; return m; }
function buildProtos() {
  // a cast-iron gas lamp of the 1840s: fluted post, ladder bar, four-sided lantern
  proto('lamp', () => {
    mat(MAT.METAL, 3); col(0x808080);
    lathe([[.2, 0], [.2, .06], [.13, .12], [.11, .5], [.14, .56], [.075, .64], [.06, 1.2], [.07, 1.26], [.05, 1.32], [.042, 2.5], [.07, 2.56], [.04, 2.62], [.04, 2.72]], 10, 0, 0, 0);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; boxB(cos(a) * .058 - .008, .68, sin(a) * .058 - .008, cos(a) * .058 + .008, 2.48, sin(a) * .058 + .008); }
    PUSH(); TR(0, 2.38, 0); RZ(PI / 2); cyl(0, -.3, 0, .014, .014, .6, 6, 3); POP(); for (const s of [-1, 1]) sph(s * .3, 2.38, 0, .028, .028, .028, 6, 4);
    const y = 2.72, b = .1, t = .19, h = .44;
    boxB(-b - .02, y, -b - .02, b + .02, y + .03, b + .02);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) tube([sx * b, y + .03, sz * b, .011, sx * t, y + h, sz * t, .011], 4);
    for (const s of [-1, 1]) { tube([-t, y + h, s * t, .011, t, y + h, s * t, .011], 4); tube([s * t, y + h, -t, .011, s * t, y + h, t, .011], 4); }
    lathe([[t + .035, y + h], [.13, y + h + .1], [.05, y + h + .17], [.035, y + h + .23], [.05, y + h + .26], [.0, y + h + .32]], 4, 0, 0, 0);
    cyl(0, y + .03, 0, .02, .012, .1, 6);
    mat(MAT.EMIT, 2); col(0xffb060); sph(0, y + .2, 0, .035, .075, .035, 8, 6);
    B.vis = VIS.HOLIDAY; PUSH(); TR(0, 2.05, .07); wreath(.2); POP(); B.vis = 0;
  });
  PROTO.lampGlass = (() => { const m = meshBegin(); mIdent(B.M); mat(MAT.TGLASS, 0); col(0xfff4e0); B.ds = true; const y = 2.75, b = .1, t = .19, h = .41;
    Q(-b, y, b, b, y, b, t, y + h, t, -t, y + h, t, 0, 0, 1); Q(-b, y, -b, b, y, -b, t, y + h, -t, -t, y + h, -t, 0, 0, -1); Q(b, y, -b, b, y, b, t, y + h, t, t, y + h, -t, 1, 0, 0); Q(-b, y, -b, -b, y, b, -t, y + h, t, -t, y + h, -t, -1, 0, 0);
    B.ds = false; return meshEnd(m); })();
  // stone lanterns: a tall one and a low snow-viewing one
  proto('lantern', () => { rock(30);
    lathe([[.34, 0], [.32, .1], [.2, .16], [.13, .22], [.12, .86], [.2, .92], [.36, .98], [.36, 1.04], [.22, 1.06]], 6, 0, 0, 0);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) box(sx * .17, 1.24, sz * .17, .07, .38, .07);
    lathe([[.2, 1.42], [.5, 1.44], [.46, 1.5], [.14, 1.72], [.1, 1.76], [.13, 1.82], [.08, 1.9], [0, 1.96]], 6, 0, 0, 0);
    mat(MAT.EMIT, 6); col(0xffc878); box(0, 1.24, 0, .26, .3, .26); });
  proto('yukimi', () => { rock(10);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .3; tube([cos(a) * .42, 0, sin(a) * .42, .07, cos(a) * .3, .34, sin(a) * .3, .06, cos(a) * .22, .5, sin(a) * .22, .06], 6); }
    lathe([[.0, .48], [.36, .5], [.38, .56], [.3, .6]], 6, 0, 0, 0);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; box(cos(a) * .24, .74, sin(a) * .24, .05, .3, .05); }
    lathe([[.26, .88], [.72, .9], [.7, .96], [.2, 1.14], [.1, 1.16], [.13, 1.22], [0, 1.28]], 8, 0, 0, 0);
    mat(MAT.EMIT, 6); col(0xffc878); cyl(0, .6, 0, .2, .2, .28, 6, 0); });
  // low pedestals
  proto('pedStone', () => { rock(140); lathe([[.4, 0], [.36, .06], [.3, .1], [.3, .36], [.4, .42], [.4, .5], [0, .5]], 10, 0, 0, 0); });
  proto('pedWood', () => { mat(MAT.TEX, TX.PLANK, 1); col(0x7a5234); boxB(-.42, .32, -.3, .42, .38, .3); for (const sx of [-1, 1]) for (const sz of [-1, 1]) boxB(sx * .36 - .03, 0, sz * .24 - .03, sx * .36 + .03, .32, sz * .24 + .03); boxB(-.38, .1, -.02, .38, .14, .02); });
  proto('pedSlab', () => { rock(160); blob(0, .13, 0, .55, .16, .42, 4.2, .1, 12, 6); });
  // raised kitchen-garden bed with rows of greens
  proto('bed', () => {
    mat(MAT.TEX, TX.PLANK); col(0x8a6a48); for (const s of [-1, 1]) { boxB(-2, 0, s * .62 - .04, 2, .34, s * .62 + .04); boxB(s * 2 - .04, 0, -.62, s * 2 + .04, .34, .62); }
    mat(MAT.METAL, 0); col(0x808080); for (const sx of [-1, 1]) for (const sz of [-1, 1]) boxB(sx * 2 - .05, .3, sz * .62 - .05, sx * 2 + .05, .36, sz * .62 + .05);
    mat(MAT.TEX, TX.SOIL); col(0x3a2a20); Q(-1.96, .28, -.58, 1.96, .28, -.58, 1.96, .28, .58, -1.96, .28, .58, 0, 1, 0);
    B.vis = VIS.NOTWINTER; const r = RNG(5);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) { const x = -1.7 + i * .42 + r() * .06, z = -.38 + row * .38, s = .13 + r() * .06; mat(MAT.LEAF, row === 1 ? 8 : 10, r() * 255); col(0x808080, .8); B.wind = .02;
      for (let k = 0; k < 4; k++) { const a = k / 4 * PI + r(); card(x, .28 + s * .8, z, cos(a) * s, 0, sin(a) * s, 0, s, 0, cos(a + 1.57) * .3, 1, sin(a + 1.57) * .3); } }
    B.wind = 0; B.vis = 0; });
  // air-to-water tower: copper going green, glass, a basin fed by a bamboo spout
  proto('tower', () => {
    stone(60); lathe([[.62, 0], [.6, .3], [.5, .36], [0, .36]], 12, 0, 0, 0);
    mat(MAT.METAL, 1); col(0x808080);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .78; cyl(cos(a) * .4, .36, sin(a) * .4, .028, .028, 2.35, 6, 0); }
    for (const y of [.4, 1.5, 2.66]) lathe([[.4, y], [.44, y + .03], [.4, y + .06], [.37, y + .03], [.4, y]], 16, 0, 0, 0);
    const coil = []; for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU * 7; coil.push(cos(a) * .2, .55 + i / 60 * 1.9, sin(a) * .2, .022); } tube(coil, 5);
    lathe([[.44, 2.72], [.5, 2.76], [.3, 2.96], [.08, 3.02], [.06, 3.12]], 14, 0, 0, 0);
    mat(MAT.FLAT, 40, 3); col(0x2a4a52, .6); cyl(0, .37, 0, .33, .33, .22, 14);
    // bamboo spout and stone basin
    mat(MAT.FLAT, 110); col(0xb8a45a); tube([.3, .62, 0, .035, .95, .7, 0, .035], 6); for (const s of [-1, 1]) cyl(.72, 0, s * .1, .025, .025, .74, 5);
    rock(120); lathe([[.36, 0], [.42, .14], [.4, .36], [.3, .38], [.26, .22], [0, .2]], 10, 1.12, 0, 0);
    mat(MAT.FLAT, 30, 3); col(0x34555a); cyl(1.12, .3, 0, .28, .28, .01, 10);
  });
  PROTO.towerGlass = (() => { const m = meshBegin(); mIdent(B.M); mat(MAT.TGLASS, 1); col(0xdff4ff); B.ds = true; cyl(0, .46, 0, .35, .35, 2.2, 16, 0); B.ds = false; return meshEnd(m); })();
  // the condensing fins: a drum of thin copper blades between two hoops, turning slowly
  proto('fins', () => { mat(MAT.METAL, 1); col(0x808080); cyl(0, 0, 0, .05, .05, .4, 8);
    for (const y of [.04, .34]) lathe([[.5, y], [.52, y + .012], [.5, y + .024], [.48, y + .012], [.5, y]], 20, 0, 0, 0);
    for (let i = 0; i < 26; i++) { PUSH(); RY(i / 26 * TAU); TR(.3, .19, 0); RY(.5); box(0, 0, 0, .4, .3, .006); POP(); }
    for (let i = 0; i < 4; i++) { PUSH(); RY(i / 4 * TAU); box(.25, .05, 0, .5, .02, .03); box(.25, .35, 0, .5, .02, .03); POP(); } });
  // floating solar lily-pad
  proto('pad', () => { mat(MAT.SOLAR); col(0x808080); cyl(0, 0, 0, .42, .42, .03, 14, 1); mat(MAT.FLAT, 110); col(0x2c4a2a); lathe([[.4, .0], [.47, .015], [.47, .04], [.42, .04]], 14, 0, 0, 0); col(0xf4e9d8); sph(.2, .06, .1, .05, .035, .05, 6, 4); });
  // rowboat
  proto('boat', () => {
    const N = 12, sec = i => { const u = i / N, x = -1.7 + u * 3.4, b = .62 * pow(sin(clamp(u * 1.08 + .08, 0, 1) * PI * .5 + (u > .46 ? (u - .46) * .2 : 0)), .7) * (u > .93 ? (1 - u) / .07 * .6 + .4 : 1) * (1 - pow(max(u - .5, 0) * 2, 3)); return [x, max(b, .02), .36 + .1 * u * u]; };
    B.ds = true; mat(MAT.TEX, TX.PLANK, 1); col(0x7a4c2c);
    for (let i = 0; i < N; i++) { const a = sec(i), b = sec(i + 1), P = (s, k) => [s[0], [0, -.2, -s[2], -.2, 0][k] + (k === 2 ? 0 : 0), [-1, -.82, 0, .82, 1][k] * s[1]];
      for (let k = 0; k < 4; k++) { const p0 = P(a, k), p1 = P(b, k), p2 = P(b, k + 1), p3 = P(a, k + 1); Q(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2], 0, -1, (k < 2 ? -1 : 1) * .5); } }
    { const s = sec(0); Q(s[0], 0, -s[1], s[0], 0, s[1], s[0], -.2, s[1] * .82, s[0], -.2, -s[1] * .82, -1, 0, 0); T3(s[0], -.2, -s[1] * .82, s[0], -.2, s[1] * .82, s[0], -s[2], 0, -1, 0, 0); }
    B.ds = false; mat(MAT.FLAT, 110, 1); col(C.trim);
    for (const sg of [-1, 1]) { const g = []; for (let i = 0; i <= N; i++) { const s = sec(i); g.push(s[0], .01, sg * s[1], .028); } tube(g, 5); }
    mat(MAT.TEX, TX.PLANK, 1); col(0x9a6a42); for (const x of [-.75, .35]) { const b = sec(round((x + 1.7) / 3.4 * N))[1]; boxB(x - .13, -.1, -b * .9, x + .13, -.07, b * .9); }
    col(0xb89068); for (const s of [-1, 1]) { tube([-1.1, -.04, s * .2, .02, .9, .02, s * .34, .02], 5); boxB(.9, -.0, s * .34 - .07, 1.35, .03, s * .34 + .07); }
  });
  // sprinkler riser
  proto('sprk', () => { mat(MAT.METAL, 0); col(0x808080); cyl(0, 0, 0, .012, .012, .5, 5); sph(0, .52, 0, .03, .03, .03, 6, 4); });
  // bronze hatch leaf, and the well's lift
  proto('hatch', () => { mat(MAT.METAL, 2); col(0x808080); boxB(-2, -.04, -.75, 2, .03, .75); for (let i = 0; i < 7; i++) boxB(-1.8 + i * .6 - .02, .03, -.66, -1.8 + i * .6 + .02, .042, .66); });
  proto('lift', () => { mat(MAT.METAL, 0); col(0x808080); cyl(0, -.06, 0, .6, .6, .06, 16, 3); mat(MAT.TEX, TX.PLANK); col(0x8a6444); cyl(0, 0, 0, .5, .5, .012, 16); });
}

const LAMPS = [[-38.6, 5.2], [-24.5, 10.2], [-16.5, 5.3], [-6, 8.3], [-2, 4.2], [2, 4.2], [8, 8.4], [14.6, 4.2], [11, 0.5], [14.8, -9], [11.6, -17], [-44, -7.5], [-55.5, -17], [-68, -32.5], [-88, -34]];
const TOWERS = [[34.5, -19.5, 2.4], [38.4, -12.6, 3.3], [25.2, -16.6, .6]], TOWER_S = 1.4;
const BONSAI = [ // x, z, pedestal, species, style seed, size
  [18.2, 13.2, 'pedStone', 1, 1, 1.15], [21.2, 11.2, 'pedWood', 2, 2, 1], [24.4, 19.6, 'pedSlab', 0, 3, 1.25], [17.6, 18.4, 'pedStone', 3, 4, 1], [21.4, 21.4, 'pedWood', 4, 5, .9], [25.4, 15.8, 'pedStone', 2, 6, 1.1],
  [34.6, 7.4, 'pedSlab', 1, 7, 1.3], [38.6, 6.6, 'pedStone', 0, 8, 1], [33.4, 12.4, 'pedWood', 4, 9, .95], [37.4, 13.6, 'pedStone', 3, 10, 1.1], [34.4, 22.4, 'pedStone', 2, 11, 1.2], [38.4, 25.4, 'pedSlab', 0, 12, 1.35],
  [32.6, 28.6, 'pedWood', 1, 13, 1], [19.4, 27.4, 'pedStone', 4, 14, 1.05], [16.9, 22.6, 'pedWood', 3, 15, .9], [23.4, 7.2, 'pedStone', 0, 16, 1.1],
];
function placeObjects() {
  for (const [x, z] of LAMPS) addObj('lamppost', PROTO.lamp, x, z, { glass: PROTO.lampGlass, light: [0, 2.95, 0, 11, 1, .56, .22, 1, 1.4] });
  [[20.4, 14.2, 'lantern'], [36.4, 8.6, 'lantern'], [33.2, 25.2, 'lantern'], [23.6, 26.4, 'yukimi'], [30.6, 6.4, 'yukimi'], [27.4, 34.4, 'yukimi'], [17.4, -5.4, 'lantern']].forEach(([x, z, k], i) =>
    addObj('lantern', PROTO[k], x, z, { yaw: i * 1.3, light: [0, k === 'lantern' ? 1.24 : .74, 0, 5.5, 1, .66, .3, 5, .7] }));
  BONSAI.forEach(b => { const ped = addObj('pedestal', PROTO[b[2]], b[0], b[1], { yaw: b[4] * .7 }); addObj('bonsai', bonsaiMesh(b[3], b[4]), b[0], b[1], { on: ped, s: b[5], yaw: b[4] * 2.1 }); });
  for (let i = 0; i < 6; i++) addObj('garden bed', PROTO.bed, -38.5 + (i % 3) * 5.4, 38.4 + floor(i / 3) * 4.4, { yaw: 0 });
  TOWERS.forEach((t, i) => { const ob = addObj('water tower', PROTO.tower, t[0], t[1], { yaw: t[2], s: TOWER_S, glass: PROTO.towerGlass, light: [0, 1.4, 0, 6, .35, .75, 1, 6, .5] }); ob.fins = dyn(PROTO.fins); ob.spin = .5 + i * .13; });
}
// A plain self-moving piece (not editable): returns its matrix and tint views
function dyn(mesh, flags = F_NEAR) { const i = allocInst(); addDraw(mesh, i, 1, flags); return { m: instData.subarray(i * 24, i * 24 + 16), t: instData.subarray(i * 24 + 16, i * 24 + 24) }; }
