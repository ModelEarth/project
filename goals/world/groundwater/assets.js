/* What can be added to the groundwater world (assets.csv, ../assets.js): its mesh, its shader, and its picture in the panel.
   The log cabin stands on its local origin with its door facing +z (south, at yaw 0). One mesh, an instance each. */
const { sin, cos, abs, min, max, hypot, PI, sqrt } = Math;

export const MOST = 4; // cabins at once (u.cab in shaders.js)
export const HALF = [3.75, 2.9, 3.95], MID = [0, 2.2, .75]; // the box the flight keeps out of
export const CHIMNEY = [-3.42, 5.5, 0];

// position, normal, color, kind: 0 log, 1 log's end, 2 shingles, 3 stone, 4 planks, 5 window, 6 door
export function cabinMesh() {
  const v = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tri = (a, b, c, k, w, n) => { if (!n) { const x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; const l = hypot(...n) || 1; n = [n.map((q) => q / l), n.map((q) => q / l), n.map((q) => q / l)]; } [a, b, c].forEach((p, i) => v.push(...p, ...n[i], ...k, w)); };
  const quad = (a, b, c, d, k, w) => { tri(a, b, c, k, w); tri(a, c, d, k, w); };
  const box = (a, b, k, w, jit = 0) => { // between two corners
    const j = () => (rnd() - .5) * jit, p = (x, y, z) => [x ? b[0] : a[0], y ? b[1] : a[1], z ? b[2] : a[2]].map((q) => q + j()), c = [p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0), p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)];
    for (const [q, r, s, t] of [[1, 0, 3, 2], [4, 5, 6, 7], [0, 4, 7, 3], [5, 1, 2, 6], [3, 7, 6, 2], [0, 1, 5, 4]]) quad(c[q], c[r], c[s], c[t], k, w);
  };
  const LOGS = [[.36, .21, .1], [.4, .25, .13], [.31, .18, .085], [.43, .27, .15]];
  const log = (a, b, r, k = LOGS[(rnd() * 4) | 0], seg = 12) => { // a round log, a little uneven, with sawn ends
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d), f = d.map((q) => q / l), h = abs(f[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
    let s = [f[1] * h[2] - f[2] * h[1], f[2] * h[0] - f[0] * h[2], f[0] * h[1] - f[1] * h[0]]; const sl = hypot(...s); s = s.map((q) => q / sl); const t = [f[1] * s[2] - f[2] * s[1], f[2] * s[0] - f[0] * s[2], f[0] * s[1] - f[1] * s[0]];
    const ra = r * (.94 + rnd() * .12), rb = r * (.94 + rnd() * .12), dir = (q) => [0, 1, 2].map((i) => s[i] * cos(q) + t[i] * sin(q)), at = (o, n, q) => o.map((x, i) => x + n[i] * q);
    for (let i = 0; i < seg; i++) {
      const n0 = dir(i / seg * 2 * PI), n1 = dir((i + 1) / seg * 2 * PI), p0 = at(a, n0, ra), p1 = at(a, n1, ra), q0 = at(b, n0, rb), q1 = at(b, n1, rb);
      tri(p0, q0, q1, k, 0, [n0, n0, n1]); tri(p0, q1, p1, k, 0, [n0, n1, n1]);
      const e = [.62, .46, .27], m = f.map((q) => -q); tri(a, p1, p0, e, 1, [m, m, m]); tri(b, q0, q1, e, 1, [f, f, f]);
    }
  };
  const X = 3, Z = 2.4, R = .165, STEP = .3, WALL = 8, TOP = .42 + STEP * WALL; // half the width and depth, the logs' radius and rise, and the walls' height
  const DOOR = [-.5, .55, 0, 2.12], WIN = [[1.25, 2.25, 1.0, 1.85], [-2.25, -1.25, 1.0, 1.85]], SIDE = [-.55, .55, 1.0, 1.85];
  const along = (y, holes, from, to, draw) => { let x = from; for (const [a, b, lo, hi] of holes.filter((h) => y + R * .7 > h[2] && y - R * .7 < h[3]).sort((p, q) => p[0] - q[0])) { if (a > x) draw(x, a); x = b; } if (to > x) draw(x, to); };
  for (let i = 0; i < WALL; i++) {
    const y = .42 + STEP * i, y2 = y + STEP / 2, o = () => .34 + rnd() * .14, o2 = () => (i === WALL - 1 ? -.1 : o()); // the top course stays under the roof
    along(y, [DOOR, ...WIN], -X - o(), X + o(), (a, b) => log([a, y, Z], [b, y, Z], R));
    along(y, [], -X - o(), X + o(), (a, b) => log([a, y, -Z], [b, y, -Z], R));
    for (const s of [-1, 1]) along(y2, s > 0 ? [SIDE] : [], -Z - o2(), Z + o2(), (a, b) => log([s * X, y2, a], [s * X, y2, b], R));
  }
  const RIDGE = TOP + 1.95, run = Z + .78, slope = (z) => RIDGE - (RIDGE - TOP + .02) * abs(z) / Z; // the roof's underside over z
  for (let y = TOP + .12; y < RIDGE - .2; y += STEP * .98) { const half = Z * (1 - (y + R - TOP) / (RIDGE - TOP)); if (half > .15) for (const s of [-1, 1]) log([s * X, y, -half], [s * X, y, half], R); } // gables
  for (const z of [-Z, 0, Z]) log([-X - .62, slope(z) - (z ? .02 : .14), z], [X + .62, slope(z) - (z ? .02 : .14), z], .12); // purlins
  const EAVE = X + .72, ROWS = 15, T = .05;
  const pane = (za, zb, sa, sb, width, rows, lift) => { // a slope in overlapping rows of shingles, each a little uneven
    for (let i = 0; i < rows; i++) {
      const t0 = i / rows, t1 = (i + 1) / rows + .02, z0 = za + (zb - za) * t0, z1 = za + (zb - za) * t1, y0 = sa + (sb - sa) * t0 + lift, y1 = sa + (sb - sa) * t1 + lift + T, n = Math.round(width * 2 / .34), k0 = [.23, .16, .115];
      for (let j = 0; j < n; j++) {
        const a = -width + 2 * width * j / n, b = a + 2 * width / n - .014, drop = rnd() * .05, sg = Math.sign(zb - za), q = .75 + rnd() * .5, k = [k0[0] * q, k0[1] * q, k0[2] * q * (.9 + rnd() * .2)], A = [a, y0, z0], B = [b, y0, z0], C = [b, y1 - drop * .6, z1 + sg * drop], D = [a, y1 - drop * .6, z1 + sg * drop];
        if (sg > 0) quad(A, D, C, B, k, 2); else quad(A, B, C, D, k, 2);
        const L = (p) => [p[0], p[1] - T - .012, p[2]]; if (sg > 0) quad(D, L(D), L(C), C, k, 2); else quad(C, L(C), L(D), D, k, 2);
      }
    }
    const w = width - .02, u = lift - .03, P = (x, z, y) => [x, y + u, z], k = [.2, .13, .08]; quad(P(-w, za, sa), P(w, za, sa), P(w, zb, sb), P(-w, zb, sb), k, 4); // boards underneath
    for (const x of [-width, width]) box([x - .035, 0, 0], [x + .035, 0, 0], k, 4), quad([x, sa - .1 + lift, za], [x, sa + .06 + lift, za], [x, sb + .06 + lift, zb], [x, sb - .1 + lift, zb], k, 4);
  };
  pane(0, run, RIDGE + .06, slope(run) + .06, EAVE, ROWS, .1); pane(0, -run, RIDGE + .06, slope(run) + .06, EAVE, ROWS, .1);
  log([-EAVE, RIDGE + .18, 0], [EAVE, RIDGE + .18, 0], .1, [.2, .13, .09], 8);
  // the porch: its roof, posts, floor, rail and steps
  const PZ = Z + 1.95, py = slope(run) + .1, pe = py - .5; pane(run - .34, PZ + .2, py + .1, pe + .02, X + .2, 5, .08);
  for (const x of [-X + .1, -.95, 1.0, X - .1]) { log([x, .3, PZ - .05], [x, pe + .04, PZ - .05], .095, LOGS[1], 9); }
  log([-X - .12, pe + .02, PZ - .05], [X + .12, pe + .02, PZ - .05], .1, LOGS[0], 9);
  for (const [a, b] of [[-X + .1, -.95], [1.0, X - .1]]) { log([a, 1.08, PZ - .05], [b, 1.08, PZ - .05], .055, LOGS[3], 7); for (let x = a + .22; x < b - .1; x += .24) log([x, .34, PZ - .05], [x, 1.05, PZ - .05], .028, LOGS[2], 6); }
  for (const x of [-X + .1, X - .1]) { log([x, 1.08, Z], [x, 1.08, PZ - .05], .055, LOGS[3], 7); for (let z = Z + .3; z < PZ - .2; z += .26) log([x, .34, z], [x, 1.05, z], .028, LOGS[2], 6); }
  for (let z = Z - .1; z < PZ + .12; z += .2) box([-X - .05, .24, z], [X + .05, .32, z + .188], [.34, .24, .15].map((q) => q * (.85 + rnd() * .3)), 4);
  for (let i = 0; i < 3; i++) box([-.75, -.5, PZ + .1 + i * .28], [.8, .23 - i * .11, PZ + .4 + i * .28], [.33, .235, .15], 4);
  // the stone footing, which goes into a slope, and posts under the porch
  box([-X - .14, -1.9, -Z - .14], [X + .14, .29, Z + .1], [.33, .31, .28], 3); for (const x of [-X + .1, -.95, 1.0, X - .1]) box([x - .17, -1.9, PZ - .22], [x + .17, .24, PZ + .12], [.3, .28, .25], 3);
  // door and windows, with their frames
  const frame = (x0, x1, y0, y1, z, sideways) => { const w = .09, k = [.26, .17, .095], at = (x, y, d) => (sideways ? [z + d, y, -x] : [x, y, z + d]); const bar = (xa, xb, ya, yb, d = .2) => { const p = at(xa, ya, -.16), q = at(xb, yb, d); box([min(p[0], q[0]), min(p[1], q[1]), min(p[2], q[2])], [max(p[0], q[0]), max(p[1], q[1]), max(p[2], q[2])], k, 4); }; bar(x0 - w, x0, y0 - w, y1 + w); bar(x1, x1 + w, y0 - w, y1 + w); bar(x0 - w, x1 + w, y1, y1 + w, .23); bar(x0 - w, x1 + w, y0 - w, y0, .26); return { bar, at }; };
  const pane4 = (x0, x1, y0, y1, z, sideways) => { const { bar, at } = frame(x0, x1, y0, y1, z, sideways), m = (x0 + x1) / 2, h = (y0 + y1) / 2; const g = [at(x0, y0, .03), at(x1, y0, .03), at(x1, y1, .03), at(x0, y1, .03)]; quad(...g, [1, .66, .3], 5); bar(m - .02, m + .02, y0, y1, .07); bar(x0, x1, h - .02, h + .02, .07); };
  for (const [a, b, lo, hi] of WIN) pane4(a, b, lo, hi, Z); pane4(SIDE[0], SIDE[1], SIDE[2], SIDE[3], X, true);
  frame(DOOR[0], DOOR[1], .34, 2.1, Z); for (let i = 0; i < 6; i++) box([DOOR[0] + i * .175, .33, Z + .02], [DOOR[0] + i * .175 + .166, 2.1, Z + .08], [.27, .12, .07].map((q) => q * (.85 + rnd() * .3)), 6); for (const y of [.62, 1.75]) box([DOOR[0] + .03, y, Z + .08], [DOOR[1] - .03, y + .14, Z + .115], [.24, .105, .06], 6); box([DOOR[1] - .14, 1.1, Z + .1], [DOOR[1] - .08, 1.22, Z + .17], [.1, .1, .1], 6);
  // the chimney, in courses of stones
  for (let y = -1.6, i = 0; y < 5.3; i++) { const h = .2 + rnd() * .1, f = y < 2.2 ? 1 : max(.62, 1 - (y - 2.2) * .6), w = .4 * (y < 2.2 ? 1 : .85), d = .78 * f, n = 3 + (i % 2); for (let j = 0; j < n; j++) { const q = .75 + rnd() * .5, tone = rnd(), k = [.36 + tone * .06, .33, .3 - tone * .04].map((c) => c * q), a = -d + 2 * d * j / n; box([-X - .18 - w * 1.55, y, a], [-X - .18 + w * .3, y + h - .015, a + 2 * d / n - .015], k, 3, .05); } y += h; }
  box([-X - .88, 5.28, -.6], [-X + .02, 5.42, .6], [.34, .32, .29], 3, .04); box([-X - .62, 5.4, -.3], [-X - .22, 5.66, .3], [.42, .2, .13], 3);
  return new Float32Array(v);
}

// Its shader, after shaders.js COMMON
export const CABIN = /* wgsl */`
struct V { @builtin(position) c:vec4f, @location(0) p:vec3f, @location(1) n:vec3f, @location(2) k:vec4f, @location(3) l:vec3f, @location(4) ln:vec3f, @location(5) @interpolate(flat) s:f32 }
@vertex fn vs(@location(0) p0:vec3f,@location(1) n0:vec3f,@location(2) k:vec4f,@location(3) a:vec4f,@location(4) b:vec4f)->V {
  let c=cos(a.w); let s=sin(a.w); let l=p0*b.x; var o:V; o.l=p0; o.ln=n0; o.k=k; o.s=b.y;
  o.p=a.xyz+vec3f(l.x*c+l.z*s,l.y,l.z*c-l.x*s); o.n=vec3f(n0.x*c+n0.z*s,n0.y,n0.z*c-n0.x*s); o.c=proj(o.p); return o;
}
@fragment fn fs(v:V,@builtin(front_facing) ff:bool)->@location(0) vec4f {
  if(v.p.z>u.cut.x){discard;}
  var n=normalize(v.n)*select(-1.,1.,ff); let ln=normalize(v.ln); let w=i32(v.k.w+.5); let q=v.l+v.s*17.; var c=v.k.rgb; var sp=.08; var glow=vec3f(0.);
  let dist=length(u.eye.xyz-v.p); let near=ss(60.,6.,dist);
  // under the eaves and the porch roof, and where logs meet
  var ao=mix(.6,1.,ss(-.1,.7,v.l.y)); let porch=ss(2.2,2.6,v.l.z)*ss(4.9,4.2,v.l.z)*ss(2.7,2.2,v.l.y)*ss(3.4,3.,abs(v.l.x)); ao*=1.-.42*porch;
  if(v.l.y<3.&&abs(v.l.z)<2.7&&w<2){ ao*=mix(1.,.6,ss(2.1,2.9,v.l.y)*step(1.5,abs(v.l.z))); }
  if(w==0){ // bark worn off: grain along the log, cracks, darker between the courses
    let side=abs(v.l.x)>2.75&&abs(v.ln.x)>.02&&abs(v.ln.z)<.15; let up=abs(ln.y)<.2&&abs(v.l.z)>4.1; var g=vec3f(q.x*.05,q.y*.9,q.z*.9); if(side){ g=vec3f(q.x*.9,q.y*.9,q.z*.05); } if(up){ g=vec3f(q.x*.9,q.y*.05,q.z*.9); }
    let a=noi(g); let b=noi(g*2.7+.3); c*=.62+.8*a.r; c*=1.-.6*ss(.56,.66,b.g)*near; c=mix(c,vec3f(.3,.28,.25)*(.6+.6*a.g),.28+.2*ss(.4,.7,a.b));
    if(v.l.y<2.8&&abs(v.l.z)<2.8){ ao*=mix(.42,1.,ss(.0,.55,length(vec2f(ln.x*f32(side),ln.z*f32(!side)))-abs(ln.y)*.25)); }
    n=normalize(n+(b.rgb-.5)*.5*near);
  } else if(w==1) { let r=noi(q*.35).r; let ax=abs(ln.x)>.5; let h=(v.l.y-select(.57,.42,ax))/.3; let rr=length(vec2f((h-round(h))*.3,select(abs(v.l.x)-3.,abs(v.l.z)-2.4,ax))); c*=.72+.22*sin(150.*rr+r*7.)*near+.4*r; c=mix(c,vec3f(.33,.27,.2),.35); }
  else if(w==2) { let a=noi(vec3f(q.x*1.1,q.y*.12,q.z*.12)); c*=.65+.7*a.r; c=mix(c,vec3f(.25,.245,.235)*(.7+.5*a.g),.45); let m=noi(v.p*.09); c=mix(c,vec3f(.075,.12,.03),ss(.5,.68,m.r+.18*ss(.0,-1.,v.l.z)-.04)*.8); n=normalize(n+(a.rgb-.5)*.35); }
  else if(w==3) { let a=noi(q*.33); let b=noi(q*1.1); if(v.l.y<.3&&abs(v.l.x)<3.2){ let z=vec2f(q.x+q.z,q.y*1.7)*2.1; let r=floor(z.y); let f=fract(vec2f(z.x+.5*fract(r*.5)*2.+a.r*.4,z.y)); c*=mix(.4,1.,ss(0.,.1,min(min(f.x,1.-f.x),min(f.y,1.-f.y)))); c*=.7+.6*fract(sin(dot(floor(vec2f(z.x+.5*fract(r*.5)*2.+a.r*.4,r)),vec2f(12.99,78.2)))*437.5); } c*=.6+.8*a.r; c*=.8+.4*b.g; c=mix(c,vec3f(.09,.13,.05),ss(.52,.7,a.g+.25*ss(1.2,-.4,v.l.y)-.1)*.7); n=normalize(n+(b.rgb-.5)*.8*near+(a.rgb-.5)*.4); }
  else if(w==4||w==6) { let a=noi(vec3f(q.x*.9,q.y*.12,q.z*.9)); let t=noi(vec3f(q.x*.07,q.y*.9,q.z*.9)); c*=.65+.35*a.r+.4*t.r; c=mix(c,vec3f(.26,.245,.22),select(.3,.05,w==6)); }
  else { // window: lamplight inside, the sky's reflection outside
    let vd=normalize(u.eye.xyz-v.p); let f=pow(1.-abs(dot(vd,n)),4.)*.7+.06; let i=noi(vec3f(v.l.xy*.3,v.s+v.l.z*.1)); let flick=.9+.1*sin(u.eye.w*2.3+v.s*40.)*sin(u.eye.w*3.7);
    glow=vec3f(1.5,.72,.2)*(.35+.9*i.r*i.r)*flick*1.25; c=vec3f(.05); let r=reflect(-vd,n); glow+=mix(vec3f(.42,.5,.62),vec3f(.2,.2,.17),ss(.1,-.15,r.y))*f*lit(v.p+n).g; sp=.9;
  }
  let up=ss(.3,.8,n.y); let l=lit(v.p+n*u.vo.w); let wet=rf(v.p.xz)*mix(.35,1.,up); c*=mix(1.,.6,wet); sp=max(sp,wet*.6);
  return vec4f(shade(c,n,v.p,sp,ao)+glow,1.);
}`;

// The found things' shader (../found.js), after shaders.js COMMON: their triangles are in the world's meters already. A color
// with a glow (k.w above 0) is light of its own, pulsing a little; the rest is lit as the world is.
export const FOUND = /* wgsl */`
struct VF { @builtin(position) c:vec4f, @location(0) p:vec3f, @location(1) n:vec3f, @location(2) k:vec4f }
@vertex fn vs(@location(0) p:vec3f,@location(1) n:vec3f,@location(2) k:vec4f)->VF { var o:VF; o.p=p; o.n=n; o.k=k; o.c=proj(p); return o; }
@fragment fn fs(v:VF,@builtin(front_facing) ff:bool)->@location(0) vec4f {
  if(v.p.z>u.cut.x){discard;}
  if(v.k.w>0.){ let pulse=.6+.4*sin(u.eye.w*2.4-v.p.x*.5-v.p.z*.4); return vec4f(v.k.rgb*v.k.w*pulse*2.5,1.); }
  let a=noi(v.p*.6); let n=normalize(normalize(v.n)*select(-1.,1.,ff)+(a.rgb-.5)*.35);
  return vec4f(shade(v.k.rgb*(.75+.5*a.r),n,v.p,.25,1.),1.);
}`;

export const DRAWING = { "log-cabin": `<svg viewBox="0 0 92 50" aria-hidden="true"><path d="M62 8h8v16h-8z" fill="#8c8276"/><path d="M8 26 40 6h26l20 20z" fill="#6b4a35"/><path d="M8 26 40 6l4 0L14 27z" fill="#8a6247"/><path d="M14 26h66v19H14z" fill="#8a5a30"/><path d="M14 30.5h66M14 35.5h66M14 40.5h66" stroke="#5b3a1d" stroke-width="1.4"/><path d="M42 30h9v15h-9z" fill="#5a2b1c"/><path d="M23 30h10v8H23zM60 30h10v8H60z" fill="#ffc76a" stroke="#4a2f18" stroke-width="1.2"/><path d="M28 30v8M65 30v8" stroke="#4a2f18"/><path d="M10 45h74v2.5H10z" fill="#77716a"/></svg>` };
