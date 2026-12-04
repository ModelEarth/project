/* The animals that can be added to the underwater world (assets.csv, ../assets.js), drawn in its main pass with its own
   light, fog and caustics. Each kind has one procedural mesh. What bends a body is in the vertex shader (bend, arm): waves,
   strokes, pulses and steps, driven by a phase that runs with the animal's speed. Where each one goes is here (step): they
   steer by the same distances as the fly-through, keep to their depths and their own part of the sea, and keep off the
   camera. Buffers are made once, and nothing is allocated per frame. */
const { sin, cos, abs, min, max, hypot, floor, exp, PI, random, atan2, sign } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), wrap = (a) => a - 2 * PI * Math.round(a / (2 * PI)), mix = (a, b, t) => a + (b - a) * t;

// What each kind is like. size: meters kept from rock. speed: meters per second. band: depths it swims between. roam: how far from home
const KINDS = {
  shark: { size: 1.5, speed: 1.9, beat: 2.1, turn: .55, band: [-44, -6], roam: 46, off: 5 },
  octopus: { size: .8, speed: .32, beat: 1, turn: .8, roam: 22, off: 3, bed: true },
  "sea-turtle": { size: 1, speed: .8, beat: 1.5, turn: .5, band: [-42, -4], roam: 34, off: 3.5 },
  dolphin: { size: 1.2, speed: 3.6, beat: 1.75, turn: .95, band: [-36, -3], roam: 48, off: 4 },
  jellyfish: { size: .9, speed: .5, beat: 1, turn: .2, band: [-42, -7], roam: 20, off: 3 },
  "moray-eel": { size: .45, speed: .55, beat: 4.4, turn: 1.2, roam: 9, off: 2.5 },
  whale: { size: 4.2, speed: 1.6, beat: .55, turn: .16, band: [-34, -7], roam: 85, off: 11 },
  crab: { size: .4, speed: .34, beat: 16, turn: 1, roam: 9, off: 1.5, bed: true },
};
const ORDER = Object.keys(KINDS), SLOTS = 48, FLOATS = 12;

// ---- Meshes. Heads point along +z, with y up. Each vertex: position, normal, then t along, part, and two more for the shader
class Mesh {
  constructor() { this.p = []; this.e = []; this.i = []; }
  v(x, y, z, ...e) { this.p.push([x, y, z]); this.e.push([e[0] || 0, e[1] || 0, e[2] || 0, e[3] || 0]); return this.p.length - 1; }
  grid(nu, nv, f, closed, flip) { // f(u, v) is a vertex's fields. flip: its normals face the other way
    const at = []; for (let j = 0; j <= nv; j++) for (let i = 0; i < (closed ? nu : nu + 1); i++) at.push(this.v(...f(i / nu, j / nv)));
    const w = closed ? nu : nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = at[i + w * j], b = at[(i + 1) % w + w * j], c = at[i + w * (j + 1)], d = at[(i + 1) % w + w * (j + 1)]; if (flip) this.i.push(a, c, b, b, c, d); else this.i.push(a, b, c, b, d, c); }
    return this;
  }
  // A body through rings [z, rx, ry, cy], smoothed
  body(rings, part = 0, seg = 22, fine = 4, flat = 0) {
    const at = (t) => { const q = t * (rings.length - 1), i = min(floor(q), rings.length - 2), f = q - i, g = (k) => rings[clamp(k, 0, rings.length - 1)]; return [0, 1, 2, 3].map((n) => { const a = g(i - 1)[n] || 0, b = g(i)[n] || 0, c = g(i + 1)[n] || 0, d = g(i + 2)[n] || 0; return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); }); };
    return this.grid(seg, (rings.length - 1) * fine, (u, v) => { const [z, rx, ry, cy] = at(v), a = u * 2 * PI, y = sin(a); return [cos(a) * max(rx, .001), cy + y * max(ry, .001) * (y < 0 ? 1 - flat : 1), z, v, part, a, 0]; }, true, true);
  }
  // A fin between a root edge (front, back) and a tip edge, with a thin profile and a rounded tip
  fin(rf, rb, tf, tb, part, thick = .03, nu = 8, nv = 9, curve = 0) {
    const d = [tf[0] + tb[0] - rf[0] - rb[0], tf[1] + tb[1] - rf[1] - rb[1], tf[2] + tb[2] - rf[2] - rb[2]], ch = [rb[0] - rf[0], rb[1] - rf[1], rb[2] - rf[2]]; let n = [d[1] * ch[2] - d[2] * ch[1], d[2] * ch[0] - d[0] * ch[2], d[0] * ch[1] - d[1] * ch[0]]; const l = hypot(...n) || 1; n = n.map((x) => x / l);
    for (const s of [1, -1]) this.grid(nu, nv, (u, v) => { const k = s * thick * max(0, sin(PI * Math.sqrt(u))) * (1 - .85 * v), w = curve * sin(PI * v); const r = Math.sqrt(1 - v ** 5), x = .5 + (u - .5) * r, q = [0, 1, 2].map((i) => mix(mix(rf[i], rb[i], x), mix(tf[i], tb[i], x), v) + n[i] * k); q[2] += w * (1 - u); return [...q, u, part, v, s]; }, false, s > 0);
    return this;
  }
  both(f) { for (const s of [1, -1]) f((p) => [p[0] * s, p[1], p[2]], s); return this; }
  ball(c, r, part, seg = 10) { return this.grid(seg, seg, (u, v) => { const a = u * 2 * PI, b = v * PI; return [c[0] + cos(a) * sin(b) * r, c[1] + cos(b) * r, c[2] + sin(a) * sin(b) * r, 0, part, 0, 0]; }, true); }
  tube(path, radius, part, e2 = 0, e3 = 0, seg = 7) { // along points, for legs
    const n = path.length - 1, at = (t) => { const q = t * n, i = min(floor(q), n - 1), f = q - i; return [0, 1, 2].map((k) => mix(path[i][k], path[i + 1][k], f)); };
    return this.grid(seg, n * 4, (u, v) => { const p = at(v), q = at(min(1, v + .02)), o = at(max(0, v - .02)), d = [0, 1, 2].map((k) => q[k] - o[k]), l = hypot(...d) || 1, f = d.map((x) => x / l); let s = abs(f[1]) > .9 ? [1, 0, 0] : [f[2], 0, -f[0]]; const sl = hypot(...s); s = s.map((x) => x / sl); const t = [f[1] * s[2] - f[2] * s[1], f[2] * s[0] - f[0] * s[2], f[0] * s[1] - f[1] * s[0]], a = u * 2 * PI, r = radius(v); return [...p.map((x, k) => x + (s[k] * cos(a) + t[k] * sin(a)) * r), v, part, e2, e3]; }, true);
  }
  // A limb the shader places whole: p is (radius, 0, 0), t along it, the angle around it, and which way it goes
  limb(radius, part, way, seg = 8, along = 26) { return this.grid(seg, along, (u, v) => [radius(v), 0, 0, v, part, u * 2 * PI, way], true); }
  floats() {
    const n = this.p.map(() => [0, 0, 0]);
    for (let k = 0; k < this.i.length; k += 3) { const [a, b, c] = [this.i[k], this.i[k + 1], this.i[k + 2]], A = this.p[a], B = this.p[b], C = this.p[c], x = B.map((q, i) => q - A[i]), y = C.map((q, i) => q - A[i]), m = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; for (const i of [a, b, c]) for (let q = 0; q < 3; q++) n[i][q] += m[q]; }
    return this.p.flatMap((p, i) => { const l = hypot(...n[i]) || 1; return [...p, ...n[i].map((x) => x / l), ...this.e[i]]; });
  }
}
const EYE = 9; // part: an eye
const MESHES = {
  shark() {
    const m = new Mesh().body([[2, 0, 0, .05], [1.9, .1, .07, .04], [1.62, .23, .17, .02], [1.2, .36, .31, 0], [.7, .45, .43, 0], [.1, .46, .46, 0], [-.5, .38, .39, .02], [-1.1, .22, .25, .04], [-1.6, .1, .13, .05], [-1.95, .07, .1, .06], [-2.1, .01, .03, .06]], 0, 26);
    m.fin([0, .36, .62], [0, .38, -.2], [0, 1.02, -.28], [0, .95, -.42], 2, .05).fin([0, .22, -1.1], [0, .2, -1.36], [0, .38, -1.42], [0, .36, -1.48], 2, .02).fin([0, -.18, -1.02], [0, -.14, -1.3], [0, -.36, -1.36], [0, -.34, -1.42], 2, .02);
    m.fin([0, .06, -1.8], [0, .06, -2.06], [0, .98, -2.78], [0, .9, -2.92], 3, .035).fin([0, .06, -1.84], [0, .04, -2.06], [0, -.5, -2.4], [0, -.46, -2.5], 3, .03);
    return m.both((q) => m.fin(q([.36, -.16, .82]), q([.36, -.2, .22]), q([1.28, -.42, -.12]), q([1.18, -.42, -.3]), 1, .045).fin(q([.2, -.28, -.55]), q([.18, -.28, -.85]), q([.42, -.42, -.95]), q([.38, -.42, -1.02]), 1, .02).ball(q([.275, .07, 1.5]), .035, EYE, 8));
  },
  octopus() {
    const m = new Mesh().body([[.86, 0, 0, 0], [.82, .12, .11, 0], [.7, .23, .21, 0], [.5, .29, .26, 0], [.3, .25, .23, 0], [.12, .22, .2, 0], [0, .2, .18, 0], [-.12, .2, .16, 0], [-.22, .12, .08, 0], [-.24, 0, 0, 0]], 0, 24);
    for (const s of [1, -1]) m.ball([.17 * s, .15, .06], .085, 4, 10).ball([.215 * s, .185, .05], .045, EYE, 8);
    for (let i = 0; i < 8; i++) m.limb((t) => .014 + .115 * (1 - t) ** 1.2, 1, (i + .5) / 8 * 2 * PI, 9, 40);
    return m;
  },
  "sea-turtle"() {
    const m = new Mesh().body([[.58, 0, 0, .03], [.55, .16, .07, .03], [.42, .34, .15, .04], [.15, .46, .21, .05], [-.15, .45, .2, .05], [-.42, .31, .13, .03], [-.6, .12, .05, .01], [-.68, 0, 0, 0]], 0, 28, 4, .5);
    m.body([[.96, 0, 0, .04], [.93, .06, .05, .04], [.84, .1, .095, .055], [.72, .1, .09, .05], [.6, .075, .07, .03], [.45, .07, .06, .02]], 3, 14, 3);
    m.fin([0, -.02, -.58], [0, -.02, -.66], [0, -.02, -.8], [0, -.02, -.82], 2, .02);
    return m.both((q) => m.fin(q([.3, .01, .44]), q([.3, .01, .14]), q([1.16, -.02, -.02]), q([1.08, -.02, -.1]), 1, .04, 8, 12, .12).fin(q([.2, 0, -.4]), q([.16, 0, -.56]), q([.5, -.02, -.72]), q([.36, -.02, -.82]), 2, .025).ball(q([.085, .085, .86]), .022, EYE, 8));
  },
  dolphin() {
    const m = new Mesh().body([[1.42, 0, 0, -.03], [1.39, .035, .03, -.03], [1.22, .062, .05, -.03], [1.08, .1, .08, -.02], [1, .16, .16, .02], [.82, .225, .235, .03], [.45, .295, .31, .02], [0, .31, .32, .01], [-.45, .24, .26, .01], [-.9, .11, .15, .01], [-1.2, .045, .09, .01], [-1.36, .01, .03, .01]], 0, 24);
    m.fin([0, .29, .12], [0, .3, -.28], [0, .63, -.3], [0, .6, -.4], 2, .03);
    return m.both((q) => m.fin(q([.22, -.14, .58]), q([.2, -.17, .34]), q([.6, -.38, .18]), q([.55, -.38, .1]), 1, .028).fin(q([.02, .01, -1.14]), q([.02, .01, -1.36]), q([.46, .01, -1.5]), q([.4, .01, -1.56]), 3, .02, 8, 9, .05).ball(q([.168, .0, .9]), .024, EYE, 8));
  },
  jellyfish() {
    const prof = [[.5, 0, 0], [.48, .15, .05], [.4, .3, .25], [.24, .42, .55], [.06, .47, .85], [-.02, .455, 1], [.02, .42, .95], [.2, .34, .55], [.33, .2, .25], [.37, 0, 0]], m = new Mesh();
    m.grid(40, 27, (u, v) => { const q = v * 9, i = min(8, floor(q)), f = q - i, a = u * 2 * PI, s = f * f * (3 - 2 * f), [z, r, t] = [0, 1, 2].map((k) => mix(prof[i][k], prof[i + 1][k], k === 1 ? f : s)); return [cos(a) * max(r, .001), sin(a) * max(r, .001), z, t, 0, a, v > .55 ? 1 : 0]; }, true, true);
    for (let i = 0; i < 18; i++) m.limb((t) => .012 * (1 - t * .7), 1, i / 18 * 2 * PI, 5, 30);
    for (let i = 0; i < 5; i++) m.limb((t) => .07 * (1 - t) ** .7 + .012, 2, i / 5 * 2 * PI, 8, 26);
    return m;
  },
  "moray-eel"() {
    const m = new Mesh().body([[1.1, 0, 0, .01], [1.08, .03, .025, .012], [1, .05, .048, .012], [.88, .065, .075, .012], [.7, .075, .1, .01], [.4, .075, .105, .01], [0, .072, .1, .01], [-.45, .06, .085, .01], [-.85, .04, .06, .01], [-1.15, .018, .03, .01], [-1.28, .002, .004, .01]], 0, 16, 6);
    for (const s of [1, -1]) m.grid(40, 3, (u, v) => { const z = .74 - u * 2, top = .1 * (1 - u * .72) + .01; return [s * .012 * (1 - v), top + v * .1 * Math.sqrt(sin(PI * min(1, u * .92 + .04))), z, u, 2, v, s]; });
    m.body([[1.07, 0, 0, -.015], [1.04, .025, .014, -.018], [.95, .042, .022, -.025], [.84, .045, .028, -.03]], 3, 12, 3);
    return m.both((q) => m.ball(q([.045, .042, .99]), .013, EYE, 8));
  },
  whale() {
    const m = new Mesh().body([[6.2, 0, 0, -.1], [6.05, .5, .28, -.1], [5.6, .85, .55, -.08], [4.8, 1.12, .85, -.04], [3.6, 1.38, 1.2, 0], [2, 1.55, 1.5, 0], [.2, 1.42, 1.42, 0], [-1.6, 1.08, 1.12, .08], [-3.4, .6, .68, .18], [-4.8, .28, .4, .22], [-5.6, .13, .24, .22], [-6, .02, .06, .22]], 0, 32, 5);
    m.fin([0, 1.18, -1.2], [0, 1, -2.1], [0, 1.52, -2], [0, 1.45, -2.2], 2, .1);
    return m.both((q) => m.fin(q([1.2, -.5, 3]), q([1.15, -.6, 2]), q([4.3, -1.35, .9]), q([4.1, -1.4, .45]), 1, .17, 10, 14, .25).fin(q([.06, .22, -5.2]), q([.06, .22, -5.95]), q([2.15, .22, -6.5]), q([1.95, .22, -6.75]), 3, .1, 10, 12, .3).ball(q([1.13, -.2, 4.35]), .07, EYE, 8));
  },
  crab() {
    const m = new Mesh().body([[.2, 0, 0, 0], [.19, .12, .03, 0], [.14, .24, .07, .01], [.04, .31, .11, .015], [-.08, .26, .1, .015], [-.18, .12, .05, .01], [-.21, 0, 0, 0]], 0, 24, 4, .35);
    return m.both((q, s) => {
      for (let i = 0; i < 4; i++) { const z = .1 - i * .085, o = .16 - i * .13; m.tube([q([.2, 0, z]), q([.42, .15, z + o * .5]), q([.56, .02, z + o]), q([.64, -.13, z + o * 1.15])], (t) => .034 * (1 - t) + .006, 2, i, s); }
      m.tube([q([.18, .01, .14]), q([.34, .06, .24]), q([.3, .07, .36])], (t) => .035 + .012 * t, 3, 0, s).body([[.58, 0, 0, .08], [.54, .012, .016, .08], [.46, .035, .05, .075], [.38, .06, .07, .07], [.32, .03, .04, .07]].map((r) => r), 6, 12, 3);
      for (let k = m.p.length - 1; k >= 0 && m.e[k][1] === 6; k--) { m.p[k][0] += s * .27; m.e[k] = [1, 3, 1, s]; }
      m.fin(q([.31, .09, .42]), q([.27, .08, .44]), q([.235, .1, .56]), q([.23, .1, .57]), 3, .03, 5, 5).tube([q([.08, .06, .16]), q([.09, .13, .19])], () => .012, 4, 0, s, 6).ball(q([.09, .14, .195]), .02, EYE, 8);
      m.p.forEach((p, i) => { if (m.e[i][1] === 3 && p[2] > .37 && p[0] * s > 0) m.e[i] = [1, 3, 1, s]; }); // a claw's finger goes with it
    });
  },
};

export const DRAWINGS = (() => {
  const s = (d) => `<svg viewBox="0 0 92 50" aria-hidden="true">${d}</svg>`;
  return {
    shark: s('<path d="M5 25c14-9 34-11 50-7l20 5 12-10-5 13 4 11-12-8c-22 7-47 8-69-4z" fill="#7f97a6"/><path d="M14 27c18 6 40 6 58 1-20 8-42 8-58-1z" fill="#dfe8ec"/><path d="M40 16 48 4l6 14zM38 29l-4 12 14-11z" fill="#6b8494"/><circle cx="16" cy="23" r="1.6" fill="#10202b"/><path d="M26 21v6M29 21v6M32 21v6" stroke="#5b7280"/>'),
    octopus: s('<ellipse cx="46" cy="16" rx="14" ry="13" fill="#c65b4b"/><path d="M36 24c-10 2-10 14-22 14M39 27c-7 5-4 15-15 19M44 28c-3 8 0 14-6 20M49 28c3 8 0 14 6 20M54 27c7 5 4 15 15 19M57 24c10 2 10 14 22 14" fill="none" stroke="#b34d40" stroke-width="5" stroke-linecap="round"/><circle cx="41" cy="20" r="2.4" fill="#ffe6b8"/><circle cx="51" cy="20" r="2.4" fill="#ffe6b8"/><path d="M39.6 20h2.8M49.6 20h2.8" stroke="#222" stroke-width="1.2"/>'),
    "sea-turtle": s('<path d="M30 17C20 4 12 4 8 8c6 2 10 10 16 15zM30 33c-10 13-18 13-22 9 6-2 10-10 16-15zM66 18c8-7 13-6 15-3-5 1-8 4-13 6zM66 32c8 7 13 6 15 3-5-1-8-4-13-6z" fill="#6f9a72"/><ellipse cx="46" cy="25" rx="24" ry="16" fill="#6d5a33"/><path d="M46 9v32M34 12l6 13-6 13M58 12l-6 13 6 13M23 25h46" stroke="#a88f55" fill="none" stroke-width="1.4"/><ellipse cx="17" cy="25" rx="7" ry="5" fill="#7fae80"/><circle cx="13.5" cy="22.6" r="1" fill="#102"/>'),
    dolphin: s('<path d="M4 28c10-2 14-12 34-14 18-1 30 5 40 14l9-3-5 8 2 9-9-6c-18-6-30-6-42-1-10 3-18 1-22-3z" fill="#6f90ab"/><path d="M12 30c14 6 34 2 46 3-16 4-34 6-46-3z" fill="#dbe7ee"/><path d="M44 14c2-7 7-9 11-10-1 5-1 8 3 13zM34 33c-1 6 1 10 5 12 0-6 2-9 5-12z" fill="#5d7d97"/><circle cx="21" cy="24" r="1.5" fill="#122"/>'),
    jellyfish: s('<path d="M24 24a22 18 0 0 1 44 0c0 3-4 2-5.500 0-2 3-5 3-7 0-2 3-6 3-8 0-2 3-6 3-8 0-2 3-5 3-7 0-3 2-8.500 3-8.500 0z" fill="#e7a6d6" fill-opacity=".85"/><path d="M30 26c-3 8 3 12 0 22M38 27c3 7-3 12 1 21M46 27c-3 8 3 13 0 22M54 27c3 7-3 12-1 21M62 26c-3 8 3 12 0 22" fill="none" stroke="#f3c9e8" stroke-width="1.8" stroke-linecap="round"/><path d="M33 14a14 10 0 0 1 12-7" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2"/>'),
    "moray-eel": s('<path d="M8 20c10-8 16 4 24 10s14 6 22 0 16-12 30-6" fill="none" stroke="#7c8a3a" stroke-width="9" stroke-linecap="round"/><path d="M10 15c10-4 16 5 24 11s14 5 20-1 18-12 30-7" fill="none" stroke="#5a672a" stroke-width="2.500"/><circle cx="10" cy="17" r="1.500" fill="#fff6c8"/><path d="M4 22l8 1" stroke="#3b431a" stroke-width="1.200"/>'),
    whale: s('<path d="M3 30c2-14 20-20 42-17 14 2 24 8 33 12 2-6 6-9 11-9-2 4-2 6-1 9 2 2 2 5 0 8-5-1-9-2-12-4-12 8-26 12-42 11C17 39 4 37 3 30z" fill="#4c6379"/><path d="M4 32c10 8 32 9 50 4-16-1-34-2-50-4z" fill="#b8c7d2"/><path d="M10 33.500c12 3 24 4 36 3M14 36c10 2 18 2.500 26 2" stroke="#8fa3b1" fill="none"/><path d="M34 33c4 7 10 11 17 12-3-5-5-9-6-13z" fill="#3d5266"/><circle cx="17" cy="28" r="1.400" fill="#0c1620"/>'),
    crab: s('<path d="M26 28 14 22l-6 8M26 31l-13 2-4 8M30 35l-10 5-2 8M66 28l12-6 6 8M66 31l13 2 4 8M62 35l10 5 2 8" fill="none" stroke="#c65a2e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="46" cy="28" rx="22" ry="12" fill="#d9703c"/><path d="M28 20C20 18 18 10 24 4l2 7 6-5c3 7 0 12-4 14zM64 20c8-2 10-10 4-16l-2 7-6-5c-3 7 0 12 4 14z" fill="#e0824f"/><path d="M41 18v-5M51 18v-5" stroke="#8d3c1c" stroke-width="2"/><circle cx="41" cy="12" r="2" fill="#141414"/><circle cx="51" cy="12" r="2" fill="#141414"/>'),
  };
})();

// ---- The shader, after the world's own (its uniforms g, light, fog and caustics)
const WGSL = /* wgsl */`
struct VI { @location(0) p:vec3f, @location(1) n:vec3f, @location(2) e:vec4f, @location(3) a:vec4f, @location(4) b:vec4f, @location(5) c:vec4f };
struct VO { @builtin(position) cp:vec4f, @location(0) wp:vec3f, @location(1) n:vec3f, @location(2) op:vec3f, @location(3) on:vec3f, @location(4) e:vec4f, @location(5) @interpolate(flat) k:vec4f };
fn rotY(p:vec3f,a:f32)->vec3f{ let c=cos(a); let s=sin(a); return vec3f(c*p.x+s*p.z,p.y,c*p.z-s*p.x); }
fn rotX(p:vec3f,a:f32)->vec3f{ let c=cos(a); let s=sin(a); return vec3f(p.x,c*p.y-s*p.z,c*p.z+s*p.y); }
// How a body bends. b.w: its phase. c: how hard it swims, how it's turning, what it's doing (0 to 1), and its own number. Each kind is c.w's whole part
fn bend(sp:i32,p:vec3f,e:vec4f,ph:f32,c:vec3f,sd:f32)->vec3f{
  var q=p; let amp=c.x; let turn=c.y; let part=i32(e.y+.5); let side=sign(p.x);
  if(sp==0){ // shark: a wave from side to side, growing to the tail
    let s=clamp((1.9-p.z)/4.2,0.,1.15);
    if(part==1){ let v=e.z*e.z; q.y+=v*(.07*sin(ph*.5+sd*6.)-turn*.4*side); q.z-=v*.05*sin(ph*.5); }
    q.x+=(.035+.36*s*s)*amp*sin(ph-s*4.4)+turn*.75*(s-.36)*(s-.36)*2.; if(part==3){ q.x+=.12*amp*sin(ph-5.6)*abs(p.y); }
  } else if(sp==2){ // turtle: its front flippers stroke, down faster than up, and the tips come late
    if(part==1){ let w=max(abs(p.x)-.3,0.); let a=.85*amp*sin(ph+.45*sin(ph)-w*1.1)+.08; let tw=.5*cos(ph-w*.8)*amp; q.x=side*(.3+w*cos(a)); q.y=p.y+w*sin(a)-(p.z-.2)*tw*w; q.z=p.z+w*.34*cos(ph-.5)*amp+turn*w*side*.3; }
    else if(part==2&&abs(p.x)>.02){ let w=max(abs(p.x)-.16,0.); q.y+=w*.4*sin(ph*.5+side); q.x+=side*w*.25*turn; }
    else if(part==3||part==9){ q.y+=.045*sin(ph-1.)*(p.z-.45)*2.; q.x+=turn*.35*(p.z-.45); }
    q.y+=.03*sin(ph+2.2)*amp;
  } else if(sp==3||sp==6){ // dolphin and whale: a wave up and down, and the flukes follow it
    let L=select(1.4,6.1,sp==6); let s=clamp((L-p.z)/(2.*L),0.,1.2); let k=L*.5;
    if(part==1){ let v=e.z; if(sp==6){ let w=max(abs(p.x)-1.2,0.); let a=.42*sin(ph*.5+sd*6.-w*.3)-.1; q.x=side*(1.2+w*cos(a)); q.y=p.y+w*sin(a); q.z-=w*.18*(.5+.5*cos(ph*.5)); } else { q.y+=v*v*(.08*sin(ph*.5)-turn*.25*side); q.z-=v*.08*amp*(.5+.5*sin(ph)); } }
    q.y+=(.02+.28*s*s)*amp*k*sin(ph-s*3.4); if(part==3){ q.y+=-(p.z+L*.82)*.75*amp*cos(ph-3.5)-abs(p.x)*.22*amp*cos(ph-3.9); }
    q.x+=turn*.5*k*(s-.36)*(s-.36)*2.;
  } else if(sp==4){ // a jellyfish's bell: in quickly at its rim, then open again
    let u=pow(.5+.5*sin(ph),2.2); let r=e.x; let w=1.-(.36*u*r*r+.05*sin(ph-1.))*amp; q=vec3f(p.x*w,p.y*w,p.z+(.17*u*r*r-.03*u)*amp*-1.+.1*u*(1.-r)); q.z+=.018*sin(e.z*16.)*r*r; let sc=1.+.04*sin(e.z*16.)*r*r; q=vec3f(q.xy*sc,q.z);
  } else if(sp==5){ // eel: a wave along all of it
    let s=clamp((1.1-p.z)/2.4,0.,1.); q.x+=((.015+.16*s)*sin(ph-s*9.)+.1*s*sin(ph*.31-s*3.))*amp+turn*.4*(s-.3)*(s-.3)*2.; if(part==2){ q.x+=.03*e.z*sin(ph*1.6-s*26.); } if(part==3){ q.y-=(.03+.03*sin(ph*.35+sd*6.))*max(0.,p.z-.84)*4.; } q.y+=.05*s*sin(ph*.4-s*4.);
  } else if(sp==7){ // crab: legs step in turn, and its claws lift
    if(part==2){ let t=e.x; let f=ph+e.z*3.14159+select(0.,3.14159,e.w>0.)*.0+e.z*.35; q.y+=max(0.,sin(f))*.1*t*amp; q.x+=cos(f)*.09*t*amp; q.z+=sin(f*.5+e.z)*.012*t; }
    else if(part==3){ let t=clamp(e.x+e.z,0.,1.); let l=.5+.5*sin(ph*.13+sd*9.+e.w); q.y+=t*(.12*l*(1.+c.z)+.015*sin(ph*.9)); q.z+=t*.04*l; q.x+=t*e.w*.05*sin(ph*.21); }
    q.y+=.012*sin(ph*2.)*amp;
  } else if(sp==1){ // an octopus's mantle: out with each breath. On the bed it leans back over the arms, and jetting it leads
    let u=.5+.5*sin(ph*2.); let m=c.z; let r=1.+(.09*u+.1*m*(u-.5))*ss(.05,.6,p.z); q=vec3f(p.x*r,p.y*r,p.z*(1.-.05*u)); q.y+=.05*sin(ph*.7+p.z*3.)*ss(.2,.9,p.z); q=rotX(q,mix(-.95+.12*sin(ph*.5),-.06,m)); q+=vec3f(0.,mix(.34+.03*sin(ph*.8),.2,m),mix(-.02,.1,m)); q.z=mix(-q.z,q.z,m);
  }
  return q;
}
// Where a limb's middle is: an octopus's arm, or a jellyfish's tentacle (1) or mouth arm (2)
fn arm(sp:i32,part:i32,t:f32,w:f32,ph:f32,c:vec3f,sd:f32)->vec3f{
  let d=vec2f(sin(w),cos(w)); let o=vec2f(d.y,-d.x);
  if(sp==1){
    let k=w*1.27; let m=c.z; let step=sin(ph+w*2.)*c.x; let lift=max(0.,step);
    let wave=.2*t*sin(ph*.8+k*3.-t*4.5)+.16*t*t*sin(ph*.55+k*7.)+.28*t*t*t*sin(k*11.+ph*.23); let out=.13+1.35*t*(.82+.2*step*t+.1*sin(k*5.+ph*.3)); let tip=t*t*t*t;
    let a=vec3f(d*(out-.3*tip*(.5+.5*sin(k*9.+ph*.4)))+o*wave,0.).xzy+vec3f(0.,.26*(1.-t)*(1.-t)+.055*(1.-t)+.02+lift*.3*sin(3.14159*t)*t+tip*.24*(.5+.5*sin(k*9.+ph*.6)),0.);
    let f=.5+.5*sin(ph*2.); let g=vec3f(d*(.12+.2*t*(1.-f*.55)*sin(3.14159*min(t*1.4,1.)))+o*.1*t*t*sin(ph*1.5+k*3.-t*5.),0.); let b=vec3f(g.x,.2+g.y*.8+.05*sin(ph*1.2-t*4.)*t,-.05-1.5*t);
    return mix(a,b,m);
  }
  let u=pow(.5+.5*sin(ph-.5),2.2);
  if(part==1){ let r=.44*(1.-.34*u*c.x); let y=t*(1.9+.5*sin(w*7.)); let l=ph-.6-t*4.; return vec3f(d*(r*(1.-.3*t)+.07*t*sin(l+w*2.))+o*(.1*t*sin(l*.7+w*5.)+.22*t*t*sin(ph*.21+w*3.+t*3.)),-.02-y*(1.-.06*u)); }
  let l=ph-.8-t*3.2; return vec3f(d*(.07+.13*t+.05*t*sin(l+w))+o*(.07*t*sin(l*.8+w*3.)+.02*sin(t*38.+w)),.24-t*1.15);
}
@vertex fn vs(i:VI)->VO{
  var o:VO; let sp=i32(floor(i.c.w)); let sd=fract(i.c.w); let ph=i.b.w; let part=i32(i.e.y+.5); var p:vec3f; var n:vec3f;
  if((sp==1&&part==1)||(sp==4&&part>0)){
    let t=i.e.x; let a=arm(sp,part,t,i.e.w,ph,i.c.xyz,sd); let f=normalize(arm(sp,part,t+.02,i.e.w,ph,i.c.xyz,sd)-arm(sp,part,t-.02,i.e.w,ph,i.c.xyz,sd)+vec3f(1e-5));
    var up=vec3f(0.,1.,0.); if(sp==4){ up=vec3f(sin(i.e.w),cos(i.e.w),0.1); } var s=normalize(cross(f,up)+vec3f(1e-4)); let v=cross(s,f); var r=i.p.x; if(sp==4&&part==2){ r*=1.+.5*sin(i.e.z*3.+t*30.); }
    n=s*cos(i.e.z)+v*sin(i.e.z); p=a+n*r;
  } else {
    let h=.012; let t1=normalize(cross(i.n,select(vec3f(0.,1.,0.),vec3f(1.,0.,0.),abs(i.n.y)>.8))); let t2=cross(i.n,t1);
    p=bend(sp,i.p,i.e,ph,i.c.xyz,sd); n=cross(bend(sp,i.p+t1*h,i.e,ph,i.c.xyz,sd)-p,bend(sp,i.p+t2*h,i.e,ph,i.c.xyz,sd)-p); n=n/(length(n)+1e-9); if(sp!=1&&dot(n,i.n)<0.){n=-n;} if(sp==1&&i.c.z<.5){n=-n;}
  }
  let cy=cos(i.b.x); let sy=sin(i.b.x); let cp=cos(i.b.y); let spi=sin(i.b.y); let F=vec3f(sy*cp,spi,-cy*cp); let R0=vec3f(cy,0.,sy); let U0=cross(R0,F); let cr=cos(i.b.z); let sr=sin(i.b.z); let R=R0*cr+U0*sr; let U=U0*cr-R0*sr;
  let l=p*i.a.w; o.wp=i.a.xyz+R*l.x+U*l.y+F*l.z; o.n=R*n.x+U*n.y+F*n.z; o.cp=g.vp*vec4f(o.wp,1.); o.op=select(i.p,p,(sp==1&&part==1)||(sp==4&&part>0)); o.on=select(i.n,n,(sp==1&&part==1)||(sp==4&&part>0)); o.e=i.e; o.k=vec4f(f32(sp),sd,ph,i.c.z); return o;
}
fn spots(p:vec2f,s:f32)->f32{ return textureSampleLevel(tD,sR,p*s,0.).a; }
struct FO { @location(0) c:vec4f, @builtin(sample_mask) m:u32 };
@fragment fn fs(i:VO)->FO{
  let dist=length(i.wp-g.cam.xyz); let ca=caus(i.wp,dist); let V=normalize(g.cam.xyz-i.wp); var n=normalize(i.n); if(dot(n,V)<-.15){n=-n;}
  let sp=i32(i.k.x+.5); let sd=i.k.y; let part=i32(i.e.y+.5); let op=i.op; let on=normalize(i.on); let L=g.sun.xyz; let z=zone(i.wp); let vv=vol(i.wp);
  let tx=textureSample(tD,sR,op.zy*.35+sd); let ty=textureSample(tD,sR,op.xz*1.3+sd*3.); let tz=textureSample(tD,sR,vec2f(op.z*.8,op.y+op.x*.6)*2.6);
  var alb=vec3f(.3); var gloss=.5; var thin=0.; var glow=vec3f(0.); let up=on.y;
  if(sp==0){ let edge=up*.8+op.y*1.1+(tx.b-.5)*.5; alb=mix(vec3f(.5,.54,.55),mix(vec3f(.11,.15,.18),vec3f(.2,.25,.28),tx.a),ss(-.22,.16,edge)); if(part>0&&part<9){ alb=mix(vec3f(.13,.17,.2),vec3f(.2,.24,.26),tx.a); alb=mix(alb,vec3f(.06,.08,.09),ss(.8,1.,i.e.z)*.7); if(part==1){alb=mix(alb,vec3f(.5,.54,.55),ss(.1,-.4,up)*.8);} }
    if(part==0){ let gz=(op.z-.86)/.07; let gk=abs(fract(gz)-.5); alb*=1.-.7*step(0.,gz)*step(gz,5.)*ss(.14,.04,gk)*ss(-.16,-.06,op.y)*ss(.2,.08,op.y)*step(.2,abs(op.x)); let mth=abs(op.z-1.5+abs(op.x)*abs(op.x)*4.); alb*=1.-.75*ss(.05,.015,mth)*step(op.y,-.06); } gloss=.35; }
  else if(sp==1){ let pulse=.5+.5*sin(i.k.z*.23+sd*20.); let mot=ss(.35,.7,ty.b*.6+tz.b*.55); alb=mix(vec3f(.85,.1,.06),vec3f(1.,.26,.14),mot); alb=mix(alb,mix(vec3f(.6,.2,.16),vec3f(.95,.46,.3),mot),pulse*.6); if(part==1){ alb*=.85+.3*tz.a; let under=ss(.25,-.45,cos(i.e.z-4.71)*-1.); let su=ss(.3,.12,length(vec2f(fract(i.e.x*34.)-.5,(i.e.z-4.71)*1.1-sign(i.e.z-4.71)*.35))); let low=ss(-.2,-.7,sin(i.e.z)); alb=mix(alb,vec3f(.95,.4,.34),low*.7); alb=mix(alb,vec3f(1.,.7,.62),su*low); alb*=.8+.2*under; } if(part==4){ alb=vec3f(.95,.22,.12); } gloss=.45; n=normalize(n+(vec3f(tz.r,.5,tz.g)-.5)*.4); }
  else if(sp==2){ if(part==0){ let c=vec2f(op.x*4.2,op.z*3.9); let r=floor(c.y); let f=abs(fract(vec2f(c.x+.5*fract(r*.5)*2.,c.y))-.5); let seam=ss(.4,.48,max(f.x,f.y)); let ray_=.5+.5*sin(atan2(f.x-.2,f.y-.2)*9.+tx.b*6.); alb=mix(vec3f(.2,.13,.05),vec3f(.36,.26,.1),ray_*tx.a*1.2); alb=mix(alb,vec3f(.09,.06,.03),seam*.8); alb=mix(alb,vec3f(.6,.55,.36),ss(.05,-.35,up)); gloss=.6; } else { let c=ss(.42,.6,ty.a); alb=mix(vec3f(.5,.5,.34),vec3f(.15,.19,.12),c*ss(-.3,.2,up)); alb=mix(alb,vec3f(.6,.57,.4),ss(0.,-.6,up)); gloss=.3; } }
  else if(sp==3){ let e=up+op.y*1.6+.25*sin(op.z*2.4+.6); alb=mix(vec3f(.62,.66,.68),vec3f(.3,.37,.42),ss(-.8,-.1,e)); alb=mix(alb,vec3f(.1,.14,.18),ss(.0,.75,e)); if(part>0&&part<9){alb=vec3f(.12,.16,.2);} alb*=.9+.2*tx.a; gloss=.95; }
  else if(sp==4){ let rim=pow(1.-abs(dot(n,V)),1.6); let r=i.e.x; if(part==0){ let ribs=.5+.5*cos(i.e.z*16.); alb=mix(vec3f(.55,.22,.42),vec3f(.85,.6,.78),r*.5+ribs*.3); thin=.55-.5*rim; let gon=ss(.28,.06,abs(length(op.xy)-.2))*ss(.2,.6,.5+.5*cos(i.e.z*4.)); glow=(vec3f(.3,.14,.32)*rim*1.5+vec3f(.45,.16,.3)*gon*.55+vec3f(.16,.1,.2)*ss(.8,1.,r))*vv.g; } else { alb=mix(vec3f(.8,.5,.68),vec3f(.6,.3,.55),i.e.x); thin=select(.35,.5,part==2); glow=vec3f(.14,.07,.15)*(1.-i.e.x)*vv.g; } gloss=.4; }
  else if(sp==5){ let m=ss(.42,.58,ty.b*.5+tz.b*.6); alb=mix(vec3f(.17,.19,.06),vec3f(.4,.37,.12),m); alb=mix(alb,vec3f(.5,.47,.25),ss(-.1,-.8,up)*.5); if(part==2){alb=mix(vec3f(.15,.16,.05),vec3f(.42,.42,.2),ss(.6,1.,i.e.z));} if(part==3){alb=vec3f(.45,.4,.2);} gloss=.8; }
  else if(sp==6){ let e=up+op.y*.5; alb=mix(vec3f(.07,.1,.13),vec3f(.13,.17,.2),tx.a); let belly=ss(-.15,-.7,e); let gro=.5+.5*sin(atan2(op.x,-op.y)*42.); alb=mix(alb,vec3f(.4,.43,.44)*(.45+.55*mix(1.,gro,ss(-1.,1.5,op.z))),belly); if(part==0){ let jaw=ss(.07,.02,abs(op.y+.12-.1*(op.z-4.5)+.06*sin(op.z)))*step(3.7,op.z)*step(.35,abs(op.x)); alb*=1.-.6*jaw; } if(part==1){ alb=mix(alb,vec3f(.5,.54,.55),ss(.2,-.5,up)*.8+ss(.62,.75,ty.a)*.3); } alb=mix(alb,vec3f(.35,.36,.34),ss(.7,.82,ty.b)*ss(.55,.8,tx.b)*.6); if(part==3){alb=mix(alb,vec3f(.5,.53,.54),ss(.1,-.6,up)*.7);} n=normalize(n+(vec3f(tx.r,.5,tx.g)-.5)*.15); gloss=.4; }
  else { let m=ss(.4,.7,ty.b*.7+tz.b*.4); alb=mix(vec3f(.9,.1,.04),vec3f(1.,.27,.1),m); alb=mix(alb,vec3f(1.,.5,.3),ss(-.1,-.7,up)); if(part==2){ alb=mix(alb,vec3f(.3,.09,.05),.5*step(.5,fract(i.e.x*5.))); } if(part==3){ alb=mix(alb,vec3f(.12,.06,.05),ss(.52,.57,op.z)); } gloss=.6; n=normalize(n+(vec3f(tz.r,.5,tz.g)-.5)*.5); }
  if(part==9){ alb=vec3f(.015); gloss=3.; if(sp==1){ alb=mix(vec3f(.5,.4,.15),vec3f(.01),ss(.02,.008,abs(on.y*.05))); } }
  if((sp==1||sp==7)&&part!=9){ glow+=alb*vec3f(.3,.1,.07)*(.25+.75*vv.g)*(.5+.5*sat(dot(n,V))); } // the water takes red first, so red bodies keep some of their own
  var mask=0xffffffffu; // what's clear covers some of a pixel's samples
  if(thin>0.){ let q=u32(floor((1.-thin*ss(.2,1.2,dist))*4.+ign(i.cp.xy))); mask=(1u<<q)-1u; if(MSAA<2){ mask=select(0u,1u,ign(i.cp.xy)>thin); } if(mask==0u){discard;} }
  let E=sunE(i.wp.y,z)*shadow4(i.wp+n*.3)*mix(vec3f(1.),.45+ca*.8,sat(n.y*.8+.35)); let nl=dot(n,L); let wrapd=sat((nl+thin*.8)/(1.+thin*.8));
  var c=alb*(E*(.2+.8*wrapd)+amb(i.wp,n,vv.g,z)*1.3); let h=normalize(V+L);
  c+=E*pow(sat(dot(n,h)),mix(14.,50.,sat(gloss)))*gloss*.5; c+=vec3f(.3,.6,.7)*pow(1.-sat(dot(n,V)),3.5)*.2*vv.g*(1.+gloss*.5)+glow;
  var o:FO; o.c=fin(fog(c,i.wp,z)); o.m=mask; return o;
}`;

// The found things (../found.js): triangles in the world's meters, lit by the world's sun, caustics and fog. A color with a glow
// (k.w above 0) is light of its own, pulsing a little.
const FOUND = `
struct FI { @location(0) p:vec3f, @location(1) n:vec3f, @location(2) k:vec4f };
struct FV { @builtin(position) cp:vec4f, @location(0) wp:vec3f, @location(1) n:vec3f, @location(2) k:vec4f };
@vertex fn vs(i:FI)->FV{ var o:FV; o.wp=i.p; o.n=i.n; o.k=i.k; o.cp=g.vp*vec4f(i.p,1.); return o; }
@fragment fn fs(i:FV)->@location(0) vec4f{
  let dist=length(i.wp-g.cam.xyz); let V=normalize(g.cam.xyz-i.wp); var n=normalize(i.n); if(dot(n,V)<-.15){n=-n;}
  let z=zone(i.wp); let vv=vol(i.wp); let L=g.sun.xyz; let ca=caus(i.wp,dist); // sampled before any branch (uniform control flow)
  if(i.k.w>0.){ let pulse=.6+.4*sin(g.cam.w*2.4-i.wp.x*.5-i.wp.z*.4); return fin(fog(i.k.rgb*i.k.w*pulse*2.5,i.wp,z)); }
  let E=sunE(i.wp.y,z)*shadow4(i.wp+n*.3)*mix(vec3f(1.),.45+ca*.8,sat(n.y*.8+.35));
  var c=i.k.rgb*(E*(.2+.8*sat(dot(n,L)))+amb(i.wp,n,vv.g,z)*1.3); c+=E*pow(sat(dot(n,normalize(V+L))),20.)*.15;
  return fin(fog(c,i.wp,z));
}`;
/** The found things' pipeline and buffer. draw(pass) draws them in the main pass. */
export async function foundThings({ gpu, mesh }) {
  const { device, common, layout, format, depth, samples } = gpu;
  const vb = device.createBuffer({ size: mesh.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(vb, 0, mesh);
  const module = device.createShaderModule({ label: "found", code: common + `const MSAA=${samples()};` + FOUND });
  const info = await module.getCompilationInfo(), bad = info.messages.find((m) => m.type === "error"); if (bad) throw new Error("found: " + bad.message + " | line " + bad.lineNum);
  const attributes = [{ shaderLocation: 0, offset: 0, format: "float32x3" }, { shaderLocation: 1, offset: 12, format: "float32x3" }, { shaderLocation: 2, offset: 24, format: "float32x4" }];
  const pipe = await device.createRenderPipelineAsync({ label: "found", layout, vertex: { module, entryPoint: "vs", buffers: [{ arrayStride: 40, attributes }] }, fragment: { module, entryPoint: "fs", targets: [{ format }] }, primitive: { topology: "triangle-list", cullMode: "none" }, depthStencil: { format: depth, depthWriteEnabled: true, depthCompare: "greater" }, multisample: { count: samples() } });
  const n = mesh.length / 10;
  return { draw(pass) { pass.setPipeline(pipe); pass.setVertexBuffer(0, vb); pass.draw(n); } };
}

/** Makes the meshes and the pipeline. show(assets) sets which are in the world, step(dt) moves them, and draw(pass) draws them. */
export async function animals({ gpu, field, seabed, cam }) {
  const { device, common, layout, format, depth, samples } = gpu;
  const v = [], idx = [], part = {};
  for (const k of ORDER) { const m = MESHES[k](), base = v.length / 10; part[k] = { from: idx.length, n: m.i.length, count: 0, first: 0 }; for (const f of m.floats()) v.push(f); for (const i of m.i) idx.push(i + base); }
  const U = GPUBufferUsage, buffer = (a, usage) => { const b = device.createBuffer({ size: a.byteLength, usage: usage | U.COPY_DST }); device.queue.writeBuffer(b, 0, a); return b; };
  const vb = buffer(new Float32Array(v), U.VERTEX), ib = buffer(new Uint32Array(idx), U.INDEX), data = new Float32Array(SLOTS * FLOATS), inst = buffer(data, U.VERTEX);
  const module = device.createShaderModule({ label: "animals", code: common + `const MSAA=${samples()};` + WGSL });
  const info = await module.getCompilationInfo(), bad = info.messages.find((m) => m.type === "error"); if (bad) throw new Error("animals: " + bad.message + " | line " + bad.lineNum);
  const at = (...l) => { let o = 0; return (first) => l.map((f, i) => { const r = { shaderLocation: first + i, offset: o, format: f }; o += f === "float32x3" ? 12 : 16; return r; }); };
  const pipe = await device.createRenderPipelineAsync({ label: "animals", layout, vertex: { module, entryPoint: "vs", buffers: [{ arrayStride: 40, attributes: at("float32x3", "float32x3", "float32x4")(0) }, { arrayStride: FLOATS * 4, stepMode: "instance", attributes: at("float32x4", "float32x4", "float32x4")(3) }] }, fragment: { module, entryPoint: "fs", targets: [{ format }] }, primitive: { topology: "triangle-list", cullMode: "none" }, depthStencil: { format: depth, depthWriteEnabled: true, depthCompare: "greater" }, multisample: { count: samples() } });

  // ---- How they move
  let shown = []; const known = new Map();
  const start = (a) => { // what one is doing
    const k = KINDS[a.id], s = { a, k, kind: ORDER.indexOf(a.id), x: a.at[0], y: a.at[1], z: a.at[2], hx: a.at[0], hy: a.at[1], hz: a.at[2], yaw: a.yaw, pitch: 0, roll: 0, v: k.speed * .6, vy: 0, turn: 0, ph: a.seed * 6.28, amp: 1, want: a.yaw, tilt: 0, think: a.seed * .4, mood: 0, timer: 3 + a.seed * 8, doing: 0, sink: 0, bed: a.at[1], lean: 0, slow: 0 };
    if (a.id === "octopus" || a.id === "crab") s.bed = seabed(s.x, s.z, s.y + 2) ?? s.y; return s;
  };
  function show(list) {
    for (const key of [...known.keys()]) if (!list.some((a) => a.key === key)) known.delete(key);
    shown = list.filter((a) => KINDS[a.id]).slice(0, SLOTS).sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id)).map((a) => { let s = known.get(a.key); if (!s || a.moved) { s = start(a); a.moved = false; known.set(a.key, s); } return s; });
    let n = 0; for (const k of ORDER) { part[k].first = n; part[k].count = 0; for (const s of shown) if (s.a.id === k) part[k].count++; n += part[k].count; }
  }
  // How far it's open along a way
  function clear(s, yaw, pitch, reach) { const c = cos(pitch), dx = sin(yaw) * c, dy = sin(pitch), dz = -cos(yaw) * c; let q = s.k.size; for (let i = 0; i < 14 && q < reach; i++) { const d = field(s.x + dx * q, s.y + dy * q, s.z + dz * q) - s.k.size; if (d < 0) return q; q += max(d, .5); } return min(q, reach); }
  const off = (s) => hypot(cam.x - s.x, cam.y - s.y, cam.z - s.z);
  // Swimmers: wander, turn from what's ahead, stay near home and in their depths, and off the camera
  function swim(s, dt) {
    const k = s.k, reach = 6 + k.size * 3 + s.v * 2;
    if ((s.think -= dt) < 0) {
      s.think = .18 + random() * .1;
      const home = hypot(s.hx - s.x, s.hz - s.z), near = off(s);
      if (random() < .07) { s.want = s.yaw + (random() - .5) * 2.2; s.tilt = (random() - .5) * .5; s.slow = random(); }
      if (home > k.roam) s.want = atan2(s.hx - s.x, -(s.hz - s.z)) + (random() - .5) * .6;
      if (near < k.off + 2) { s.want = atan2(s.x - cam.x, -(s.z - cam.z)); s.slow = 0; }
      const lo = k.band ? k.band[0] : s.hy - 2, hi = k.band ? k.band[1] : s.hy + 1.5; if (s.y > hi) s.tilt = min(s.tilt, -.25); else if (s.y < lo) s.tilt = max(s.tilt, .25);
      if (clear(s, s.want, s.tilt, reach) < reach * .95) { // another way: the one that's most open, and least of a turn
        let best = -1e9, by = s.want, bp = s.tilt;
        for (let i = 0; i < 15; i++) { const y = s.yaw + (i === 0 ? 0 : (i & 1 ? 1 : -1) * ((i + 1) >> 1) * .42), p = i % 3 === 2 ? .5 : i % 3 === 1 && i > 4 ? -.35 : 0, q = clear(s, y, p, reach * 1.5) / reach - abs(wrap(y - s.want)) * .12 - abs(wrap(y - s.yaw)) * .1 - abs(p) * .2; if (q > best) { best = q; by = y; bp = p; } }
        s.want = by; s.tilt = bp;
      }
    }
    const ahead = clear(s, s.yaw, s.pitch, reach), rush = ahead < reach * .6 ? 1.8 : 1, rate = clamp(wrap(s.want - s.yaw) * 1.4, -k.turn * rush, k.turn * rush);
    s.turn += (rate - s.turn) * (1 - exp(-dt * 2.2)); s.yaw += s.turn * dt; s.pitch += (clamp(s.tilt, -.6, .6) - s.pitch) * (1 - exp(-dt * .9)); s.roll += (clamp(s.turn * .6 / max(k.turn, .3), -.6, .6) - s.roll) * (1 - exp(-dt * 1.6));
    const want = k.speed * (off(s) < k.off + 1 ? 1.7 : 1 - .35 * s.slow) * clamp(ahead / (reach * .7), .25, 1); s.v += (want - s.v) * (1 - exp(-dt * .9));
    const c = cos(s.pitch), m = s.v * dt, x = s.x + sin(s.yaw) * c * m, y = s.y + sin(s.pitch) * m, z = s.z - cos(s.yaw) * c * m, d0 = field(s.x, s.y, s.z), d1 = field(x, y, z);
    if (d1 > k.size * .55 || d1 > d0) { s.x = x; s.y = y; s.z = z; } else s.v *= .6;
    if (d1 < k.size) { const e = .5, gx = field(s.x + e, s.y, s.z) - field(s.x - e, s.y, s.z), gy = field(s.x, s.y + e, s.z) - field(s.x, s.y - e, s.z), gz = field(s.x, s.y, s.z + e) - field(s.x, s.y, s.z - e), l = hypot(gx, gy, gz) || 1, p = (k.size - d1) * 1.2 * min(dt, .05); s.x += gx / l * p; s.y += gy / l * p; s.z += gz / l * p; }
    s.ph += dt * k.beat * (.45 + .75 * s.v / k.speed) * 2; s.amp = .55 + .5 * min(1.6, s.v / k.speed);
  }
  // A jellyfish pulses up, then rests and sinks
  function drift(s, dt) {
    const up = s.y > s.k.band[1] || s.sink > 0; if (s.y > s.k.band[1]) s.sink = 6 + random() * 8; s.sink -= dt; if (s.y < max(s.k.band[0], s.hy - 8)) s.sink = 0;
    const beat = up ? 1.1 : 2.7, f0 = sin(s.ph); s.ph += dt * beat; const push = !up && f0 > 0 && cos(s.ph) > 0 ? 1.3 : 0; s.vy += (push - .12 - s.vy * .9) * dt; s.amp = up ? .55 : 1;
    s.yaw += dt * .06; s.think -= dt; if (s.think < 0) { s.think = 2 + random() * 3; const h = hypot(s.hx - s.x, s.hz - s.z); s.want = h > s.k.roam ? atan2(s.hx - s.x, -(s.hz - s.z)) : random() * 6.28; }
    const lean = .16, dx = sin(s.want) * lean, dz = -cos(s.want) * lean; s.turn += (dx - s.turn) * dt * .4; s.lean += (dz - s.lean) * dt * .4;
    const near = off(s), away = near < s.k.off ? (s.k.off - near) * .3 : 0, x = s.x + (s.turn * (.5 + s.vy) + (s.x - cam.x) / (near || 1) * away) * dt, y = s.y + s.vy * dt, z = s.z + (s.lean * (.5 + s.vy) + (s.z - cam.z) / (near || 1) * away) * dt, d = field(x, y, z);
    if (d > s.k.size || d > field(s.x, s.y, s.z)) { s.x = x; s.y = y; s.z = z; } else { s.vy *= .5; s.want += 2; s.think = 2; s.turn *= -.6; s.lean *= -.6; if (s.vy > 0) s.sink = 4; else s.sink = 0; }
    s.pitch = 1.42; s.roll = 0;
  }
  // On the seabed, a little at a time, turning from steps and walls
  function creep(s, dt, yaw, v, high) {
    const x = s.x + sin(yaw) * v * dt, z = s.z - cos(yaw) * v * dt, b = seabed(x, z, s.bed + 1.3);
    if (b == null || abs(b - s.bed) > .25 + v * dt * 2 || field(x, b + .75, z) < .35 || hypot(x - s.hx, z - s.hz) > s.k.roam && hypot(x - s.hx, z - s.hz) > hypot(s.x - s.hx, s.z - s.hz)) return false;
    s.x = x; s.z = z; s.bed = b; s.y += (b + high - s.y) * (1 - exp(-dt * 6)); return true;
  }
  // An octopus crawls, rests, and jets away backward (when someone comes near, too), then settles on the bed again
  function octopus(s, dt) {
    s.timer -= dt; const near = off(s);
    if (!s.doing) {
      s.mood += (0 - s.mood) * (1 - exp(-dt * 2.2));
      const rest = s.slow > .62 && near > 5; s.ph += dt * (rest ? .7 : 2.1); s.amp += ((rest ? .12 : 1) - s.amp) * (1 - exp(-dt * 2));
      const d = clamp(wrap(s.want - s.yaw), -1, 1) * s.k.turn; s.yaw += d * dt * (rest ? .2 : 1); s.think -= dt;
      if (!rest && !creep(s, dt, s.yaw, s.k.speed, .02)) { if (s.think < 0) { s.want = s.yaw + (random() < .5 ? 1 : -1) * (1.2 + random() * 1.4); s.think = .7; } s.y += (s.bed + .02 - s.y) * (1 - exp(-dt * 4)); }
      if (s.think < -4) { s.think = 0; s.want = s.yaw + (random() - .5) * 2; s.slow = random(); if (hypot(s.x - s.hx, s.z - s.hz) > s.k.roam * .8) s.want = atan2(s.hx - s.x, -(s.hz - s.z)); }
      s.pitch += (0 - s.pitch) * (1 - exp(-dt * 2));
      if (s.timer < 0 || near < s.k.off) { let best = -1; const away = atan2(s.x - cam.x, -(s.z - cam.z)); s.y += .1; for (let i = 0; i < 10; i++) { const y = near < s.k.off + 2 ? away + (random() - .5) * 2 : hypot(s.x - s.hx, s.z - s.hz) > s.k.roam * .6 ? atan2(s.hx - s.x, -(s.hz - s.z)) + (random() - .5) : random() * 6.28, q = clear({ x: s.x, y: s.y + 1.4, z: s.z, k: s.k }, y, .35, 9); if (q > best) { best = q; s.want = y; } } s.doing = 1; s.timer = 2.6 + random() * 1.8; s.v = 0; }
    } else {
      s.mood += ((s.doing === 1 ? 1 : .75) - s.mood) * (1 - exp(-dt * 3.2)); s.ph += dt * 2.6; s.amp = 1;
      const puff = max(0, sin(s.ph * 2 + 1.2)); s.v += ((s.doing === 1 ? 2.9 * puff * s.mood : .6) - s.v) * (1 - exp(-dt * (puff ? 3 : 1.1))); s.yaw += clamp(wrap(s.want - s.yaw) * 3, -2.6, 2.6) * dt; s.pitch += ((s.doing === 1 ? .42 : -.35) - s.pitch) * (1 - exp(-dt * 1.8));
      const c = cos(s.pitch), x = s.x + sin(s.yaw) * c * s.v * dt, y = s.y + sin(s.pitch) * s.v * dt - (s.doing === 2 ? .7 * dt : 0), z = s.z - cos(s.yaw) * c * s.v * dt, d = field(x, y, z);
      if (d > .7 || d > field(s.x, s.y, s.z)) { s.x = x; s.y = y; s.z = z; } else { s.v *= .7; s.want += 2.4 * dt * 4; }
      if (s.doing === 1 && (s.timer < 0 || s.y > -5)) { s.doing = 2; s.timer = 12; }
      if (s.doing === 2) { const b = seabed(s.x, s.z, s.y + .3); if (b != null) { if (s.y - b < .55) { s.doing = 0; s.bed = b; s.timer = 9 + random() * 14; s.think = 1; s.slow = random(); s.v = 0; } } else if (s.timer < 0) { s.y = max(s.y, -46); s.want += dt; } if (d < .7) s.y -= dt * .35; if (s.timer < -6) { s.x = s.hx; s.z = s.hz; s.y = s.hy + 3; s.timer = 6; } }
    }
    s.roll = 0;
  }
  // A crab goes sideways, stops, and goes on
  function scuttle(s, dt) {
    s.timer -= dt; const near = off(s); if (near < 4 && s.slow > .5) s.slow = 0;
    const still = s.slow > .5; s.amp += ((still ? 0 : 1) - s.amp) * (1 - exp(-dt * 8)); s.ph += dt * (still ? 1.5 : s.k.beat * (near < 4 ? 1.4 : 1)); s.mood = near < 5 ? 1 : 0;
    if (!still && !creep(s, dt, s.yaw + PI / 2 * s.lean, s.k.speed * (near < 4 ? 1.8 : 1), .14)) { s.lean = -s.lean; s.want = s.yaw + (random() - .5) * 2; s.timer = max(s.timer, 1); }
    s.yaw += clamp(wrap(s.want - s.yaw), -1, 1) * s.k.turn * dt;
    if (s.timer < 0) { s.timer = 1.5 + random() * 4; s.slow = random(); if (!s.lean || random() < .4) s.lean = random() < .5 ? 1 : -1; if (random() < .5) s.want = s.yaw + (random() - .5) * 1.5; }
    if (still) s.y += (s.bed + .14 - s.y) * (1 - exp(-dt * 6)); s.pitch = s.roll = 0;
  }
  function step(dt) {
    if (!shown.length) return;
    for (let i = 0; i < shown.length; i++) {
      const s = shown[i], a = s.a; dt = min(dt, .05);
      if (!dt) { } // everything's stopped
      else if (s.kind === 1) octopus(s, dt); else if (s.kind === 4) drift(s, dt); else if (s.kind === 7) scuttle(s, dt); else swim(s, dt);
      if (s.ph > 6283.185) s.ph -= 6283.185;
      a.at[0] = s.x; a.at[1] = s.y; a.at[2] = s.z; a.yaw = s.yaw;
      const o = i * FLOATS; data[o] = s.x; data[o + 1] = s.y; data[o + 2] = s.z; data[o + 3] = a.kind.scale * (.88 + .24 * a.seed); data[o + 4] = s.yaw; data[o + 5] = s.pitch; data[o + 6] = s.roll; data[o + 7] = s.ph; data[o + 8] = s.amp; data[o + 9] = s.kind === 4 ? 0 : clamp(s.turn, -1, 1); data[o + 10] = s.mood; data[o + 11] = s.kind + .02 + a.seed * .95;
    }
    device.queue.writeBuffer(inst, 0, data, 0, shown.length * FLOATS);
  }
  function draw(pass) {
    if (!shown.length) return;
    pass.setPipeline(pipe); pass.setVertexBuffer(0, vb); pass.setVertexBuffer(1, inst); pass.setIndexBuffer(ib, "uint32");
    for (let i = 0; i < ORDER.length; i++) { const p = part[ORDER[i]]; if (p.count) pass.drawIndexed(p.n, p.count, p.from, 0, p.first); }
  }
  return { show, step, draw, get list() { return shown; }, triangles: Object.fromEntries(ORDER.map((k) => [k, part[k].n / 3])) };
}
