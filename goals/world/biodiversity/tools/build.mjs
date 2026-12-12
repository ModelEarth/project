// Builds the single self-contained scene.html from src/ (page.html, *.wgsl, *.js) and reports its size.
//   node tools/build.mjs          minified scene.html (index.html shows it with the Goals controls: biodiversity.js)
//   node tools/build.mjs --dev    also writes dev.html, unminified, for readable errors
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(here, '..');
const src = path.join(dir, 'src');
const webroot = path.resolve(dir, '../../../..');
const dev = process.argv.includes('--dev');

function minWgsl(s) {
  return s.replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ').replace(/\s*([{}();,:=])\s*/g, '$1').trim();
}

const files = fs.readdirSync(src).sort();
const wgsl = {};
for (const f of files) if (f.endsWith('.wgsl')) wgsl[f.replace('.wgsl', '')] = fs.readFileSync(path.join(src, f), 'utf8');
const js = files.filter(f => f.endsWith('.js')).map(f => `// ---- ${f}\n` + fs.readFileSync(path.join(src, f), 'utf8')).join('\n');
const page = fs.readFileSync(path.join(src, 'page.html'), 'utf8');

function bundle(minify) {
  const w = {};
  for (const k in wgsl) w[k] = minify ? minWgsl(wgsl[k]) : wgsl[k];
  return `(()=>{"use strict";\nconst WGSL=${JSON.stringify(w)};\n${js}\n})();`;
}

async function esbuild() {
  const require = createRequire(import.meta.url);
  const store = path.join(webroot, 'chat/node_modules/.pnpm');
  const tries = ['esbuild'];
  if (fs.existsSync(store)) for (const d of fs.readdirSync(store).filter(d => /^esbuild@0\.2[5-9]/.test(d)).sort().reverse()) tries.push(path.join(store, d, 'node_modules/esbuild'));
  for (const t of tries) { try { return require(t); } catch { /* next */ } }
  return null;
}

function minHtml(h) {
  return h.replace(/<style>([\s\S]*?)<\/style>/g, (m, c) => '<style>' + c.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{};:,>])\s*/g, '$1').trim() + '</style>')
    .replace(/>\s+</g, '><').replace(/\n\s*/g, '\n');
}

let code = bundle(true);
const eb = await esbuild();
if (eb) code = (await eb.transform(code, { minify: true, target: 'es2022', legalComments: 'none' })).code.trim();
else console.log('esbuild not found: JavaScript left unminified');

const [head, tail] = page.split('/*__JS__*/');
const lic = head.match(/^<!--[\s\S]*?-->\n?/)[0];
const out = lic + minHtml(head.slice(lic.length)) + code + minHtml(tail);
fs.writeFileSync(path.join(dir, 'scene.html'), out);
if (dev) fs.writeFileSync(path.join(dir, 'dev.html'), head + bundle(false) + tail);

const kb = n => (n / 1024).toFixed(1) + ' KB';
const raw = Buffer.byteLength(head + bundle(false) + tail), min = Buffer.byteLength(out), gz = zlib.gzipSync(out, { level: 9 }).length;
console.log(`source ${kb(raw)} | minified ${kb(min)} | minified + gzip ${kb(gz)}`);
fs.writeFileSync(path.join(dir, 'report/size.json'), JSON.stringify({ sourceBytes: raw, minifiedBytes: min, gzipBytes: gz }, null, 1) + '\n');
