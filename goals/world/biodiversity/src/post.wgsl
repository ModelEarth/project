// After the scene is drawn: contact shading, light shafts and lamp glow, the 4x resolve, bloom and the final tone.
@group(2) @binding(0) var tA: texture_2d<f32>;
@group(2) @binding(1) var tB: texture_2d<f32>;
@group(2) @binding(2) var tC: texture_2d<f32>;
@group(2) @binding(3) var tMS: texture_multisampled_2d<f32>;
@group(2) @binding(4) var sL: sampler;
@group(2) @binding(5) var<uniform> PU: vec4f;
@group(2) @binding(6) var tD: texture_depth_2d;

struct FOut { @builtin(position) clip: vec4f, @location(0) uv: vec2f }
@vertex fn vsFull(@builtin(vertex_index) i: u32) -> FOut {
  let p = vec2f(f32(i32(i) / 2) * 4. - 1., f32(i32(i) & 1) * 4. - 1.);
  return FOut(vec4f(p, 0., 1.), p * vec2f(.5, -.5) + .5);
}
fn worldAt(uv: vec2f, d: f32) -> vec3f { let w = G.ivp * vec4f(uv.x * 2. - 1., 1. - uv.y * 2., d, 1.); return w.xyz / w.w; }

// ---- contact shading at half size, from the depth pre-pass. PU: tan(fov/2)*aspect, tan(fov/2), near, radius
fn vpos(px: vec2i, full: vec2i) -> vec3f {
  let d = textureLoad(tD, clamp(px, vec2i(0), full - 1), 0);
  let z = PU.z / max(d, 1e-6);
  let ndc = (vec2f(px) + .5) / vec2f(full) * 2. - 1.;
  return vec3f(ndc.x * PU.x * z, -ndc.y * PU.y * z, z);
}
@fragment fn fsAO(v: FOut) -> @location(0) vec4f {
  let full = vec2i(textureDimensions(tD)); let px = vec2i(v.clip.xy) * 2;
  let d0 = textureLoad(tD, px, 0);
  if (d0 <= 0.) { return vec4f(1., 1e4, 0., 1.); }
  let p = vpos(px, full);
  let px1 = vpos(px + vec2i(2, 0), full) - p; let px2 = p - vpos(px - vec2i(2, 0), full);
  let py1 = vpos(px + vec2i(0, 2), full) - p; let py2 = p - vpos(px - vec2i(0, 2), full);
  var ddx = px1; if (abs(px2.z) < abs(px1.z)) { ddx = px2; }
  var ddy = py1; if (abs(py2.z) < abs(py1.z)) { ddy = py2; }
  let n = normalize(cross(ddx, ddy));
  let rw = PU.w * clamp(p.z * .12, .35, 1.6);
  let rpx = clamp(rw / (p.z * PU.y) * f32(full.y) * .5, 3., 90.);
  let a0 = ign(v.clip.xy) * TAU; var occ = 0.;
  for (var i = 0; i < 10; i++) {
    let fi = (f32(i) + .5) / 10.; let a = a0 + f32(i) * 2.39996; let o = vec2f(cos(a), sin(a)) * (rpx * sqrt(fi));
    let q = vpos(px + vec2i(o), full) - p; let d2 = dot(q, q);
    occ += max(dot(n, q) - .02 * p.z, 0.) / (d2 + .0004) * smoothstep(rw * rw * 2.5, rw * rw * .6, d2);
  }
  let ao = sat(1. - occ * rw * .32);
  return vec4f(ao, p.z, 0., 1.);
}
// depth-aware blur of the contact shading (r) carrying view depth (g)
@fragment fn fsAOBlur(v: FOut) -> @location(0) vec4f {
  let c = textureLoad(tA, vec2i(v.clip.xy), 0); let dim = vec2i(textureDimensions(tA));
  if (c.g > 9e3) { return vec4f(1.); }
  var s = 0.; var w = 0.;
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
    let q = textureLoad(tA, clamp(vec2i(v.clip.xy) + vec2i(x, y), vec2i(0), dim - 1), 0);
    let k = exp(-abs(q.g - c.g) / (c.g * .03 + .01)); s += q.r * k; w += k;
  } }
  return vec4f(s / w, c.g, 0., 1.);
}

// ---- light shafts: where the dust along the view ray is in shadow it sends no sunlight, so that part is taken back out.
// Lamps add their glow in the haze. Quarter size.
@fragment fn fsVol(v: FOut) -> @location(0) vec4f {
  let full = vec2i(textureDimensions(depthTex)); let px = vec2i(v.uv * vec2f(full));
  let d = textureLoad(depthTex, clamp(px, vec2i(0), full - 1), 0);
  let ro = G.cam.xyz; let wp = worldAt(v.uv, max(d, 1e-5)); let vv = wp - ro; let dist = length(vv); let rd = vv / dist;
  let far = min(dist, 150.);
  var acc = vec3f(0.);
  if (G.sunC.r + G.sunC.g + G.sunC.b > .001) {
    let j = ign(v.clip.xy); var tPrev = vec3f(1.); var lost = vec3f(0.);
    const N = 28;
    for (var i = 0; i < N; i++) {
      let f0 = (f32(i) + j) / f32(N); let s = far * f0 * f0;
      let f1 = (f32(i) + 1.) / f32(N); let s1 = far * f1 * f1;
      let T = exp(-optDepth(ro, rd, s1) * G.fogB.rgb);
      let p = ro + rd * s;
      var ci = 0; if (s > G.casc.x) { ci = 1; } if (s > G.casc.y) { ci = 2; }
      let sc = G.sh[ci] * vec4f(p, 1.);
      let su = sc.xy * vec2f(.5, -.5) + .5;
      var lit = textureSampleCompareLevel(shadowTex, shadowSamp, su, ci, sc.z);
      if (su.x < 0. || su.y < 0. || su.x > 1. || su.y > 1. || p.y > 45.) { lit = 1.; } // outside the map nothing is known to shade it
      lost += (tPrev - T) * (1. - lit);
      tPrev = T;
    }
    acc -= sunScatter(rd) * nearK(dist) * lost * mix(1., .2, smoothstep(.1, .35, rd.y)); // weaker overhead, where a single shadow reads as a band across the sky
    // shafts through the trees: walk across the picture toward the sun; whatever stands in the way dims the lit haze behind it
    let sp = G.vp * vec4f(ro + G.sun.xyz * 1000., 1.);
    if (sp.w > 0.) {
      let suv = sp.xy / sp.w * vec2f(.5, -.5) + .5; var dv = suv - v.uv; let dl = length(dv * vec2f(G.res.x * G.res.w, 1.));
      dv *= min(1., .55 / max(dl, 1e-4));
      var open = 0.; var wsum = 0.;
      for (var i = 0; i < 20; i++) {
        let f = (f32(i) + j) / 20.; let q = v.uv + dv * f; let wgt = 1. - .6 * f;
        var o = 1.;
        if (q.x > 0. && q.y > 0. && q.x < 1. && q.y < 1.) { o = step(textureLoad(depthTex, vec2i(q * vec2f(full)), 0), .0007); } // sky, or farther than 140 m
        open += o * wgt; wsum += wgt;
      }
      let cs = max(dot(rd, G.sun.xyz), 0.); let hz = vec3f(1.) - exp(-optDepth(ro, rd, min(dist, 400.)) * G.fogB.rgb);
      acc -= sunScatter(rd) * nearK(dist) * hz * (1. - open / wsum) * .62 * smoothstep(.25, .8, cs) * G.sunC.w;
    }
  }
  // lamp glow: the light a point source scatters toward the eye along the ray, in closed form
  let n = G.misc.y;
  for (var i = 0u; i < n; i++) {
    let L = LB.l[i]; if (L.col.w <= 0.) { continue; }
    let q = L.pos.xyz - ro; let t0 = dot(q, rd); let h2 = max(dot(q, q) - t0 * t0, .0009); let h = sqrt(h2);
    if (h > L.pos.w * 1.5) { continue; }
    let a = (atan((far - t0) / h) + atan(t0 / h)) / h;
    let fall = smoothstep(L.pos.w * 1.2, 0., h); acc += L.col.rgb * (min(a, 12.) * L.col.w * G.ambG.w * .55) * fall * fall;
  }
  return vec4f(acc, dist);
}
@fragment fn fsVolBlur(v: FOut) -> @location(0) vec4f {
  let dim = vec2i(textureDimensions(tA)); let c = textureLoad(tA, vec2i(v.clip.xy), 0);
  let dir = vec2i(i32(PU.x), i32(PU.y)); var s = vec3f(0.); var w = 0.;
  for (var i = -3; i <= 3; i++) {
    let q = textureLoad(tA, clamp(vec2i(v.clip.xy) + dir * i, vec2i(0), dim - 1), 0);
    let k = exp(-f32(i * i) * .18) * exp(-abs(q.a - c.a) / (c.a * .06 + .05)); s += q.rgb * k; w += k;
  }
  return vec4f(s / w, c.a);
}

// ---- 4x resolve, weighted so a bright sample doesn't swamp an edge; adds the shafts and glow
@fragment fn fsResolve(v: FOut) -> @location(0) vec4f {
  let px = vec2i(v.clip.xy); var s = vec3f(0.); var w = 0.;
  for (var i = 0; i < 4; i++) { let c = textureLoad(tMS, px, i).rgb; let k = 1. / (1. + max(c.r, max(c.g, c.b))); s += c * k; w += k; }
  var col = s / w;
  // shafts: pick the quarter-size texel whose depth is closest to this pixel's
  let d = textureLoad(depthTex, px, 0); let wp = worldAt(v.uv, max(d, 1e-5)); let dist = length(wp - G.cam.xyz);
  let qd = vec2f(textureDimensions(tA)); let qp = v.uv * qd - .5; let b = floor(qp); let f = qp - b;
  var vs = vec3f(0.); var vw = 0.;
  for (var y = 0; y < 2; y++) { for (var x = 0; x < 2; x++) {
    let q = textureLoad(tA, clamp(vec2i(b) + vec2i(x, y), vec2i(0), vec2i(qd) - 1), 0);
    let bw = mix(1. - f.x, f.x, f32(x)) * mix(1. - f.y, f.y, f32(y));
    let k = bw / (.02 + abs(q.a - dist) / max(dist, 1.)); vs += q.rgb * k; vw += k;
  } }
  // never take away more sun haze than the scene shader put in front of this pixel
  let rd = (wp - G.cam.xyz) / max(dist, 1e-3); let lim = sunScatter(rd) * nearK(dist) * (1. - exp(-optDepth(G.cam.xyz, rd, dist) * G.fogB.rgb));
  col = max(col + max(vs / max(vw, 1e-5), -lim), col * .45); // (nor so much that a leaf's edge, standing nearer than the depth says, goes black)
  return vec4f(col, 1.);
}

// ---- bloom
@fragment fn fsDown0(v: FOut) -> @location(0) vec4f {
  let t = 1. / vec2f(textureDimensions(tA)); var s = vec3f(0.); var w = 0.;
  for (var i = 0; i < 4; i++) {
    let o = vec2f(f32(i & 1) * 2. - 1., f32(i >> 1) * 2. - 1.) * t;
    let c = textureSampleLevel(tA, sL, v.uv + o, 0.).rgb; let l = max(c.r, max(c.g, c.b));
    let k = 1. / (1. + l); s += c * max(l - PU.x, 0.) / max(l, 1e-4) * k; w += k;
  }
  return vec4f(s / w, 1.);
}
@fragment fn fsDown(v: FOut) -> @location(0) vec4f {
  let t = 1. / vec2f(textureDimensions(tA));
  var s = textureSampleLevel(tA, sL, v.uv, 0.).rgb * 4.;
  s += textureSampleLevel(tA, sL, v.uv + vec2f(-t.x, -t.y), 0.).rgb + textureSampleLevel(tA, sL, v.uv + vec2f(t.x, -t.y), 0.).rgb + textureSampleLevel(tA, sL, v.uv + vec2f(-t.x, t.y), 0.).rgb + textureSampleLevel(tA, sL, v.uv + vec2f(t.x, t.y), 0.).rgb;
  return vec4f(s / 8., 1.);
}
@fragment fn fsUp(v: FOut) -> @location(0) vec4f {
  let t = 1. / vec2f(textureDimensions(tA)); var s = vec3f(0.);
  s += textureSampleLevel(tA, sL, v.uv + vec2f(-t.x, 0.), 0.).rgb + textureSampleLevel(tA, sL, v.uv + vec2f(t.x, 0.), 0.).rgb + textureSampleLevel(tA, sL, v.uv + vec2f(0., -t.y), 0.).rgb + textureSampleLevel(tA, sL, v.uv + vec2f(0., t.y), 0.).rgb;
  s += (textureSampleLevel(tA, sL, v.uv + vec2f(-t.x, -t.y) * .5, 0.).rgb + textureSampleLevel(tA, sL, v.uv + vec2f(t.x, -t.y) * .5, 0.).rgb + textureSampleLevel(tA, sL, v.uv + vec2f(-t.x, t.y) * .5, 0.).rgb + textureSampleLevel(tA, sL, v.uv + vec2f(t.x, t.y) * .5, 0.).rgb) * 2.;
  return vec4f(s / 12. * PU.x, 1.);
}

// ---- the final picture. tA: the scene, tB: bloom
fn tone(x: vec3f) -> vec3f { // a filmic curve that keeps colour in the highlights
  let a = x * (x * 2.51 + .03); let b = x * (x * 2.43 + .59) + .14; return clamp(a / b, vec3f(0.), vec3f(1.));
}
@fragment fn fsFinal(v: FOut) -> @location(0) vec4f {
  var c = textureSampleLevel(tA, sL, v.uv, 0.).rgb;
  c += textureSampleLevel(tB, sL, v.uv, 0.).rgb * PU.x;
  c *= G.skyZ.w;
  let l = dot(c, vec3f(.2126, .7152, .0722));
  c = mix(vec3f(l), c, 1.06);
  c = max(c * .78, vec3f(0.));
  // the curve is run on each channel and on the brightest alone: the first whitens bright colour, the second keeps it
  let m = max(c.r, max(c.g, c.b)); c = mix(tone(c), c * (tone(vec3f(m)).x / max(m, 1e-4)), .45);
  let q = v.uv - .5; c *= 1. - dot(q, q) * .42;
  c = pow(c, vec3f(1. / 2.2));
  c += (ign(v.clip.xy) + ign(v.clip.xy + 37.) - 1.) / 255.;
  return vec4f(c, 1.);
}
