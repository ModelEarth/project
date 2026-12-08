// Puts the estate together, and moves what moves each frame.
const DYN = {};
function buildWorld() {
  buildTerrain();
  const m = meshBegin(); mIdent(B.M);
  buildHouse(); buildGarage(); buildTeaHouse(); buildHardscape();
  meshEnd(m); addDraw(m, 0, 1, F_ALL);
  buildChair(); buildHandle(); buildProtos();
  buildPlants();
  if (typeof buildWater === 'function') buildWater();
  dynStart = nInst;
  placeObjects();
  if (typeof buildBots === 'function') buildBots();
  finishObjs();
  if (typeof buildExtraDyn === 'function') buildExtraDyn();
  DYN.chairs = [[-5.4, -.25, .25], [-3.9, -.15, -.2], [5.9, -.2, -.35]].map(c => ({ d: dyn(chairMesh), x: c[0], z: c[1], yaw: c[2] }));
  DYN.hatch = [dyn(PROTO.hatch), dyn(PROTO.hatch)]; DYN.lift = dyn(PROTO.lift);
  DYN.boat = dyn(PROTO.boat, F_NEAR);
  DYN.pads = []; for (let i = 0; i < 9; i++) DYN.pads.push({ d: dyn(PROTO.pad, F_MAIN | F_REFL), x: 29 + (i % 3) * 2.3 + (i * 1.7 % 1.3), z: 57 + floor(i / 3) * 2.4 + (i * 2.3 % 1.1), ph: i * 1.9 });
}
const hatchOpen = t => { const u = (t + 1) % 48; return sstep(4, 6, u) - sstep(18, 20, u); };
const liftY = t => { const u = (t + 9) % 30; return -3.9 * (sstep(4, 10, u) - sstep(19, 25, u)); };
function animate(t, dt) {
  const E = Ecur, lamps = E[E_.lamps], night = S.nightK;
  let hi = 0;
  for (let i = 0; i < OBJS.length; i++) {
    const ob = OBJS[i];
    if (ob.bot) ob.bot(ob, t, dt); else if (ob.on && (S.edit || R.warm)) placeObj(ob); // (a bonsai follows its pedestal, which moves only while rearranging)
    const L = ob.light;
    if (L) { const k = L[7] === 1 ? lamps * (.82 + .18 * sin(t * 9 + i * 2.1) * sin(t * 5.3 + i)) : L[7] === 5 ? lamps * .8 : L[7] === 6 ? lamps * .7 : 1;
      if (k > .0004) { const s = ob.s, c = cos(ob.yaw), n = sin(ob.yaw);
        LV[0] = ob.x + (L[0] * c + L[2] * n) * s; LV[1] = ob.y + L[1] * s; LV[2] = ob.z + (L[2] * c - L[0] * n) * s; LV[3] = L[3] * (.6 + .4 * s); LV[4] = L[4] * k * 5; LV[5] = L[5] * k * 5; LV[6] = L[6] * k * 5; LV[7] = L[8] * k; pushLightV(); } }
    if (ob.fins) { mCopy(ob.fins.m, ob.m); mT(ob.fins.m, 0, 3.12, 0); mRY(ob.fins.m, t * ob.spin); }
    if (ob.hm && (S.edit || ob.hov > .002)) { const h = ob.hm; /* the handles show only while rearranging */ mTRS(h, ob.x, ob.y + ob.top * ob.s + .32, ob.z, t * .6 + i, 1 + ob.hov * .5); h[21] = ob.hov; }
  }
  // rocking chairs
  for (let i = 0; i < DYN.chairs.length; i++) { const c = DYN.chairs[i], m = c.d.m; mTRS(m, c.x, .6, c.z, c.yaw, 1); mT(m, 0, .9, 0); mRX(m, sin(t * (1.1 + i * .13) + i * 2) * (i === 1 ? .12 : .035)); mT(m, 0, -.9, 0); }
  // the hatch leaves slide down and apart; the well's lift rides its shaft
  const ho = hatchOpen(t);
  for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, m = DYN.hatch[i].m; mIdent(m); mT(m, HATCH.x, .0 - .12 * sstep(0, .15, ho), HATCH.z + s * (.75 + 1.05 * sstep(.1, 1, ho))); } // (open, a hand's width of each leaf still shows at the frame)
  mIdent(DYN.lift.m); mT(DYN.lift.m, WELL.x, .55 + liftY(t), WELL.z);
  // boat and lily-pads ride the water
  { const m = DYN.boat.m; mTRS(m, 30.2, LAKE.y + .16 + sin(t * .8) * .012, 55.2, -.85 + sin(t * .23) * .04, 1); mRX(m, sin(t * .7) * .025); mRZ(m, sin(t * .9 + 1) * .015); }
  for (let i = 0; i < DYN.pads.length; i++) { const p = DYN.pads[i]; mTRS(p.d.m, p.x + sin(t * .07 + p.ph) * .9, LAKE.y + .012, p.z + cos(t * .05 + p.ph * 1.3) * .7, t * .03 + p.ph, 1 + .3 * sin(p.ph * 5)); }
  // always-on lights: the ramp, the grotto, the garage; window light spilling onto the porch at night
  pushLight(-5, -1.6, 18, 6, 2.2, 1.1, .3, 0); pushLight(4, -2.6, 18, 9, 3, 1.6, .5, 0); pushLight(9.5, -2.8, 18, 8, 1.2, 1.6, 2, 0);
  const g = .6 + 2.2 * night; pushLight(-27.5, 2.4, -4.5, 9, 2.4 * g, 1.5 * g, .7 * g, 0); pushLight(-23, 1.9, -2.2, 4, 1.6, 1.3, .9, 0);
  const w = E[E_.win];
  if (w > .01) { pushLight(-5, 2.2, .2, 7, 3 * w, 1.7 * w, .7 * w, 0); pushLight(4, 2.2, .2, 7, 3.4 * w, 1.9 * w, .8 * w, 0); pushLight(9.4, 2.2, -6, 6, 2.6 * w, 1.5 * w, .6 * w, 0); pushLight(-28.4, 2.6, .6, 6, 2.4 * w, 1.5 * w, .7 * w, 0); pushLight(-23.6, 2.6, .6, 6, 2.4 * w, 1.5 * w, .7 * w, 0); pushLight(16, 1.8, -21, 9, 4 * w, 2.5 * w, 1 * w, .4); }
  if (typeof animateExtra === 'function') animateExtra(t, dt);
}
