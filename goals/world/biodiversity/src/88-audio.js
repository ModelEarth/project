// Sound, made as it plays by one audio worklet: wind, birds, running water, crickets at night, and quiet music.
// The page only sets a few numbers on it each frame (how near the water is, day or night), so nothing is allocated.
const AU = { ctx: null, node: null, on: true, p: null, started: false };
const WORKLET = `
class HG extends AudioWorkletProcessor {
  static get parameterDescriptors() { return ['wind', 'water', 'birds', 'night', 'music', 'hol', 'vol'].map(name => ({ name, defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' })); }
  constructor() {
    super(); this.s = 22222; this.t = 0; this.w1 = 0; this.w2 = 0; this.b1 = 0; this.b2 = 0; this.gust = 0; this.vol = 0;
    this.bt = 1; this.bf = 0; this.bd = 0; this.bp = 0; this.bn = 0; this.br = 0; this.bpan = .5; this.be = 1; this.bs = 1;
    this.dr = new Float32Array(24); this.cp = 0;
    this.vf = new Float32Array(6); this.va = new Float32Array(6); this.vp = new Float32Array(6); this.vd = new Float32Array(6); this.vn = 0; this.beat = 0; this.step = 0;
    this.dl = new Float32Array(32768); this.dr2 = new Float32Array(32768); this.di = 0;
    this.pent = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
    this.carol = [4, 4, 11, 11, 9, 7, 6, 4, 2, 4, 6, 7, 9, 11, -1, 4, 4, 11, 11, 9, 7, 6, 4, 2, 4, 6, 7, 9, 11, -1, 11, 12, 9, 11, 12, 14, 16, 11, 9, 7, 4, 6, 7, 9, -1, -1];
  }
  r() { let s = this.s; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.s = s; return (s >>> 0) / 4294967296; }
  note(semi, amp, dec) { const i = this.vn = (this.vn + 1) % 6; this.vf[i] = 220 * Math.pow(2, semi / 12) * 6.2831853 / sampleRate; this.va[i] = amp; this.vd[i] = dec; this.vp[i] = 0; }
  process(inp, out, p) {
    const L = out[0][0], R = out[0][1] || L, n = L.length, sr = sampleRate, wind = p.wind[0], water = p.water[0], birds = p.birds[0], night = p.night[0], music = p.music[0], hol = p.hol[0], vt = p.vol[0];
    for (let i = 0; i < n; i++) {
      this.vol += (vt - this.vol) * .0004;
      const x = this.r() * 2 - 1, x2 = this.r() * 2 - 1, t = this.t += 1 / sr;
      // wind: slow noise through a low filter that opens with the gusts
      this.gust += ((.5 + .5 * Math.sin(t * .23) * Math.sin(t * .071 + 1)) - this.gust) * .00005;
      const k = .012 + .03 * this.gust; this.w1 += (x - this.w1) * k; this.w2 += (this.w1 - this.w2) * k;
      let l = this.w2 * wind * (1.2 + 2.5 * this.gust), r = l;
      // water: hiss in a middle band, and drops that ring for an instant
      this.b1 += (x2 - this.b1) * .28; this.b2 += (this.b1 - this.b2) * .035; let wa = (this.b1 - this.b2) * .16;
      if (this.r() < 26 / sr * (.3 + water)) { const j = (this.cp = (this.cp + 1) % 8) * 3; this.dr[j] = (500 + 1700 * this.r() * this.r()) * 6.2831853 / sr; this.dr[j + 1] = .06 + .1 * this.r(); this.dr[j + 2] = 0; }
      for (let j = 0; j < 24; j += 3) if (this.dr[j + 1] > .0005) { this.dr[j + 2] += this.dr[j]; this.dr[j] *= 1.00012; wa += Math.sin(this.dr[j + 2]) * this.dr[j + 1]; this.dr[j + 1] *= .9984; }
      l += wa * water; r += wa * water * .85;
      // birds by day: short rising and falling whistles, in little runs
      if ((this.bt -= 1 / sr) < 0) { if (this.bn > 0) { this.bn--; this.bt = .09 + .1 * this.r(); } else { this.bn = 1 + (this.r() * 5 | 0); this.bt = 1.5 + 7 * this.r(); this.br = 2200 + 2600 * this.r(); this.bpan = this.r(); }
        this.bf = this.br * (.85 + .3 * this.r()); this.bd = .06 + .08 * this.r(); this.bp = 0; this.be = 0; this.bs = this.r() < .5 ? 1 : -1; }
      if (this.be < this.bd) { this.be += 1 / sr; const u = this.be / this.bd, f = this.bf * (1 + this.bs * .25 * (u - .5)); this.bp += f * 6.2831853 / sr; const s = Math.sin(this.bp) * Math.sin(u * 3.14159) * .05 * birds * (1 - night); l += s * (1 - this.bpan); r += s * this.bpan; }
      // crickets at night
      const c = Math.sin(t * 27300) * Math.max(0, Math.sin(t * 188)) * (t % .9 < .14 ? 1 : 0) * .012 * night * (1 - hol); l += c; r += c * .6;
      // music: a slow pentatonic line by day, the old carol at Christmas, each note a soft bell
      if ((this.beat -= 1 / sr) < 0) {
        if (hol > .5) { const m = this.carol[this.step++ % this.carol.length]; this.beat = .5; if (m >= 0) { this.note(m, .1, .99993); if (this.step % 4 === 1) this.note(m - 12, .07, .99996); } }
        else { this.beat = .8 + (this.r() < .3 ? .8 : 0); const m = this.pent[this.r() * this.pent.length | 0]; if (this.r() < .8) this.note(m - (night > .5 ? 12 : 0), .08, .99995); if (this.r() < .25) this.note(m - 12 + 7, .05, .99997); }
      }
      let mu = 0; for (let j = 0; j < 6; j++) if (this.va[j] > .0004) { this.vp[j] += this.vf[j]; mu += (Math.sin(this.vp[j]) + .3 * Math.sin(this.vp[j] * 2.01) * this.va[j] * 6) * this.va[j]; this.va[j] *= this.vd[j]; }
      mu *= music; const di = this.di = (this.di + 1) & 32767, e1 = this.dl[(di + 32768 - 14000) & 32767], e2 = this.dr2[(di + 32768 - 19000) & 32767];
      this.dl[di] = mu + e2 * .45; this.dr2[di] = mu + e1 * .45;
      L[i] = (l + mu + e1 * .5) * this.vol; R[i] = (r + mu + e2 * .5) * this.vol;
    }
    return true;
  }
}
registerProcessor('hg', HG);`;
async function audioStart() {
  if (AU.started) { if (AU.ctx && AU.on) AU.ctx.resume(); return; }
  AU.started = true;
  try {
    const ctx = AU.ctx = new AudioContext(), url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
    AU.node = new AudioWorkletNode(ctx, 'hg', { numberOfInputs: 0, outputChannelCount: [2] }); AU.node.connect(ctx.destination);
    AU.p = {}; for (const k of ['wind', 'water', 'birds', 'night', 'music', 'hol', 'vol']) AU.p[k] = AU.node.parameters.get(k);
  } catch (e) { console.warn('sound is off: ' + e.message); }
}
function audioToggle() { AU.on = !AU.on; if (AU.ctx) AU.on ? AU.ctx.resume() : AU.ctx.suspend(); if (!AU.started && AU.on) audioStart(); }
const audioState = () => AU.on;
// how loud each part is from where the camera stands
function stepAudio() {
  const p = AU.p; if (!p) return;
  const se = S.holiday ? 3 : S.season, ds = SD.stream(cam.x, cam.z), dl = -SD.lake(cam.x, cam.z), h = max(cam.y - groundY(cam.x, cam.z), 0);
  const near = d => 1 / (1 + (max(d, 0) + h) * (max(d, 0) + h) * .02), deep = cam.y < -1.5 && cam.z < 24 ? .25 : 1;
  p.water.value = min(1, max(near(ds) * (se === 3 ? .6 : 1), near(dl) * .25, near(hypot(cam.x - 33.6, cam.z - 39.6) - 6))) * deep;
  p.wind.value = min(1, (.35 + .25 * (se === 2 || se === 3 ? 1 : 0)) * (1 + h * .02)) * deep;
  p.birds.value = (se === 3 ? .25 : se === 0 ? 1 : .7) * deep; p.night.value = S.nightK * (se === 3 ? 0 : 1); p.music.value = menu ? 1 : .7; p.hol.value = S.holiday; p.vol.value = AU.on ? .9 : 0;
}
