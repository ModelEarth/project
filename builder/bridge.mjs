// bridge.mjs: connects the DreamStudio page to the Claude Code CLI on this computer.
// Usage: put this file next to index.html (in your "builder" folder) and run "node bridge.mjs".
// Then open http://localhost:8787, or open the page from your own local site (http://localhost/...,
// http://anything.localhost/...) with the page's Bridge address set to http://localhost:8787.
// Needs Node 18+ and Claude Code CLI ("claude") installed and signed in.
//
// Settings (optional environment variables):
//   OUT_DIR        the scenes folder builds are written to, as <topic>/<name>, with earlier builds in archive/.
//                  Default: the webroot's scenes folder (../../scenes from project/builder), otherwise ./scenes
//   WORLD_DIR      other scenes Claude Code may read and reuse. Default: ../goals/world
//   SCENES_REPO    where the scenes folder comes from when it or a scene isn't here. Default: https://github.com/ModelEarth/scenes.git
//   ALLOWED_TOOLS  commands a build may run without asking, separated by commas. Default: node, npx and npm
//   MOVIES_DIR     where a build goes when its folder is movies/<name> (the page's "buzz/movies" output): a movie in
//                  first production. Default: the webroot's buzz/movies (../../buzz/movies from project/builder), otherwise ./movies
//   PORT           default 8787
//   AGENT          the coding agent builds run: claude (Claude Code, the default) or codex (Codex CLI)
//   AGENT_BIN      path to that agent's command. Default: CLAUDE_BIN for claude, then the agent's own name
//   CLAUDE_BIN     path to the claude command, when AGENT_BIN isn't given. Default: claude
//
// buzz/generate/bridge-routes.mjs, when it's in the webroot, adds the Movies page's routes (/api/movies, /api/movie/*).
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, mkdir, writeFile, stat, readdir, rename, copyFile } from 'node:fs/promises';
import { existsSync, createWriteStream, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const IN_WEBROOT = path.basename(HERE) === 'builder', WEBROOT = path.join(HERE, '..', '..');
const OUT = path.resolve(process.env.OUT_DIR || (IN_WEBROOT ? path.join(WEBROOT, 'scenes') : path.join(HERE, 'scenes')));
const MOVIES = path.resolve(process.env.MOVIES_DIR || (IN_WEBROOT ? path.join(WEBROOT, 'buzz', 'movies') : path.join(HERE, 'movies')));
const ARCHIVE = path.join(OUT, 'archive');
const SHOTS = path.join(HERE, 'screenshots');
const SCENES_REPO = process.env.SCENES_REPO || 'https://github.com/ModelEarth/scenes.git';
const WORLD = path.resolve(process.env.WORLD_DIR || path.join(HERE, '..', 'goals', 'world'));
const CONFIG = path.join(HERE, 'config');
const TOOLS = (process.env.ALLOWED_TOOLS || 'Bash(node *),Bash(npx *),Bash(npm *)').split(',').map(s => s.trim()).filter(Boolean);
const AGENT = /^codex$/i.test(process.env.AGENT || '') ? 'codex' : 'claude';
const AGENT_BIN = process.env.AGENT_BIN || (AGENT === 'claude' && process.env.CLAUDE_BIN) || AGENT;
const AGENT_NAME = { claude: 'Claude Code', codex: 'Codex' }[AGENT];
const WIN = process.platform === 'win32';
const MAX_BODY = 10 * 1024 * 1024;
const MODES = new Set(['acceptEdits', 'plan']);
// Only local names: localhost, anything.localhost, 127.0.0.1 and [::1], on any port.
const LOCAL = /^(localhost|([a-z0-9-]+\.)+localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
const originOk = o => { try { const u = new URL(o); return /^https?:$/.test(u.protocol) && LOCAL.test(u.host); } catch { return false; } };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.log': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const jobs = new Map(); // folder name -> { child, log, listeners, done }

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function run(args, opts) {
  const a = WIN ? args.map(x => (/[\s"()*]/.test(x) ? '"' + x.replace(/"/g, '') + '"' : x)) : args;
  return spawn(AGENT_BIN, a, { ...opts, shell: WIN });
}
function stopJob(job) {
  if (!job || job.done || !job.child.pid) return;
  if (WIN) spawn('taskkill', ['/pid', String(job.child.pid), '/T', '/F']); // also stops what Claude Code started
  else job.child.kill('SIGTERM');
}

// Turn Claude Code's stream-json events into short readable lines.
const firstLine = c => (Array.isArray(c) ? c.map(x => x.text || '').join(' ') : String(c ?? '')).trim().split('\n')[0].slice(0, 160);
function hint(i = {}) {
  if (i.command) return ': ' + String(i.command).slice(0, 140);
  if (i.file_path) return ': ' + path.basename(String(i.file_path));
  if (i.description) return ': ' + String(i.description).slice(0, 100);
  if (i.pattern) return ': ' + String(i.pattern).slice(0, 80);
  return '';
}
// The cost Claude Code reports is priced at API rates. It is only charged when the run used an API key:
// on a subscription (apiKeySource "none" in the init event) it counts toward the plan's usage limits instead.
function costText(usd, keySource) {
  const amt = '$' + usd.toFixed(2);
  if (keySource === 'none') return ` · API-equivalent ${amt} (not billed on a subscription)`;
  if (keySource) return ` · ${amt} billed to the API key`;
  return ` · API-equivalent ${amt}`;
}
function fmt(ev, run = {}) {
  if (AGENT === 'codex') return fmtCodex(ev, run);
  if (ev.type === 'system' && ev.subtype === 'init') { run.keySource = ev.apiKeySource; return `[claude] started${ev.model ? ' · ' + ev.model : ''}\n`; }
  if (ev.type === 'assistant') return (ev.message?.content || []).map(c => c.type === 'text' && c.text.trim() ? c.text.trim() + '\n' : c.type === 'tool_use' ? `→ ${c.name}${hint(c.input)}\n` : '').join('');
  if (ev.type === 'user') return (ev.message?.content || []).filter(c => c.type === 'tool_result' && c.is_error).map(c => `  ✗ ${firstLine(c.content)}\n`).join('');
  if (ev.type === 'result') {
    const min = ev.duration_ms ? ` in ${Math.max(1, Math.round(ev.duration_ms / 60000))} min` : '';
    const cost = typeof ev.total_cost_usd === 'number' ? costText(ev.total_cost_usd, run.keySource) : '';
    return `\n[claude] ${ev.subtype === 'success' ? 'done' : ev.subtype}${min}${cost}\n`;
  }
  return '';
}

// Codex's exec --json events: thread.started, item.started/item.completed (agent_message, command_execution, file_change,
// reasoning), turn.completed and turn.failed.
function fmtCodex(ev) {
  if (ev.type === 'thread.started') return '[codex] started\n';
  const it = ev.item || {};
  if (ev.type === 'item.completed' && it.type === 'agent_message' && String(it.text || '').trim()) return String(it.text).trim() + '\n';
  if (ev.type === 'item.started' && it.type === 'command_execution') return `→ Bash: ${String(it.command || '').slice(0, 140)}\n`;
  if (ev.type === 'item.completed' && it.type === 'file_change') return (it.changes || []).map(c => `→ ${c.kind === 'add' ? 'Write' : 'Edit'}: ${path.basename(String(c.path || ''))}\n`).join('');
  if (ev.type === 'turn.completed') return '\n[codex] done\n';
  if (ev.type === 'turn.failed' || ev.type === 'error') return `\n[codex] ${firstLine(ev.error?.message || ev.message || 'failed')}\n`;
  return '';
}
// The agent's command line. prompt: the instruction; session/resume: a follow-up, which resumes that session (or the
// folder's last one); dirs: other folders it may read. Claude Code gets prompt.md's text on stdin as well.
function agentArgs({ prompt, followUp, job, dirs }) {
  if (AGENT === 'codex') {
    const a = ['exec', '--json', '--skip-git-repo-check', job.permissionMode === 'plan' ? '--sandbox=read-only' : '--full-auto'];
    if (/^[a-z0-9.-]+$/i.test(job.model || '') && !/^(opus|sonnet|haiku|fable)/i.test(job.model)) a.push('-m', job.model);
    for (const d of dirs) a.push('--add-dir', d);
    if (followUp && !followUp.fresh) a.push('resume', ...(followUp.session ? [followUp.session] : ['--last']));
    return [...a, prompt];
  }
  const a = ['-p', prompt, '--output-format', 'stream-json', '--verbose', '--permission-mode', MODES.has(job.permissionMode) ? job.permissionMode : 'acceptEdits'];
  if (followUp && !followUp.fresh) a.push(...(followUp.session ? ['--resume', followUp.session] : ['--continue']));
  if (/^[a-z0-9.-]+$/i.test(job.model || '')) a.push('--model', job.model);
  if (TOOLS.length) a.push('--allowedTools', ...TOOLS);
  for (const d of dirs) a.push('--add-dir', d);
  return a;
}

// build.jsonl keeps Claude Code's stream for checking a build later, without the pictures: each image Claude reads
// (the critic screenshots) would be there twice as base64, and the whole file before each edit, which took logs past
// 60 MB. The Read call before each one still names the file, and the pictures stay in the build's own folders.
function slimEvent(ev) {
  const walk = o => {
    if (Array.isArray(o)) { o.forEach(walk); return; }
    if (!o || typeof o !== 'object') return;
    if (o.type === 'base64') delete o.data;
    for (const v of Object.values(o)) walk(v);
  };
  walk(ev.message);
  const r = ev.tool_use_result;
  if (r && typeof r === 'object') { if (r.file) delete r.file.base64; delete r.originalFile; }
  return ev;
}
// A scene's AGENTS.md holds what was asked for after it was first built. A new build of it gets the file too.
const SCENE_NOTES = "Read this folder's AGENTS.md first and follow it: it has what was asked for after the scene was first built, and where it differs from the prompt, it comes first. Where it names code from an earlier build, keep to what it asks for and update those names. Don't remove it.";
// Starts the agent in the build folder. A follow-up (after mockups are picked) resumes the same session; one with fresh
// starts a new session with its instruction (an Edit of a movie that has no session here).
function startJob(name, dir, stdinText, job, followUp = null) {
  const worldOk = existsSync(WORLD);
  const instruction = followUp ? followUp.instruction : 'Build what prompt.md describes, in this folder. The same text is on stdin and the form settings are in config.json.' +
    (worldOk ? ` Other finished scenes are in ${WORLD}: read them for ideas and reusable modules, but do not change anything there.` : '') +
    ` The other scenes made with the builder, and earlier builds in archive, are in ${OUT}: read them for ideas and reusable modules too, but change only this folder.` +
    (existsSync(path.join(dir, 'AGENTS.md')) ? ` ${SCENE_NOTES}` : '');
  // It may read: the world's scenes, the scenes folder (other builds and the archive, including the build this one follows),
  // each location's facts and data (builder/config/<location>), and the movies in production
  const dirs = [...(worldOk ? [WORLD] : []), OUT, ...(existsSync(CONFIG) ? [CONFIG] : []), ...(existsSync(MOVIES) ? [MOVIES] : []), ...(followUp?.dirs || [])];
  const args = agentArgs({ prompt: instruction, followUp, job, dirs });

  const flags = followUp ? 'a' : 'w';
  const file = createWriteStream(path.join(dir, 'build.log'), { flags });
  const raw = createWriteStream(path.join(dir, 'build.jsonl'), { flags });
  const state = { log: [], listeners: new Set(), done: false, child: null };
  let lineStart = true;
  const stamp = t => t.split(/(?<=\n)/).map(part => { const s = lineStart && part.trim() ? `[${clock()}] ${part}` : part; lineStart = part.endsWith('\n'); return s; }).join('');
  const out = t => { if (!t) return; t = stamp(t); state.log.push(t); file.write(t); for (const r of state.listeners) r.write(t); };
  const started = Date.now();
  const phase = followUp ? followUp.phase || 'final' : job.config && job.config.mockups && job.config.mockStop ? 'preview' : 'build';
  jobs.set(name, state);
  out(`${followUp ? '\n' : ''}${job.archived && !followUp ? `[bridge] Moved the previous build to ${job.archived}. The new build starts in ${name}.\n` : ''}[bridge] folder: ${dir}\n[bridge] can read: ${dirs.join(', ')}${worldOk ? '' : ' (no world folder found at ' + WORLD + ')'}\n[bridge] ${AGENT} ${args.slice(AGENT === 'claude' ? 2 : 0).join(' ')}\n${followUp ? '[bridge] ' + instruction + '\n' : ''}\n`);

  const child = state.child = run(args, { cwd: dir });
  let buf = '';
  child.stdout.on('data', d => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line) continue;
      let ev = null;
      try { ev = JSON.parse(line); } catch { raw.write(line + '\n'); out(line + '\n'); continue; }
      // Remember the session so a follow-up can resume it.
      if (ev.type === 'thread.started' && ev.thread_id) writeFile(path.join(dir, 'session.txt'), String(ev.thread_id)).catch(() => {});
      if (ev.type === 'system' && ev.subtype === 'init' && ev.session_id) writeFile(path.join(dir, 'session.txt'), String(ev.session_id)).catch(() => {});
      out(fmt(ev, state));
      raw.write(JSON.stringify(slimEvent(ev)) + '\n');
    }
  });
  child.stderr.on('data', d => out(String(d)));
  child.stdin.on('error', () => {});
  child.stdin.end(stdinText);
  const finish = msg => {
    if (state.done) return;
    if (buf.trim()) { try { out(fmt(JSON.parse(buf), state)); } catch { out(buf + '\n'); } }
    out(msg);
    // Total time for this run, and for the preview and final runs together.
    const ms = Date.now() - started;
    const label = { preview: 'Preview (mockups) run', final: 'Final render run', rounds: 'More critic rounds run', build: 'Build', edit: 'Edit' }[phase] || 'Run';
    out(`[bridge] ${label} took ${duration(ms)}\n`);
    let times = {};
    try { times = JSON.parse(readFileSync(path.join(dir, 'timing.json'), 'utf8')); } catch {}
    if (phase === 'preview' || phase === 'build') times = {}; // a new build starts the timings over
    times[phase] = phase === 'rounds' ? (times.rounds || 0) + ms : ms; // more critic rounds add up across runs
    try { writeFileSync(path.join(dir, 'timing.json'), JSON.stringify(times, null, 2)); } catch {}
    if (phase === 'final' && times.preview) out(`[bridge] Total: preview ${duration(times.preview)} + final ${duration(ms)} = ${duration(times.preview + ms)}\n`);
    state.done = true;
    for (const r of state.listeners) r.end();
    state.listeners.clear(); file.end(); raw.end();
  };
  child.on('error', e => finish(`\n[bridge] could not start ${AGENT_NAME} (${AGENT_BIN}): ${e.message}\n`));
  child.on('close', (code, signal) => finish(signal || code === null ? '\n[bridge] Build stopped.\n' : `\n[bridge] ${AGENT_NAME} finished with code ${code}\n`));
  return state;
}
function follow(res, state, name) {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Build-Path': '/builds/' + name + '/' });
  res.write(state.log.join(''));
  if (state.done) return res.end();
  state.listeners.add(res);
  res.on('close', () => state.listeners.delete(res)); // closing the page no longer stops the build
}
async function readBody(req) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > MAX_BODY) return null; chunks.push(c); }
  return Buffer.concat(chunks).toString('utf8');
}
// Log times: each line starts with the local clock time, and every run ends with how long it took.
const clock = () => new Date().toTimeString().slice(0, 8);
function duration(ms) {
  const t = Math.round(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, sec = t % 60;
  return h ? `${h} h ${m} min` : m ? `${m} min ${sec} s` : `${sec} s`;
}
// The Claude account the builds run as: the one signed in to the config folder claude uses (CLAUDE_CONFIG_DIR, or the default).
async function account() {
  const dir = process.env.CLAUDE_CONFIG_DIR;
  try {
    const a = JSON.parse(await readFile(dir ? path.join(dir, '.claude.json') : path.join(homedir(), '.claude.json'), 'utf8')).oauthAccount || {};
    return a.emailAddress ? { email: String(a.emailAddress), name: String(a.displayName || a.fullName || ''), config: dir || '~/.claude' } : null;
  } catch { return null; }
}
// A build's folder is <topic>/<name> in the scenes folder: the topic is the location's goal (water) or the theme
// (ancient, garden, city, holiday, or new), and the name has no number. Earlier builds move to archive/<topic>/<name><n>.
// movies/<name> is a movie in first production, in MOVIES (buzz/movies) instead, with earlier builds in its archive/<name><n>.
const part = s => String(s || '').replace(/[^a-z0-9_-]/gi, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const folderName = s => {
  const parts = String(s || '').split('/').map(part).filter(Boolean).slice(-2);
  if (parts.length < 2) parts.unshift('new');
  return parts.join('/');
};
/** A folder name's place on disk: movies/<name> in MOVIES, movies/archive/<name><n> in its archive, the rest in OUT. */
const dirOf = name => name.startsWith('movies/') ? path.join(MOVIES, name.slice('movies/'.length)) : path.join(OUT, name);
// The next archive number for a scene: name1 the first time, then name2 and so on.
async function archiveName(name) {
  const [topic, base] = name.split('/'), movie = topic === 'movies', dir = movie ? path.join(MOVIES, 'archive') : path.join(ARCHIVE, topic);
  const re = new RegExp('^' + base + '(\\d+)$');
  let top = 0;
  try { for (const d of await readdir(dir)) { const m = re.exec(d); if (m) top = Math.max(top, Number(m[1])); } } catch {}
  return (movie ? 'movies/archive/' : 'archive/' + topic + '/') + base + (top + 1);
}
// A scene chosen on the page that isn't here comes from GitHub: the scenes folder is cloned when it's missing, or
// pulled when it's a clone. Only fast-forward pulls, so nothing local is overwritten. One fetch runs at a time.
function git(args, cwd) {
  return new Promise(done => {
    const c = spawn('git', args, { cwd, shell: WIN });
    let o = '';
    c.stdout.on('data', d => (o += d)); c.stderr.on('data', d => (o += d));
    c.on('error', e => done({ code: -1, out: String(e.message) }));
    c.on('close', code => done({ code, out: o.trim() }));
  });
}
let fetching = null;
async function fetchScenes() {
  if (!existsSync(OUT) || !(await readdir(OUT)).length) {
    await mkdir(path.dirname(OUT), { recursive: true });
    const r = await git(['clone', SCENES_REPO, OUT], path.dirname(OUT));
    return { how: 'cloned', ok: r.code === 0, out: r.out };
  }
  if (!existsSync(path.join(OUT, '.git'))) return { how: 'none', ok: false, out: OUT + ' is not a clone of ' + SCENES_REPO };
  const r = await git(['pull', '--ff-only'], OUT);
  return { how: 'pulled', ok: r.code === 0, out: r.out };
}

// A new build's first step: copy what it reuses from the build it follows, which stays as it is.
const priorStep = prior => `## Start from the previous build

The previous build of this scene was moved to ${prior}. Before anything else, copy what this build reuses from there into this folder: the source files it was given (such as map data and photos), the data it fetched or prepared (data/), and its tools/ without node_modules. Copy with node (fs.cpSync), and run npm install in tools/ if it has a package.json. Leave out its finished page and src/, mockups, screenshots, report, tests, logs, prompt.md, config.json, session.txt and attachments: this build makes its own from the prompt below. Where a copied tool names a folder by path, check it still points to the right place from this folder. Don't change or remove anything in ${prior}. Then follow the prompt below.

`;
// Files attached on the page ({ name, data: base64 }, up to 8 and 7 MB in all) are saved in the build's attachments folder.
async function saveAttachments(dir, files) {
  if (!Array.isArray(files) || !files.length) return [];
  await mkdir(path.join(dir, 'attachments'), { recursive: true });
  const saved = []; let total = 0;
  for (const f of files.slice(0, 8)) {
    const buf = Buffer.from(String(f && f.data || ''), 'base64');
    total += buf.length;
    if (!buf.length || total > 7 * 1024 * 1024) continue;
    const base = path.basename(String(f.name || 'file')).replace(/[^\w.\- ]/g, '-').replace(/^\.+/, '').slice(-80) || 'file';
    const ext = path.extname(base), stem = base.slice(0, base.length - ext.length);
    let name = base;
    for (let i = 2; existsSync(path.join(dir, 'attachments', name)); i++) name = `${stem}-${i}${ext}`;
    await writeFile(path.join(dir, 'attachments', name), buf);
    saved.push('attachments/' + name);
  }
  return saved;
}
const attachedText = list => list.length ? ` I attached ${list.length > 1 ? 'these files' : 'this file'}: ${list.join(', ')}. Open and look at ${list.length > 1 ? 'each one' : 'it'}, and use ${list.length > 1 ? 'them' : 'it'} for the changes.` : '';

// The Movies page's routes, from buzz/generate/bridge-routes.mjs: it's given what it needs from here, and answers true for a
// request it handled. Without the file (a bridge.mjs downloaded on its own), there are none.
const ROUTES = path.join(WEBROOT, 'buzz', 'generate', 'bridge-routes.mjs');
let routes = null;
if (IN_WEBROOT && existsSync(ROUTES)) {
  try { routes = (await import(pathToFileURL(ROUTES).href)).default({ WEBROOT: path.resolve(WEBROOT), OUT, MOVIES, AGENT, AGENT_NAME, jobs, send, readBody, follow, startJob, stopJob, git, folderName }); }
  catch (e) { console.error('Could not load ' + ROUTES + ': ' + e.message); }
}
const movieRoutes = (req, res, p, url) => routes ? routes(req, res, p, url) : false;

http.createServer(async (req, res) => {
  try {
    // Refuse any Host that is not local, which blocks DNS-rebinding pages from reading this server.
    if (!LOCAL.test(req.headers.host || '')) return send(res, 403, { error: 'host not allowed' });
    const url = new URL(req.url, 'http://localhost:' + PORT);
    const p = decodeURIComponent(url.pathname);
    // Local pages (localhost, *.localhost, any port) may also read build files such as mockups/mockups.json.
    if (req.headers.origin && originOk(req.headers.origin) && p.startsWith('/builds/')) {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
      res.setHeader('Vary', 'Origin');
    }

    if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
      return send(res, 200, await readFile(path.join(HERE, 'index.html')), TYPES['.html']);
    }
    // The shared scripts builds load by a root path, such as /project/goals/world/scene-nav.js (the prompt's Controls)
    if (req.method === 'GET' && p.startsWith('/project/goals/world/')) {
      const f = path.resolve(WORLD, '.' + p.slice('/project/goals/world'.length));
      if (!f.startsWith(WORLD + path.sep)) return send(res, 403, { error: 'forbidden' });
      try { return send(res, 200, await readFile(f), TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream'); }
      catch { return send(res, 404, { error: 'not found' }); }
    }
    if (req.method === 'GET' && p.startsWith('/screenshots/')) {
      const f = path.resolve(SHOTS, '.' + p.slice('/screenshots'.length));
      if (!f.startsWith(SHOTS + path.sep)) return send(res, 403, { error: 'forbidden' });
      try { return send(res, 200, await readFile(f), TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream'); }
      catch { return send(res, 404, { error: 'not found' }); }
    }
    if (req.method === 'GET' && p.startsWith('/builds/')) {
      const inMovies = p.startsWith('/builds/movies/'), root = inMovies ? MOVIES : OUT;
      const file = path.resolve(root, '.' + p.slice((inMovies ? '/builds/movies' : '/builds').length));
      if (!file.startsWith(root + path.sep)) return send(res, 403, { error: 'forbidden' });
      const f = p.endsWith('/') ? path.join(file, 'index.html') : file;
      try { return send(res, 200, await readFile(f), TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream'); }
      catch { return send(res, 404, { error: 'not found' }); }
    }
    if (p.startsWith('/api/')) {
      // Pages on local names may call the API. Others are refused, and the custom header forces a CORS preflight.
      const origin = req.headers.origin;
      if (origin && !originOk(origin)) return send(res, 403, { error: 'origin not allowed' });
      if (origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Expose-Headers', 'X-Build-Path');
      }
      if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Scene-Builder');
        res.setHeader('Access-Control-Max-Age', '600');
        if (req.headers['access-control-request-private-network']) res.setHeader('Access-Control-Allow-Private-Network', 'true');
        res.writeHead(204); return res.end();
      }
      if (req.headers['x-scene-builder'] !== '1') return send(res, 403, { error: 'missing header' });
    }
    if (req.method === 'GET' && p === '/api/folders') {
      // Whether <topic>/<name> has a build, and the archive folder it would move to: { built, archive }.
      const name = folderName(url.searchParams.get('folder'));
      return send(res, 200, { folder: name, exists: existsSync(dirOf(name)), built: existsSync(path.join(dirOf(name), 'prompt.md')), repo: existsSync(path.join(OUT, '.git')), archive: await archiveName(name) });
    }
    if (req.method === 'POST' && p === '/api/fetch-scene') {
      // Gets a scene that isn't here from GitHub (see fetchScenes): { folder, found, how, ok, out }.
      let name;
      try { name = folderName(JSON.parse((await readBody(req)) || '{}').folder); } catch { return send(res, 400, { error: 'bad json' }); }
      if (existsSync(dirOf(name)) || name.startsWith('movies/')) return send(res, 200, { folder: name, found: existsSync(dirOf(name)), how: 'here', ok: true });
      if ([...jobs.values()].some(j => !j.done)) return send(res, 409, { error: 'a build is running: try again when it ends' });
      const r = await (fetching = fetching || fetchScenes().finally(() => { fetching = null; }));
      return send(res, 200, { folder: name, found: existsSync(path.join(OUT, name)), ...r });
    }
    if (req.method === 'GET' && p === '/api/health') {
      let out = '';
      const c = run(['--version'], {});
      const acct = account();
      const reply = async v => { const who = await acct; if (!res.headersSent) send(res, 200, { ok: true, claude: v, agent: AGENT, agentName: AGENT_NAME, account: AGENT === 'claude' ? who : null, out: OUT, movies: MOVIES, world: existsSync(WORLD) ? WORLD : null, running: [...jobs].filter(([, j]) => !j.done).map(([n]) => n) }); };
      c.stdout.on('data', d => (out += d));
      c.on('error', () => reply(null));
      c.on('close', code => reply(code === 0 ? out.trim() : null));
      return;
    }
    if (req.method === 'GET' && p === '/api/attach') {
      const name = folderName(url.searchParams.get('folder'));
      const state = jobs.get(name);
      if (state) return follow(res, state, name);
      try { return send(res, 200, await readFile(path.join(dirOf(name), 'build.log')), TYPES['.log']); }
      catch { return send(res, 404, { error: 'no build log' }); }
    }
    if (req.method === 'POST' && p === '/api/stop') {
      const body = await readBody(req);
      let name = '';
      try { name = folderName(JSON.parse(body || '{}').folder); } catch { return send(res, 400, { error: 'bad json' }); }
      const state = jobs.get(name);
      if (!state || state.done) return send(res, 404, { error: 'nothing running in ' + name });
      stopJob(state);
      return send(res, 200, { ok: true, stopping: name });
    }
    if (req.method === 'POST' && p === '/api/continue') {
      // Resumes the build's Claude Code session: either the viewer picked mockups and the full render is built from them, or the full render gets more critic rounds.
      const body = await readBody(req);
      if (body === null) return send(res, 413, { error: 'too large (10 MB limit)' });
      let job;
      try { job = JSON.parse(body); } catch { return send(res, 400, { error: 'bad json' }); }
      const name = folderName(job.folder), dir = dirOf(name);
      if (!existsSync(path.join(dir, 'prompt.md'))) return send(res, 404, { error: 'no build in ' + name });
      if (jobs.get(name) && !jobs.get(name).done) return send(res, 409, { error: 'a build is already running in ' + name });
      let note = String(job.note || '').slice(0, 4000).split(/[\r\n]+/).map(x => x.trim()).filter(Boolean).reduce((a, x) => !a ? x : a + (/[.!?;:]$/.test(a) ? ' ' : '; ') + x, ''); // lines that already end a sentence join with a space
      if (note && !/[.!?]$/.test(note)) note += '.';
      let session = '';
      try { session = (await readFile(path.join(dir, 'session.txt'), 'utf8')).trim(); } catch {}
      if (!/^[\w-]{8,80}$/.test(session)) session = '';
      const att = await saveAttachments(dir, job.files);
      // More critic rounds on a finished full render: { folder, moreRounds: 1-8, note }.
      const more = Math.round(Number(job.moreRounds) || 0);
      if (more) {
        if (more < 1 || more > 8) return send(res, 400, { error: 'moreRounds must be 1 to 8' });
        if (!existsSync(path.join(dir, 'index.html'))) return send(res, 404, { error: 'no full render in ' + name + ' yet' });
        let next = 1;
        try { for (const d of await readdir(path.join(dir, 'report'))) { const m = /^round(\d+)$/.exec(d); if (m) next = Math.max(next, +m[1] + 1); } } catch {}
        const last = next + more - 1;
        const instruction = `The full render is done, and its critic reviews are in the report folder (critic-round*.md and critic-final.md). Run ${more} more visual critic round${more > 1 ? 's' : ''} to add realism, the way prompt.md describes: each round renders the poses and the fly-through strip, a fresh critic subagent reviews ONLY those images, and you make one pass of fixes from its review. Start by fixing what report/critic-final.md left open. Number the new rounds ${more > 1 ? `${next} to ${last}` : next}: save each round's images in report/round<N> and its review as report/critic-round<N>.md. After the last round, refresh report/final, report/critic-final.md and the performance, memory, controls and size checks.${note ? ' Also make these changes: ' + note : ''}${attachedText(att)} Follow prompt.md for everything else.`;
        await writeFile(path.join(dir, `prompt-rounds-${next}-${last}.md`), `# More critic rounds (${next} to ${last})\n\n${instruction}\n` + (note ? '\n## Described changes\n\n' + String(job.note).slice(0, 4000).trim() + '\n' : ''));
        return follow(res, startJob(name, dir, '', job, { instruction, session, phase: 'rounds' }), name);
      }
      const ids = (Array.isArray(job.selected) ? job.selected : []).map(String).filter(s => /^[\w-]{1,20}$/.test(s)).slice(0, 12);
      if (!ids.length) return send(res, 400, { error: 'pick at least one mockup' });
      const instruction = `The mockups are reviewed. Build the full version now from mockup ${ids[0]}` +
        (ids.length > 1 ? `, keeping its layout, and bring in what mockups ${ids.slice(1).join(', ')} explore (see mockups/mockups.json)` : '') +
        `.${note ? ' Also make these changes and additions from the review: ' + note : ''}${attachedText(att)} Follow prompt.md for everything else.`;
      await writeFile(path.join(dir, 'prompt-final.md'), '# Final render instruction\n\n' + instruction + '\n\nSelected mockups, in order: ' + ids.join(', ') + '\n' + (note ? '\n## Described changes\n\n' + String(job.note).slice(0, 4000).trim() + '\n' : ''));
      return follow(res, startJob(name, dir, '', job, { instruction, session }), name);
    }
    // Screenshots of scenes, from paths or URLs pasted on the page: tools/scene-shots.mjs saves them in screenshots/<date and time>.
    if (req.method === 'POST' && p === '/api/shots') {
      const body = await readBody(req);
      if (body === null) return send(res, 413, { error: 'too large (10 MB limit)' });
      let job;
      try { job = JSON.parse(body); } catch { return send(res, 400, { error: 'bad json' }); }
      const paths = (Array.isArray(job.paths) ? job.paths : []).map(x => String(x).trim().replace(/^-+/, '')).filter(Boolean).slice(0, 12);
      if (!paths.length) return send(res, 400, { error: 'Paste one or more scene paths or URLs first.' });
      const tool = path.join(HERE, 'tools', 'scene-shots.mjs');
      if (!existsSync(tool)) return send(res, 404, { error: 'tools/scene-shots.mjs is missing beside bridge.mjs' });
      const folder = 'screenshots/' + new Date().toISOString().slice(0, 19).replace('T', '-').replace(/:/g, '');
      const num = (x, d) => String(Number(x) || d);
      const a = [tool, ...paths, '--out', path.join(SHOTS, folder.slice('screenshots/'.length)), '--json', '--w', num(job.w, 1600), '--h', num(job.h, 900), '--wait', num(job.wait, 8)];
      const r = await new Promise(done => {
        const c = spawn(process.execPath, a, { cwd: HERE });
        let o = '', e = '';
        c.stdout.on('data', d => (o += d)); c.stderr.on('data', d => (e += d));
        const t = setTimeout(() => c.kill(), 5 * 60000);
        c.on('close', code => { clearTimeout(t); done({ code, o, e }); });
      });
      let result;
      try { result = JSON.parse(r.o.trim().split('\n').pop()); }
      catch { return send(res, 500, { error: (r.e || r.o || 'The screenshots failed.').trim().slice(0, 400) }); }
      const shots = result.shots.map(x => ({ input: x.input, url: x.url, errors: x.errors, src: x.file ? '/screenshots/' + path.relative(SHOTS, x.file).split(path.sep).join('/') : null }));
      return send(res, 200, { folder, shots });
    }
    if (req.method === 'POST' && p === '/api/build') {
      const body = await readBody(req);
      if (body === null) return send(res, 413, { error: 'too large (10 MB limit)' });
      let job;
      try { job = JSON.parse(body); } catch { return send(res, 400, { error: 'bad json' }); }
      const name = folderName(job.folder);
      if (name.startsWith('archive/') || name === 'movies/archive') return send(res, 400, { error: 'archive holds earlier builds: choose a topic folder' });
      if (jobs.get(name) && !jobs.get(name).done) return send(res, 409, { error: 'a build is already running in ' + name });
      const dir = dirOf(name);
      // Never write into a folder that exists for another reason (only empty folders or earlier builds).
      if (existsSync(dir) && (await stat(dir)).isDirectory() && !existsSync(path.join(dir, 'prompt.md'))) {
        if ((await readdir(dir)).length) return send(res, 409, { error: name + ' already exists and is not a build folder. Choose another folder name.' });
      }
      // A new build of a scene moves the previous one to archive/<topic>/<name><n>, and starts by copying what it reuses from there.
      if (existsSync(path.join(dir, 'prompt.md'))) {
        job.archived = await archiveName(name);
        await mkdir(path.dirname(dirOf(job.archived)), { recursive: true });
        await rename(dir, dirOf(job.archived));
      }
      await mkdir(dir, { recursive: true });
      const notes = job.archived && path.join(dirOf(job.archived), 'AGENTS.md');
      if (notes && existsSync(notes)) await copyFile(notes, path.join(dir, 'AGENTS.md'));
      const prompt = (job.archived ? priorStep(path.relative(dir, dirOf(job.archived)).split(path.sep).join('/')) : '') + String(job.prompt || '');
      await writeFile(path.join(dir, 'prompt.md'), prompt);
      await writeFile(path.join(dir, 'config.json'), JSON.stringify(job.config || {}, null, 2));
      return follow(res, startJob(name, dir, prompt, job), name);
    }
    // The Movies page's routes (buzz/generate/bridge-routes.mjs), when that file is in the webroot
    if (p.startsWith('/api/') && await movieRoutes(req, res, p, url)) return;
    send(res, 404, { error: 'not found' });
  } catch (e) {
    if (!res.headersSent) send(res, 500, { error: String(e && e.message || e) });
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log('DreamStudio bridge: http://localhost:' + PORT);
  console.log('Builds go to:   ' + OUT + ' (and movies/<name> to ' + MOVIES + ')');
  console.log('Agent:          ' + AGENT_NAME + ' (' + AGENT_BIN + ')' + (routes ? '\nMovies routes:  ' + ROUTES : ''));
  console.log('Scenes to read: ' + (existsSync(WORLD) ? WORLD : WORLD + ' (not found)'));
});
