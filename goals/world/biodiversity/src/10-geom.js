// Mesh builder. Everything in the world is made here from code, into one vertex buffer and one index buffer.
// A vertex is 32 bytes: position f32x3 | normal snorm8x4 (w = how far the wind moves it) | color unorm8x4 (a = how much sky it
// sees: 0 indoors) | uv f32x2 | material u8x4 (id, two parameters, the group that shows or hides it).
const VSIZE = 32;
let vbuf = new ArrayBuffer(VSIZE << 20), vf = new Float32Array(vbuf), vb = new Uint8Array(vbuf), vs8 = new Int8Array(vbuf), nv = 0;
let idxS = new Uint32Array(1 << 22), nS = 0, idxD = new Uint32Array(1 << 22), nD = 0; // solid (back faces culled) and two-sided
const B = { M: m4(), st: [], r: 1, g: 1, b: 1, ao: 1, wind: 0, mat: 0, p0: 0, p1: 0, vis: 0, ds: false, uvs: 1, windH: 0, windAmp: 0 };

const MAT = { TEX: 0, TERRAIN: 1, LEAF: 2, GLASS: 3, EMIT: 4, SOLAR: 5, WATER: 6, GRASS: 7, METAL: 8, CARD: 9, ROCK: 10, FLAT: 11, TGLASS: 12 };
const TX = { CLAP: 0, SHINGLE: 1, STONE: 2, GRAVEL: 3, LAWN: 4, BARK: 5, GRANITE: 6, COBBLE: 7, MOSS: 8, SOIL: 9, PLANK: 10, ROCK: 11, SNOW: 12, BRUSHED: 13, WEAVE: 14, SOLAR: 15, KAWARA: 16, BRICK: 17, RAKED: 18, PLASTER: 19 };
// Groups that the vertex shader shows or hides as a whole (a bit each in Globals.misc.x)
const VIS = { ALL: 0, SPRING: 1, SUMMER: 2, AUTUMN: 3, WINTER: 4, HOLIDAY: 5, NOHOLIDAY: 6, NIGHT: 7, EDIT: 8, NOTWINTER: 9, SNOW: 10, DAY: 11 };

function growV() { const n = new ArrayBuffer(vbuf.byteLength * 2); new Uint8Array(n).set(vb); vbuf = n; vf = new Float32Array(n); vb = new Uint8Array(n); vs8 = new Int8Array(n); }
function col(hex, ao) { B.r = (hex >> 16 & 255) / 255; B.g = (hex >> 8 & 255) / 255; B.b = (hex & 255) / 255; if (ao !== undefined) B.ao = ao; }
function rgb(r, g, b) { B.r = r; B.g = g; B.b = b; }
function mat(id, p0 = 0, p1 = 0) { B.mat = id; B.p0 = p0; B.p1 = p1; }
function PUSH() { B.st.push(new Float32Array(B.M)); }
function POP() { B.M.set(B.st.pop()); }
const TR = (x, y, z) => mT(B.M, x, y, z), RY = a => mRY(B.M, a), RX = a => mRX(B.M, a), RZ = a => mRZ(B.M, a), SC = (x, y, z) => mS(B.M, x, y, z);

function vtx(x, y, z, nx, ny, nz, u, v) {
  if ((nv + 1) * VSIZE > vbuf.byteLength) growV();
  const m = B.M, o = nv * 8, bo = nv * VSIZE;
  vf[o] = m[0] * x + m[4] * y + m[8] * z + m[12]; vf[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; vf[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  let ax = m[0] * nx + m[4] * ny + m[8] * nz, ay = m[1] * nx + m[5] * ny + m[9] * nz, az = m[2] * nx + m[6] * ny + m[10] * nz; const l = 127 / (hypot(ax, ay, az) || 1);
  vs8[bo + 12] = round(ax * l); vs8[bo + 13] = round(ay * l); vs8[bo + 14] = round(az * l); vs8[bo + 15] = round(clamp(B.windH > 0 ? B.windAmp * pow(clamp(vf[o + 1] / B.windH, 0, 1), 2) : B.wind, 0, 1) * 127);
  vb[bo + 16] = clamp(B.r, 0, 1) * 255; vb[bo + 17] = clamp(B.g, 0, 1) * 255; vb[bo + 18] = clamp(B.b, 0, 1) * 255; vb[bo + 19] = clamp(B.ao, 0, 1) * 255;
  vf[o + 5] = u * B.uvs; vf[o + 6] = v * B.uvs;
  vb[bo + 28] = B.mat; vb[bo + 29] = B.p0; vb[bo + 30] = B.p1; vb[bo + 31] = B.vis;
  return nv++;
}
// A triangle. For solids its winding is made to agree with its first vertex's normal, so callers needn't mind the order.
function tri(a, b, c) {
  if (B.ds) { if (nD + 3 > idxD.length) { const n = new Uint32Array(idxD.length * 2); n.set(idxD); idxD = n; } idxD[nD++] = a; idxD[nD++] = b; idxD[nD++] = c; return; }
  const A = a * 8, Bq = b * 8, Cq = c * 8, ux = vf[Bq] - vf[A], uy = vf[Bq + 1] - vf[A + 1], uz = vf[Bq + 2] - vf[A + 2], wx = vf[Cq] - vf[A], wy = vf[Cq + 1] - vf[A + 1], wz = vf[Cq + 2] - vf[A + 2];
  const gx = uy * wz - uz * wy, gy = uz * wx - ux * wz, gz = ux * wy - uy * wx;
  const na = a * VSIZE + 12, nb = b * VSIZE + 12, nc = c * VSIZE + 12;
  const d = gx * (vs8[na] + vs8[nb] + vs8[nc]) + gy * (vs8[na + 1] + vs8[nb + 1] + vs8[nc + 1]) + gz * (vs8[na + 2] + vs8[nb + 2] + vs8[nc + 2]);
  if (nS + 3 > idxS.length) { const n = new Uint32Array(idxS.length * 2); n.set(idxS); idxS = n; }
  idxS[nS++] = a; if (d < 0) { idxS[nS++] = c; idxS[nS++] = b; } else { idxS[nS++] = b; idxS[nS++] = c; }
}
function quad(a, b, c, d) { tri(a, b, c); tri(a, c, d); }

// A flat quad a,b,c,d (around its edge). Its normal faces the hint (hx,hy,hz); u runs a->b and v a->d, in meters.
function Q(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, hx = 0, hy = 1, hz = 0, u0 = 0, v0 = 0) {
  const e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = dx - ax, e2y = dy - ay, e2z = dz - az;
  let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  if (nx * hx + ny * hy + nz * hz < 0) { nx = -nx; ny = -ny; nz = -nz; }
  const lu = hypot(e1x, e1y, e1z), lv = hypot(e2x, e2y, e2z);
  quad(vtx(ax, ay, az, nx, ny, nz, u0, v0), vtx(bx, by, bz, nx, ny, nz, u0 + lu, v0), vtx(cx, cy, cz, nx, ny, nz, u0 + lu, v0 + lv), vtx(dx, dy, dz, nx, ny, nz, u0, v0 + lv));
}
function T3(ax, ay, az, bx, by, bz, cx, cy, cz, hx = 0, hy = 1, hz = 0) {
  const e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
  let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  if (nx * hx + ny * hy + nz * hz < 0) { nx = -nx; ny = -ny; nz = -nz; }
  // uv: project on the triangle's own plane, u along a->b
  const lu = hypot(e1x, e1y, e1z), ux = e1x / lu, uy = e1y / lu, uz = e1z / lu, cu = e2x * ux + e2y * uy + e2z * uz, cv = hypot(e2x - ux * cu, e2y - uy * cu, e2z - uz * cu);
  tri(vtx(ax, ay, az, nx, ny, nz, 0, 0), vtx(bx, by, bz, nx, ny, nz, lu, 0), vtx(cx, cy, cz, nx, ny, nz, cu, cv));
}
// Box by its bounds. faces: bit 0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z
function boxB(x0, y0, z0, x1, y1, z1, faces = 63) {
  if (faces & 1) Q(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, 1, 0, 0, -z1, y0);
  if (faces & 2) Q(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, -1, 0, 0, z0, y0);
  if (faces & 4) Q(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, 0, 1, 0, x0, -z1);
  if (faces & 8) Q(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, 0, -1, 0, x0, z0);
  if (faces & 16) Q(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, 1, x0, y0);
  if (faces & 32) Q(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, 0, 0, -1, -x1, y0);
}
const box = (cx, cy, cz, sx, sy, sz, faces) => boxB(cx - sx / 2, cy - sy / 2, cz - sz / 2, cx + sx / 2, cy + sy / 2, cz + sz / 2, faces);
// Upright tapered cylinder from y0, radius r0 at the bottom to r1 at the top. caps: bit 0 top, bit 1 bottom
function cyl(cx, y0, cz, r0, r1, h, seg = 10, caps = 1) {
  const sl = (r0 - r1) / h, base = nv, rm = (r0 + r1) / 2;
  for (let i = 0; i <= seg; i++) {
    const a = i / seg * TAU, c = cos(a), s = sin(a), u = i / seg * TAU * rm;
    vtx(cx + c * r0, y0, cz + s * r0, c, sl, s, u, 0); vtx(cx + c * r1, y0 + h, cz + s * r1, c, sl, s, u, h);
  }
  for (let i = 0; i < seg; i++) { const k = base + i * 2; quad(k, k + 2, k + 3, k + 1); }
  for (let t = 0; t < 2; t++) if (caps & (t ? 2 : 1)) {
    const r = t ? r0 : r1, y = t ? y0 : y0 + h, ny = t ? -1 : 1; if (r <= 0) continue;
    const c0 = vtx(cx, y, cz, 0, ny, 0, 0, 0), b2 = nv;
    for (let i = 0; i <= seg; i++) { const a = i / seg * TAU; vtx(cx + cos(a) * r, y, cz + sin(a) * r, 0, ny, 0, cos(a) * r, sin(a) * r); }
    for (let i = 0; i < seg; i++) tri(c0, b2 + i, b2 + i + 1);
  }
}
// Surface of revolution about the y axis: prof is [[r,y],...] from the bottom up
function lathe(prof, seg, cx, cy, cz) {
  const base = nv, n = prof.length; let vacc = 0;
  for (let j = 0; j < n; j++) {
    const a = prof[max(j - 1, 0)], b = prof[min(j + 1, n - 1)], dr = b[0] - a[0], dy = b[1] - a[1], l = hypot(dr, dy) || 1, nr = dy / l, ny = -dr / l;
    if (j) vacc += hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]);
    for (let i = 0; i <= seg; i++) { const an = i / seg * TAU, c = cos(an), s = sin(an); vtx(cx + c * prof[j][0], cy + prof[j][1], cz + s * prof[j][0], c * nr, ny, s * nr, i / seg * TAU * max(prof[j][0], .05), vacc); }
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const k = base + j * (seg + 1) + i; quad(k, k + 1, k + seg + 2, k + seg + 1); }
}
// Ellipsoid
function sph(cx, cy, cz, rx, ry, rz, seg = 10, rings = 6) {
  const base = nv;
  for (let j = 0; j <= rings; j++) {
    const ph = j / rings * PI, sp = sin(ph), cp = cos(ph);
    for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, x = cos(a) * sp, z = sin(a) * sp; vtx(cx + x * rx, cy + cp * ry, cz + z * rz, x / rx, cp / ry, z / rz, i / seg * TAU * rx, ph * ry); }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const k = base + j * (seg + 1) + i; if (j) tri(k, k + 1, k + seg + 1); if (j < rings - 1) tri(k + 1, k + seg + 2, k + seg + 1); }
}
// A lumpy boulder: an ellipsoid pushed in and out by noise, with normals taken from the pushed surface
function blob(cx, cy, cz, rx, ry, rz, seed, amp = .28, seg = 12, rings = 8) {
  const base = nv, P = (a, ph, o) => {
    const sp = sin(ph), x = cos(a) * sp, y = cos(ph), z = sin(a) * sp;
    const r = 1 + amp * (fbm(x * 1.7 + seed, y * 1.7 + z * 1.7 + seed * 1.3, 3) - .5) * 2 + amp * .5 * (vnoise(x * 5 + seed, (y + z) * 5) - .5);
    o[0] = x * rx * r; o[1] = y * ry * r; o[2] = z * rz * r;
  }, p = [0, 0, 0], pa = [0, 0, 0], pb = [0, 0, 0];
  for (let j = 0; j <= rings; j++) {
    const ph = clamp(j / rings, .001, .999) * PI;
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * TAU; P(a, ph, p); P(a + .05, ph, pa); P(a, ph + .05, pb);
      const ux = pa[0] - p[0], uy = pa[1] - p[1], uz = pa[2] - p[2], wx = pb[0] - p[0], wy = pb[1] - p[1], wz = pb[2] - p[2];
      let nx = wy * uz - wz * uy, ny = wz * ux - wx * uz, nz = wx * uy - wy * ux; if (nx * p[0] + ny * p[1] + nz * p[2] < 0) { nx = -nx; ny = -ny; nz = -nz; }
      vtx(cx + p[0], cy + p[1], cz + p[2], nx, ny, nz, i / seg * TAU * rx, ph * ry);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const k = base + j * (seg + 1) + i; if (j) tri(k, k + 1, k + seg + 1); if (j < rings - 1) tri(k + 1, k + seg + 2, k + seg + 1); }
}
// A tube along points [x,y,z,r, x,y,z,r, ...]; the ends are closed when cap is set
function tube(p, seg = 6, cap = true) {
  const n = p.length / 4, base = nv; let px = 0, py = 0, pz = 0, vacc = 0;
  for (let j = 0; j < n; j++) {
    const a = max(j - 1, 0) * 4, b = min(j + 1, n - 1) * 4, o = j * 4;
    let tx = p[b] - p[a], ty = p[b + 1] - p[a + 1], tz = p[b + 2] - p[a + 2]; const tl = hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    if (!j) { if (abs(ty) < .9) { px = -tz; py = 0; pz = tx; } else { px = 1; py = 0; pz = 0; } }
    const d = px * tx + py * ty + pz * tz; px -= tx * d; py -= ty * d; pz -= tz * d; const pl = hypot(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl;
    const qx = ty * pz - tz * py, qy = tz * px - tx * pz, qz = tx * py - ty * px;
    if (j) vacc += hypot(p[o] - p[o - 4], p[o + 1] - p[o - 3], p[o + 2] - p[o - 2]);
    for (let i = 0; i <= seg; i++) {
      const an = i / seg * TAU, c = cos(an), s = sin(an), nx = px * c + qx * s, ny = py * c + qy * s, nz = pz * c + qz * s, r = p[o + 3];
      vtx(p[o] + nx * r, p[o + 1] + ny * r, p[o + 2] + nz * r, nx, ny, nz, i / seg * TAU * max(r, .02), vacc);
    }
    if (cap && (!j || j === n - 1)) {
      const sg = j ? 1 : -1, c0 = vtx(p[o], p[o + 1], p[o + 2], tx * sg, ty * sg, tz * sg, 0, 0), b2 = nv;
      for (let i = 0; i <= seg; i++) { const an = i / seg * TAU, c = cos(an), s = sin(an), r = p[o + 3]; vtx(p[o] + (px * c + qx * s) * r, p[o + 1] + (py * c + qy * s) * r, p[o + 2] + (pz * c + qz * s) * r, tx * sg, ty * sg, tz * sg, c * r, s * r); }
      for (let i = 0; i < seg; i++) tri(c0, b2 + i, b2 + i + 1);
    }
  }
  // rings are (seg+1) apart, but the caps add vertices after the first and last ring, so index them by where each ring started
  const ringAt = j => base + j * (seg + 1) + (cap && j > 0 ? seg + 2 : 0);
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const k = ringAt(j) + i, k2 = ringAt(j + 1) + i; quad(k, k + 1, k2 + 1, k2); }
}
// A two-sided card centered at c, with half-extent vectors u and v and one normal for all four corners
function card(cx, cy, cz, ux, uy, uz, wx, wy, wz, nx, ny, nz) {
  const ds = B.ds; B.ds = true;
  quad(vtx(cx - ux - wx, cy - uy - wy, cz - uz - wz, nx, ny, nz, 0, 1), vtx(cx + ux - wx, cy + uy - wy, cz + uz - wz, nx, ny, nz, 1, 1), vtx(cx + ux + wx, cy + uy + wy, cz + uz + wz, nx, ny, nz, 1, 0), vtx(cx - ux + wx, cy - uy + wy, cz - uz + wz, nx, ny, nz, 0, 0));
  B.ds = ds;
}

// A mesh is a range of the two index streams, drawn with an instance's transform
function meshBegin() { return { s0: nS, d0: nD, v0: nv, sN: 0, dN: 0, cx: 0, cy: 0, cz: 0, rad: 0, top: 0 }; }
function meshEnd(m) {
  m.sN = nS - m.s0; m.dN = nD - m.d0;
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (let i = m.v0; i < nv; i++) { const o = i * 8; x0 = min(x0, vf[o]); x1 = max(x1, vf[o]); y0 = min(y0, vf[o + 1]); y1 = max(y1, vf[o + 1]); z0 = min(z0, vf[o + 2]); z1 = max(z1, vf[o + 2]); }
  m.cx = (x0 + x1) / 2; m.cy = (y0 + y1) / 2; m.cz = (z0 + z1) / 2; m.rad = hypot(x1 - x0, y1 - y0, z1 - z0) / 2; m.top = y1;
  return m;
}
