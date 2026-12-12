import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, PRESETS, simulate, dispatch, production } from './model.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('every hour and weather scenario preserves AC power balance and battery limits',()=>{
 for(const wind of[0,3,6,12,25,30])for(const cloud of[0,.5,1])for(let h=0;h<24;h+=.25){
  const s=simulate(h,wind,cloud);near(s.solar+s.wind+s.discharge+s.grid,s.demand+s.charge);
  assert.ok(s.energy>=12-1e-8&&s.energy<=120+1e-8);assert.ok(s.charge<=35+1e-8&&s.discharge<=35+1e-8);
  assert.ok(!(s.charge>1e-8&&s.discharge>1e-8));assert.ok(s.loss>=0);
 }
});
test('storage efficiencies and power limits account for energy',()=>{
 const s=dispatch({solar:100,wind:0,demand:0},60,.5);near(s.charge,35);near(s.nextEnergy,60+35*.95*.5);near(s.grid,-65);
 const d=dispatch({solar:0,wind:0,demand:100},60,.5);near(d.discharge,35);near(d.nextEnergy,60-35/.95*.5);near(d.grid,65);
});
test('full battery exports surplus; reserve battery imports shortfall',()=>{
 const full=dispatch({solar:60,wind:0,demand:10},120,1);near(full.charge,0);near(full.grid,-50);
 const empty=dispatch({solar:0,wind:0,demand:30},12,1);near(empty.discharge,0);near(empty.grid,30);
});
test('partial final charge and discharge cannot cross bounds',()=>{
 const c=dispatch({solar:60,wind:0,demand:0},119.9,1);near(c.nextEnergy,120);
 const d=dispatch({solar:0,wind:0,demand:30},12.1,1);near(d.nextEnergy,12);
});
test('night solar is zero; clouds reduce output; wind respects cut-in and cut-out',()=>{
 for(const h of[0,3,6,18,21,23])near(production(h,6,0).solar,0);
 assert.ok(production(12,6,1).solar<production(12,6,0).solar);
 for(const w of[0,2.9,25,30])near(production(12,w,0).wind,0);
 near(production(12,12,0).wind,30);
});
test('time preview is deterministic and independent of scrubbing order',()=>{
 const a=simulate(19,6,.2);simulate(23,1,1);simulate(2,12,0);assert.deepEqual(simulate(19,6,.2),a);
 near(simulate(0,6,.2).energy,60);
});
test('invalid inputs cannot poison state',()=>{
 assert.throws(()=>simulate(NaN,6,0));assert.throws(()=>simulate(12,Infinity,0));assert.throws(()=>dispatch({solar:1,wind:1,demand:1},50,0));
 assert.throws(()=>simulate(12,6,0,{...DEFAULTS,efficiency:0}));
});
test('the 10:00 shortcut and scenarios demonstrate charging, export, discharge, night wind and grid fallback',()=>{
 const s=Object.fromEntries(Object.entries(PRESETS).map(([k,v])=>[k,simulate(v.hour,v.wind,v.cloud)]));
 assert.ok(simulate(10,PRESETS.sunny.wind,PRESETS.sunny.cloud).charge>0);assert.ok(s.sunny.grid<0);assert.ok(s.evening.discharge>0);assert.ok(s.windy.wind>0);near(s.windy.solar,0);assert.ok(s.calm.grid>0);
});
