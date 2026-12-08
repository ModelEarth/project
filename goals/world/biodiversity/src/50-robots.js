// The fleet. None has wheels or tracks: they walk, stalk on stilts or hover. Cream ceramic, brushed brass and wood, each with
// a thin status ring: green at work, amber while it charges. Every pose is a plain function of time.
const BOTS = [], _m = m4(), _m2 = m4(), _pa = new Float32Array(4);
const ceramic = () => { mat(MAT.FLAT, 84, 5); col(C.cream); }, brass = () => { mat(MAT.METAL, 0); col(0x808080); }, woodm = () => { mat(MAT.TEX, TX.PLANK, 1); col(0x9a6a42); B.uvs = 4; }, rubber = () => { mat(MAT.FLAT, 200); col(0x2a2a2c); };
function ringMesh(r, th = .012) { return proto('ring' + r, () => { mat(MAT.EMIT, 1); col(0xffffff); lathe([[r, -th], [r + th * 1.4, 0], [r, th], [r - th * .8, 0], [r, -th]], 20, 0, 0, 0); }); }
// A closed route: points, then where a distance along it is
function route(pts) { const L = [0]; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; L.push(L[i] + hypot(b[0] - a[0], b[1] - a[1])); } return { pts, L, len: L[pts.length] }; }
function routeAt(R, d, o) {
  d = ((d % R.len) + R.len) % R.len; let i = 0; while (R.L[i + 1] < d) i++;
  const a = R.pts[i], b = R.pts[(i + 1) % R.pts.length], f = (d - R.L[i]) / (R.L[i + 1] - R.L[i]); o[0] = mix(a[0], b[0], f); o[1] = mix(a[1], b[1], f); o[2] = atan2(-(b[1] - a[1]), b[0] - a[0]);
}
// Step along a route: move for `mv` seconds, then work for `wk`. Leaves the distance in _st[0] and the work phase (0..1, or -1) in _st[1]
const _st = [0, 0];
function stepWork(t, mv, wk, stride) { const T = mv + wk, k = floor(t / T), u = t - k * T; _st[0] = (k + sstep(0, 1, min(u / mv, 1))) * stride; _st[1] = u > mv ? (u - mv) / wk : -1; }
const angLerp = (a, b, t) => a + ((((b - a) % TAU) + TAU * 1.5) % TAU - PI) * t;
// Shared by every bot: ease between its work and its charging spot, set the ring's color, add its light
function botBase(ob, b, t, dt, wx, wz, wyaw, hover) {
  const se = S.holiday ? 4 : S.season, act = b.active[se] ? 1 : 0; b.k += (act - b.k) * (1 - exp(-dt * 1.4)); if (dt === 0) b.k = act;
  const k = sstep(0, 1, b.k), x = mix(b.rest[0], wx + ob.ox, k), z = mix(b.rest[1], wz + ob.oz, k), yaw = angLerp(b.rest[2], wyaw, k);
  ob.x = x; ob.z = z; ob.yaw = yaw; ob.y = groundY(x, z) + hover * ob.s;
  mTRS(ob.m, x, ob.y, z, yaw, ob.s);
  const on = b.k > .5, gold = S.holiday && b.type === 3, r = b.ring.t; r[0] = on ? (gold ? 1 : .25) : 1; r[1] = on ? (gold ? .7 : 1) : .55; r[2] = on ? (gold ? .25 : .4) : .1; r[4] = b.ph;
  const nk = (.12 + .88 * S.nightK) * b.lum * (on ? 1 : .5), c = on ? b.lc : AMBER;
  pushLight(x, ob.y + b.lh * ob.s, z, b.lr, c[0] * nk, c[1] * nk, c[2] * nk, b.glow * S.nightK);
  return k;
}
const AMBER = [1, .55, .12];
const part = (mesh, flags) => dyn(mesh, flags);
// m = parent * T(x,y,z)
function child(o, parent, x, y, z) { mCopy(o, parent); return mT(o, x, y, z); }

function buildBots() {
  B.uvs = 1;
  // ---- planter: a tortoise on four padded legs, a brass seed carousel on its back and a dibber beneath
  const tBody = proto('tortoise', () => {
    ceramic(); sph(0, .3, 0, .44, .25, .35, 16, 9);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; sph(cos(a) * .2, .47, sin(a) * .16, .13, .06, .11, 8, 4); } sph(0, .5, 0, .14, .06, .12, 8, 4);
    woodm(); PUSH(); SC(1, 1, .8); lathe([[.4, .19], [.455, .22], [.455, .27], [.42, .29]], 20, 0, 0, 0); POP();
    ceramic(); tube([.38, .3, 0, .07, .5, .34, 0, .06], 8); sph(.58, .36, 0, .1, .085, .085, 10, 6); tube([-.4, .28, 0, .04, -.52, .22, 0, .012], 6);
    rubber(); for (const s of [-1, 1]) sph(.64, .39, s * .05, .02, .02, .02, 6, 4);
    brass(); lathe([[.09, 0], [.105, .012], [.09, .024]], 12, .675, .33, 0); cyl(0, .53, 0, .1, .1, .03, 12); B.uvs = 1; });
  const tLeg = proto('tleg', () => { ceramic(); cyl(0, -.2, 0, .055, .07, .2, 8, 0); sph(0, 0, 0, .075, .06, .075, 8, 5); rubber(); sph(0, -.2, 0, .075, .04, .075, 8, 4); });
  const tCar = proto('tcar', () => { brass(); cyl(0, 0, 0, .19, .19, .045, 16); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; cyl(cos(a) * .14, .045, sin(a) * .14, .028, .028, .05, 8); } woodm(); cyl(0, .045, 0, .06, .05, .07, 10); B.uvs = 1; });
  const tDib = proto('tdib', () => { brass(); cyl(0, -.2, 0, .012, .02, .2, 6, 0); cyl(0, -.26, 0, .0, .012, .06, 6, 0); });
  const tRing = ringMesh(.47);
  // ---- waterer: a heron on stilt legs, a long neck in four joints, a brass beak that mists
  const hBody = proto('heron', () => { ceramic(); sph(0, 0, 0, .3, .15, .15, 14, 8); tube([-.24, .02, 0, .09, -.5, -.06, 0, .02], 8); woodm(); PUSH(); RZ(PI / 2); lathe([[.152, -.06], [.158, 0], [.152, .06]], 14, 0, 0, 0); POP(); brass(); for (const s of [-1, 1]) sph(.02, -.1, s * .09, .045, .045, .04, 8, 5); B.uvs = 1; });
  const hUp = proto('hup', () => { brass(); tube([0, 0, 0, .018, 0, -.5, 0, .014], 6); sph(0, -.5, 0, .028, .028, .028, 8, 5); });
  const hLow = proto('hlow', () => { ceramic(); tube([0, 0, 0, .014, 0, -.55, 0, .011], 6); brass(); sph(0, -.55, 0, .02, .02, .02, 6, 4); for (const a of [-.6, 0, .6, 3.14]) tube([0, -.55, 0, .013, cos(a) * (a > 3 ? .07 : .15), -.565, sin(a) * .15, .007], 4); });
  const hNeck = proto('hneck', () => { ceramic(); tube([0, 0, 0, .034, .19, 0, 0, .03], 8); brass(); sph(0, 0, 0, .04, .04, .04, 8, 5); });
  const hScarf = proto('hscarf', () => { B.vis = VIS.HOLIDAY; mat(MAT.TEX, TX.WEAVE, 2); col(C.red); B.uvs = 6; PUSH(); RZ(PI / 2); lathe([[.045, -.05], [.058, -.02], [.058, .03], [.045, .06]], 10, 0, 0, 0); POP(); boxB(.0, -.2, .03, .05, 0, .05); col(0xf4f0e6); boxB(.0, -.22, .03, .05, -.2, .05); B.uvs = 1; B.vis = 0; });
  const hHead = proto('hhead', () => { ceramic(); sph(.04, 0, 0, .07, .05, .045, 10, 6); brass(); tube([.08, 0, 0, .022, .36, -.01, 0, .006], 6); rubber(); for (const s of [-1, 1]) sph(.06, .02, s * .04, .012, .012, .01, 6, 4); });
  const hRing = ringMesh(.2, .008);
  // ---- fertilizer: a river stone that hovers, a glass hopper showing the feed
  const fBody = proto('pod', () => { ceramic(); col(0xd6ccb6); blob(0, .01, 0, .37, .19, .28, 7.7, .085, 18, 10); brass(); lathe([[.16, -.15], [.19, -.13], [.1, -.17]], 14, 0, 0, 0); lathe([[.17, .1], [.19, .13], [.17, .14]], 14, 0, 0, 0);
    mat(MAT.EMIT, 11); col(0xe8962a); for (let i = 0; i < 9; i++) { const a = i * 2.4; sph(cos(a) * .07 * (i % 3), .15 + (i % 2) * .03, sin(a) * .07 * (i % 3), .05, .04, .05, 6, 4); } });
  const fGlass = (() => { const m = meshBegin(); mIdent(B.M); mat(MAT.TGLASS, 2); col(0xffffff); B.ds = true; sph(0, .12, 0, .165, .15, .165, 14, 7); B.ds = false; return meshEnd(m); })();
  const fRing = ringMesh(.215, .011);
  // ---- weeder: palm-sized, spider-legged, with pincers and a blinking light
  const wBody = proto('weeder', () => { ceramic(); sph(0, .05, 0, .075, .032, .05, 10, 6); brass(); for (const s of [-1, 1]) tube([.06, .045, s * .02, .008, .1, .04, s * .03, .006, .125, .04, s * .012, .002], 4); mat(MAT.EMIT, 5); col(0xffffff); sph(-.02, .083, 0, .014, .01, .014, 6, 4); });
  const wLegs = [0, 1].map(k => proto('wlegs' + k, () => { brass(); for (let i = 0; i < 3; i++) { const s = (i + k) & 1 ? 1 : -1, x = -.045 + i * .045; tube([x, .05, s * .03, .005, x + (i - 1) * .02, .085, s * .085, .004, x + (i - 1) * .035, 0, s * .12, .003], 4); } }));
  // ---- harvester: a tall tripod with two woven-basket arms
  const vBody = proto('tripod', () => { ceramic(); sph(0, 0, 0, .2, .26, .2, 14, 8); woodm(); lathe([[.19, -.1], [.215, -.06], [.19, -.02]], 16, 0, 0, 0); brass(); lathe([[.1, .2], [.12, .24], [.05, .3], [0, .31]], 12, 0, 0, 0); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; sph(cos(a) * .17, -.14, sin(a) * .17, .05, .05, .05, 8, 5); } rubber(); sph(.19, .06, 0, .03, .045, .07, 8, 5); B.uvs = 1; });
  const vUp = proto('vup', () => { ceramic(); tube([0, 0, 0, .045, 0, -.5, 0, .04, 0, -1.1, 0, .03], 8); brass(); sph(0, -1.1, 0, .052, .052, .052, 8, 5); cyl(0, -.12, 0, .05, .05, .05, 8); });
  const vLow = proto('vlow', () => { woodm(); col(0x74492c); tube([0, 0, 0, .034, 0, -1.18, 0, .022], 8); B.uvs = 1; brass(); cyl(0, -1.2, 0, .03, .03, .05, 8); lathe([[.03, -1.2], [.1, -1.235], [.11, -1.255], [0, -1.255]], 12, 0, 0, 0); rubber(); cyl(0, -1.268, 0, .1, .1, .013, 12); });
  const vArm = proto('varm', () => { brass(); tube([0, 0, 0, .018, .5, 0, 0, .014], 6); sph(.5, 0, 0, .025, .025, .025, 6, 4); });
  const vFore = proto('vfore', () => {
    woodm(); tube([0, 0, 0, .014, .42, 0, 0, .012], 6); B.uvs = 1;
    mat(MAT.TEX, TX.WEAVE); col(0xb89058); B.ds = true; lathe([[.07, -.2], [.15, -.16], [.19, 0], [.2, .03]], 14, .5, 0, 0); B.ds = false; lathe([[0, -.2], [.07, -.2]], 14, .5, 0, 0);
    B.vis = VIS.AUTUMN; mat(MAT.FLAT, 90, 1); for (let i = 0; i < 7; i++) { const a = i * 2.4; col([0xc8281c, 0xe8761a, 0x5a2a5e][i % 3]); sph(.5 + cos(a) * .09 * (i ? 1 : 0), -.02 + (i % 2) * .03, sin(a) * .09 * (i ? 1 : 0), .055, .052, .055, 6, 4); }
    B.vis = VIS.HOLIDAY; mat(MAT.CARD, 7); col(0x2f6a2c); for (let i = 0; i < 4; i++) { const a = i * 1.6; card(.5 + cos(a) * .06, .06, sin(a) * .06, cos(a) * .2, .08, sin(a) * .2, -sin(a) * .08, .02, cos(a) * .08, 0, 1, 0); }
    mat(MAT.FLAT, 120); col(C.red); box(.46, .02, .03, .12, .1, .12); col(C.gold); box(.46, .02, .03, .125, .03, .125); col(0xf4f0e6); box(.56, .01, -.05, .1, .08, .1); col(C.red); box(.56, .01, -.05, .03, .085, .105); B.vis = 0; });
  const vRing = ringMesh(.22, .01);
  // ---- precision drone
  const dBody = proto('drone', () => { ceramic(); sph(0, 0, 0, .09, .05, .09, 12, 6); brass(); cyl(0, -.1, 0, .006, .012, .06, 6); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .78, x = cos(a) * .16, z = sin(a) * .16; tube([cos(a) * .07, 0, sin(a) * .07, .01, x, .01, z, .008], 4); lathe([[.062, -.012], [.07, 0], [.062, .012], [.058, 0], [.062, -.012]], 12, x, .02, z); } });
  const dRot = proto('drot', () => { mat(MAT.FLAT, 120); col(0x3a3a3e); box(0, 0, 0, .11, .004, .014); box(0, 0, 0, .014, .004, .11); });
  const dRing = ringMesh(.1, .006);

  const mk = (type, body, x, z, o) => {
    const ob = addObj('robot', body, x, z, { glass: o.glass, top: o.top, s: o.s });
    const b = Object.assign({ type, k: 1, ph: BOTS.length * 1.7, active: [1, 1, 1, 0, 0], rest: [-27, -6, 0], lc: [.3, 1, .45], lr: 4, lh: .4, lum: 1.4, glow: 0, parts: [], ring: null }, o);
    b.ring = part(o.ringMesh, F_MAIN | F_REFL); ob.b = b; ob.bot = o.fn; BOTS.push(ob); return ob;
  };
  const P = (ob, mesh, n = 1) => { const a = []; for (let i = 0; i < n; i++) a.push(part(mesh)); ob.b.parts.push(a); return a; };

  // planters work the kitchen garden; both are out in spring
  const fnPlanter = (ob, t, dt) => {
    const b = ob.b; stepWork(t + b.ph * 3, 3.2, 2.6, 1.1); routeAt(b.route, _st[0] * .9, _pa);
    const k = botBase(ob, b, t, dt, _pa[0], _pa[1], _pa[2], 0), wk = _st[1], walk = wk < 0 ? k : 0, ph = t * 5 + b.ph;
    mT(ob.m, 0, sin(ph * 2) * .008 * walk, 0);
    for (let i = 0; i < 4; i++) { const m = child(b.parts[0][i].m, ob.m, i & 1 ? .25 : -.25, .22, i & 2 ? .2 : -.2); mRZ(m, sin(ph + (i === 0 || i === 3 ? 0 : PI)) * .4 * walk); }
    child(b.parts[1][0].m, ob.m, 0, .545, 0); mRY(b.parts[1][0].m, wk >= 0 ? wk * PI * .5 + floor(t / 5.8) * .785 : floor(t / 5.8) * .785);
    child(b.parts[2][0].m, ob.m, .1, .27 - (wk >= 0 ? sin(wk * PI) * .17 : 0), 0);
    child(b.ring.m, ob.m, 0, .2, 0); mS(b.ring.m, 1, 1, .8);
  };
  const KG = route([[-41.6, 40.6], [-25.2, 40.6], [-25.2, 36.3], [-41.6, 36.3]]), KG2 = route([[-25.2, 40.7], [-41.6, 40.7], [-41.6, 45.1], [-25.2, 45.1]]);
  const PB = route([[-7.4, 3.9], [-2.2, 4], [2.2, 4], [7.4, 3.9], [7.4, 5], [2.2, 5.1], [-2.2, 5.1], [-7.4, 5]]); // the border below the porch
  [[KG, [1, 1, 1, 0, 0], [-29.7, -7.25, -PI / 2]], [KG2, [1, 0, 0, 0, 0], [-28.65, -7.25, -PI / 2]], [PB, [1, 1, 1, 0, 0], [-27.6, -7.25, -PI / 2]]].forEach(([rt, act, rest]) => { const ob = mk(0, tBody, 0, 0, { fn: fnPlanter, ringMesh: tRing, route: rt, active: act, rest, lc: [.25, 1, .4], top: .6 }); P(ob, tLeg, 4); P(ob, tCar); P(ob, tDib); });

  // the heron stalks the granite path and bows to mist the bonsai
  const HR = route([[20.6, 9.7], [23.6, 12.7], [25.9, 14.3], [26.6, 17.6], [25.9, 20.6], [23.2, 22.6], [20.6, 22.9], [19.5, 20.6], [19.1, 16], [19.5, 11.6]]);
  const fnHeron = (ob, t, dt) => {
    const b = ob.b, hol = S.holiday; stepWork(t + 2, 4, 5, 2.6); routeAt(b.route, _st[0], _pa);
    const k = botBase(ob, b, t, dt, _pa[0], _pa[1], _pa[2], 1.06), wk = hol ? -1 : _st[1], walk = wk < 0 && !hol ? k : 0, ph = t * 3.2, dip = wk >= 0 ? sstep(0, .25, wk) - sstep(.8, 1, wk) : 0;
    mT(ob.m, 0, sin(ph * 2) * .012 * walk - dip * .06, 0); mRZ(ob.m, -dip * .16);
    for (let i = 0; i < 2; i++) { const a = sin(ph + i * PI) * .42 * walk, lift = max(0, cos(ph + i * PI)) * .7 * walk, u = child(b.parts[0][i].m, ob.m, .02, -.1, i ? .09 : -.09); mRZ(u, a + .12 + lift * .4 + dip * .16); const l = child(b.parts[1][i].m, u, 0, -.5, 0); mRZ(l, -lift - .12 - (a + lift * .4) * .5); }
    // neck: an S at rest, reaching down and forward to mist
    const A = [mix(1.15, .5, dip), mix(.45, -.55, dip), mix(-.55, -.6, dip), mix(-.75, -.45, dip)], sw = sin(t * .7) * .06;
    let par = ob.m, px = .26, py = .05;
    for (let i = 0; i < 4; i++) { const m = child(b.parts[2][i].m, par, px, py, 0); mRZ(m, A[i] + sw * (i + 1) * .3); if (i === 0) mRY(m, sin(t * .5) * .12); par = m; px = .19; py = 0; }
    const h = child(b.parts[3][0].m, par, .19, 0, 0); mRZ(h, mix(-.35, -.3, dip));
    child(b.parts[4][0].m, b.parts[2][1].m, .08, 0, 0);
    child(b.ring.m, ob.m, 0, 0, 0); mRZ(b.ring.m, PI / 2); mT(b.ring.m, 0, -.12, 0);
    // where the beak's tip is, for the mist
    b.tip[0] = h[0] * .37 + h[12]; b.tip[1] = h[1] * .37 + h[13]; b.tip[2] = h[2] * .37 + h[14]; b.tip[3] = wk >= 0 ? sstep(.1, .25, wk) - sstep(.75, .85, wk) : 0; b.tip[4] = h[0]; b.tip[5] = h[1]; b.tip[6] = h[2];
  };
  { const ob = mk(1, hBody, 0, 0, { fn: fnHeron, ringMesh: hRing, route: HR, active: [1, 1, 1, 0, 1], rest: [-24.2, -6.4, -1], lc: [.35, .7, 1], lr: 6, lh: 1.3, lum: 2.4, glow: .8, top: 1.75, tip: new Float32Array(7) });
    ob.b.hol = [3.4, 5.4, .9]; P(ob, hUp, 2); P(ob, hLow, 2); P(ob, hNeck, 4); P(ob, hHead); P(ob, hScarf); DYN.heron = ob; }

  // the fertilizer pod drifts over the lawn and the beds
  const FR = route([[-13, 12], [-3, 10.5], [8, 13], [10.5, 24], [1, 29.5], [-12, 27.5], [-17, 19]]);
  const fnPod = (ob, t, dt) => { const b = ob.b; routeAt(b.route, t * .55, _pa); botBase(ob, b, t, dt, _pa[0], _pa[1], _pa[2], .55 + sin(t * 1.3) * .05);
    mRX(ob.m, sin(t * .9) * .05); mRZ(ob.m, sin(t * 1.1 + 1) * .04); child(b.ring.m, ob.m, 0, -.135, 0); };
  DYN.pod = mk(2, fBody, 0, 0, { fn: fnPod, ringMesh: fRing, glass: fGlass, route: FR, rest: [-27.6, -7.2, 0], lc: [1, .62, .2], lr: 5, lh: .1, lum: 2, glow: .5, top: .45 });

  // weeders scurry in pairs along the path edges; in winter one pair clears the walk
  const fnWeeder = (ob, t, dt) => { const b = ob.b; stepWork(t * 1.3 + b.ph, 2.2, 1.4, .8); routeAt(b.route, _st[0] - b.lag, _pa);
    const k = botBase(ob, b, t, dt, _pa[0] + sin(t * 2 + b.ph) * .03, _pa[1], _pa[2] + sin(t * 3 + b.ph) * .15, 0), run = _st[1] < 0 ? k : .15, ph = t * 22 + b.ph;
    mT(ob.m, 0, .012 + abs(sin(ph)) * .006 * run, 0);
    for (let i = 0; i < 2; i++) { const m = mCopy(b.parts[0][i].m, ob.m); mRY(m, sin(ph + i * PI) * .3 * run); mT(m, 0, max(0, sin(ph + i * PI + 1.57)) * .012 * run, 0); }
    mCopy(b.ring.m, ob.m); b.ring.t[3] = -1; };
  const WR = [route([[-17, 8.25], [-8, 7.45], [0, 7.05], [8, 7.65], [14.6, 7.1], [14.6, 4.95], [8, 5.55], [0, 4.95], [-8, 5.35], [-17, 6.15]]), route([[18.1, 16], [19.1, 24], [21.6, 31], [23.1, 38], [24.9, 38], [23.4, 31], [20.9, 24], [19.9, 16]]),
    route([[20, 14.4], [25.2, 14.6], [25.4, 20.6], [20.1, 20.8]]), route([[12, 2], [12.2, -6], [12.6, -14], [14.2, -14], [13.8, -6], [13.4, 2]]),
    route([[29.2, 2.2], [32.2, .4], [33.4, -5], [33, -10], [34.2, -10], [34.4, -5], [33, 1.2], [29.6, 3.2]])];
  WR.forEach((rt, i) => [0, 1].forEach(j => { const ob = mk(3, wBody, 0, 0, { fn: fnWeeder, ringMesh: wBody, route: rt, lag: j * .32, active: i ? [1, 1, 1, 0, 0] : [1, 1, 1, 1, 1], rest: [-25.6 + i * .3, -7.3 + j * .25, 1.2], lc: [.5, 1, .5], lr: 1.6, lh: .1, lum: .9, top: .12, s: 1.7 }); ob.b.ph += j * .9; P(ob, wLegs[0]); ob.b.parts[0].push(part(wLegs[1])); if (!i && !j) DYN.plow = ob; }));

  // harvesters stride the orchard, reaching into the trees; at Christmas they carry boughs and parcels up the walk
  const fnHarv = (ob, t, dt) => {
    const b = ob.b, hol = S.holiday, R = hol ? b.route2 : b.route; stepWork(t + b.ph * 2, 5, 4.5, 3.4); routeAt(R, _st[0] * .8 + b.ph * 3, _pa);
    const k = botBase(ob, b, t, dt, _pa[0], _pa[1], _pa[2], 2.05), wk = hol ? -1 : _st[1], walk = wk < 0 ? k : 0, ph = t * 1.9, crouch = (1 - k) * .5;
    mT(ob.m, 0, sin(ph * 3) * .02 * walk - crouch, 0); mRZ(ob.m, sin(ph * 1.5) * .02 * walk);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5, sw = sin(ph + i * 2.094) * walk, lift = max(0, cos(ph + i * 2.094)) * walk;
      const u = child(b.parts[0][i].m, ob.m, 0, -.14, 0); mRY(u, -a); mT(u, .17, 0, 0); mRZ(u, .62 + sw * .1 + lift * .12 + crouch * .5);
      const l = child(b.parts[1][i].m, u, 0, -1.1, 0); mRZ(l, -.78 - sw * .1 - lift * .3 - crouch * .9); }
    const reach = wk >= 0 ? sstep(0, .3, wk) - sstep(.75, 1, wk) : 0;
    for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, u = child(b.parts[2][i].m, ob.m, .05, .05, s * .19); mRY(u, -s * mix(.5, .25, reach)); mRZ(u, mix(-.75, .55, reach * (i ? 1 : .6 + .4 * sin(t * 1.4)))); const f = child(b.parts[3][i].m, u, .5, 0, 0); mRZ(f, mix(.75, -.55, reach) + sin(t * 1.1 + i) * .03); }
    child(b.ring.m, ob.m, 0, -.06, 0);
  };
  const HRt = [route([[-41, 18], [-31, 18], [-31, 23], [-41, 23]]), route([[-30, 28], [-27.5, 20], [-28, 10], [-29.6, 4.6], [-32.6, 3.8], [-36.2, 3.6], [-34.6, 8.5], [-33.4, 14], [-33.6, 20], [-35, 27]])], HR2 = route([[-24, 9.2], [-10, 8.2], [0, 7.6], [0, 4.6], [-10, 5], [-24, 6.6]]);
  HRt.forEach((rt, i) => { const ob = mk(4, vBody, 0, 0, { fn: fnHarv, ringMesh: vRing, route: rt, route2: HR2, active: [i, 1, 1, 0, 1], rest: [-33.2 + i * 1.4, 2.2, 1.57], lc: [.3, 1, .45], lr: 6, lh: 2, lum: 1.8, top: 2.5 }); P(ob, vUp, 3); P(ob, vLow, 3); P(ob, vArm, 2); P(ob, vFore, 2); });

  // the drone visits one bonsai after another, letting single drops fall
  const fnDrone = (ob, t, dt) => {
    const b = ob.b, T = 6, n = b.stops.length, i = floor(t / T) % n, u = t / T - floor(t / T), a = b.stops[i], c = b.stops[(i + 1) % n], f = sstep(.55, 1, u);
    const x = mix(a.x, c.x, f), z = mix(a.z, c.z, f), top = mix(a.y + a.top * a.s, c.y + c.top * c.s, f) + .42 + sin(f * PI) * .5 - groundY(x, z);
    const k = botBase(ob, b, t, dt, x - ob.ox, z - ob.oz, t * .4, mix(.3, top, sstep(0, 1, b.k)) + sin(t * 2.3) * .02);
    mRX(ob.m, sin(t * 1.7) * .05); mRZ(ob.m, sin(f * PI) * .2);
    for (let r = 0; r < 4; r++) { const an = r / 4 * TAU + .78, m = child(b.parts[0][r].m, ob.m, cos(an) * .16, .03, sin(an) * .16); mRY(m, t * 47 * (r & 1 ? 1 : -1) * k + r); }
    child(b.ring.m, ob.m, 0, -.03, 0);
    b.tip[0] = ob.x; b.tip[1] = ob.y - .12; b.tip[2] = ob.z; b.tip[3] = b.k > .9 && u < .5 ? 1 : 0;
  };
  { const ob = mk(5, dBody, 0, 0, { fn: fnDrone, ringMesh: dRing, active: [1, 1, 1, 0, 0], rest: [-26.6, -7.2, 0], lc: [.6, .85, 1], lr: 3, lh: 0, lum: 1.6, glow: .3, top: .15, tip: new Float32Array(4), stops: OBJS.filter(o => o.kind === 'bonsai').filter((_, i) => i % 2 === 0) });
    P(ob, dRot, 4); DYN.drone = ob; }
}
