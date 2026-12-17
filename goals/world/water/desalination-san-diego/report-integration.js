// Reports, monitoring stations and measurements, matched to components. They're read from data/*.csv (data/README.md has the
// columns). A live source can be added later with addSource(). Nothing here is made up: with no rows, there are no values.
import { loadCsv } from '../../csv.js';
import { origin, unit } from './carlsbad-map.js';

export const PARAMETERS = ['Salinity', 'Temperature', 'Dissolved oxygen', 'pH', 'Turbidity'];
/** Latitude and longitude in scene units */
export const toScene = (lat, lon) => [(lon - origin[1]) * 111320 * Math.cos(origin[0] * Math.PI / 180) / unit, -(lat - origin[0]) * 110574 / unit];
const list = (s) => (s || '').split(/\s+/).filter(Boolean);

export async function createReports(base = import.meta.url) {
  const read = (name) => loadCsv(new URL(`data/${name}.csv`, base)).catch((e) => { console.warn(`Desalination: ${name}.csv could not load.`, e.message); return []; });
  const [reports, stations, measurements] = await Promise.all(['reports', 'stations', 'measurements'].map(read));
  const sources = [async (id) => measurements.filter((m) => m.component === id || m.station === id)];
  return {
    stations: stations.map((s) => ({ ...s, at: s.lat ? toScene(Number(s.lat), Number(s.lon)) : null })),
    /** Reports about a component or flow */
    reports: (id) => reports.filter((r) => list(r.components).includes(id)),
    stationsOf: (id) => stations.filter((s) => list(s.components).includes(id)),
    /** Measurements at a component or station, newest first: { parameter, value, unit, date, source } */
    async measurements(id) { return (await Promise.all(sources.map((f) => f(id)))).flat().sort((a, b) => (a.date < b.date ? 1 : -1)); },
    /** f(id): measurements in the same form, or a promise of them. For a later connection to monitoring data. */
    addSource(f) { sources.push(f); },
  };
}
