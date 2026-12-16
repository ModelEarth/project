import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COMPONENTS, FLOWS, INTAKES, PATHWAYS, STAGES, component, flow, flowPath, resolve } from './process-flow.js';
import { west, east, north, south, boundary } from './carlsbad-map.js';
import { groundAt, inside } from './geographic-scene.js';
import { addPlant, footprints, indoorFlows, LAMPS } from './plant-model.js';
import { WEATHER, atmosphere, bakeField, clock } from './environment.js';
import { Geometry, hit } from './geometry.js';
import { GROUPS, SOURCES, KINDS, atBaseline, comparison } from './calculations.js';
import { along, begins, gapOf, speedOf, trace } from './water-animation.js';
import { createStore, placeAt } from './component-interactions.js';
import { toScene } from './report-integration.js';
import { simulate, PRESETS, plantIntakeFor, productionFrom } from './model.js';
import { parseCsv } from '../../csv.js';
const csv = async (name) => parseCsv(await readFile(new URL(name, import.meta.url), 'utf8'));
const onMap = ([x, z]) => x >= west && x <= east && z >= north && z <= south;

test('components, flows, stages and pathways refer to each other', () => {
  const ids = [...COMPONENTS, ...FLOWS].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const c of COMPONENTS) for (const i of Object.keys(INTAKES)) {
    const r = resolve(c.id, i);
    assert.ok(r.name && r.about && onMap(r.label) && ['gis', 'pdf', 'illustrative'].includes(r.basis), c.id);
    for (const f of [...(r.in || []), ...(r.out || [])]) assert.ok(flow(f), `${c.id}: ${f}`);
    for (const [name, value, source] of r.specs || []) assert.ok(name && value && source?.url.startsWith('https://'), `${c.id}: ${name} has no source`);
  }
  const s = simulate(PRESETS.typical);
  for (const f of FLOWS) { assert.ok(component(f.from) && component(f.to) && s[f.flow] > 0, f.id); for (const a of f.after) assert.ok(flow(a)); }
  for (const s of STAGES) assert.equal(component(s.id).step, s.step);
  assert.deepEqual(new Set(Object.values(PATHWAYS).flat()), new Set(FLOWS.map((f) => f.id)));
});
test("each flow starts and ends where it says, and stays on the map", () => {
  for (const i of Object.keys(INTAKES)) for (const f of FLOWS) assert.ok(flowPath(f, i).every(onMap), f.id);
  const end = (id) => flowPath(flow(id), 'pdf').at(-1), start = (id) => flowPath(flow(id), 'pdf')[0];
  assert.ok(inside(end('seawater'), footprints.filters) && inside(start('filtered'), footprints.filters));
  assert.ok(inside(end('filtered'), footprints.ro) && inside(start('fresh'), footprints.ro) && inside(start('brine'), footprints.ro));
  assert.ok(flowPath(flow('fresh'), 'pdf').some((p) => inside(p, footprints.product)), 'drinking water goes through product storage');
  for (const id of ['brine', 'dilution']) assert.ok(inside(end(id), footprints.pond), id);
  assert.ok(inside(start('discharge'), footprints.pond)); assert.equal(placeAt(...end('discharge')), 'ocean');
  assert.equal(placeAt(...start('seawater')), 'lagoon');
});
test('the plant is on its mapped site', () => {
  assert.ok(footprints.ro.every((p) => groundAt(...p) > 5)); assert.ok(inside([71, 6], boundary));
  assert.deepEqual([placeAt(71, 6), placeAt(79, -36), placeAt(-88, -8), placeAt(-205, 34), placeAt(0, 96)], ['ro', 'filters', 'pond', 'ocean', 'encina']);
  const parts = {}; assert.deepEqual(addPlant((id, when = 'always') => (parts[`${id} ${when}`] ??= new Geometry())), { vessels: 2016, devices: 144 });
  for (const [k, g] of Object.entries(parts)) { assert.ok(g.v.length && g.v.every(Number.isFinite), k); assert.ok(component(k.split(' ')[0]), k); }
  assert.ok(hit(parts['ro shell'].v, [67, 60, 4], [0, -1, 0]) < 60, 'a ray from above meets the main roof');
});
test('water arrives in the order of the process', () => {
  const s = simulate(PRESETS.typical), at = begins(FLOWS.map((f) => ({ ...f, ...trace(f, 'pdf') })), s);
  assert.equal(at.seawater, 0); assert.ok(at.filtered > 0 && at.fresh > at.filtered && at.brine === at.fresh && at.discharge > at.brine);
});
test('arrows go the way the water flows, and more water means more of them, faster', () => {
  const r = trace(flow('seawater'), 'pdf'), [a, b] = [along(r, 100).at, along(r, 101)];
  assert.ok(b.at.reduce((s, v, i) => s + (v - a[i]) * b.way[i], 0) > .9);
  assert.ok(speedOf(249) > speedOf(50) && gapOf(249) < gapOf(50));
  for (const [id, pts] of indoorFlows()) { assert.ok(flow(id)); assert.ok(pts.every(([x, , z]) => inside([x, z], footprints.filters) || inside([x, z], footprints.ro)), id); }
});
test('seawater into the plant and drinking water made agree', () => {
  for (const recovery of [.4, .5, .55]) { const s = simulate({ ...PRESETS.typical, recovery, production: 40 }); assert.ok(Math.abs(plantIntakeFor(40, recovery) - s.plantIntake) < 1e-9 && Math.abs(productionFrom(s.plantIntake, recovery) - 40) < 1e-9); }
});
test('the light follows the hour', () => {
  const at = (hour, o) => atmosphere({ ...WEATHER, hour, ...o }), sum = (c) => c[0] + c[1] + c[2];
  assert.ok(at(12).night === 0 && at(0).night === 1 && sum(at(12).light) > 4 * sum(at(0).light));
  assert.ok(at(6).sun[0] > .9 && at(18).sun[0] < -.9, 'sunrise in the east, sunset in the west');
  assert.ok(at(18).horizon[0] > at(18).horizon[2] * 1.5, 'a warm sunset'); assert.ok(sum(at(12, { cloud: 1 }).light) < sum(at(12).light));
  for (let h = 0; h < 24; h += .05) for (const v of Object.values(at(h)).flat()) assert.ok(Number.isFinite(v));
  for (let h = 0; h < 24; h += .02) { const [a, b] = [at(h), at(h + .02)]; if (a.sun[0] * b.sun[0] < -.5) assert.ok(sum(a.light) + sum(b.light) < .05, `the sun and moon change places in the dark, at ${h}`); }
  assert.equal(clock(6.5), '06:30');
  const f = bakeField(LAMPS), cell = (x, z) => [...f.data.subarray(((z - north) * f.w + x - west) * 4, ((z - north) * f.w + x - west) * 4 + 4)];
  assert.deepEqual([cell(-230, 20)[1], cell(-230, 20)[2]], [255, 255]); assert.equal(cell(-40, -60)[2], 0); assert.equal(cell(60, 60)[1], 0);
});
test('a selection is shared, and bad ids are refused', () => {
  const store = createStore(), heard = []; store.on((_, c) => heard.push(c));
  store.pathway('fresh'); assert.deepEqual([...store.state.hidden].sort(), ['brine', 'dilution', 'discharge']);
  store.select('brine'); assert.ok(!store.state.hidden.has('brine')); store.select('ro'); assert.ok(store.state.open);
  assert.equal(heard.length, 3); store.select('ro'); assert.equal(heard.length, 3);
  assert.throws(() => store.select('reactor'), RangeError);
});
test('the data files match the components', async () => {
  const ids = new Set([...COMPONENTS, ...FLOWS].map((x) => x.id)), known = (r, name) => { for (const id of r.components.split(/\s+/)) assert.ok(ids.has(id), `${name}: ${id}`); };
  for (const r of await csv('data/reports.csv')) { known(r, r.title); assert.match(r.url, /^https:/); }
  const stations = await csv('data/stations.csv'); for (const s of stations) known(s, s.name);
  for (const s of stations.filter((x) => x.lat)) assert.ok(onMap(toScene(Number(s.lat), Number(s.lon))), s.name);
  for (const m of await csv('data/measurements.csv')) assert.ok(m.source && m.date && m.value && (ids.has(m.component) || stations.some((s) => s.name === m.station)));
  for (const h of await csv('hotspots.csv')) assert.ok(COMPONENTS.some((c) => c.name === h.name), h.name);
});

test('the formulas shown on the page give the model\'s numbers', () => {
  const rows = GROUPS.flatMap(([, l]) => l);
  for (const r of rows) { for (const id of r.sources || []) assert.ok(SOURCES[id], id); assert.ok(r.notes && r.unit); if (typeof r.kind === 'string') assert.ok(KINDS[r.kind]); }
  for (const recovery of [.4, .47, .5, .55]) for (const production of [20, 50, 60]) for (const dilution of [0, 195, 240]) for (const energyRecovery of [true, false]) {
    const s = simulate({ production, recovery, dilution, salinity: 34.2, energyRecovery });
    for (const r of rows) if (r.check) assert.ok(Math.abs(r.check(s) - r.value(s)) < 1e-6 * Math.max(1, r.value(s)), r.id);
  }
});
test('the baseline gives every flow in the order\'s 50 MGD example', () => {
  const s = simulate(PRESETS.typical); assert.ok(atBaseline(s)); assert.ok(!atBaseline(simulate(PRESETS.undiluted)));
  for (const c of comparison) assert.ok(Math.abs(s[c.key] - c.official) < 1e-9, c.name);
  const max = simulate(PRESETS.maximum); assert.equal(Math.round(max.discharge), 239); assert.ok(max.withinLimit && max.withinWaste);
  assert.equal(simulate({ ...PRESETS.maximum, recovery: .4 }).withinWaste, false);
});
