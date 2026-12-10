// bridge.mjs: connects the Scene & Asset Builder page to the Claude Code CLI on this computer.
// Usage: put this file next to index.html, run "node bridge.mjs", then open http://localhost:8787
// Needs Node 18+ and Claude Code CLI ("claude") installed and signed in.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const BUILDS = path.join(HERE, 'builds');
const CLAUDE = process.env.CLAUDE_BIN || 'claude';
const WIN = process.platform === 'win32';
const ALLOWED = new Set(['http://localhost:' + PORT, 'http://127.0.0.1:' + PORT]);
const MODES = new Set(['acceptEdits', 'plan', 'default']);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8' };

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function run(args, opts) {
  const a = WIN ? args.map(x => (/[\s"]/.test(x) ? '"' + x.replace(/"/g, '') + '"' : x)) : args;
  return spawn(CLAUDE, a, { ...opts, shell: WIN });
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost:' + PORT);
    const p = decodeURIComponent(url.pathname);

    if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
      return send(res, 200, await readFile(path.join(HERE, 'index.html')), TYPES['.html']);
    }
    if (req.method === 'GET' && p.startsWith('/builds/')) {
      const file = path.resolve(HERE, '.' + p);
      if (!file.startsWith(BUILDS + path.sep)) return send(res, 403, { error: 'forbidden' });
      const f = p.endsWith('/') ? path.join(file, 'index.html') : file;
      try { return send(res, 200, await readFile(f), TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream'); }
      catch { return send(res, 404, { error: 'not found' }); }
    }
    if (p.startsWith('/api/')) {
      // Only this page may call the API: same origin plus a custom header (forces a CORS preflight we never approve).
      const origin = req.headers.origin;
      if (origin && !ALLOWED.has(origin)) return send(res, 403, { error: 'origin not allowed' });
      if (req.headers['x-scene-builder'] !== '1') return send(res, 403, { error: 'missing header' });
    }
    if (req.method === 'GET' && p === '/api/health') {
      let out = '';
      const c = run(['--version'], {});
      c.stdout.on('data', d => (out += d));
      c.on('error', () => { if (!res.headersSent) send(res, 200, { ok: true, claude: null }); });
      c.on('close', code => { if (!res.headersSent) send(res, 200, { ok: true, claude: code === 0 ? out.trim() : null }); });
      return;
    }
    if (req.method === 'POST' && p === '/api/build') {
      let body = '';
      for await (const chunk of req) { body += chunk; if (body.length > 2e6) return send(res, 413, { error: 'too large' }); }
      let job;
      try { job = JSON.parse(body); } catch { return send(res, 400, { error: 'bad json' }); }
      const name = String(job.folder || 'scene').replace(/[^a-z0-9_-]/gi, '-').slice(0, 60) || 'scene';
      const dir = path.join(BUILDS, name);
      await mkdir(dir, { recursive: true });
      const prompt = String(job.prompt || '');
      await writeFile(path.join(dir, 'prompt.md'), prompt);
      await writeFile(path.join(dir, 'config.json'), JSON.stringify(job.config || {}, null, 2));
      const args = ['-p', 'Build what prompt.md describes, in this folder. The same text is on stdin and the form settings are in config.json.',
        '--permission-mode', MODES.has(job.permissionMode) ? job.permissionMode : 'acceptEdits'];
      if (/^[a-z0-9.-]+$/i.test(job.model || '')) args.push('--model', job.model);
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Build-Path': '/builds/' + name + '/' });
      res.write('[bridge] folder: ' + dir + '\n[bridge] claude ' + args.join(' ') + '\n\n');
      const child = run(args, { cwd: dir });
      child.stdin.on('error', () => {});
      child.stdin.end(prompt);
      child.stdout.on('data', d => res.write(d));
      child.stderr.on('data', d => res.write(d));
      child.on('error', e => { if (!res.writableEnded) res.end('\n[bridge] could not start Claude Code: ' + e.message + '\n'); });
      child.on('close', code => { if (!res.writableEnded) res.end('\n[bridge] Claude Code finished with code ' + code + '\n'); });
      res.on('close', () => { if (child.exitCode === null) child.kill(); });
      return;
    }
    send(res, 404, { error: 'not found' });
  } catch (e) {
    if (!res.headersSent) send(res, 500, { error: String(e && e.message || e) });
  }
}).listen(PORT, '127.0.0.1', () => console.log('Scene & Asset Builder: http://localhost:' + PORT));
