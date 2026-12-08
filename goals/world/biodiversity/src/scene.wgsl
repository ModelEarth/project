// Everything solid: the ground, buildings, plants, bots. One vertex shader and one lit fragment shader, switched by material.
struct VIn { @location(0) pos: vec3f, @location(1) nrm: vec4f, @location(2) col: vec4f, @location(3) uv: vec2f, @location(4) mat: vec4u, @builtin(instance_index) ii: u32 }
struct VOut {
  @builtin(position) clip: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) col: vec4f, @location(3) uv: vec2f,
  @location(4) @interpolate(flat) mat: vec4u, @location(5) @interpolate(flat) tint: vec4f, @location(6) @interpolate(flat) par: vec4f, @location(7) lp: vec3f,
}
const TS = array<f32, 20>(1., 1., 1., 1.2, .9, .5, .6, .8, .6, .7, 1., .35, .5, 2., 3., 1., 1., 1., 1., 1.);
const LEAFL = array<i32, 16>(2, 5, 1, 3, 4, 4, 0, 8, 0, 0, 5, 0, 7, 0, 0, 0); // which leaf card each species uses

@vertex fn vs(v: VIn) -> VOut {
  let I = inst[v.ii];
  var wp = (I.m * vec4f(v.pos, 1.)).xyz;
  let n = normalize((I.m * vec4f(v.nrm.xyz, 0.)).xyz);
  let id = v.mat.x;
  if (v.nrm.w > 0.) {
    let t = G.cam.w; let ph = I.par.x + wp.x * .11 + wp.z * .13;
    let g = (sin(t * .9 + ph) * .6 + sin(t * 2.1 + ph * 1.7) * .3 + sin(t * .31 + ph * .3) * .5 + .4) * G.wind.z;
    var d = G.wind.xy * (g * v.nrm.w * .5);
    if (id == 2u || id == 7u) { let f = f32(v.mat.z) * .37 + ph * 5.; d += vec2f(sin(t * 4.3 + f), cos(t * 3.7 + f * 1.3)) * (.03 * G.wind.z * min(v.nrm.w * 8., 1.)); }
    let sc = length(I.m[1].xyz);
    wp.x += d.x * sc; wp.z += d.y * sc;
  }
  var o: VOut;
  o.clip = P.vp * vec4f(wp, 1.);
  var hide = ((G.misc.x >> v.mat.w) & 1u) == 0u || I.tint.a < 0.;
  if (id == 2u && f32(v.mat.z) / 255. >= G.pal[v.mat.y & 15u].a) { hide = true; }
  if (hide) { o.clip = vec4f(0., 0., -1., 1.); }
  o.wp = wp; o.n = n; o.col = v.col; o.uv = v.uv; o.mat = v.mat; o.tint = I.tint; o.par = I.par; o.lp = v.pos;
  return o;
}

// holes in the lawn: the hatch over the ramp, and the well shaft
fn hole(p: vec3f) -> bool {
  let h = abs(p.xz - vec2f(-10., 18.)) - vec2f(2., 1.5);
  return (max(h.x, h.y) < 0. && p.y > -1.5) || (length(p.xz - vec2f(9., 20.5)) < .62 && p.y > -2.);
}
// how far a card's texture is shrunk on screen, in mip levels
fn cardLod(uv: vec2f) -> f32 { return max(0., .5 * log2(max(dot(dpdx(uv), dpdx(uv)), dot(dpdy(uv), dpdy(uv))) * 262144.)); }
// Far off, leaves shrink below a pixel and cutting them out one by one would leave a card of noise. So a leaf card's outline is
// read from a coarser copy, where the leaves have run together into clumps a few pixels across, and counts for more as it shrinks.
fn leafCover(uv: vec2f, sp: u32) -> f32 {
  let L = LEAFL[sp]; let lod = cardLod(uv);
  return textureSampleBias(leafTex, sampR, uv, L, min(lod, 2.5) * .8).a * (1. + select(.3, .06, L == 2 || L == 5) * lod);
}
fn cardAlpha(v: VOut) -> f32 {
  if (v.mat.x == 2u) { return leafCover(v.uv, v.mat.y & 15u) + .05; }
  return textureSample(leafTex, sampR, v.uv, i32(v.mat.y)).a;
}
// depth only: the shadow maps and the depth pre-pass
@fragment fn fsDepth(v: VOut) {
  let id = v.mat.x;
  if (id == 2u || id == 9u) { if (cardAlpha(v) < .5) { discard; } }
  if (id == 1u && hole(v.wp)) { discard; }
}

fn bump(N: vec3f, p: vec3f, uv: vec2f, nm: vec2f, k: f32) -> vec3f {
  let dp1 = dpdx(p); let dp2 = dpdy(p); let du1 = dpdx(uv); let du2 = dpdy(uv);
  let a = cross(dp2, N); let b = cross(N, dp1);
  let T = a * du1.x + b * du2.x; let Bt = a * du1.y + b * du2.y;
  let im = inverseSqrt(max(max(dot(T, T), dot(Bt, Bt)), 1e-14));
  return normalize(N + (T * nm.x + Bt * nm.y) * (im * k));
}
fn skyLite(rd: vec3f) -> vec3f {
  let up = sat(rd.y); let c = dot(rd, G.sun.xyz);
  var col = mix(G.skyH.rgb, G.skyZ.rgb, sqrt(up));
  col = mix(col, G.skyS.rgb, exp(-up * 5.5) * (.25 + .75 * pow(max(c * .5 + .5, 0.), 3.)));
  return mix(col, G.ambG.rgb * .6, smoothstep(0., -.3, rd.y));
}
struct Lay { a: vec4f, n: vec4f }
fn lay(L: i32, uv: vec2f, dx: vec2f, dy: vec2f) -> Lay {
  let s = TS[L]; return Lay(textureSampleGrad(matTex, sampR, uv * s, L, dx * s, dy * s), textureSampleGrad(nrmTex, sampR, uv * s, L, dx * s, dy * s));
}
const RK = array<vec3f, 10>(vec3f(23.4, 16.6, .7), vec3f(22., 18.8, .45), vec3f(21.8, 15.9, .3), vec3f(36., 4.8, .8), vec3f(37.6, 5.3, .4), vec3f(35., 27., .9), vec3f(36.8, 28.2, .5), vec3f(34., 28.4, .35), vec3f(18.6, -3.4, .6), vec3f(18.2, -1.9, .3));
struct Surf { alb: vec3f, nm: vec2f, rough: f32, ao: f32, snow: f32, emit: vec3f, wr: f32 }
// tree crowns packed side by side: x how far inside a crown, y height within it, z and w two numbers of its own
fn crowns(p: vec2f) -> vec4f {
  let q = p / vec2f(3.4, 2.5); let i = floor(q); let f = fract(q); var d1 = 9.; var o = vec4f(0.);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let g = vec2f(f32(x), f32(y)); let h = h22(i + g); let r = g + .15 + h * .7 - f; let d = length(r * vec2f(1., 1.2)) / (.75 + .5 * h.x);
    if (d < d1) { d1 = d; o = vec4f(0., -r.y, h.y, fract(h.x * 9.7)); }
  } }
  o.x = smoothstep(.95, .25, d1); return o;
}
struct Hills { alb: vec3f, nm: vec2f, ao: f32, sn: f32 }
// The wooded hills round the estate and the ridges beyond them.
fn hills(wp: vec3f) -> Hills {
  // The crowns are seen from the side, one row above another up the slope. So the pattern is laid out by bearing and
  // by angle above the horizon as seen from the estate, where it keeps its shape however low the eye is.
  let dv = wp.xz - vec2f(8., 28.); let dl = length(dv); let dn = dv / dl; let D = sqrt(300. * dl);
  let ang = atan2(dn.x * .39 + dn.y * .92, dn.x * .92 - dn.y * .39);
  var cr = vec4f(.6, .04, .5, .5); var grain = 1.;
  let cf = smoothstep(800., 280., dl); // single crowns can be told apart only on the nearer hills
  if (cf > 0.) {
    var cp = vec2f(ang, (wp.y - 2.) / dl) * D; cp += (vec2f(fbm(cp * .13), fbm(cp * .13 + 31.)) - .5) * 6.; // (no rows: the crowns crowd and thin as they would)
    cr = crowns(cp); grain = .86 + .28 * vn(cp * 2.3);
  }
  // stands of one kind drift into the next; a crown here and there differs from its neighbours
  let fu = wp.xz + wp.y * vec2f(1.3, -.9); // (so that a steep face is not striped by what lies at its foot)
  let stand = fbm(fu * .012 + 4.); let kk = fbm(fu * .034 + 9.) * 1.5 - .25 + (cr.z - .5) * .26;
  var fo = mix(G.pal[6].rgb, G.pal[11].rgb, smoothstep(.3, .5, kk)); fo = mix(fo, G.pal[9].rgb, smoothstep(.62, .75, kk)); fo = mix(fo, G.pal[7].rgb, smoothstep(.85, .95, kk));
  fo = mix(fo, G.pal[0].rgb * 1.6, smoothstep(.56, .64, stand + (cr.z - .5) * .16));
  fo = mix(fo, vec3f(dot(fo, vec3f(.33))), .3) * (.92 + .16 * cr.w);
  let dome = mix(.6, cr.x, cf); let top = mix(.6, sat(.55 + cr.y * 1.1), cf);
  var fc = fo * (.64 + .36 * dome) * (.78 + .3 * top) * (.75 + .4 * fbm(fu * .03 + 2.)) * grain;
  var bare = 0.; var gx = 0.;
  if (dl > 650.) { // the highest ridges stand above the trees: scree and bare rock, with wood running up the gullies
    let rq = vec2f(ang * dl, wp.y); // along the face, and up it
    let n0 = fbm(rq * .012 + 6.);
    bare = smoothstep(.16, .42, (wp.y - 2.) / dl + (n0 - .5) * .34 + (vn(rq * .07) - .5) * .1) * smoothstep(650., 900., dl);
    gx = fbm(vec2f((rq.x + 14.) * .018, rq.y * .015) + 3.) - fbm(vec2f((rq.x - 14.) * .018, rq.y * .015) + 3.); // spurs and gullies
    let rk = mix(vec3f(.25, .21, .18), vec3f(.36, .31, .26), smoothstep(.3, .7, fbm(rq * .04 + 1.))) * (.72 + .3 * vn(rq * .21) + .22 * vn(rq * .63 + 5.)) * (.94 + .12 * sin(rq.y * .11 + n0 * 9.));
    fc = mix(fc, rk, bare);
    // far off everything is drawn toward the haze's own blue-violet
    fc = mix(fc, vec3f(dot(fc, vec3f(.3, .5, .2))) * vec3f(.9, .92, 1.2), smoothstep(700., 2300., dl) * .5);
  }
  return Hills(fc, -dn * (.7 * dome * (1. - bare)) + vec2f(-dn.y, dn.x) * (gx * 4.5 * bare), mix(.65 + .35 * dome * top, 1., bare), 1. - .5 * (1. - bare));
}
// The ground. Two maps over the estate say how far each point is from each kind of surface (0.5 at its edge, 8 m across the range).
fn ground(wp: vec3f, N: vec3f) -> Surf {
  let suv = (wp.xz - vec2f(-97.4, -80.4)) / 204.8;
  let A = (textureSampleLevel(siteA, sampC, suv, 0.) - .5) * 8.;
  let Bm = (textureSampleLevel(siteB, sampC, suv, 0.) - .5) * 8.;
  let uv = wp.xz; let dx = dpdx(uv); let dy = dpdy(uv);
  let e = max(length(dx) + length(dy), .012) * .7;
  let far = smoothstep(150., 320., length(wp.xz - vec2f(8., 28.)));
  if (far >= 1.) { let h = hills(wp); return Surf(h.alb, h.nm, .92, h.ao, h.sn, vec3f(0.), .32); } // nothing of the estate's own ground out here
  let big = fbm(uv * .09);
  let near = sat(1. - e * 9.); // 1 close to the eye, 0 where a pixel covers a hand's width
  let rag = (fbm(uv * 1.9 + 3.) - .5) * 1.1 + (vn(uv * 9.) - .5) * .25; // makes soft edges ragged
  // meadow everywhere, then each surface over it
  var l = lay(4, uv * 1.3, dx * 1.3, dy * 1.3);
  var s: Surf;
  let dry = smoothstep(.42, .7, fbm(uv * .31 + 7.)); let tuft = vn(uv * 2.7) * vn(uv * 7.1 + 3.);
  let lush = smoothstep(.4, .62, fbm(uv * .17 + 31.));
  var md = mix(G.mdw.rgb, G.mdw.rgb * vec3f(1.35, 1.08, .62), dry * .6);
  md = mix(md, G.grs.rgb * vec3f(1.2, 1.1, .9), .25 + lush * .5);
  s.alb = md * l.a.rgb * 2.7 * (.6 + .6 * big) * (.62 + 1.1 * tuft) * (.8 + .4 * vn(uv * 23.) * near); s.nm = l.n.xy * 2. - 1.; s.rough = .92; s.ao = l.n.a; s.snow = 1.; s.emit = vec3f(0.);
  s.wr = .32; // grass stands up into a low sun: the light wraps over it as it would not over bare ground
  let wf = sat(Bm.a / 4. + .5);
  if (wf > .004) { l = lay(8, uv, dx, dy); let litter = mix(vec3f(.2, .15, .09), G.pal[6].rgb * .5 + vec3f(.1, .07, .04), .15 + .3 * smoothstep(.35, .65, fbm(uv * .3 + 41.))) * (.65 + .7 * fbm(uv * .8 + 17.));
    s.alb = mix(s.alb, litter * l.a.rgb * 2., wf); s.nm = mix(s.nm, l.n.xy * 2. - 1., wf); s.ao = mix(s.ao, l.n.a * .8, wf); }
  var w = smoothstep(-.12 - e, .12 + e, A.a + rag * .22);
  if (w > .004) { l = lay(4, uv, dx, dy); let l2 = lay(4, uv * 3.3 + 7.7, dx * 3.3, dy * 3.3);
    // mown in stripes, the nap lying one way then the other
    let sv = (uv.x * .8 + uv.y * .6) / 1.7; let stripe = smoothstep(.46, .54, abs(fract(sv) - .5) * 2.);
    var c = G.grs.rgb * mix(l.a.rgb, l2.a.rgb, .5 * near) * 2. * (.84 + .28 * stripe) * (.78 + .44 * big) * (.8 + .4 * vn(uv * 5.3));
    c = mix(c, c * vec3f(1.35, 1.12, .7), smoothstep(.5, .75, fbm(uv * .55 + 11.)) * .5);
    s.alb = mix(s.alb, c, w); s.nm = mix(s.nm, (l.n.xy * 2. - 1.) * .6 + (l2.n.xy * 2. - 1.) * .5 * near, w); s.ao = mix(s.ao, 1., w); }
  w = smoothstep(-.1 - e, .1 + e, Bm.b + rag * .45);
  if (w > .004) { l = lay(9, uv, dx, dy); s.alb = mix(s.alb, vec3f(.13, .1, .075) * l.a.rgb * 2. * (.7 + .6 * vn(uv * 4.7)), w); s.nm = mix(s.nm, l.n.xy * 2. - 1., w); s.ao = mix(s.ao, l.n.a, w); s.wr = mix(s.wr, .12, w); }
  let bd = Bm.g + rag * .28;
  w = smoothstep(-.5 - e, .05 + e, bd); // the bank: damp earth and moss down to the water
  if (w > .004) { l = lay(8, uv, dx, dy);
    s.alb = mix(s.alb, mix(vec3f(.17, .14, .1), G.grs.rgb * .75, smoothstep(.3, .6, fbm(uv * 1.3 + 9.))) * l.a.rgb * 2., w * .9); s.nm = mix(s.nm, l.n.xy * 2. - 1., w); s.rough = mix(s.rough, .75, w); }
  w = smoothstep(.05 - e, .4 + e, bd);
  if (w > .004) { l = lay(3, uv * .85, dx * .85, dy * .85); let rk = lay(11, uv * 1.4, dx * 1.4, dy * 1.4); // the bed: river pebbles, dark where wet, bedrock showing through
    let pb = mix(vec3f(.3, .25, .17), vec3f(.19, .2, .2), smoothstep(.3, .7, vn(uv * 2.3 + 5.))) * mix(l.a.rgb, vec3f(.45), .5 * smoothstep(.4, .9, bd)) * mix(1.3, .9, smoothstep(.3, .9, bd));
    s.alb = mix(s.alb, mix(pb, vec3f(.16, .15, .13) * rk.a.rgb, smoothstep(.5, .75, fbm(uv * .9 + 2.))) * 2. * (.7 + .6 * vn(uv * 3.1)) * mix(1., .5, smoothstep(47., 56., wp.z)), w); s.nm = mix(s.nm, (l.n.xy * 2. - 1.) * .7, w); s.ao = mix(s.ao, l.n.a, w); s.rough = mix(s.rough, .4, w); s.snow *= 1. - .5 * w; s.wr = mix(s.wr, .1, w); }
  let gd = A.b + rag * .5; var gvE = 0.;
  w = smoothstep(-.12 - e, .12 + e, gd);
  if (w > .004) { l = lay(3, uv * 2.3, dx * 2.3, dy * 2.3); let dr = fbm(uv * .33 + 3.);
    // wheels have packed two tracks along the drive and a ring round the forecourt; between and beside them the stone lies loose and paler
    let rut = max(smoothstep(.34, .1, abs(A.b - .95)) * smoothstep(2.3, 1.9, A.b), smoothstep(.5, .15, abs(A.b - 2.9))) * (.55 + .45 * vn(uv * .8 + 3.));
    let damp = smoothstep(.45, .7, fbm(uv * .21 + 23.));
    var c = mix(vec3f(.4, .34, .255), vec3f(.3, .285, .26), smoothstep(.35, .65, dr)) * l.a.rgb * 2. * (.72 + .5 * big) * (.8 + .4 * vn(uv * 1.3)) * (.82 + .36 * fbm(uv * .7 + 5.));
    c = mix(c, c * vec3f(.6, .58, .56), damp * .45);
    c = mix(c, vec3f(.19, .16, .125) * (.8 + .4 * l.a.g), rut * .85) * (1. + .14 * smoothstep(1.25, 1.6, A.b) * smoothstep(2.3, 1.9, A.b));
    // grass and weeds work in from the verge
    gvE = smoothstep(.8, .05, gd) * smoothstep(.35, .6, vn(uv * 3.1 + 7.) * .6 + vn(uv * 11.) * .4 + smoothstep(.5, 0., gd) * .25);
    c = mix(c, s.alb * 1.05, gvE * .8);
    s.alb = mix(s.alb, c, w); s.nm = mix(s.nm, (l.n.xy * 2. - 1.) * (1. - .6 * rut), w); s.ao = mix(s.ao, l.n.a, w); s.wr = mix(s.wr, mix(.16, .3, gvE), w); gvE = max(gvE, smoothstep(1.2, .2, gd)) * w; }
  w = smoothstep(-e, e, Bm.r);
  if (w > .004) { // raked gravel: the grooves bend gently
    var ruv = vec2f(uv.x + sin(uv.y * .5) * .6, uv.y);
    for (var i = 0; i < 10; i++) { let b = RK[i]; let d = length(uv - b.xy) - b.z * .85; if (d < .56) { ruv = vec2f(d + .03, 0.); } } // rings raked round each boulder
    l = lay(18, ruv, dx, dy); let rk = sat(1. - e * 30.); // the grooves fade before they turn to moire
    s.alb = mix(s.alb, vec3f(.33, .31, .26) * mix(vec3f(.5), l.a.rgb, rk) * 2. * (.9 + .2 * big), w); s.nm = mix(s.nm, (l.n.xy * 2. - 1.) * rk * .6, w); s.ao = mix(s.ao, mix(.9, l.n.a, rk), w); s.wr = mix(s.wr, .16, w); }
  w = smoothstep(-e, e, A.r + rag * .12);
  if (w > .004) { l = lay(7, uv, dx, dy); // cobbles: grass and moss creep into the joints along the edges
    let jt = 1. - smoothstep(.12, .5, l.a.a); let gr = jt * smoothstep(.55, .05, A.r + rag * .35);
    var c = mix(vec3f(.4, .365, .315), vec3f(.33, .32, .3), smoothstep(.4, .6, fbm(uv * .7 + 13.))) * l.a.rgb * 2. * (.82 + .36 * big);
    c = mix(c, G.grs.rgb * .75, gr * .85);
    s.alb = mix(s.alb, c, w); s.nm = mix(s.nm, (l.n.xy * 2. - 1.) * mix(.35, 1.1, near), w); s.ao = mix(s.ao, mix(1., l.n.a, .7), w); s.rough = mix(s.rough, .78, w); s.snow *= 1. - .75 * w * smoothstep(.3, .6, big); s.wr = mix(s.wr, .12, w); }
  // beyond the estate the hills are wooded: seen from afar, crowns in the season's colors
  if (far > .003) { let h = hills(wp);
    s.alb = mix(s.alb, h.alb, far); s.nm = mix(s.nm, h.nm, far); s.ao = mix(s.ao, h.ao, far); s.snow *= 1. - (1. - h.sn) * far; }
  w = smoothstep(-e, e, A.g + rag * .04);
  if (w > .004) { // granite slabs, a dark inlaid edge that the bots follow
    l = lay(6, uv, dx, dy);
    let q = vec2f(uv.x / 1.5, uv.y / .95); let row = floor(q.y); let fx = q.x + .5 * (row - 2. * floor(row / 2.));
    let jd = min((.5 - abs(fract(fx) - .5)) * 1.5, (.5 - abs(fract(q.y) - .5)) * .95);
    let j = smoothstep(.02 + e, .006, jd);
    let tone = .84 + .3 * h21(vec2f(floor(fx), row));
    var c = mix(vec3f(.37, .355, .32), vec3f(.33, .32, .31), h21(vec2f(row, floor(fx)) + 3.)) * l.a.rgb * 2. * tone * (.82 + .36 * fbm(uv * 1.1 + 17.));
    c = mix(c, vec3f(.1, .1, .085), j * .7);
    let edge = smoothstep(.06, .075 + e, A.g) * smoothstep(.1 + e, .085, A.g);
    c = mix(c, vec3f(.2, .14, .07), edge * .7);
    s.emit = vec3f(1., .62, .25) * edge * G.mdw.w * .22;
    s.alb = mix(s.alb, c, w); s.nm = mix(s.nm, (l.n.xy * 2. - 1.) * .4 + vec2f(0., j * .3), w); s.ao = mix(s.ao, 1. - j * .4, w); s.rough = mix(s.rough, .55, w); s.snow *= 1. - .75 * w * smoothstep(.3, .6, big); s.wr = mix(s.wr, .08, w);
  }
  // fallen leaves in autumn, petals in spring: more of them under the trees and along edges
  let lf = G.koi.w;
  if (abs(lf) > .01 && near > .02) {
    let cq = uv * 7.; let ci = floor(cq); let hh = h22(ci); let ang = hh.x * 40.;
    let f = (fract(cq) - .5 - (hh - .5) * .5) * mat2x2f(cos(ang), sin(ang), -sin(ang), cos(ang));
    let shp = smoothstep(.2, .13, length(f * vec2f(1., 1.45)) + .05 * sin(atan2(f.y, f.x) * 5. + hh.y * 9.));
    let dens = .03 + .5 * smoothstep(.5, .72, fbm(uv * .23 + 5.)) + .3 * wf + .4 * gvE + .45 * smoothstep(0., .5, gd) * smoothstep(.45, .7, fbm(uv * .37 + 29.));
    let on = shp * step(h21(ci + 9.) , dens) * near * (1. - .8 * smoothstep(-e, e, Bm.g));
    let lc = mix(mix(vec3f(.36, .17, .04), vec3f(.5, .34, .06), hh.y), vec3f(.3, .07, .03), step(.8, hh.x));
    s.alb = mix(s.alb, mix(vec3f(.85, .62, .68), lc, step(0., lf)) * (.7 + .5 * hh.y), on * abs(lf));
  }
  return s;
}

@fragment fn fs(v: VOut, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  if (v.wp.y < P.par.x) { discard; }
  let id = v.mat.x; let p0 = v.mat.y; let p1 = v.mat.z;
  let V0 = P.cam.xyz - v.wp; let vd = length(V0); let V = V0 / vd;
  var N = normalize(v.n);
  if (!ff && id != 2u && id != 7u) { N = -N; }
  let Ng = N;
  var alb = v.col.rgb * v.col.rgb * v.tint.rgb;
  var rough = .8; var spec = .04; var emit = vec3f(0.); var alpha = 1.; var sss = 0.; var ao = 1.; var metal = 0.; var wrap = 0.; var snowK = 1.; var soft = 1.6;
  let t = G.cam.w; let skyv = v.col.a;
  if (id == 0u) {
    let L = i32(p0); let uv = v.uv * TS[L];
    let a = textureSample(matTex, sampR, uv, L); let nm = textureSample(nrmTex, sampR, uv, L);
    alb *= a.rgb * 2.; rough = nm.b; ao = nm.a; N = bump(N, v.wp, uv, nm.xy * 2. - 1., mix(1., .3, sat(vd / 45.)));
    if ((p1 & 1u) != 0u) { spec = .06; rough *= .7; }
    if ((p1 & 2u) != 0u) { snowK = 0.; }
    if ((p1 & 4u) != 0u) { // living roof: cushions of moss and stonecrop over old shingle
      let T1 = normalize(cross(vec3f(0., 1., 0.), Ng) + vec3f(1e-4, 0., 0.)); let T2 = cross(Ng, T1); let q = vec2f(dot(v.wp, T1), dot(v.wp, T2));
      let m = fbm(q * 1.5) * .7 + vn(q * 6.3) * .3 + (vn(q * 19.) - .5) * .12; let cu = smoothstep(.2, .3, m);
      let sh = textureSample(matTex, sampR, v.uv * 1.3, 1).rgb;
      let tf = vn(q * 31.) * vn(q * 17. + 3.); // the cushions' fine pile
      var ms = mix(vec3f(.04, .07, .022), vec3f(.075, .105, .03), smoothstep(.25, .75, fbm(q * .9 + 5.)));
      ms = mix(ms, vec3f(.1, .1, .035), smoothstep(.5, .8, fbm(q * .45 + 11.)) * .6) * (.6 + 1.3 * tf) * (.7 + .6 * smoothstep(.3, .7, m)) * 2.;
      ms = mix(ms, vec3f(.16, .09, .07), smoothstep(.76, .84, vn(q * 5.3)) * .3); // stonecrop turning red
      ms = mix(ms, vec3f(.55, .5, .2), step(.985, h21(floor(q * 26.))) * .7); // and its small yellow flowers
      alb = mix(vec3f(.15, .135, .12) * sh * 2., ms, cu);
      let gx = vn(q * 6.3 + vec2f(.12, 0.)) - vn(q * 6.3 - vec2f(.12, 0.)); let gy = vn(q * 6.3 + vec2f(0., .12)) - vn(q * 6.3 - vec2f(0., .12));
      N = normalize(N - (T1 * gx + T2 * gy) * cu * 1.6 + (T1 * (vn(q * 31. + 1.) - .5) + T2 * (vn(q * 31. + 7.) - .5)) * cu * .5);
      ao *= mix(1., .45 + .55 * smoothstep(.34, .6, m), .8); rough = .95; }
    if ((p1 & 8u) != 0u) { // birch: dark lenticels and scars across pale bark
      let mk = smoothstep(.6, .72, vn(vec2f(v.uv.x * 2.3 + 3., v.uv.y * 9.))) + smoothstep(.72, .8, vn(vec2f(v.uv.x * 1.1, v.uv.y * 2.2 + 9.)));
      alb = mix(alb, vec3f(.03, .028, .025), sat(mk) * .85) * (.8 + .4 * vn(v.uv * vec2f(1.5, .8))); }
  } else if (id == 1u) {
    if (hole(v.wp)) { discard; }
    let s = ground(v.wp, N);
    alb = s.alb * v.col.rgb; rough = s.rough; ao = s.ao; snowK = s.snow; emit = s.emit; wrap = s.wr; sss = s.wr * .5;
    N = normalize(N + vec3f(s.nm.x, 0., s.nm.y) * .7);
  } else if (id == 2u) {
    let sp = p0 & 15u; let tx = textureSample(leafTex, sampR, v.uv, LEAFL[sp]);
    let ab = leafCover(v.uv, sp);
    alpha = sat((ab - .45) / max(fwidth(ab), .02) + .5);
    let hue = f32(p1) / 255.;
    let ever = sp < 2u || sp == 10u;
    alb = G.pal[sp].rgb * v.tint.rgb * (.55 + .7 * tx.r) * mix(vec3f(.8, .74, .9), vec3f(1.12, 1.3, .95), mix(hue, .4 + .2 * hue, f32(ever || sp == 4u))) * v.col.rgb * 2.;
    if (sp == 4u || sp == 5u) { alb = mix(alb, mix(vec3f(.95, .42, .55), vec3f(1., .82, .88), f32(sp) - 4.) * (.7 + .3 * tx.r), tx.g * G.ssn.z); }
    else if (tx.g > .5) { alpha = 0.; }
    sss = .45; wrap = .5; rough = .7; ao = 1.; snowK = .55; soft = 2.5;
    if (ever) { sss = .2; wrap = .35; }
  } else if (id == 3u) { // window: a dark room by day, lit from inside at night
    let uv = v.uv; let R = reflect(-V, N);
    let cur = smoothstep(.34, .5, abs(uv.x - .5)) * .8 + smoothstep(.75, 1., uv.y) * .5;
    alb = mix(vec3f(.012, .015, .02), vec3f(.4, .37, .32), sat(cur) * .32);
    let glow = G.ext.y * (.55 + .45 * h11(v.par.x * 7.3 + f32(p0)));
    emit = vec3f(1., .6, .26) * glow * (1.6 + 2.2 * sat(cur)) * mix(1., .25, f32(p0 == 2u)) + skyLite(R) * (.025 + .4 * pow(1. - sat(dot(N, V)), 4.)) * skyv;
    if (p0 == 1u) { emit = vec3f(1., .72, .4) * (.5 + 3.5 * G.ext.y); alb = vec3f(.5, .45, .36); } // paper screen
    rough = .15; spec = .08; snowK = 0.;
  } else if (id == 4u) { // lights
    var k = 1.;
    if (p0 == 1u) { k = (2.5 + sin(t * 2.4 + v.par.x * 6.) * .8) * mix(1., 2.2, G.sun.w); alb = v.tint.rgb; }
    else if (p0 == 2u) { k = G.mdw.w * (9. + 3. * sin(t * 11. + v.par.x * 40.) * sin(t * 7.3 + v.par.x * 13.)); }
    else if (p0 == 3u) { k = 5.; }
    else if (p0 == 4u) { k = G.sun.w * 7. * (.8 + .2 * sin(t * 9. + v.wp.x * 5.)); }
    else if (p0 == 5u) { k = 14. * smoothstep(.3, 1., sin(t * 3. + v.par.x * 17.)) * mix(.5, 1.5, G.sun.w); alb = v.tint.rgb; }
    else if (p0 == 6u) { k = G.mdw.w * 5.; }
    else if (p0 == 7u) { k = G.mdw.w * 2.5; }
    else if (p0 == 8u) { k = 3. + sin(t * 1.7 + v.wp.x) * .8; }
    else if (p0 == 9u) { let h = h31(floor(v.lp * 9.)); k = G.sun.w * 12. * step(.55, h) * (.6 + .4 * sin(t * 2. + h * 40.));
      alb = mix(vec3f(1., .75, .3), mix(vec3f(1., .15, .1), vec3f(.2, .5, 1.), step(.85, h)), step(.7, h)); }
    else if (p0 == 10u) { k = 1.5 + 3. * v.par.y; }
    else if (p0 == 11u) { k = .25 + 3. * G.sun.w; }
    emit = alb * k; alb = alb * .2; snowK = 0.;
  } else if (id == 5u) { // solar tile
    let uv = v.uv; let a = textureSample(matTex, sampR, uv, 15); let nm = textureSample(nrmTex, sampR, uv, 15);
    // matte black tiles: a fine seam between them, a faint cell pattern within
    let tq = uv * vec2f(2.2, 3.4); let tf = abs(fract(tq + vec2f(.5 * floor(tq.y), 0.)) - .5); let fw = fwidth(tq) * 1.2;
    let seam = max(smoothstep(.5 - .035 - fw.x, .5 - .012, tf.x), smoothstep(.5 - .05 - fw.y, .5 - .02, tf.y)) * sat(1.3 - max(fw.x, fw.y) * 3.);
    let th = h21(floor(tq + vec2f(.5 * floor(tq.y), 0.)));
    alb = vec3f(.016, .017, .02) * a.rgb * 2. * (.8 + .4 * th); alb = mix(alb, vec3f(.075, .075, .08), seam);
    rough = mix(.3 + .22 * th, .75, seam); spec = .05 + .02 * th; N = bump(N, v.wp, uv, nm.xy * 2. - 1., .35);
    let sh = pow(.5 + .5 * sin(dot(v.wp.xz, vec2f(.5, .23)) * 1.1 - t * .6), 6.);
    emit = vec3f(.1, .3, .7) * sh * G.mode.z * .035; snowK = .6;
  } else if (id == 7u) { // grass blade
    alb = mix(G.mdw.rgb, G.grs.rgb * 1.2, .5) * v.col.rgb * 2.1 * (.55 + .7 * v.uv.y) * v.tint.rgb; sss = .5; wrap = .6; rough = .6; N = normalize(N * .35 + vec3f(0., 1., 0.)); snowK = .7 * (1. - v.uv.y * .6); ao = .6 + .4 * v.uv.y; soft = 2.5;
  } else if (id == 8u) { // brass, copper going green, bronze, iron
    metal = 1.; rough = .34;
    let n3 = fbm(v.lp.xz * 6. + v.lp.y * 4.7 + v.par.x); let br = textureSample(nrmTex, sampR, v.uv * 2., 13);
    if (p0 == 0u) { // brushed brass: fine lines along the piece, darker where hands and weather have dulled it
      let ln = vn(vec2f(v.uv.x * 260., v.uv.y * 7.)); let dull = smoothstep(.45, .75, n3);
      alb = mix(vec3f(.8, .56, .23), vec3f(.42, .28, .1), dull * .55) * (.86 + .28 * ln); rough = .3 + .16 * ln + .22 * dull; }
    else if (p0 == 1u) { alb = vec3f(.62, .3, .15); // copper: weathered brown, verdigris running down from joints and edges
      let st = fbm(vec2f(v.lp.x * 9. + v.lp.z * 7. + v.par.x, v.lp.y * 1.7));
      let pat = smoothstep(.5, .66, st * .75 + n3 * .3 + .22 * (1. - v.col.a));
      alb = mix(alb, vec3f(.3, .58, .5), pat); metal = 1. - pat; rough = mix(.38, .9, pat); }
    else if (p0 == 2u) { alb = vec3f(.42, .27, .12); let pat = smoothstep(.6, .8, n3); alb = mix(alb, vec3f(.3, .52, .46), pat * .3); metal = .6 - pat * .3; rough = .6;
      // tread on what lies flat: raised lozenges
      let tq = v.lp.xz * 9.; let tf = abs(fract(vec2f(tq.x + tq.y, tq.x - tq.y) * .5) - .5); let td = smoothstep(.2, .12, tf.x) * smoothstep(.42, .34, tf.y) * step(.9, Ng.y);
      alb *= .62 + .7 * td; rough -= .2 * td; }
    else { alb = vec3f(.04, .04, .045); metal = .6; rough = .5; }
    alb *= v.col.rgb * 2.; rough *= .7 + .6 * br.b; snowK = .5;
  } else if (id == 9u) { // cut-out cards: trim and garlands
    let tx = textureSample(leafTex, sampR, v.uv, i32(p0));
    alpha = sat((tx.a - .5) / max(fwidth(tx.a), .001) + .5); alb *= .6 + .5 * tx.r; rough = .6; snowK = .3;
  } else if (id == 10u) { // rock, with moss where it faces up
    let L = i32(p0); let s = TS[L]; let bl = pow(abs(N), vec3f(4.)); let w = bl / (bl.x + bl.y + bl.z);
    let ax = textureSample(matTex, sampR, v.lp.zy * s, L); let ay = textureSample(matTex, sampR, v.lp.xz * s, L); let az = textureSample(matTex, sampR, v.lp.xy * s, L);
    let a = ax * w.x + ay * w.y + az * w.z;
    alb *= a.rgb * 2.; rough = .85; ao = .6 + .4 * a.a;
    let ms = smoothstep(.3, .7, N.y * .78 + (fbm(v.lp.xz * 1.3 + v.par.x) - .5) * 1.7 + (fbm(v.lp.xz * 6.) - .5) * .5 - f32(p1) / 255. * 2. - .08);
    let mt = textureSample(matTex, sampR, v.lp.xz * 1.5, 8);
    alb = mix(alb, mix(G.grs.rgb, vec3f(.07, .085, .025), .55) * mt.rgb * 2., ms * skyv); rough = mix(rough, .95, ms);
    // dew
    let dw = step(.992, h21(floor(v.lp.xz * 160.))) * ms * smoothstep(9., 2., vd);
    spec = .04 + dw * .9; rough = mix(rough, .15, dw);
  } else if (id == 11u) { rough = max(f32(p0) / 255., .08); if ((p1 & 1u) != 0u) { spec = .07; }
    if ((p1 & 4u) != 0u) {
      let q3 = v.lp * 34.; let sp3 = vn(q3.xz + q3.y * 1.7) * vn(q3.zy * 1.9 + 4.); alb *= .9 + .22 * sp3 - .25 * smoothstep(.5, .56, sp3 * 1.6) * step(sp3 * 1.6, .62); rough += .12 * sp3; }
    if ((p1 & 2u) != 0u) { snowK = 0.; } }

  if (P.par.y > .5 && alpha < .5) { discard; }
  // snow settles on what faces up and sees the sky
  let sn = G.ssn.x * snowK * skyv * smoothstep(.35, .75, N.y + (vn(v.wp.xz * 1.7) - .5) * .35 * smoothstep(400., 150., vd));
  if (sn > .003) {
    let sp = h21(floor(v.wp.xz * 90.) + floor(v.wp.y * 90.));
    alb = mix(alb, vec3f(.86, .9, .97), sn); rough = mix(rough, mix(.7, .18, step(.975, sp) * smoothstep(14., 3., vd)), sn); metal *= 1. - sn; sss *= 1. - sn * .6; emit *= 1. - sn; wrap *= 1. - sn * .75;
    if (id != 2u && id != 7u) { N = normalize(mix(N, Ng + vec3f(0., .5, 0.), sn * .7)); }
  }
  if (id == 2u || id == 9u) { let fr = G.ssn.y * sat(N.y * .6 + .5); alb = mix(alb, vec3f(.8, .87, .95), fr * .55); }

  let L = G.sun.xyz; let ndl = dot(N, L);
  var shv = 1.;
  if (G.sunC.r + G.sunC.g + G.sunC.b > .001) { shv = shadowAt(v.wp, Ng, vd, soft); }
  let dif = sat((ndl + wrap) / (1. + wrap));
  let sunL = G.sunC.rgb * shv;
  var col = alb * (1. - metal) * sunL * dif;
  col += alb * sunL * sss * (pow(sat(dot(-V, L)), 3.) * 1.1 + sat(-ndl) * .3);
  // sky and ground bounce
  let fc = v.clip.xy * G.res.zw;
  var aoS = mix(textureSampleLevel(aoTex, sampC, fc, 0.).r, 1., P.par.y);
  if (id == 2u || id == 7u) { aoS = mix(aoS, 1., .6); }
  let hemi = mix(G.ambG.rgb * 1.2, G.skyZ.rgb * .7 + G.skyH.rgb * .54, N.y * .5 + .5);
  var amb = hemi * ao * aoS * mix(.2, 1., skyv);
  if (id == 1u) { amb *= 1.2; }
  col += alb * (1. - metal * .7) * amb;
  // highlights
  let H = normalize(L + V); let ndh = sat(dot(N, H)); let a2 = max(rough * rough * rough * rough, 1e-4);
  let D = a2 / (PI * pow(ndh * ndh * (a2 - 1.) + 1., 2.));
  let f0 = mix(vec3f(spec), alb, metal);
  let F = f0 + (1. - f0) * pow(1. - sat(dot(V, H)), 5.);
  col += sunL * sat(ndl) * min(D, 60.) * F * .25;
  if (metal > 0. || spec > .05) {
    let R = reflect(-V, N); let Fe = f0 + (1. - f0) * pow(1. - sat(dot(N, V)), 5.);
    col += skyLite(R) * Fe * (1. - rough) * (1. - rough) * mix(.2, 1., skyv) * aoS * mix(.5, 1.6, metal);
  }
  col += alb * lampsAt(v.wp, N, wrap + metal * .5) + emit;
  col = fogged(col, P.cam.xyz, v.wp);
  return vec4f(col, alpha);
}

// ---- the sky, drawn behind everything
struct SkyOut { @builtin(position) clip: vec4f, @location(0) ndc: vec2f }
@vertex fn vsSky(@builtin(vertex_index) i: u32) -> SkyOut {
  let p = vec2f(f32(i32(i) / 2) * 4. - 1., f32(i32(i) & 1) * 4. - 1.);
  return SkyOut(vec4f(p, 0., 1.), p);
}
@fragment fn fsSky(v: SkyOut) -> @location(0) vec4f {
  let a = P.par.z; // the inverse view-projection is the main one, mirrored in the reflection pass
  let w = G.ivp * vec4f(v.ndc, .5, 1.);
  var rd = normalize(w.xyz / w.w - G.cam.xyz);
  if (P.par.y > .5) { rd.y = -rd.y; }
  return vec4f(skyCol(rd, P.cam.xyz, 1. - P.par.y * .5 + a * 0.), 1.);
}
