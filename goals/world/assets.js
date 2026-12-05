/* Things a person adds to a 3D world page (its assets.csv: README.md explains the fields), placed from the Assets panel
   (panels.js) and kept in this browser's localStorage. Each one that's shown is a hotspot of the fly-through too (flythru.js),
   and something solid is an obstacle for it. How they're drawn and where there's room is the world's own assets.js.

   worldAssets({ world, url, flight, spot, drawing, changed, solid, more }) returns a promise of { kinds, placed, find, add, move, set, ... }
     spot      (kind, at, skip) => [x, y, z, yaw] where one fits: near at ([x, z], from the floorplan) or else in view, or null.
               skip is the one being moved, which isn't in its own way.
     drawing   (id) => an SVG of it
     changed   called with those that are shown, after any change
     solid     (asset) => { at, r } of what the flight has to go around, or null
     more      kinds made elsewhere (added.js), with their fields already set. More can be pushed onto kinds later.
   drop(id) deletes a kind from the list (the Assets panel's menu), with those of it that were added. One the world has of its
   own (a .csv's) is remembered as deleted, in localStorage <world>-deleted, and is in gone until restore brings it back. One
   made by a person is forgotten by forget(kind), which added.js sets: it returns what to bring back, or null. */

import { loadCsv } from "./csv.js";

export async function worldAssets({ world, url, flight, spot, drawing, changed, solid, more = [] }) {
  const KEY = world + "-assets", OFF = world + "-deleted";
  const every = (await loadCsv(url)).map((k) => ({ ...k, short: k.short || k.name, scale: Number(k.scale) || 1, max: Number(k.max) || 4, moves: k.moves === "true", distance: Number(k.distance) || 12 })).concat(more);
  let off = []; try { off = JSON.parse(localStorage.getItem(OFF)) || []; } catch { } if (!Array.isArray(off)) off = [];
  const kinds = every.filter((k) => !off.includes(k.id)), gone = every.filter((k) => off.includes(k.id));
  const order = every.map((k) => k.id), rank = (k) => { const i = order.indexOf(k.id); return i < 0 ? order.length : i; };
  const remember = () => { try { if (off.length) localStorage.setItem(OFF, JSON.stringify(off)); else localStorage.removeItem(OFF); } catch { } };
  const list = []; let count = 0;
  const kindOf = (id) => kinds.find((k) => k.id === id);
  function named() { // "Shark 2", when there are several. A name stays a thing's own while it's in the list
    for (const a of list) {
      if (a.name) continue;
      const k = kindOf(a.id); let n = 1;
      while (list.some((b) => b.n === n && b.id === a.id)) n++;
      a.n = n; a.name = n > 1 ? `${k.name} ${n}` : k.name; a.short = n > 1 ? `${k.short} ${n}` : k.short;
    }
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list.map(({ id, at, yaw, seed, on, n }) => ({ id, x: +at[0].toFixed(2), y: +at[1].toFixed(2), z: +at[2].toFixed(2), yaw: +yaw.toFixed(3), seed, on, n })))); } catch { } };
  const make = (k, p, more = {}) => { const a = { key: ++count, id: k.id, kind: k, at: [p[0], p[1], p[2]], yaw: p[3] || 0, seed: Math.random(), on: true, moves: k.moves, ...more }; list.push(a); return a; };
  function into(a) { // the flight's hotspot for it, with an at that's the thing's own, so it follows what moves
    if (!a.on) return flight.remove(a.name);
    flight.add({ name: a.name, short: a.short, kind: "to", at: a.at, moves: a.moves, distance: a.kind.distance, range: a.kind.distance * 4, height: a.moves ? 0 : 2, weight: 1.2, says: a.kind.says, asset: true });
  }
  function apply(...now) {
    changed(list.filter((a) => a.on));
    for (const a of now) { const s = solid?.(a); if (s) flight.recheck(s.at, s.r); }
    for (const a of now) if (list.includes(a)) into(a); else flight.remove(a.name);
    save();
  }
  let before = []; try { before = JSON.parse(localStorage.getItem(KEY)) || []; } catch { }
  for (const o of Array.isArray(before) ? before : []) { const k = kindOf(o.id); if (k && [o.x, o.y, o.z].every(Number.isFinite)) make(k, [o.x, o.y, o.z, o.yaw], { seed: o.seed || 0, on: o.on !== false, n: o.n, name: o.n > 1 ? `${k.name} ${o.n}` : o.n ? k.name : "", short: o.n > 1 ? `${k.short} ${o.n}` : k.short }); }
  named();
  return {
    kinds, drawing, gone,
    /** What's been added, the unchecked ones too */
    placed: () => list,
    find: (key) => list.find((a) => a.key === Number(key)),
    /** Puts what was kept in the world. Call it once the flight has its map. */
    begin() { if (list.length) apply(...list); },
    /** Adds one in view, or near a place on the floorplan. Null when there's no room, or enough of them. */
    add(id, at) {
      const k = kindOf(id); if (!k || list.filter((a) => a.id === id).length >= k.max) return null;
      const p = spot(k, at); if (!p) return null;
      const a = make(k, p); named(); apply(a); return a;
    },
    move(key, x, z) {
      const a = this.find(key), p = a && spot(a.kind, [x, z], a); if (!p) return false;
      const was = solid?.(a); a.at[0] = p[0]; a.at[1] = p[1]; a.at[2] = p[2]; a.moved = true; apply(a); if (was) flight.recheck(was.at, was.r); return true;
    },
    /** Shown in the world, or kept out of it (and still in the list) */
    set(key, on) { const a = this.find(key); if (a && a.on !== on) { a.on = on; apply(a); } },
    removeUnchecked() { const out = list.filter((a) => !a.on); for (const a of out) list.splice(list.indexOf(a), 1); apply(...out); },
    removeAll() { const out = list.splice(0); apply(...out); },
    /** Shown again as they are, after a kind of theirs changed (added.js revise) */
    refresh() { apply(...list); },
    /** By name ("Shark 2"), or "all". Returns how many. */
    remove(name) {
      const out = /^all$/i.test(name) ? [...list] : list.filter((a) => a.name.toLowerCase() === String(name).toLowerCase());
      for (const a of out) { list.splice(list.indexOf(a), 1); a.on = false; } if (out.length) apply(...out); return out.length;
    },
    /** Deletes a kind from the list, with those of it that were added. Returns { kind, back }: back when it can be brought back
        (restore), or null. */
    drop(id) {
      const k = kindOf(id); if (!k) return null;
      const out = list.filter((a) => a.id === id); for (const a of out) { list.splice(list.indexOf(a), 1); a.on = false; }
      kinds.splice(kinds.indexOf(k), 1);
      const back = this.forget ? this.forget(k) : k;
      if (back) { gone.push(back); if (!off.includes(id)) off.push(id); remember(); }
      apply(...out); return { kind: k, back };
    },
    /** Brings back what was deleted from the list: one by its id, or all of them. Returns those brought back. */
    restore(id) {
      const back = gone.filter((k) => id == null || k.id === id);
      off = id == null ? [] : off.filter((x) => x !== id); remember();
      for (const k of back) { gone.splice(gone.indexOf(k), 1); if (!kinds.some((x) => x.id === k.id)) kinds.push(k); }
      kinds.sort((a, b) => rank(a) - rank(b)); return back;
    },
    save,
  };
}

/** The page tools every world with assets and a flight has. tool is panels.js's. */
export function worldTools({ world, what, tool, flight, hotspots, assets, panels }) {
  const schema = (properties, required) => ({ type: "object", properties, required, additionalProperties: false });
  tool({
    name: world + "_fly_to", description: `Flies the camera of ${what} on this page to one of its hotspots, or through it: ` + hotspots.map((h) => h.name + (h.says ? ` (${h.says})` : "")).join("; ") + ". What a person has added can be named too, such as " + (assets?.kinds[0]?.name || "an asset") + ". Use it when the person asks to go to or see one of these.",
    inputSchema: schema({ hotspot: { type: "string", description: "Its name, as listed" } }, ["hotspot"]),
    execute: ({ hotspot } = {}) => { if (flight.visit(hotspot) || flight.jump(hotspot)) return `Flying to ${hotspot}.`; throw new Error(`There's no way to a hotspot named ${hotspot}`); },
  }, "Fly to a hotspot", { hotspot: () => [...hotspots, ...(assets?.placed().filter((a) => a.on) || [])].map((h) => h.name) });
  tool({
    name: world + "_flight", description: `Starts or stops the fly-through of ${what}, or sets its speed, from -1 (backward) to 3 times the usual.`,
    inputSchema: schema({ on: { type: "boolean" }, speed: { type: "number", minimum: -1, maximum: 3 } }, []),
    execute: ({ on, speed } = {}) => { if (Number.isFinite(speed)) flight.setSpeed(Math.min(3, Math.max(-1, speed))); if (on === true) flight.start(); if (on === false) flight.stop(); return `The fly-through is ${flight.on ? `on, at ${flight.speed}×` : "off"}.`; },
  }, "Fly-through");
  if (!assets) return;
  tool({
    name: world + "_add_asset", description: `Adds something to ${what}, in view of the camera: ` + assets.kinds.map((k) => `${k.id} (${k.says || k.name})`).join("; ") + ". Use it when the person asks to add, put or place one.",
    inputSchema: schema({ asset: { type: "string", enum: assets.kinds.map((k) => k.id) } }, ["asset"]),
    execute: ({ asset } = {}) => { const a = assets.add(asset); if (!a) throw new Error(assets.kinds.some((k) => k.id === asset) ? "There's no room for it in view, or there are enough of them" : "There's no asset named " + asset); panels.refresh(); return `${a.name} was added.`; },
  }, "Add an asset");
  tool({
    name: world + "_remove_asset", description: `Removes something a person added to ${what}, by its name (such as "${assets.kinds[0]?.name} 2"), or "all" of them.`,
    inputSchema: schema({ name: { type: "string" } }, ["name"]),
    execute: ({ name } = {}) => { const n = assets.remove(name || ""); if (!n) throw new Error(`Nothing named ${name} has been added`); panels.refresh(); return n > 1 ? `${n} were removed.` : `${name} was removed.`; },
  }, "Remove an asset", { name: () => ["all", ...assets.placed().map((a) => a.name)] });
}
