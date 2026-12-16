// The 2D map, from above with north up: the base map or aerial, the components and the water's routes, in the same units, ids and
// colors as the 3D model.
import { west, east, north, south, ocean, stationGrounds, jetties } from './carlsbad-map.js';
import { COMPONENTS, FLOWS, flow, flowPath, resolve, component } from './process-flow.js';
import { MIXING, OUTLET } from './geographic-scene.js';
import { BARRIER, SCREENS, footprints } from './plant-model.js';
import { placeAt } from './component-interactions.js';

const W = east - west, H = south - north;
const ring = (r) => r.map((p) => `${p[0]},${p[1]}`).join(' ');
// Where each name goes on the map, from its label's place, so that they clear each other and the pipes
const NUDGE = { lagoon: [10, 0], screens: [27, 2], barrier: [22, -8], 'intake-pumps': [27, -3], 'dilution-pumps': [-13, 14], filters: [0, 2], ro: [-5, -2], product: [-15, 10], pond: [-14, -19], outfall: [-16, -8], ocean: [9, -5], encina: [-4, -14] };
const BUILT = { screens: [34, -2], barrier: [32, -14] };

export function createMap(box, { store, stations }) {
  const marker = (f) => `<marker id="tip-${f.id}" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="3.4" markerHeight="3.4" orient="auto"><path d="M0 0L6 3L0 6z" fill="${f.color}" stroke="#06151c" stroke-width=".5"/></marker>`;
  const button = (id, name) => `data-id="${id}" tabindex="0" role="button" aria-label="${name}"`;
  const screens = (intake) => (intake === 'pdf' ? SCREENS.pdf.map(([x, z]) => `<rect x="${x - .7}" y="${z - 6}" width="1.4" height="6" rx=".7"/><path d="M${x} ${z}L-57 9" stroke="#7fa9bb" stroke-width=".4"/>`) : SCREENS.built.map(([x, z]) => `<rect x="${x - .45}" y="${z - .9}" width=".9" height="1.8"/>`)).join('');
  box.innerHTML = `<svg viewBox="${west} ${north} ${W} ${H}" preserveAspectRatio="xMaxYMid meet" font-family="system-ui, sans-serif" role="group" aria-label="Map of the plant from above, with north up">
    <defs>${FLOWS.map(marker).join('')}<clipPath id="map-edge"><rect x="${west}" y="${north}" width="${W}" height="${H}"/></clipPath><clipPath id="map-sea"><polygon points="${ring(ocean)}"/></clipPath></defs>
    <g clip-path="url(#map-edge)">
    <g class="base"><image href="floorplan.svg" x="${west}" y="${north}" width="${W}" height="${H}"/><polygon points="${ring(ocean)}" fill="#3f8fb5"/>${jetties.map((j) => `<polygon points="${ring(j)}" fill="#8b8476"/>`).join('')}</g>
    <image class="aerial" href="carlsbad-aerial.jpg" x="${west}" y="${north}" width="${W}" height="${H}" preserveAspectRatio="none"/>
    <polygon class="grounds" data-for="encina" points="${ring(stationGrounds)}"/>
    <circle class="mixing" data-for="ocean" clip-path="url(#map-sea)" cx="${OUTLET[0]}" cy="${OUTLET[1]}" r="${MIXING}"/><text x="${OUTLET[0] - 62}" y="${OUTLET[1] - 62}" class="small">200 m</text>
    ${['pond', 'filters', 'ro', 'product', 'intake-pumps', 'dilution-pumps'].map((id) => `<polygon class="shape" data-for="${id}" points="${ring(footprints[id])}"/>`).join('')}
    ${['pdf', 'built'].map((i) => `<g data-intake="${i}"><g class="screens" data-for="screens">${screens(i)}</g><poly${i === 'pdf' ? 'gon' : 'line'} class="barrier" data-for="barrier" points="${ring(BARRIER[i])}"/></g>`).join('')}
    <g class="flows"></g>
    <g class="stations">${stations.filter((s) => s.at && s.at[0] > west && s.at[0] < east && s.at[1] > north && s.at[1] < south).map((s) => `<g data-station="${s.name}" tabindex="0" role="button" aria-label="Monitoring station ${s.name}"><circle cx="${s.at[0].toFixed(1)}" cy="${s.at[1].toFixed(1)}" r="2.6"/><text x="${(s.at[0] - 4.5).toFixed(1)}" y="${(s.at[1] + 1.4).toFixed(1)}" text-anchor="end">${s.name}</text></g>`).join('')}</g>
    <g class="names"></g>
    <g class="key"><rect x="60" y="-121" width="66" height="33" rx="2"/><path d="M114 -119l3.4 13-3.4-3-3.4 3z"/><text x="114" y="-101.6" text-anchor="middle">N</text><path d="M65 -110v3h25v-3M77.5 -107v-1.6" class="bar"/><text x="77.5" y="-112.5" text-anchor="middle">50 m</text></g></g></svg>
    <div class="map-tools"><button type="button" class="glass" data-zoom=".7" aria-label="Zoom in">+</button><button type="button" class="glass" data-zoom="1.43" aria-label="Zoom out">−</button><button type="button" class="glass" data-base aria-pressed="false">Aerial</button><button type="button" class="glass" data-stations aria-pressed="false">Monitoring stations</button></div>`;
  const svg = box.querySelector('svg'), $ = (s) => svg.querySelector(s), all = (s) => svg.querySelectorAll(s);

  function drawFlows(intake) {
    $('.flows').innerHTML = FLOWS.map((f) => {
      const pts = flowPath(f, intake), path = [], every = 24; let carry = every / 2;
      for (let i = 0; i < pts.length; i++) { // extra points, where the arrows go
        if (i) { const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let d = carry; for (; d < l - 1; d += every) path.push([a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l, 1]); carry = Math.max(1, d - l); }
        path.push(pts[i]);
      }
      const arrows = path.map((p, i) => (p[2] === 1 && path[i + 1] ? `<path d="M${path[i - 1][0]} ${path[i - 1][1]}L${p[0]} ${p[1]}" stroke="none" fill="none" stroke-width="1.7" marker-end="url(#tip-${f.id})"/>` : '')).join('');
      return `<g class="flow" ${button(f.id, f.name)}><polyline class="grab" points="${ring(pts)}"/><polyline class="under" points="${ring(pts)}"/><polyline class="line" points="${ring(pts)}" stroke="${f.color}"/><polyline class="move" points="${ring(pts)}"/>${arrows}</g>`;
    }).join('');
    $('.names').innerHTML = COMPONENTS.filter((c) => c.id !== 'recovery').map((c) => {
      const [x, z] = resolve(c.id, intake).label, [dx, dz] = (intake === 'built' && BUILT[c.id]) || NUDGE[c.id], w = c.name.length * 2.1 + 6;
      return `<g class="name" ${button(c.id, c.name)}>${Math.hypot(dx, dz) > 12 ? `<path d="M${x} ${z}L${x + dx} ${z + dz}"/>` : ''}<rect x="${x + dx - w / 2}" y="${z + dz - 3.6}" width="${w}" height="7.2" rx="3.6"/><text x="${x + dx}" y="${z + dz + 1.4}" text-anchor="middle">${c.name}</text></g>`;
    }).join('');
  }
  function show(s) {
    const c = component(s.selected), linked = c && (c.in || c.out) ? [...(c.in || []), ...(c.out || [])] : flow(s.selected) ? [s.selected] : null;
    for (const g of all('.flow')) { g.style.display = s.hidden.has(g.dataset.id) ? 'none' : ''; g.classList.toggle('faded', !!linked && !linked.includes(g.dataset.id)); g.classList.toggle('on', g.dataset.id === s.selected); }
    for (const g of all('.name, [data-for]')) g.classList.toggle('on', (g.dataset.id || g.dataset.for) === s.selected);
    for (const g of all('[data-station]')) g.classList.toggle('on', g.dataset.station === s.station);
    for (const g of all('[data-intake]')) g.style.display = g.dataset.intake === s.intake ? '' : 'none';
    box.classList.toggle('still', !s.playing);
    if (s.station) stationsOn(true);
  }
  const stationsOn = (on) => { box.classList.toggle('with-stations', on); box.querySelector('[data-stations]').setAttribute('aria-pressed', String(on)); };

  // ---- Zoom and move
  const view = { x: west, y: north, w: W }, scale = () => { const m = svg.getScreenCTM(); return m ? m.a : 1; };
  const apply = () => { view.w = Math.min(W, Math.max(50, view.w)); const h = view.w * H / W; view.x = Math.min(east - view.w, Math.max(west, view.x)); view.y = Math.min(south - h, Math.max(north, view.y)); svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${h}`); };
  const spot = (e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; };
  const zoom = (k, [x, y] = [view.x + view.w / 2, view.y + view.w * H / W / 2]) => { const w = Math.min(W, Math.max(50, view.w * k)), r = w / view.w; view.x = x - (x - view.x) * r; view.y = y - (y - view.y) * r; view.w = w; apply(); };
  let drag = null;
  svg.addEventListener('pointerdown', (e) => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }; });
  svg.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (!drag.moved) { drag.moved = true; svg.setPointerCapture(e.pointerId); }
    const s = scale(); view.x -= dx / s; view.y -= dy / s; drag.x = e.clientX; drag.y = e.clientY; apply();
  });
  const pickAt = (e) => {
    const g = e.target.closest?.('[data-id], [data-station]');
    if (g?.dataset.station) return store.station(g.dataset.station);
    const at = e.clientX === undefined || g ? null : spot(e);
    store.select(g ? g.dataset.id : placeAt(...at));
  };
  svg.addEventListener('pointerup', (e) => { const d = drag; drag = null; if (d && !d.moved) pickAt(e); });
  svg.addEventListener('pointercancel', () => { drag = null; });
  svg.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickAt({ target: e.target }); } });
  svg.addEventListener('wheel', (e) => { if (!e.ctrlKey && !box.closest('.scene-active')) return; e.preventDefault(); zoom(Math.exp(e.deltaY * .001), spot(e)); }, { passive: false });
  box.querySelector('.map-tools').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.zoom) zoom(Number(b.dataset.zoom));
    else if ('stations' in b.dataset) stationsOn(!box.classList.contains('with-stations'));
    else { const on = box.classList.toggle('with-aerial'); b.setAttribute('aria-pressed', String(on)); }
  });
  drawFlows(store.state.intake); show(store.state);
  store.on((s, changed) => { if (changed.includes('intake')) drawFlows(s.intake); show(s); });
  return { reset() { Object.assign(view, { x: west, y: north, w: W }); apply(); } };
}
