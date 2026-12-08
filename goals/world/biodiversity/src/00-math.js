// Math helpers. Nothing here allocates when called from the frame loop: every result goes into an array that's passed in.
const { sin, cos, tan, atan, atan2, sqrt, abs, min, max, floor, ceil, PI, pow, exp, sign, round, acos } = Math;
// (Math.hypot is a call into the engine that hands back a boxed number each time; this one compiles to a plain square root)
function hypot(a, b, c = 0) { return sqrt(a * a + b * b + c * c); }
const TAU = PI * 2;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const fract = x => x - floor(x);

function RNG(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function h2(x, y) { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; }
function vnoise(x, y) {
  const xi = floor(x), yi = floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return mix(mix(h2(xi, yi), h2(xi + 1, yi), u), mix(h2(xi, yi + 1), h2(xi + 1, yi + 1), u), v);
}
function fbm(x, y, o = 4) { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= .5; } return s; }

// 4x4 matrices, column-major Float32Array(16)
const m4 = () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
function mIdent(m) { m.fill(0); m[0] = m[5] = m[10] = m[15] = 1; return m; }
function mCopy(o, a) { o.set(a); return o; }
function mMul(o, a, b) { // o = a * b (o may be a or b)
  const a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3], a4 = a[4], a5 = a[5], a6 = a[6], a7 = a[7], a8 = a[8], a9 = a[9], a10 = a[10], a11 = a[11], a12 = a[12], a13 = a[13], a14 = a[14], a15 = a[15];
  for (let i = 0; i < 16; i += 4) {
    const b0 = b[i], b1 = b[i + 1], b2 = b[i + 2], b3 = b[i + 3];
    o[i] = a0 * b0 + a4 * b1 + a8 * b2 + a12 * b3; o[i + 1] = a1 * b0 + a5 * b1 + a9 * b2 + a13 * b3;
    o[i + 2] = a2 * b0 + a6 * b1 + a10 * b2 + a14 * b3; o[i + 3] = a3 * b0 + a7 * b1 + a11 * b2 + a15 * b3;
  }
  return o;
}
// In-place post-multiplies: m = m * T
function mT(m, x, y, z) { m[12] += m[0] * x + m[4] * y + m[8] * z; m[13] += m[1] * x + m[5] * y + m[9] * z; m[14] += m[2] * x + m[6] * y + m[10] * z; return m; }
function mS(m, x, y, z) { if (y === undefined) y = z = x; m[0] *= x; m[1] *= x; m[2] *= x; m[4] *= y; m[5] *= y; m[6] *= y; m[8] *= z; m[9] *= z; m[10] *= z; return m; }
function mRY(m, a) { const c = cos(a), s = sin(a); for (let i = 0; i < 3; i++) { const x = m[i], z = m[8 + i]; m[i] = x * c - z * s; m[8 + i] = x * s + z * c; } return m; }
function mRX(m, a) { const c = cos(a), s = sin(a); for (let i = 0; i < 3; i++) { const y = m[4 + i], z = m[8 + i]; m[4 + i] = y * c + z * s; m[8 + i] = z * c - y * s; } return m; }
function mRZ(m, a) { const c = cos(a), s = sin(a); for (let i = 0; i < 3; i++) { const x = m[i], y = m[4 + i]; m[i] = x * c + y * s; m[4 + i] = y * c - x * s; } return m; }
function mInv(o, m) {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7], a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let d = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06; d = d ? 1 / d : 0;
  o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * d; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * d; o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * d; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * d;
  o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * d; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * d; o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * d; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * d;
  o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * d; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * d; o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * d; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * d;
  o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * d; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * d; o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * d; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * d;
  return o;
}
// Reversed-Z perspective with an infinite far plane: depth 1 at the near plane, 0 at infinity
function mPersp(o, fovy, asp, near) { const f = 1 / tan(fovy / 2); o.fill(0); o[0] = f / asp; o[5] = f; o[11] = -1; o[14] = near; return o; }
// View matrix from an eye point and yaw/pitch (yaw 0 looks toward -z, north; positive yaw turns toward east)
function mView(o, ex, ey, ez, yaw, pitch) {
  const cy = cos(yaw), sy = sin(yaw), cp = cos(pitch), sp = sin(pitch);
  const fx = sy * cp, fy = sp, fz = -cy * cp, rx = cy, rz = sy, ux = -sy * sp, uy = cp, uz = cy * sp;
  o[0] = rx; o[4] = 0; o[8] = rz; o[12] = -(rx * ex + rz * ez);
  o[1] = ux; o[5] = uy; o[9] = uz; o[13] = -(ux * ex + uy * ey + uz * ez);
  o[2] = -fx; o[6] = -fy; o[10] = -fz; o[14] = fx * ex + fy * ey + fz * ez;
  o[3] = 0; o[7] = 0; o[11] = 0; o[15] = 1; return o;
}
function mLook(o, ex, ey, ez, fx, fy, fz, ux, uy, uz) { // forward f (unit), up hint u
  let rx = fy * uz - fz * uy, ry = fz * ux - fx * uz, rz = fx * uy - fy * ux; const l = 1 / hypot(rx, ry, rz); rx *= l; ry *= l; rz *= l;
  const vx = ry * fz - rz * fy, vy = rz * fx - rx * fz, vz = rx * fy - ry * fx;
  o[0] = rx; o[4] = ry; o[8] = rz; o[12] = -(rx * ex + ry * ey + rz * ez);
  o[1] = vx; o[5] = vy; o[9] = vz; o[13] = -(vx * ex + vy * ey + vz * ez);
  o[2] = -fx; o[6] = -fy; o[10] = -fz; o[14] = fx * ex + fy * ey + fz * ez;
  o[3] = 0; o[7] = 0; o[11] = 0; o[15] = 1; return o;
}
function mOrtho(o, l, r, b, t, n, f) { // depth 0 at n, 1 at f (looking down -z)
  o.fill(0); o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -1 / (f - n); o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -n / (f - n); o[15] = 1; return o;
}
// Position, yaw and uniform scale
function mTRS(o, x, y, z, yaw, s) { const c = cos(yaw) * s, n = sin(yaw) * s; o[0] = c; o[1] = 0; o[2] = -n; o[3] = 0; o[4] = 0; o[5] = s; o[6] = 0; o[7] = 0; o[8] = n; o[9] = 0; o[10] = c; o[11] = 0; o[12] = x; o[13] = y; o[14] = z; o[15] = 1; return o; }

// Distance from (x,z) to a polyline [[x,z],...]; also leaves how far along it the nearest point is, in polyT[0]
// (a typed array: writing a number to a plain global makes a new heap object every time)
const polyT = new Float64Array(1);
function sdPoly(pts, x, z) {
  let best = 1e9, acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0] - ax, bz = pts[i + 1][1] - az, l2 = bx * bx + bz * bz, l = sqrt(l2);
    const t = clamp(((x - ax) * bx + (z - az) * bz) / l2, 0, 1), dx = x - ax - bx * t, dz = z - az - bz * t, d = dx * dx + dz * dz;
    if (d < best) { best = d; polyT[0] = acc + t * l; }
    acc += l;
  }
  return sqrt(best);
}
// A Catmull-Rom point on a list of [x,z] (or [x,y,z]) points, t in 0..n-1
function crPt(pts, t, k) {
  const n = pts.length, i = clamp(floor(t), 0, n - 2), f = t - i, p0 = pts[max(i - 1, 0)][k], p1 = pts[i][k], p2 = pts[i + 1][k], p3 = pts[min(i + 2, n - 1)][k];
  return .5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f);
}
function smoothPoly(pts, per) { const o = []; for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < per; j++) o.push([crPt(pts, i + j / per, 0), crPt(pts, i + j / per, 1)]); o.push(pts[pts.length - 1].slice(0, 2)); return o; }
