// Educational microgrid: power at the AC bus (kW), stored battery energy (kWh).
export const DEFAULTS = Object.freeze({ solarKW: 60, windKW: 30, batteryKWh: 120,
  chargeKW: 35, dischargeKW: 35, efficiency: .95, minimumSOC: .1, initialSOC: .5 });
export const TARP_CAPACITY = Object.freeze({ carport:24, vehicle:12, none:0 });
export const PRESETS = Object.freeze({
  sunny: { hour: 14, wind: 6, cloud: .05 }, evening: { hour: 19, wind: 4, cloud: .15 },
  windy: { hour: 23, wind: 10, cloud: .2 }, calm: { hour: 21, wind: 1, cloud: .85 }
});
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function finite(v, name) { if (!Number.isFinite(v)) throw new TypeError(`${name} must be finite`); return v; }
export function validateConfig(c) {
  for (const k of ['solarKW','windKW','batteryKWh','chargeKW','dischargeKW']) {
    finite(c[k], k); if (c[k] < 0 || (k === 'batteryKWh' && c[k] === 0)) throw new RangeError(k);
  }
  for (const k of ['efficiency','minimumSOC','initialSOC']) finite(c[k], k);
  if (c.efficiency <= 0 || c.efficiency > 1 || c.minimumSOC < 0 || c.minimumSOC > 1 || c.initialSOC < c.minimumSOC || c.initialSOC > 1) throw new RangeError('Invalid battery assumptions');
}
export function production(hour, wind, cloud, c = DEFAULTS) {
  finite(hour,'hour'); finite(wind,'wind'); finite(cloud,'cloud');
  const h = ((hour % 24) + 24) % 24;
  const sun = Math.max(0, Math.sin((h - 6) / 12 * Math.PI));
  // Illustrative cut-in 3 m/s, rated 12 m/s, cut-out 25 m/s.
  const w = wind < 3 || wind >= 25 ? 0 : Math.min(1, (wind ** 3 - 27) / (12 ** 3 - 27));
  const demand = 13 + 12 * Math.exp(-(((h - 8) / 2) ** 2)) + 27 * Math.exp(-(((h - 19) / 2.5) ** 2));
  return { hour: h, sun, solar: c.solarKW * sun * (1 - .85 * clamp(cloud, 0, 1)), wind: c.windKW * w, demand };
}
export function dispatch(p, energy, dtHours, c = DEFAULTS) {
  finite(dtHours,'dtHours'); if (dtHours <= 0) throw new RangeError('dtHours must be positive');
  energy = clamp(finite(energy,'energy'), c.batteryKWh * c.minimumSOC, c.batteryKWh);
  const balance = p.solar + p.wind - p.demand;
  let charge = 0, discharge = 0;
  if (balance >= 0) charge = Math.min(balance, c.chargeKW, (c.batteryKWh - energy) / (c.efficiency * dtHours));
  else discharge = Math.min(-balance, c.dischargeKW, (energy - c.minimumSOC * c.batteryKWh) * c.efficiency / dtHours);
  const grid = p.demand + charge - p.solar - p.wind - discharge; // positive = import
  const nextEnergy = clamp(energy + (charge * c.efficiency - discharge / c.efficiency) * dtHours, c.minimumSOC * c.batteryKWh, c.batteryKWh);
  return { ...p, energy, nextEnergy, soc: energy / c.batteryKWh, charge, discharge,
    grid: Math.abs(grid) < 1e-9 ? 0 : grid, loss: charge * (1 - c.efficiency) + discharge * (1 / c.efficiency - 1) };
}
// Replay from midnight for every preview. Scrubbing cannot create or erase charge.
export function simulate(hour, wind, cloud, c = DEFAULTS) {
  validateConfig(c); finite(hour,'hour');
  const h = clamp(hour, 0, 24), step = 1 / 120;
  let energy = c.initialSOC * c.batteryKWh;
  for (let t = 0; t < h - 1e-10;) {
    const dt = Math.min(step, h - t);
    energy = dispatch(production(t + dt / 2, wind, cloud, c), energy, dt, c).nextEnergy;
    t += dt;
  }
  return dispatch(production(h, wind, cloud, c), energy, step, c);
}
export function explanation(s) {
  if (s.grid > .05) return 'The neighborhood needs more power than renewables and the battery can provide. The grid supplies the difference.';
  if (s.discharge > .05) return 'The battery is releasing stored energy to help solar and wind meet neighborhood demand.';
  if (s.charge > .05) return 'Renewables are meeting demand. Surplus electricity is charging the community battery' + (s.grid < -.05 ? ' and flowing to the grid.' : '.');
  if (s.grid < -.05) return 'The battery is full or charge-limited. Surplus renewable electricity is exported to the grid.';
  return 'Local generation is matching neighborhood demand.';
}
