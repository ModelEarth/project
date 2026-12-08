// Draws the tiling surface textures and the leaf cards once at startup, so nothing is loaded from a file.
struct BU { layer: f32, kind: f32, lod: f32, pad: f32 }
@group(0) @binding(0) var<uniform> U: BU;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var smp: sampler;
const PI = 3.14159265;
const TAU = 6.2831853;
fn sat(x: f32) -> f32 { return clamp(x, 0., 1.); }
fn h21(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn h22(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
fn ph(p: vec2f, per: vec2f) -> f32 { return h21(p - per * floor(p / per)); }
fn pn(p: vec2f, per: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f);
  return mix(mix(ph(i, per), ph(i + vec2f(1., 0.), per), u.x), mix(ph(i + vec2f(0., 1.), per), ph(i + vec2f(1., 1.), per), u.x), u.y); }
fn pf(p: vec2f, per: vec2f) -> f32 { var a = .5; var s = 0.; var q = p; var r = per; for (var i = 0; i < 4; i++) { s += a * pn(q, r); q *= 2.; r *= 2.; a *= .5; } return s / .9375; }
fn pv(p: vec2f, per: vec2f) -> vec3f {
  let i = floor(p); let f = fract(p); var d1 = 9.; var d2 = 9.; var id = 0.;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let g = vec2f(f32(x), f32(y)); let c = i + g; let cm = c - per * floor(c / per);
    let r = g + h22(cm) * .8 + .1 - f; let d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = h21(cm + 7.3); } else if (d < d2) { d2 = d; }
  } }
  return vec3f(sqrt(d1), sqrt(d2), id);
}
struct Mt { c: vec3f, h: f32, r: f32 }
fn material(L: i32, uv: vec2f) -> Mt {
  var m = Mt(vec3f(.5), .5, .8);
  switch L {
    case 0 { // clapboard: lapped boards, each tucked under the one above
      let b = fract(uv.y * 8.); let id = floor(uv.y * 8.);
      let g = pf(vec2f(uv.x * 6. + id * 3.7, uv.y * 96.), vec2f(6., 96.));
      m.h = (1. - b) * .8 + g * .06; m.c = vec3f(.5 + (g - .5) * .05 - .2 * smoothstep(.84, 1., b)); m.r = .5;
    }
    case 1 { // shingles
      let r = uv.y * 6.; let row = floor(r); let fx = uv.x * 8. + .5 * (row - 2. * floor(row / 2.));
      let t = ph(vec2f(floor(fx), row), vec2f(8., 6.)); let fy = fract(r); let gx = abs(fract(fx) - .5);
      m.h = (1. - fy) * .7 * smoothstep(.5, .45, gx) + t * .15;
      m.c = vec3f(.42 + t * .16) * (1. - .35 * smoothstep(.78, 1., fy)) * (1. - .3 * smoothstep(.45, .5, gx)); m.r = .85;
    }
    case 2 { // dry-stacked fieldstone
      let v = pv(uv * vec2f(4., 9.), vec2f(4., 9.)); let e = v.y - v.x;
      m.h = smoothstep(0., .2, e) * (.75 + .25 * pf(uv * 24., vec2f(24.)));
      m.c = mix(vec3f(.36, .35, .34), vec3f(.6, .56, .5), v.z) * (.3 + .7 * smoothstep(0., .07, e)) * (.75 + .5 * pf(uv * 12., vec2f(12.))) + (pf(uv * 48., vec2f(48.)) - .5) * .14; m.r = .9;
    }
    case 3 { // gravel
      let a = pv(uv * 22., vec2f(22.)); let b = pv(uv * 47. + 3.3, vec2f(47.));
      m.h = max((1. - a.x) * .9, (1. - b.x) * .6);
      m.c = mix(vec3f(.4, .39, .37), vec3f(.62, .59, .54), a.z) * (.65 + .35 * smoothstep(0., .14, a.y - a.x)); m.r = .9;
    }
    case 4 { // grass seen from above
      let n1 = pf(uv * 60., vec2f(60.)); let n2 = pn(uv * 180., vec2f(180.)); let n3 = pf(uv * 6., vec2f(6.));
      m.h = n1 * .6 + n2 * .4; m.c = vec3f(.5 + (n1 - .5) * .26 + (n3 - .5) * .12 + (n2 - .5) * .12); m.r = .9;
    }
    case 5 { // bark
      // plates between deep furrows
      let n = pf(vec2f(uv.x * 22., uv.y * 5.), vec2f(22., 5.)); let n2 = pf(vec2f(uv.x * 60., uv.y * 16.), vec2f(60., 16.));
      let pl = smoothstep(.2, .75, 1. - abs(2. * n - 1.));
      m.h = pl * (.7 + .3 * n2); m.c = vec3f(.2 + .42 * pl + (n2 - .5) * .22 + (pf(uv * 3., vec2f(3.)) - .5) * .1); m.r = .95;
    }
    case 6 { // granite
      let s = pn(uv * 140., vec2f(140.)); let s2 = pf(uv * 9., vec2f(9.));
      m.h = .5 + (s - .5) * .12; m.c = vec3f(.5 + (s - .5) * .2 + (s2 - .5) * .12); m.r = .6;
    }
    case 7 { // cobbles
      // rounded stones of many sizes set in sand, no two alike and in no rows
      let v = pv(uv * 7., vec2f(7.)); let e = v.y - v.x; let n = pf(uv * 19., vec2f(19.));
      let top = smoothstep(.03, .26, e + (n - .5) * .06);
      m.h = top * (.5 + .5 * sqrt(sat(e * 2.))) * (.86 + .14 * n);
      m.c = mix(vec3f(.36, .31, .25), mix(vec3f(.36, .35, .34), vec3f(.6, .56, .5), v.z) * (.82 + .36 * n), top) + (pn(uv * 90., vec2f(90.)) - .5) * .08; m.r = .8;
    }
    case 8 { // moss
      let n = pf(uv * 7., vec2f(7.)); let d = pv(uv * 40., vec2f(40.));
      m.h = n * .7 + (1. - d.x) * .3; m.c = vec3f(.5 + (n - .5) * .4 + (d.z - .5) * .14); m.r = .95;
    }
    case 9 { // soil
      let n = pf(uv * 10., vec2f(10.)); let d = pv(uv * 30., vec2f(30.));
      m.h = n * .5 + (1. - d.x) * .5; m.c = vec3f(.5 + (n - .5) * .25 + (d.z - .5) * .16); m.r = .95;
    }
    case 10 { // planks, running along v
      let bx = uv.x * 6.; let f = fract(bx); let t = ph(vec2f(floor(bx), 3.), vec2f(6., 7.));
      let g = pf(vec2f(bx * 8., uv.y * 3. + t * 7.), vec2f(48., 3.));
      let gap = smoothstep(0., .04, f) * smoothstep(1., .96, f);
      m.h = gap * (.8 + g * .2); m.c = vec3f(.42 + t * .16 + (g - .5) * .3) * (.45 + .55 * gap); m.r = .7;
    }
    case 11 { // rock
      let n = pf(uv * 5., vec2f(5.)); let rdg = 1. - abs(2. * pf(uv * 9. + 5.2, vec2f(9.)) - 1.); let sp = pn(uv * 110., vec2f(110.));
      let vein = smoothstep(.93, 1., 1. - abs(2. * pf(uv * 3. + 1.7, vec2f(3.)) - 1.));
      m.h = n * .5 + rdg * .35 + sp * .1 - vein * .15; m.c = vec3f(.5 + (n - .5) * .32 + (rdg - .5) * .14 + (sp - .5) * .1 - vein * .12); m.r = .85;
    }
    case 12 { // snow
      let n = pf(uv * 5., vec2f(5.)); let sp = pn(uv * 200., vec2f(200.));
      m.h = n; m.c = vec3f(.5 + (n - .5) * .06); m.r = mix(.8, .2, step(.9, sp));
    }
    case 13 { // brushed metal
      let n = pf(vec2f(uv.x * 4., uv.y * 256.), vec2f(4., 256.)); m.h = .5 + (n - .5) * .2; m.c = vec3f(.5 + (n - .5) * .12); m.r = .35;
    }
    case 14 { // woven basket
      let p = uv * 12.; let c = floor(p); let f = fract(p); let o = (c.x + c.y) - 2. * floor((c.x + c.y) / 2.);
      var hh = sin(f.y * PI) * (.6 + .4 * sin(f.x * PI));
      if (o < .5) { hh = sin(f.x * PI) * (.6 + .4 * sin(f.y * PI)); }
      m.h = hh; m.c = vec3f(.36 + .24 * hh); m.r = .8;
    }
    case 15 { // solar tile
      let p = uv * vec2f(4., 8.); let f = abs(fract(p) - .5); let ln = smoothstep(.46, .5, max(f.x, f.y));
      let bus = smoothstep(.06, 0., abs(fract(p.y * 5.) - .5));
      m.h = 1. - ln; m.c = vec3f(.5 + ln * .2 + bus * .05); m.r = .22;
    }
    case 16 { // tea-house roof tile
      let ridge = abs(sin(uv.x * PI * 6.)); let st = fract(uv.y * 4.);
      m.h = ridge * .7 + (1. - st) * .3; m.c = vec3f(.4 + .2 * ridge) * (1. - .3 * smoothstep(.85, 1., st)); m.r = .5;
    }
    case 17 { // brick
      let r = uv.y * 12.; let row = floor(r); let fx = uv.x * 4. + .5 * (row - 2. * floor(row / 2.)); let t = ph(vec2f(floor(fx), row), vec2f(4., 12.));
      let mo = max(smoothstep(.46, .49, abs(fract(fx) - .5)), smoothstep(.4, .46, abs(fract(r) - .5)));
      m.h = (1. - mo) * (.8 + .2 * pf(uv * 40., vec2f(40.))); m.c = mix(vec3f(.42 + t * .18, .4 + t * .12, .4 + t * .1), vec3f(.66), mo); m.r = .9;
    }
    case 18 { // raked gravel
      let a = pv(uv * 30., vec2f(30.)); let gr = .5 + .5 * sin(uv.x * TAU * 8.);
      m.h = gr * .7 + (1. - a.x) * .3; m.c = mix(vec3f(.47), vec3f(.57), a.z) * (.88 + .12 * gr); m.r = .9;
    }
    default { let n = pf(uv * 12., vec2f(12.)); m.h = n * .3; m.c = vec3f(.5 + (n - .5) * .06); m.r = .6; }
  }
  return m;
}
const NSTR = array<f32, 20>(5., 5., 7., 5., 3., 7., 1.5, 7., 4., 4., 4., 6., 1.5, 1., 5., 2., 6., 5., 2.2, 1.);
struct MOut { @location(0) a: vec4f, @location(1) n: vec4f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i) / 2) * 4. - 1., f32(i32(i) & 1) * 4. - 1., 0., 1.); }
@fragment fn fsMat(@builtin(position) fc: vec4f) -> MOut {
  let uv = fc.xy / 512.; let L = i32(U.layer); let e = 1. / 512.;
  let m = material(L, uv); let hx = material(L, uv + vec2f(e, 0.)).h; let hy = material(L, uv + vec2f(0., e)).h;
  let n = normalize(vec3f((m.h - hx) * NSTR[L], (m.h - hy) * NSTR[L], 1.));
  return MOut(vec4f(m.c, m.h), vec4f(n.xy * .5 + .5, m.r, .55 + .45 * m.h));
}

// ---- leaf cards: r shade, g flower, a coverage
fn rot(p: vec2f, a: f32) -> vec2f { let c = cos(a); let s = sin(a); return vec2f(c * p.x + s * p.y, c * p.y - s * p.x); }
fn leafSd(q: vec2f, len: f32, wid: f32) -> f32 { let t = q.x / len; if (t < 0. || t > 1.) { return -1.; } return wid * sin(t * PI) * (1.15 - .5 * t) - abs(q.y); }
fn leaves(uv: vec2f, n: i32, len0: f32, wid0: f32, seed: f32, spread: f32, acc: vec4f) -> vec4f {
  var o = acc;
  for (var i = 0; i < n; i++) {
    let h = h22(vec2f(f32(i) * 3.1 + seed, seed * 1.7 + 2.)); let h2 = h22(vec2f(f32(i) * 7.3 + seed, 9.1));
    let ang = h2.x * TAU; let c = .5 + vec2f(cos(h.x * TAU), sin(h.x * TAU)) * sqrt(h.y) * spread;
    let len = len0 * (.75 + .5 * h2.y); let q = rot(uv - c, ang) + vec2f(len * .5, 0.);
    let sd = leafSd(q, len, wid0 * (.8 + .4 * h.y));
    let a = smoothstep(-.004, .004, sd);
    let shade = (.45 + .55 * h2.y) * (1. - .25 * smoothstep(.006, 0., abs(q.y)));
    o = vec4f(mix(o.r, shade, a), o.g * (1. - a), o.b, max(o.a, a));
  }
  return o;
}
fn leafTexel(L: i32, uv: vec2f) -> vec4f {
  var o = vec4f(.7, 0., 0., 0.);
  switch L {
    case 0 { o = leaves(uv, 80, .1, .024, 1., .41, o); }
    case 1 { // maple
      for (var i = 0; i < 70; i++) {
        let h = h22(vec2f(f32(i) * 3.7 + 5., 2.3)); let h2 = h22(vec2f(f32(i) * 5.1, 8.8));
        let c = .5 + vec2f(cos(h.x * TAU), sin(h.x * TAU)) * sqrt(h.y) * .4; let q = rot(uv - c, h2.x * TAU);
        let th = atan2(q.y, q.x); let r = length(q); let R = .042 + .02 * h2.y;
        let a = smoothstep(-.004, .004, R * (.3 + .7 * pow(abs(cos(th * 2.5)), .7)) - r);
        o = vec4f(mix(o.r, .5 + .5 * h2.y - .2 * smoothstep(.02, 0., r), a), 0., 0., max(o.a, a));
      }
    }
    case 2 { // pine needles
      // tufts: a dense heart of needles, the tips standing clear of it
      for (var i = 0; i < 52; i++) {
        let h = h22(vec2f(f32(i) * 2.9 + 1., 4.4)); let h2 = h22(vec2f(f32(i) * 6.3, 1.2));
        let c = .5 + vec2f(cos(h.x * TAU), sin(h.x * TAU)) * pow(h.y, .6) * .38; let q = rot(uv - c, h2.x * TAU);
        let th = atan2(q.y, q.x); let r = length(q); let R = .065 + .04 * h2.y;
        let nd = abs(fract(th * 6.5 + .5) - .5) / 6.5 * r;
        let tip = smoothstep(.008, .0035, nd) * step(r, R * (.7 + .3 * h21(vec2f(floor(th * 6.5 + .5), f32(i)))));
        let heart = smoothstep(R * .5, R * .26, r + (h21(floor(uv * 150.)) - .5) * R * .25);
        let a = sat(max(tip, heart));
        o = vec4f(mix(o.r, (.35 + .65 * h2.y) * (.62 + .38 * sat(r / R)) + .2 * tip * (1. - heart), a), 0., 0., max(o.a, a));
      }
    }
    case 3 { // ginkgo fans
      for (var i = 0; i < 70; i++) {
        let h = h22(vec2f(f32(i) * 4.1 + 2., 6.6)); let h2 = h22(vec2f(f32(i) * 3.3, 5.5));
        let c = .5 + vec2f(cos(h.x * TAU), sin(h.x * TAU)) * sqrt(h.y) * .4; let q = rot(uv - c, h2.x * TAU);
        let th = atan2(q.y, q.x); let r = length(q); let R = .04 + .016 * h2.y;
        var a = smoothstep(-.004, .004, min(R * (1. - .12 * cos(th * 9.)) - r, (.85 - abs(th)) * r));
        a *= 1. - smoothstep(.012, .004, abs(th) * r) * step(R * .55, r);
        a = max(a, smoothstep(.005, .002, abs(q.y)) * step(q.x, 0.) * step(-.05, q.x));
        o = vec4f(mix(o.r, .55 + .45 * h2.y, a), 0., 0., max(o.a, a));
      }
    }
    case 4 { // small leaves and five-petal flowers
      o = leaves(uv, 60, .085, .022, 3., .41, o);
      for (var i = 0; i < 22; i++) {
        let h = h22(vec2f(f32(i) * 4.7 + 3., 1.1)); let h2 = h22(vec2f(f32(i) * 2.3, 7.7));
        let c = .5 + vec2f(cos(h.x * TAU), sin(h.x * TAU)) * sqrt(h.y) * .4; let q = rot(uv - c, h2.x * TAU);
        let th = atan2(q.y, q.x); let r = length(q); let R = .042 + .016 * h2.y;
        let a = smoothstep(-.004, .004, R * (.45 + .55 * abs(cos(th * 2.5))) - r);
        o = vec4f(mix(o.r, .7 + .3 * smoothstep(0., R, r), a), max(o.g, a), 0., max(o.a, a * .999));
      }
    }
    case 5 { // juniper pads
      var sil = 0.;
      for (var i = 0; i < 9; i++) { let h = h22(vec2f(f32(i) * 3.9 + 2., 5.1)); let h2 = h22(vec2f(f32(i) * 2.7, 3.3));
        sil = max(sil, 1. - length(uv - .5 - vec2f(cos(h.x * TAU), sin(h.x * TAU)) * sqrt(h.y) * .25) / (.11 + .1 * h2.y)); }
      let v = pv(uv * 38., vec2f(38.)); let v2 = pv(uv * 13. + 4.3, vec2f(13.));
      o = vec4f((.3 + .4 * v.z + .3 * v2.z) * (.7 + .3 * smoothstep(0., .5, sil)), 0., 0., smoothstep(.04, .12, sil - (v.x - .25) * .55 - (v2.x - .3) * .2));
    }
    case 6 { // scroll-sawn trim
      let x = abs(fract(uv.x) - .5); let y = uv.y;
      var a = smoothstep(.2, .215, length(vec2f(x, y - .5)));
      a *= smoothstep(.07, .085, length(vec2f(x - .36, y - .3))) * smoothstep(.07, .085, length(vec2f(x - .36, y - .7)));
      a *= smoothstep(0., .015, .93 - .07 * cos(x * TAU * 2.) - y);
      o = vec4f(.85, 0., 0., a);
    }
    case 7 { // evergreen bough
      var a = 0.; var sh = .6;
      for (var k = 0; k < 3; k++) {
        let q = vec2f(uv.x * (11. + f32(k) * 3.) + f32(k) * .37, (uv.y - .5) * 9.);
        let cx = floor(q.x); let fx = fract(q.x) - .5; let hh = h21(vec2f(cx, f32(k)));
        let d = abs(fx - (abs(q.y) * .55 - .2)) ;
        let aa = smoothstep(.13, .05, d) * step(abs(q.y), 2. + 1.6 * hh);
        sh = mix(sh, .4 + .6 * hh, aa); a = max(a, aa);
      }
      a = max(a, smoothstep(.05, .03, abs(uv.y - .5)));
      o = vec4f(sh, 0., 0., a);
    }
    case 8 { // larch: twigs set with small rosettes of needles
      for (var i = 0; i < 30; i++) {
        let fi = f32(i); let h = h22(vec2f(fi * 3.3 + 4., 2.2)); let h2 = h22(vec2f(fi * 5.9, 6.1));
        let c = .5 + vec2f(cos(h.x * TAU), sin(h.x * TAU)) * sqrt(h.y) * .24; let len = .16 + .2 * h2.y;
        let q = rot(uv - c, h2.x * TAU); let qy = q.y + sin(q.x * 11. + h.x * 6.) * .012; let t = q.x / len;
        if (t > 0. && t < 1.) {
          let k = floor(q.x / .034); let l = vec2f(q.x - (k + .5) * .034, qy - (h21(vec2f(k, fi)) - .5) * .028);
          let R = .024 * (1. - .4 * t) * (.7 + .6 * h21(vec2f(k + 3., fi)));
          let a = max(smoothstep(.0045, .002, abs(qy)), smoothstep(.004, -.004, length(l) - R * (.45 + .55 * abs(cos(atan2(l.y, l.x) * 4. + k)))));
          o = vec4f(mix(o.r, .45 + .55 * h21(vec2f(k, fi + 9.)), a), 0., 0., max(o.a, a));
        }
      }
    }
    default {}
  }
  return o;
}
@fragment fn fsLeaf(@builtin(position) fc: vec4f) -> @location(0) vec4f { return leafTexel(i32(U.layer), fc.xy / 512.); }
@fragment fn fsBlit(@builtin(position) fc: vec4f) -> @location(0) vec4f { let d = vec2f(textureDimensions(src)); return textureSampleLevel(src, smp, fc.xy * 2. / d, 0.); }
