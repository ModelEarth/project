// "How these numbers are calculated": where each number on the page comes from, its formula, units and assumptions.
// value() reads the simulation (model.js). check() works the same number out again from the formula shown here, and
// process-flow.test.mjs compares the two, so the formulas on the page can't drift from what the model does.
import { ASSUMED, M3_PER_MG, PEOPLE_PER_MGD, PERMIT, PRESETS, saltLoad, simulate } from './model.js';

const PDF = 'https://www.waterboards.ca.gov/sandiego/board_info/agendas/2026/december/item5/item5_sd1_revised_tentative_order.pdf';
const order = (section, page, pdf) => ({ name: `Tentative Order R9-2026-0007, ${section}, page ${page}`, url: `${PDF}#page=${pdf}` });
export const SOURCES = {
  example: order('Attachment H.1 (50 MGD example)', 'H.1-1', 186), schematic: order('Figure C-1, flow schematic', 'C-1', 54),
  intake: order('section 4.3.1', '16', 16), salt: order('Table 2, effluent limitations', '7', 7), ocean: order('section 5.1', '16', 16), waste: order('Table 3, permitted discharge flows', '8', 8),
  production: order('Fact Sheet section 2.1', 'F-8', 111), background: order('Attachment H.1, salinity finding', 'H.1-62', 247),
  measured: order('Fact Sheet Table F-2', 'F-11', 114), temperature: order('Fact Sheet section 4.3.4.2.6', 'F-35', 138),
  people: { name: 'San Diego County Water Authority, desalination page', url: 'https://www.sdcwa.org/?p=950' },
  study: { name: 'Petersen et al., 2019, Water 11(2), 208', url: 'https://www2.mdpi.com/2073-4441/11/2/208' },
};
export const KINDS = {
  measured: ['Measured', 'Readings taken at the plant or in the sea, as a published document reports them.'],
  permitted: ['Permitted', 'A limit in the Tentative Order. It says what\'s allowed, not what happened.'],
  documented: ['Documented', 'A design or example figure from an official document. Not a measurement.'],
  calculated: ['Calculated', 'Worked out by this page from the other numbers.'],
  assumed: ['Assumed', 'Chosen for this page, or set by you. No document gives it for this plant.'],
};
export const n = (v, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const BASE = simulate(PRESETS.typical), same = (a, b) => Math.abs(a - b) < .05;
export const atBaseline = (s) => ['plantIntake', 'dilution', 'salinity', 'recovery'].every((k) => Math.abs(s[k] - BASE[k]) < 1e-6) && s.energyRecovery === BASE.energyRecovery;
/** A setting is documented while it's the order's, and assumed once someone changes it */
const setting = (key, kind = 'documented') => (s) => (same(s[key], BASE[key]) && (key !== 'recovery' || Math.abs(s.recovery - .5) < 1e-6) ? kind : 'assumed');
const reused = (s) => (s.energyRecovery ? ASSUMED.recoveryEfficiency * (1 - s.recovery) : 0);

// id, name, unit, d (decimals), kind, value(s), formula, work(s) (the formula with its numbers), check(s), sources, notes
export const GROUPS = [
  ['What you can set', [
    { id: 'plantIntake', name: 'Seawater into the plant', unit: 'MGD', d: 0, kind: setting('plantIntake'), value: (s) => s.plantIntake, formula: 'drinking water ÷ recovery + filter backwash',
      work: (s) => `${n(s.fresh, 1)} ÷ ${n(s.recovery, 2)} + ${n(s.backwash, 1)}`, check: (s) => s.fresh / s.recovery + s.backwash, sources: ['schematic'],
      notes: 'Figure C-1 shows 104 MGD. The slider sets this flow, and drinking water follows from it. The slider covers 20 to 60 MGD of drinking water.' },
    { id: 'dilution', name: 'Seawater added to dilute the brine', unit: 'MGD', d: 0, kind: setting('dilution'), value: (s) => s.dilution, formula: 'the amount you set, or 299 − seawater into the plant if that\'s less',
      work: (s) => `at most ${PERMIT.intake} − ${n(s.plantIntake, 1)} = ${n(PERMIT.intake - s.plantIntake, 1)}`, sources: ['example', 'schematic'], notes: 'The order\'s example has 195 MGD. The order calls it flow augmentation water. It isn\'t treated.' },
    { id: 'salinity', name: 'Seawater salinity', unit: 'ppt', d: 1, kind: 'assumed', value: (s) => s.salinity, formula: 'set directly', work: (s) => `${n(s.salinity, 1)}`, sources: ['background'],
      notes: 'The baseline of 33.5 ppt is this page\'s choice. It\'s inside the range measured at Scripps Pier, 33.42 to 33.66 ppt.' },
    { id: 'recovery', name: 'Water recovery', unit: '%', d: 0, kind: setting('recovery', 'calculated'), value: (s) => s.recovery * 100, formula: 'drinking water ÷ water through the membranes',
      work: (s) => `${n(s.fresh, 1)} ÷ ${n(s.feed, 1)}`, check: (s) => s.fresh / s.feed * 100, sources: ['schematic'], notes: 'The order doesn\'t state a recovery. At the baseline it follows from Figure C-1: 50 ÷ (51 + 49) = 50%. It\'s measured across the membranes only, so it leaves out filter backwash and dilution water.' },
  ]],
  ['Water', [
    { id: 'fresh', name: 'Drinking water made', unit: 'MGD', d: 0, kind: (s) => (same(s.fresh, BASE.fresh) ? 'documented' : 'calculated'), value: (s) => s.fresh, formula: 'seawater into the plant ÷ (1 ÷ recovery + 0.08)', work: (s) => `${n(s.plantIntake, 1)} ÷ (1 ÷ ${n(s.recovery, 2)} + 0.08)`,
      check: (s) => s.plantIntake / (1 / s.recovery + .08), sources: ['example', 'schematic', 'production'], notes: '50 MGD is the order\'s example. The Fact Sheet gives up to 60 MGD as the most the plant could make, with minor modifications.' },
    { id: 'feed', name: 'Filtered seawater to the membranes', unit: 'MGD', d: 0, kind: 'calculated', value: (s) => s.feed, formula: 'drinking water ÷ recovery', work: (s) => `${n(s.fresh, 1)} ÷ ${n(s.recovery, 2)}`, check: (s) => s.fresh / s.recovery, sources: ['schematic'], notes: 'Figure C-1 shows it in two streams, 51 + 49 = 100 MGD.' },
    { id: 'brine', name: 'Brine from the membranes', unit: 'MGD', d: 0, kind: 'calculated', value: (s) => s.brine, formula: 'water through the membranes − drinking water', work: (s) => `${n(s.feed, 1)} − ${n(s.fresh, 1)}`, check: (s) => s.feed - s.fresh, sources: ['schematic', 'waste'],
      notes: 'The membranes\' concentrate only, 50 MGD in Figure C-1. The order\'s "brine waste" also has the filter backwash in it. The order limits concentrate to a yearly average of 60 MGD.' },
    { id: 'backwash', name: 'Filter backwash', unit: 'MGD', d: 1, kind: 'calculated', value: (s) => s.backwash, formula: 'drinking water × 0.08', work: (s) => `${n(s.fresh, 1)} × 0.08`, check: (s) => s.fresh * .08, sources: ['schematic', 'waste'],
      notes: 'Assumption: backwash grows in step with production, at Figure C-1\'s 4 MGD for 50. The order allows a yearly average of up to 7 MGD, and says it may be recycled instead.' },
    { id: 'waste', name: 'Brine waste', unit: 'MGD', d: 0, kind: 'calculated', value: (s) => s.waste, formula: 'brine from the membranes + filter backwash', work: (s) => `${n(s.brine, 1)} + ${n(s.backwash, 1)}`, check: (s) => s.brine + s.backwash, sources: ['example', 'schematic', 'waste'],
      notes: 'The order\'s meaning of brine waste: 54 MGD in its example. The limit is 67 MGD on any day.' },
    { id: 'discharge', name: 'Returned to the ocean', unit: 'MGD', d: 0, kind: 'calculated', value: (s) => s.discharge, formula: 'brine waste + dilution water', work: (s) => `${n(s.waste, 1)} + ${n(s.dilution, 1)}`, check: (s) => s.waste + s.dilution, sources: ['example', 'schematic'], notes: '249 MGD in the order\'s example. Figure C-1 also shows stormwater joining, which this page leaves out.' },
    { id: 'intake', name: 'Seawater taken in', unit: 'MGD', d: 0, kind: 'calculated', value: (s) => s.intake, formula: 'seawater into the plant + dilution water', work: (s) => `${n(s.plantIntake, 1)} + ${n(s.dilution, 1)}`, check: (s) => s.plantIntake + s.dilution, sources: ['schematic', 'intake'], notes: 'Held to the 299 MGD limit.' },
    { id: 'share', name: 'Processed water that becomes drinkable', unit: '%', d: 0, kind: 'calculated', value: (s) => s.fresh / s.plantIntake * 100, formula: 'drinking water ÷ seawater into the plant', work: (s) => `${n(s.fresh, 1)} ÷ ${n(s.plantIntake, 1)}`, check: (s) => 100 / (1 / s.recovery + .08), notes: 'A little less than the recovery, because some water goes to washing the filters.' },
    { id: 'people', name: 'People supplied', unit: 'people', d: 0, kind: 'calculated', value: (s) => Math.round(s.people / 1000) * 1000, formula: 'drinking water × 8,000 people for each MGD', work: (s) => `${n(s.fresh, 1)} × ${n(PEOPLE_PER_MGD)}`, check: (s) => Math.round(s.fresh * 8) * 1000, sources: ['people'], notes: 'From the Water Authority\'s "about 400,000 people" for a plant of about 50 MGD. Rounded to the nearest thousand.' },
  ]],
  ['Salt', [
    { id: 'brineSalinity', name: 'Salinity of the membranes\' brine', unit: 'ppt', d: 1, kind: 'calculated', value: (s) => s.brineSalinity, formula: '(feed × sea salinity − drinking water × 0.2) ÷ brine', work: (s) => `(${n(s.feed, 1)} × ${n(s.salinity, 1)} − ${n(s.fresh, 1)} × 0.2) ÷ ${n(s.brine, 1)}`,
      check: (s) => (s.feed * s.salinity - s.fresh * .2) / s.brine, notes: 'Salt in equals salt out. Assumptions: drinking water keeps 0.2 ppt of salt, and equal volumes are treated as equal weights. The order doesn\'t give this salinity.' },
    { id: 'dischargeSalinity', name: 'Salt going to the ocean', unit: 'ppt', d: 1, kind: 'calculated', value: (s) => s.dischargeSalinity, formula: '(brine × its salinity + (backwash + dilution) × sea salinity) ÷ total returned',
      work: (s) => `(${n(s.brine, 1)} × ${n(s.brineSalinity, 1)} + (${n(s.backwash, 1)} + ${n(s.dilution, 1)}) × ${n(s.salinity, 1)}) ÷ ${n(s.discharge, 1)}`, check: (s) => (s.brine * s.brineSalinity + (s.backwash + s.dilution) * s.salinity) / s.discharge, sources: ['salt'],
      notes: 'The order gives no salinity for its 50 MGD example, so this is the model\'s own result. Compare it with the 42 ppt limit. Assumption: backwash is as salty as the sea.' },
    { id: 'saltIn', name: 'Salt taken in each day', unit: 'metric tons', d: -2, kind: 'calculated', value: (s) => saltLoad(s).in, formula: 'seawater taken in × 3,785.41 m³ × 1.025 × sea salinity ÷ 1,000', work: (s) => `${n(s.intake, 1)} × 3,785.41 × 1.025 × ${n(s.salinity, 1)} ÷ 1,000`,
      check: (s) => s.intake * 3785.41 * 1.025 * s.salinity / 1000, notes: 'Rounded to the nearest hundred. Assumption: a cubic meter weighs 1.025 metric tons, about right for seawater.' },
    { id: 'saltFresh', name: 'Salt left in the drinking water each day', unit: 'metric tons', d: 0, kind: 'calculated', value: (s) => saltLoad(s).fresh, formula: 'drinking water × 3,785.41 m³ × 1.025 × 0.2 ÷ 1,000', work: (s) => `${n(s.fresh, 1)} × 3,785.41 × 1.025 × 0.2 ÷ 1,000`, check: (s) => s.fresh * 3785.41 * 1.025 * .2 / 1000, notes: 'Depends on the assumed 0.2 ppt.' },
  ]],
  ['Pressure and energy (rough estimates)', [
    { id: 'pressure', name: 'Membrane pressure', unit: 'bar', d: 0, kind: 'calculated', value: (s) => s.pressure, formula: '0.76 × brine salinity × (18 + 273.15) ÷ 298.15 + 8', work: (s) => `0.76 × ${n(s.brineSalinity, 1)} × 291.15 ÷ 298.15 + 8`, check: (s) => .76 * s.brineSalinity * 291.15 / 298.15 + 8,
      notes: 'The osmotic pressure of the saltiest water, plus a push to move water through. The order gives no pressure. Assumptions: 0.76 bar for each ppt at 25 °C, 18 °C water, 8 bar of extra push.' },
    { id: 'energy', name: 'Energy', unit: 'kWh/m³', d: 1, kind: 'calculated', value: (s) => s.energy, formula: 'pressure × (1 − energy reused) ÷ recovery ÷ 36 ÷ 0.88 + 1.6', work: (s) => `${n(s.pressure, 1)} × (1 − ${n(reused(s), 3)}) ÷ ${n(s.recovery, 2)} ÷ 36 ÷ 0.88 + 1.6`,
      check: (s) => s.pressure * (1 - (s.energyRecovery ? .95 * (1 - s.recovery) : 0)) / s.recovery / 36 / .88 + 1.6, notes: 'Per cubic meter of drinking water. 36 bar·m³ is 1 kWh. Energy reused is 0.95 × (1 − recovery), or 0 with the devices off. The efficiencies and the 1.6 for everything else are assumptions. The order gives no energy use.' },
    { id: 'power', name: 'Electric power', unit: 'MW', d: 0, kind: 'calculated', value: (s) => s.power, formula: 'energy × drinking water × 3,785.41 m³ ÷ 24 hours ÷ 1,000', work: (s) => `${n(s.energy, 2)} × ${n(s.fresh, 1)} × 3,785.41 ÷ 24 ÷ 1,000`, check: (s) => s.energy * s.fresh * 3785.41 / 24 / 1000, notes: 'An average over the day. Not checked against the plant\'s records.' },
  ]],
];
const fixed = (kind, name, value, unit, sources, notes) => ({ name, fixed: value, unit, kind, sources, notes });
GROUPS.push(['Limits in the order', [
  fixed('permitted', 'Seawater intake', `${PERMIT.intake}`, 'MGD', ['intake'], 'The intake must not exceed this.'),
  fixed('permitted', 'Salinity of the discharge', '42.0', 'ppt', ['salt'], 'Daily average, sampled at the discharge pond (station M-002).'),
  fixed('permitted', 'Brine waste on any day', `${PERMIT.waste}`, 'MGD', ['waste'], 'Concentrate and filter backwash together. The yearly averages are 60 MGD of concentrate and 7 MGD of backwash.'),
  fixed('permitted', 'Salinity 200 meters from the channel', '2.0 above natural', 'ppt', ['ocean'], 'Anywhere from the surface to the seafloor. This page doesn\'t simulate mixing in the ocean, so it can\'t say whether a scenario meets this.'),
]], ['Measured', [
  fixed('measured', 'Highest salinity of the discharge', '41.9', 'ppt', ['measured'], 'July 2019 to July 2025. It\'s the highest reading, so don\'t compare it with a typical day.'),
  fixed('measured', 'Temperature of the discharge', '54.7 to 78.5', '°F', ['temperature'], 'During the permit term. That\'s 12.6 to 25.8 °C. The model\'s 18 °C is inside it.'),
  fixed('measured', 'Natural salinity at Scripps Pier', '33.42 to 33.66', 'ppt', ['background'], 'Monthly means, April 2005 to April 2025.'),
  fixed('measured', 'Added salinity near the seafloor', 'up to 2.7', 'units', ['study'], 'About 600 meters offshore, before the 2024 intake was built.'),
]], ['Assumed by the model', [
  fixed('assumed', 'Salt left in drinking water', `${ASSUMED.freshSalinity}`, 'ppt', [], 'Typical of seawater membranes.'),
  fixed('assumed', 'Pump efficiency', `${ASSUMED.pumpEfficiency * 100}`, '%', [], 'Typical of large high-pressure pumps, with their motors.'),
  fixed('assumed', 'Energy recovery efficiency', `${ASSUMED.recoveryEfficiency * 100}`, '%', [], 'Typical of pressure exchangers.'),
  fixed('assumed', 'Extra pressure to drive the water', `${ASSUMED.drivingPressure}`, 'bar', [], 'Above the osmotic pressure.'),
  fixed('assumed', 'Water temperature', `${ASSUMED.temperature}`, '°C', [], 'The same all year.'),
  fixed('assumed', 'Everything besides the membrane pumps', `${ASSUMED.otherEnergy}`, 'kWh/m³', [], 'Intake, filters and delivery pumps.'),
]]);

const num = (v, d) => (d < 0 ? n(Math.round(v / 10 ** -d) * 10 ** -d) : n(v, d));
export const shown = (row, s) => num(row.value(s), row.d);

// The order's figures against the model's, for its two production examples
const COMPARE = [
  ['Drinking water', '50', 'fresh', 'H.1-1 and C-1'], ['Brine from the membranes', '50', 'brine', 'C-1'], ['Filter backwash', '4', 'backwash', 'C-1'], ['Brine waste', '54', 'waste', 'H.1-1 and C-1'],
  ['Dilution water', '195', 'dilution', 'H.1-1 and C-1'], ['Total discharge', '249', 'discharge', 'H.1-1 and C-1'], ['Seawater into the plant', '104', 'plantIntake', 'C-1'], ['Total intake', '299', 'intake', 'C-1'],
];
export const comparison = COMPARE.map(([name, official, key, page]) => ({ name, official: Number(official), key, page }));

/** Fills el once. The returned function shows a new scenario, and leaves open rows open. */
export function createCalculations(el, { reset }) {
  const tag = (k) => `<span class="kind is-${k}">${KINDS[k][0]}</span>`, max = simulate(PRESETS.maximum), rows = [];
  const cite = (ids) => (ids?.length ? ids.map((i) => `<a href="${SOURCES[i].url}" target="_blank" rel="noopener">${SOURCES[i].name}</a>`).join('<br>') : 'No document. See the assumptions.');
  const line = (a, b, attr = '') => `<div><dt>${a}</dt><dd${attr}>${b}</dd></div>`;
  el.innerHTML = `<p>The main source is the San Diego Water Board's <a href="${PDF}" target="_blank" rel="noopener">Tentative Order R9-2026-0007</a> (December 2026). It's a proposed permit, and this page hasn't confirmed that it was adopted. Links open the order at the right page.</p>
<dl class="kinds">${Object.entries(KINDS).map(([k, [, about]]) => `<div><dt>${tag(k)}</dt><dd>${about}</dd></div>`).join('')}</dl>
<p class="baseline"><span data-baseline></span> <button type="button" data-reset>↺ Reset to the documented baseline</button></p>
<h3>The order's example and this model</h3>
<p>For 50 MGD of drinking water, the order says 249 MGD goes to the ocean: <b>54 MGD of brine waste</b> and 195 MGD of dilution water. This page shows <b>50 MGD of brine</b>. Both are right, because they count different things. The order's brine waste is the membranes' 50 MGD of concentrate <b>plus</b> 4 MGD of filter backwash. The model keeps the two apart because only the concentrate is extra salty.</p>
<div class="wide"><table><thead><tr><th>MGD</th><th>The order ${tag('documented')}</th><th>Model, same example ${tag('calculated')}</th><th>Your scenario now ${tag('calculated')}</th><th>Page in the order</th></tr></thead><tbody>
${comparison.map((c) => `<tr><th>${c.name}</th><td>${c.official}</td><td>${n(BASE[c.key], 1)}</td><td data-now="${c.key}"></td><td>${c.page}</td></tr>`).join('')}
<tr><th>Salinity of the discharge, ppt</th><td>Not given</td><td>${n(BASE.dischargeSalinity, 1)}</td><td data-now="dischargeSalinity"></td><td>Limit of 42.0, page 7</td></tr></tbody></table></div>
<p><b>What the simple model leaves out:</b> it has one flow through the membranes, while Figure C-1 splits it in two, with half passing through energy recovery. It also leaves out stormwater, solids sent to landfill, and treatment after the membranes. The figure says its own flows are theoretical, and that actual flows depend on demand.</p>
<p><b>At 60 MGD</b> the order uses more than one set of figures. Page H.1-1 says 239 MGD is discharged and 127 MGD feeds the plant. Pages 8 and F-10 use 238 MGD: 60 of concentrate and 178 of dilution, without backwash. All of them can't happen at once, since 127 + 178 is over the 299 MGD intake limit. The model stays within that limit, so it uses ${n(max.plantIntake, 1)} MGD in the plant and ${n(max.dilution, 1)} for dilution, and discharges ${n(max.discharge)} MGD at ${n(max.dischargeSalinity, 1)} ppt.</p>
<div class="row-tools"><h3>Every number, and its formula</h3><button type="button" data-all>Open all</button></div>
${GROUPS.map(([title, list]) => `<h4>${title}</h4>${list.map((r) => `<details class="calc" ${r.id ? `data-row="${r.id}"` : ''}><summary><span data-kind>${typeof r.kind === 'string' ? tag(r.kind) : ''}</span><b>${r.name}</b><output>${r.fixed ?? ''} <small>${r.unit}</small></output></summary>
<dl>${r.formula ? line('Formula', r.formula) + line('With these numbers', '', ' data-work') : ''}${line('Unit', { MGD: 'MGD, million US gallons a day', ppt: 'ppt, parts of salt per thousand parts of water' }[r.unit] || r.unit)}${line('Source', r.sources?.length || r.kind === 'assumed' || r.formula ? cite(r.sources) : '')}${line('Notes and assumptions', r.notes)}</dl></details>`).join('')}`).join('')}`;
  for (const [, list] of GROUPS) for (const r of list) if (r.id) rows.push([r, el.querySelector(`[data-row="${r.id}"]`)]);
  el.querySelector('[data-reset]').addEventListener('click', reset);
  const all = el.querySelector('[data-all]'); all.addEventListener('click', () => { const open = all.textContent === 'Open all'; for (const d of el.querySelectorAll('.calc')) d.open = open; all.textContent = open ? 'Close all' : 'Open all'; });
  return (s) => {
    const base = atBaseline(s);
    el.querySelector('[data-baseline]').textContent = base ? 'You\'re looking at the documented baseline, the order\'s 50 MGD example.' : 'This scenario is different from the documented baseline.';
    el.querySelector('[data-reset]').disabled = base;
    for (const td of el.querySelectorAll('[data-now]')) td.textContent = n(s[td.dataset.now], 1);
    for (const [r, d] of rows) {
      d.querySelector('[data-kind]').innerHTML = tag(typeof r.kind === 'string' ? r.kind : r.kind(s));
      d.querySelector('output').innerHTML = `${shown(r, s)} <small>${r.unit}</small>`;
      d.querySelector('[data-work]').textContent = r.id === 'dilution' || r.id === 'salinity' ? r.work(s) : `${r.work(s)} = ${shown(r, s)} ${r.unit}`;
    }
  };
}
