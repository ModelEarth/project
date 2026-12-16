// Time of day and weather, as the light, sky and wind that webgpu.js draws with. It changes how the scene looks, and nothing in
// the plant's simulation (model.js).
// The sun's path, dawn and daylight are the Clean Energy page's formulas (../../energy/model.mjs production, energy.js update),
// restated here because some local servers send .mjs files as plain text, which browsers won't run.
import { west, east, north, south, ocean } from './carlsbad-map.js';
import { groundAt, inside } from './geographic-scene.js';

export const WEATHER = Object.freeze({ hour: 10, wind: 6, cloud: .2 });
export const WEATHER_LIMITS = Object.freeze({ hour: [0, 23.99], wind: [0, 30], cloud: [0, 1] });
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export function clock(hour) { const m = Math.min(1439, Math.floor(hour * 60 + 1e-6)); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }

/** hour 0 to 24, wind in m/s, cloud 0 to 1 */
export function atmosphere({ hour, wind, cloud }) {
  const height = Math.sin((hour - 6) / 12 * Math.PI), across = Math.cos((hour - 6) / 12 * Math.PI); // the sun rises in the east (+x)
  const dawn = Math.max(0, 1 - Math.min(Math.abs(hour - 6), Math.abs(hour - 18)) / 2), daylight = Math.max(0, height) * (1 - .5 * cloud);
  const sunlit = smooth(-.14, .16, height), moonlit = smooth(.14, .5, -height), night = 1 - smooth(-.3, .06, height), byDay = height > -.14, side = .06 + .5 * Math.abs(height); // it passes to the south
  const tone = (dark, day, warm) => dark.map((v, i) => Math.min(1, (v + (day[i] - v) * daylight + warm[i] * dawn) / 255));
  const gray = (c) => mix(c, Array(3).fill((c[0] + c[1] + c[2]) / 3), Math.max(0, cloud - .2) * .6);
  const sunAt = [across, height + .03, side], moonAt = [-across, -height, side];
  return {
    night, daylight,
    sun: byDay ? [across, Math.max(.07, height), side] : [-across, Math.max(.07, -height), side], // where the light comes from: the sun, then the moon
    disc: byDay ? [...sunAt, sunlit * (1 - cloud * .85)] : [...moonAt, moonlit * .8 * (1 - cloud * .8)],
    light: byDay ? mix([1, .5, .22], [.88, .82, .72], smooth(.05, .5, height)).map((v) => v * sunlit * (1 - .45 * cloud)) : [.13, .17, .26].map((v) => v * moonlit * (1 - .6 * cloud)),
    ambient: mix([.11, .145, .215], [.37, .43, .49], smooth(-.25, .5, height)).map((v, i) => v + [.2, .12, .11][i] * dawn),
    zenith: gray(tone([8, 17, 36], [65, 143, 181], [48, 34, 46])), horizon: gray(tone([32, 56, 73], [204, 229, 220], [176, 84, 22])),
    cloud, wind: Math.min(1.7, wind / 14),
  };
}

/** Over the map, a cell each unit: lamplight, distance from the shore (0 to 1, over 30 units), whether it's ocean, and 0 at the map's edges */
export function bakeField(lamps) {
  const w = east - west, h = south - north, data = new Uint8Array(w * h * 4), far = new Float32Array(w * h), sea = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = west + i + .5, z = north + j + .5, k = j * w + i; far[k] = groundAt(x, z) < -.5 ? 1e3 : 0; sea[k] = inside([x, z], ocean) ? 1 : 0; }
  const near = (k, n, d) => { if (far[n] + d < far[k]) far[k] = far[n] + d; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; if (i) near(k, k - 1, 1); if (j) { near(k, k - w, 1); if (i) near(k, k - w - 1, 1.41); if (i < w - 1) near(k, k - w + 1, 1.41); } }
  for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) { const k = j * w + i; if (i < w - 1) near(k, k + 1, 1); if (j < h - 1) { near(k, k + w, 1); if (i) near(k, k + w - 1, 1.41); if (i < w - 1) near(k, k + w + 1, 1.41); } }
  const glow = new Float32Array(w * h), R = 17;
  for (const [x, z] of lamps) for (let j = Math.max(0, Math.floor(z - north - R)); j < Math.min(h, z - north + R); j++) for (let i = Math.max(0, Math.floor(x - west - R)); i < Math.min(w, x - west + R); i++) {
    const d = Math.hypot(west + i + .5 - x, north + j + .5 - z); if (d < R) glow[j * w + i] += (1 - d / R) ** 2 / (1 + d * d / 40);
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, edge = Math.min(i, j, w - 1 - i, h - 1 - j);
    data.set([Math.min(1, glow[k]) * 255, Math.min(1, far[k] / 30) * 255, sea[k] * 255, Math.min(1, edge / 6) * 255], k * 4);
  }
  return { data, w, h };
}
