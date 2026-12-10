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
 const gl=canvas.getContext('webgl',{antialias:true,alpha:true,preserveDrawingBuffer:false});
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
 box(0,-6.4,0,66,1,54,C.soil);box(-11,-2.8,-4.5,44,5.4,43,C.edge);box(22,-2.8,-11,22,5.4,30,C.edge);
 box(-11,-.1,0,44,.35,52,C.grass);box(22,-.1,-11,22,.35,30,C.grass);
 box(22,-5.7,15,22,.35,22,'#415c5d');box(32,-3,15,.45,5.3,22,'#7e9080');box(22,-3,4,22,5.3,.45,'#627e76');
 // Removable front section exposes the cables under the parking deck.
 const soilCover=new Geometry();
 soilCover.box(-11,-2.8,21.5,44,5.4,9,C.edge);
 const coverMesh=upload(soilCover);
 box(-11,-5.67,21.5,44,.45,9,'#586a76');
 box(-11,-.35,21.5,44,.45,9,'#859295');
 for(const x of [-32,-22,-12,-2,8]){
   box(x,-2.9,17.4,.35,5.1,.4,'#bec9bc');
   box(x,-.69,21.45,.35,.27,8.2,'#a6b8ad');
   box(x,-.87,23,.26,.09,1.6,'#fcdfae',.95);
 }
 // The two cable trays share a switchboard. The upper feeder connects
 // the carport inverter; the lower feeder connects the storage bank.
 const switchX=-7;
 box(switchX,-3.38,22,2.65,3.98,1.45,'#33474d');
 for(const x of [switchX-.55,switchX+.55]){
   box(x,-3.5,22.8,.93,3.22,.14,'#95acaa');
   box(x,-2.58,22.90,.51,.34,.08,'#224755');
 }
 box(-16,-2.24,22,15.8,.22,.23,'#cc9951',.26);
 box(-24,-1.28,22,.25,2.06,.23,'#cc9951',.26);
 box(2.9,-3.59,22,17.4,.28,.27,'#8cae6c',.26);
 box(12.7,-3.59,22,2.3,.28,.27,'#8cae6c',.26);
 box(13.84,-3.59,18.9,.28,.28,6.3,'#8cae6c',.26);
 for(const x of [-29,-19,-9,1]){
   for(const z of [19,24.6])box(x,-5.39,z,2.4,.05,.11,'#e7c17d',.45);
 }
 function flowArrow(color){
   const arrow=new Geometry();
   arrow.triangle([-.31,-.18,0],[.3,0,0],[-.31,.18,0],color,1);
   return upload(arrow);
 }
 const solarArrow=flowArrow('#ffe394'), storageArrow=flowArrow('#a7f483');
 // Battery vault: raised service deck, cabinets, bus and safety markings.
 // Removable packs: terminal posts, polarity marks, lift handles and a lightning badge.
 function pack(g, x, y, z, scale) {
   const part=(dx,dy,dz,w,h,d,color,glow=0)=>g.box(x+dx*scale,y+dy*scale,z+dz*scale,w*scale,h*scale,d*scale,color,glow);
   part(0,.55,0,1.9,1.1,1.04,'#e8cc78',.17);
   part(0,1.13,0,2.02,.17,1.13,'#28343a');
   for(const sign of [-1,1]){
     const xx=sign*.69;
     g.cylinder(x+xx*scale,y+1.22*scale,z,.16*scale,.23*scale,sign>0?'#ec5546':'#263945');
     part(xx,.82,.53,.25,.055,.035,'#24323a');
     if(sign>0)part(xx,.82,.54,.055,.25,.035,'#24323a');
     part(sign*.33,1.34,0,.1,.28,.16,'#586b70');
   }
   part(0,1.49,0,.76,.1,.16,'#45555c');
   const face=(dx,dy)=>[x+dx*scale,y+dy*scale,z+.54*scale];
   g.triangle(face(.13,.94),face(-.23,.48),face(.06,.48),'#293a38');
   g.triangle(face(-.13,.15),face(.24,.62),face(-.05,.62),'#293a38');
 }
 for(const x of [14.3,29.5]){
   box(x,-5.24,15,4.65,.45,5.4,'#263c42');
   for(const z of [13.4,16.5])pack(world,x,-5,z,1.95);
 }
 const gauge=new Geometry();
 gauge.box(0,0,0,.31,.48,.08,'#a9ef6d',1);
 const gaugeMesh=upload(gauge);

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
  // Alternating high corners tension the fabric into a shallow saddle.
  const surface=(u,v,offset=0)=>[x+u*4.25,4.7+1.05*u*v+.28*(u*u+v*v)+offset,20+v*4.15];
  for(const u of [-1,1])for(const v of [-1,1]){
    const [px,py,pz]=surface(u,v);
    cyl(px,.2,pz,.095,py-.05,C.metal,.07,8);
  }
  for(let col=0;col<12;col++)for(let row=0;row<8;row++){
    const u=col/6-1,v=row/4-1,w=1/6,d=1/4;
    world.quad(surface(u,v+d),surface(u+w,v+d),surface(u+w,v),surface(u,v),'#a8c7bd');
    const gap=.008;
    world.quad(surface(u+gap,v+d-gap,.025),surface(u+w-gap,v+d-gap,.025),
       surface(u+w-gap,v+gap,.025),surface(u+gap,v+gap,.025),row%2?'#20526a':'#2e6278');
  }
  for(let i=0;i<2;i++){const cx=x-2+i*4;box(cx,.75,20,2.8,.9,5,i===0?'#d9c39f':'#8baab0');box(cx,1.4,19.8,2.3,.7,2.7,'#b8d1d0');box(cx,1.6,21.17,2,.5,.04,'#45626a');for(const sx of[-1.4,1.4])for(const sz of[-1.6,1.6])box(cx+sx,.5,20+sz,.25,.7,.8,'#26373b');}
 }
 // Office datacenter beside the vault. Couriers arrive at the front docking bay.
 box(22,3,0,12,6,7,'#acbab0');box(22,6.15,0,12.6,.3,7.6,'#c7d2b8');
 for(let i=0;i<5;i++){box(17.4+i*2.3,3,3.54,1.7,4.5,.12,'#28464e');for(let j=0;j<3;j++)windows.box(17.4+i*2.3,1.4+j*1.65,3.64,1.3,.7,.06,C.window,.65);}
 for(let i=0;i<3;i++)box(18+i*3.5,6.7,-.5,2,.9,2,'#748f85');
 box(22,.12,5.4,11,.1,2,C.path);box(13,.12,1,7,.15,2.2,C.path);
 // Visible server racks flank the two receiving bays. Leave the center of
 // each bay open so the arriving pack and the gripper remain in view.
 for(const bay of [19,25]){
   box(bay,2.15,3.83,2.8,3.9,.12,'#182d36');
   for(const side of [-1,1]){
     box(bay+1.37*side,2.15,3.95,.13,4,.16,'#9eb8b9');
     for(let shelf=0;shelf<7;shelf++){
       const y=.65+shelf*.44;
       box(bay+side*.95,y,3.97,.65,.27,.2,'#48606a');
       box(bay+side*.95,y,4.09,.13,.06,.035,'#95e7cc',.95);
     }
   }
   box(bay,4.1,3.98,2.8,.12,.18,'#b9d4cf');
 }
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
 // Twin delivery lanes terminate at freight lifts beside the office.
 for (const x of [19, 25]) {
   for (const side of [-1, 1]) {
     box(x + side * 1.45, -2.55, 6, .13, 6.1, .18, '#a2bac3');
     box(x + side * 1.55, -5.45, 13, .09, .06, 13, '#eed263', .4);
   }
   box(x, .1, 3.95, 3.3, .24, 1.2, C.metal);
   box(x, -5.1, 21.2, 2.2, .8, 1.8, '#577279');
 }
 const staticMesh=upload(world),windowMesh=upload(windows);
 const blade=new Geometry();blade.quad([-.13,.4,0],[.35,.4,0],[.55,6.3,0],[.12,7.5,0],'#d6e1d5');blade.quad([.12,7.5,-.08],[.55,6.3,-.08],[.35,.4,-.08],[-.13,.4,-.08],'#afc3b9');const bladeMesh=upload(blade);
 const hub=new Geometry();hub.cylinder(0,0,0,.5,.35,'#edf2dd',.4,10);const hubMesh=upload(hub);
 const yellow='#f1b721', rubber='#24313a', steel='#687c86';
 const chassis=new Geometry();
 chassis.box(0,1.1,0,1.05,.55,2.05,yellow,.17);
 chassis.box(0,.88,0,.9,.24,1.86,rubber);
 chassis.box(0,1.12,1.04,.89,.41,.18,rubber);
 for(const side of [-1,1]){
   chassis.box(side*.28,1.18,1.15,.14,.14,.08,'#81d9e0',.75);
   for(let j=0;j<4;j++)chassis.box(side*.54,1.14,-.82+j*.13,.04,.19,.065,rubber);
 }
 chassis.cylinder(0,1.38,.27,.28,.14,rubber);
 const bodyMesh=upload(chassis);
 const segment=(w,d,color)=>{
   const g=new Geometry();g.box(0,.5,0,w,1,d,color,.12);return upload(g);
 };
 const upperLeg=segment(.19,.22,yellow), lowerLeg=segment(.11,.13,rubber);
 const boom=segment(.17,.20,rubber), joint=new Geometry();
 joint.cylinder(0,-.12,0,.145,.24,steel,.145,10);
 const jointMesh=upload(joint);
 const payload=new Geometry();pack(payload,0,0,0,.77);const payloadMesh=upload(payload);
 const platform=new Geometry();platform.box(0,-.09,0,3,.18,3.8,'#91a9ab');
 platform.box(0,.01,1.75,2.9,.035,.14,yellow,.4);
 const liftMesh=upload(platform);
 // Each link is a unit beam along +Y. Place its ends at the two pivots.
 function link(parent,mesh,start,end){
   const delta=sub(end,start), direction=norm(delta);
   const right=norm(cross(direction,[0,0,1]));
   const forward=cross(right,direction);
   const local=new Float32Array([...right,0,...delta,0,...forward,0,...start,1]);
   draw(mesh,multiply(parent,local));
 }
 function courier(x,t){
   const unit=v=>Math.min(1,Math.max(0,v));
   const smooth=v=>{v=unit(v);return v*v*(3-2*v);};
   // Grip at the exchange shelf, walk onto a lift, present the module at the
   // surface dock, then return empty. The lift and robot share one height.
   const outbound=smooth((t-3)/6), inbound=smooth((t-19)/6);
   const lift=smooth((t-9)/3)-smooth((t-16)/3);
   const z=19.8-13.8*(outbound-inbound);
   const y=-5.48+5.72*lift;
   const turn=smooth((t-1.8)/1.2)-smooth((t-25)/1.2);
   const pose=transform(x,y,z,Math.PI*turn);
   draw(liftMesh,transform(x,y,6));
   draw(bodyMesh,pose);
   const gait=Math.sin((outbound+inbound)*Math.PI*18);
   for(const side of [-1,1])for(const end of [-1,1]){
     const phase=side*end*gait;
     const hip=[side*.52,1.08,end*.72],knee=[side*.62,.54,end*.72+.29+phase*.12];
     const foot=[side*.65,.10+Math.max(0,phase)*.18,end*.72-.12+phase*.26];
     link(pose,upperLeg,hip,knee);link(pose,lowerLeg,knee,foot);
     for(const pt of [hip,knee,foot])draw(jointMesh,multiply(pose,transform(...pt)));
   }
   const reach=1-smooth((t-.8)/1)+smooth((t-12)/1)-smooth((t-14)/1)+smooth((t-26.2)/1);
   const grip=[0,2.15-.36*reach,1.13+.29*reach];
   const base=[0,1.46,.27],elbow=[0,2.69,.58],wrist=[0,grip[1]+.12,grip[2]];
   link(pose,boom,base,elbow);link(pose,boom,elbow,wrist);
   for(const pt of [base,elbow,wrist])draw(jointMesh,multiply(pose,transform(...pt)));
   for(const side of [-1,1])link(pose,lowerLeg,[side*.21,grip[1]+.12,grip[2]],[side*.19,grip[1]-.15,grip[2]+.03]);
   if(t>=.8 && t<13)draw(payloadMesh,multiply(pose,transform(0,grip[1]-1.14,grip[2])));
   else if(t<.8 || t>19)draw(payloadMesh,transform(x,-4.83,21.22));
   if(t>=13 && t<19)draw(payloadMesh,transform(x,.89,4.58,Math.PI));
   return [x,y+1.1,z];
 }
 let galleryOpen=false;
 const exchangePosition=[19,-4.38,19.8];
 let leadCourier=[...exchangePosition],following=false,deliveryStart=0;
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
 function pick(x,y){let best=null,dist=65;for(const[k,p]of Object.entries({solar:[-15,4.5,20],wind:[-3,13,-25],battery:[22,-3,15],bots:leadCourier,grid:[-28,3,4]})){const q=project(p),d=Math.hypot(x-q[0],y-q[1]);if(q[2]>0&&d<dist){best=k;dist=d;}}if(best)onSelect(best);}
 const views={gallery:{target:[-7,-2.2,21],distance:56,yaw:.03,pitch:.13},overview:{target:[0,0,0],distance:88,yaw:.54,pitch:.65},solar:{target:[-15,2,17],distance:34,yaw:.5,pitch:.65},wind:{target:[-3,7,-22],distance:48,yaw:.5,pitch:.35},battery:{target:[22,-3,15],distance:26,yaw:-.18,pitch:.55},bots:{target:[19,-3,14],distance:10,yaw:-.85,pitch:.38},grid:{target:[-27,2,4],distance:31,yaw:.7,pitch:.42}};
 function visit(key){if(!views[key])return false;galleryOpen=key==='gallery';following=key==='bots';destination={...views[key],target:[...views[key].target]};if(following){deliveryStart=motion;destination.target=[...(reduced?leadCourier:exchangePosition)];}if(reduced){camera=destination;destination=null;}return true;}
 function render(state,dt){resize();motion+=reduced?0:dt;
  if(following && destination)destination.target=[...leadCourier];
  if(destination){const f=1-Math.exp(-dt*3);for(const k of['yaw','pitch','distance'])camera[k]+=(destination[k]-camera[k])*f;camera.target=camera.target.map((v,i)=>v+(destination.target[i]-v)*f);}
  const day=Math.max(.04,state.sun),sky=[.055+day*.43,.11+day*.53,.16+day*.49];gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const cp=Math.cos(camera.pitch),eye=[camera.target[0]+Math.sin(camera.yaw)*camera.distance*cp,camera.target[1]+Math.sin(camera.pitch)*camera.distance,camera.target[2]+Math.cos(camera.yaw)*camera.distance*cp];
  vp=multiply(perspective(.65,canvas.width/canvas.height,.2,300),lookAt(eye,camera.target));gl.uniformMatrix4fv(uniforms.VP,false,vp);gl.uniform3fv(uniforms.Sun,[-Math.cos((state.hour-6)/12*Math.PI),Math.max(.1,state.sun),.35]);gl.uniform3fv(uniforms.Sky,sky);gl.uniform1f(uniforms.Day,day);
  draw(staticMesh);
  if(!galleryOpen)draw(coverMesh);
  draw(conduitMesh);
  if(galleryOpen){
    // Arrows face the visitor through the open side of the gallery. At
    // reduced motion their orientation still communicates direction.
    const pulse=(arrow,left,right,height,signedKW)=>{
      if(Math.abs(signedKW)<.05)return;
      const direction=Math.sign(signedKW);
      const count=Math.ceil((right-left)/2.8);
      for(let i=0;i<count;i++){
        const t=((i/count+motion*.085*direction)%1+1)%1;
        draw(arrow, transform(left+(right-left)*t,height,22.25,direction<0?Math.PI:0,'z'));
      }
    };
    pulse(solarArrow,-23.7,-8.6,-2.24,state.solar*.4);
    pulse(storageArrow,-5.5,13.7,-3.59,state.charge-state.discharge);
  }
  gl.uniform1f(uniforms.Day,Math.max(day,.22));draw(windowMesh);gl.uniform1f(uniforms.Day,day);
  towers.forEach(([x,z,h],i)=>{const angle=motion*(state.wind>0?(.3+state.wind/12):0)+i;for(let j=0;j<3;j++)draw(bladeMesh,transform(x,h+.15,z+1.3,angle+j*TAU/3,'z'));draw(hubMesh,transform(x,h+.15,z+1.3));});
  const deliveryTime=following&&!reduced?motion-deliveryStart:motion+5;
  leadCourier=courier(19,deliveryTime%28);
  courier(25,(motion+19)%28);
  for(const x of [14.3,29.5])for(let i=0;i<Math.round(state.soc*10);i++){
    draw(gaugeMesh,transform(x-1.62+i*.36,-4.47,17.58));
  }

  for(const p of paths){let power=0,reverse=false;if(p.kind==='solar')power=state.solar;if(p.kind==='wind')power=state.wind;if(p.kind==='homes')power=state.demand;if(p.kind==='grid'){power=Math.abs(state.grid);reverse=state.grid<0;}if(p.kind==='battery'){power=Math.max(state.charge,state.discharge);reverse=state.charge>0;}if(power<.15)continue;for(let i=0;i<5;i++){let t=(motion*.2+i/5)%1;if(reverse)t=1-t;const a=t<.5?p.a:p.b,b=t<.5?p.b:p.c,k=(t% .5)*2;draw(orbMesh,transform(a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k+.13,a[2]+(b[2]-a[2])*k));}}
 }
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();document.getElementById('fallback').hidden=false;});
 return{render,visit,get camera(){return camera;},destroy(){ro.disconnect();}};
}
