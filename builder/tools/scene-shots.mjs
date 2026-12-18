// Screenshots of scenes, from the paths or URLs pasted into the builder page (Scene screenshots, beside Generate),
// or from a terminal:
//   node builder/tools/scene-shots.mjs <path or URL>... [--out <folder>] [--w 1600] [--h 900] [--wait 8] [--json]
// A path is served from the webroot by a small server on this computer, so a scene's root paths (/localsite/...,
// /project/goals/world/scene-nav.js) work: /project/goals/world/water/, scenes/water/carlsbad-desalination-plant/, or
// just a scene's folder name, such as carlsbad-desalination-plant, found in scenes/<topic>. A URL (http or https)
// opens as it is.
// Each page gets one PNG, named from its path, in --out (default builder/screenshots/<date and time>), taken
// --wait seconds after it loads. With --json the result is printed as JSON: { out, shots: [{ input, url, file, errors }] }.
// Uses Google Chrome (or the browser in CHROME) through playwright-core: run npm install in builder/tools once.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUILDER = path.resolve(HERE, '..');
const ROOT = path.resolve(BUILDER, '../..'); // the webroot: builder is project/builder
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.wasm': 'application/wasm', '.csv': 'text/csv', '.md': 'text/markdown; charset=utf-8',
  '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream' };

const args = process.argv.slice(2), flags = {}, inputs = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--json') flags.json = true;
  else if (args[i].startsWith('--')) flags[args[i].slice(2)] = args[++i];
  else inputs.push(args[i]);
}
const opt = (k, d) => flags[k] ?? d;
const W = Number(opt('w', 1600)) || 1600, H = Number(opt('h', 900)) || 900, WAIT = Math.min(120, Math.max(0, Number(opt('wait', 8))));
const stamp = new Date().toISOString().slice(0, 19).replace('T', '-').replace(/:/g, '');
const OUT = path.resolve(opt('out', path.join(BUILDER, 'screenshots', stamp)));
const asJson = !!flags.json;

if (!inputs.length) {
  console.error('Give one or more scene paths or URLs, for example: node builder/tools/scene-shots.mjs /project/goals/world/water/');
  process.exit(1);
}
let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright-core')); }
catch { console.error('playwright-core is missing: run npm install in builder/tools'); process.exit(1); }

// A path as pasted: a site path from the webroot, or a scene's folder in scenes/<topic> (not the archive).
// Returns the path to open, or null.
function sitePath(input) {
  let p = input.trim().replace(/^\.?\/+/, '').split(/[?#]/)[0];
  const rest = input.trim().slice(input.trim().split(/[?#]/)[0].length);
  const scenes = path.join(ROOT, 'scenes'), bases = [[ROOT, '']];
  try { for (const d of fs.readdirSync(scenes, { withFileTypes: true })) if (d.isDirectory() && d.name !== 'archive') bases.push([path.join(scenes, d.name), 'scenes/' + d.name + '/']); } catch {}
  for (const [base, prefix] of bases) {
    const f = path.resolve(base, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) continue;
    let web = '/' + prefix + p;
    if (fs.statSync(f).isDirectory() && !web.endsWith('/')) web += '/';
    return web.replace(/\/{2,}/g, '/') + rest;
  }
  return null;
}

// The webroot, served on a free port on this computer only.
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.resolve(ROOT, '.' + p);
  if (f !== ROOT && !f.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
  try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch {}
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port;

fs.mkdirSync(OUT, { recursive: true });
const launch = { headless: true, args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--enable-features=Vulkan', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] };
const mac = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (process.env.CHROME) launch.executablePath = process.env.CHROME;
else if (fs.existsSync(mac)) launch.executablePath = mac;
else launch.channel = 'chrome';
const browser = await chromium.launch(launch);

const used = new Set(), shots = [];
for (const input of inputs) {
  const shot = { input, url: null, file: null, errors: [] };
  shots.push(shot);
  const isUrl = /^https?:\/\//i.test(input.trim());
  const web = isUrl ? null : sitePath(input);
  if (!isUrl && !web) { shot.errors.push('not found in the webroot or in builder'); continue; }
  shot.url = isUrl ? input.trim() : origin + web;
  // The file name comes from the path: project/goals/world/water/ -> goals-world-water.png
  const from = isUrl ? new URL(input.trim()).hostname + new URL(input.trim()).pathname : web;
  let name = from.replace(/^\/?project\//, '').replace(/index\.html?$/, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'page';
  for (let n = 2, b = name; used.has(name); n++) name = b + '-' + n;
  used.add(name);
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', e => shot.errors.push('page error: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') shot.errors.push('console: ' + m.text()); });
  try {
    await page.goto(shot.url, { waitUntil: 'load', timeout: 60000 });
    await page.waitForTimeout(WAIT * 1000);
    shot.file = path.join(OUT, name + '.png');
    await page.screenshot({ path: shot.file });
  } catch (e) { shot.errors.push(String(e.message || e).split('\n')[0]); }
  await page.close();
  shot.errors = shot.errors.slice(0, 8);
  if (!asJson) console.log((shot.file ? 'saved ' + path.relative(process.cwd(), shot.file) : 'failed ' + input) + (shot.errors.length ? '\n  ' + shot.errors.join('\n  ') : ''));
}
await browser.close();
server.close();
if (asJson) console.log(JSON.stringify({ out: OUT, shots }));
