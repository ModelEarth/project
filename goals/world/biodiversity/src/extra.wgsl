
// ---- what you see through: the lake, the stream and runnels, glass. Drawn after everything solid, blended over it.
fn rip(p: vec2f, t: f32) -> vec2f {
  var g = vec2f(0.); var a = 1.; var q = p; var d = vec2f(.8, .6);
  for (var i = 0; i < 5; i++) {
    g += d * cos(dot(q, d) + t * (1.3 + f32(i) * .37) + sin(dot(q, d.yx) * .7 + f32(i))) * a;
    d = vec2f(d.x * .6 - d.y * .8, d.x * .8 + d.y * .6); q *= 1.9; a *= .55;
  }
  return g;
}
struct Air { T: vec3f, s: vec3f }
fn airAt(ro: vec3f, wp: vec3f) -> Air {
  let v = wp - ro; let d = max(length(v), 1e-3); let rd = v / d;
  let T = exp(-optDepth(ro, rd, d) * G.fogB.rgb);
  return Air(T, (G.fogC.rgb + sunScatter(rd) * nearK(d)) * (1. - T));
}
@fragment fn fsTrans(v: VOut, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let id = v.mat.x; let p0 = v.mat.y; let t = G.cam.w;
  let V0 = P.cam.xyz - v.wp; let vd = length(V0); let V = V0 / vd;
  let L = G.sun.xyz; let H = normalize(L + V);
  let hemi = G.skyZ.rgb * .75 + G.skyH.rgb * .45;
  var col = vec3f(0.); var alpha = 0.;
  if (id == 6u) {
    let zb = .1 / max(textureLoad(depthTex, vec2i(v.clip.xy), 0), 1e-6); let thick = max(zb - .1 / v.clip.z, 0.);
    let sh = shadowAt(v.wp, vec3f(0., 1., 0.), vd, 1.6);
    var g = vec2f(0.); var foam = 0.; var ice = 0.; var body = vec3f(.035, .085, .09); var dens = 1.2; var refl = vec3f(0.);
    let lamps = lampsAt(v.wp, vec3f(0., 1., 0.), .3);
    if (p0 == 0u) { // the lake: nearly a mirror, with the wind touching it in patches
      let gust = .35 + 1.3 * smoothstep(.42, .7, fbm(v.wp.xz * .045 + vec2f(t * .012, 0.)));
      g = (rip(v.wp.xz * 1.3, t * .55) * .012 + rip(v.wp.xz * 4.1, t * .9) * .0022) * gust;
      let d = v.wp.xz - G.koi.xy; let r = length(d); let age = G.koi.z;
      if (age > 0. && age < 9.) { g += d / max(r, .05) * cos((r - age * 1.05) * 8.) * .09 * exp(-r * .3 - age * .55) * smoothstep(age * 1.05 + .4, age * 1.05 - .3, r); }
      ice = G.grs.w * smoothstep(.75, .25, thick + (vn(v.wp.xz * 1.3) - .5) * .5);
    } else if (p0 == 1u) { // the stream: the ripples run with it, white where it drops
      let T = v.col.ba * 2. - 1.; let A = vec2f(-T.y, T.x);
      let q = rip(vec2f(v.uv.x * 2.4, v.uv.y * 2.6 - t * 2.1), t * 1.7) * (.08 + .18 * v.col.r) + rip(vec2f(v.uv.x * 7., v.uv.y * 9. - t * 4.), t * 2.6) * .05;
      g = A * q.x + T * q.y;
      let fn1 = vn(vec2f(v.uv.x * 9., v.uv.y * 2.2 - t * 3.4)) * vn(vec2f(v.uv.x * 23. + 3., v.uv.y * 6. - t * 5.)) + .35 * vn(vec2f(v.uv.x * 40., v.uv.y * 14. - t * 8.)) * v.col.r;
      foam = smoothstep(.3, .9, fn1 * (.3 + 2.2 * v.col.r)) * (.3 + .4 * v.col.r) + smoothstep(.6, 1., v.col.r) * .3 * smoothstep(.35, .7, vn(vec2f(v.uv.x * 27., v.uv.y * 1.3 - t * 5.5)));
      ice = G.grs.w * smoothstep(.42, .62, abs(v.uv.x) + (vn(v.wp.xz * 2.6) - .5) * .35) * (1. - smoothstep(.2, .5, v.col.r));
      foam += smoothstep(.62, .82, vn(vec2f(v.uv.x * 13., v.uv.y * 1.1 - t * 1.6))) * .1; // long threads of current
      body = vec3f(.05, .125, .105); dens = 2.8;
    } else { g = rip(v.wp.xz * 9., t * 1.4) * .035; body = vec3f(.03, .06, .055); dens = 1.6;
      if (p0 == 3u) { g = rip(v.wp.xz * 3.1, t * .8) * .03 + rip(v.wp.xz * 8., t * 1.3) * .012; body = vec3f(.05, .125, .105); dens = 3.5; } } // the pool the stream rises from
    let N = normalize(vec3f(-g.x, 1., -g.y));
    var F = .02 + .98 * pow(1. - sat(dot(N, V)), 5.);
    if (p0 == 0u) { F = max(F, .07); } else { F = max(F, .16); }
    if (p0 == 0u) { refl = textureSampleLevel(reflTex, sampC, v.clip.xy * G.res.zw + g * vec2f(.7, 1.6) / (1. + vd * .05), 0.).rgb; }
    else { // garden water lies under trees: it mirrors more leaf and trunk than sky
      // what stands over it: trunks and crowns in the season's colours, with windows of sky between, all broken up by the ripples
      let R = reflect(-V, N); let rq = R.xz / max(R.y, .22) * 1.5 + mix(v.wp.xz * .3, vec2f(v.uv.x * 1.6, v.uv.y * .4 - t * .04) + v.wp.xz * .05, f32(p0 == 1u));
      let cn = smoothstep(.44, .6, fbm(rq * .8 + 3.) + R.y * .2);
      let trees = mix(vec3f(.03, .036, .03), mix(G.pal[6].rgb, G.pal[3].rgb, vn(rq * 1.7)) * .1 + vec3f(.04, .045, .035), smoothstep(.4, .75, vn(rq * 2.3 + 9.))) * (hemi * .8 + G.sunC.rgb * .1);
      refl = mix(trees, skyLite(R) * .6, cn * .8); }
    // the sun on the water: a hot core, and glitter where small facets catch it
    var spec = pow(sat(dot(N, H)), 700.) * 60.;
    let cell = floor(v.wp.xz * 55.); let hc = h22(cell);
    let Ng = normalize(N + vec3f(hc.x - .5, 0., hc.y - .5) * .22);
    spec += pow(sat(dot(Ng, H)), 1400.) * 260. * step(.55, fract(hc.x * 17. + t * (.8 + hc.y))) * smoothstep(34., 4., vd);
    var lit = hemi * .8 + G.sunC.rgb * sh * .1 + lamps * .6;
    if (p0 == 1u) { lit += G.sunC.rgb * sh * .12; }
    var ad = 1. - exp(-thick * dens);
    if (p0 == 1u) { ad = 1. - exp(-thick * max(V.y, .12) * 2.2 * dens); } // a shallow brook stays clear however low the eye: its depth counts, not the slant through it
    col = refl * F + G.sunC.rgb * sh * spec * .02 + body * lit * (1. - F) * ad;
    alpha = F + (1. - F) * ad;
    if (p0 == 2u && G.mdw.w > .01) { col += vec3f(.25, .7, 1.) * G.mdw.w * .5 * (.6 + .4 * sin(v.uv.y * 3. - t * 2.)); }
    let white = (hemi * .75 + G.sunC.rgb * sh * .17 + lamps);
    col = mix(col, vec3f(.8, .86, .9) * white, foam * .85); alpha = mix(alpha, 1., foam * .85);
    if (ice > .003) { // thin ice: milky, with a dull shine
      let ic = vec3f(.62, .72, .8) * white * (.75 + .25 * vn(v.wp.xz * 7.)) + refl * F * .6 + G.sunC.rgb * sh * pow(sat(dot(vec3f(0., 1., 0.), H)), 90.) * .5;
      col = mix(col, ic, ice); alpha = mix(alpha, .93, ice);
    }
    var edge = smoothstep(0., .035, thick);
    if (p0 == 0u) { edge = smoothstep(0., .16 + .2 * vn(v.wp.xz * .9), thick); }
    else if (p0 == 1u) { // a thin bright lap where the water meets stones and bank
      edge = smoothstep(0., .06, thick); }
    col *= edge; alpha *= edge;
    if (p0 == 1u) { let lk = 1. - v.col.g; col *= lk; alpha *= lk; }
  } else { // glass
    var N = normalize(v.n); if (dot(N, V) < 0.) { N = -N; }
    let F = .04 + .96 * pow(1. - sat(dot(N, V)), 5.);
    col = skyLite(reflect(-V, N)) * F * .5 + G.sunC.rgb * pow(sat(dot(N, H)), 900.) * 1.4;
    alpha = F * .5 + .03;
    if (p0 == 0u) { let k = G.mdw.w; col += vec3f(1., .58, .22) * k * (.9 + .5 * sin(t * 11. + v.par.x * 40.) * sin(t * 7.3 + v.par.x * 13.)); alpha += .1 * k; }
    else if (p0 == 1u) { // the towers' glass: beaded with condensation
      let c = floor(v.uv * vec2f(46., 70.)); let hb = h21(c); let f = fract(v.uv * vec2f(46., 70.)) - .5;
      let bead = smoothstep(.34, .1, length(f + (h22(c) - .5) * .4)) * step(.88, hb);
      col += (hemi * .5 + G.sunC.rgb * .6) * bead * .1 + vec3f(.3, .75, 1.) * G.mdw.w * .12; alpha += .02 + bead * .1;
    } else { col += vec3f(1., .6, .2) * .03; alpha += .05; }
  }
  let air = airAt(P.cam.xyz, v.wp);
  return vec4f(col * air.T + air.s * alpha, alpha);
}

// ---- small things in the air: snow, petals, leaves, mist, spray, smoke, drops, dragonflies. Each emitter's particles are
// placed from the clock alone, so nothing is stored or updated per particle.
struct Em {
  pos: vec4f, // origin, amount
  vel: vec4f, // first velocity (or drift), spread (or sway)
  par: vec4f, // life, gravity, size, growth  (flakes: box width, box height, size, tumble)
  col: vec4f, // color, kind: 0 thrown, 1 flakes, 2 tumbling leaves, 3 dragonflies
  ex: vec4f,  // turn of the first velocity per second, own glow, origin scatter, wind drift  (leaves: the color they vary toward)
}
@group(2) @binding(0) var<uniform> EM: array<Em, 32>;
struct POut { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f, @location(2) @interpolate(flat) k: vec2f }
@vertex fn vsPart(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> POut {
  let ei = ii >> 13u; let e = EM[ei]; let i = f32(ii & 8191u); let t = G.cam.w; let kind = e.col.w;
  let k = array<u32, 6>(0u, 1u, 2u, 2u, 1u, 3u)[vi]; var q = vec2f(f32(k & 1u), f32(k >> 1u)) * 2. - 1.;
  let h = vec3f(h11(i * 1.37 + f32(ei) * 31.7 + .5), h11(i * 2.11 + f32(ei) * 7.3 + 1.7), h11(i * 3.73 + f32(ei) * 13.1 + 4.1));
  let h2 = vec3f(h11(i * 5.19 + 9.1), h11(i * 6.31 + 2.3), h11(i * 7.77 + 5.9));
  var p = e.pos.xyz; var size = e.par.z; var a = e.pos.w; var tint = vec3f(1.); var shape = 0.; var glow = 0.; var uq = q;
  if (kind < .5) {
    let life = e.par.x * (.7 + .6 * h2.x); let ph = fract(t / life + h.x); let age = ph * life; let born = t - age;
    let ang = born * e.ex.x; let ca = cos(ang); let sa = sin(ang);
    let v0 = vec3f(e.vel.x * ca - e.vel.z * sa, e.vel.y, e.vel.x * sa + e.vel.z * ca) + (vec3f(h.y, h.z, h2.y) - .5) * 2. * e.vel.w;
    p += (vec3f(h2.z, h2.x, h.y) - .5) * vec3f(1., .25, 1.) * e.ex.z + v0 * age - vec3f(0., .5 * e.par.y * age * age, 0.);
    p += vec3f(G.wind.x, 0., G.wind.y) * (G.wind.z * e.ex.w * age * (.6 + .8 * h2.y));
    size *= (1. + e.par.w * ph) * (.7 + .6 * h.z);
    a *= smoothstep(0., .1, ph) * smoothstep(1., .55, ph); glow = e.ex.y;
  } else if (kind < 2.5) {
    let box = vec3f(e.par.x, e.par.y, e.par.x);
    let sway = vec3f(sin(t * .7 + h.x * 40.), 0., cos(t * .6 + h.y * 31.)) * e.vel.w;
    let w = h * box + e.vel.xyz * t * (.7 + .6 * h2.x) + sway;
    let f = fract((w - G.cam.xyz) / box);
    p = G.cam.xyz + (f - .5) * box;
    let m = max(abs(f.x - .5), max(abs(f.y - .5), abs(f.z - .5)));
    a *= smoothstep(.5, .42, m) * step(G.mode.w + .02, p.y) * smoothstep(mix(.5, 2.6, f32(kind > 1.5)), mix(2.4, 5., f32(kind > 1.5)), length(p - P.cam.xyz)) * mix(1., smoothstep(15., 7., length(p - P.cam.xyz)), f32(kind > 1.5));
    size *= .6 + .8 * h2.y;
    if (kind > 1.5) {
      let an = t * e.par.w * (.5 + h2.z) + h.x * 6.28; let c = cos(an); let s = sin(an);
      q = vec2f(q.x * c - q.y * s, (q.x * s + q.y * c)); q.y *= max(abs(cos(t * e.par.w * 1.4 * (.6 + h.y) + h.z * 9.)), .18);
      tint = mix(vec3f(1.), e.ex.xyz, h2.x); shape = 1.; glow = .5 * pow(sat(dot(normalize(p - P.cam.xyz), G.sun.xyz)), 3.) * (1. - G.sun.w);
    }
  } else { // dragonflies: hover, then dart
    let tt = t * .3 + h.x * 20.; let sg = floor(tt); let f = smoothstep(0., .3, fract(tt));
    let pa = vec2f(h11(sg * 7.1 + i * 3.3), h11(sg * 3.7 + i * 9.1)) - .5; let pb = vec2f(h11((sg + 1.) * 7.1 + i * 3.3), h11((sg + 1.) * 3.7 + i * 9.1)) - .5;
    let o = mix(pa, pb, f) * e.ex.z;
    p += vec3f(o.x, .25 + .3 * h.y + .05 * sin(t * 5. + i), o.y) + vec3f(sin(t * 23. + i), 0., cos(t * 19. + i)) * .012;
    q.x *= 2.6; uq = q; shape = 2.; tint = mix(vec3f(1.), vec3f(.5, 1.4, .6), h.z);
  }
  var o: POut;
  let c = P.vp * vec4f(p, 1.);
  o.clip = c + vec4f(q * size * vec2f(G.ext.w * G.res.y * G.res.z, G.ext.w), 0., 0.);
  if (a < .004) { o.clip = vec4f(0., 0., -1., 1.); }
  let vd = length(p - P.cam.xyz);
  let sh = shadowAt(p, vec3f(0., 1., 0.), vd, 1.6);
  let lit = e.col.rgb * tint * (G.skyZ.rgb * .6 + G.skyH.rgb * .4 + G.ambG.rgb * .4 + G.sunC.rgb * sh * .45 + lampsAt(p, vec3f(0., 1., 0.), 1.) * 1.5 + vec3f(glow) * 4. * mix(vec3f(1.), G.sunC.rgb * .4, f32(kind > 1.5 && kind < 2.5)));
  let air = airAt(P.cam.xyz, p);
  o.col = vec4f(lit * air.T + air.s, a);
  if (kind < 1.5) { uq = q; }
  o.uv = uq; o.k = vec2f(shape, h.z);
  return o;
}
@fragment fn fsPart(v: POut) -> @location(0) vec4f {
  var a = v.col.a;
  if (v.k.x < .5) { a *= smoothstep(1., .25, length(v.uv)); }
  else if (v.k.x < 1.5) { // a leaf: pointed, toothed, a stalk, a midrib and veins, one half catching more light than the other
    let x = v.uv.x; let y = v.uv.y; let ay = abs(y);
    let w = pow(max(1. - x * x, 0.), .8) * (.46 - .2 * x) * (1. + .09 * sin(x * 17. + v.k.y * 9.)) - ay;
    let leaf = smoothstep(0., .07, w) * step(-.72, x); let stalk = smoothstep(.05, .02, ay) * step(x, -.7) * step(-.98, x);
    let vein = smoothstep(.05, .015, ay) + .5 * smoothstep(.12, .03, abs(fract((x - ay * .9) * 3.2) - .5)) * step(.05, ay);
    a *= max(leaf, stalk);
    return vec4f(v.col.rgb * (1. - .3 * sat(vein)) * (.82 + .3 * step(0., y)) * a, a); }
  else { let d = abs(v.uv); a *= max(smoothstep(.16, .08, d.y) * step(d.x, 2.6), smoothstep(1., .6, d.y) * smoothstep(.7, .4, abs(d.x - .5)) * .35); }
  return vec4f(v.col.rgb * a, a);
}
