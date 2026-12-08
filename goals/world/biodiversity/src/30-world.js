// The buildings: farmhouse, carriage house and tea house. Helpers first.
const C = { white: 0xd9d5cb, trim: 0xefece4, black: 0x1c1d20, roof: 0x55585e, wood: 0x9a6a42, dark: 0x4a3324, stone: 0xa39d92, brick: 0xa5523c, cream: 0xe9dcc0, floor: 0x8e8a82, haint: 0xd3dcda, door: 0x5e2f1e, green: 0x2a5a2c, red: 0xb0201c, gold: 0xd9a43a, iron: 0x17181a };
// A wall's own frame: x along it, y up, z out of it
function onWall(x, y, z, yaw, fn) { PUSH(); TR(x, y, z); RY(yaw); fn(); POP(); }
// A rectangle facing +z with uv 0..1 (glass, pictures)
function pane(x0, y0, x1, y1, z) { quad(vtx(x0, y0, z, 0, 0, 1, 0, 1), vtx(x1, y0, z, 0, 0, 1, 1, 1), vtx(x1, y1, z, 0, 0, 1, 1, 0), vtx(x0, y1, z, 0, 0, 1, 0, 0)); }
// A cut-out strip from a to b, hanging by the vector w; its pattern repeats every `rep` meters
function strip(ax, ay, az, bx, by, bz, wx, wy, wz, nx, ny, nz, rep = .42) {
  const ds = B.ds; B.ds = true; const u = hypot(bx - ax, by - ay, bz - az) / rep;
  quad(vtx(ax, ay, az, nx, ny, nz, 0, 0), vtx(bx, by, bz, nx, ny, nz, u, 0), vtx(bx + wx, by + wy, bz + wz, nx, ny, nz, u, 1), vtx(ax + wx, ay + wy, az + wz, nx, ny, nz, 0, 1));
  B.ds = ds;
}
// A roof plane with thickness: the top takes the current material, the underside and edges are painted trim
function slab(a, b, c, d, th, topMat, edge = C.trim) {
  topMat();
  Q(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2], 0, 1, 0);
  mat(MAT.FLAT, 150); col(edge, .45);
  Q(a[0], a[1] - th, a[2], b[0], b[1] - th, b[2], c[0], c[1] - th, c[2], d[0], d[1] - th, d[2], 0, -1, 0);
  B.ao = 1; const p = [a, b, c, d], mx = (a[0] + b[0] + c[0] + d[0]) / 4, mz = (a[2] + b[2] + c[2] + d[2]) / 4;
  for (let i = 0; i < 4; i++) { const u = p[i], v = p[(i + 1) % 4]; if (edge === C.trim) col(i === 2 ? 0x4a4c50 : edge); Q(u[0], u[1], u[2], v[0], v[1], v[2], v[0], v[1] - th, v[2], u[0], u[1] - th, u[2], (u[0] + v[0]) / 2 - mx, 0, (u[2] + v[2]) / 2 - mz); }
}
function windowUnit(w, h, o = {}) { // on a wall, centered on x, sill at y=0
  const x0 = -w / 2, x1 = w / 2;
  mat(MAT.GLASS, o.style || 0); col(0xffffff); pane(x0, 0, x1, h, .02);
  mat(MAT.FLAT, 110, 1); col(C.trim);
  boxB(x0 - .11, -.06, 0, x0, h + .1, .08); boxB(x1, -.06, 0, x1 + .11, h + .1, .08); boxB(x0 - .16, h, 0, x1 + .16, h + .16, .11); boxB(x0 - .17, -.11, 0, x1 + .17, 0, .15);
  const nm = o.mull || 1;
  for (let i = 1; i <= nm; i++) { const x = x0 + w * i / (nm + 1); boxB(x - .02, 0, .02, x + .02, h, .055); }
  boxB(x0, h * .5 - .02, .02, x1, h * .5 + .02, .055);
  if (o.shutters) { mat(MAT.TEX, TX.CLAP, 3); col(C.black); for (const s of [-1, 1]) { const sx = s * (w / 2 + .17 + .21); boxB(sx - .21, -.02, .01, sx + .21, h + .04, .06); } }
  if (o.candle !== false) { B.vis = VIS.HOLIDAY; mat(MAT.FLAT, 160); col(C.cream); cyl(0, 0, .09, .014, .012, .16, 6); mat(MAT.EMIT, 4); col(0xffb45a); sph(0, .2, .09, .018, .04, .018, 6, 4); B.vis = 0; }
}
function wreath(r = .26) { // on a wall
  B.vis = VIS.HOLIDAY; mat(MAT.CARD, 7); col(0x2f6a2c);
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, c = cos(a), s = sin(a); card(c * r, s * r, .06 + (i & 1) * .02, -s * .17, c * .17, 0, c * .1, s * .1, 0, c * .3, s * .3, 1); }
  mat(MAT.FLAT, 120); col(C.red); box(-.06, -r, .11, .12, .08, .03); box(.06, -r, .11, .12, .08, .03); box(-.04, -r - .12, .11, .05, .18, .02); box(.04, -r - .12, .11, .05, .18, .02);
  B.vis = 0;
}
function doorUnit(w, h, o = {}) {
  mat(MAT.FLAT, 90, 1); col(o.col || C.door); boxB(-w / 2, 0, 0, w / 2, h, .05);
  col(o.col2 || 0x4a2416); for (const [px, py, pw, ph] of [[-.24, .25, .34, .7], [.24, .25, .34, .7], [-.24, 1.1, .34, .85], [.24, 1.1, .34, .85]]) boxB(px * w / 1.05 - pw / 2, py, .05, px * w / 1.05 + pw / 2, py + ph, .065);
  mat(MAT.FLAT, 110, 1); col(C.trim); boxB(-w / 2 - .12, 0, 0, -w / 2, h + .12, .09); boxB(w / 2, 0, 0, w / 2 + .12, h + .12, .09); boxB(-w / 2 - .17, h, 0, w / 2 + .17, h + .17, .12);
  mat(MAT.METAL, 0); col(0x808080); sph(w / 2 - .12, 1.02, .09, .035, .035, .035, 8, 5);
  if (o.knocker) { sph(0, 1.55, .075, .06, .07, .03, 8, 5); lathe([[.045, -.005], [.055, .0], [.045, .012]], 10, 0, 1.47, .1); } // lion's head and its ring
  if (o.transom) { mat(MAT.GLASS, 0); col(0xffffff); pane(-w / 2, h + .17, w / 2, h + .5, .02); mat(MAT.FLAT, 110, 1); col(C.trim); boxB(-w / 2 - .12, h + .17, 0, w / 2 + .12, h + .22, .07); boxB(-w / 2 - .12, h + .5, 0, w / 2 + .12, h + .6, .1); boxB(-w / 2 - .12, h + .17, 0, -w / 2, h + .5, .08); boxB(w / 2, h + .17, 0, w / 2 + .12, h + .5, .08); }
  PUSH(); TR(0, 1.6, .03); wreath(.27); POP();
}
function post(x, z, y0, y1, r = .075) { // a turned porch post
  mat(MAT.FLAT, 110, 1); col(C.trim);
  box(x, y0 + .28, z, r * 2.2, .56, r * 2.2); box(x, y1 - .2, z, r * 2.2, .4, r * 2.2);
  const h = y1 - y0 - .96, P = [[r * .9, 0], [r * 1.1, .04], [r * .7, .1], [r, h * .3], [r * .82, h * .55], [r * .9, h * .9], [r * 1.1, h * .96], [r * .9, h]];
  lathe(P, 10, x, y0 + .56, z);
}
function railing(ax, az, bx, bz, y) { // between two posts
  const len = hypot(bx - ax, bz - az);
  PUSH(); TR(ax, y, az); RY(atan2(-(bz - az), bx - ax));
  mat(MAT.FLAT, 110, 1); col(C.trim);
  boxB(.07, .86, -.04, len - .07, .93, .04); boxB(.07, .1, -.03, len - .07, .16, .03);
  const n = round((len - .2) / .13); for (let i = 1; i < n; i++) { const x = .07 + (len - .14) * i / n; boxB(x - .014, .16, -.014, x + .014, .86, .014); }
  // holiday: a swag of evergreen and a red bow
  B.vis = VIS.HOLIDAY; mat(MAT.CARD, 7); col(0x2f6a2c);
  const sg = 6; for (let i = 0; i < sg; i++) { const u0 = i / sg, u1 = (i + 1) / sg, s0 = .93 - .2 * sin(u0 * PI), s1 = .93 - .2 * sin(u1 * PI); strip(.07 + (len - .14) * u0, s0 + .11, .06, .07 + (len - .14) * u1, s1 + .11, .06, 0, -.24, 0, 0, .3, 1, .5); }
  mat(MAT.FLAT, 120); col(C.red); box(.07, .95, .08, .16, .1, .04); box(.07, .82, .08, .05, .2, .03); B.vis = 0;
  POP();
}

function buildHouse() {
  const X0 = -8, X1 = 8, Z0 = -10.5, Z1 = -1.5, FL = .6, WH = 4.2, RZ = -6, SL = .867, RYY = WH + 4.5 * SL;
  B.vis = 0; B.ao = 1; B.wind = 0; B.ds = false;
  mat(MAT.ROCK, TX.STONE, 70); col(0x8f8a80); boxB(X0 - .06, -.5, Z0 - .06, X1 + .06, FL, Z1 + .06, 51);
  mat(MAT.TEX, TX.CLAP, 1); col(C.white); boxB(X0, FL, Z0, X1, WH, Z1, 51);
  for (const sx of [-1, 1]) { const x = sx > 0 ? X1 : X0; T3(x, WH, Z0, x, WH, Z1, x, RYY - .05, RZ, sx, 0, 0); }
  mat(MAT.FLAT, 110, 1); col(C.trim);
  for (const x of [X0, X1]) for (const z of [Z0, Z1]) box(x, (FL + WH) / 2, z, .2, WH - FL, .2);
  boxB(X0, FL, Z1, X1, FL + .16, Z1 + .04); boxB(X0, FL, Z0 - .04, X1, FL + .16, Z0); boxB(X0 - .04, FL, Z0, X0, FL + .16, Z1); boxB(X1, FL, Z0, X1 + .04, FL + .16, Z1);
  boxB(X0, WH - .28, Z1, X1, WH, Z1 + .05); boxB(X0, WH - .28, Z0 - .05, X1, WH, Z0);
  // main roof: solar tiles on the south slope, shingles on the north
  const ov = .55, rk = .5, ey = WH - ov * SL, solar = () => { mat(MAT.SOLAR); col(0x808080, 1); }, SE = 0x2c2e33, shingle = () => { mat(MAT.TEX, TX.SHINGLE); col(C.roof, 1); };
  slab([X0 - rk, ey, Z1 + ov], [-3.3, ey, Z1 + ov], [-3.3, RYY, RZ], [X0 - rk, RYY, RZ], .16, solar, SE);
  slab([3.3, ey, Z1 + ov], [X1 + rk, ey, Z1 + ov], [X1 + rk, RYY, RZ], [3.3, RYY, RZ], .16, solar, SE);
  slab([-3.3, WH + .2 * SL, Z1 - .2], [3.3, WH + .2 * SL, Z1 - .2], [3.3, RYY, RZ], [-3.3, RYY, RZ], .1, solar, SE);
  slab([X1 + rk, ey, Z0 - ov], [X0 - rk, ey, Z0 - ov], [X0 - rk, RYY, RZ], [X1 + rk, RYY, RZ], .16, shingle);
  mat(MAT.FLAT, 140); col(0x3a3c40); box(0, RYY + .03, RZ, X1 - X0 + 2 * rk, .12, .22);
  // gingerbread along the rakes
  mat(MAT.CARD, 6); col(C.trim);
  for (const sx of [-1, 1]) { const x = sx * (X1 + rk + .02); strip(x, ey + .02, Z1 + ov, x, RYY + .02, RZ, 0, -.36, 0, sx, .2, 0); strip(x, RYY + .02, RZ, x, ey + .02, Z0 - ov, 0, -.36, 0, sx, .2, 0); }
  // front cross gable
  const AY = WH + 3, zf = Z1 + .5, zb = RZ + (RYY - AY) / SL, ze = RZ + (RYY - (AY - 3.4)) / SL;
  for (const s of [-1, 1]) slab([0, AY, zf], [0, AY, zb], [s * 3.4, AY - 3.4, ze], [s * 3.4, AY - 3.4, zf], .14, shingle);
  mat(MAT.TEX, TX.SHINGLE, 1); col(C.white); T3(-3.05, WH, Z1 + .03, 3.05, WH, Z1 + .03, 0, AY - .1, Z1 + .03, 0, 0, 1);
  mat(MAT.FLAT, 110, 1); col(C.trim); boxB(-3.1, WH - .02, Z1, 3.1, WH + .14, Z1 + .09);
  mat(MAT.CARD, 6); col(C.trim); for (const s of [-1, 1]) strip(0, AY + .02, zf + .02, s * 3.4, AY - 3.38, zf + .02, 0, -.4, 0, 0, .2, 1);
  onWall(0, WH + .75, Z1 + .03, 0, () => { mat(MAT.GLASS, 0); col(0xffffff); pane(-.38, 0, .38, .9, .02); mat(MAT.FLAT, 110, 1); col(C.trim); boxB(-.48, -.08, 0, -.38, .98, .07); boxB(.38, -.08, 0, .48, .98, .07); boxB(-.5, .9, 0, .5, 1.02, .09); boxB(-.5, -.1, 0, .5, 0, .1); boxB(-.02, 0, .02, .02, .9, .05); });
  // chimney
  mat(MAT.TEX, TX.BRICK); col(C.brick); boxB(-5.3, 5.2, -7.2, -4.3, 9.5, -6.3, 55); mat(MAT.FLAT, 200); col(0x6a6660); boxB(-5.38, 9.5, -7.28, -4.22, 9.68, -6.22);
  // windows and doors
  const sill = FL + .78, W = { shutters: true };
  for (const x of [-6.25, -3.85, 6.5]) onWall(x, sill, Z1, 0, () => windowUnit(1, 1.95, W));
  onWall(3.6, sill - .1, Z1, 0, () => { B.vis = VIS.NOHOLIDAY; windowUnit(2.5, 2.1, { mull: 2, candle: false }); B.vis = 0; });
  onWall(0, FL, Z1, 0, () => doorUnit(1.1, 2.25, { knocker: true, transom: true }));
  for (const z of [-3.6, -8.5]) onWall(X1, sill, z, PI / 2, () => windowUnit(1, 1.95, W));
  onWall(X1, FL, -6, PI / 2, () => doorUnit(.95, 2.2, {}));
  for (const z of [-3.4, -6, -8.6]) onWall(X0, sill, z, -PI / 2, () => windowUnit(1, 1.95, W));
  for (const x of [-5, 0, 5]) onWall(x, sill, Z0, PI, () => windowUnit(1, 1.95, W));
  // the parlor at Christmas: the window opens on a lit room with a decorated tree
  onWall(3.6, sill - .1, Z1, 0, () => {
    B.vis = VIS.HOLIDAY;
    mat(MAT.FLAT, 200, 2); col(0x6a3a22, .1); B.ds = true; Q(-1.25, 0, -.9, 1.25, 0, -.9, 1.25, 2.1, -.9, -1.25, 2.1, -.9, 0, 0, 1); Q(-1.25, 0, -.9, -1.25, 0, 0, -1.25, 2.1, 0, -1.25, 2.1, -.9, 1, 0, 0); Q(1.25, 0, -.9, 1.25, 0, 0, 1.25, 2.1, 0, 1.25, 2.1, -.9, -1, 0, 0); Q(-1.25, 0, -.9, 1.25, 0, -.9, 1.25, 0, 0, -1.25, 0, 0, 0, 1, 0); B.ds = false;
    mat(MAT.EMIT, 0); col(0x5a3018); B.ds = true; Q(-1.2, .05, -.88, 1.2, .05, -.88, 1.2, 2.05, -.88, -1.2, 2.05, -.88, 0, 0, 1); B.ds = false;
    mat(MAT.FLAT, 200, 2); col(0x1f4a22, .5); for (let i = 0; i < 4; i++) cyl(0, .25 + i * .42, -.45, .62 - i * .14, .1 - i * .02, .6, 12, 0);
    mat(MAT.EMIT, 9); col(0xffffff); for (let i = 0; i < 4; i++) cyl(0, .25 + i * .42, -.45, .635 - i * .14, .11 - i * .02, .6, 12, 0);
    mat(MAT.EMIT, 0); col(0xffd070); sph(0, 2.0, -.45, .06, .06, .06, 6, 4);
    mat(MAT.FLAT, 110, 1); col(C.trim, 1); boxB(-1.36, -.06, 0, -1.25, 2.2, .08); boxB(1.25, -.06, 0, 1.36, 2.2, .08); boxB(-1.41, 2.1, 0, 1.41, 2.26, .11); boxB(-1.42, -.11, 0, 1.42, 0, .15);
    for (const x of [-.42, .42]) boxB(x - .02, 0, .02, x + .02, 2.1, .055); boxB(-1.25, 1.03, .02, 1.25, 1.07, .055);
    B.vis = 0;
  });
  // porch: floor, steps, posts, rails, roof
  const PZ = 1.1, PX = 10.6, PH = 3.0, pz = PZ - .15, px = PX - .15;
  mat(MAT.TEX, TX.PLANK, 1); col(C.floor); boxB(X0, FL - .12, Z1, PX, FL, PZ); boxB(X1, FL - .12, Z0, PX, FL, Z1);
  mat(MAT.FLAT, 220); col(0x3d3a36, .5); boxB(X0 + .05, 0, Z1, PX - .08, FL - .12, PZ - .08, 51); boxB(X1, 0, Z0 + .05, PX - .08, FL - .12, Z1, 51);
  mat(MAT.TEX, TX.PLANK, 1); col(0x9a968e, 1);
  for (let i = 0; i < 4; i++) boxB(-1.3, -.2, PZ + i * .34, 1.3, FL - (i + 1) * .15, PZ + (i + 1) * .34);
  mat(MAT.ROCK, TX.STONE, 80); col(0xb0aaa0); for (const s of [-1, 1]) boxB(s * 1.3 - (s < 0 ? .3 : 0), -.2, PZ, s * 1.3 + (s > 0 ? .3 : 0), FL - .05, PZ + 1.36);
  const sxs = [-7.85, -5.65, -3.45, -1.3, 1.3, 3.45, 5.65, 7.85, px], ezs = [pz, -1.55, -3.75, -6, -8.2, -10.35];
  for (const x of sxs) post(x, pz, FL, PH);
  for (let i = 1; i < ezs.length; i++) post(px, ezs[i], FL, PH);
  for (let i = 0; i < sxs.length - 1; i++) if (i !== 3) railing(sxs[i], pz, sxs[i + 1], pz, FL);
  for (let i = 0; i < ezs.length - 1; i++) if (i !== 2) railing(px, ezs[i], px, ezs[i + 1], FL);
  mat(MAT.FLAT, 110, 1); col(C.trim); boxB(X0 - .1, PH, pz - .09, px + .09, PH + .24, pz + .09); boxB(px - .09, PH, Z0 - .1, px + .09, PH + .24, pz + .09);
  col(C.haint, .5); mat(MAT.FLAT, 140, 2); Q(X0, PH + .1, Z1, px, PH + .1, Z1, px, PH + .1, pz, X0, PH + .1, pz, 0, -1, 0); Q(X1, PH + .1, Z0, px, PH + .1, Z0, px, PH + .1, Z1, X1, PH + .1, Z1, 0, -1, 0);
  mat(MAT.FLAT, 110, 1); col(C.trim, .8); B.ds = true; T3(X0 - .02, PH + .1, Z1, X0 - .02, PH + .1, pz + .09, X0 - .02, PH + .66, Z1, -1, 0, 0); B.ds = false; B.ao = 1;
  // brackets and the fretwork under the beam
  mat(MAT.CARD, 6); col(C.trim, 1);
  for (let i = 0; i < sxs.length - 1; i++) strip(sxs[i] + .08, PH, pz, sxs[i + 1] - .08, PH, pz, 0, -.3, 0, 0, .2, 1, .4);
  for (let i = 0; i < ezs.length - 1; i++) strip(px, PH, ezs[i] - .08, px, PH, ezs[i + 1] + .08, 0, -.3, 0, 1, .2, 0, .4);
  const metal = () => { mat(MAT.TEX, TX.SHINGLE, 1); col(0x5d6066, 1); };
  slab([X0 - .35, PH + .22, pz + .45], [px + .45, PH + .22, pz + .45], [X1, PH + .68, Z1], [X0 - .35, PH + .68, Z1], .1, metal);
  slab([px + .45, PH + .22, pz + .45], [px + .45, PH + .22, Z0 - .35], [X1, PH + .68, Z0 - .35], [X1, PH + .68, Z1], .1, metal);
  // autumn: pumpkins line the steps
  B.vis = VIS.AUTUMN;
  for (const [x, z, s, i] of [[-1.62, 1.35, .26, 0], [1.6, 1.3, .3, 1], [-1.58, 2.0, .2, 2], [1.66, 1.95, .22, 3], [-1.0, 1.3, .16, 4], [1.05, 1.62, .15, 5], [-1.9, 1.2, .18, 6]]) {
    const y = z > PZ + 1.36 || abs(x) > 1.6 ? groundY(x, z) : .52;
    mat(MAT.FLAT, 130); col(i % 3 === 2 ? 0xe8a23a : 0xe06a12); PUSH(); TR(x, y + s * .62, z);
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; sph(cos(a) * s * .5, 0, sin(a) * s * .5, s * .62, s * .68, s * .62, 8, 6); }
    col(0x5a6a2a); cyl(0, s * .55, 0, s * .1, s * .06, s * .35, 6); POP();
  }
  B.vis = 0;
  // the side terrace under a pergola of slim solar panels
  mat(MAT.TEX, TX.PLANK, 1); col(C.wood);
  for (const x of [-14.9, -12.1, -9.3]) for (const z of [-8.2, -1.9]) box(x, 1.35, z, .15, 2.7, .15);
  for (const z of [-8.2, -1.9]) boxB(-15.2, 2.7, z - .07, -9, 2.9, z + .07);
  for (let i = 0; i < 7; i++) boxB(-15 + i * .97, 2.9, -8.6, -14.92 + i * .97, 3.02, -1.5);
  for (let i = 0; i < 12; i++) { const z = -8.3 + i * .58; PUSH(); TR(-12.1, 3.1, z); RX(-.3); mat(MAT.SOLAR); col(0x808080); boxB(-3.05, 0, -.19, 3.05, .025, .19, 4); mat(MAT.FLAT, 90); col(0x34373c, .7); boxB(-3.05, -.02, -.2, 3.05, 0, .2); POP(); }
  // a table and benches on the terrace
  mat(MAT.TEX, TX.PLANK); col(0x8a623e); lathe([[0, 0], [.3, 0], [.3, .04], [.06, .08], [.06, .68], [.55, .7], [.55, .75], [0, .75]], 14, -11.8, .01, -5);
  for (const z of [-6.1, -3.9]) { boxB(-12.6, .4, z - .2, -11, .45, z + .2); for (const x of [-12.5, -11.1]) boxB(x - .04, 0, z - .18, x + .04, .4, z + .18); }
}

let chairMesh;
function buildChair() {
  chairMesh = meshBegin(); mIdent(B.M); B.vis = 0; mat(MAT.TEX, TX.PLANK, 1); col(C.trim);
  boxB(-.27, .4, -.24, .27, .44, .26);
  for (let i = 0; i < 6; i++) boxB(-.24 + i * .09, .44, -.27 - i * 0, -.19 + i * .09, 1.12 - abs(i - 2.5) * .03, -.24);
  boxB(-.27, 1.02, -.28, .27, 1.1, -.24);
  for (const s of [-1, 1]) {
    boxB(s * .26 - .025, 0.05, .2, s * .26 + .025, .66, .245); boxB(s * .26 - .025, .05, -.26, s * .26 + .025, 1.1, -.22); boxB(s * .26 - .04, .64, -.26, s * .26 + .04, .68, .3);
    const p = []; for (let i = 0; i <= 8; i++) { const a = (i / 8 - .5) * 1.1; p.push(s * .26, .9 - cos(a) * .86, sin(a) * .86, .022); } tube(p, 5);
  }
  meshEnd(chairMesh);
}

function buildGarage() {
  const X0 = -31, X1 = -21, Z0 = -8, Z1 = -.5, WH = 3.3, RX0 = (X0 + X1) / 2, zc = (Z0 + Z1) / 2, SL = .7, RYY = WH + (Z1 - zc) * SL, th = .18;
  B.vis = 0; B.ao = 1;
  const wall = (x0, y0, z0, x1, y1, z1) => { mat(MAT.TEX, TX.CLAP, 1); col(C.white, 1); boxB(x0, y0, z0, x1, y1, z1); };
  mat(MAT.ROCK, TX.STONE, 80); col(0xb0aaa0); boxB(X0 - .05, -.4, Z0 - .05, X1 + .05, .12, Z1 + .05, 51);
  wall(X0, .1, Z0, X0 + th, WH, Z1); wall(X1 - th, .1, Z0, X1, WH, Z1); wall(X0, .1, Z0, X1, WH, Z0 + th);
  // south wall around two doorways, 2.7 wide and 2.55 high
  const D = [[-29.75, -27.05], [-24.95, -22.25]], DH = 2.55;
  wall(X0, .1, Z1 - th, D[0][0], WH, Z1); wall(D[0][1], .1, Z1 - th, D[1][0], WH, Z1); wall(D[1][1], .1, Z1 - th, X1, WH, Z1); wall(D[0][0], DH + .55, Z1 - th, D[0][1], WH, Z1); wall(D[1][0], DH + .55, Z1 - th, D[1][1], WH, Z1);
  for (const sx of [-1, 1]) { const x = sx > 0 ? X1 : X0; mat(MAT.TEX, TX.CLAP, 1); col(C.white); T3(x, WH, Z0, x, WH, Z1, x, RYY - .04, zc, sx, 0, 0); }
  mat(MAT.FLAT, 110, 1); col(C.trim); for (const x of [X0, X1]) for (const z of [Z0, Z1]) box(x, WH / 2, z, .2, WH, .2);
  // inside: floor, lining, ceiling
  mat(MAT.TEX, TX.PLASTER, 2); col(0x8c8a86, .22); Q(X0, .11, Z0, X1, .11, Z0, X1, .11, Z1, X0, .11, Z1, 0, 1, 0);
  mat(MAT.TEX, TX.PLANK, 2); col(0xb89a72, .16);
  Q(X0 + th + .01, .1, Z0, X0 + th + .01, .1, Z1, X0 + th + .01, WH, Z1, X0 + th + .01, WH, Z0, 1, 0, 0); Q(X1 - th - .01, .1, Z0, X1 - th - .01, .1, Z1, X1 - th - .01, WH, Z1, X1 - th - .01, WH, Z0, -1, 0, 0);
  Q(X0, .1, Z0 + th + .01, X1, .1, Z0 + th + .01, X1, WH, Z0 + th + .01, X0, WH, Z0 + th + .01, 0, 0, 1); Q(X0, WH, Z0, X1, WH, Z0, X1, WH, Z1, X0, WH, Z1, 0, -1, 0);
  // transoms that glow at night, and door trim
  for (const d of D) {
    onWall((d[0] + d[1]) / 2, DH + .08, Z1, 0, () => { mat(MAT.GLASS, 0); col(0xffffff); pane(-1.3, 0, 1.3, .42, .0); mat(MAT.FLAT, 110, 1); col(C.trim); for (let i = -2; i <= 2; i++) boxB(i * .52 - .02, 0, 0, i * .52 + .02, .42, .04); boxB(-1.4, .42, -.02, 1.4, .52, .08); boxB(-1.4, -.1, -.02, 1.4, 0, .08); });
    mat(MAT.FLAT, 110, 1); col(C.trim); boxB(d[0] - .12, .1, Z1, d[0], DH + .6, Z1 + .07); boxB(d[1], .1, Z1, d[1] + .12, DH + .6, Z1 + .07);
  }
  // carriage doors, hung at the jambs: the west pair stands well open, the east pair ajar
  const leaf = (hx, s, ang) => { PUSH(); TR(hx, .12, Z1 + .02); RY(-s * ang); const w = 1.33 * s;
    mat(MAT.TEX, TX.PLANK, 1); col(0xe2ddd0, 1); boxB(min(0, w), 0, -.05, max(0, w), DH - .06, .05);
    mat(MAT.FLAT, 110, 1); col(C.trim); for (const zz of [-.065, .065]) { boxB(min(0, w), 0, zz - .012, max(0, w), .14, zz + .012); boxB(min(0, w), DH - .2, zz - .012, max(0, w), DH - .06, zz + .012); boxB(min(0, w), 1.2, zz - .012, max(0, w), 1.32, zz + .012); }
    mat(MAT.METAL, 3); col(0x808080); for (const y of [.35, DH - .4]) boxB(min(0, w * .55), y, .03, max(0, w * .55), y + .06, .05);
    if (abs(ang) < .6) { TR(w / 2, 1.75, .05); wreath(.24); }
    POP(); };
  leaf(D[0][0], 1, 1.25); leaf(D[0][1], -1, 1.05); leaf(D[1][0], 1, .4); leaf(D[1][1], -1, .12);
  // living roof
  const moss = () => { mat(MAT.TEX, TX.MOSS, 4); col(0x8a8f6a, 1); };
  slab([X0 - .45, WH - .4 * SL, Z1 + .4], [X1 + .45, WH - .4 * SL, Z1 + .4], [X1 + .45, RYY, zc], [X0 - .45, RYY, zc], .22, moss, 0x6a6258);
  slab([X1 + .45, WH - .4 * SL, Z0 - .4], [X0 - .45, WH - .4 * SL, Z0 - .4], [X0 - .45, RYY, zc], [X1 + .45, RYY, zc], .22, moss, 0x6a6258);
  // cushions standing proud of the mat, thickest along the eaves and the ridge, so the roof's edge is soft
  { const rr = RNG(771); mat(MAT.TEX, TX.MOSS, 0); B.ao = 1; B.vis = VIS.NOTWINTER; // (under snow the roof is one smooth blanket)
    for (let i = 0; i < 330; i++) { const s = rr() < .5 ? 1 : -1, x = X0 - .4 + rr() * (X1 - X0 + .8), e = rr(), v = i < 80 ? rr() * .06 : i < 110 ? 1 - rr() * .04 : e, zE = s > 0 ? Z1 + .4 : Z0 - .4, z = mix(zE, zc, v), y = mix(WH - .4 * SL, RYY, v), r = .07 + rr() * rr() * .17;
      col([0x3f4c24, 0x485226, 0x364521, 0x4e5428][floor(rr() * 4)], .8); blob(x, y + r * .12, z, r * (1 + rr() * .8), r * .62, r * (1 + rr() * .4), rr() * 99, .3, 7, 5); } B.vis = 0; }
  mat(MAT.CARD, 6); col(C.trim); for (const sx of [-1, 1]) { const x = sx > 0 ? X1 + .47 : X0 - .47; strip(x, WH - .4 * SL, Z1 + .4, x, RYY, zc, 0, -.32, 0, sx, .2, 0); strip(x, RYY, zc, x, WH - .4 * SL, Z0 - .4, 0, -.32, 0, sx, .2, 0); }
  // cupola
  mat(MAT.TEX, TX.CLAP, 1); col(C.white); boxB(RX0 - .6, RYY - .5, zc - .6, RX0 + .6, RYY + .7, zc + .6, 51);
  slab([RX0 - .85, RYY + .7, zc + .85], [RX0 + .85, RYY + .7, zc + .85], [RX0, RYY + 1.35, zc], [RX0, RYY + 1.35, zc], .06, moss, 0x6a6258);
  slab([RX0 + .85, RYY + .7, zc - .85], [RX0 - .85, RYY + .7, zc - .85], [RX0, RYY + 1.35, zc], [RX0, RYY + 1.35, zc], .06, moss, 0x6a6258);
  slab([RX0 + .85, RYY + .7, zc + .85], [RX0 + .85, RYY + .7, zc - .85], [RX0, RYY + 1.35, zc], [RX0, RYY + 1.35, zc], .06, moss, 0x6a6258);
  slab([RX0 - .85, RYY + .7, zc - .85], [RX0 - .85, RYY + .7, zc + .85], [RX0, RYY + 1.35, zc], [RX0, RYY + 1.35, zc], .06, moss, 0x6a6258);
  mat(MAT.METAL, 0); col(0x808080); cyl(RX0, RYY + 1.3, zc, .02, .02, .7, 6); sph(RX0, RYY + 2.02, zc, .07, .07, .07, 8, 5);
  for (const z of [-2.4, -6]) { onWall(X1, 1.2, z, PI / 2, () => windowUnit(.9, 1.5, { shutters: true })); onWall(X0, 1.2, z, -PI / 2, () => windowUnit(.9, 1.5, { shutters: true })); }
  // inside: charging cradles on the back wall, each with an amber ring
  B.ao = .2;
  for (let i = 0; i < 5; i++) { const x = X0 + 1.3 + i * 1.05;
    mat(MAT.FLAT, 120, 2); col(0x3a3d42); boxB(x - .3, .5, Z0 + th, x + .3, 1.9, Z0 + th + .1); boxB(x - .34, .42, Z0 + th, x + .34, .5, Z0 + th + .5);
    mat(MAT.METAL, 0); col(0x808080); boxB(x - .26, .5, Z0 + th + .44, x + .26, .56, Z0 + th + .5);
    mat(MAT.EMIT, 3); col(0xffa030); PUSH(); TR(x, 1.25, Z0 + th + .12); RX(PI / 2); lathe([[.2, 0], [.24, .015], [.2, .03]], 14, 0, 0, 0); POP(); }
  // a brass parts cabinet
  mat(MAT.METAL, 0); col(0x808080); boxB(X1 - 3.4, .12, Z0 + th, X1 - 1.7, 2.05, Z0 + th + .45);
  col(0x606060); for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) boxB(X1 - 3.34 + c * .33, .2 + r * .3, Z0 + th + .45, X1 - 3.06 + c * .33, .44 + r * .3, Z0 + th + .47);
  // tool rack on the east wall
  mat(MAT.TEX, TX.PLANK, 2); col(0x5a4634); const tx = X1 - th - .03; Q(tx, 1.1, -6.6, tx, 1.1, -3.2, tx, 2.5, -3.2, tx, 2.5, -6.6, -1, 0, 0);
  for (let i = 0; i < 9; i++) { const z = -6.4 + i * .38, L = .5 + (i * 37 % 5) * .13; mat(MAT.METAL, i % 3 ? 3 : 0); col(0x808080); boxB(tx - .05, 2.35 - L, z - .02, tx - .02, 2.35, z + .02); mat(MAT.FLAT, 150, 2); col(i % 2 ? 0xa0522d : 0xd9b98a); boxB(tx - .06, 2.35 - L * .4, z - .035, tx - .015, 2.38, z + .035); }
  // the workbench, where one bot is being serviced under a lamp
  mat(MAT.TEX, TX.PLANK, 2); col(0x9a7448); boxB(X1 - 1.25, .9, -3, X1 - th - .02, .98, -.9); for (const z of [-2.9, -1]) for (const x of [X1 - 1.2, X1 - .3]) boxB(x - .04, .12, z - .04, x + .04, .9, z + .04);
  mat(MAT.FLAT, 60, 3); col(C.cream); PUSH(); TR(X1 - .75, 1.0, -1.95); sph(0, .12, 0, .34, .2, .26, 12, 6); RZ(-.9); TR(.1, .32, 0); sph(0, 0, 0, .33, .12, .25, 12, 5); POP();
  mat(MAT.METAL, 0); col(0x808080); cyl(X1 - .75, .99, -1.95, .2, .2, .05, 12); for (let i = 0; i < 5; i++) cyl(X1 - 1.05 + i * .09, .98, -1.3 - i * .05, .012, .012, .12 + i * .02, 5);
  mat(MAT.METAL, 3); col(0x808080); tube([X1 - .3, .98, -2.7, .015, X1 - .3, 1.5, -2.7, .015, X1 - .55, 1.7, -2.4, .015], 5);
  mat(MAT.EMIT, 3); col(0xfff0c8); sph(X1 - .58, 1.66, -2.36, .06, .04, .06, 8, 4);
  B.ao = 1;
}

function buildTeaHouse() {
  const X0 = 12.4, X1 = 19.6, Z0 = -28.6, Z1 = -22.8, FL = .5, WH = 3.1, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
  B.vis = 0; B.ao = 1;
  // platform and veranda on short posts
  mat(MAT.TEX, TX.PLANK, 1); col(0x8a6444); boxB(X0 - 1.1, FL - .1, Z0 - .2, X1 + .2, FL, Z1 + 1.1);
  mat(MAT.ROCK, TX.STONE, 90); col(0x9a958b); for (let x = X0 - .9; x <= X1 + .1; x += 1.6) for (const z of [Z0, cz, Z1 + .9]) cyl(x, -.2, z, .16, .14, FL + .1, 8);
  boxB(cx - .8, -.1, Z1 + 1.1, cx + .8, .22, Z1 + 1.6);
  // timber frame with plaster and paper screens
  const P = [X0, X0 + 1.8, X0 + 3.6, X1 - 1.8, X1];
  mat(MAT.TEX, TX.PLANK, 1); col(C.dark);
  for (const x of P) for (const z of [Z0, Z1]) box(x, (FL + WH) / 2, z, .16, WH - FL, .16);
  for (const z of [cz]) for (const x of [X0, X1]) box(x, (FL + WH) / 2, z, .16, WH - FL, .16);
  boxB(X0 - .1, WH - .2, Z1 - .09, X1 + .1, WH, Z1 + .09); boxB(X0 - .1, WH - .2, Z0 - .09, X1 + .1, WH, Z0 + .09); boxB(X0 - .09, WH - .2, Z0, X0 + .09, WH, Z1); boxB(X1 - .09, WH - .2, Z0, X1 + .09, WH, Z1);
  boxB(X0, FL, Z1 - .05, X1, FL + .12, Z1 + .05);
  mat(MAT.TEX, TX.PLASTER, 0); col(0xe6dcc6); boxB(X0, FL, Z0 - .03, X1, WH - .2, Z0 + .03); boxB(X0 - .03, FL, Z0, X0 + .03, WH - .2, Z1); boxB(X1 - .03, FL, Z0, X1 + .03, WH - .2, cz);
  boxB(X0, 2.5, Z1 - .03, X1, WH - .2, Z1 + .03);
  // south face: paper screens either side of an open middle bay; east: one screen
  const shoji = (x0, x1, z) => { mat(MAT.GLASS, 1); col(0xffffff); PUSH(); TR(0, 0, z); pane(x0, FL + .12, x1, 2.5, 0); B.ds = true; pane(x0, FL + .12, x1, 2.5, -.01); B.ds = false; mat(MAT.TEX, TX.PLANK, 1); col(C.dark); const n = round((x1 - x0) / .3);
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; boxB(x - .012, FL + .12, .0, x + .012, 2.5, .025); } for (let j = 0; j <= 5; j++) { const y = FL + .12 + (2.38 - FL) * j / 5; boxB(x0, y - .012, 0, x1, y + .012, .025); } POP(); };
  shoji(P[0] + .08, P[1] - .08, Z1); shoji(P[3] + .08, P[4] - .08, Z1); shoji(P[1] + .08, P[1] + .75, Z1); shoji(P[3] - .75, P[3] - .08, Z1);
  PUSH(); TR(X1, 0, cz); RY(PI / 2); TR(-X1, 0, 0); shoji(X1 - (Z1 - cz) + .1, X1 - .1, 0); POP();
  // inside: floor, a workbench with a bot's frame on it
  mat(MAT.TEX, TX.WEAVE, 2); col(0xb9a878, .3); Q(X0, FL + .01, Z0, X1, FL + .01, Z0, X1, FL + .01, Z1, X0, FL + .01, Z1, 0, 1, 0);
  mat(MAT.TEX, TX.PLANK, 2); col(0x6a4a30, .25); Q(X0, WH - .25, Z0, X1, WH - .25, Z0, X1, WH - .25, Z1, X0, WH - .25, Z1, 0, -1, 0);
  B.ao = .3; B.vis = VIS.NOHOLIDAY;
  mat(MAT.TEX, TX.PLANK, 2); col(0x9a7448); boxB(cx - 1.5, FL + .78, Z0 + .5, cx + 1.5, FL + .85, Z0 + 1.4); for (const x of [cx - 1.4, cx + 1.4]) boxB(x - .05, FL, Z0 + .55, x + .05, FL + .78, Z0 + 1.35);
  mat(MAT.FLAT, 60, 3); col(C.cream); sph(cx - .5, FL + 1.05, Z0 + .95, .3, .2, .24, 12, 6); mat(MAT.METAL, 0); col(0x808080); for (let i = 0; i < 3; i++) tube([cx + .3 + i * .25, FL + .86, Z0 + .8, .018, cx + .35 + i * .25, FL + 1.3, Z0 + .95, .014, cx + .5 + i * .25, FL + 1.5, Z0 + 1.2, .01], 5);
  mat(MAT.EMIT, 8); col(0x7fe8ff); cyl(cx + 1.1, FL + .86, Z0 + .9, .12, .12, .02, 10);
  // at Christmas: a feast table, garlands and golden light
  B.vis = VIS.HOLIDAY;
  mat(MAT.FLAT, 150, 2); col(0xb5221c); boxB(cx - 1.4, FL + .5, Z0 + 1.6, cx + 1.4, FL + .55, Z0 + 2.9); mat(MAT.TEX, TX.PLANK, 2); col(0x5a3a22); for (const x of [cx - 1.3, cx + 1.3]) for (const z of [Z0 + 1.7, Z0 + 2.8]) boxB(x - .05, FL, z - .05, x + .05, FL + .5, z + .05);
  mat(MAT.FLAT, 110, 2); col(0xa5622a); sph(cx, FL + .68, Z0 + 2.25, .3, .16, .2, 10, 5); col(0xf1e8d6); for (let i = 0; i < 6; i++) cyl(cx - 1.1 + i * .44, FL + .55, Z0 + (i & 1 ? 1.85 : 2.65), .13, .13, .015, 10);
  col(C.red); for (let i = 0; i < 4; i++) sph(cx - .9 + i * .6, FL + .62, Z0 + 2.25 + (i & 1 ? .25 : -.25), .07, .07, .07, 8, 5);
  col(C.cream); for (let i = 0; i < 3; i++) { cyl(cx - .6 + i * .6, FL + .55, Z0 + 2.25, .015, .015, .22, 5); } mat(MAT.EMIT, 4); col(0xffb45a); for (let i = 0; i < 3; i++) sph(cx - .6 + i * .6, FL + .81, Z0 + 2.25, .02, .045, .02, 6, 4);
  mat(MAT.CARD, 7); col(0x2f6a2c); B.ao = 1;
  for (let i = 0; i < 4; i++) { const a = P[i] + .1, b = P[i + 1] - .1; for (let k = 0; k < 5; k++) { const u0 = k / 5, u1 = (k + 1) / 5; strip(a + (b - a) * u0, 2.86 - .22 * sin(u0 * PI), Z1 + .12, a + (b - a) * u1, 2.86 - .22 * sin(u1 * PI), Z1 + .12, 0, -.26, 0, 0, .3, 1, .5); } }
  onWall(cx - 1.3, FL + 1.5, Z1 + .1, 0, () => wreath(.24)); onWall(cx + 1.3, FL + 1.5, Z1 + .1, 0, () => wreath(.24));
  B.vis = 0; B.ao = 1;
  // a hipped tile roof with deep eaves that lift at the corners
  const ov = 1.5, ex0 = X0 - ov, ex1 = X1 + ov, ez0 = Z0 - ov, ez1 = Z1 + ov, EY = WH - .05, RYY = WH + 2.35, rh = 1.7, tile = () => { mat(MAT.TEX, TX.KAWARA, 1); col(0x4a5058, 1); };
  const rp = (x, z, t) => { // t: 0 at the eave, 1 at the ridge
    const cl = abs(x - cx) > abs(ex1 - cx) - .01 && abs(z - cz) > abs(ez1 - cz) - .01; return [x, mix(EY, RYY, t) - .5 * sin(t * PI) * .55 + (t < .01 && cl ? .32 : 0), z]; };
  const NSEG = 4, hip = (e0, e1, r0, r1) => { for (let i = 0; i < NSEG; i++) { const t0 = i / NSEG, t1 = (i + 1) / NSEG, L = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
    const a = L(e0, r0, t0), b = L(e1, r1, t0), c = L(e1, r1, t1), d = L(e0, r0, t1); slab(rp(a[0], a[1], t0), rp(b[0], b[1], t0), rp(c[0], c[1], t1), rp(d[0], d[1], t1), i ? .05 : .14, tile, 0x3a2a1e); } };
  hip([ex0, ez1], [ex1, ez1], [cx - rh, cz], [cx + rh, cz]); hip([ex1, ez0], [ex0, ez0], [cx + rh, cz], [cx - rh, cz]);
  hip([ex1, ez1], [ex1, ez0], [cx + rh, cz], [cx + rh, cz]); hip([ex0, ez0], [ex0, ez1], [cx - rh, cz], [cx - rh, cz]);
  mat(MAT.FLAT, 120); col(0x3a4046); box(cx, RYY + .05, cz, rh * 2 + .5, .2, .26);
  mat(MAT.TEX, TX.PLANK, 1); col(C.dark, .5); for (let x = ex0 + .3; x < ex1; x += .6) { boxB(x - .04, EY - .16, Z1, x + .04, EY - .06, ez1 - .05); boxB(x - .04, EY - .16, ez0 + .05, x + .04, EY - .06, Z0); }
  for (let z = Z0 + .3; z < Z1; z += .6) { boxB(X1, EY - .16, z - .04, ex1 - .05, EY - .06, z + .04); boxB(ex0 + .05, EY - .16, z - .04, X0, EY - .06, z + .04); }
  B.ao = 1;
}
