// Rearranging: in this mode each movable thing shows a brass handle. Drag the thing to move it, drag its handle (or turn the
// wheel over it) to resize it. Lights and shadows follow, since they are drawn from the same transforms every frame.
const ED = { hover: null, grab: null, mode: 0, look: false, ox: 0, oz: 0, py: 0, ro: [0, 0, 0], rd: [0, 0, 0] };
function pickRay(e) {
  const r = canvas.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width * 2 - 1, ny = 1 - (e.clientY - r.top) / r.height * 2;
  const ty = tan(cam.fov / 2), tx = ty * R.W / R.H, cy = cos(cam.yaw), sy = sin(cam.yaw), cp = cos(cam.pitch), sp = sin(cam.pitch);
  const x = nx * tx, y = ny * ty, d = ED.rd; // right (cy,0,sy), up (-sy*sp, cp, cy*sp), forward (sy*cp, sp, -cy*cp)
  d[0] = cy * x - sy * sp * y + sy * cp; d[1] = cp * y + sp; d[2] = sy * x + cy * sp * y - cy * cp;
  const l = 1 / hypot(d[0], d[1], d[2]); d[0] *= l; d[1] *= l; d[2] *= l; ED.ro[0] = cam.x; ED.ro[1] = cam.y; ED.ro[2] = cam.z;
}
function raySphere(cx, cy, cz, r) { const o = ED.ro, d = ED.rd, x = cx - o[0], y = cy - o[1], z = cz - o[2], b = x * d[0] + y * d[1] + z * d[2], c = x * x + y * y + z * z - r * r, h = b * b - c; return h < 0 || b < 0 ? 1e9 : b - sqrt(h); }
function pickObj() {
  let best = 1e9, hit = null, mode = 0;
  for (let i = 0; i < OBJS.length; i++) {
    const ob = OBJS[i]; if (ob.fixed) continue;
    const s = ob.s, m = ob.mesh, c = cos(ob.yaw), n = sin(ob.yaw);
    let t = raySphere(ob.x, ob.y + ob.top * s + .32, ob.z, .24);
    if (t < best) { best = t; hit = ob; mode = 2; }
    t = raySphere(ob.x + (m.cx * c + m.cz * n) * s, ob.y + m.cy * s, ob.z + (m.cz * c - m.cx * n) * s, max(m.rad * s * .8, .12));
    if (t < best - .3) { best = t; hit = ob; mode = 1; }
  }
  ED.mode = mode; return hit;
}
function initEdit(cv) {
  const hint = $('e');
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    if (!S.edit || menu) return;
    cv.setPointerCapture(e.pointerId); pickRay(e);
    const ob = e.button === 0 ? pickObj() : null;
    if (!ob) { ED.look = true; return; }
    ED.grab = ED.mode === 1 && ob.on ? ob.on : ob; ED.py = e.clientY;
    if (ED.mode === 1) { const g = ED.grab, t = (g.y - ED.ro[1]) / ED.rd[1], bot = g.bot; ED.ox = (bot ? g.ox : g.x) - (ED.ro[0] + ED.rd[0] * t); ED.oz = (bot ? g.oz : g.z) - (ED.ro[2] + ED.rd[2] * t); }
  });
  cv.addEventListener('pointermove', e => {
    if (!S.edit || menu) return;
    if (ED.look) { cam.yaw += e.movementX * .004; cam.pitch = clamp(cam.pitch - e.movementY * .004, -1.5, 1.5); return; }
    pickRay(e);
    const g = ED.grab;
    if (!g) { ED.hover = pickObj(); cv.style.cursor = ED.hover ? (ED.mode === 2 ? 'ns-resize' : 'grab') : 'default'; return; }
    if (ED.mode === 2) { g.s = clamp(g.s * exp((ED.py - e.clientY) * .008), .35, 3.5); ED.py = e.clientY; }
    else if (ED.rd[1] < -.02) { const t = min((g.y - ED.ro[1]) / ED.rd[1], 90), x = ED.ro[0] + ED.rd[0] * t + ED.ox, z = ED.ro[2] + ED.rd[2] * t + ED.oz; if (g.bot) { g.ox = clamp(x, -30, 30); g.oz = clamp(z, -30, 30); } else { g.x = clamp(x, -90, 100); g.z = clamp(z, -72, 116); } }
    if (!g.bot && !g.on) placeObj(g);
    hint.textContent = `${g.kind}  ×${g.s.toFixed(2)}`;
  });
  const up = () => { ED.grab = null; ED.look = false; hint.textContent = ''; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { if (!S.edit || menu) return; e.preventDefault(); const ob = ED.grab || ED.hover; if (ob) { ob.s = clamp(ob.s * exp(-e.deltaY * .0012), .35, 3.5); if (!ob.bot && !ob.on) placeObj(ob); } }, { passive: false });
}
// eases each handle's glow toward whether the pointer is over its thing
function stepEdit(dt) {
  const k = 1 - exp(-dt * 12);
  for (let i = 0; i < OBJS.length; i++) { const ob = OBJS[i]; ob.hov += ((S.edit && (ob === ED.hover || ob === ED.grab) ? 1 : 0) - ob.hov) * k; }
}

// Keeps the camera over the ground and inside the world, except down the ramp, in the grotto and in the well's shaft.
let under = false;
function confineCam() {
  const c = cam; c.x = clamp(c.x, -250, 270); c.z = clamp(c.z, -220, 280); c.y = min(c.y, 150);
  const inHole = abs(c.x - HATCH.x) < HATCH.hx - .25 && abs(c.z - HATCH.z) < HATCH.hz - .25, inWell = hypot(c.x - WELL.x, c.z - WELL.z) < .38;
  if (!under) {
    const g = groundY(c.x, c.z) + .3;
    if (inHole || inWell) { if (c.y < g - .5) under = true; } else if (c.y < g) { c.y = g; if (cam.vy < 0) cam.vy = 0; }
    return;
  }
  if ((inHole || inWell) && c.y > .2) { under = false; return; }
  let lo, hi;
  if (c.x < 0) { // the ramp
    c.x = max(c.x, -11.7); c.z = clamp(c.z, 16.8, 19.2);
    lo = -(c.x + 12) / 12 * 5.2 + .35; hi = c.x < -8 ? (inHole ? 9 : -.3) : mix(-.45, -2.6, (c.x + 8) / 8) - .25;
  } else { // the grotto
    c.x = min(c.x, 11.7); c.z = c.x < .35 ? clamp(c.z, 16.8, 19.2) : clamp(c.z, 13.3, 22.7);
    lo = GROTTO.floor + .35; hi = inWell ? 9 : -4 + 2.6 * sqrt(max(1 - ((c.z - 18) / 5) ** 2, 0)) - .25;
  }
  c.y = clamp(c.y, lo, max(hi, lo));
}
