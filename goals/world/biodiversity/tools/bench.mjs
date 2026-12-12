// Renders Heritage Grove in Chrome and saves pictures, or runs its benchmark.
//   node tools/bench.mjs --shots                 six viewpoints at 2560x1440 into report/
//   node tools/bench.mjs --strip                 a contact sheet of the 60 s guided tour
//   node tools/bench.mjs --sheet                 the six viewpoints on one small sheet
//   node tools/bench.mjs --bench --headed        GPU and frame times over the tour, into report/perf.json
//   node tools/bench.mjs --alloc --headed        JavaScript heap growth and collections over the tour
//   node tools/bench.mjs --controls --headed     presses every advertised control and checks its effect
//   node tools/bench.mjs --one "pose=3,night=1"  a single picture (also season=, holiday=, tour=, t=, name=, cam=x/y/z/yaw/pitch)
// Options: --page dev.html, --w 2560 --h 1440, --season 0..3, --night, --holiday, --out report
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), dir = path.resolve(here, '..'), webroot = path.resolve(dir, '../../../..');
const A = process.argv.slice(2), has = k => A.includes('--' + k), val = (k, d) => { const i = A.indexOf('--' + k); return i >= 0 ? A[i + 1] : d; };
const require = createRequire(import.meta.url);
function loadPlaywright() {
  const store = path.join(webroot, 'chat/node_modules/.pnpm');
  const tries = ['playwright-core', 'playwright'];
  if (fs.existsSync(store)) for (const d of fs.readdirSync(store).filter(d => /^playwright-core@/.test(d))) tries.push(path.join(store, d, 'node_modules/playwright-core'));
  for (const t of tries) { try { return require(t); } catch { /* next */ } }
  throw Error('playwright-core not found');
}
const pw = loadPlaywright();
const page_ = val('page', 'scene.html'), W = +val('w', 2560), H = +val('h', 1440), out = path.resolve(dir, val('out', 'report')), out_ = out;
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png' };
const server = http.createServer((q, s) => {
  const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(fs.readFileSync(f));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/${page_}`;
const headed = has('headed');
const browser = await pw.chromium.launch({ channel: 'chrome', headless: !headed, args: ['--enable-unsafe-webgpu', '--enable-features=WebGPU', '--use-angle=metal', '--enable-dawn-features=allow_unsafe_apis', '--disable-dawn-features=timestamp_quantization', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--window-size=${headed ? '1600,960' : '1280,720'}`] });
const ctx = await browser.newContext({ viewport: headed ? null : { width: 1280, height: 720 }, deviceScaleFactor: headed ? undefined : 1 });
const page = await ctx.newPage();
let errors = 0;
page.on('console', m => { const t = m.text(); if (m.type() === 'error' || /^(BENCH|WGSL|GPU)/.test(t)) { if (m.type() === 'error') errors++; if (!/^BENCH/.test(t)) console.log('[page] ' + t.slice(0, 600)); } });
page.on('pageerror', e => { errors++; console.log('[page error] ' + String(e.stack || e).slice(0, 800)); });
const mode = `season=${val('season', 2)}${has('night') ? '&night=1' : ''}${has('holiday') ? '&holiday=1' : ''}`;
async function open(extra = '') {
  await page.goto(`${base}?w=${W}&h=${H}&${mode}${extra}`);
  await page.waitForFunction(() => window.HG || /WebGPU|needs/.test(document.getElementById('s').textContent), null, { timeout: 60000 });
  if (!(await page.evaluate(() => !!window.HG))) throw Error('page did not start: ' + await page.evaluate(() => document.getElementById('s').textContent));
}
const save = (name, dataUrl) => { const f = path.join(out, name); fs.writeFileSync(f, Buffer.from(dataUrl.split(',')[1], 'base64')); return f; };
const t0 = Date.now();
try {
  if (has('shots')) {
    await open();
    for (let i = 1; i <= 6; i++) console.log(save(`${val('prefix', 'pose')}-${i}.png`, await page.evaluate(i => HG.shot({ pose: i }), i)));
  }
  if (has('sheet')) { // the six viewpoints on one small sheet, for a quick look
    await open();
    const url = await page.evaluate(async () => {
      const cw = 960, ch = 540, c = document.createElement('canvas'); c.width = cw * 2; c.height = ch * 3; const g = c.getContext('2d');
      for (let i = 0; i < 6; i++) { const im = new Image(); im.src = HG.shot({ pose: i + 1 }); await im.decode(); g.drawImage(im, (i % 2) * cw, Math.floor(i / 2) * ch, cw, ch); }
      return c.toDataURL('image/jpeg', .9);
    });
    console.log(save(val('prefix', 'sheet') + '.jpg', url));
  }
  if (has('bots')) { // which bots each viewpoint has in frame over time: finds a moment worth photographing
    await open();
    const r = await page.evaluate(() => { const out = [];
      for (let p = 1; p <= 6; p++) { const rows = [];
        for (let t = 0; t < 150; t += 1.5) { HG.shot({ pose: p, t, type: 'image/jpeg', q: .1 }); const c = HG.cam, fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw); let s = '', sc = 0;
          HG.BOTS.forEach((b, i) => { const dx = b.x - c.x, dz = b.z - c.z, d = Math.hypot(dx, dz), a = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz) * 57.3; if (d < 26 && d > 1.5 && Math.abs(a) < 36) { s += ` ${i}@${d.toFixed(0)}m/${a.toFixed(0)}`; sc += (b.top > .3 ? 3 : .5) * (d < 14 ? 2 : 1); } });
          rows.push([sc, t, s]); }
        rows.sort((a, b) => b[0] - a[0]); out.push(`pose ${p}: ` + rows.slice(0, 4).map(r => `t=${r[1]} [${r[2].trim()}]`).join(' | ')); }
      return out; });
    console.log(r.join('\n'));
  }
  if (has('one')) {
    await open();
    const grid = [];
    for (const spec of A.filter((a, i) => A[i - 1] === '--one')) {
      const o = {}; let name = 'one';
      for (const kv of spec.split(',')) { const [k, v] = kv.split('='); if (k === 'name') name = v; else if (k === 'cam') { const c = v.split('/').map(Number); o.cam = { x: c[0], y: c[1], z: c[2], yaw: c[3], pitch: c[4] }; } else o[k] = +v; }
      if (has('grid')) { o.type = 'image/jpeg'; o.q = .92; grid.push(await page.evaluate(o => HG.shot(o), o)); }
      else console.log(save(name + '.png', await page.evaluate(o => HG.shot(o), o)));
    }
    if (grid.length) { // --grid name: all the --one pictures on a single sheet, two across
      const url = await page.evaluate(async urls => { const cw = 960, ch = 540, c = document.createElement('canvas'); c.width = cw * 2; c.height = ch * Math.ceil(urls.length / 2); const g = c.getContext('2d');
        for (let i = 0; i < urls.length; i++) { const im = new Image(); im.src = urls[i]; await im.decode(); g.drawImage(im, (i % 2) * cw, Math.floor(i / 2) * ch, cw, ch); }
        return c.toDataURL('image/jpeg', .9); }, grid);
      console.log(save(val('grid') + '.jpg', url));
    }
  }
  if (has('strip')) {
    await open();
    const n = +val('frames', 16), cols = 4;
    const url = await page.evaluate(async ({ n, cols }) => {
      const cw = 640, ch = 360, c = document.createElement('canvas'); c.width = cw * cols; c.height = ch * Math.ceil(n / cols); const g = c.getContext('2d');
      for (let i = 0; i < n; i++) {
        const im = new Image(); im.src = HG.shot({ tour: i / n * 60, t: 20 + i / n * 60 }); await im.decode();
        g.drawImage(im, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch);
        g.fillStyle = '#000a'; g.fillRect((i % cols) * cw, Math.floor(i / cols) * ch, 64, 22); g.fillStyle = '#fff'; g.font = '14px monospace'; g.fillText((i / n * 60).toFixed(1) + ' s', (i % cols) * cw + 6, Math.floor(i / cols) * ch + 16);
      }
      return c.toDataURL('image/png');
    }, { n, cols });
    console.log(save(val('prefix', 'tour') + '-strip.png', url));
  }
  if (has('controls')) { // presses every advertised control and checks what it did; needs --headed for pointer lock
    await open();
    const out = {}, wait = ms => page.waitForTimeout(ms);
    const st = () => page.evaluate(() => ({ x: HG.cam.x, y: HG.cam.y, z: HG.cam.z, yaw: HG.cam.yaw, pitch: HG.cam.pitch, menu: document.body.classList.contains('m'), edit: HG.S.edit, locked: !!document.pointerLockElement,
      stats: document.getElementById('i').textContent.length, sound: document.getElementById('bs').getAttribute('aria-pressed'), tour: document.getElementById('bt').getAttribute('aria-pressed') }));
    const hold = async (k, ms = 500) => { const a = await st(); await page.keyboard.down(k); await wait(ms); await page.keyboard.up(k); await wait(350); const b = await st();
      const fx = Math.sin(a.yaw), fz = -Math.cos(a.yaw), dx = b.x - a.x, dz = b.z - a.z; return { fwd: dx * fx + dz * fz, right: dx * -fz + dz * fx, up: b.y - a.y }; };
    const s0 = await st(); out['menu shown at start'] = s0.menu;
    await page.bringToFront(); await page.evaluate(() => { document.addEventListener('pointerlockerror', () => { window.__ple = (window.__ple || 0) + 1; }); });
    await page.click('#go'); await wait(600); let s = await st();
    out['Enter the grounds closes the menu'] = !s.menu; out['sound starts'] = s.sound === 'true';
    if (!s.locked) { out.note = 'no pointer lock from the button; clicking the view'; await page.mouse.click(500, 400); await wait(600); s = await st(); }
    if (!s.locked) out.pointerLockErrors = await page.evaluate(async () => { let m = ''; try { await document.getElementById('v').requestPointerLock(); } catch (e) { m = String(e); } return { events: window.__ple || 0, focused: document.hasFocus(), direct: m }; });
    out['pointer captured for mouse look'] = s.locked;
    await page.keyboard.press('1'); await wait(100);
    const w = await hold('w'), sb = await hold('s'), a = await hold('a'), d = await hold('d'), e = await hold('e'), q = await hold('q');
    out['W moves forward'] = w.fwd > .5 && Math.abs(w.right) < .2; out['S moves back'] = sb.fwd < -.5; out['A moves left'] = a.right < -.5; out['D moves right'] = d.right > .5; out['E moves up'] = e.up > .5; out['Q moves down'] = q.up < -.5;
    await page.keyboard.down('Shift'); const wf = await hold('w'); await page.keyboard.up('Shift'); out['Shift moves faster'] = wf.fwd > w.fwd * 1.8; out.speeds = { walk: +w.fwd.toFixed(2), fast: +wf.fwd.toFixed(2) };
    let m0 = await st(); await page.mouse.move(400, 300); await page.mouse.move(520, 260, { steps: 6 }); await wait(100); let m1 = await st();
    out['mouse look turns the view'] = Math.abs(m1.yaw - m0.yaw) > .05 && Math.abs(m1.pitch - m0.pitch) > .02;
    const seen = []; for (let i = 1; i <= 6; i++) { await page.keyboard.press(String(i)); await wait(80); const c = await st(); seen.push([c.x, c.y, c.z].map(v => v.toFixed(1)).join(',')); }
    out['1-6 jump to six different viewpoints'] = new Set(seen).size === 6;
    await page.keyboard.press('h'); await wait(900); s = await st(); out['H shows stats'] = s.stats > 0; await page.keyboard.press('h'); await wait(200); s = await st(); out['H hides stats'] = s.stats === 0;
    await page.keyboard.press('m'); await wait(150); s = await st(); out['M mutes'] = s.sound === 'false'; await page.keyboard.press('m'); await wait(150); s = await st(); out['M unmutes'] = s.sound === 'true';
    await page.keyboard.press('Escape'); await wait(400); s = await st(); out['Esc opens the menu and frees the pointer'] = s.menu && !s.locked;
    await page.click('#ss [data-s="3"]'); await wait(200); out['menu: season button sets winter'] = await page.evaluate(() => HG.S.season === 3);
    await page.click('#bn'); await wait(100); out['menu: night button'] = await page.evaluate(() => HG.S.night === 1);
    await page.click('#bn'); await page.click('#ss [data-s="2"]'); await wait(100); out['menu: season and night keep the menu open'] = (await st()).menu; // back to an autumn day
    await page.click('#bh'); await wait(400); s = await st(); out['menu: Christmas Carol button, and back into the grounds'] = await page.evaluate(() => HG.S.holiday === 1) && !s.menu;
    await page.keyboard.press('Escape'); await wait(400); await page.click('#bh'); await wait(400); // off again, from the menu
    await page.keyboard.press('Escape'); await wait(400); await page.keyboard.press('Escape'); await wait(400); s = await st(); out['Esc closes the menu again'] = !s.menu && await page.evaluate(() => HG.S.holiday === 0);
    await page.keyboard.press('t'); await wait(900); const t0 = await st(); await wait(600); const t1 = await st(); out['T starts the guided tour'] = t1.tour === 'true' && Math.hypot(t1.x - t0.x, t1.z - t0.z) > .3;
    await page.keyboard.press('g'); await wait(200); s = await st(); out['G enters rearrange (tour stops, pointer free)'] = s.edit === 1 && !s.locked && s.tour === 'false';
    await page.keyboard.press('3'); await wait(300);
    const vp = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
    const pick = await page.evaluate(({ w, h }) => { const c = HG.cam, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), sp = Math.sin(c.pitch), cp = Math.cos(c.pitch), t = Math.tan(c.fov / 2); let best = null;
      HG.OBJS.forEach((o, i) => { if (o.kind !== 'pedestal') return; const dx = o.x - c.x, dy = o.y + o.top * o.s * .5 - c.y, dz = o.z - c.z, zv = dx * sy * cp + dy * sp - dz * cy * cp, xv = dx * cy + dz * sy, yv = -dx * sy * sp + dy * cp + dz * cy * sp;
        const nx = xv / (zv * t * w / h), ny = yv / (zv * t); if (zv > 2 && zv < 14 && Math.abs(nx) < .7 && Math.abs(ny) < .7 && (!best || zv < best.zv)) best = { i, zv, px: (nx + 1) / 2 * w, py: (1 - ny) / 2 * h }; });
      return best; }, vp);
    const ob = () => page.evaluate(i => { const o = HG.OBJS[i]; return { x: o.x, z: o.z, s: HG.OBJS.reduce((a, q) => a + q.s, 0) }; }, pick.i);
    const o0 = await ob(); await page.mouse.move(pick.px, pick.py); await wait(150); await page.mouse.wheel(0, -400); await wait(250); const o1 = await ob();
    out['rearrange: wheel resizes the thing under the pointer'] = Math.abs(o1.s - o0.s) > .02;
    await page.mouse.down(); await page.mouse.move(pick.px + 90, pick.py + 10, { steps: 8 }); await page.mouse.up(); await wait(200); const o2 = await ob();
    out['rearrange: drag moves it'] = Math.hypot(o2.x - o1.x, o2.z - o1.z) > .2; out.moved = { from: [o1.x, o1.z].map(v => +v.toFixed(2)), to: [o2.x, o2.z].map(v => +v.toFixed(2)), size: [+o0.s.toFixed(2), +o1.s.toFixed(2)] };
    await page.keyboard.press('g'); await wait(150); s = await st(); out['G leaves rearrange'] = s.edit === 0;
    const fails = Object.entries(out).filter(([, v]) => v === false).map(([k]) => k);
    fs.writeFileSync(path.join(out_, 'controls.json'), JSON.stringify({ when: new Date().toISOString(), headed, passed: fails.length === 0, failed: fails, checks: out }, null, 1) + '\n');
    console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAILED: ' + fails.join('; ') : 'all controls pass'); if (fails.length) errors++;
  }
  if (has('bench')) {
    await open();
    const info = await page.evaluate(async () => { const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); return { adapter: (a.info.vendor + ' ' + a.info.architecture + ' ' + (a.info.description || a.info.device || '')).trim(), ua: navigator.userAgent, screenHz: await new Promise(r => { let n = 0, t0 = 0; const f = t => { if (!n) t0 = t; if (++n > 60) r(Math.round(60000 / (t - t0))); else requestAnimationFrame(f); }; requestAnimationFrame(f); }) }; });
    await page.evaluate(() => new Promise(r => setTimeout(r, 1500)));
    const r = await page.evaluate(() => HG.startBench());
    const rep = { when: new Date().toISOString(), headed, ...info, ...r };
    fs.writeFileSync(path.join(out, 'perf.json'), JSON.stringify(rep, null, 1) + '\n'); console.log(JSON.stringify(rep, null, 1));
  }
  if (has('alloc')) {
    await open('&tour=1');
    const cdp = await ctx.newCDPSession(page);
    await page.evaluate(() => new Promise(r => setTimeout(r, 3000)));
    await cdp.send('HeapProfiler.collectGarbage');
    const s = []; const secs = +val('secs', 60);
    // where the allocations come from: V8's sampling profiler, counting what the collector has already freed too
    // the collector's own record of each run: when, how long, and how much it freed
    await browser.startTracing(page, { categories: ['v8', 'devtools.timeline'] });
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 2048, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    for (let i = 0; i <= secs; i++) { s.push((await cdp.send('Runtime.getHeapUsage')).usedSize); await new Promise(r => setTimeout(r, 1000)); }
    const prof = (await cdp.send('HeapProfiler.stopSampling')).profile, by = {}; let total = 0;
    const ev = JSON.parse((await browser.stopTracing()).toString()).traceEvents.filter(e => (e.name === 'MinorGC' || e.name === 'MajorGC') && e.ph === 'X');
    const gcOf = n => { const l = ev.filter(e => e.name === n), d = l.map(e => e.dur / 1000); return { runs: l.length, totalMs: +d.reduce((a, b) => a + b, 0).toFixed(2), longestMs: +(d.length ? Math.max(...d) : 0).toFixed(2), freedKBperSecond: +(l.reduce((a, e) => a + Math.max(0, (e.args?.usedHeapSizeBefore || 0) - (e.args?.usedHeapSizeAfter || 0)), 0) / secs / 1024).toFixed(1) }; };
    const gc = { minor: gcOf('MinorGC'), major: gcOf('MajorGC') };
    (function walk(n) { if (n.selfSize) { const f = n.callFrame, k = (f.functionName || '(anonymous)') + (f.url ? ' line ' + (f.lineNumber + 1) : ' (browser)'); by[k] = (by[k] || 0) + n.selfSize; total += n.selfSize; } (n.children || []).forEach(walk); })(prof.head);
    const sites = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([site, b]) => ({ site, share: +(b / total).toFixed(3) })); // (the profiler ranks the sites; the rate comes from the heap's own size above)
    const mb = v => +(v / 1048576).toFixed(2), rep = { seconds: secs, heapStartMB: mb(s[0]), heapEndMB: mb(s[secs]), heapMinMB: mb(Math.min(...s)), heapMaxMB: mb(Math.max(...s)), gc, sites, samplesMB: s.map(mb) };
    fs.writeFileSync(path.join(out, 'alloc.json'), JSON.stringify(rep, null, 1) + '\n'); console.log(JSON.stringify(rep));
  }
} catch (e) { console.log('FAILED: ' + e.message); errors++; }
console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s, ${errors} error(s)`);
await browser.close(); server.close();
process.exit(errors ? 1 : 0);
