// What's selected and shown, shared by the 2D map, the 3D model and the panel: each changes it here, and hears when it changes.
import { boundary, ocean, stationGrounds } from './carlsbad-map.js';
import { COMPONENTS, FLOWS, INTAKES, PATHWAYS } from './process-flow.js';
import { groundAt, inside } from './geographic-scene.js';
import { footprints } from './plant-model.js';

const known = new Set([...COMPONENTS, ...FLOWS].map((x) => x.id));

export function createStore() {
  const state = { selected: null, view: '3d', intake: 'pdf', hidden: new Set(), playing: true, open: false, station: null }, heard = [];
  const change = (o) => { const changed = Object.keys(o).filter((k) => state[k] !== o[k]); if (!changed.length) return; Object.assign(state, o); for (const f of heard) f(state, changed); };
  return {
    state,
    /** f(state, the names of what changed) */
    on(f) { heard.push(f); },
    /** A component's or flow's id, or null for none. Selecting a hidden flow shows it. */
    select(id) {
      if (id !== null && !known.has(id)) throw new RangeError(`Unknown component or flow: ${id}`);
      const hidden = state.hidden.has(id) ? new Set([...state.hidden].filter((h) => h !== id)) : state.hidden;
      change({ selected: id, station: null, hidden, open: !!COMPONENTS.find((c) => c.id === id)?.open });
    },
    /** A monitoring station's name (report-integration.js), or null */
    station(name) { change({ selected: null, station: name }); },
    showFlow(id, on) { if (!PATHWAYS.all.includes(id)) throw new RangeError(`Unknown flow: ${id}`); const h = new Set(state.hidden); if (on) h.delete(id); else h.add(id); change({ hidden: h }); },
    /** all, fresh or brine */
    pathway(name) { const p = PATHWAYS[name]; if (!p) throw new RangeError(`Unknown pathway: ${name}`); change({ hidden: new Set(PATHWAYS.all.filter((f) => !p.includes(f))) }); },
    intake(name) { if (!INTAKES[name]) throw new RangeError(`Unknown intake: ${name}`); change({ intake: name }); },
    view(v) { if (v !== '2d' && v !== '3d') throw new RangeError('The view is 2d or 3d'); change({ view: v }); },
    play(on) { change({ playing: !!on }); },
    open(on) { change({ open: !!on }); },
  };
}

/** The component at a place on the ground or water, or null */
export function placeAt(x, z) {
  const p = [x, z];
  for (const id of ['ro', 'product', 'filters', 'intake-pumps', 'dilution-pumps']) if (inside(p, footprints[id])) return id;
  if (groundAt(x, z) < -.6) {
    if (inside(p, footprints.pond)) return 'pond';
    if (inside(p, ocean)) return 'ocean';
    return x < -80 && z > -12 ? 'outfall' : 'lagoon'; // the channel under Carlsbad Boulevard
  }
  return inside(p, stationGrounds) && !inside(p, boundary) ? 'encina' : null;
}
