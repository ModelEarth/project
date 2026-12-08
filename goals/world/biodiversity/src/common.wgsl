diagnostic(off, derivative_uniformity);
struct Light { pos: vec4f, col: vec4f }
struct Globals {
  vp: mat4x4f, ivp: mat4x4f, sh: array<mat4x4f, 3>,
  cam: vec4f,   // xyz, time
  sun: vec4f,   // direction to the light, night 0..1
  sunC: vec4f,  // light color, sun disc brightness
  skyZ: vec4f,  // zenith, exposure
  skyH: vec4f,  // horizon away from the sun, stars
  ambG: vec4f,  // ground bounce, dust density
  fogB: vec4f,  // extinction per channel, scale height
  fogC: vec4f,  // ambient dust color, sun scatter strength
  wind: vec4f,  // direction x,z, strength, gust
  res: vec4f,   // w, h, 1/w, 1/h
  casc: vec4f,  // cascade far distances, texel size of the first
  ssn: vec4f,   // snow, frost, blossom, fruit
  mode: vec4f,  // holiday, edit, solar shimmer, lake level
  misc: vec4u,  // visible groups, lights, frame, -
  pal: array<vec4f, 16>, // foliage color by species, a = how many leaves are left
  grs: vec4f,   // lawn color, ice on the stream
  mdw: vec4f,   // meadow color, lamps lit 0..1
  skyS: vec4f,  // horizon toward the sun, cloud amount
  ext: vec4f,   // sun disc size, window glow, spirit glow, projection scale
  koi: vec4f,   // where a koi last broke the surface: x, z, seconds since
}
struct PassU { vp: mat4x4f, cam: vec4f, par: vec4f } // par: clip below this y, 1 in the reflection, -, -
struct Inst { m: mat4x4f, tint: vec4f, par: vec4f }
struct LightBuf { l: array<Light, 64>, grid: array<u32, 512> }

@group(0) @binding(0) var<uniform> G: Globals;
@group(0) @binding(1) var<storage, read> inst: array<Inst>;
@group(0) @binding(2) var<storage, read> LB: LightBuf;
@group(0) @binding(3) var shadowTex: texture_depth_2d_array;
@group(0) @binding(4) var shadowSamp: sampler_comparison;
@group(0) @binding(5) var matTex: texture_2d_array<f32>;
@group(0) @binding(6) var nrmTex: texture_2d_array<f32>;
@group(0) @binding(7) var leafTex: texture_2d_array<f32>;
@group(0) @binding(8) var sampR: sampler;
@group(0) @binding(9) var siteA: texture_2d<f32>;
@group(0) @binding(10) var siteB: texture_2d<f32>;
@group(0) @binding(11) var sampC: sampler;
@group(0) @binding(12) var aoTex: texture_2d<f32>;
@group(0) @binding(13) var reflTex: texture_2d<f32>;
@group(0) @binding(14) var depthTex: texture_depth_2d;
@group(1) @binding(0) var<uniform> P: PassU;

const PI = 3.14159265;
const TAU = 6.2831853;
fn sat(x: f32) -> f32 { return clamp(x, 0., 1.); }
fn h11(p: f32) -> f32 { var x = fract(p * .1031); x *= x + 33.33; x *= x + x; return fract(x); }
fn h21(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn h22(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
fn h31(p: vec3f) -> f32 { var q = fract(p * .1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
fn vn(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2f(1., 0.)), u.x), mix(h21(i + vec2f(0., 1.)), h21(i + vec2f(1., 1.)), u.x), u.y); }
fn fbm(p: vec2f) -> f32 { var a = .5; var s = 0.; var q = p; for (var i = 0; i < 4; i++) { s += a * vn(q); q = q * 2.03 + vec2f(17.1, 9.7); a *= .5; } return s; }
// interleaved gradient noise, for dithering
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(.06711056, .00583715)))); }

// ---- the dusty air
fn phase(c: f32, g: f32) -> f32 { let g2 = g * g; return (1. - g2) / (12.566 * pow(max(1. + g2 - 2. * g * c, 1e-4), 1.5)); }
// what the dust sends toward the eye along rd, per unit of what it blocks: an orange halo around the sun with a cool core
// close around the sun the dust scatters blue forward, so the glow there turns cool
fn coolCore(c: f32) -> vec3f { return mix(vec3f(1.), vec3f(.1, .3, 1.5), pow(max(c, 0.), 48.) * .95 * G.sunC.w); }
// close to the eye the glare is held back, so what stands against the sun keeps a dark, crisp outline
fn nearK(d: f32) -> f32 { return mix(.4, 1., smoothstep(15., 170., d)); }
fn sunScatter(rd: vec3f) -> vec3f {
  let c = dot(rd, G.sun.xyz);
  return G.sunC.rgb * G.fogC.w * (vec3f(1., .66, .3) * (phase(c, .75) * .33 + phase(c, .5) * .75) * coolCore(c) + vec3f(.3, .6, 1.) * phase(c, .9) * .05);
}
fn optDepth(ro: vec3f, rd: vec3f, d: f32) -> f32 {
  let H = G.fogB.w; let k = rd.y / H;
  let a = G.ambG.w * exp(-clamp(ro.y + 6., -30., 400.) / H);
  var f = d; if (abs(k) > 1e-5) { f = (1. - exp(clamp(-k * d, -40., 40.))) / k; }
  return a * f;
}
// the eye is at ro; sunPart scales how much unshadowed sun scatter is added here
fn fogged(c: vec3f, ro: vec3f, wp: vec3f) -> vec3f {
  let v = wp - ro; let d = max(length(v), 1e-3); let rd = v / d;
  let T = exp(-optDepth(ro, rd, d) * G.fogB.rgb);
  return c * T + (G.fogC.rgb + sunScatter(rd) * nearK(d)) * (1. - T);
}
fn starField(rd: vec3f) -> f32 {
  let p = rd * 220.; let i = floor(p); let f = fract(p) - .5;
  let h = h31(i); let d = length(f + (vec3f(h31(i + 3.1), h31(i + 7.7), h31(i + 1.3)) - .5) * .6);
  return smoothstep(.12, 0., d) * step(.86, h) * (.4 + 3. * fract(h * 91.7));
}
fn skyCol(rd0: vec3f, ro: vec3f, disc: f32) -> vec3f {
  let rd = normalize(vec3f(rd0.x, max(rd0.y, -.02), rd0.z));
  let up = max(rd.y, 0.); let c = dot(rd, G.sun.xyz);
  var col = mix(G.skyH.rgb, G.skyZ.rgb, pow(up, .5));
  col = mix(col, G.skyS.rgb, exp(-up * 5.5) * (.25 + .75 * pow(max(c * .5 + .5, 0.), 3.)));
  // thin high cloud
  let cp = rd.xz / (rd.y + .1) * 1.2 + vec2f(G.cam.w * .004, 0.);
  let cq = vec2f(cp.x * .8 + cp.y * .6, cp.y * .8 - cp.x * .6); // drawn out into streaks by the high wind
  let cw = cq * vec2f(.75, 2.4) + vec2f(fbm(cq * .7 + 3.) * 1.4, fbm(cq * .9) * .7);
  let cl = smoothstep(.3, .72, fbm(cw)) * (.5 + .7 * fbm(cw * 3.1 + 7.)) * G.skyS.w * smoothstep(.015, .13, rd.y);
  let lit = G.sunC.rgb * (.2 + .7 * pow(max(c, 0.), 5.)) * vec3f(.9, .86, .7) + G.skyH.rgb * .6;
  col = mix(col, lit, sat(cl) * .8);
  col += vec3f(starField(rd)) * G.skyH.w * (1. - cl) * smoothstep(-.02, .2, rd.y);
  let T = exp(-optDepth(ro, rd, 3000.) * G.fogB.rgb);
  let cs = max(c, 0.); let sl = max(G.sunC.r, max(G.sunC.g, G.sunC.b)) * G.sunC.w;
  col = col * coolCore(c) * T + (G.fogC.rgb + sunScatter(rd)) * (1. - T) + vec3f(.2, .45, 1.3) * ((pow(cs, 400.) * 1.6 + pow(cs, 90.) * .5 + pow(cs, 24.) * .12) * sl);
  // dust low in the air all round the horizon: a butterscotch band above the blue-violet distance
  col = mix(col, G.skyS.rgb * .6, exp(-up * 9.) * .5 * (1. - .7 * cs));
  // and a wide tawny halo of it round the sun, outside the blue
  col = mix(col, G.skyS.rgb * .85, pow(cs, 4.) * (1. - pow(cs, 70.)) * .7 * G.sunC.w * exp(-up * 2.2));
  // the disc itself
  let s = G.ext.x;
  col += vec3f(1., .97, .92) * sl * disc * (smoothstep(1. - s, 1. - s * .25, c) * 24. + pow(cs, 3500.) * 3.) * mix(T, vec3f(1.), .5);
  return col;
}

// ---- sun shadow, three cascades
fn shTap(uv: vec2f, ci: i32, z: f32) -> f32 { return textureSampleCompareLevel(shadowTex, shadowSamp, uv, ci, z); }
fn shadowAt(wp: vec3f, N: vec3f, vd: f32, soft: f32) -> f32 {
  var ci = 0; var tex = G.casc.w;
  if (vd > G.casc.x) { ci = 1; tex *= 3.2; }
  if (vd > G.casc.y) { ci = 2; tex *= 3.6; }
  if (vd > G.casc.z) { return 1.; }
  let p = wp + N * tex * 1.6 + G.sun.xyz * tex * .8;
  let sc = G.sh[ci] * vec4f(p, 1.);
  let uv = sc.xy * vec2f(.5, -.5) + .5;
  let r = soft / 2048.;
  var s = shTap(uv + vec2f(-r, -r * .4), ci, sc.z) + shTap(uv + vec2f(r, r * .4), ci, sc.z) + shTap(uv + vec2f(-r * .4, r), ci, sc.z) + shTap(uv + vec2f(r * .4, -r), ci, sc.z);
  s *= .25;
  return mix(s, 1., smoothstep(G.casc.z * .85, G.casc.z, vd));
}

// ---- lamps and the bots' lights, found through a grid over the estate
fn lampsAt(wp: vec3f, N: vec3f, wrap: f32) -> vec3f {
  let g = vec2i(floor((wp.xz - vec2f(-91., -74.)) / 12.));
  var acc = vec3f(0.);
  if (g.x < 0 || g.y < 0 || g.x > 15 || g.y > 15) { return acc; }
  let ci = u32(g.y * 16 + g.x) * 2u;
  for (var k = 0u; k < 8u; k++) {
    let idx = (LB.grid[ci + (k >> 2u)] >> ((k & 3u) * 8u)) & 255u;
    if (idx == 255u) { break; }
    let L = LB.l[idx]; let d = L.pos.xyz - wp; let d2 = dot(d, d); let r2 = L.pos.w * L.pos.w;
    if (d2 > r2) { continue; }
    let f = 1. - d2 / r2;
    let nl = sat((dot(N, d) * inverseSqrt(d2) + wrap) / (1. + wrap));
    acc += L.col.rgb * (f * f / (1. + d2 * .5) * nl);
  }
  return acc;
}
