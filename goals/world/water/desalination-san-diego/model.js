// The plant's water, salt and energy balance. Flows in MGD (million US gallons a day), salinity in ppt (parts per thousand).
// calculations.js shows every formula here on the page, with its source.
// PERMIT and the typical flows are from the San Diego Water Board's Tentative Order R9-2026-0007 (limits, and Figure C-1's
// flow schematic). ASSUMED values are this model's own, chosen to be typical of seawater reverse osmosis.
export const PERMIT = Object.freeze({ intake: 299, salinity: 42, waste: 67 });
export const ASSUMED = Object.freeze({ freshSalinity: .2, pumpEfficiency: .88, recoveryEfficiency: .95, drivingPressure: 8, temperature: 18, otherEnergy: 1.6 });
export const BACKWASH = 4 / 50; // filter backwash, as a share of the drinking water made (Figure C-1)
export const PEOPLE_PER_MGD = 8000; // about 400,000 people from 50 MGD (San Diego County Water Authority)
export const M3_PER_MG = 3785.41;
export const PRESETS = Object.freeze({
  typical: { production: 50, recovery: .5, dilution: 195, salinity: 33.5, energyRecovery: true },
  maximum: { production: 60, recovery: .5, dilution: 178, salinity: 33.5, energyRecovery: true },
  undiluted: { production: 50, recovery: .5, dilution: 40, salinity: 33.5, energyRecovery: true },
  wasteful: { production: 50, recovery: .5, dilution: 195, salinity: 33.5, energyRecovery: false },
});
export const LIMITS = Object.freeze({ production: [20, 60], recovery: [.4, .55], dilution: [0, 240], salinity: [32, 36] });
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** The drinking water made from a flow of seawater into the plant, and the other way around. Both include the filters' backwash. */
export const productionFrom = (plantIntake, recovery) => plantIntake / (1 / recovery + BACKWASH);
export const plantIntakeFor = (production, recovery) => production * (1 / recovery + BACKWASH);

/** Osmotic pressure in bar: about .76 bar for each ppt of sea salt at 25 °C, in proportion to absolute temperature */
export const osmotic = (ppt, celsius) => .76 * ppt * (celsius + 273.15) / 298.15;

export function simulate(input) {
  const c = {};
  for (const [k, [a, b]] of Object.entries(LIMITS)) {
    if (!Number.isFinite(input[k])) throw new TypeError(`${k} must be finite`);
    c[k] = clamp(input[k], a, b);
  }
  const fresh = c.production, feed = fresh / c.recovery, brine = feed - fresh, backwash = fresh * BACKWASH;
  const plantIntake = feed + backwash;
  const dilution = Math.min(c.dilution, PERMIT.intake - plantIntake); // the intake limit comes first
  const brineSalinity = (feed * c.salinity - fresh * ASSUMED.freshSalinity) / brine;
  const discharge = brine + backwash + dilution;
  const dischargeSalinity = (brine * brineSalinity + (backwash + dilution) * c.salinity) / discharge;
  // Pressure has to beat the osmotic pressure of the saltiest water, at the membranes' far end.
  const pressure = osmotic(brineSalinity, ASSUMED.temperature) + ASSUMED.drivingPressure;
  const reused = input.energyRecovery ? ASSUMED.recoveryEfficiency * (1 - c.recovery) : 0; // pressure handed from brine to new seawater
  const membraneEnergy = pressure * (1 - reused) / c.recovery / 36 / ASSUMED.pumpEfficiency; // kWh per m³ of drinking water; 36 bar·m³ = 1 kWh
  const energy = membraneEnergy + ASSUMED.otherEnergy;
  const waste = brine + backwash; // what the order calls brine waste
  return { ...c, waste, withinWaste: waste <= PERMIT.waste + 1e-9, energyRecovery: !!input.energyRecovery, fresh, feed, brine, backwash, plantIntake, dilution, dilutionLimited: dilution < c.dilution - 1e-9,
    intake: plantIntake + dilution, brineSalinity, discharge, dischargeSalinity, withinLimit: dischargeSalinity <= PERMIT.salinity,
    pressure, membraneEnergy, energy, power: energy * fresh * M3_PER_MG / 24 / 1000, people: fresh * PEOPLE_PER_MGD };
}

/** About how much salt moves in a day, in metric tons. Takes a cubic meter of any of the water as 1.025 metric tons, seawater's weight. */
export function saltLoad(s) {
  const tons = (flow, ppt) => flow * M3_PER_MG * 1.025 * ppt / 1000;
  return { in: tons(s.intake, s.salinity), fresh: tons(s.fresh, ASSUMED.freshSalinity), out: tons(s.discharge, s.dischargeSalinity) };
}

export function explanation(s) {
  if (!s.withinLimit) return `The water going back to the ocean is ${s.dischargeSalinity.toFixed(1)} ppt, over the permit's ${PERMIT.salinity} ppt limit. Mix in more seawater, or make less drinking water.`;
  if (!s.withinWaste) return `Brine and filter backwash come to ${Math.round(s.waste)} MGD, over the order's ${PERMIT.waste} MGD limit for any day. Raise the recovery, or make less drinking water.`;
  if (!s.energyRecovery) return 'Without energy recovery, the pressure left in the brine is thrown away, and the pumps have to supply it all again.';
  if (s.dilutionLimited) return `The intake is at its ${PERMIT.intake} MGD limit, so dilution is held to ${Math.round(s.dilution)} MGD.`;
  return `About ${Math.round(s.recovery * 100)}% of the seawater through the membranes becomes drinking water. The rest leaves about ${(s.brineSalinity / s.salinity).toFixed(1)} times as salty as the sea, then is mixed with more seawater before it reaches the ocean.`;
}
