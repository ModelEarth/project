// Small dependency-free WebGL renderer. All geometry is generated locally; no models/CDNs.
const TAU = Math.PI * 2;
const C = { grass:'#738b68', edge:'#80755d', soil:'#675f4d', cream:'#d9cfb5', roof:'#4d6463', solar:'#244e64', cell:'#5d94aa', road:'#566369', path:'#b7b49a', metal:'#c6d6cf', battery:'#b0cd83', trunk:'#6b6850', leaves:'#4d806b', window:'#d4e3bc', grid:'#b6a2d4' };
const rgb = h => h.match(/\w\w/g).map(n => parseInt(n,16)/255);
const sub = (a,b) => a.map((x,i)=>x-b[i]);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm = a => {const n=Math.hypot(...a)||1;return a.map(x=>x/n);};
const dot = (a,b) => a.reduce((s,x,i)=>s+x*b[i],0);
const identity = () => new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function multiply(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;}
function perspective(fov,aspect,near,far){const f=1/Math.tan(fov/2),m=new Float32Array(16);m[0]=f/aspect;m[5]=f;m[10]=(far+near)/(near-far);m[11]=-1;m[14]=2*far*near/(near-far);return m;}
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
 roof(x,y,z,w,d,h,color){const a=[x-w/2,y,z-d/2],b=[x+w/2,y,z-d/2],c=[x+w/2,y,z+d/2],q=[x-w/2,y,z+d/2],r=[x-w/2,y+h,z],s=[x+w/2,y+h,z];this.quad(q,c,s,r,color);this.quad(b,a,r,s,color);this.triangle(a,q,r,color);this.triangle(c,b,s,color);}
}
export function createWorld(canvas,{onSelect,onManual,reduced=false}){
 const gl=canvas.getContext('webgl',{antialias:true,alpha:false,preserveDrawingBuffer:false});
 if(!gl)throw new Error('WebGL is unavailable');
 const vertex=`attribute vec3 aPosition;attribute vec3 aNormal;attribute vec4 aColor;uniform mat4 uVP;uniform mat4 uModel;varying vec3 vNormal;varying vec4 vColor;varying float vDepth;void main(){vec4 p=uModel*vec4(aPosition,1.);gl_Position=uVP*p;vNormal=mat3(uModel)*aNormal;vColor=aColor;vDepth=gl_Position.w;}`;
 const fragment=`precision mediump float;varying vec3 vNormal;varying vec4 vColor;varying float vDepth;uniform vec3 uSun;uniform vec3 uSky;uniform float uDay;void main(){float lambert=max(0.,dot(normalize(vNormal),normalize(uSun)));float light=.22+uDay*(.32+.5*lambert);vec3 lit=vColor.rgb*light;lit=mix(lit,vColor.rgb,vColor.a);float fog=smoothstep(90.,200.,vDepth)*.65;gl_FragColor=vec4(mix(lit,uSky,fog),1.);}`;
 function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
 const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Unable to initialize 3D program');gl.useProgram(program);
 const uniforms=Object.fromEntries(['VP','Model','Sun','Sky','Day'].map(n=>[n,gl.getUniformLocation(program,'u'+n)]));
 const attrs=[['aPosition',3,0],['aNormal',3,12],['aColor',4,24]].map(([n,s,o])=>[gl.getAttribLocation(program,n),s,o]);
 gl.enable(gl.DEPTH_TEST);
 function upload(g){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(g.v),gl.STATIC_DRAW);return{buffer:b,count:g.v.length/10};}
 function draw(mesh,m=identity()){gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);for(const[a,s,o]of attrs){gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,s,gl.FLOAT,false,40,o);}gl.uniformMatrix4fv(uniforms.Model,false,m);gl.drawArrays(gl.TRIANGLES,0,mesh.count);}
 const world=new Geometry(),windows=new Geometry();
 const box=(...v)=>world.box(...v),cyl=(...v)=>world.cylinder(...v);
 // A floating landscape with an intentionally open front-right underground vault.
 box(0,-6.4,0,66,1,54,C.soil);box(-11,-2.8,0,44,5.4,52,C.edge);box(22,-2.8,-11,22,5.4,30,C.edge);
 box(-11,-.1,0,44,.35,52,C.grass);box(22,-.1,-11,22,.35,30,C.grass);
 box(22,-5.7,15,22,.35,22,'#415c5d');box(32,-3,15,.45,5.3,22,'#7e9080');box(22,-3,4,22,5.3,.45,'#627e76');
 // Battery vault: raised service deck, cabinets, bus and safety markings.
 for(let x=14;x<=29;x+=3){box(x,-3.8,15,2.1,3.4,3.3,'#a0bd9a');box(x,-3.7,16.68,1.6,2.5,.08,'#263e43');for(let j=0;j<4;j++)box(x,-4.5+j*.5,16.75,1.2,.13,.04,C.battery,.5);box(x,-1.95,15,1.8,.12,2.8,'#d1d0a7');}
 box(22,-5.45,21,18,.08,.2,C.solar);box(22,-5.45,9,18,.08,.2,C.solar);
 for(let x=13;x<31;x+=2){box(x,-5.42,21,1,.08,.35,'#e6c268');}
 box(11.5,-2.1,7,1.5,4.2,1.5,'#779994');box(11.5,.25,7,2.5,.5,2.5,C.metal);
 // Streets, pedestrian paths and parking.
 box(-10,.13,10,43,.12,5,C.road);box(-10,.15,6.8,43,.12,1.1,C.path);box(-10,.15,13.2,43,.12,1.1,C.path);
 for(let x=-29;x<10;x+=5)box(x,.21,10,2,.04,.12,'#b4b8a1');
 box(-12,.13,-5.5,43,.1,2,C.path);box(5,.14,-7,2,.12,23,C.path);
 box(-15,.15,20,28,.14,9,C.road);
 // Eight homes. Roof panels are laid on the front roof plane.
 const homes=[[-23,-13],[-12,-13],[-1,-13],[12,-14],[24,-14],[-23,0],[-12,0],[-1,0]];
 homes.forEach(([x,z],i)=>{
  box(x,1.8,z,6.5,3.5,6,i%3===0?'#c9b394':i%3===1?'#d2d1b8':'#b6c8bd');
  world.roof(x,3.65,z,7.3,6.8,1.65,C.roof);box(x,.2,z,7.3,.25,6.6,C.path);
  box(x,1.1,z+3.04,1.1,2.2,.1,'#5e716b');box(x,2.2,z+3.11,1,.15,.12,C.cream);
  for(const wx of[-2,2]){windows.box(x+wx,2.1,z+3.08,1.1,1.2,.08,C.window,.8);box(x+wx,2.1,z+3.16,.08,1.3,.1,C.cream);}
  for(let a=0;a<3;a++)for(let b=0;b<2;b++){
   const X=x-2.7+a*1.85,Z=z+.45+b*1.15,Y=5.3-(Z-z)*1.65/3.4+.06;
   const p=(dx,dz)=>[X+dx,Y-dz*1.65/3.4,Z+dz];
   world.quad(p(0,1),p(1.65,1),p(1.65,0),p(0,0),C.solar);
   for(let k=1;k<4;k++)world.quad(p(k*.4,.98),p(k*.4+.025,.98),p(k*.4+.025,.02),p(k*.4,.02),C.cell);
  }
  box(x,.2,z+4.4,1.3,.1,2,C.path);
 });
 // Tensile solar canopies over parked cars: thin ribbons, posts and cross-beams.
 for(const x of[-24,-15,-6]){
  for(const z of[16.5,23.5])cyl(x-3.5,.2,z,.12,4.4,C.metal,.09,8);
  box(x,4.5,20,8.3,.18,8.5,'#d0c9a4');
  for(let a=0;a<4;a++)for(let b=0;b<4;b++)box(x-3+a*2,4.63,17+b*2,1.85,.08,1.8,C.solar);
  for(let i=0;i<2;i++){const cx=x-2+i*4;box(cx,.75,20,2.8,.9,5,i===0?'#d9c39f':'#8baab0');box(cx,1.4,19.8,2.3,.7,2.7,'#b8d1d0');box(cx,1.6,21.17,2,.5,.04,'#45626a');for(const sx of[-1.4,1.4])for(const sz of[-1.6,1.6])box(cx+sx,.5,20+sz,.25,.7,.8,'#26373b');}
 }
 // Office datacenter beside the vault. Couriers arrive at the front docking bay.
 box(22,3,0,12,6,7,'#acbab0');box(22,6.15,0,12.6,.3,7.6,'#c7d2b8');
 for(let i=0;i<5;i++){box(17.4+i*2.3,3,3.54,1.7,4.5,.12,'#28464e');for(let j=0;j<3;j++)windows.box(17.4+i*2.3,1.4+j*1.65,3.64,1.3,.7,.06,C.window,.65);}
 for(let i=0;i<3;i++)box(18+i*3.5,6.7,-.5,2,.9,2,'#748f85');
 box(22,.12,5.4,11,.1,2,C.path);box(13,.12,1,7,.15,2.2,C.path);
 // Wind towers and nacelles. Rotors are separate meshes animated on their own axes.
 const towers=[[-24,-23,12],[-3,-25,15],[22,-25,12]];
 towers.forEach(([x,z,h])=>{cyl(x,.1,z,.55,h,C.metal,.22,10);box(x,h+.1,z,1.3,1,2.4,'#d4ded0');cyl(x,.05,z,1.8,.2,'#a0ab90');});
 // Grid gateway and overhead cable supports.
 for(const x of[-30,-26]){cyl(x,.2,5,.18,8,C.grid,.13,8);box(x,7.7,5,2.6,.18,.3,C.metal);}
 box(-28,1.2,3.4,3,2.2,2,'#9aabc3');box(-28,2.4,3.4,3.4,.25,2.4,C.metal);
 box(-28,.25,5,7,.16,.16,C.grid);box(-28,.25,7.5,.16,.16,5,C.grid);
 // Trees around the perimeter and between homes; no human inhabitants.
 for(const[x,z]of[[-30,-17],[-30,-6],[-30,17],[6,-19],[7,17],[29,-18],[30,-7],[-18,-6],[-7,-6],[-18,5],[-7,5],[3,21]]){
  cyl(x,.2,z,.18,2.5,C.trunk,.12,7);cyl(x,1.5,z,1.6,3,C.leaves,.15,7);cyl(x,3,z,1.2,2.5,'#6d9a76',0,7);
 }
 // Street lights have emissive pools at night.
 for(const x of[-28,-17,-6,7]){cyl(x,.2,6,.075,4,'#8d9e91',.07,6);box(x,4.25,6,.8,.2,.5,C.metal);windows.box(x,4.1,6,.6,.08,.4,'#f7d38c',1);}
 // Low conduits in the visible vault and around its delivery port.
 box(22,-1.4,6,18,.12,.18,C.solar);box(11.5,-3.3,6,.13,4,.16,C.solar);
 const staticMesh=upload(world),windowMesh=upload(windows);
 const blade=new Geometry();blade.quad([-.13,.4,0],[.35,.4,0],[.55,6.3,0],[.12,7.5,0],'#d6e1d5');blade.quad([.12,7.5,-.08],[.55,6.3,-.08],[.35,.4,-.08],[-.13,.4,-.08],'#afc3b9');const bladeMesh=upload(blade);
 const hub=new Geometry();hub.cylinder(0,0,0,.5,.35,'#edf2dd',.4,10);const hubMesh=upload(hub);
 const bot=new Geometry();bot.box(0,.8,0,1.1,.8,1.7,'#d9a775');bot.box(0,1.25,.85,.9,.75,.8,'#ead0a0');bot.roof(0,1.55,.8,.85,.5,.55,'#c38a5d');bot.box(-.27,1.35,1.28,.13,.12,.08,'#152f37',.5);bot.box(.27,1.35,1.28,.13,.12,.08,'#152f37',.5);bot.box(0,1.1,1.55,.4,.26,.5,'#b4bdac');bot.box(0,1.4,-.35,.8,.5,.8,C.battery);bot.box(0,1.55,-1,.38,.38,.9,'#d4c2a4');const botMesh=upload(bot);
 const leg=new Geometry();leg.box(0,0,0,.23,.7,.25,'#6e8076');const legMesh=upload(leg);
 const orb=new Geometry();orb.cylinder(0,-.12,0,.17,.24,'#eccc74',.12,6);const orbMesh=upload(orb);
 const paths=[{kind:'solar',a:[-15,4.85,20],b:[0,.4,8],c:[11.5,.5,7]},{kind:'wind',a:[-3,14,-25],b:[-3,.4,8],c:[0,.4,8]},{kind:'battery',a:[22,-4,15],b:[11.5,-4,7],c:[11.5,.5,7]},{kind:'grid',a:[-28,2.7,3.4],b:[-28,.5,8],c:[0,.5,8]},{kind:'homes',a:[0,.5,8],b:[-12,.5,6],c:[-12,1,0]}];
 const conduit=new Geometry();for(const p of paths)for(const[a,b]of[[p.a,p.b],[p.b,p.c]]){const d=sub(b,a),steps=Math.ceil(Math.hypot(...d));for(let i=0;i<steps;i++){const t=i/steps;conduit.box(a[0]+d[0]*t,a[1]+d[1]*t,a[2]+d[2]*t,.12,.12,.12,'#8c9b7d');}}const conduitMesh=upload(conduit);
 let camera={target:[0,0,0],yaw:.54,pitch:.65,distance:88},destination=null,vp=identity(),drag=null,motion=0;
 const resize=()=>{const r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,1.6);const w=Math.max(1,Math.round(r.width*d)),h=Math.max(1,Math.round(r.height*d));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}gl.viewport(0,0,w,h);};
 const ro=new ResizeObserver(resize);ro.observe(canvas);resize();
 canvas.addEventListener('pointerdown',e=>{onManual();destination=null;drag={x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,id:e.pointerId};canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});});
 canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;camera.yaw-=(e.clientX-drag.x)*.007;camera.pitch=Math.min(1.3,Math.max(.12,camera.pitch+(e.clientY-drag.y)*.006));drag.x=e.clientX;drag.y=e.clientY;});
 canvas.addEventListener('pointerup',e=>{if(!drag||drag.id!==e.pointerId)return;const click=Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<6;drag=null;if(click)pick(e.clientX,e.clientY);});
 canvas.addEventListener('pointercancel',()=>{drag=null;});
 canvas.addEventListener('wheel',e=>{e.preventDefault();onManual();destination=null;camera.distance=Math.min(140,Math.max(15,camera.distance*Math.exp(e.deltaY*.001)));},{passive:false});
 canvas.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-'].includes(e.key))return;e.preventDefault();onManual();destination=null;if(e.key==='ArrowLeft')camera.yaw-=.13;if(e.key==='ArrowRight')camera.yaw+=.13;if(e.key==='ArrowUp')camera.pitch=Math.min(1.3,camera.pitch+.08);if(e.key==='ArrowDown')camera.pitch=Math.max(.12,camera.pitch-.08);if(['+','='].includes(e.key))camera.distance=Math.max(15,camera.distance-4);if(e.key==='-')camera.distance=Math.min(140,camera.distance+4);});
 function project(p){const v=[...p,1],q=[0,0,0,0];for(let r=0;r<4;r++)for(let k=0;k<4;k++)q[r]+=vp[k*4+r]*v[k];const rect=canvas.getBoundingClientRect();return[q[0]/q[3]*rect.width/2+rect.left+rect.width/2,-q[1]/q[3]*rect.height/2+rect.top+rect.height/2,q[3]];}
 function pick(x,y){let best=null,dist=65;for(const[k,p]of Object.entries({solar:[-15,4.5,20],wind:[-3,13,-25],battery:[22,-3,15],bots:[20,3,0],grid:[-28,3,4]})){const q=project(p),d=Math.hypot(x-q[0],y-q[1]);if(q[2]>0&&d<dist){best=k;dist=d;}}if(best)onSelect(best);}
 const views={overview:{target:[0,0,0],distance:88,yaw:.54,pitch:.65},solar:{target:[-15,2,17],distance:34,yaw:.5,pitch:.65},wind:{target:[-3,7,-22],distance:48,yaw:.5,pitch:.35},battery:{target:[22,-3,15],distance:25,yaw:.2,pitch:.34},bots:{target:[19,2,4],distance:32,yaw:.8,pitch:.42},grid:{target:[-27,2,4],distance:31,yaw:.7,pitch:.42}};
 function visit(key){if(!views[key])return false;destination={...views[key],target:[...views[key].target]};if(reduced){camera=destination;destination=null;}return true;}
 function render(state,dt){resize();motion+=reduced?0:dt;
  if(destination){const f=1-Math.exp(-dt*3);for(const k of['yaw','pitch','distance'])camera[k]+=(destination[k]-camera[k])*f;camera.target=camera.target.map((v,i)=>v+(destination.target[i]-v)*f);}
  const day=Math.max(.04,state.sun),sky=[.055+day*.43,.11+day*.53,.16+day*.49];gl.clearColor(...sky,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const cp=Math.cos(camera.pitch),eye=[camera.target[0]+Math.sin(camera.yaw)*camera.distance*cp,camera.target[1]+Math.sin(camera.pitch)*camera.distance,camera.target[2]+Math.cos(camera.yaw)*camera.distance*cp];
  vp=multiply(perspective(.65,canvas.width/canvas.height,.2,300),lookAt(eye,camera.target));gl.uniformMatrix4fv(uniforms.VP,false,vp);gl.uniform3fv(uniforms.Sun,[-Math.cos((state.hour-6)/12*Math.PI),Math.max(.1,state.sun),.35]);gl.uniform3fv(uniforms.Sky,sky);gl.uniform1f(uniforms.Day,day);
  draw(staticMesh);draw(conduitMesh);
  gl.uniform1f(uniforms.Day,Math.max(day,.22));draw(windowMesh);gl.uniform1f(uniforms.Day,day);
  towers.forEach(([x,z,h],i)=>{const angle=motion*(state.wind>0?(.3+state.wind/12):0)+i;for(let j=0;j<3;j++)draw(bladeMesh,transform(x,h+.15,z+1.3,angle+j*TAU/3,'z'));draw(hubMesh,transform(x,h+.15,z+1.3));});
  for(let i=0;i<3;i++){const t=(motion*.045+i/3)%1,a=t*TAU,x=17+Math.cos(a)*5,z=7+Math.sin(a)*2;const m=transform(x,.15,z,-a);draw(botMesh,m);for(const sx of[-.45,.45])for(const sz of[-.55,.55]){const local=transform(sx,.32+Math.sin(motion*7+sx*4+sz*3)*.12,sz);draw(legMesh,multiply(m,local));}}
  for(const p of paths){let power=0,reverse=false;if(p.kind==='solar')power=state.solar;if(p.kind==='wind')power=state.wind;if(p.kind==='homes')power=state.demand;if(p.kind==='grid'){power=Math.abs(state.grid);reverse=state.grid<0;}if(p.kind==='battery'){power=Math.max(state.charge,state.discharge);reverse=state.charge>0;}if(power<.15)continue;for(let i=0;i<5;i++){let t=(motion*.2+i/5)%1;if(reverse)t=1-t;const a=t<.5?p.a:p.b,b=t<.5?p.b:p.c,k=(t% .5)*2;draw(orbMesh,transform(a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k+.13,a[2]+(b[2]-a[2])*k));}}
 }
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();document.getElementById('fallback').hidden=false;});
 return{render,visit,get camera(){return camera;},destroy(){ro.disconnect();}};
}
