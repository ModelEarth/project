// Vectors, matrices and a triangle builder. A vertex is 10 numbers: position, normal, color, material (webgpu.js lists them).
export const TAU = Math.PI * 2;
const rgb = (h) => h.match(/\w\w/g).map((n) => parseInt(n, 16) / 255);
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => { const n = Math.hypot(...a) || 1; return a.map((x) => x / n); };
export const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
export const move = (x, y, z, s = 1) => new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, y, z, 1]);
export function multiply(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; }
export function perspective(fov, aspect, near, far) { const f = 1 / Math.tan(fov / 2), m = new Float32Array(16); m[0] = f / aspect; m[5] = f; m[10] = far / (near - far); m[11] = -1; m[14] = far * near / (near - far); return m; }
export function lookAt(eye, target) { const z = norm(sub(eye, target)), x = norm(cross([0, 1, 0], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]); }

/** A model matrix that turns +z to the direction way, at p */
export function aim(p, way, s = 1) {
  const x = norm(cross(Math.abs(way[1]) > .95 ? [1, 0, 0] : [0, 1, 0], way)), y = cross(way, x);
  return new Float32Array([...x.map((v) => v * s), 0, ...y.map((v) => v * s), 0, ...way.map((v) => v * s), 0, ...p, 1]);
}

export class Geometry {
  v = [];
  triangle(a, b, c, color, e = 0) { const n = norm(cross(sub(b, a), sub(c, a))), k = rgb(color); for (const p of [a, b, c]) this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], k[0], k[1], k[2], e); }
  quad(a, b, c, d, color, e = 0) { this.triangle(a, b, c, color, e); this.triangle(a, c, d, color, e); }
  box(x, y, z, w, h, d, color, e = 0) {
    const P = (i, j, k) => [x + i * w / 2, y + j * h / 2, z + k * d / 2];
    for (const s of [-1, 1]) {
      this.quad(P(-1, -1, s), P(1, -1, s), P(1, 1, s), P(-1, 1, s), color, e);
      this.quad(P(s, -1, -1), P(s, -1, 1), P(s, 1, 1), P(s, 1, -1), color, e);
      this.quad(P(-1, s, -1), P(1, s, -1), P(1, s, 1), P(-1, s, 1), color, e);
    }
  }
  /** A cylinder between two points */
  rod(a, b, r, color, n = 8, e = 0, caps = true) {
    const z = norm(sub(b, a)), x = norm(cross(Math.abs(z[1]) > .9 ? [1, 0, 0] : [0, 1, 0], z)), y = cross(z, x);
    const at = (p, i) => { const t = i / n * TAU; return p.map((v, k) => v + (x[k] * Math.cos(t) + y[k] * Math.sin(t)) * r); };
    for (let i = 0; i < n; i++) {
      this.quad(at(a, i), at(a, i + 1), at(b, i + 1), at(b, i), color, e);
      if (caps) { this.triangle(a, at(a, i + 1), at(a, i), color, e); this.triangle(b, at(b, i), at(b, i + 1), color, e); }
    }
  }
  /** An arrowhead that points to +z */
  arrow(color, e) {
    const tip = [0, 0, 1.9], mid = [0, 0, -.55], at = (i) => [Math.cos(i / 8 * TAU), Math.sin(i / 8 * TAU), -1.1];
    for (let i = 0; i < 8; i++) { this.triangle(tip, at(i), at(i + 1), color, e); this.triangle(mid, at(i + 1), at(i), color, e * .6); }
  }
  ball(r, color, e) {
    const p = (i, j) => { const a = i / 6 * Math.PI, b = j / 8 * TAU; return [r * Math.sin(a) * Math.cos(b), r * Math.cos(a), r * Math.sin(a) * Math.sin(b)]; };
    for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) this.quad(p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), color, e);
  }
  /** A footprint's walls and roof */
  extrude(ring, bottom, top, wall, roof, wallMaterial = -2, roofMaterial = -6) {
    const r = area(ring) > 0 ? ring : [...ring].reverse();
    r.forEach(([x, z], i) => { const [a, b] = r[(i + 1) % r.length]; this.quad([a, bottom, b], [x, bottom, z], [x, top, z], [a, top, b], wall, wallMaterial); });
    for (const t of triangulate(r)) this.triangle(...[...t].reverse().map((i) => [r[i][0], top, r[i][1]]), roof, roofMaterial);
  }
}

export const area = (ring) => ring.reduce((s, [x, z], i) => { const [a, b] = ring[(i + 1) % ring.length]; return s + (x * b - a * z) / 2; }, 0);

/** Triangles (corner indices) that fill a simple polygon, by cutting off ears */
export function triangulate(ring) {
  const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const left = ring.map((_, i) => i), out = [];
  if (area(ring) < 0) left.reverse();
  while (left.length > 3) {
    let cut = -1;
    for (let i = 0; i < left.length && cut < 0; i++) {
      const [a, b, c] = [left.at(i - 1), left[i], left[(i + 1) % left.length]].map((k) => ring[k]);
      if (turn(a, b, c) <= 1e-9) continue;
      if (!left.some((k) => { const p = ring[k]; return p !== a && p !== b && p !== c && turn(a, b, p) >= 0 && turn(b, c, p) >= 0 && turn(c, a, p) >= 0; })) cut = i;
    }
    if (cut < 0) cut = 0; // a straight or repeated corner
    out.push([left.at(cut - 1), left[cut], left[(cut + 1) % left.length]]);
    left.splice(cut, 1);
  }
  return [...out, left];
}

/** How far along a ray it meets the nearest of a mesh's triangles, or Infinity */
export function hit(v, eye, ray) {
  let best = Infinity;
  for (let i = 0; i < v.length; i += 30) {
    const ax = v[i], ay = v[i + 1], az = v[i + 2], e1x = v[i + 10] - ax, e1y = v[i + 11] - ay, e1z = v[i + 12] - az, e2x = v[i + 20] - ax, e2y = v[i + 21] - ay, e2z = v[i + 22] - az;
    const px = ray[1] * e2z - ray[2] * e2y, py = ray[2] * e2x - ray[0] * e2z, pz = ray[0] * e2y - ray[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-9) continue;
    const tx = eye[0] - ax, ty = eye[1] - ay, tz = eye[2] - az, u = (tx * px + ty * py + tz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, w = (ray[0] * qx + ray[1] * qy + ray[2] * qz) / det;
    if (w < 0 || u + w > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) / det;
    if (t > .01 && t < best) best = t;
  }
  return best;
}
