import { simulate, explanation, PRESETS, clamp, DEFAULTS, TARP_CAPACITY } from './model.mjs';
import { createWorld } from './renderer.js';
const $=s=>document.querySelector(s),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const inputs={hour:$('#time'),wind:$('#wind'),cloud:$('#cloud')};
let tarpMode="carport",config={...PRESETS.sunny},state=simulate(config.hour,config.wind,config.cloud),playing=false,touring=false,tourIndex=0,tourElapsed=0,world=null,last=0,accumulator=0,currentPlace='overview';
const stops=['overview','bridge','corner','campus','solar','walkway','stairs','bots','gallery','battery','wind','grid'];
const deliveryStopSeconds=18;
const copy={
 overview:['MIDTOWN ATLANTA','Tech Square on 5th Street','Looking east from Georgia Tech, follow Fifth Street over the Connector into Midtown.'],
 corner:['FIFTH & SPRING','The bookstore corner','Look past the glass entrance and café awnings toward the Biltmore on West Peachtree Street.'],
 bridge:['5TH STREET BRIDGE','A park above the Connector','Fifth Street runs across I-75/I-85. Lawns, trees and benches separate the walkways from the street. Switch to evening to see the highway light trails.'],
 campus:['WEST OF THE CONNECTOR','Georgia Tech campus','Red-brick academic buildings and leafy paths frame the campus quads on the west side of the highway.'],
 solar:['CENTERGY PARKING DECK','Optional solar tarps over parked vehicles','The parking deck sits north of Centergy One. This scenario adds solar shade to its upper parking level.'],
 stairs:['GARAGE ACCESS','Deck stairs to the road','The steps descend beside the east wall of the northwest garage. Georgia Tech identifies the lower approach as Level 3.'],
 walkway:['SIXTH STREET','Stairs and an elevated crossing','Follow the stairs down near the deck access road. The elevated route crosses Sixth Street and branches toward the parking deck and Square on Fifth.'],
 gallery:['BELOW THE SOLAR TARP DECK','Inside the utility gallery','Amber markers trace solar power to the switchboard. Green arrows reverse as the community battery switches between charging and discharge.'],
 battery:['COMMUNITY STORAGE','Inside the battery service bay','Green segments show the modeled community battery charge. Try a different hour and watch the gauge change.'],
 bots:['CENTERGY BATTERY DELIVERY','Follow a wheeled courier','A wheeled bot collects a large pack from the back of a vehicle under the solar tarps, takes an internal garage lift down to Level 5, crosses the walkway and rides the Centergy One elevator to the illustrative server-rack receiving bay.'],
 wind:['ILLUSTRATIVE GENERATION','Wind complements solar','The turbines visualize the wind input to this scenario. The model does not represent an installed wind farm in Midtown.'],
 grid:['GRID CONNECTION','Energy beyond Tech Square','The grid supplies remaining shortfalls and receives surplus power. Watch its flow reverse.'],
};
const f=v=>v.toFixed(1),kw=v=>`${f(v)} <small>kW</small>`;
function announce(text){$('#announce').textContent=text;}
function update(activePreset=null){
 state={...simulate(config.hour,config.wind,config.cloud,{...DEFAULTS,solarKW:36+TARP_CAPACITY[tarpMode]}),tarpMode};
 // Shift the daylight gradient and glow with the simulation clock and weather.
 const dawn=Math.max(0,1-Math.min(Math.abs(config.hour-6),Math.abs(config.hour-18))/2);
 const daylight=state.sun*(1-.5*config.cloud);
 const atmosphere=(night,day,warm)=>night.map((v,i)=>Math.round(v+(day[i]-v)*daylight+warm[i]*dawn)).join(' ');
 const skyTop=atmosphere([8,17,36],[65,143,181],[59,23,16]);
 const horizon=atmosphere([32,56,73],[204,229,220],[119,51,12]);
 const glow=Math.min(.7,(state.sun+dawn)*.7)*(1-config.cloud);
 $('#scene').style.background='radial-gradient(ellipse at '+(12+76*Math.max(0,Math.min(1,(config.hour-6)/12)))+'% 22%, rgb(255 222 152 / '+glow+') 0%, transparent 37%), linear-gradient(rgb('+skyTop+'),rgb('+horizon+') 78%)';
 for(const[k,input]of Object.entries(inputs))input.value=config[k];
 const totalMinutes=Math.min(1439,Math.floor(config.hour*60));
 $('#clock').textContent=`${String(Math.floor(totalMinutes/60)).padStart(2,'0')}:${String(totalMinutes%60).padStart(2,'0')}`;
 inputs.hour.setAttribute('aria-valuetext',$('#clock').textContent);
 $('#wind-out').textContent=`${f(config.wind)} m/s`;$('#cloud-out').textContent=`${Math.round(config.cloud*100)}%`;
 inputs.wind.setAttribute('aria-valuetext',`${f(config.wind)} meters per second`);inputs.cloud.setAttribute('aria-valuetext',`${Math.round(config.cloud*100)} percent`);
 $('#solar').innerHTML=kw(state.solar);$('#wind-power').innerHTML=kw(state.wind);$('#demand').innerHTML=kw(state.demand);
 $('#soc').textContent=`${Math.round(state.soc*100)}%`;$('#battery-fill').style.width=`${state.soc*100}%`;$('#stored').textContent=`${f(state.energy)} / 120 kWh`;
 $('#battery-mode').textContent=state.charge>.05?`Charging · ${f(state.charge)} kW`:state.discharge>.05?`Discharging · ${f(state.discharge)} kW`:'Idle';
 $('#grid-direction').textContent=state.grid>.05?'↓ Importing from grid':state.grid<-.05?'↑ Exporting to grid':'Grid balanced';$('#grid').innerHTML=kw(Math.abs(state.grid));$('#explanation').textContent=explanation(state);
 showGalleryReading();
 for(const b of document.querySelectorAll('[data-preset]'))b.setAttribute('aria-pressed',String(b.dataset.preset===activePreset));
}
function showGalleryReading(){
 const line=$('#gallery-reading');
 line.hidden=currentPlace!=='gallery';
 if(line.hidden)return;
 const storage=state.charge>.05 ? 'To storage · '+f(state.charge)+' kW'
   : state.discharge>.05 ? 'From storage · '+f(state.discharge)+' kW' : 'Storage idle';
 line.textContent='Carport → switchboard · '+f(state.solar*TARP_CAPACITY[tarpMode]/(36+TARP_CAPACITY[tarpMode]))+' kW   /   '+storage;
}
function pause(){playing=false;$('#play').textContent='▶';$('#play').setAttribute('aria-label','Play day cycle');$('#play').setAttribute('aria-pressed','false');}
function setPlaying(on){playing=!!on;$('#play').textContent=playing?'Ⅱ':'▶';$('#play').setAttribute('aria-label',playing?'Pause day cycle':'Play day cycle');$('#play').setAttribute('aria-pressed',String(playing));}
function stopTour(){touring=false;$('#tour').textContent='▷ Guided tour';$('#tour').setAttribute('aria-pressed','false');}
function visit(key,{manual=true}={}){if(!copy[key])throw new RangeError('Unknown place');if(manual)stopTour();currentPlace=key;showGalleryReading();world?.visit(key);const [label,title,description]=copy[key];$('#view-label').textContent=label;$('#view-title').textContent=title;$('#view-copy').textContent=description;$('#underground').setAttribute('aria-pressed',String(key==='gallery'));for(const b of document.querySelectorAll('[data-place]'))b.setAttribute('aria-pressed',String(b.dataset.place===key));announce(title+' '+description);}
function tour(on=true){if(!on){stopTour();return;}touring=true;tourIndex=stops.indexOf(currentPlace);tourElapsed=0;$('#tour').textContent='Ⅱ Pause tour';$('#tour').setAttribute('aria-pressed','true');visit(stops[tourIndex],{manual:false});}
function preset(name){if(!PRESETS[name])throw new RangeError('Unknown scenario');pause();config={...PRESETS[name]};update(name);announce(`${name} scenario. ${explanation(state)}`);}
function setTime(hour){if(!Number.isFinite(hour))throw new TypeError('Time must be finite');pause();config.hour=clamp(hour,0,23.99);update();return state;}
function setWeather({wind=config.wind,cloud=config.cloud}={}){if(!Number.isFinite(wind)||!Number.isFinite(cloud))throw new TypeError('Weather values must be finite');config.wind=clamp(wind,0,30);config.cloud=clamp(cloud,0,1);update();return state;}
for(const[k,input]of Object.entries(inputs)){input.addEventListener('input',()=>{pause();config[k]=Number(input.value);update();});input.addEventListener('change',()=>announce(`${$('#clock').textContent}. ${explanation(state)}`));}
$('#play').addEventListener('click',()=>setPlaying(!playing));
for(const b of document.querySelectorAll('[data-hour]'))b.addEventListener('click',()=>{setTime(Number(b.dataset.hour));announce(`Time set to ${$('#clock').textContent}`);});
for(const b of document.querySelectorAll('[data-preset]'))b.addEventListener('click',()=>preset(b.dataset.preset));
for(const b of document.querySelectorAll('[data-place]'))b.addEventListener('click',()=>visit(b.dataset.place));
$('#delivery').addEventListener('click',()=>visit('bots'));
$('#overview').addEventListener('click',()=>visit('overview'));$('#underground').addEventListener('click',()=>visit(currentPlace==='gallery'?'overview':'gallery'));$('#tour').addEventListener('click',()=>tour(!touring));
$('#tarp-mode').addEventListener('change',()=>{tarpMode=$('#tarp-mode').value;update();});
$('#reset').addEventListener('click',()=>{tarpMode='carport';$('#tarp-mode').value=tarpMode;preset('sunny');visit('overview');});
// The expand button's three states, in turn: the scene in context (in the page), full screen (the browser's fullscreen),
// and full browser (the scene filling the browser window, over the page head and scenarios, until Esc). Its icon shows
// where the next click goes.
const fullButton=$('#full'),scene=$('#fullscreen');
const VIEWS={context:{next:'screen',label:'Show the scene full screen',title:'Full screen'},screen:{next:'browser',label:'Show the scene in the full browser window',title:'Full browser'},browser:{next:'context',label:'Show the scene in context, in the page',title:'In context'}};
let view='context',movingToBrowser=false;
function setView(v){
 view=v;document.documentElement.classList.toggle('energy-full-browser',v==='browser');
 fullButton.dataset.view=v;fullButton.setAttribute('aria-label',VIEWS[v].label);fullButton.title=VIEWS[v].title;
}
fullButton.addEventListener('click',async()=>{
 try{
  if(view==='context'){try{await scene.requestFullscreen();setView('screen');}catch{setView('browser');announce('Full screen isn\'t available here, so the scene fills the browser window.');}}
  else if(view==='screen'){movingToBrowser=true;if(document.fullscreenElement)await document.exitFullscreen();movingToBrowser=false;setView('browser');}
  else setView('context');
 }catch{movingToBrowser=false;announce('The scene couldn\'t change size.');}
});
addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&view==='screen'&&!movingToBrowser)setView('context');});
// Esc leaves the full browser window, except while first person (flight.js) or mouse look takes it.
document.addEventListener('keydown',(e)=>{if(e.code==='Escape'&&view==='browser'&&!document.pointerLockElement&&$('#flight')?.getAttribute('aria-pressed')!=='true')setView('context');},true);
setView('context');
// The controls on the right side of the scene, as beside it on the original page (#params): moved into the scene
// (#fullscreen) and back beside the intro, as last chosen in this browser. When the scene is narrow (as in the builder's
// frame), they're hidden, and #params shows them over the scene and hides them again, without changing that choice.
const controls=$('#controls'),controlsHome=controls.parentElement,onScene=$('#fullscreen'),paramsButton=$('#params');
const NARROW=700;let narrow=false;
function showControls(on,keep){
 if(!onScene)return;
 (on?onScene:controlsHome).append(controls);
 controls.classList.toggle('on-scene',on);document.documentElement.classList.toggle('energy-controls-on',on);
 paramsButton.setAttribute('aria-pressed',String(on));
 paramsButton.setAttribute('aria-label',narrow?(on?'Hide the energy controls':'Show the energy controls'):on?'Move the energy controls below the scene':'Show the energy controls on the right');
 if(!keep)try{localStorage.setItem('energy-controls',on?'scene':'page');}catch{}
}
// Shown at first on wide windows, as beside the scene on the original page, unless closed here before.
function chosen(){let placed=null;try{placed=localStorage.getItem('energy-controls');}catch{}return placed==='scene'||(placed!=='page'&&matchMedia('(min-width: 1001px)').matches);}
function fitControls(){
 const n=!!onScene&&onScene.clientWidth>0&&onScene.clientWidth<NARROW;
 if(n===narrow&&paramsButton.hasAttribute('data-fit'))return;
 narrow=n;paramsButton.setAttribute('data-fit','');document.documentElement.classList.toggle('energy-narrow',n);
 showControls(n?false:chosen(),true);
}
paramsButton.addEventListener('click',()=>showControls(!controls.classList.contains('on-scene'),narrow));
if(onScene&&window.ResizeObserver){fitControls();new ResizeObserver(fitControls).observe(onScene);}
else if(chosen())showControls(true);
// The scene ends above the scenarios at the bottom of the first screen (energy.css --energy-scenarios-h).
const scenarios=$('#fullscreen + .scenarios');
if(scenarios&&window.ResizeObserver)new ResizeObserver(()=>document.documentElement.style.setProperty('--energy-scenarios-h',`${scenarios.offsetHeight}px`)).observe(scenarios);
document.addEventListener('visibilitychange',()=>{last=0;if(document.hidden){pause();stopTour();}});
const flightButton=$('#flight');
flightButton.addEventListener('click',()=>world?.toggleFlight());
function flightChange(active){
 flightButton.setAttribute('aria-pressed',String(active));
 flightButton.textContent=active?'Exit first person':'First person';
 $('#flight-help').hidden=!active;
 if(!active && document.activeElement===$('#scene'))flightButton.focus({preventScroll:true});
}
function worldUnavailable(error){
 world?.destroy();
 world=null;
 $('#fallback').hidden=false;
 $('#fallback').textContent='3D is unavailable. '+error.message+' The energy controls still work.';
 for(const b of [flightButton,$('#tour'),$('#underground'),$('#delivery'),...document.querySelectorAll('[data-place]')])b.disabled=true;
 stopTour();
}
try{
 const created=createWorld($('#scene'),{onSelect:visit,onManual:stopTour,onLost:worldUnavailable,onFlightChange:flightChange,onStats:text=>{const stats=$('#flight-stats');stats.hidden=!text;stats.textContent=text;},reduced});
 const ready=scene=>{world=scene;flightButton.disabled=false;if(currentPlace!=='overview')scene.visit(currentPlace);};
 if(created.then)created.then(ready).catch(worldUnavailable);
 else ready(created);
}catch(error){worldUnavailable(error);}
update('sunny');
function frame(now){const dt=last?Math.min(.08,(now-last)/1000):0;last=now;if(!document.hidden){if(playing){accumulator+=dt;if(accumulator>=.1){config.hour=(config.hour+accumulator*.4)%24;accumulator=0;update();}}if(touring){tourElapsed+=dt;if(tourElapsed>=(stops[tourIndex]==='bots'?deliveryStopSeconds:8)){tourElapsed=0;tourIndex=(tourIndex+1)%stops.length;visit(stops[tourIndex],{manual:false});}}try{world?.render(state,dt);}catch(error){worldUnavailable(error);}}requestAnimationFrame(frame);}requestAnimationFrame(frame);
// Common API for ordinary controls, a future gesture adapter, and page tools.
const api={setTime,setWeather,preset,visit,tour,pause,get state(){return{...state,settings:{...config},playing,touring,place:currentPlace};}};
window.EnergyWorld=api;
// Reuse the project's panels and hotspot CSV loader. The camera adapter is page-local;
// shared flyThru's distance-field collision navigation is unnecessary for an orbit scene.
try{
 const[{worldPanels},{loadHotspots}]=await Promise.all([import('../panels.js'),import('../flythru.js')]);
 const hotspots=await loadHotspots(new URL('hotspots.csv',import.meta.url));
 const names={'Utility gallery':'gallery','Solar parking':'solar','Wind ridge':'wind','Battery vault':'battery','Energy couriers':'bots','Grid gateway':'grid','Fifth Street Bridge':'bridge','Campus quads':'campus','Sixth Street walkway':'walkway','Fifth and Spring':'corner','Garage access stairs':'stairs'};
 const flight={visit(name){if(!names[name])return false;visit(names[name]);return true;},jump(name){return this.visit(name);},jumpTo(){return false;},get on(){return touring;},get still(){return!touring;},get current(){return null;}};
 const panels=worldPanels({fullscreen:$('#fullscreen'),world:'energy',title:'Clean Energy',flight,camera:()=>{const c=world?.camera;return c?[c.target[0],c.target[1],c.target[2],c.yaw]:[0,0,0,0];},hotspots,plan:new URL('floorplan.svg',import.meta.url)});
 const tools=[{name:'energy_time',description:'Preview an hour in the illustrative daily microgrid. Replays battery history from midnight.',inputSchema:{type:'object',properties:{hour:{type:'number',minimum:0,maximum:23.99,default:14}},required:['hour']},execute:({hour})=>{setTime(hour);return explanation(state);}},
 {name:'energy_scenario',description:'Choose an illustrative weather and demand scenario.',inputSchema:{type:'object',properties:{scenario:{type:'string',enum:Object.keys(PRESETS)}},required:['scenario']},execute:({scenario})=>{preset(scenario);return explanation(state);}},
 {name:'energy_visit',description:'Explore a place in the Clean Energy world.',inputSchema:{type:'object',properties:{place:{type:'string',enum:stops}},required:['place']},execute:({place})=>{visit(place);return copy[place][2];}}];
 api.tools=tools;api.panels=panels;
 for(const t of tools){panels.tool(t);try{navigator.modelContext?.registerTool?.(t);}catch{/* Host may already register via its own adapter. */}}
}catch(e){console.warn('Energy: shared panels unavailable; standalone controls remain usable.',e);}
