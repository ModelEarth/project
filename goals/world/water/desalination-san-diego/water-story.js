// Below the scene, beside the controls: where the simulated water and salt go, what makes the discharge saltier, and what that leads to.
import { PERMIT, saltLoad, simulate } from './model.js';
import { FLOWS } from './process-flow.js';

const color = Object.fromEntries(FLOWS.map((f) => [f.id, f.color]));
const n = (v, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const bar = (parts, total) => `<div class="share-bar" aria-hidden="true">${parts.map(([, v, c]) => `<i style="width:${v / total * 100}%;background:${c}"></i>`).join('')}</div>
<dl class="shares">${parts.map(([name, v, c, note]) => `<div><dt><i style="background:${c}"></i>${name}<small>${note}</small></dt><dd>${n(v)} <small>MGD</small></dd></div>`).join('')}</dl>`;

/** The parts that change with the scenario */
export function drawStory(el, s) {
  const salt = saltLoad(s), drinkable = s.fresh / s.plantIntake * 100, times = s.brineSalinity / s.salinity;
  el.water.innerHTML = `<p>Of the <b>${n(s.intake)} million gallons</b> taken from the lagoon each day, <b>${n(s.plantIntake)} million</b> are processed in the plant. <b>${n(s.fresh)} million</b> become drinking water: about <b>${n(drinkable)} of every 100 gallons</b> processed, enough for about ${n(Math.round(s.people / 1000) * 1000)} people.</p>
${bar([['Drinking water', s.fresh, color.fresh, 'Goes to homes and businesses'], ['Brine', s.brine, color.brine, 'Left behind by the membranes, with nearly all their salt'], ['Filter washing', s.backwash, color.filtered, 'Cleans the filters, then goes back'], ['Dilution water', s.dilution, color.dilution, 'Never treated. Only mixed into the brine']], s.intake)}`;
  const scale = Math.max(s.brineSalinity, 70), step = (name, ppt, c, note) => `<div><dt>${name}<small>${note}</small></dt><dd>${n(ppt, 1)} <small>ppt</small></dd><i style="width:${ppt / scale * 100}%;background:${c}"></i></div>`;
  el.salt.innerHTML = `<p>The plant doesn't add salt. About <b>${n(Math.round(salt.in / 100) * 100)} metric tons</b> a day arrive in the seawater that's taken in, and all but about ${n(salt.fresh)} tons go back. It's saltier only because <b>${n(s.fresh)} million gallons of water have been taken out</b> of it.</p>
<dl class="salt-steps">${step('Seawater', s.salinity, color.seawater, 'As it comes in')}${step('Brine', s.brineSalinity, color.brine, `${n(times, 1)} times as salty: the same salt in less water`)}${step('Back to the ocean', s.dischargeSalinity, color.discharge, `After mixing with ${n(s.dilution)} MGD of seawater. ${s.withinLimit ? 'Within' : 'Over'} the ${PERMIT.salinity} ppt limit`)}</dl>`;
  const salty = simulate({ ...s, production: s.fresh, salinity: 36 }), above = s.dischargeSalinity - s.salinity;
  el.more.innerHTML = `<li><b>For the ocean:</b> this discharge is ${n(above, 1)} ppt saltier than the sea. ${s.withinLimit ? `That's ${n(PERMIT.salinity - s.dischargeSalinity, 1)} ppt below the permit's limit.` : `That's ${n(s.dischargeSalinity - PERMIT.salinity, 1)} ppt over the permit's limit, so the plant would need more dilution or less production.`}</li>
<li><b>For the plant:</b> saltier seawater is harder to push through the membranes. ${s.salinity < 35.95 ? `At 36 ppt instead of ${n(s.salinity, 1)}, the pressure would go from ${n(s.pressure)} to ${n(salty.pressure)} bar, and power from ${n(s.power, 1)} to ${n(salty.power, 1)} MW.` : `At 36 ppt, the top of this model's range, it takes ${n(s.pressure)} bar and ${n(s.power, 1)} MW.`}</li>`;
}
