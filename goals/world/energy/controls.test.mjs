import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {simulate,explanation,PRESETS,clamp,DEFAULTS,TARP_CAPACITY} from './model.mjs';
const source=(await readFile(new URL('energy.js',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'').split('// Reuse the project')[0];
function app(){
 class Element{constructor(){this.attrs={};this.events={};this.style={};this.dataset={};this.value=0;this.textContent='';}addEventListener(n,fn){this.events[n]=fn;}setAttribute(k,v){this.attrs[k]=v;}fire(n){this.events[n]?.();}}
 const elements=new Map(),select=s=>{if(!elements.has(s))elements.set(s,new Element());return elements.get(s);};
 const presets=Object.keys(PRESETS).map(k=>{const e=new Element();e.dataset.preset=k;return e;});
 const places=['solar','wind','battery','bots','grid','bridge','corner','campus','walkway','stairs'].map(k=>{const e=new Element();e.dataset.place=k;return e;});
 const hours=[0,6,10,12,18].map(h=>{const e=new Element();e.dataset.hour=String(h);return e;});
 let frame,manual;const visits=[];
 const document={documentElement:{classList:{toggle(){}}},hidden:false,querySelector:select,querySelectorAll:s=>({'[data-preset]':presets,'[data-place]':places,'[data-hour]':hours}[s]||[]),addEventListener(){}};
 const context={simulate,explanation,PRESETS,clamp,DEFAULTS,TARP_CAPACITY,document,window:{},console,matchMedia:()=>({matches:false}),addEventListener(){},requestAnimationFrame:fn=>{frame=fn;},createWorld:(canvas,options)=>{manual=options.onManual;return{visit:k=>visits.push(k),render(){}};}};
 vm.runInNewContext(source,context);
 return{api:context.window.EnergyWorld,select,presets,places,hours,visits,manual:()=>manual(),step:t=>frame(t)};
}
test('scenario buttons, sliders and reset use the same deterministic simulation',()=>{
 const a=app();a.presets.find(e=>e.dataset.preset==='evening').fire('click');assert.equal(a.api.state.settings.hour,19);assert.ok(a.api.state.discharge>0);
 a.select('#time').value='0';a.select('#time').fire('input');assert.equal(a.select('#clock').textContent,'00:00');assert.equal(a.api.state.solar,0);
 a.select('#reset').fire('click');assert.equal(a.api.state.settings.hour,14);assert.equal(a.api.state.place,'overview');
});
test('underground, tour progression and manual interruption update visible state',()=>{
 const a=app();a.select('#underground').fire('click');assert.equal(a.api.state.place,'gallery');assert.match(a.select('#gallery-reading').textContent,/Carport/);assert.equal(a.select('#underground').attrs['aria-pressed'],'true');
 a.select('#tour').fire('click');assert.equal(a.api.state.touring,true);assert.equal(a.select('#tour').textContent,'Ⅱ Pause tour');
 for(let t=0;t<=9000;t+=16)a.step(t);assert.equal(a.api.state.place,'battery');
 a.manual();assert.equal(a.api.state.touring,false);assert.equal(a.select('#tour').attrs['aria-pressed'],'false');
});
test('the guided tour gives the courier time to reach the datacenter',()=>{
 const a=app();
 a.select('#delivery').fire('click');
 a.select('#tour').fire('click');
 for(let t=16;t<=10000;t+=16)a.step(t);
 assert.equal(a.api.state.place,'bots');
 for(let t=10016;t<=19000;t+=16)a.step(t);
 assert.equal(a.api.state.place,'gallery');
});
test('play advances time; presets pause it; API rejects invalid values',()=>{
 const a=app();a.select('#play').fire('click');for(let t=0;t<=1200;t+=16)a.step(t);assert.ok(a.api.state.settings.hour>14);
 a.api.preset('windy');assert.equal(a.api.state.playing,false);assert.equal(a.api.state.solar,0);
 assert.throws(()=>a.api.setTime(NaN));assert.throws(()=>a.api.setWeather({wind:Infinity}));assert.throws(()=>a.api.visit('missing'));
});
test('the utility gallery follows actual carport output and signed storage flow',()=>{
 const a=app(), reading=a.select('#gallery-reading');
 a.select('#underground').fire('click');
 a.hours.find(e=>e.dataset.hour==='10').fire('click');
 assert.match(reading.textContent,/To storage/);
 assert.ok(reading.textContent.includes((a.api.state.solar*.4).toFixed(1)+' kW'));
 a.api.preset('evening');
 assert.match(reading.textContent,/Carport → switchboard · 0.0 kW.*From storage/);
 a.select('#delivery').fire('click');
 assert.equal(a.api.state.place,'bots');assert.equal(reading.hidden,true);
});

test('Tech Square landmarks are selectable and precede the delivery on the tour',()=>{
 const a=app();
 for(const key of ['bridge','corner','campus','walkway','stairs']){
   const stop=a.places.find(element=>element.dataset.place===key);
   stop.fire('click');
   assert.equal(a.api.state.place,key);
   assert.equal(stop.attrs['aria-pressed'],'true');
 }
 a.api.visit('overview');
 a.api.tour();
 for(let t=16;t<=9000;t+=16)a.step(t);
 assert.equal(a.api.state.place,'bridge');
});

test('parking solar selection changes generation and reset restores carport',()=>{
 const a=app(), mode=a.select('#tarp-mode'), full=a.api.state.solar;
 mode.value='none';mode.fire('change');assert.ok(Math.abs(a.api.state.solar-full*.6)<1e-9);
 mode.value='vehicle';mode.fire('change');assert.ok(Math.abs(a.api.state.solar-full*.8)<1e-9);
 a.select('#reset').fire('click');assert.equal(a.api.state.tarpMode,'carport');
});
