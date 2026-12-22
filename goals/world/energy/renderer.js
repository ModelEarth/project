import { addTechSquare, deckLevel, crossingLevel, liftCenter, officeLift, dataCenterLevel, pickupBays, routeFrom, vehicleScale, deliveryStart, highwayX, trafficLanes } from './tech-square.js';
import { createGpuScene } from './webgpu.js';
import { createFlightControls } from './flight.js';
// Small dependency-free WebGPU renderer. All geometry is generated locally; no models/CDNs.
const TAU = Math.PI * 2;
const C = { grass:'#738b68', edge:'#80755d', soil:'#675f4d', cream:'#d9cfb5', roof:'#4d6463', solar:'#244e64', cell:'#5d94aa', road:'#566369', path:'#b7b49a', metal:'#c6d6cf', battery:'#b0cd83', trunk:'#6b6850', leaves:'#4d806b', window:'#d4e3bc', grid:'#b6a2d4' };
const rgb = h => h.match(/\w\w/g).map(n => parseInt(n,16)/255);
const sub = (a,b) => a.map((x,i)=>x-b[i]);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm = a => {const n=Math.hypot(...a)||1;return a.map(x=>x/n);};
const dot = (a,b) => a.reduce((s,x,i)=>s+x*b[i],0);
const identity = () => new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function multiply(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;}
function perspective(fov,aspect,near,far){const f=1/Math.tan(fov/2),m=new Float32Array(16);m[0]=f/aspect;m[5]=f;m[10]=far/(near-far);m[11]=-1;m[14]=far*near/(near-far);return m;}
function lookAt(eye,target){const z=norm(sub(eye,target)),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);}
function transform(x,y,z,rot=0,axis='y'){const m=identity(),c=Math.cos(rot),s=Math.sin(rot);if(axis==='z'){m[0]=c;m[1]=s;m[4]=-s;m[5]=c;}else{m[0]=c;m[2]=-s;m[8]=s;m[10]=c;}m[12]=x;m[13]=y;m[14]=z;return m;}
class Geometry {
 constructor(){this.v=[];}
 triangle(a,b,c,color,emission=0){const n=norm(cross(sub(b,a),sub(c,a))),co=rgb(color);for(const p of[a,b,c])this.v.push(...p,...n,...co,emission);}
 quad(a,b,c,d,color,e=0){this.triangle(a,b,c,color,e);this.triangle(a,c,d,color,e);}
 box(x,y,z,w,h,d,color,e=0){const X=x+w/2,A=x-w/2,Y=y+h/2,B=y-h/2,Z=z+d/2,D=z-d/2;
 this.quad([A,B,Z],[X,B,Z],[X,Y,Z],[A,Y,Z],color,e);this.quad([X,B,D],[A,B,D],[A,Y,D],[X,Y,D],color,e);
 this.quad([X,B,Z],[X,B,D],[X,Y,D],[X,Y,Z],color,e);this.quad([A,B,D],[A,B,Z],[A,Y,Z],[A,Y,D],color,e);
 this.quad([A,Y,Z],[X,Y,Z],[X,Y,D],[A,Y,D],color,e);this.quad([A,B,D],[X,B,D],[X,B,Z],[A,B,Z],color,e);}
 cylinder(x,y,z,r,h,color,top=r,n=10){for(let i=0;i<n;i++){const a=i/n*TAU,b=(i+1)/n*TAU,A=[x+Math.cos(a)*r,y,z+Math.sin(a)*r],B=[x+Math.cos(b)*r,y,z+Math.sin(b)*r],T=[x+Math.cos(a)*top,y+h,z+Math.sin(a)*top],U=[x+Math.cos(b)*top,y+h,z+Math.sin(b)*top];this.quad(A,T,U,B,color);this.triangle([x,y+h,z],U,T,color);this.triangle([x,y,z],A,B,color);}}
 sign(x,y,z,w,h,row,angle=0) {
   // UVs occupy the color channels for the small landmark-sign atlas.
   const normal=[Math.sin(angle),0,Math.cos(angle)];
   for(const [u,v] of [[0,1],[1,1],[1,0],[0,1],[1,0],[0,0]]) {
     const dx=(u-.5)*w;
     this.v.push(x+dx*Math.cos(angle),y+(.5-v)*h,z-dx*Math.sin(angle),...normal,u,(row+.03+.94*v)/16,0,-10);
   }
 }
 roof(x,y,z,w,d,h,color){const a=[x-w/2,y,z-d/2],b=[x+w/2,y,z-d/2],c=[x+w/2,y,z+d/2],q=[x-w/2,y,z+d/2],r=[x-w/2,y+h,z],s=[x+w/2,y+h,z];this.quad(q,c,s,r,color);this.quad(b,a,r,s,color);this.triangle(a,q,r,color);this.triangle(c,b,s,color);}
}
export async function createWorld(canvas,{onSelect,onManual,onLost,onFlightChange,onStats,reduced=false}){
 const gpu=await createGpuScene(canvas,onLost);
 const upload=gpu.upload;
 const baseModel=identity();
 let light=1;
 const draw=(mesh,model=baseModel)=>gpu.draw(mesh,model,light);
 const world=new Geometry(),windows=new Geometry();
 const box=(...v)=>world.box(...v),cyl=(...v)=>world.cylinder(...v);
 const cover=new Geometry();
 const canopyGeometry=new Geometry(),vehicleCovers=new Geometry(),officeShell=new Geometry();
 const solids=addTechSquare(world,windows,cover,canopyGeometry,vehicleCovers,officeShell);
 const canopyMesh=upload(canopyGeometry),vehicleCoverMesh=upload(vehicleCovers),officeShellMesh=upload(officeShell);
 function pack(g, x, y, z, scale) {
   const part=(dx,dy,dz,w,h,d,color,glow=0)=>g.box(x+dx*scale,y+dy*scale,z+dz*scale,w*scale,h*scale,d*scale,color,glow);
   // 42 × 19 × 5 inches, in scene units (one world unit is about four meters).
   const w=42*.0254/4, d=19*.0254/4, h=5*.0254/4;
   part(0,h/2,0,w,h,d,'#bfcbd1');
   part(0,h*.52,d*.51,w*.98,h*.85,.012,'#687b80');
   for(const sign of [-1,1]) {
     part(sign*w*.39,h*.55,d*.55,w*.08,h*.55,.025,'#dce4e7');
     part(sign*w*.24,h*.55,-d*.53,.045,h*.50,.02,sign>0?'#e45c4b':'#28343a');
   }
   part(0,h*.55,d*.56,w*.25,h*.22,.01,'#9ee87d',1);

 }
 // An illustrative service bay in the open lower level of the deck.
 cover.box(17.48,1.8,-43,.26,3.4,9,'#929891');
 const coverMesh=upload(cover);
 const room=new Geometry();
 room.box(18.55,.045,-43,2.50,.09,11.4,"#69757a");
 room.box(19.35,1.32,-43,.18,2.64,11,"#526471");
 room.box(17.8,.04,-43,1.1,.16,9,'#69757a');
 room.box(18.1,1.2,-46.2,.65,2.1,2.05,'#526d71');
 room.box(17.76,1.6,-46.2,.06,.78,.82,'#6a9aa1',.5);
 room.box(17.71,1.05,-44.4,.12,.14,2.8,'#dc9b44',.72);
 room.box(17.7,1.65,-41.6,.10,.14,6.1,'#8ed077',.66);
 for(const z of [-40,-38.6])pack(room,18.3,.24,z,1);
 const roomMesh=upload(room);
 const gauge=new Geometry();
 gauge.box(0,0,0,.06,.12,.13,'#a9ef6d',1);
 const gaugeMesh=upload(gauge);
 const flowArrow=new Geometry();
 flowArrow.triangle([0,-.12,-.22],[0,-.12,.24],[0,.15,-.22],'#c7f494',1);
 const flowArrowMesh=upload(flowArrow);
 const towers=[[103,-61,8],[111,-61,9],[120,-62,8]];
 for(const [x,z,h] of towers){
   cyl(x,0,z,.32,h,C.metal,.13,9);
   box(x,h,z,.68,.49,1.28,'#d4ded0');
 }
 box(46,.46,-6,1.7,.9,.86,'#7b9098');
 box(46,.98,-6,1.9,.17,1,'#9db1b0');
 // The receiving shelf meets the payload at the end of the route.
 box(34.18,crossingLevel+.15,-24.36,.91,.30,.52,'#526667');
 box(22.44,deckLevel+.15,-42.17,.83,.30,.60,"#536768");
 const staticMesh=upload(world),windowMesh=upload(windows);
 const blade=new Geometry();blade.quad([-.10,.27,0],[.24,.27,0],[.36,4,0],[.09,4.7,0],'#d6e1d5');blade.quad([.09,4.7,-.08],[.36,4,-.08],[.24,.27,-.08],[-.10,.27,-.08],'#afc3b9');const bladeMesh=upload(blade);
 const hub=new Geometry();hub.cylinder(0,0,0,.5,.35,'#edf2dd',.4,10);const hubMesh=upload(hub);
 const wheel=new Geometry();
 wheel.cylinder(0,-.12,0,.38,.24,'#26343b',.38,12);
 wheel.cylinder(0,-.135,0,.21,.27,'#717e81',.21,8);
 for(const sign of [-1,1])wheel.box(0,sign*.144,0,.10,.023,.38,'#b5b6a6');
 const wheelMesh=upload(wheel);
 const chassis=new Geometry();
 chassis.box(0,.52,0,1.42,.46,2.05,'#dfad36');
 chassis.box(0,.80,-.24,1.30,.13,1.34,'#596e70');
 chassis.cylinder(0,.78,.61,.47,.47,'#dfad36',.38,10);
 chassis.box(0,1.01,.99,.46,.24,.36,'#c4a052');
 chassis.box(0,1.06,1.18,.23,.13,.06,'#26343b');
 for(const side of [-1,1]){
   chassis.box(side*.37,1.30,.45,.19,.39,.24,'#b67a2c');
   chassis.box(side*.19,1.12,1.025,.11,.12,.05,'#24343a');
   chassis.box(side*.19,1.14,1.055,.045,.05,.02,'#b8f4df',1);
 }
 chassis.box(0,.84,-1.07,.15,.35,.18,'#dfad36');
 for(const sign of [-1,1])chassis.box(sign*.55,.57,.99,.15,.09,.07,'#fff0ad',1);
 const bodyMesh=upload(chassis);
 const payload=new Geometry();
 pack(payload,0,0,0,1/vehicleScale);
 const payloadMesh=upload(payload);
 const forks=new Geometry();
 for(const x of [-.43,.43])forks.box(x,.13,0,.15,.085,1.48,'#657b83');
 const forkMesh=upload(forks);
 const vehicle=new Geometry();
 vehicle.box(0,.25,0,.64,.30,1.44,'#84959a');
 vehicle.box(0,.47,-.05,.53,.25,.73,'#415d6b');
 for(const side of [-1,1]) {
  for(const z of [-.45,.45])vehicle.box(side*.30,.15,z,.10,.25,.25,'#252b2d');
  vehicle.box(side*.21,.22,1.17,.10,.025,.92,'#ffebc8',-8);
  vehicle.box(side*.21,.22,-1.17,.10,.025,.92,'#ff4d36',-8);
 }

 const vehicleMesh=upload(vehicle);
 const shuttle=new Geometry();
 shuttle.box(0,.38,0,.63,.66,2.72,'#e4b549');
 shuttle.box(0,.58,.02,.644,.32,2.57,'#304650');
 for(const side of [-1,1]) {
   for(let z=-1.21;z<=1.22;z+=.39)shuttle.box(side*.326,.59,z,.02,.34,.035,'#c4a656');
   for(const z of [-.88,.86])shuttle.box(side*.295,.13,z,.11,.29,.28,'#353638');
 }
 shuttle.box(0,.78,0,.66,.12,2.76,'#eee6cb');
 const shuttleMesh=upload(shuttle);
 const lift=new Geometry();
 lift.box(0,-.08,0,1.56,.16,1.48,'#9ba8a3');
 for(const side of [-1,1])lift.box(0,.015,side*.71,1.5,.03,.05,'#dab04e');
 const liftMesh=upload(lift);
 const routes=pickupBays.map(bay=>{
   const points=routeFrom(bay),distances=[0];
   for(let i=1;i<points.length;i++){
     const [dx,dy,dz]=sub(points[i],points[i-1]);
     distances.push(distances.at(-1)+Math.hypot(dx,dy,dz));
   }
   return {points,distances,length:distances.at(-1)};
 });
 const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
 function routePose(route,distance){
   let index=1;
   while(index<route.distances.length-1 && distance>route.distances[index])index++;
   const start=route.points[index-1],end=route.points[index];
   const f=(distance-route.distances[index-1])/(route.distances[index]-route.distances[index-1]);
   const [dx,dy,dz]=sub(end,start);
   return [start[0]+dx*f,start[1]+dy*f,start[2]+dz*f,dy?Math.PI/2:Math.atan2(dx,dz)];
 }
 function fleetPose(x,y,z,yaw=0){
   const pose=transform(x,y,z,yaw);
   for(const i of [0,2,5,8,10])pose[i]*=vehicleScale;
   return pose;
 }
 function rollingBot(x,y,z,yaw,travel){
   const pose=fleetPose(x,y,z,yaw);
   draw(bodyMesh,pose);
   const spin=transform(0,0,0,-travel/(.38*vehicleScale));
   for(const side of [-1,1])for(const end of [-1,1]){
     draw(wheelMesh,multiply(pose,multiply(transform(side*.72,.39,end*.68,Math.PI/2,'z'),spin)));
   }
   return pose;
 }
 function courier(elapsed){
   const cycle=Math.floor(elapsed/30),time=elapsed%30;
   const bay=0,route=routes[bay];
   const travel=route.length*(smooth((time-5)/9)-smooth((time-19)/8));
   const [x,y,z,yaw]=routePose(route,travel);
   draw(liftMesh,transform(liftCenter[0],Math.abs(x-liftCenter[0])<.05&&Math.abs(z-liftCenter[1])<.05?Math.min(deckLevel,Math.max(crossingLevel,y)):travel<route.distances[2]?deckLevel:crossingLevel,liftCenter[1]));
   draw(liftMesh,transform(officeLift[0],Math.min(dataCenterLevel,Math.max(crossingLevel,y)),officeLift[1]));
   const pose=rollingBot(x,y,z,yaw,travel);
   const pull=smooth((time-3)/2);
   const drop=smooth((time-14)/2);
   const reach=.52*(1-pull)+.49*drop;
   draw(forkMesh,multiply(pose,transform(0,.68+.04*pull,-.52-reach)));
   if(time<16)draw(payloadMesh,multiply(pose,transform(.88*drop,.88-.12*pull+.02*drop,-.42-1.24*(1-pull))));
   else {
     const [dockX,dockY,dockZ,dockYaw]=routePose(route,route.length);
     draw(payloadMesh,multiply(fleetPose(dockX,dockY,dockZ,dockYaw),transform(.88,.78,-.42)));
     if(time>27)draw(payloadMesh,fleetPose(pickupBays[bay][0],deckLevel+.88*vehicleScale,pickupBays[bay][1]-1.66*vehicleScale));
   }
   return [x,y+.43,z];
 }
 let galleryOpen=false,place="overview";
 const loadingPosition=[deliveryStart[0],deckLevel+.43,deliveryStart[2]];
 let leadCourier=[...loadingPosition],following=false,deliveryClock=0;
 const orb=new Geometry();
 orb.cylinder(0,-.05,0,.095,.10,'#eccc74',.095,6);
 const orbMesh=upload(orb);
 const overview={target:[27,4,-8],distance:76,yaw:-1.23,pitch:.49};
 let camera={...overview,target:[...overview.target]},destination=null,vp=identity(),drag=null,motion=0;
 const flight=createFlightControls(canvas,{canOccupy:([x,y,z])=>galleryOpen || !solids.some(([a,b,c,d,e,f])=>x>a-.07&&x<b+.07&&y>c-.07&&y<d+.07&&z>e-.07&&z<f+.07),onManual:()=>{onManual();destination=null;following=false;},onChange:onFlightChange,onStats,onSelect,spawn:[43,1.85,3.0],bounds:[[-121,122],[.28,49],[-75,70]]});
 const resize=()=>{
  const r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,1.6);
  const width=Math.min(gpu.maxDimension,Math.max(1,Math.round(r.width*d)));
  const height=Math.min(gpu.maxDimension,Math.max(1,Math.round(r.height*d)));
  if(canvas.width!==width)canvas.width=width;
  if(canvas.height!==height)canvas.height=height;
 };
 const ro=new ResizeObserver(resize);ro.observe(canvas);resize();
 const orbitEvents=new AbortController();
 const orbit=(name,handler,options)=>canvas.addEventListener(name,handler,{...options,signal:orbitEvents.signal});
 orbit('pointerdown',e=>{if(flight.active)return;onManual();destination=null;drag={x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,id:e.pointerId};canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});});
 orbit('pointermove',e=>{if(flight.active)return;if(!drag||drag.id!==e.pointerId)return;camera.yaw-=(e.clientX-drag.x)*.007;camera.pitch=Math.min(1.3,Math.max(.12,camera.pitch+(e.clientY-drag.y)*.006));drag.x=e.clientX;drag.y=e.clientY;});
 orbit('pointerup',e=>{if(flight.active)return;if(!drag||drag.id!==e.pointerId)return;const click=Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<6;drag=null;if(click)pick(e.clientX,e.clientY);});
 orbit('pointercancel',()=>{drag=null;});
 orbit('wheel',e=>{if(flight.active)return;e.preventDefault();onManual();destination=null;camera.distance=Math.min(250,Math.max(5,camera.distance*Math.exp(e.deltaY*.001)));},{passive:false});
 orbit('keydown',e=>{if(flight.active)return;if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-'].includes(e.key))return;e.preventDefault();onManual();destination=null;if(e.key==='ArrowLeft')camera.yaw-=.13;if(e.key==='ArrowRight')camera.yaw+=.13;if(e.key==='ArrowUp')camera.pitch=Math.min(1.3,camera.pitch+.08);if(e.key==='ArrowDown')camera.pitch=Math.max(.12,camera.pitch-.08);if(['+','='].includes(e.key))camera.distance=Math.max(5,camera.distance-4);if(e.key==='-')camera.distance=Math.min(250,camera.distance+4);});
 function project(p){const v=[...p,1],q=[0,0,0,0];for(let r=0;r<4;r++)for(let k=0;k<4;k++)q[r]+=vp[k*4+r]*v[k];const rect=canvas.getBoundingClientRect();return[q[0]/q[3]*rect.width/2+rect.left+rect.width/2,-q[1]/q[3]*rect.height/2+rect.top+rect.height/2,q[3]];}
 const views={
  overview,
  solar:{target:[24,5.5,-39],distance:25,yaw:-.83,pitch:.62},
  wind:{target:[111,5,-61],distance:35,yaw:-.5,pitch:.35},
  gallery:{target:[17.8,1.25,-43],distance:16,yaw:-1.70,pitch:.095},
  battery:{target:[18.2,1,-39.6],distance:8,yaw:-1.36,pitch:.24},
  bots:{target:loadingPosition,distance:3.05,yaw:-.5,pitch:.12},
  grid:{target:[46,1,-6],distance:25,yaw:.64,pitch:.42},
  corner:{target:[65,1.1,2.8],distance:15,yaw:-1.79,pitch:.012},
  bridge:{target:[8,1.1,-.8],distance:32,yaw:-.67,pitch:.32},
  campus:{target:[-99,1.9,20],distance:32,yaw:.65,pitch:.42},
  stairs:{target:[32,1.05,-35.05],distance:4.8,yaw:1.02,pitch:.28},
  walkway:{target:[33,crossingLevel,-27.4],distance:9.2,yaw:1.48,pitch:.23},
 };
 function pick(x,y){
  let best=null,dist=56;
  for(const key of ['solar','bots','bridge','walkway','campus','wind','grid']){
    const q=project(key==='bots'?leadCourier:views[key].target);
    const d=Math.hypot(x-q[0],y-q[1]);
    if(q[2]>0&&d<dist){best=key;dist=d;}
  }
  if(best)onSelect(best);
 }
 function visit(key){
  if(!Object.hasOwn(views,key))return false;
  place=key;
  flight.stop();
  galleryOpen=key==='gallery'||key==='battery';
  following=key==='bots';
  if(following)deliveryClock=motion;
  destination={...views[key],target:[...views[key].target]};
  if(reduced || galleryOpen){camera=destination;destination=null;}
  return true;
 }
 function render(state,dt){flight.update(dt);motion+=reduced?0:dt;
  if(following && destination) {
    destination.target=[...leadCourier];
    destination.yaw=views.bots.yaw-.65*smooth((leadCourier[2]+32)/8);
  }
  if(destination){const f=1-Math.exp(-dt*3);for(const k of['yaw','pitch','distance'])camera[k]+=(destination[k]-camera[k])*f;camera.target=camera.target.map((v,i)=>v+(destination.target[i]-v)*f);}
  const day=Math.max(.04,state.sun),sky=[.055+day*.43,.11+day*.53,.16+day*.49];
  light=day;
  const cp=Math.cos(camera.pitch);
  const eye=flight.active?flight.eye:[camera.target[0]+Math.sin(camera.yaw)*camera.distance*cp,camera.target[1]+Math.sin(camera.pitch)*camera.distance,camera.target[2]+Math.cos(camera.yaw)*camera.distance*cp];
  vp=multiply(perspective(.65,canvas.width/canvas.height,.15,540),lookAt(eye,flight.active?flight.target:camera.target));
  gpu.begin(vp,[Math.cos((state.hour-6)/12*Math.PI),Math.max(.1,state.sun),.35],sky,staticMesh);
  draw(staticMesh);
  if(state.tarpMode==="carport")draw(canopyMesh);
  if(state.tarpMode==="vehicle")draw(vehicleCoverMesh);
  if(!following)draw(officeShellMesh);
  if(!galleryOpen)draw(coverMesh);
  light=Math.max(day,.22);draw(windowMesh);light=day;
  for(let i=0;i<towers.length;i++){
    const [x,z,h]=towers[i];
    const angle=motion*(state.wind>0?.3+state.wind/12:0)+i;
    for(let j=0;j<3;j++)draw(bladeMesh,transform(x,h+.15,z+.75,angle+j*TAU/3,'z'));
    draw(hubMesh,transform(x,h+.15,z+.75));
  }
  leadCourier=courier(reduced?0:(following?motion-deliveryClock:motion+4));
  // The second courier unloads the north van and stages its pack at the rooftop rack.
  const t=motion%22,out=smooth((t-3)/6)-smooth((t-14)/6);
  const [bx,bz]=pickupBays[1],z=bz+4*out;
  const bot=rollingBot(bx,deckLevel,z,0,4*out);
  draw(forkMesh,multiply(bot,transform(0,.72,-.82)));
  const load=smooth(t/3),release=smooth((t-9)/2);
  const parked=t>=11;
  draw(payloadMesh,fleetPose(bx+.64*release,deckLevel+.88*vehicleScale,
    parked?bz+4-.42*vehicleScale:z-(1.66-1.24*load)*vehicleScale));
  for(let i=0;i<trafficLanes.length;i++){
    const {line,offset,heading}=trafficLanes[i];
    for(let j=0;j<6;j++){
      const z=((((j*27+i*7+motion*(8+i%3)*heading)%156)+156)%156)-78;
      draw(vehicleMesh,transform(highwayX(line,z)+offset,-4.89,z,heading===1?0:Math.PI));
    }
  }
  for(let i=0;i<12;i++){
    const x=((motion*(i%2?2.5:-2.5)+i*18+9000)%150)-54;
    draw(vehicleMesh,transform(x,.11,x*.020+(i%2?1.13:-1.02),i%2?Math.PI/2:-Math.PI/2));
  }
  const shuttleX=((motion*1.9+59)%98)-60;
  draw(shuttleMesh,transform(shuttleX,.12,shuttleX*.02+.72,Math.PI/2));
  if(galleryOpen){
    light=Math.max(day,.82);draw(roomMesh);
    for(let i=0;i<Math.round(state.soc*10);i++)draw(gaugeMesh,transform(17.57,1.68,-46.8+i*.135));
    const flow=state.charge-state.discharge;
    if(Math.abs(flow)>.05){
      const direction=Math.sign(flow);
      for(let i=0;i<9;i++){
        const t=((i/9+motion*.17*direction)%1+1)%1;
        draw(flowArrowMesh,transform(17.56,1.64,-44.5+t*5.8,direction<0?Math.PI:0));
      }
    }
    if(state.solar>.05)for(let i=0;i<5;i++){
      const t=(i/5+motion*.35)%1;
      draw(orbMesh,transform(17.56,1.15,-43-t*2.5));
    }
  }
  gpu.end();
 }
 return{render,visit,toggleFlight(){
   if(flight.active)return flight.stop();
   const v=destination||camera, t=v.target,cp=Math.cos(v.pitch);
   let eye=[t[0]+Math.sin(v.yaw)*v.distance*cp,t[1]+Math.sin(v.pitch)*v.distance,t[2]+Math.cos(v.yaw)*v.distance*cp];
   if(galleryOpen)eye=[14.2,1.25,t[2]];
   if(place==="solar"||place==="bots")eye=[24,deckLevel+.55,-36.4];
   flight.toggle({eye,target:t,pace:galleryOpen?.17:.65,bounds:galleryOpen?[[12.8,17.16],[.25,2.45],[-48,-37.7]]:undefined});
 },get camera(){return flight.active?{target:flight.eye,yaw:flight.yaw}:camera;},destroy(){orbitEvents.abort();flight.destroy();ro.disconnect();gpu.destroy();}};
}
