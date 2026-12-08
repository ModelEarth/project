// Season, day or night, and holiday: each is a set of numbers (light, sky, dust, foliage colors) that the frame eases toward,
// so changing one never rebuilds anything.
const S = { season: 2, night: 0, holiday: 0, edit: 0, time: 0, nightK: 0, paused: false, wind: 1 };
const E_ = { sunC: 0, disc: 3, skyZ: 4, expo: 7, skyH: 8, stars: 11, ambG: 12, fogD: 15, fogB: 16, fogH: 19, fogC: 20, scat: 23, wind: 24, snow: 25, frost: 26, bloom: 27, fruit: 28, shim: 29, grs: 30, ice: 33, mdw: 34, lamps: 35 + 2, skyS: 38, cloud: 41, discS: 42, win: 43, spirit: 44, snowfall: 45, petals: 46, leaves: 47, pal: 48 };
const EN = 48 + 64, Ecur = new Float32Array(EN), Etgt = new Float32Array(EN);
const set3 = (a, o, r, g, b) => { a[o] = r; a[o + 1] = g; a[o + 2] = b; };
const PAL = [ // species: spring, summer, autumn, winter as [r,g,b,leaves]
  [[.17, .25, .13, 1], [.15, .23, .12, 1], [.16, .22, .125, 1], [.15, .21, .14, 1]],          // 0 pine
  [[.18, .27, .19, 1], [.16, .25, .18, 1], [.17, .245, .185, 1], [.16, .23, .19, 1]],        // 1 juniper
  [[.5, .2, .1, .9], [.3, .26, .08, 1], [.7, .2, .09, 1], [.3, .1, .06, .03]],               // 2 Japanese maple
  [[.34, .5, .1, .9], [.22, .4, .08, 1], [.86, .62, .14, 1], [.5, .4, .1, .02]],              // 3 ginkgo
  [[.2, .34, .12, 1], [.17, .31, .11, 1], [.22, .25, .12, 1], [.2, .24, .13, .85]],              // 4 azalea
  [[.95, .66, .74, 1], [.17, .33, .08, 1], [.8, .36, .08, .9], [.3, .2, .1, .02]],             // 5 cherry
  [[.3, .46, .1, .92], [.15, .31, .07, 1], [.72, .3, .06, .95], [.25, .18, .1, .035]],         // 6 forest broadleaf
  [[.36, .5, .14, .95], [.22, .38, .1, 1], [.74, .46, .1, 1], [.3, .22, .1, .03]],             // 7 larch
  [[.26, .44, .1, .95], [.16, .33, .07, 1], [.42, .4, .08, .95], [.25, .2, .1, .02]],          // 8 orchard
  [[.38, .52, .12, .92], [.2, .36, .08, 1], [.82, .56, .11, .95], [.3, .25, .1, .03]],         // 9 birch
  [[.16, .25, .12, 1], [.14, .23, .11, 1], [.15, .22, .115, 1], [.14, .21, .12, 1]],            // 10 evergreen shrub
  [[.34, .44, .1, .92], [.17, .3, .07, 1], [.66, .24, .1, .95], [.25, .15, .1, .03]],          // 11 red forest broadleaf
  [[.06, .17, .06, 1], [.06, .17, .06, 1], [.06, .17, .06, 1], [.06, .17, .06, 1]],            // 12 garland
];
function fillEnv(a, season, night, holiday) {
  if (holiday) season = 3;
  const sp = season === 0, su = season === 1, au = season === 2, wi = season === 3;
  a.fill(0);
  // late afternoon: a low warm sun, cool shadows
  set3(a, E_.sunC, su ? 5.6 : au ? 5.6 : wi ? 4.3 : 4.8, su ? 3.9 : au ? 3.4 : wi ? 3.4 : 3.6, su ? 2.3 : au ? 1.6 : wi ? 2.5 : 2.3); a[E_.disc] = 1;
  set3(a, E_.skyZ, .09, .18, .48); set3(a, E_.skyH, .47, .47, .58); set3(a, E_.skyS, 1.5, .9, .46);
  set3(a, E_.ambG, .3, .23, .15); a[E_.expo] = 1;
  a[E_.fogD] = .0042 * (sp ? 1.5 : su ? .7 : au ? .85 : 1.2); set3(a, E_.fogB, 1, .84, .64); a[E_.fogH] = 70;
  set3(a, E_.fogC, .18, .2, .38); a[E_.scat] = 1;
  a[E_.wind] = au ? 1.3 : wi ? .7 : 1; a[E_.cloud] = sp ? .9 : su ? .45 : au ? .7 : .8; a[E_.discS] = .00016;
  a[E_.bloom] = sp ? 1 : 0; a[E_.fruit] = au ? 1 : su ? .35 : 0; a[E_.shim] = 1; a[E_.snow] = wi ? 1 : 0; a[E_.frost] = wi ? 1 : 0; a[E_.ice] = wi ? 1 : 0;
  set3(a, E_.grs, sp ? .3 : su ? .26 : au ? .33 : .3, sp ? .43 : su ? .38 : au ? .37 : .33, sp ? .2 : su ? .18 : au ? .2 : .2);
  set3(a, E_.mdw, sp ? .3 : su ? .31 : au ? .42 : .4, sp ? .41 : su ? .38 : au ? .4 : .36, sp ? .17 : su ? .16 : au ? .19 : .22);
  a[E_.petals] = sp ? 1 : 0; a[E_.leaves] = au ? 1 : 0;
  if (wi) { set3(a, E_.skyH, .7, .75, .88); set3(a, E_.fogC, .26, .29, .4); set3(a, E_.ambG, .34, .36, .44); }
  if (holiday && !night) { // dusk
    set3(a, E_.sunC, 1.5, .78, .5); set3(a, E_.skyZ, .09, .12, .3); set3(a, E_.skyH, .3, .26, .46); set3(a, E_.skyS, 1.25, .5, .3);
    set3(a, E_.ambG, .1, .1, .17); set3(a, E_.fogC, .09, .09, .18); a[E_.fogD] *= 1.3; a[E_.lamps] = 1; a[E_.win] = 1; a[E_.expo] = 1.05; a[E_.stars] = .25; a[E_.shim] = 0; a[E_.spirit] = 1; a[E_.snowfall] = 1;
  }
  if (night) {
    set3(a, E_.sunC, .06, .095, .18); a[E_.disc] = .5; a[E_.discS] = .0006;
    set3(a, E_.skyZ, .006, .013, .045); set3(a, E_.skyH, .03, .065, .17); set3(a, E_.skyS, .09, .1, .2);
    set3(a, E_.ambG, .014, .016, .028); set3(a, E_.fogC, .01, .015, .034); a[E_.scat] = .5;
    a[E_.stars] = 1; a[E_.lamps] = 1; a[E_.win] = 1; a[E_.expo] = 2.1; a[E_.shim] = 0; a[E_.cloud] *= .5;
    if (holiday) { a[E_.fogD] *= 1.25; a[E_.expo] = 1.5; a[E_.spirit] = 1; a[E_.snowfall] = 1; }
  }
  // the colors above are picked by eye (as on screen); the shaders want them linear
  for (let i = 0; i < 16; i++) { const p = PAL[min(i, PAL.length - 1)][season]; for (let k = 0; k < 4; k++) a[E_.pal + i * 4 + k] = k < 3 ? pow(p[k], 1.8) * .8 : p[k]; }
  for (let k = 0; k < 3; k++) { a[E_.grs + k] = pow(a[E_.grs + k], 1.9); a[E_.mdw + k] = pow(a[E_.mdw + k], 1.9) * .8; if (!night && !holiday) a[E_.sunC + k] *= .7; }
}
function visMask() {
  const se = S.holiday ? 3 : S.season;
  return 1 | 1 << (VIS.SPRING + se) | (S.holiday ? 1 << VIS.HOLIDAY : 1 << VIS.NOHOLIDAY) | (S.night ? 1 << VIS.NIGHT : 1 << VIS.DAY) | (S.edit ? 1 << VIS.EDIT : 0) | (se !== 3 ? 1 << VIS.NOTWINTER : 1 << VIS.SNOW);
}
function setMode(season, night, holiday, snap) {
  S.season = season; S.night = night ? 1 : 0; S.holiday = holiday ? 1 : 0;
  fillEnv(Etgt, S.season, S.night, S.holiday);
  if (snap) { Ecur.set(Etgt); S.nightK = S.night; }
}
// Ease the current numbers toward the target. The light's direction can't be eased, so it swaps while the light is dimmed.
const lightDir = [SUN_DIR[0], SUN_DIR[1], SUN_DIR[2]];
function stepEnv(dt) {
  const k = 1 - exp(-dt * 1.8);
  for (let i = 0; i < EN; i++) Ecur[i] += (Etgt[i] - Ecur[i]) * k;
  S.nightK += (S.night - S.nightK) * k;
  const d = S.nightK > .5 ? MOON_DIR : SUN_DIR; lightDir[0] = d[0]; lightDir[1] = d[1]; lightDir[2] = d[2];
  return sstep(0, 1, abs(S.nightK - .5) * 2); // how much of the light is up, through the swap
}
