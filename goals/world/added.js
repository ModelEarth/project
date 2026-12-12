/* Things added to a 3D world by asking for them, in the talk circle or any agent: animals, plants and the like, each drawn as
   a few 2D shapes that are rounded into solids as it's added, and move in the world. How each swims, crawls, sways, pulses or hovers is in the vertex shader, from
   a few numbers per shape, as the underwater world's own fish are, so nothing is made or sent per frame. ADDED.md has their
   format, for Claude and other LLMs. The defaults (added.csv beside a world, trees.csv for the scenes) are what "Add fish"
   or "Add a tree" gives. They're assets (assets.js): listed, pinned on the floorplan and flown to as the others are.

   What's made is kept in this browser (localStorage <world>-added) and, on this computer, in an added folder beside the
   page, through the talk circle's local bridge (engine/server/local-bridge.mjs). .gitignore and ../../../.assetsignore keep
   that folder out of git and off the site.

   addedShapes({ world, url, bed }) returns a promise of { kinds, find, drawing(id), make(input, all), revise, forget(kind) }
     url   the defaults' .csv
     bed   what the world calls its ground in keep: "seabed" or "ground"
   shapeLayer({ gpu, field, ground, aquatic }) returns { show(list), draw(pass, U), count }
     gpu      { device, format, depth, samples() }, and in the underwater world its common and layout
     ground   (x, z, from) => the height of the ground below, or null
     aquatic  true: drawn with the underwater world's light and fog. Otherwise U is the scene's (goals/scene.js)
   shapeTool({ world, what, tool, assets, added, panels, render, say }) registers <world>_add. With render (asset => a promise
     of a canvas: it alone, from fixed views and in motion, as portraitOf makes) on this computer, a new one is reviewed (review below), and
     <world>_refine reviews one that's there, with what the person wants changed. A card shows the review as it goes. The Assets
     panel's menu on each card (panels.js) starts the same review (assets.refine), and its Delete forgets one (forget). */
import { loadCsv } from "./csv.js";

const MOTIONS = ["swim", "crawl", "sway", "pulse", "hover"];
const { sin, cos, PI, min, max, abs, hypot, floor, sqrt } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const num = (v, d, a, b) => (v === "" || v == null || !Number.isFinite(Number(v)) ? d : clamp(Number(v), a, b));
const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
const hex = (c, d) => (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(c || "").trim()) ? String(c).trim().toLowerCase() : d);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// ---- A shape's description (ADDED.md). Parts are polygons or circles in a 100 by 100 box, as in an SVG, facing right, each
// with its colors, a texture (TEXTURES) in an accent color, and a shine. In a .csv:
// "#f60/#fff scales:#c40 shine:.6 5,50 20,38 ...; #111 shine:1 circle 82,46,3", or as JSON [{ points, circle, color, color2, texture, accent, shine }]
const TEXTURES = ["smooth", "scales", "spots", "stripes", "mottled", "bark"];
function partsOf(p) {
  const list = Array.isArray(p) ? p : String(p || "").split(";").map((s) => {
    const w = s.trim().split(/\s+/), [color, color2] = (w[0] || "").split("/"), q = { color, color2 };
    let i = 1; for (; i < w.length && !/^[\d.-]/.test(w[i]) && w[i] !== "circle"; i++) { const [k, v] = w[i].split(":"); if (k === "shine") q.shine = v; else { q.texture = k; q.accent = v; } }
    return w[i] === "circle" ? { ...q, circle: w.slice(i + 1).join(" ") } : { ...q, points: w.slice(i).join(" ") };
  });
  return list.map((q) => {
    let pts = [];
    if (q.circle != null) {
      const [x, y, r] = String(q.circle).split(/[\s,]+/).map(Number);
      if ([x, y, r].every(Number.isFinite) && r > 0) pts = Array.from({ length: 14 }, (_, i) => [x + r * cos(i / 14 * 2 * PI), y + r * sin(i / 14 * 2 * PI)]);
    } else pts = (Array.isArray(q.points) ? q.points : String(q.points || "").trim().split(/\s+/).map((s) => s.split(",").map(Number))).filter((v) => v.length === 2 && v.every(Number.isFinite));
    const color = hex(q.color, "#888888"), texture = TEXTURES.includes(q.texture) ? q.texture : "smooth";
    return { pts: pts.slice(0, 64).map(([x, y]) => [clamp(x, 0, 100), clamp(y, 0, 100)]), color, color2: hex(q.color2, color), texture, accent: hex(q.accent, ""), shine: num(q.shine, .3, 0, 1) };
  }).filter((q) => q.pts.length >= 3).slice(0, 12);
}
function shapeOf(o, bed) {
  const parts = partsOf(o.parts); if (!parts.length) return null;
  const motion = MOTIONS.includes(o.motion) ? o.motion : "swim", name = String(o.name || o.id || "Shape").slice(0, 40);
  const keep = o.keep === "open" ? "open" : o.keep ? bed : ["swim", "pulse", "hover"].includes(motion) ? "open" : bed;
  return {
    id: slug(o.id || name), name, says: String(o.says || "").slice(0, 160), keep, motion, view: o.view === "top" ? "top" : "side",
    size: num(o.size, 1, .05, 30), speed: num(o.speed, 1, 0, 4), count: Math.round(num(o.count, 1, 1, 12)), wave: num(o.wave, .5, 0, 1), parts,
    depth: o.depth === "" || o.depth == null ? null : num(o.depth, null, 0, 1),
  };
}
/** As it's saved: parts with their points written out */
const written = (parts) => parts.map((q) => ({ points: q.pts.map((p) => p.map((n) => +n.toFixed(1)).join(",")).join(" "), color: q.color, ...(q.color2 !== q.color && { color2: q.color2 }),
  ...(q.texture !== "smooth" && { texture: q.texture }), ...(q.accent && { accent: q.accent }), ...(q.shine !== .3 && { shine: q.shine }) }));
const saved = (s) => ({ id: s.id, name: s.name, says: s.says, keep: s.keep, motion: s.motion, view: s.view, size: s.size, speed: s.speed, count: s.count, wave: s.wave, ...(s.depth != null && { depth: s.depth }), parts: written(s.parts) });
let REV = 0; // each kind's version, so a changed one's triangles are made again
const svgOf = (s) => `<svg viewBox="0 0 100 100" aria-hidden="true">${s.parts.map((q) => `<polygon points="${q.pts.map((p) => p.join(",")).join(" ")}" fill="${q.color}"/>`).join("")}</svg>`;

// ---- On this computer: the talk circle's local bridge saves each new one beside the page (the top page, when this is in a frame)
const BRIDGE = "http://127.0.0.1:3703/api/voice-chat/added";
// The top page's address, or this page's where the top is another site's (reading its protocol throws there, top.location doesn't)
const page = (() => { try { const l = top.location; l.protocol; return l; } catch { return location; } })();
const local = /^https?:$/.test(page.protocol) && /^(localhost|127\.0\.0\.1|\[::1\])$|\.localhost$/.test(page.hostname);
const toBridge = (o) => local && fetch(BRIDGE + "?page=" + encodeURIComponent(page.pathname), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o) }).then((r) => r.ok || console.warn("added: not saved, " + r.status), () => {});
const offBridge = (id) => (local ? fetch(BRIDGE + "?page=" + encodeURIComponent(page.pathname) + "&id=" + encodeURIComponent(id), { method: "DELETE" }).then((r) => r.ok || r.status === 404 || console.warn("added: not deleted from the added folder, " + r.status), () => console.warn("added: the bridge didn't answer, so " + id + ".json stays in the added folder")) : Promise.resolve());
const fromBridge = () => (local ? fetch(BRIDGE + "?page=" + encodeURIComponent(page.pathname), { signal: AbortSignal.timeout(1500) }).then((r) => (r.ok ? r.json() : {})).then((j) => j.shapes || [], () => []) : Promise.resolve([]));

export async function addedShapes({ world, url, bed = "ground" }) {
  const KEY = world + "-added", kinds = [];
  const kindOf = (s) => ({ rev: ++REV, id: s.id, name: s.name, short: s.name.slice(0, 14), says: s.says || "a " + s.name.toLowerCase(), scale: 1, max: 4, keep: s.keep, moves: false, distance: clamp(s.size * 3 + 4, 5, 30), shape: s });
  const put = (o) => { const s = shapeOf(o, bed); if (!s) return null; const k = kindOf(s), i = kinds.findIndex((x) => x.id === k.id); if (i >= 0) kinds[i] = k; else kinds.push(k); return k; };
  const mine = () => { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l : []; } catch { return []; } };
  const disk = new Set(); // ids in the added folder
  const keep = (kind) => { const s = saved(kind.shape); try { localStorage.setItem(KEY, JSON.stringify([...mine().filter((x) => x.id !== s.id), s])); } catch { } if (local) { toBridge(s); disk.add(s.id); } };
  const defaults = new Map(); // the .csv's, by id, for a Delete of a revised one to go back to
  for (const r of url ? await loadCsv(url).catch((e) => { console.warn(world, e.message); return []; }) : []) { const k = put(r); if (k) defaults.set(k.id, k); }
  const files = await fromBridge(); for (const o of files) if (o?.id) disk.add(slug(o.id));
  for (const o of [...mine(), ...files]) put(o);
  // "fish", "a fish", "Fishes" or "seahorses" find fish and seahorse. Then "eel" finds Moray eel
  const forms = (s) => { const w = slug(String(s || "").replace(/^(an?|some|the|\d+)\s+/i, "")); return w ? [w, w.replace(/s$/, ""), w.replace(/es$/, "")] : []; };
  const same = (a, b) => { const f = forms(b); return forms(a).some((w) => f.includes(w)); };
  const find = (all, s) => (forms(s).length ? all.find((k) => same(k.id, s) || same(k.name, s)) || all.find((k) => slug(k.name).split("-").some((w) => same(w, s))) : null);
  return {
    kinds, find,
    drawing: (id) => { const k = kinds.find((x) => x.id === id); return k ? svgOf(k.shape) : ""; },
    /** One of its kinds by name, or a new one: from a kind that's like it with what's changed, or from parts of its own.
        Returns { kind, made }, made when it's new (and saved). */
    make(input, all = kinds) {
      const base = find(all, input.like) || (!input.parts && find(all, input.name));
      const changes = ["parts", "color", "color2", "size", "speed", "count", "motion", "view", "keep", "wave", "depth", "says"].filter((f) => input[f] != null && input[f] !== "");
      if (base && !changes.length) return { kind: base, made: false };
      if (!base?.shape && !input.parts) throw new Error(base ? `${base.name} can't be changed. Give the new one its parts.` : `There's nothing like ${input.like || input.name} here. Give it parts (ADDED.md).`);
      const o = { ...(base ? saved(base.shape) : {}), ...Object.fromEntries(changes.map((f) => [f, input[f]])) };
      o.parts = written(partsOf(o.parts)); // the body (the first part) takes the colors asked for
      if (o.parts[0] && (input.color || input.color2)) o.parts[0] = { ...o.parts[0], color: hex(input.color, o.parts[0].color), color2: hex(input.color2 || input.color, o.parts[0].color2 || o.parts[0].color) };
      let id = slug(input.name) || slug(base?.name) || "shape", n = 1; while (all.some((k) => k.id === (n > 1 ? `${id}-${n}` : id))) n++;
      const kind = put({ ...o, id: n > 1 ? `${id}-${n}` : id, name: String(input.name || base.name) }); if (!kind) throw new Error("Its parts need three points or more each");
      keep(kind);
      return { kind, made: true };
    },
    /** A kind's description replaced by a revision (its id and name kept), where it's listed and placed. The new kind, or null */
    revise(kind, input, assets) {
      const next = put({ ...saved(kind.shape), ...input, id: kind.id, name: kind.name }); if (!next) return null;
      const i = assets.kinds.indexOf(kind); if (i >= 0) assets.kinds[i] = next; else assets.kinds.push(next);
      for (const a of assets.placed()) if (a.kind.id === kind.id) a.kind = next;
      keep(next); assets.refresh?.(); return next;
    },
    /** A kind deleted (assets.js drop): what was made or revised here is forgotten, in this browser and in the added folder
        (moved to added/deleted/), and its review stops. Returns what it can be brought back as: the .csv's default, the
        world's own model as it is, or null for one that was made here. */
    forget(kind) {
      if (!kind.shape) return kind;
      if (reviewing?.id === kind.id) reviewing.stop(`The ${kind.name.toLowerCase()} was deleted`);
      for (let i = waiting.length; i--;) if (waiting[i].kind.id === kind.id) waiting.splice(i, 1);
      try { localStorage.setItem(KEY, JSON.stringify(mine().filter((x) => x.id !== kind.id))); } catch { }
      if (disk.delete(kind.id)) offBridge(kind.id);
      const d = defaults.get(kind.id) || null, i = kinds.findIndex((x) => x.id === kind.id);
      if (i >= 0) { if (d) kinds[i] = d; else kinds.splice(i, 1); }
      return d;
    },
  };
}

// ---- Drawing them. A vertex: its place in the solid (x along it, y up, z its thickness, in the drawing's 100 units as 1),
// its normal, its color, its texture's accent color, and its texture and shine. An instance: home (x, y, z) and the radius of its loop; size, seed, turn rate and motion (+8 seen
// from above); wave, beat, bob, phase
const VERTEX = [0, 1, 2, 3].map((i) => ({ shaderLocation: i, offset: i * 12, format: "float32x3" })).concat({ shaderLocation: 4, offset: 48, format: "float32x2" }), STRIDE = 14;
const INSTANCE = [0, 1, 2].map((i) => ({ shaderLocation: 5 + i, offset: i * 16, format: "float32x4" }));
const VS = (VP, TIME) => `
struct AdI { @location(0) p:vec3f, @location(1) n:vec3f, @location(2) c:vec3f, @location(3) ac:vec3f, @location(4) k:vec2f, @location(5) a:vec4f, @location(6) b:vec4f, @location(7) d:vec4f };
struct AdO { @builtin(position) cp:vec4f, @location(0) wp:vec3f, @location(1) n:vec3f, @location(2) c:vec3f, @location(3) ac:vec3f, @location(4) lp:vec3f, @location(5) @interpolate(flat) k:vec2f };
@vertex fn vsAdd(i:AdI)->AdO{
  var o:AdO; let t=${TIME}; let sz=i.b.x; let sd=i.b.y; let m=i32(i.b.w+.5)%8; let top=i.b.w>7.5; let R=i.a.w; let up=vec3f(0.,1.,0.);
  let wave=i.d.x; let ph=t*i.d.y+sd*40.+i.d.w; let bob=i.d.z; var P=i.a.xyz; var T=vec3f(cos(sd*6.283),0.,sin(sd*6.283)); var l=i.p.xy;
  if(m<2){ if(R>0.){ let ta=t*i.b.z+i.d.w; P+=vec3f(R*cos(ta),bob*sin(2.*ta+i.d.w*3.),R*.7*sin(ta)); T=normalize(vec3f(-R*sin(ta),2.*bob*cos(2.*ta+i.d.w*3.),R*.7*cos(ta))*sign(i.b.z)+vec3f(0.,0.,1e-4)); } } // a loop around its home
  else if(m==4){ P+=vec3f(.3*sin(t*.3+sd*9.),bob*sin(t*.5+sd*7.),.3*cos(t*.23+sd*5.)); let y=sd*6.283+.6*sin(t*.15+sd*3.); T=vec3f(cos(y),0.,sin(y)); } // hovering, turning a little
  else if(m==3){ P.y+=bob*sin(t*.35+sd*6.); let k=.5+.5*sin(ph); l=vec2f(l.x*(1.+.15*wave*k),l.y*(1.-.1*wave*k)); } // rising and sinking, swelling
  let S=normalize(cross(T,up)+vec3f(1e-5,0.,0.)); var X=T; var Y=normalize(cross(S,T)); var N=S; if(top){ Y=-S; N=normalize(cross(T,S)); }
  var q=vec3f(0.); let a=clamp(.5-l.x,0.,1.); // a: 0 at the head, 1 at the tail
  if(m==0||m==4){ if(top){ q.z=wave*(.35*pow(abs(l.y),1.5)*sin(ph-abs(l.y)*3.)+.1*a*a*sin(ph-a*5.)); } else { q.z=wave*.3*a*a*sin(ph-a*6.); } } // a wave along it, or wings
  else if(m==1){ q.z=wave*.04*sin(ph*2.+l.x*18.+l.y*9.); } // legs and arms, stepping
  else if(m==2){ let h=clamp(l.y,0.,1.); q.x=wave*.12*h*h*sin(ph*.5+h*1.5); q.z=wave*.08*h*h*cos(ph*.37+h); } // swaying, more at the top
  let w=P+(X*(l.x+q.x)+Y*(l.y+q.y)+N*(q.z+i.p.z))*sz;
  o.cp=${VP}*vec4f(w,1.); o.wp=w; o.n=normalize(X*i.n.x+Y*i.n.y+N*i.n.z); o.c=i.c; o.ac=i.ac; o.lp=i.p+vec3f(i.b.y*7.,0.,0.); o.k=i.k; return o;
}`;
// Textures, from the place on its drawing: how much of a part's accent shows (1 scales, 2 spots, 3 stripes, 4 mottled, 5 bark).
// fw is how much of the drawing a pixel spans, so a pattern finer than a pixel fades to its average instead of shimmering.
const TEX = `
fn adH(p:vec2f)->f32{ return fract(sin(dot(p,vec2f(127.1,311.7)))*43758.545); }
fn adN(p:vec2f)->f32{ let i=floor(p); let f=fract(p); let u=f*f*(3.-2.*f); return mix(mix(adH(i),adH(i+vec2f(1.,0.)),u.x),mix(adH(i+vec2f(0.,1.)),adH(i+vec2f(1.,1.)),u.x),u.y); }
fn adCell(p:vec2f)->f32{ let i=floor(p); var d=9.; for(var y=-1;y<=1;y++){ for(var x=-1;x<=1;x++){ let c=i+vec2f(f32(x),f32(y)); d=min(d,length(p-c-vec2f(adH(c),adH(c+17.3))*.8-.1)); } } return d; }
fn adTex(p:vec2f,k:f32,fw:f32)->f32{
  let id=i32(k+.5); if(id==0){ return 0.; } var t=0.; var f=1.;
  if(id==1){ f=30.; let q=p*f; let c=vec2f(fract(q.x+.5*(floor(q.y)%2.))-.5,fract(q.y)); t=1.-smoothstep(.04,.14,abs(length(c)-.55)); t=max(t,.35*smoothstep(.2,.55,c.y)); }
  else if(id==2){ f=9.; let q=p*f; t=1.-smoothstep(.16+.1*adH(floor(q)),.3+.1*adH(floor(q)),adCell(q)); }
  else if(id==3){ f=6.; t=smoothstep(.3,.7,.5+.5*sin((p.x*f+.12*sin(p.y*7.))*6.283)); }
  else if(id==4){ f=7.; t=smoothstep(.42,.72,adN(p*f)*.6+adN(p*f*2.3+3.1)*.4); }
  else { f=5.; t=smoothstep(.38,.72,adN(vec2f(p.x*f*9.,p.y*f))*.7+adN(p*f*3.)*.3); }
  return mix(t,.35,smoothstep(.3,.9,fw*f*6.));
}`;
// In the underwater world: its sun, caustics, ambient light and fog (aquatic/assets.js FOUND does the same), with a highlight
// as wet as its shine and the water's glow at its rim, as the world's own animals have
const FS_AQUATIC = TEX + `
@fragment fn fsAdd(i:AdO)->@location(0) vec4f{
  let fw=max(fwidth(i.lp.x),fwidth(i.lp.y)); let tx=adTex(i.lp.xy,i.k.x,fw); let sh=i.k.y;
  let dist=length(i.wp-g.cam.xyz); let V=normalize(g.cam.xyz-i.wp); var n=normalize(i.n); if(dot(n,V)<0.){n=-n;}
  let z=zone(i.wp); let vv=vol(i.wp); let L=g.sun.xyz; let ca=caus(i.wp,dist);
  let alb=mix(i.c,i.ac,tx*.85); let E=sunE(i.wp.y,z)*mix(vec3f(1.),.45+ca*.8,sat(n.y*.8+.35));
  var c=alb*(E*(.35+.65*sat(dot(n,L)))+amb(i.wp,n,vv.g,z)*1.3);
  c+=E*pow(sat(dot(n,normalize(V+L))),mix(12.,90.,sh))*sh*(1.-tx*.5)*.9+vec3f(.3,.6,.7)*pow(1.-sat(dot(n,V)),3.)*.22*vv.g;
  return fin(fog(c,i.wp,z));
}`;
// In a scene: its light and fog (goals/scene.js's U)
const FS_SCENE = `
struct U { vp: mat4x4f, eye: vec4f, dir: vec4f, sun: vec4f, sky: vec4f, fog: vec4f };
@group(0) @binding(0) var<uniform> u: U;` + VS("u.vp", "u.eye.w") + TEX + `
@fragment fn fsAdd(i:AdO)->@location(0) vec4f{
  let fw=max(fwidth(i.lp.x),fwidth(i.lp.y)); let tx=adTex(i.lp.xy,i.k.x,fw); let sh=i.k.y;
  let V=normalize(u.eye.xyz-i.wp); var n=normalize(i.n); if(dot(n,V)<0.){n=-n;}
  let alb=mix(i.c,i.ac,tx*.85); var c=alb*(u.sun.rgb*(.25+.75*max(dot(n,u.dir.xyz),0.))+u.sky.rgb*(.55+.45*n.y));
  c+=u.sun.rgb*pow(max(dot(n,normalize(V+u.dir.xyz)),0.),mix(12.,90.,sh))*sh*(1.-tx*.5)*.8+u.sky.rgb*pow(1.-max(dot(n,V),0.),3.)*.25;
  return vec4f(mix(c,u.fog.rgb,1.-exp(-distance(i.wp,u.eye.xyz)*u.fog.w)),1.);
}`;
const MOTION_SPEED = { swim: 1, crawl: .15, sway: 0, pulse: 0, hover: 0 }, BEAT = { swim: 7, crawl: 4, sway: .9, pulse: 1.7, hover: 4 };
const SLOTS = 256, FLOATS = 12;

export function shapeLayer({ gpu, field, ground, aquatic }) {
  const { device } = gpu, U = GPUBufferUsage;
  const inst = new Float32Array(SLOTS * FLOATS), ib = device.createBuffer({ size: inst.byteLength, usage: U.VERTEX | U.COPY_DST });
  let vb = null, made = "", ranges = [], count = 0, pipe = null, samples = 0, ub = null, group = null, last = [], solo = null, step = 0;
  // Where each of a group goes: near the first, in the open or on the ground, and the loop they swim that's clear of rock
  function place(a, s, o) {
    const r = (k) => { const x = sin(a.seed * 9301 + k * 49.297) * 23328.1; return x - floor(x); }, open = a.kind.keep === "open", homes = [a.at];
    if (solo != null) { // alone and held at its home, for a picture of it: still moving its body, not going anywhere
      inst.set([a.at[0], a.at[1] + (s.view === "top" ? .03 : 0), a.at[2], 0, s.size, a.seed % 1, 0, (s.motion === "hover" ? 0 : MOTIONS.indexOf(s.motion)) + (s.view === "top" ? 8 : 0), s.wave, BEAT[s.motion] * (s.speed || .3) / sqrt(max(.3, s.size)), 0, step], o * FLOATS);
      return o + 1;
    }
    for (let i = 1; i < s.count; i++) for (let k = 0; k < 8; k++) {
      const t = r(i * 8 + k) * 2 * PI, d = (open ? 1.2 : .9) * s.size * sqrt(s.count) * (.4 + r(i * 8 + k + 99)), x = a.at[0] + cos(t) * d, z = a.at[2] + sin(t) * d;
      if (open) { const y = a.at[1] + (r(i * 8 + k + 7) - .5) * s.size * 2; if (field(x, y, z) > s.size * .6) { homes.push([x, y, z]); break; } }
      else { const y = ground(x, z, a.at[1] + 2); if (y != null && abs(y - a.at[1]) < 1.5) { homes.push([x, y, z]); break; } }
    }
    const moves = s.motion === "swim" || s.motion === "crawl", bob = s.motion === "pulse" ? .8 + s.size * .5 : s.motion === "hover" ? .25 : 0;
    let R = moves ? clamp(s.size * (s.motion === "swim" ? 5 : 3), .5, s.motion === "swim" ? 12 : 3) : 0;
    const clear = (R) => homes.every((h) => Array.from({ length: 12 }, (_, i) => i / 12 * 2 * PI).every((t) => s.motion === "crawl" || field(h[0] + R * cos(t), h[1] + min(1.5, R * .15) * sin(2 * t), h[2] + R * .7 * sin(t)) > s.size * .5 + .3));
    while (R > .6 && !clear(R)) R *= .75; if (R <= .6) R = 0;
    const turn = R ? (r(5) < .5 ? -1 : 1) * s.speed * MOTION_SPEED[s.motion] * clamp(1 + s.size * 1.5, .5, 4) / R : 0, phase = r(6) * 2 * PI;
    for (const [i, h] of homes.entries()) {
      if (o >= SLOTS) break;
      inst.set([h[0], h[1] + (s.view === "top" ? .03 : 0), h[2], R, s.size * (.9 + .2 * r(i + 40)), (a.seed + i * .1379) % 1, turn, MOTIONS.indexOf(s.motion) + (s.view === "top" ? 8 : 0), s.wave, BEAT[s.motion] * (s.speed || .3) / sqrt(max(.3, s.size)), s.motion === "swim" ? min(1.5, R * .15) : bob, phase], o++ * FLOATS);
    }
    return o;
  }
  function show(list) {
    last = list;
    const shown = list.filter((a) => a.kind.shape && (solo == null || a.key === solo)), kinds = [...new Set(shown.map((a) => a.kind))], key = kinds.map((k) => k.rev).join();
    if (key !== made) { // the triangles of every kind shown, once for each change in which kinds
      const v = [], r = []; for (const k of kinds) { const t = solidOf(k.shape); r.push({ id: k.id, from: v.length / STRIDE, n: t.length / STRIDE }); for (let i = 0; i < t.length; i++) v.push(t[i]); }
      made = key; ranges = r; vb?.destroy(); vb = v.length ? device.createBuffer({ size: v.length * 4, usage: U.VERTEX | U.COPY_DST }) : null; if (vb) device.queue.writeBuffer(vb, 0, new Float32Array(v));
    }
    let o = 0; for (const r of ranges) { r.first = o; for (const a of shown) if (a.kind.id === r.id) o = place(a, a.kind.shape, o); r.count = o - r.first; }
    count = o; if (o) device.queue.writeBuffer(ib, 0, inst, 0, o * FLOATS);
  }
  function build() {
    samples = gpu.samples();
    const module = device.createShaderModule({ label: "added", code: aquatic ? gpu.common + `const MSAA=${samples};` + VS("g.vp", "g.cam.w") + FS_AQUATIC : FS_SCENE });
    pipe = device.createRenderPipeline({
      label: "added", layout: aquatic ? gpu.layout : "auto",
      vertex: { module, entryPoint: "vsAdd", buffers: [{ arrayStride: STRIDE * 4, attributes: VERTEX }, { arrayStride: FLOATS * 4, stepMode: "instance", attributes: INSTANCE }] },
      fragment: { module, entryPoint: "fsAdd", targets: [{ format: gpu.format }] },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: { format: gpu.depth, depthWriteEnabled: true, depthCompare: "greater" },
      multisample: { count: samples },
    });
    if (!aquatic) { ub ||= device.createBuffer({ size: 144, usage: U.UNIFORM | U.COPY_DST }); group = device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ub } }] }); }
  }
  return {
    show, get count() { return count; },
    /** Only the one with this key, held at its home (or all again, with null), for a picture of it. phase: how far along
        its motion, in radians, for pictures of its motion that don't wait for the world's clock */
    focus(key, phase = 0) { solo = key; step = phase; show(last); },
    /** In the world's main pass. U: a scene's 36 floats (view and projection, eye and time, light and fog) */
    draw(pass, u) {
      if (!count || !vb) return;
      if (!pipe || samples !== gpu.samples()) build();
      pass.setPipeline(pipe); if (!aquatic) { device.queue.writeBuffer(ub, 0, u); pass.setBindGroup(0, group); }
      pass.setVertexBuffer(0, vb); pass.setVertexBuffer(1, ib);
      for (const r of ranges) if (r.count) pass.draw(r.n, r.count, r.from, r.first);
    },
  };
}

// ---- A drawing made solid: each part rounded out on both sides, more where it's wider, as a cut-out would be if it were
// blown up (a circle becomes a ball, a trunk a log, a fin stays thin). depth is how round, from flat (0) to round (1). A
// part that lies on the first (a marking, an eye) follows the first's surface. Made once for each kind.
const DEPTH = { swim: .55, crawl: .5, sway: 1, pulse: .9, hover: .6 };
const lin = (h, k) => (parseInt(h.length === 4 ? h[k / 2 + 1].repeat(2) : h.slice(k + 1, k + 3), 16) / 255) ** 2.2;
const toEdge = (p, poly) => { // how far a point is from a polygon's outline
  let d = 1e9;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l, 0, 1) : 0; d = min(d, hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)); }
  return d;
};
const within = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const dome = (d, R, k) => k * sqrt(max(0, 2 * R * d - d * d)); // a circle's ball, at d from its edge
function solidOf(s) {
  const low = s.motion === "sway" || (s.motion === "crawl" && s.view === "side"), k0 = s.depth ?? (s.view === "top" ? .35 : DEPTH[s.motion]);
  const flat = (pts) => pts.map(([x, y]) => [(x - 50) / 100, low ? (100 - y) / 100 : (50 - y) / 100]), body = flat(s.parts[0].pts), out = [];
  let bodyR = 0;
  s.parts.forEach((q, pi) => {
    const pts = flat(q.pts), tri = triangulate(pts); if (!tri.length) return;
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), y0 = min(...ys), y1 = max(...ys), n = clamp(Math.round(min(max(...xs) - min(...xs), y1 - y0) * 30), 3, 6);
    const V = [], F = [], seen = new Map(), at = (x, y) => { const key = Math.round(x * 2e4) + "," + Math.round(y * 2e4); let i = seen.get(key); if (i == null) { i = V.length; V.push([x, y]); seen.set(key, i); } return i; };
    for (let t = 0; t < tri.length; t += 3) { // each triangle in n × n, the same along an edge two of them share
      const [A, B, C] = [pts[tri[t]], pts[tri[t + 1]], pts[tri[t + 2]]], g = (i, j) => at(A[0] + (B[0] - A[0]) * i / n + (C[0] - A[0]) * j / n, A[1] + (B[1] - A[1]) * i / n + (C[1] - A[1]) * j / n);
      for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) { F.push([g(i, j), g(i + 1, j), g(i, j + 1)]); if (j < n - i - 1) F.push([g(i + 1, j), g(i + 1, j + 1), g(i, j + 1)]); }
    }
    const d = V.map((p) => toEdge(p, pts)), R = max(...d, 1e-4); if (!pi) bodyR = R;
    const on = pi > 0 && within([xs.reduce((a, b) => a + b) / xs.length, ys.reduce((a, b) => a + b) / ys.length], body), k = on ? k0 * .25 : k0;
    const H = V.map((p, i) => (on && within(p, body) ? dome(toEdge(p, body), bodyR, k0) + .004 : on ? .004 : 0) + dome(d[i], R, k));
    // Both sides. Its rim is one edge for both, unless it lies on the first
    const P = [], made = new Map(), ix = (i, side) => { const key = !on && d[i] < 1e-7 ? "r" + i : side + ":" + i; if (!made.has(key)) { made.set(key, P.length); P.push([V[i][0], V[i][1], side * H[i]]); } return made.get(key); };
    const faces = []; for (const f of F) { faces.push(f.map((i) => ix(i, 1))); faces.push([f[0], f[2], f[1]].map((i) => ix(i, -1))); }
    const N = P.map(() => [0, 0, 0]);
    for (const [a, b, c] of faces) { const u = [0, 1, 2].map((j) => P[b][j] - P[a][j]), v = [0, 1, 2].map((j) => P[c][j] - P[a][j]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const i of [a, b, c]) for (let j = 0; j < 3; j++) N[i][j] += m[j]; }
    const c0 = [0, 2, 4].map((i) => lin(q.color, i)), c1 = [0, 2, 4].map((i) => lin(q.color2, i)), ac = q.accent ? [0, 2, 4].map((i) => lin(q.accent, i)) : c0.map((c) => c * .45), more = [...ac, TEXTURES.indexOf(q.texture), q.shine];
    for (const f of faces) for (const i of f) { const [x, y, z] = P[i], l = hypot(...N[i]); if (l < 1e-12) { N[i] = [0, 0, z < 0 ? -1 : 1]; } const L = l < 1e-12 ? 1 : l, g = y1 > y0 ? (y1 - y) / (y1 - y0) : 0; out.push(x, y, z, N[i][0] / L, N[i][1] / L, N[i][2] / L, ...c0.map((c, j) => c + (c1[j] - c) * g), ...more); }
  });
  return out;
}

/** A polygon's triangles, by cutting off its ears: indices into pts */
function triangulate(pts) {
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const idx = pts.map((_, i) => i); if (area < 0) idx.reverse();
  const out = [];
  while (idx.length > 3) {
    let cut = -1;
    for (let i = 0; i < idx.length && cut < 0; i++) {
      const p = idx[(i + idx.length - 1) % idx.length], c = idx[i], n = idx[(i + 1) % idx.length], A = pts[p], B = pts[c], C = pts[n];
      if (cr(A, B, C) <= 1e-9) continue;
      if (idx.some((j) => j !== p && j !== c && j !== n && cr(A, B, pts[j]) >= 0 && cr(B, C, pts[j]) >= 0 && cr(C, A, pts[j]) >= 0)) continue;
      out.push(p, c, n); cut = i;
    }
    if (cut < 0) break; // it crosses itself: the rest is left out
    idx.splice(cut, 1);
  }
  if (idx.length === 3) out.push(...idx);
  return out;
}

// ---- A review, on this computer: a picture of it (render) goes to the bridge, a critic that sees only that picture lists
// what's wrong with it, and a designer revises its description to fix that. Up to three rounds, until the critic finds
// nothing above minor. Each is an unspoken question to the talk circle's Claude (VoiceChat.consult), a run of the Claude Code
// CLI of its own, so the critic knows nothing of how it was made. The pictures stay in the added folder. A new one is
// reviewed as it's added; one that's there when the person asks to refine it, with their notes, which the critic checks too.
const ROUNDS = 3;
const voice = () => { try { return window.VoiceChat || (parent !== window ? parent.VoiceChat : null); } catch { return null; } }; // a scene's is its page's

/** A picture of one alone, held at its home: from both sides, three-quarters and above, then four moments of its motion from
    its side, as a canvas of 4 × 2 views. sheet(views, { cols, w, h, zoom, size }) is the world's: views ([eye, at] each) taken
    into one canvas of tiles, at most zoom, so that size (its meters) fits */
export async function portraitOf(a, { flat, field, sheet }) {
  const s = a.kind.shape; if (!s || !flat) return null;
  const up = s.motion === "sway" || (s.motion === "crawl" && s.view === "side") ? s.size * .45 : 0, c = [a.at[0], a.at[1] + up, a.at[2]];
  const y = (a.seed % 1) * 2 * PI, T = [cos(y), 0, sin(y)], S = [-T[2], 0, T[0]], d = s.size * 1.3 + .4; // close, so little comes between
  const seen = (p) => { for (let t = .08; t < .8; t += .06) if (field(p[0] + (c[0] - p[0]) * t, p[1] + (c[1] - p[1]) * t, p[2] + (c[2] - p[2]) * t) < .15) return false; return true; }; // nothing solid between
  const eye = (x, h, z) => { let open = null; for (let k = 1; k > .25; k -= .1) { const p = [c[0] + x * d * k, c[1] + h * d * k, c[2] + z * d * k]; if (field(...p) > .3) { if (seen(p)) return p; open ||= p; } } return open || [c[0] + x * d * .3, c[1] + h * d * .3, c[2] + z * d * .3]; };
  const side = eye(S[0], .12, S[2]), poses = [side, eye(-S[0], .12, -S[2]), eye((S[0] + T[0]) * .7, .4, (S[2] + T[2]) * .7), eye(S[0] * .25, 1.15, S[2] * .25)];
  flat.focus(a.key);
  try { // its motion: the same view at four points of its stroke (the layer's phase, so it doesn't wait for the world's clock)
    const W = 420, H = 280, out = document.createElement("canvas"), x = out.getContext("2d"), o = { w: W, h: H, zoom: 1.7, size: s.size };
    out.width = 4 * W; out.height = 2 * H;
    x.drawImage(await sheet(poses.map((p) => [p, c]), { ...o, cols: 4 }), 0, 0);
    for (let i = 0; i < 4; i++) { flat.focus(a.key, i * PI / 2); x.drawImage(await sheet([[side, c]], { ...o, cols: 1 }), i * W, H); }
    return out;
  } finally { flat.focus(null); }
}
let reviewing = null; // the card of the one being reviewed
// New ones waiting their turn: added while another is looked over, or before the talk circle is ready. Each is looked
// over as soon as it can be, so every new one gets its card without being asked for again
const waiting = [];
let tries = 0, timer = 0;
function next() {
  clearTimeout(timer); if (reviewing || !waiting.length) return;
  if (typeof voice()?.consult !== "function") { if (tries++ < 60) timer = setTimeout(next, 1000); else { console.info("added: the talk circle wasn't ready, so", waiting.map((j) => j.kind.name).join(", "), "wasn't looked over"); waiting.length = tries = 0; } return; }
  tries = 0; const job = waiting.shift();
  if (!job.assets.kinds.includes(job.kind)) return next(); // deleted, or changed, while it waited
  review(job);
}
const wants = (notes) => (notes ? ` The person who added it asked for this: "${notes}". Where it isn't so, that's MAJOR.` : "");
const critic = (file, kind, notes) => `(From the page, not spoken.) You're a visual critic. Read the picture at ${file} and nothing else: no code, no notes, no other file. It's "${kind.name}"${kind.shape.says ? ` (${kind.shape.says})` : ""}, added to a 3D world as a living, moving thing. Its top row shows it from both sides, three-quarters and above; its bottom row, four moments of its motion. Judge only it, not the world around it (kelp or rock in front of a view is the world's).${wants(notes)} List what's wrong with how it looks, the most important first, each on its own line and concrete: where, what's wrong, and what it should be. Look at its silhouette and proportions, its anatomy, how its parts sit together, its colors and textures, its light, and any shimmer, aliasing, popping or banding. Mark each MAJOR or MINOR. If nothing is above minor, reply only: NONE ABOVE MINOR.`;
const designer = (world, kind, defects, notes) => `(From the page, not spoken.) ${notes ? `The person asked for this change to "${kind.name}": "${notes}". Keep to that first.\n\n` : ""}A visual critic looked at "${kind.name}" in the 3D world and found:\n${defects}\n\nIts description now:\n${JSON.stringify(saved(kind.shape))}\n\nRevise the description to fix those: keep what works, and change its parts, colors, textures, depth or motion where ${notes ? "the person and " : ""}the critic say${notes ? "" : "s"}. Don't read any files: the format is as above, parts in a 100 by 100 box with y down, facing right, the body first and the eye last, each a polygon (3 to 64 points whose edges don't cross) or a circle, rounded into a solid as it's added, with a texture (scales, spots, stripes, mottled or bark), an accent and a shine; at most 12 parts. Write only the ${world}_add action, with "name": "${kind.name}" and the whole revised description, its parts included.`;
/** The critic's reply as its findings: { level: "major" | "minor" | "", text } */
const findings = (t) => t.split(/\n+/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").replace(/\*\*|__|`/g, "").trim()).filter(Boolean).map((l) => {
  const m = /\b(MAJOR|MINOR)\b/.exec(l); if (!m) return { level: "", text: l };
  return { level: m[1].toLowerCase(), text: (l.slice(0, m.index).replace(/[\s([]+$/, "") + " " + l.slice(m.index + 5).replace(/^[\])]?\s*[:.—–-]?\s*/, "")).trim().replace(/^[:.—–-]\s*/, "") };
});
/** What a revision changed, in a few words */
function changed(a, b) {
  const out = [], p = (s) => JSON.stringify(written(s.parts));
  if (p(a) !== p(b)) out.push(`its drawing (${b.parts.length} part${b.parts.length > 1 ? "s" : ""}${b.parts.length !== a.parts.length ? `, was ${a.parts.length}` : ""})`);
  for (const f of ["motion", "view", "size", "speed", "count", "wave", "depth"]) if (a[f] !== b[f] && b[f] != null) out.push(`${f} ${a[f] ?? "–"} to ${b[f]}`);
  return out.length ? "Revised " + out.join(", ") : "The revision changed nothing";
}

const CARD_CSS = `
#added-review { position: absolute; top: 58px; right: 14px; z-index: 40; box-sizing: border-box; width: min(360px, calc(100% - 28px)); max-height: calc(100% - 210px); overflow: auto; padding: 12px 14px 14px;
  border: 1px solid #ffffff1f; border-radius: 14px; background: rgba(12, 18, 28, .88); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); box-shadow: 0 8px 30px #0009;
  color: #e8f1f8; font: 13px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; text-align: left; transition: width .25s, opacity .4s; }
#added-review.wide { width: min(780px, calc(100% - 28px)); }
#added-review.fade { opacity: 0; }
#added-review header { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
#added-review h3 { flex: 1; margin: 0; color: inherit; font-size: 14px; font-weight: 600; line-height: 1.3; }
#added-review header button { flex: none; height: 26px; padding: 0 10px; border: 1px solid #ffffff38; border-radius: 13px; background: #ffffff14; color: inherit; font: inherit; font-size: 12px; cursor: pointer; }
#added-review header .ar-close { width: 26px; padding: 0; font-size: 16px; line-height: 1; }
#added-review header button:hover { background: #1f7fb6; border-color: #8fe6ff; }
#added-review header button:focus-visible, #added-review .ar-pic:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.ar-rounds { display: flex; gap: 6px; margin-bottom: 10px; }
.ar-rounds i { flex: 1; height: 4px; border-radius: 2px; background: #ffffff22; transition: background .3s; }
.ar-rounds i.done { background: #3fa9dd; } .ar-rounds i.on { background: #8fe6ff; }
.ar-pic { display: block; box-sizing: border-box; width: 100%; aspect-ratio: 3 / 1; border-radius: 8px; background: #000; object-fit: cover; cursor: zoom-in; }
.wide .ar-pic { cursor: zoom-out; }
.ar-thumbs { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.ar-thumbs:empty, .ar-thumbs [hidden] { display: none; }
.ar-thumbs button { display: grid; gap: 2px; padding: 0; border: 0; background: none; color: #a9bccb; font-family: inherit; font-size: 11px; line-height: 1.2; cursor: pointer; opacity: .65; }
.ar-thumbs button.on, .ar-thumbs button:hover { opacity: 1; color: #e8f1f8; }
.ar-thumbs img { width: 66px; height: 22px; border-radius: 4px; object-fit: cover; outline: 1px solid transparent; }
.ar-thumbs button.on img { outline-color: #8fe6ff; }
.ar-asked { margin: 10px 0 0; color: #cfe3f0; font-style: italic; }
.ar-status { display: flex; align-items: center; gap: 8px; margin: 10px 0 4px; color: #a9d8f0; }
.ar-status.busy::before { content: ""; flex: none; width: 10px; height: 10px; border: 2px solid #8fe6ff44; border-top-color: #8fe6ff; border-radius: 50%; animation: ar-spin .8s linear infinite; }
@keyframes ar-spin { to { transform: rotate(1turn); } }
@media (prefers-reduced-motion: reduce) { .ar-status.busy::before { animation: none; border-color: #8fe6ff; } }
.ar-log details { margin-top: 8px; border-top: 1px solid #ffffff17; padding-top: 6px; }
.ar-log summary { color: #cfdde8; cursor: pointer; font-weight: 600; }
.ar-text { margin-top: 6px; max-height: 10em; overflow: auto; color: #cfdde8; white-space: pre-wrap; }
.ar-text:empty { display: none; }
.ar-list { display: grid; gap: 6px; margin: 6px 0 0; padding: 0; list-style: none; }
.ar-list li { display: grid; grid-template-columns: 44px 1fr; gap: 8px; align-items: start; }
.ar-list b { padding: 1px 0; border-radius: 8px; background: #ffffff1a; color: #cfdde8; font-size: 10px; font-weight: 600; letter-spacing: .04em; text-align: center; }
.ar-list b.major { background: #c4502f; color: #fff; }
.ar-list li.plain { grid-template-columns: 1fr; color: #a9bccb; }
.ar-note { margin: 6px 0 0; color: #9fe6b8; }`;

/** The card that shows a review as it goes, at the upper right of the world. One at a time */
function reviewCard(layer) {
  document.getElementById("added-review")?.remove();
  if (!document.getElementById("added-review-css")) { const st = document.createElement("style"); st.id = "added-review-css"; st.textContent = CARD_CSS; document.head.append(st); }
  const el = document.createElement("section"), ctl = new AbortController(), pics = []; el.id = "added-review"; el.setAttribute("aria-live", "polite");
  el.innerHTML = `<header><h3></h3><button type="button" class="ar-stop" title="Stop the review, and keep it as it is now">Stop</button><button type="button" class="ar-close" aria-label="Close" title="Close. The review goes on">×</button></header>
<div class="ar-rounds">${"<i></i>".repeat(ROUNDS)}</div><img class="ar-pic" tabindex="0" alt="It from both sides, three-quarters and above, and four moments of its motion" title="Click to see it larger" hidden><div class="ar-thumbs"></div>
<p class="ar-asked" hidden></p><p class="ar-status"></p><div class="ar-log"></div>`;
  if (layer === document.body) el.style.position = "fixed";
  layer.append(el);
  const $ = (q) => el.querySelector(q), pic = $(".ar-pic"), thumbs = $(".ar-thumbs");
  let open = true, log = null, list = null, text = null, round = 0, fade = 0, done = false;
  const big = () => el.classList.toggle("wide");
  pic.addEventListener("click", big); pic.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); big(); } });
  const close = () => { open = false; clearTimeout(fade); el.remove(); for (const u of pics) URL.revokeObjectURL(u); };
  $(".ar-close").addEventListener("click", close);
  $(".ar-stop").addEventListener("click", () => card.stop());
  el.addEventListener("pointerenter", () => { clearTimeout(fade); el.classList.remove("fade"); });
  el.addEventListener("pointerleave", () => { if (done) later(); });
  const later = () => { clearTimeout(fade); fade = setTimeout(() => { el.classList.add("fade"); fade = setTimeout(close, 500); }, 30000); };
  const view = (u, b) => { pic.src = u; pic.hidden = false; for (const t of thumbs.children) t.classList.toggle("on", t === b); };
  const card = {
    signal: ctl.signal, get stopped() { return ctl.signal.aborted; }, get shown() { return open; }, why: "",
    stop(why = "") { this.why = why; ctl.abort(); this.status("Stopping", true); },
    title(t) { $("h3").textContent = t; },
    asked(n) { const a = $(".ar-asked"); a.hidden = !n; a.textContent = n ? `“${n}”` : ""; },
    round(r) {
      round = r; [...$(".ar-rounds").children].forEach((i, k) => { i.className = k < r - 1 ? "done" : k === r - 1 ? "on" : ""; });
      for (const d of el.querySelectorAll(".ar-log details")) d.open = false;
      log = document.createElement("details"); log.open = true; log.innerHTML = `<summary>Round ${r}</summary><ul class="ar-list"></ul><div class="ar-text"></div>`;
      $(".ar-log").append(log); list = log.querySelector(".ar-list"); text = log.querySelector(".ar-text");
    },
    status(t, busy = true) { const s = $(".ar-status"); s.textContent = t; s.classList.toggle("busy", busy); },
    picture(blob, label = `Round ${round}`) {
      const u = URL.createObjectURL(blob), b = document.createElement("button"); pics.push(u);
      b.type = "button"; b.title = `${label}: its picture`; b.innerHTML = `<img alt=""><span></span>`; b.firstChild.src = u; b.lastChild.textContent = label;
      b.addEventListener("click", () => view(u, b)); thumbs.append(b); view(u, b);
      thumbs.firstChild.hidden = thumbs.children.length < 2;
    },
    critique(t, final) {
      if (!log) return;
      if (!final) { text.textContent = t; text.scrollTop = text.scrollHeight; return; }
      text.textContent = ""; list.replaceChildren();
      const all = /none above minor/i.test(t) ? [{ level: "", text: "Nothing above minor" }] : findings(t);
      for (const f of all) { const li = document.createElement("li"); if (f.level) { li.innerHTML = `<b class="${f.level}"></b><span></span>`; li.firstChild.textContent = f.level.toUpperCase(); li.lastChild.textContent = f.text; } else { li.className = "plain"; li.textContent = f.text; } list.append(li); }
      const n = (l) => all.filter((f) => f.level === l).length, major = n("major"), minor = n("minor");
      log.firstChild.textContent = `Round ${round}: ` + (major || minor ? [major && `${major} major`, minor && `${minor} minor`].filter(Boolean).join(", ") : "nothing above minor");
    },
    note(t) { if (!log) return; const p = document.createElement("p"); p.className = "ar-note"; p.textContent = t; log.append(p); },
    end(t) {
      done = true; $(".ar-stop").hidden = true; this.status(t, false);
      [...$(".ar-rounds").children].forEach((i, k) => { i.className = k < round ? "done" : ""; });
      if (!el.matches(":hover")) later();
    },
  };
  return card;
}
const parts = (t) => (t.match(/"(?:points|circle)"/g) || []).length;
const jpeg = (canvas) => new Promise((r) => canvas.toBlob(r, "image/jpeg", .88));

async function review({ world, kind, asset, added, assets, render, say, layer, notes = "" }) {
  const V = voice(); if (reviewing || !local || !render || typeof V?.consult !== "function") return;
  const card = reviewing = reviewCard(layer || document.body), lower = kind.name.toLowerCase(); card.id = kind.id; card.name = lower;
  const tell = (t) => { if (!card.shown) try { say?.(t); } catch { } };
  const ask = async (q, tools, ok, onText) => { for (let i = 0; i < 2 && !card.stopped; i++) { const r = await V.consult(q, tools, { onText, signal: card.signal }); if (ok(r)) return r; } return null; }; // once more, after a run that timed out
  card.title(`${notes ? "Refining" : "Looking over"} the ${lower}`); card.asked(notes);
  let end = "", fresh = false;
  try {
    for (let round = 1; round <= ROUNDS && !card.stopped; round++) {
      if (!assets.placed().includes(asset)) { end = `The ${lower} was removed`; break; }
      card.round(round); tell(`Looking over the ${lower}: ${round} of ${ROUNDS}`); fresh = false;
      card.status("Taking its picture");
      const canvas = await render(asset); if (!canvas) { end = "Its picture couldn't be taken"; break; }
      const blob = await jpeg(canvas); card.picture(blob);
      const up = await fetch(BRIDGE + "?page=" + encodeURIComponent(page.pathname) + "&image=" + `${kind.id}-review-${round}.jpg`, { method: "POST", body: blob }).catch(() => null);
      const file = up?.ok && (await up.json().catch(() => ({}))).file;
      if (!file) { end = "The picture couldn't be saved for the critic. Restart the talk circle's bridge (engine/server/local-bridge.mjs)"; break; }
      card.status("The critic is looking at it");
      const seen = (await ask(critic(file, kind, notes), [], (r) => r?.text?.trim(), (t) => card.critique(t)))?.text?.trim();
      if (card.stopped) break;
      if (!seen) { end = `No answer from the critic, so the ${lower} stays as it is`; break; }
      card.critique(seen, true); console.info(`[${world}] review ${round} of ${kind.name}:`, seen);
      if (/none above minor/i.test(seen) || !/major/i.test(seen)) { end = `The ${lower} is done`; break; }
      tell(`Refining the ${lower}: ${round} of ${ROUNDS}`); card.status("The designer is revising it");
      const call = (await ask(designer(world, kind, seen, notes), [world + "_add"], (r) => r?.actions?.some((a) => a.name === world + "_add" && a.input?.parts),
        (t) => card.status(`The designer is revising it: ${parts(t)} part${parts(t) === 1 ? "" : "s"} so far`)))?.actions?.find((a) => a.name === world + "_add");
      if (card.stopped) break;
      if (!call) { end = `No revision came back, so the ${lower} stays as it was`; break; }
      const next = added.revise(kind, call.input, assets); if (!next) { end = "The revision couldn't be drawn, so it stays as it was"; break; }
      card.note(changed(kind.shape, next.shape)); kind = next; fresh = true;
      if (round === ROUNDS) end = `The ${lower} is done, after ${ROUNDS} rounds`;
    }
    if (fresh && !card.stopped && assets.placed().includes(asset)) { card.status("Taking its picture as it is now"); const c = await render(asset); if (c) card.picture(await jpeg(c), "Now"); }
  } catch (e) { console.warn(world, "review", e); end = "The review stopped: " + e.message; } finally {
    reviewing = null; end = card.stopped ? card.why || `Stopped. The ${lower} stays as it is now` : end || `The ${lower} is done`; card.end(end); tell(end); setTimeout(next); // the next one waiting
  }
}

/** The page tools for adding them and refining them, beside the world's others (assets.js worldTools) */
export function shapeTool(o) { // an error here is kept for the Assets panel's menu to show, instead of leaving it without refine
  try { setUp(o); } catch (e) { console.warn(o.world, "shapeTool", e); if (o.assets) o.assets.refineError = e.message || String(e); }
}
function setUp({ world, what, tool, assets, added, panels, render, say }) {
  if (!assets) return;
  if (!added) { assets.refineError ||= "what's been added didn't load"; return; }
  assets.forget = added.forget; // what Delete in the Assets panel's menu (assets.js drop) forgets
  const str = (description) => ({ type: "string", description }), n = (description, minimum, maximum) => ({ type: "number", minimum, maximum, description });
  // Why one can't be looked over now, or "": checked as it starts, so the tools are listed (and the menu offered) either way
  const never = () => !render ? "This world can't take its pictures"
    : !local ? `Refining is on the developer's computer (localhost or a .localhost name, not ${page.hostname}), with the talk circle's local bridge` : "";
  const cannot = () => never() || (typeof voice()?.consult !== "function" ? "Refining needs the talk circle, which isn't ready on this page yet. Open it, then try again" : "");
  const can = () => !cannot(), layer = panels?.layer;
  if (render) { assets.refine = Object.assign(refine, { ok: can, why: cannot, busy: () => !!reviewing }); assets.refineSet = true; delete assets.refineError; console.info(`[${world}] refine is set up` + (cannot() ? `, but can't start now: ${cannot()}` : "")); } // before the tools, so the menu has it either way
  else assets.refineError = "this world can't take pictures of what's added";
  tool({
    name: world + "_add",
    description: `Adds an animal, plant or other thing to ${what}, in view of the camera, moving as it would. Name one it has: ` + assets.kinds.map((k) => k.name).join(", ") + `. Change one by giving what's different (its color, size, how many) with a new name, or make a new one with its parts: polygons and circles in a 100 by 100 box, as in an SVG, facing right, which are rounded into a solid. /project/goals/world/ADDED.md explains them, with examples. Use it when the person asks to add or put something there, with what they said about it.`,
    inputSchema: {
      type: "object", required: ["name"], additionalProperties: false, properties: {
        name: str("What it's called, such as Fish or Blue tang"), like: str("One it has, to start from, when the name is new"),
        count: n("How many, together", 1, 12), size: n("Meters across its drawing", .05, 30), speed: n("Times its usual pace", 0, 4),
        color: str("Its body's color, as #rrggbb"), color2: str("Its body's color at the bottom, as #rrggbb"),
        motion: { type: "string", enum: MOTIONS, description: "swim (loops through the open), crawl (on the ground), sway (rooted), pulse (rising and sinking), hover" },
        view: { type: "string", enum: ["side", "top"], description: "Which side its drawing shows. top: seen from above, such as a ray or a starfish" },
        keep: { type: "string", enum: ["open", "ground"], description: "In the open, or on the ground or seabed" },
        wave: n("How much its body bends as it moves", 0, 1), depth: n("How round its drawing is made, from flat (0) to round (1)", 0, 1), says: str("A caption, such as: a blue tang, grazing on algae"),
        parts: { type: "array", maxItems: 12, description: "Its drawing, the body first. Each a polygon (points) or a circle", items: { type: "object", additionalProperties: false, properties: { points: str("x,y x,y ... (3 to 64 points)"), circle: str("cx,cy,r"), color: str("#rrggbb"), color2: str("#rrggbb at its bottom"), texture: { type: "string", enum: TEXTURES, description: "Its surface: scales, spots, stripes, mottled (skin, coral, leaves) or bark" }, accent: str("#rrggbb of the texture's marks"), shine: n("From matte (0) to wet or glossy (1)", 0, 1) } } },
      },
    },
    execute(input = {}) {
      const back = assets.gone?.length && added.find(assets.gone, input.like || input.name); // deleted from the list, and asked for again
      if (back) assets.restore(back.id);
      const plain = added.find(assets.kinds.filter((k) => !k.shape), input.like || input.name); // one of the world's own models
      const { kind, made } = plain && !input.parts ? { kind: plain, made: false } : added.make(input, assets.kinds);
      if (made && !assets.kinds.includes(kind)) { assets.kinds.push(kind); assets.restore?.(kind.id); } // a new one by a deleted one's id
      const a = assets.add(kind.id); panels.refresh();
      if (!a) throw new Error(`There's no room for ${kind.name} in view, or there are enough of them`);
      // Something new is looked over and refined on its card right away, or as soon as it can be (next, above)
      const why = made ? never() : "", after = made && !why && (reviewing ? `the ${reviewing.name} is done` : waiting.length ? "the others waiting are done" : typeof voice()?.consult !== "function" ? "the talk circle is ready" : "");
      if (made && !why) { waiting.push({ world, kind, asset: a, added, assets, render, say, layer }); next(); }
      else if (why) console.info(`[${world}] ${kind.name} wasn't looked over:`, why);
      return `${a.name} was added` + (made ? ", made from its description" : "") + (made && !why ? (after ? `. It'll be looked over and refined once ${after}, on a card at the upper right.` : ". It's being looked over and refined, as the card at the upper right shows.") : why ? `. It wasn't looked over: ${why}. The ${world}_refine action, or Review and refine in its ⋮ menu in the Assets panel, starts it.` : ".");
    },
  }, "Add something", { name: () => assets.kinds.map((k) => k.name), like: () => assets.kinds.filter((k) => k.shape).map((k) => k.name) }); // the Interaction tab's choices
  if (!render) return;
  /** One that's there, looked over and refined, with what the person wants changed */
  function refine(name, notes = "") {
    const kind = added.find(assets.kinds, name);
    if (!kind) throw new Error(`There's no ${name || "one by that name"} here to refine`);
    if (!kind.shape) throw new Error(`The ${kind.name.toLowerCase()} is one of the world's own models, which can't be refined. Add a new one with its parts instead`);
    const why = cannot(); if (why) throw new Error(why);
    if (reviewing) throw new Error("Something is being looked over now. Ask again when it's done, or stop it on its card");
    const a = assets.placed().find((x) => x.kind.id === kind.id && x.on) || assets.add(kind.id); panels.refresh();
    if (!a) throw new Error(`There's no room for a ${kind.name.toLowerCase()} in view, to look at it`);
    review({ world, kind, asset: a, added, assets, render, say, layer, notes: String(notes || "").trim().slice(0, 600) });
    return `The ${kind.name} is being looked over and refined${notes ? ", with what was asked" : ""}, as the card at the upper right shows.`;
  }
  tool({
    name: world + "_refine",
    description: `Refines something that's in ${what}: a critic looks at a picture of it, and a designer revises its description, up to three rounds, shown on a card. Name one with a drawing: ` + assets.kinds.filter((k) => k.shape).map((k) => k.name).join(", ") + ` or one that was added. Give notes for what the person wants changed, in their words. Use it when the person asks to refine, improve, fix or change one that's there.`,
    inputSchema: { type: "object", required: ["name"], additionalProperties: false, properties: { name: str("Which one, such as Mermaid or Fish"), notes: str("What the person wants changed, such as: a longer tail, and brighter scales") } },
    execute(input = {}) { return refine(input.name, input.notes); },
  }, "Refine something", { name: () => assets.kinds.filter((k) => k.shape).map((k) => k.name) });
}
