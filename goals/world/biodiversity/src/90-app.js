// The page: camera and keys, the six viewpoints, the guided tour, the frame loop, and the benchmark.
const $ = id => document.getElementById(id);
const URLQ = new URLSearchParams(location.search);
const cam = { x: -11, y: 1.7, z: 17, yaw: .5, pitch: .04, vx: 0, vy: 0, vz: 0, fov: .96 };
const keys = new Uint8Array(256); let locked = false, menu = true, touring = false, tourT = 0, showStats = false;
const mV = m4(), mP = m4(), mVP = m4(), mTmp = m4(), mRefl = m4(), mL = m4(), mO = m4();
const lookAt = (px, py, pz, tx, ty, tz) => { const dx = tx - px, dy = ty - py, dz = tz - pz; return [px, py, pz, atan2(dx, -dz), atan2(dy, hypot(dx, dz))]; };
const POSES = [
  lookAt(-13.5, 1.45, 10.8, -.5, 2.7, -3.5),      // 1 the porch across the lawn
  lookAt(11, 1.5, 15.5, -44, 8.2, 23),            // 2 into the low sun, through the pines
  lookAt(21.9, 1.45, 9.3, 28.15, .15, 18.95),        // 3 the bonsai terraces
  lookAt(46, -3.3, 74, 23, .3, 29),               // 4 the lake, back toward the house
  lookAt(-37.5, 1.7, 9.5, -27.9, 3.5, -4.7),        // 5 the carriage house
  lookAt(27, 1.6, .5, 28, 2.9, -14),              // 6 up the stream to its head: the towers, the tea house
];
const POSE_T = [12, 30, 22, 31.4, 177.5, 31.4]; // when the tool photographs each viewpoint: a moment with the bots at work in it
const TOUR = [ // position, then the point looked at
  [-34, 3, 30, -6, 2, 0], [-16, 2, 20, 0, 2.4, -4], [-4, 1.8, 10, 4, 2.2, -3], [9, 1.8, 9, 22, .8, 12], [18, 1.6, 12, 27, 0, 18],
  [24, 1.4, 17, 30, -.5, 24], [27, 1.6, 27, 33, -2.5, 40], [28, .2, 44, 40, -4, 62], [34, -2.6, 58, 52, -4, 80], [50, -2.4, 80, 24, 0, 34],
  [44, 2, 46, 20, 1, 10], [35, 3, -1, 30, 1.2, -15], [23, 3.2, -11, 15, 2, -26], [5, 12, -17, -20, 2, -2], [-16, 10, -2, -27, 1.5, -5],
  [-22, 2.2, 14, -10, .4, 18], [-34, 3, 30, -6, 2, 0], [-16, 2, 20, 0, 2.4, -4],
];
const TOUR_LEN = 60;
function tourCam(t) {
  const u = (t % TOUR_LEN) / TOUR_LEN * (TOUR.length - 3) + 1;
  const tx = crPt(TOUR, u, 3), ty = crPt(TOUR, u, 4), tz = crPt(TOUR, u, 5);
  cam.x = crPt(TOUR, u, 0); cam.y = crPt(TOUR, u, 1); cam.z = crPt(TOUR, u, 2);
  const dx = tx - cam.x, dy = ty - cam.y, dz = tz - cam.z; cam.yaw = atan2(dx, -dz); cam.pitch = atan2(dy, hypot(dx, dz));
}
function setPose(i) { const p = POSES[i]; cam.x = p[0]; cam.y = p[1]; cam.z = p[2]; cam.yaw = p[3]; cam.pitch = p[4]; cam.vx = cam.vy = cam.vz = 0; touring = false; syncUI(); }

function moveCam(dt) {
  if (touring) { tourT += dt; tourCam(tourT); return; }
  const sp = (keys[16] ? 22 : 6), cy = cos(cam.yaw), sy = sin(cam.yaw), cp = cos(cam.pitch), sp2 = sin(cam.pitch);
  const f = keys[87] - keys[83], r = keys[68] - keys[65], u = keys[69] - keys[81];
  const ax = (sy * cp * f + cy * r) * sp, ay = (sp2 * f + u) * sp, az = (-cy * cp * f + sy * r) * sp, k = 1 - exp(-dt * 9);
  cam.vx += (ax - cam.vx) * k; cam.vy += (ay - cam.vy) * k; cam.vz += (az - cam.vz) * k;
  cam.x += cam.vx * dt; cam.y += cam.vy * dt; cam.z += cam.vz * dt;
  if (typeof confineCam === 'function') confineCam();
}

// Planes of the view, for asking whether the lake can be seen
function sphereSeen(m, x, y, z, r) {
  for (let i = 0; i < 4; i++) {
    const s = i & 1 ? -1 : 1, a = i >> 1, px = m[3] + s * m[a], py = m[7] + s * m[4 + a], pz = m[11] + s * m[8 + a], pw = m[15] + s * m[12 + a];
    if (px * x + py * y + pz * z + pw < -r * hypot(px, py, pz)) return false;
  }
  return true;
}
const CASC = [16, 56, 190];
const SHV = [0, 1, 2].map(c => GF.subarray(G_.sh + c * 16, G_.sh + c * 16 + 16)); // views made once, not every frame
function fitCascades() {
  const ty = tan(cam.fov / 2), tx = ty * R.W / R.H, cy = cos(cam.yaw), sy = sin(cam.yaw), cp = cos(cam.pitch);
  const fx = sy * cp, fy = sin(cam.pitch), fz = -cy * cp, lx = lightDir[0], ly = lightDir[1], lz = lightDir[2];
  mLook(mL, 0, 0, 0, -lx, -ly, -lz, 0, 1, 0);
  for (let c = 0; c < 3; c++) {
    const n = c ? CASC[c - 1] : .1, f = CASC[c], k = 1 + tx * tx + ty * ty, m = min(f, (n + f) / 2 * k), r = ceil(hypot(f - m, f * tx, f * ty) * 1.02), tex = 2 * r / 2048;
    const px = cam.x + fx * m, py = cam.y + fy * m, pz = cam.z + fz * m;
    const sx = floor((mL[0] * px + mL[4] * py + mL[8] * pz) / tex) * tex, sy2 = floor((mL[1] * px + mL[5] * py + mL[9] * pz) / tex) * tex, sz = -(mL[2] * px + mL[6] * py + mL[10] * pz);
    mOrtho(mO, sx - r, sx + r, sy2 - r, sy2 + r, sz - 380, sz + r + 30);
    mMul(SHV[c], mO, mL); PF[c + 1].set(SHV[c]);
    if (!c) GF[G_.casc + 3] = tex;
  }
  GF[G_.casc] = CASC[0]; GF[G_.casc + 1] = CASC[1]; GF[G_.casc + 2] = CASC[2];
}
// A light's eight numbers wait in LV for pushLightV. The frame loop fills LV itself: numbers passed as arguments to a
// function too big to be inlined are each wrapped in a new heap object, which a typed array never does.
const LV = new Float64Array(8);
function pushLight(x, y, z, r, cr, cg, cb, glow) { LV[0] = x; LV[1] = y; LV[2] = z; LV[3] = r; LV[4] = cr; LV[5] = cg; LV[6] = cb; LV[7] = glow; pushLightV(); }
function pushLightV() {
  const x = LV[0], z = LV[2], r = LV[3];
  if (nLights >= 64 || LV[4] + LV[5] + LV[6] < .002) return;
  const o = nLights * 8; for (let k = 0; k < 8; k++) lightF[o + k] = LV[k];
  const x0 = clamp(floor((x - r + 91) / 12), 0, 15), x1 = clamp(floor((x + r + 91) / 12), 0, 15), z0 = clamp(floor((z - r + 74) / 12), 0, 15), z1 = clamp(floor((z + r + 74) / 12), 0, 15);
  for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) { const c = gz * 16 + gx, n = gridN[c]; if (n < 8) { gridB[c * 8 + n] = nLights; gridN[c] = n + 1; } }
  nLights++;
}

function update(dt) {
  if (!S.paused) S.time += dt;
  const lightK = stepEnv(dt);
  moveCam(dt); stepEdit(dt); stepAudio();
  const E = Ecur, t = S.time;
  mPersp(mP, cam.fov, R.W / R.H, .1); mView(mV, cam.x, cam.y, cam.z, cam.yaw, cam.pitch); mMul(mVP, mP, mV);
  GF.set(mVP, G_.vp); mInv(mTmp, mVP); GF.set(mTmp, G_.ivp);
  PF[0].set(mVP); PF[0][16] = cam.x; PF[0][17] = cam.y; PF[0][18] = cam.z; PF[0][20] = -1e9; PF[0][21] = 0;
  mIdent(mRefl); mRefl[5] = -1; mRefl[13] = 2 * LAKE.y; mMul(mTmp, mVP, mRefl);
  PF[4].set(mTmp); PF[4][16] = cam.x; PF[4][17] = 2 * LAKE.y - cam.y; PF[4][18] = cam.z; PF[4][20] = LAKE.y - .03; PF[4][21] = 1;
  R.lakeOn = cam.y > LAKE.y && sphereSeen(mVP, LAKE.x, LAKE.y, LAKE.z, 32);
  fitCascades();
  const g = GF;
  g[G_.cam] = cam.x; g[G_.cam + 1] = cam.y; g[G_.cam + 2] = cam.z; g[G_.cam + 3] = t;
  g[G_.sun] = lightDir[0]; g[G_.sun + 1] = lightDir[1]; g[G_.sun + 2] = lightDir[2]; g[G_.sun + 3] = S.nightK;
  for (let i = 0; i < 3; i++) { g[G_.sunC + i] = E[E_.sunC + i] * lightK; g[G_.skyZ + i] = E[E_.skyZ + i]; g[G_.skyH + i] = E[E_.skyH + i]; g[G_.ambG + i] = E[E_.ambG + i]; g[G_.fogB + i] = E[E_.fogB + i]; g[G_.fogC + i] = E[E_.fogC + i]; g[G_.grs + i] = E[E_.grs + i]; g[G_.mdw + i] = E[E_.mdw + i]; g[G_.skyS + i] = E[E_.skyS + i]; }
  g[G_.sunC + 3] = E[E_.disc]; g[G_.skyZ + 3] = E[E_.expo]; g[G_.skyH + 3] = E[E_.stars]; g[G_.ambG + 3] = E[E_.fogD]; g[G_.fogB + 3] = E[E_.fogH]; g[G_.fogC + 3] = E[E_.scat];
  g[G_.wind] = .8; g[G_.wind + 1] = .6; g[G_.wind + 2] = E[E_.wind] * S.wind; g[G_.wind + 3] = t;
  g[G_.ssn] = E[E_.snow]; g[G_.ssn + 1] = E[E_.frost]; g[G_.ssn + 2] = E[E_.bloom]; g[G_.ssn + 3] = E[E_.fruit];
  g[G_.mode] = S.holiday; g[G_.mode + 1] = S.edit; g[G_.mode + 2] = E[E_.shim]; g[G_.mode + 3] = LAKE.y;
  g[G_.grs + 3] = E[E_.ice]; g[G_.mdw + 3] = E[E_.lamps]; g[G_.skyS + 3] = E[E_.cloud];
  g[G_.ext] = E[E_.discS]; g[G_.ext + 1] = E[E_.win]; g[G_.ext + 2] = E[E_.spirit]; g[G_.ext + 3] = 1 / tan(cam.fov / 2);
  for (let k = 0; k < 64; k++) g[G_.pal + k] = E[E_.pal + k];
  GU[G_.misc] = visMask(); GU[G_.misc + 2] = (GU[G_.misc + 2] + 1) >>> 0;
  R.aoU[0] = tan(cam.fov / 2) * R.W / R.H; R.aoU[1] = tan(cam.fov / 2); R.aoU[2] = .1; R.aoU[3] = .55;
  nLights = 0; gridB.fill(255); gridN.fill(0);
  if (typeof animate === 'function') animate(t, dt);
  GU[G_.misc + 1] = nLights;
}

// ---- frame loop, stats and the benchmark
let last = 0, statT = 0, fN = 0, fSum = 0, fMax = 0; const bench = { on: false, t0: 0, n: 0, dt: new Float32Array(20000), gpu: new Float32Array(20000), cpu: new Float32Array(20000), ng: 0, done: null };
function sizeCanvas() {
  let w = +URLQ.get('w') || 0, h = +URLQ.get('h') || 0;
  if (!w || !h) { const d = devicePixelRatio || 1, k = min(1, sqrt(4.4e6 / (innerWidth * d * innerHeight * d))); w = round(innerWidth * d * k); h = round(innerHeight * d * k); }
  w = max(w & ~3, 16); h = max(h & ~3, 16);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  resizeTargets(w, h);
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = min((now - last) / 1000, .1); last = now;
  if (document.hidden) return;
  if (bench.on) { const e = (now - bench.t0) / 1000; if (bench.n < 20000 && e > 0) bench.dt[bench.n++] = dt * 1000; if (e >= TOUR_LEN) endBench(); }
  const c0 = bench.on ? performance.now() : 0;
  update(menu && !touring && !bench.on ? dt * .25 : dt);
  renderFrame(showStats || bench.on);
  if (bench.on && bench.n) bench.cpu[bench.n - 1] = performance.now() - c0;
  if (showStats) { fN++; fSum += dt; fMax = max(fMax, dt); if (now - statT > 500) { stats(); statT = now; fN = 0; fSum = 0; fMax = 0; } }
}
function stats() {
  const mem = performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1) + ' MB heap' : '';
  $('i').textContent = `${(fN / fSum).toFixed(0)} fps  frame ${(fSum / fN * 1000).toFixed(2)} ms (max ${(fMax * 1000).toFixed(1)})\nGPU ${R.gpuMs.toFixed(2)} ms  ${R.W}x${R.H}  ${R.draws} draws  ${(R.tris / 1e6).toFixed(2)}M tris\n${mem}  ${nLights} lights  ${nInst} instances`;
}
function startBench() {
  return new Promise(res => { touring = true; tourT = 0; menu = false; document.body.classList.remove('m'); bench.n = 0; bench.ng = 0; bench.t0 = performance.now() + 500; bench.done = res; bench.on = true; tourT = -.5;
    R.onGpu = ms => { if (bench.on && performance.now() > bench.t0 && bench.ng < 20000) bench.gpu[bench.ng++] = ms; }; });
}
function endBench() {
  bench.on = false; R.onGpu = null;
  const st = (a, n) => { const s = Array.from(a.subarray(0, n)).sort((x, y) => x - y); return n ? { n, avg: +(s.reduce((x, y) => x + y, 0) / n).toFixed(3), p50: +s[n >> 1].toFixed(3), p99: +s[min(n - 1, floor(n * .99))].toFixed(3), max: +s[n - 1].toFixed(3) } : null; };
  const over = Array.from(bench.dt.subarray(0, bench.n)).filter(x => x > 16.7).length, slow = []; let acc = 0;
  for (let i = 0; i < bench.n; i++) { acc += bench.dt[i]; if (bench.dt[i] > 16.7 && slow.length < 12) slow.push({ atSeconds: +(acc / 1000).toFixed(2), frameMs: +bench.dt[i].toFixed(1), scriptMs: +bench.cpu[i].toFixed(2), scriptMsFrameBefore: +bench.cpu[max(i - 1, 0)].toFixed(2) }); }
  const r = { width: R.W, height: R.H, seconds: TOUR_LEN, frame: st(bench.dt, bench.n), gpu: st(bench.gpu, bench.ng), script: st(bench.cpu, bench.n), framesOver16_7ms: over, slowFrames: slow, meshTriangles: R.tris, trianglesDrawn: R.trisDrawn, draws: R.draws, instances: nInst, timestampQuery: hasTS };
  console.log('BENCH ' + JSON.stringify(r)); bench.done(r);
}

function syncUI() {
  document.body.classList.toggle('m', menu); document.body.classList.toggle('e', !!S.edit);
  for (const b of $('ss').children) b.setAttribute('aria-pressed', !S.holiday && +b.dataset.s === S.season);
  $('bn').setAttribute('aria-pressed', !!S.night); $('bh').setAttribute('aria-pressed', !!S.holiday); $('bt').setAttribute('aria-pressed', touring); $('be').setAttribute('aria-pressed', !!S.edit);
  if (typeof audioState === 'function') $('bs').setAttribute('aria-pressed', audioState());
}
const lockPtr = () => { try { const p = canvas.requestPointerLock?.(); if (p && p.catch) p.catch(() => {}); } catch (e) {} };
function closeMenu(lock) { menu = false; syncUI(); if (typeof audioStart === 'function') audioStart(); if (lock && !S.edit && !touring) lockPtr(); }
function openMenu() { menu = true; if (document.pointerLockElement) document.exitPointerLock(); syncUI(); }
function setEdit(on) { S.edit = on ? 1 : 0; if (on) { touring = false; if (document.pointerLockElement) document.exitPointerLock(); } syncUI(); }

async function boot() {
  const cv = $('v');
  try {
    await initGPU(cv);
    $('s').textContent = 'Raising the house…'; await new Promise(r => setTimeout(r));
    buildWorld();
    const maps = buildSiteMaps();
    buildLists(); initScene(maps[0], maps[1]);
  } catch (e) { $('s').textContent = e.message + '. Heritage Grove needs a browser with WebGPU, such as Chrome.'; console.error(e); return; }
  setMode(URLQ.has('season') ? +URLQ.get('season') : 2, URLQ.get('night') === '1', URLQ.get('holiday') === '1', true);
  if (URLQ.has('pose')) setPose(+URLQ.get('pose') - 1);
  sizeCanvas(); addEventListener('resize', sizeCanvas);
  // draw one frame with every pipeline in use, so none is first compiled in the middle of the tour
  R.warm = true; update(0); renderFrame(false); R.warm = false; await device.queue.onSubmittedWorkDone();
  $('s').textContent = ''; $('go').hidden = false; document.body.classList.remove('l');
  $('go').onclick = () => closeMenu(true);
  $('ss').onclick = e => { const s = e.target.dataset.s; if (s !== undefined) { setMode(+s, S.night, 0); syncUI(); } };
  $('bn').onclick = () => { setMode(S.season, !S.night, S.holiday); syncUI(); };
  // Into the world, out of the menu, without capturing the mouse (a click on the view does that): the guided tour, Rearrange,
  // A Christmas Carol, a viewpoint, moving, and a click on the menu's backdrop. Its night, season and sound buttons keep it open.
  const enter = () => { if (menu) closeMenu(false); };
  $('bh').onclick = () => { setMode(S.season, S.night, !S.holiday); syncUI(); enter(); };
  $('bt').onclick = () => { touring = !touring; if (touring) setEdit(0); syncUI(); enter(); };
  $('be').onclick = () => { setEdit(!S.edit); enter(); };
  $('m').addEventListener('click', e => { if (e.target === $('m')) enter(); });
  $('bs').onclick = () => { if (typeof audioToggle === 'function') audioToggle(); syncUI(); };
  addEventListener('keydown', e => {
    if (e.repeat || e.metaKey || e.ctrlKey) return;
    const k = e.keyCode; keys[k] = 1;
    if (k === 27) { menu ? closeMenu(true) : openMenu(); }
    else if (k >= 49 && k <= 54) { setPose(k - 49); enter(); }
    else if (k === 72) { showStats = !showStats; if (!showStats) $('i').textContent = ''; }
    else if (k === 77) { if (typeof audioToggle === 'function') audioToggle(); syncUI(); }
    else if (k === 84) { touring = !touring; if (touring) setEdit(0); syncUI(); enter(); }
    else if (k === 71) { setEdit(!S.edit); enter(); }
    if ([87, 65, 83, 68, 81, 69].includes(k)) { if (touring) { touring = false; syncUI(); } enter(); }
  });
  addEventListener('keyup', e => { keys[e.keyCode] = 0; });
  addEventListener('blur', () => keys.fill(0));
  cv.addEventListener('click', () => { if (!menu && !S.edit && !document.pointerLockElement) { touring = false; syncUI(); lockPtr(); } });
  document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === cv; if (!locked && !menu && !S.edit && !touring && !bench.on) openMenu(); });
  document.addEventListener('mousemove', e => { if (locked) { cam.yaw += e.movementX * .0022; cam.pitch = clamp(cam.pitch - e.movementY * .0022, -1.5, 1.5); } });
  if (typeof initEdit === 'function') initEdit(cv);
  syncUI();
  if (URLQ.has('bench')) startBench();
  else if (URLQ.has('tour')) { touring = true; closeMenu(false); }
  requestAnimationFrame(t => { last = t; frame(t); });
  // for the screenshot and benchmark tool
  window.HG = {
    S, cam, R, setMode, setPose, startBench, BOTS, OBJS,
    shot(o = {}) {
      setMode(o.season ?? (URLQ.has('season') ? +URLQ.get('season') : 2), o.night ?? URLQ.get('night') === '1', o.holiday ?? URLQ.get('holiday') === '1', true);
      if (o.pose) setPose(o.pose - 1);
      if (o.tour !== undefined) { tourCam(o.tour); touring = false; }
      if (o.cam) Object.assign(cam, o.cam);
      if (o.bot !== undefined) { S.time = o.t ?? 31.4; update(0); const b = BOTS[o.bot], d = o.d ?? 2.4, a = o.a ?? 1, p = lookAt(b.x + cos(a) * d, b.y + (o.up ?? .8), b.z + sin(a) * d, b.x, b.y + b.top * b.s * .4, b.z); cam.x = p[0]; cam.y = p[1]; cam.z = p[2]; cam.yaw = p[3]; cam.pitch = p[4]; }
      S.time = o.t ?? (o.pose ? POSE_T[o.pose - 1] : 31.4); menu = false; syncUI(); S.paused = true;
      update(0); renderFrame(false); update(0); renderFrame(false); S.paused = false;
      return canvas.toDataURL(o.type || 'image/png', o.q);
    },
  };
}
boot();
