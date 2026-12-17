// Writes ../carlsbad-map.js (building footprints and ground heights), ../carlsbad-aerial.jpg and ../floorplan.svg (the 2D plan).
//
//   node goals/world/water/desalination-san-diego/tools/fetch-map.mjs             fetches everything
//   node goals/world/water/desalination-san-diego/tools/fetch-map.mjs osm.json    uses a saved OpenStreetMap answer
//
// Footprints and shorelines: © OpenStreetMap contributors (ODbL 1.0), https://www.openstreetmap.org/copyright
// Ground heights: USGS 3DEP. Aerial: USDA NAIP from USGS The National Map. Both are public domain.
import { writeFile } from 'node:fs/promises';
import { osm, drawPlan } from '../../../osm-plan.mjs';

export const LAT0 = 33.1388, LON0 = -117.33695, UNIT = 2; // the scene's center, and meters in a scene unit
const MX = 111320 * Math.cos(LAT0 * Math.PI / 180), MZ = 110574;
const WEST = -262, EAST = 128, NORTH = -125, SOUTH = 125, STEP = 2, FLAT = 5; // the map's edges and the ground grid's spacing, in units; FLAT: meters, when there are no measured heights
const project = (lat, lon) => [(lon - LON0) * MX / UNIT, -(lat - LAT0) * MZ / UNIT];
const unproject = (x, z) => [LAT0 - z * UNIT / MZ, LON0 + x * UNIT / MX];
const out = (name) => new URL('../' + name, import.meta.url);

const data = await osm([WEST, NORTH, EAST - WEST, SOUTH - NORTH], unproject, { file: process.argv[2], pad: 20 });
const nodes = new Map(), ways = [];
for (const e of data.elements) {
  if (e.type === 'node') nodes.set(e.id, project(e.lat, e.lon));
  else if (e.type === 'way') ways.push({ ...e, p: e.nodes });
}
for (const w of ways) w.p = w.nodes.map((id) => nodes.get(id)).filter(Boolean);
const inside = ([x, z], r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [a, b] = r[i], [e, f] = r[j];
    if ((b > z) !== (f > z) && x < (e - a) * (z - b) / (f - b) + a) c = !c;
  }
  return c;
};

// ---- Buildings wholly on the map, as [OSM id, ring]
const round = (v) => Math.round(v * 100) / 100;
const buildings = ways.filter((w) => w.tags?.building && w.p.length > 3 && w.p.every(([x, z]) => x > WEST + 1 && x < EAST - 1 && z > NORTH + 1 && z < SOUTH - 1))
  .map((w) => [w.id, w.p.slice(0, -1).map((q) => q.map(round))]);
const boundary = ways.find((w) => w.tags?.water_works === 'desalination').p.slice(0, -1).map((q) => q.map(round));

// ---- The station's grounds, jetties, roads and railroad
function cut(ring) { // a polygon within the map's edges
  for (const [i, limit, sign] of [[0, WEST, -1], [0, EAST, 1], [1, NORTH, -1], [1, SOUTH, 1]]) {
    const from = ring; ring = [];
    from.forEach((b, k) => {
      const a = from.at(k - 1), ina = (a[i] - limit) * sign <= 0, inb = (b[i] - limit) * sign <= 0;
      if (ina !== inb) { const t = (limit - a[i]) / (b[i] - a[i]); ring.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      if (inb) ring.push(b);
    });
  }
  return ring.map((q) => q.map(round));
}
const byId = (id) => ways.find((w) => w.id === id).p.slice(0, -1);
const stationGrounds = cut(byId(26587762)), jetties = [501513180, 501513181].map((id) => cut(byId(id)));
// The ocean: west of the coastline, cut at the map's edges
const coastline = ways.find((w) => w.tags?.natural === 'coastline' && w.p.some(([x, z]) => x > WEST && x < EAST && z > NORTH && z < SOUTH)).p;
const ocean2d = cut([...coastline, [WEST - 2000, coastline.at(-1)[1]], [WEST - 2000, coastline[0][1]]]);

// ---- Ground heights (meters) on a grid, west to east then north to south
// From one 32-bit TIFF whose pixel centers are the grid's points.
const R = 6378137, merc = (lat, lon) => [R * lon * Math.PI / 180, R * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))];
const bounds = (pad = 0) => { const [s, w] = unproject(WEST - pad, SOUTH + pad), [n, e] = unproject(EAST + pad, NORTH - pad); return [...merc(s, w), ...merc(n, e)].join(','); };
const COLS = (EAST - WEST) / STEP + 1, ROWS = (SOUTH - NORTH) / STEP + 1, grid = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) grid.push([WEST + c * STEP, NORTH + r * STEP]);
function readTiff(buf) { // little-endian float32, uncompressed, in strips or tiles
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), tags = {};
  if (v.getUint16(0, true) !== 0x4949) throw new Error('3DEP: not a little-endian TIFF: ' + buf.subarray(0, 120));
  const ifd = v.getUint32(4, true), SIZE = { 3: 2, 4: 4 };
  for (let i = 0, n = v.getUint16(ifd, true); i < n; i++) {
    const at = ifd + 2 + i * 12, type = v.getUint16(at + 2, true), count = v.getUint32(at + 4, true);
    if (!SIZE[type]) continue;
    const from = SIZE[type] * count <= 4 ? at + 8 : v.getUint32(at + 8, true);
    tags[v.getUint16(at, true)] = Array.from({ length: count }, (_, k) => (type === 3 ? v.getUint16(from + k * 2, true) : v.getUint32(from + k * 4, true)));
  }
  const W = tags[256][0], H = tags[257][0], px = new Array(W * H).fill(null);
  if (tags[259][0] !== 1 || tags[258][0] !== 32) throw new Error('3DEP: unexpected TIFF encoding');
  const tw = tags[322]?.[0] || W, th = tags[323]?.[0] || tags[278]?.[0] || H, across = Math.ceil(W / tw);
  (tags[324] || tags[273]).forEach((from, k) => {
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
      const X = (k % across) * tw + x, Y = Math.floor(k / across) * th + y;
      if (X < W && Y < H) px[Y * W + X] = v.getFloat32(from + (y * tw + x) * 4, true);
    }
  });
  if (W !== COLS || H !== ROWS) throw new Error('3DEP: unexpected size');
  return px;
}
const DEM = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?' + new URLSearchParams({
  bbox: bounds(STEP / 2), bboxSR: '3857', imageSR: '3857', size: `${COLS},${ROWS}`, format: 'tiff', pixelType: 'F32', compression: 'None', interpolation: 'RSP_BilinearInterpolation', f: 'image' });
let heights = null;
for (let i = 0; i < 3 && !heights; i++) {
  try {
    const dem = await fetch(DEM, { signal: AbortSignal.timeout(60000) });
    if (!dem.ok) throw new Error('status ' + dem.status);
    heights = readTiff(Buffer.from(await dem.arrayBuffer())).map((h) => (Math.abs(h) < 1000 ? h : null));
  } catch (e) { console.warn('3DEP try', i + 1, e.message); }
}
const measured = !!heights;
heights ||= grid.map(() => FLAT); // level ground until the service answers: run this again for the real heights
console.log('ground samples', heights.filter((h) => h !== null).length, 'of', heights.length);

// ---- Water: the lagoon and the discharge pond, and the ocean side of the coastline (land is on a coastline's left)
const water = ways.filter((w) => w.tags?.natural === 'water' && w.p.length > 3).map((w) => w.p);
const coast = ways.filter((w) => w.tags?.natural === 'coastline').map((w) => w.p);
function ocean([x, z]) {
  let best = Infinity, side = 1;
  for (const line of coast) for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1], [c, d] = line[i], dx = c - a, dz = d - b, l = dx * dx + dz * dz;
    if (!l) continue;
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / l)), q = Math.hypot(x - a - t * dx, z - b - t * dz);
    if (q < best) { best = q; side = dx * (z - b) - dz * (x - a); }
  }
  return side > 0; // z points south, so the right of the line is positive
}
let ground = heights.map((h, i) => ((water.some((r) => inside(grid[i], r)) || ocean(grid[i])) && !jetties.some((j) => inside(grid[i], j)) ? -30 : Math.max(-30, Math.round((h ?? 0) * 10))));
if (!measured) { // level ground, sloping down to the nearest water
  const wet = grid.filter((_, i) => ground[i] === -30);
  ground = ground.map((h, i) => (h === -30 ? h : Math.round(Math.min(FLAT, .3 + .3 * UNIT * Math.min(...wet.map(([x, z]) => Math.hypot(x - grid[i][0], z - grid[i][1])))) * 10)));
}
console.log('water cells', ground.filter((h) => h === -30).length);

await writeFile(out('carlsbad-map.js'), `// Generated by tools/fetch-map.mjs. Don't edit by hand.
// Footprints © OpenStreetMap contributors (ODbL 1.0), https://www.openstreetmap.org/copyright. ${measured ? 'Ground heights: USGS 3DEP.' : 'Ground is an estimate, level and sloping to the water: USGS 3DEP did not answer.'}
// Origin ${LAT0}° N, ${-LON0}° W; 1 unit = ${UNIT} m, +X east and +Z south.
export const groundMeasured = ${measured};
export const origin = [${LAT0}, ${LON0}]; // latitude and longitude of 0, 0
export const unit = ${UNIT}, west = ${WEST}, east = ${EAST}, north = ${NORTH}, south = ${SOUTH};
// The plant's boundary (OSM way 908019484)
export const boundary = ${JSON.stringify(boundary)};
// The former Encina Power Station's grounds, cut at the map's edges (OSM way 26587762, closed December 11, 2018)
export const stationGrounds = ${JSON.stringify(stationGrounds)};
// The discharge channel's two jetties (OSM ways 501513180 and 501513181)
export const jetties = ${JSON.stringify(jetties)};
// The Pacific, for the 2D map (OSM coastline)
export const ocean = ${JSON.stringify(ocean2d)};
// [OSM way, footprint]
export const buildings = [
${buildings.map((b) => '  ' + JSON.stringify(b)).join(',\n')}
];
// Decimeters above sea level, every ${STEP} units, west to east then north to south. Water is -30.
export const groundStep = ${STEP}, groundCols = ${COLS}, groundRows = ${ROWS};
export const ground = [${ground.join(',')}];
`);

// ---- Aerial, in Web Mercator so its pixels are square and the server keeps the bounds asked for
const q = new URLSearchParams({ bbox: bounds(), bboxSR: '3857', imageSR: '3857', size: '2048,1313', format: 'jpg', compressionQuality: '82', f: 'image' });
try {
  const photo = await fetch('https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?' + q, { signal: AbortSignal.timeout(60000) });
  if (!photo.ok || !photo.headers.get('content-type')?.startsWith('image/')) throw new Error('status ' + photo.status);
  await writeFile(out('carlsbad-aerial.jpg'), Buffer.from(await photo.arrayBuffer()));
} catch (e) { console.warn('NAIP aerial not updated:', e.message); }

// ---- The 2D plan. Its viewBox is in scene units, so the hotspot pins need no conversion.
const plan = drawPlan(data, { project, unit: UNIT, view: [WEST, NORTH, EAST - WEST, SOUTH - NORTH], rx: 8, text: 9, bar: 100, lanes: false, sidewalks: false,
  title: 'Carlsbad Desalination Plant, 2D site plan', label: 'Map of the Carlsbad Desalination Plant between Agua Hedionda Lagoon, the Pacific Ocean and the railroad',
  made: 'water/desalination-san-diego/tools/fetch-map.mjs', family: new Map(buildings.map(([id]) => [id, 'glass'])) });
await writeFile(out('floorplan.svg'), typeof plan === 'string' ? plan : plan.svg);
console.log('buildings', buildings.length, 'written');
