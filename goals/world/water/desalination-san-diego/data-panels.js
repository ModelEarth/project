// The information panel that the 2D map and 3D model share: a component, a water flow, or a monitoring station.
import { component, flow, resolve } from './process-flow.js';
import { PARAMETERS } from './report-integration.js';

const safe = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const n = (v, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const BASIS = {
  gis: ['Mapped position', 'Placed from OpenStreetMap, USGS terrain or the aerial.'],
  pdf: ['Approximate position', 'Placed after the PDF\'s process drawing, which isn\'t to scale. Its shape here is illustrative.'],
  illustrative: ['Illustrative', 'It exists, but its position and shape here are illustrative.'],
};
const LIVE = {
  salinity: ['Sea salinity', (s) => `${n(s.salinity, 1)} ppt`], intake: ['Taken from the lagoon', (s) => `${n(s.intake)} MGD`], plantIntake: ['To the plant', (s) => `${n(s.plantIntake)} MGD`],
  dilution: ['Dilution water', (s) => `${n(s.dilution)} MGD`], feed: ['Filtered seawater', (s) => `${n(s.feed)} MGD`], backwash: ['Filter backwash', (s) => `${n(s.backwash, 1)} MGD`],
  fresh: ['Drinking water', (s) => `${n(s.fresh)} MGD`], brine: ['Brine', (s) => `${n(s.brine)} MGD at ${n(s.brineSalinity)} ppt`], pressure: ['Membrane pressure', (s) => `${n(s.pressure)} bar`],
  energy: ['Energy per m³', (s) => `${n(s.energy, 1)} kWh`], power: ['Electric power', (s) => `${n(s.power)} MW`], people: ['People supplied, about', (s) => n(s.people)],
  discharge: ['Returned to the ocean', (s) => `${n(s.discharge)} MGD`], dischargeSalinity: ['Salinity of the discharge', (s) => `${n(s.dischargeSalinity, 1)} ppt`],
};
const OF = { seawater: ['plantIntake', 'salinity'], filtered: ['feed', 'salinity'], fresh: ['fresh'], brine: ['brine'], dilution: ['dilution', 'salinity'], discharge: ['discharge', 'dischargeSalinity'] };

export function createPanel(box, { store, reports, simulation }) {
  let drawn = 0;
  const link = (id) => { const x = component(id) || flow(id); return `<button type="button" data-select="${id}"${flow(id) ? ` style="--c:${x.color}" class="is-flow"` : ''}>${safe(x.name)}</button>`; };
  const row = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`;
  const live = (keys) => (keys?.length ? `<h4 class="is-simulated">Simulated in this scenario</h4><dl data-live="${keys.join(' ')}">${keys.map((k) => row(LIVE[k][0], LIVE[k][1](simulation()))).join('')}</dl>` : '');
  const specs = (l) => (l?.length ? `<h4 class="is-documented">Documented specifications</h4><dl>${l.map(([a, b, src]) => row(safe(a), `${safe(b)} <a href="${src.url}" target="_blank" rel="noopener">${safe(src.name)}</a>`)).join('')}</dl>` : '');

  async function draw() {
    const { selected, station, intake } = store.state, run = ++drawn, f = flow(selected), c = resolve(selected, intake), s = station && reports.stations.find((x) => x.name === station);
    box.hidden = !(f || c || s); if (box.hidden) return;
    let top, body, id = selected;
    if (s) {
      id = s.name; top = ['Monitoring station', `Station ${s.name}`, s.about];
      body = `<p class="basis"><b>${s.lat ? 'Approximate position' : 'Not on the map'}</b> ${s.lat ? `${s.lat}° N, ${-s.lon}° W, as the draft permit gives it.` : 'The draft permit gives no coordinates for it.'}</p>`;
    } else if (f) {
      top = ['Water flow', f.name, f.about];
      body = `<dl>${row('From', link(f.from))}${row('To', link(f.to))}</dl>${live(OF[f.id])}${specs(f.specs)}<p class="basis"><b>Illustrative route</b> The path and size of this pipe are for show. No public drawing gives them.</p>`;
    } else {
      const io = (a, ids) => (ids?.length ? row(a, ids.map(link).join(' ')) : '');
      top = [c.step ? `Step ${c.step} of 7 · ${c.stage}` : c.stage, c.name, c.about];
      body = `${c.in || c.out ? `<dl>${io('Water in', c.in)}${io('Water out', c.out)}</dl>` : ''}${live(c.live)}${specs(c.specs)}<p class="basis"><b>${BASIS[c.basis][0]}</b> ${safe(c.note || BASIS[c.basis][1])}</p>`;
    }
    const papers = reports.reports(selected), near = selected ? reports.stationsOf(selected) : [];
    box.innerHTML = `<header><div><span>${safe(top[0])}</span><h3>${safe(top[1])}</h3></div><button type="button" class="glass" data-close aria-label="Close">×</button></header><p>${safe(top[2])}</p>${body}
      ${papers.length ? `<h4>Reports</h4><ul>${papers.map((r) => `<li><a href="${safe(r.url)}" target="_blank" rel="noopener">${safe(r.title)}</a> <small>${safe(r.date)}</small></li>`).join('')}</ul>` : ''}
      ${near.length ? `<h4>Monitoring stations</h4><p>${near.map((x) => `<button type="button" data-station="${safe(x.name)}">${safe(x.name)}</button>`).join(' ')}</p>` : ''}<div data-measured></div>`;
    box.scrollTop = 0;
    const measured = await reports.measurements(id), place = box.querySelector('[data-measured]');
    if (run !== drawn || !(s || near.length || measured.length)) return;
    place.innerHTML = `<h4 class="is-measured">Historical measurements</h4>${measured.length ? `<dl>${measured.map((m) => row(`${safe(m.parameter)} <small>${safe(m.date)}</small>`, `${safe(m.value)} ${safe(m.unit)} <small>${safe(m.source)}</small>`)).join('')}</dl>` : `<p class="none">No historical data is loaded for this yet. This is where ${PARAMETERS.slice(0, 3).join(', ').toLowerCase()} and other readings will go.</p>`}`;
  }
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.select) store.select(b.dataset.select); else if (b.dataset.station) store.station(b.dataset.station); else if ('close' in b.dataset) store.select(null);
  });
  store.on((_, changed) => { if (changed.some((k) => ['selected', 'station', 'intake'].includes(k))) draw(); });
  return {
    draw,
    /** New simulated values, without redrawing the rest */
    refresh() { const dl = box.querySelector('[data-live]'); if (dl) dl.dataset.live.split(' ').forEach((k, i) => { dl.children[i].lastElementChild.textContent = LIVE[k][1](simulation()); }); },
  };
}
