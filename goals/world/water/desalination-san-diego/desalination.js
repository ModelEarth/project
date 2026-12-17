// The page: the simulation's controls, the 2D and 3D views' buttons, the tour, and what other scripts can call.
import { simulate, explanation, PRESETS, PERMIT, LIMITS, clamp, plantIntakeFor, productionFrom } from './model.js';
import { WEATHER, WEATHER_LIMITS, clock } from './environment.js';
import { COMPONENTS, FLOWS, INTAKES, PATHWAYS, STAGES, component, flow, resolve } from './process-flow.js';
import { createStore } from './component-interactions.js';
import { createReports } from './report-integration.js';
import { createPanel } from './data-panels.js';
import { createMap } from './site-map.js';
import { drawStory } from './water-story.js';
import { createCalculations } from './calculations.js';
import { createWorld } from './renderer.js';

const $ = (s) => document.querySelector(s), all = (s) => document.querySelectorAll(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sliders = ['dilution', 'salinity', 'recovery'], STOP_SECONDS = 6, DAY_HOURS_A_SECOND = .4; // the day's pace is Clean Energy's
// Follow the water: stops at components, and rides along the flows between them
const JOURNEY = ['screens', 'intake-pumps', '~seawater', 'filters', '~filtered', 'ro', '~fresh', 'product', '~brine', 'pond', '~discharge', 'ocean'];
const store = createStore(), reports = await createReports();
let config = { ...PRESETS.typical }, state = simulate(config), world = null, touring = false, leg = 0, elapsed = 0, last = 0, weather = { ...WEATHER }, dayPlaying = false;
// What the person asked to pump into the plant. The drinking water made follows from it and the recovery.
let wanted = plantIntakeFor(config.production, config.recovery);
const panel = createPanel($('#info'), { store, reports, simulation: () => state });
const calculate = createCalculations($('#calculations-body'), { reset: () => preset('typical') });
const map = createMap($('#map2d'), { store, stations: reports.stations });

// ---- The simulation
function update(name = null) {
  state = simulate(config);
  for (const k of sliders) $('#' + k).value = config[k];
  $('#energyRecovery').checked = config.energyRecovery;
  const n = (v, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }), put = (id, v, unit) => { $('#' + id).innerHTML = `${v} <small>${unit}</small>`; };
  const limited = state.fresh >= LIMITS.production[1] - 1e-6 ? ' (most it can make)' : state.fresh <= LIMITS.production[0] + 1e-6 ? ' (lowest here)' : '';
  $('#plantIntake').value = state.plantIntake; $('#plantIntake-out').textContent = `${n(state.plantIntake)} MGD${limited}`; put('made', n(state.fresh), 'MGD');
  for (const f of FLOWS) $(`[data-value="${f.id}"]`).textContent = n(state[f.flow]);
  $('#now-salt').textContent = `${n(state.dischargeSalinity, 1)} ppt`; $('#now-salt').classList.toggle('over', !state.withinLimit); $('#now-energy').textContent = `${n(state.power)} MW`; $('#now-people').textContent = n(Math.round(state.people / 1000) * 1000);
  $('#dilution-out').textContent = `${n(state.dilution)} MGD${state.dilutionLimited ? ' (intake limit)' : ''}`;
  $('#salinity-out').textContent = `${n(state.salinity, 1)} ppt`; $('#recovery-out').textContent = `${n(state.recovery * 100)}%`;
  put('intake', n(state.intake), 'MGD'); put('brine', n(state.brine), `MGD at ${n(state.brineSalinity)} ppt`); put('discharge', n(state.discharge), 'MGD');
  put('pressure', n(state.pressure), 'bar'); put('energy', n(state.energy, 1), 'kWh/m³'); put('power', n(state.power), 'MW'); put('people', n(Math.round(state.people / 1000) * 1000), '');
  $('#salt').textContent = `${n(state.dischargeSalinity, 1)} ppt`; $('#salt-sea').textContent = `Sea ${n(state.salinity, 1)} ppt`;
  $('#salt-fill').style.width = `${clamp((state.dischargeSalinity - 32) / 20, 0, 1) * 100}%`; $('#salt-card').classList.toggle('over', !state.withinLimit);
  $('#explanation').textContent = explanation(state);
  $('#dilution').value = state.dilution; $('#dilution').setAttribute('aria-valuetext', `${n(state.dilution)} MGD`); // what the intake limit leaves room for
  put('waste', n(state.waste), state.withinWaste ? 'MGD' : 'MGD, over the limit'); calculate(state);
  drawStory({ water: $('#story-water'), salt: $('#story-salt'), more: $('#story-more') }, state);
  for (const b of all('[data-preset]')) b.setAttribute('aria-pressed', String(b.dataset.preset === name));
  panel.refresh();
}
function set(values) {
  for (const [k, v] of Object.entries(values)) {
    if (k === 'energyRecovery') config[k] = !!v;
    else if (k === 'plantIntake' && Number.isFinite(v)) wanted = v;
    else if (LIMITS[k] && Number.isFinite(v)) { config[k] = clamp(v, ...LIMITS[k]); if (k === 'production') wanted = plantIntakeFor(config.production, config.recovery); }
    else throw new TypeError(`Unknown setting or value: ${k}`);
  }
  config.production = clamp(productionFrom(wanted, config.recovery), ...LIMITS.production); wanted = plantIntakeFor(config.production, config.recovery);
  update(); return state;
}
function preset(name) { if (!Object.hasOwn(PRESETS, name)) throw new RangeError('Unknown scenario'); config = { ...PRESETS[name] }; wanted = plantIntakeFor(config.production, config.recovery); update(name); return state; }

// ---- Time of day and weather: how the scene looks. They don't change the simulation.
function sky() {
  $('#time').value = weather.hour; $('#clock').textContent = clock(weather.hour); $('#time').setAttribute('aria-valuetext', clock(weather.hour));
  for (const b of all('[data-hour]')) b.setAttribute('aria-pressed', String(Math.abs(Number(b.dataset.hour) - weather.hour) < .03));
}
function playDay(on) { dayPlaying = !!on; $('#day').textContent = dayPlaying ? 'Ⅱ' : '▶'; $('#day').setAttribute('aria-label', dayPlaying ? 'Pause the day' : 'Play the day'); $('#day').setAttribute('aria-pressed', String(dayPlaying)); }
/** { hour, wind, cloud }, any of them */
function setWeather(values) {
  for (const [k, v] of Object.entries(values)) { if (!WEATHER_LIMITS[k] || !Number.isFinite(v)) throw new TypeError(`Unknown setting or value: ${k}`); weather[k] = clamp(v, ...WEATHER_LIMITS[k]); }
  sky(); return { ...weather };
}

// ---- Selecting, the cameras and the tour
function stopTour() { if (touring) world?.halt(); touring = false; $('#tour').setAttribute('aria-pressed', 'false'); $('#tour').textContent = '▷ Follow the water'; }
/** A component or flow, or null for none */
function select(id, { manual = true } = {}) { if (manual) stopTour(); store.select(id); }
/** overview, top or isometric */
function camera(name) { stopTour(); store.select(null); world?.visit(name); if (name === 'overview') map.reset(); }
function tour(on = true) {
  if (!on) return stopTour();
  $('#tour').setAttribute('aria-pressed', 'true'); $('#tour').textContent = 'Ⅱ Stop following'; spin(false);
  const from = JOURNEY.findIndex((l) => l === store.state.selected || l === `~${store.state.selected}`); // from what's selected, or from the intake
  touring = true; travel(from < 0 || from === JOURNEY.length - 1 ? 0 : from);
}
function travel(to) {
  if (to >= JOURNEY.length) return camera('overview');
  leg = to; elapsed = 0; store.play(true);
  const id = JOURNEY[leg].replace('~', ''), riding = JOURNEY[leg] !== id;
  if (store.state.hidden.size) store.pathway('all');
  store.select(null); store.select(id); if (riding && id !== 'seawater' && id !== 'discharge') store.open(true);
}
function spin(on) { world?.spin(on); $('#spin').setAttribute('aria-pressed', String(on)); }
/** Starts the water again from the intake */
function restart() { store.play(true); world?.restart(); const m = $('#map2d'); m.classList.add('still'); m.getBoundingClientRect(); m.classList.remove('still'); }

// ---- The buttons that follow what's selected and shown
$('#stages').innerHTML = STAGES.map((s) => `<button type="button" data-stage="${s.id}"><i>${s.step}</i>${s.name}</button>`).join('');
$('#flows').innerHTML = FLOWS.map((f) => `<div style="--c:${f.color}"><button type="button" class="eye" data-flow="${f.id}" aria-label="Show ${f.name}" title="Show or hide"></button><button type="button" class="flow-name" data-select-flow="${f.id}">${f.name}</button><output data-value="${f.id}" title="Simulated, million gallons a day"></output></div>`).join('');
$('#places').innerHTML = STAGES.map((s) => { const c = resolve(s.id, 'pdf'); return `<button type="button" data-place="${s.id}"><span>${s.step} · ${s.name.toUpperCase()}</span><b>${c.name}</b><p>${s.id === 'screens' ? 'Seawater is drawn from the lagoon through screens that keep out fish and debris.' : c.about}</p></button>`; }).join('');
function controls(s) {
  const c = component(s.selected), press = (b, on) => b.setAttribute('aria-pressed', String(on));
  for (const b of all('[data-stage]')) press(b, b.dataset.stage === s.selected || (!!c?.step && STAGES.find((x) => x.id === b.dataset.stage).step === c.step));
  for (const b of all('[data-flow]')) press(b, !s.hidden.has(b.dataset.flow));
  for (const b of all('[data-select-flow]')) press(b, b.dataset.selectFlow === s.selected);
  for (const b of all('[data-pathway]')) press(b, PATHWAYS.all.every((f) => PATHWAYS[b.dataset.pathway].includes(f) !== s.hidden.has(f)));
  for (const b of all('[data-intake-design]')) press(b, b.dataset.intakeDesign === s.intake);
  for (const b of all('[data-view]:not(#full)')) press(b, b.dataset.view === s.view);
  press($('#cutaway'), s.open); $('#cutaway').textContent = s.open ? 'Put the roofs back' : 'Lift the roofs';
  $('#play').textContent = s.playing ? 'Ⅱ Pause water' : '▷ Start water';
  $('#fullscreen').classList.toggle('is-map', s.view === '2d'); $('#map2d').hidden = s.view !== '2d';
  $('#fullscreen').classList.toggle('has-info', !!(s.selected || s.station));
}
store.on((s, changed) => {
  controls(s);
  if (changed.includes('view') && s.view === '2d') world?.stopFlight();
  if (s.selected && (changed.includes('selected') || (changed.includes('intake') && component(s.selected)?.byIntake))) {
    if (touring && JOURNEY[leg] === `~${s.selected}` && world && s.view === '3d' && !reduced) world.ride(s.selected, () => { if (touring) travel(leg + 1); });
    else world?.visit(s.selected);
  }
});

// ---- The page's controls
const click = (sel, f) => { for (const b of all(sel)) b.addEventListener('click', () => f(b.dataset, b)); };
const toScene = () => $('#fullscreen').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
for (const k of [...sliders, 'plantIntake']) $('#' + k).addEventListener('input', (e) => set({ [k]: Number(e.target.value) }));
$('#energyRecovery').addEventListener('change', (e) => set({ energyRecovery: e.target.checked }));
click('[data-preset]', (d) => preset(d.preset)); click('[data-stage]', (d) => select(d.stage)); click('[data-place]', (d) => { select(d.place); toScene(); });
click('[data-flow]', (d) => store.showFlow(d.flow, store.state.hidden.has(d.flow))); click('[data-select-flow]', (d) => select(d.selectFlow)); click('[data-pathway]', (d) => store.pathway(d.pathway));
click('[data-intake-design]', (d) => store.intake(d.intakeDesign)); click('[data-view]:not(#full)', (d) => store.view(d.view)); click('[data-camera]', (d) => camera(d.camera));
click('#tour', () => tour(!touring)); click('#cutaway', () => store.open(!store.state.open)); click('#play', () => store.play(!store.state.playing)); click('#restart', restart);
click('#reset', () => { preset('typical'); setWeather(WEATHER); playDay(false); camera('overview'); });
$('#time').addEventListener('input', (e) => { playDay(false); setWeather({ hour: Number(e.target.value) }); });
click('[data-hour]', (d) => { playDay(false); setWeather({ hour: Number(d.hour) }); }); click('#day', () => playDay(!dayPlaying)); click('#spin', (_, b) => spin(b.getAttribute('aria-pressed') !== 'true'));
// The scenario controls on the right of the scene, or beside the text below it, as on the Clean Energy page (energy.js showControls)
const panelHome = $('#controls').parentElement;
function showControls(on) {
  (on ? $('#fullscreen') : panelHome).append($('#controls')); $('#controls').classList.toggle('on-scene', on); document.documentElement.classList.toggle('energy-controls-on', on);
  $('#params').setAttribute('aria-pressed', String(on)); $('#params').setAttribute('aria-label', on ? 'Move the scenario controls below the scene' : 'Show the scenario controls on the scene');
}
click('#own', () => showControls(true));
click('#how', () => { $('#calculations').open = true; $('#calculations').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); });
click('#params', () => showControls(!$('#controls').classList.contains('on-scene')));
document.addEventListener('visibilitychange', () => { last = 0; }); click('#flight', () => world?.toggleFlight());
click('#flows-toggle', (_, b) => { const on = $('.scene-legend').classList.toggle('shut'); b.setAttribute('aria-expanded', String(!on)); });
click('#full', () => (document.fullscreenElement ? document.exitFullscreen() : $('#fullscreen').requestFullscreen()).catch(() => {}));
if (innerWidth < 700) $('#flows-toggle').click();
const scenarios = $('.scenarios');
new ResizeObserver(() => document.documentElement.style.setProperty('--energy-scenarios-h', `${scenarios.offsetHeight}px`)).observe(scenarios);
update('typical'); sky(); controls(store.state);

// ---- The 3D scene
function unavailable(error) {
  world?.destroy(); world = null; stopTour(); store.view('2d');
  $('#fallback').hidden = false; $('#fallback').textContent = `The 3D view isn't available. ${error.message} The 2D map and controls still work.`;
  for (const b of all('.only-3d, [data-view="3d"]')) b.disabled = true;
}
// Where labels would be hidden behind other parts of the page, in the canvas's pixels
let blocks = [];
const covered = () => blocks;
setInterval(() => { const c = $('#scene').getBoundingClientRect(); blocks = [...all('#info:not([hidden]), .scene-caption, .scene-legend, .location, #stages, .view-tools, .time-strip, #controls.on-scene')].map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => ({ left: r.left - c.left, right: r.right - c.left, top: r.top - c.top, bottom: r.bottom - c.top })); }, 300);
createWorld($('#scene'), { store, labels: $('#labels'), covered, reduced, onManual: stopTour, onLost: unavailable,
  onFlightChange(on) { $('#flight').setAttribute('aria-pressed', String(on)); $('#flight').textContent = on ? 'Exit first person' : 'First person'; $('#flight-help').hidden = !on; },
  onStats(text) { $('#flight-stats').hidden = !text; $('#flight-stats').textContent = text; },
}).then((w) => { world = w; $('#flight').disabled = false; if (store.state.selected) w.visit(store.state.selected); }).catch(unavailable);
function frame(now) {
  const dt = last ? Math.min(.08, (now - last) / 1000) : 0; last = now;
  if (!document.hidden) {
    if (dayPlaying) { weather.hour = (weather.hour + dt * DAY_HOURS_A_SECOND) % 24; sky(); }
    // Rides end by themselves (world.ride). Stops, and flows on the 2D map, last a few seconds.
    if (touring && (elapsed += dt) > STOP_SECONDS && !world?.riding) travel(leg + 1);
    if (store.state.view === '3d') try { world?.render(state, weather, dt); } catch (e) { unavailable(e); }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- For other scripts and agents, and the panels that the goal worlds share
const api = window.DesalinationWorld = { set, preset, setWeather, playDay, spin, showControls, select, camera, tour, restart, view: store.view, play: store.play, pathway: store.pathway, showFlow: store.showFlow, intake: store.intake, cutaway: store.open, station: store.station, reports,
  components: COMPONENTS.map((c) => c.id), flows: FLOWS.map((f) => f.id),
  get state() { const s = store.state; return { ...state, selected: s.selected, station: s.station, view: s.view, intakeDesign: s.intake, hidden: [...s.hidden], playing: s.playing, open: s.open, touring, weather: { ...weather } }; },
  get counts() { return world?.counts; }, get ready() { return !!world; }, get cameraView() { return world?.view; }, pick: (x, y) => world?.pick(x, y), screenOf: (x, z) => world?.screenOf(x, z) };
try {
  const [{ worldPanels }, { loadHotspots }] = await Promise.all([import('../../panels.js'), import('../../flythru.js')]);
  const hotspots = await loadHotspots(new URL('hotspots.csv', import.meta.url));
  const id = (name) => COMPONENTS.find((c) => c.name === name)?.id;
  const flight = { visit(name) { if (!id(name)) return false; select(id(name)); return true; }, jump(name) { return this.visit(name); }, jumpTo() { return false; }, get on() { return touring; }, get still() { return !touring; }, get current() { return null; } };
  const panels = worldPanels({ fullscreen: $('#fullscreen'), world: 'desalination', title: 'Desalination', flight, hotspots, plan: new URL('floorplan.svg', import.meta.url),
    camera: () => { const c = world?.camera; return c ? [...c.target, c.yaw] : [0, 0, 0, 0]; } });
  for (const t of [
    { name: 'desalination_select', description: 'Show a part of the desalination plant or one of its water flows.', inputSchema: { type: 'object', properties: { id: { type: 'string', enum: [...api.components, ...api.flows] } }, required: ['id'] }, execute: ({ id: i }) => { select(i); return (resolve(i, store.state.intake) || flow(i)).about; } },
    { name: 'desalination_pathway', description: 'Show all the water, only the path to drinking water, or only the brine\'s path.', inputSchema: { type: 'object', properties: { pathway: { type: 'string', enum: Object.keys(PATHWAYS) } }, required: ['pathway'] }, execute: ({ pathway }) => { store.pathway(pathway); return 'Shown.'; } },
    { name: 'desalination_time', description: 'Set the hour, wind and cloud in the 3D scene. They change its look, not the plant.', inputSchema: { type: 'object', properties: { hour: { type: 'number', minimum: 0, maximum: 23.99 }, wind: { type: 'number', minimum: 0, maximum: 30 }, cloud: { type: 'number', minimum: 0, maximum: 1 } } }, execute: (v) => { playDay(false); setWeather(v); return `It's ${clock(weather.hour)} in the scene.`; } },
    { name: 'desalination_scenario', description: 'Choose how the plant runs.', inputSchema: { type: 'object', properties: { scenario: { type: 'string', enum: Object.keys(PRESETS) } }, required: ['scenario'] }, execute: ({ scenario }) => explanation(preset(scenario)) },
  ]) panels.tool(t);
  api.panels = panels;
} catch (e) { console.warn('Desalination: the shared panels could not load. The page works without them.', e); }
