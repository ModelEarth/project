import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate, PRESETS, PERMIT, LIMITS, ASSUMED, M3_PER_MG, saltLoad } from './model.js';
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('water and salt balance across the controls', () => {
  for (const production of [20, 35, 50, 60]) for (const recovery of [.4, .5, .55]) for (const dilution of LIMITS.dilution) for (const salinity of [32, 33.5, 36]) {
    const s = simulate({ ...PRESETS.typical, production, recovery, dilution, salinity });
    near(s.intake, s.fresh + s.discharge, 1e-9);
    near(s.intake * salinity, s.fresh * ASSUMED.freshSalinity + s.discharge * s.dischargeSalinity, 1e-6);
    assert.ok(s.intake <= PERMIT.intake + 1e-9 && s.dilution >= 0);
  }
});
test("typical flows match the permit's flow schematic (Figure C-1)", () => {
  const s = simulate(PRESETS.typical);
  near(s.plantIntake, 104, .01); near(s.intake, 299, .01); near(s.brine, 50, .01); near(s.discharge, 249, .01);
  assert.ok(s.withinLimit);
});
test('the permitted maximum stays just under the salinity limit, and too little dilution goes over it', () => {
  const s = simulate(PRESETS.maximum);
  assert.ok(s.dischargeSalinity > 41 && s.withinLimit, String(s.dischargeSalinity));
  assert.equal(simulate(PRESETS.undiluted).withinLimit, false);
});
test('energy recovery saves about what the plant reports', () => {
  const on = simulate(PRESETS.typical), off = simulate(PRESETS.wasteful);
  near(1 - on.membraneEnergy / off.membraneEnergy, .46, .03); // 46 percent of the reverse osmosis energy
  const savedGWh = (off.energy - on.energy) * on.fresh * M3_PER_MG * 365 / 1e6;
  assert.ok(savedGWh > 110 && savedGWh < 150, String(savedGWh)); // published figures: 116 and 146
});
test('saltier water takes more pressure, and bad input is refused', () => {
  const p = (o) => simulate({ ...PRESETS.typical, ...o }).pressure;
  assert.ok(p({ salinity: 36 }) > p({ salinity: 32 }));
  assert.throws(() => simulate({ ...PRESETS.typical, production: NaN }), TypeError);
});

test('all the salt that comes in goes out, nearly all of it to the ocean', () => {
  for (const p of Object.values(PRESETS)) { const t = saltLoad(simulate(p)); assert.ok(Math.abs(t.in - t.fresh - t.out) < 1e-6 * t.in); assert.ok(t.fresh < .01 * t.in); }
});
