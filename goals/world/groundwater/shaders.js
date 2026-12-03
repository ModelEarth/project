/* The groundwater world's WGSL, imported by world.js. The layout is in numbers here: x runs west (lowland, lake) to east
   (cliff at about x 34, plateau, caves), y is up in meters, and the cutaway face is the plane z = 0, seen from +z.
   GEO is the scene as one signed-distance function, baked once (BAKE_*). Everything else reads the baked textures. */

const NOISE = /* wgsl */`
fn ss(a:f32,b:f32,x:f32)->f32 { let t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
fn hi(p:vec3i)->f32 { let q=vec3u(p); var n=(q.x*1597334677u)^(q.y*3812015801u)^(q.z*2798796415u); n=(n^(n>>15u))*2246822519u; n=(n^(n>>13u))*3266489917u; n^=n>>16u; return f32(n)*2.3283064e-10; }
fn vn(p:vec3f)->f32 {
  let i=vec3i(floor(p)); let f=fract(p); let w=f*f*f*(f*(f*6.-15.)+10.);
  let a=mix(mix(hi(i),hi(i+vec3i(1,0,0)),w.x),mix(hi(i+vec3i(0,1,0)),hi(i+vec3i(1,1,0)),w.x),w.y);
  let b=mix(mix(hi(i+vec3i(0,0,1)),hi(i+vec3i(1,0,1)),w.x),mix(hi(i+vec3i(0,1,1)),hi(i+vec3i(1,1,1)),w.x),w.y);
  return mix(a,b,w.z);
}
fn fb(p0:vec3f,n:i32)->f32 { var p=p0; var a=.5; var s=0.; var t=0.; for(var i=0;i<n;i++){ s+=a*vn(p); t+=a; a*=.5; p=p*2.03+vec3f(17.1,31.7,5.3); } return s/t; }
fn f2(p:vec2f,n:i32)->f32 { return fb(vec3f(p.x,9.3,p.y),n); }
`;

const GEO = /* wgsl */`
fn sg(p:vec2f,a:vec2f,b:vec2f)->vec2f { let v=b-a; let t=clamp(dot(p-a,v)/max(dot(v,v),1e-4),0.,1.); return vec2f(length(p-a-v*t),t); }
// Nearest stream: (distance beyond the bank, water level, kind 0 river, 1 spring stream, 2 plateau river, depth)
fn sr(b:ptr<function,vec4f>,p:vec2f,a:vec2f,c:vec2f,sa:f32,sc:f32,hw:f32,k:f32,d:f32) {
  let s=sg(p,a,c); let r=s.x-hw; if(r<(*b).x){ *b=vec4f(r,mix(sa,sc,s.y),k,d); }
}
fn riv(p0:vec2f)->vec4f {
  let p=p0+vec2f(sin(p0.y*.21)+.6*sin(p0.x*.33),sin(p0.x*.19)+.6*sin(p0.y*.37))*.9;
  var b=vec4f(99.,0.,0.,1.5);
  sr(&b,p,vec2f(22.,-25.),vec2f(22.1,-25.),.2,.2,5.8,0.,3.2);
  sr(&b,p,vec2f(22.,-25.),vec2f(13.,-18.),.2,-.2,3.,0.,1.5);
  sr(&b,p,vec2f(13.,-18.),vec2f(3.,-7.),-.2,-.6,3.,0.,1.5);
  sr(&b,p,vec2f(3.,-7.),vec2f(-14.,3.),-.6,-1.1,3.,0.,1.5);
  sr(&b,p,vec2f(-14.,3.),vec2f(-32.,-10.),-1.1,-1.6,3.,0.,1.5);
  sr(&b,p,vec2f(-32.,-10.),vec2f(-48.,3.),-1.6,-2.1,3.2,0.,1.5);
  sr(&b,p,vec2f(-48.,3.),vec2f(-64.,-8.),-2.1,-2.5,3.4,0.,1.5);
  sr(&b,p,vec2f(34.,17.),vec2f(20.,14.),-.5,-.55,2.,1.,1.1);
  sr(&b,p,vec2f(20.,14.),vec2f(9.,3.),-.55,-.6,1.8,1.,1.1);
  sr(&b,p,vec2f(9.,3.),vec2f(3.,-7.),-.6,-.62,1.8,1.,1.1);
  sr(&b,p,vec2f(200.,-88.),vec2f(102.,-60.),33.8,33.4,3.2,2.,1.4);
  sr(&b,p,vec2f(102.,-60.),vec2f(72.,-42.),33.4,32.8,3.,2.,1.4);
  sr(&b,p,vec2f(72.,-42.),vec2f(50.,-33.),32.8,32.,3.,2.,1.4);
  sr(&b,p,vec2f(50.,-33.),vec2f(33.,-26.),32.,31.5,3.,2.,1.4);
  sr(&b,p,vec2f(102.,-60.),vec2f(96.,-28.),33.3,33.,1.1,2.,.9);
  sr(&b,p,vec2f(96.,-28.),vec2f(84.,-7.),33.,32.6,1.,2.,.9);
  return b;
}
fn terr(p:vec2f)->f32 {
  let n=f2(p*.018,4); let hills=ss(-66.,-122.,p.y);
  let xe=34.+5.*sin(p.y*.06)+(vn(vec3f(p.x*.02,3.,p.y*.13))-.5)*4.*ss(7.,15.,abs(p.y+26.));
  var lo=1.7+(n-.5)*2.4+hills*(3.+22.*f2(p*.03+7.,3))+6.*ss(34.,90.,p.y)*n;
  lo=max(lo,.75);
  let hh=34.6+(n-.5)*3.+hills*(1.+14.*f2(p*.03+3.,3));
  var h=mix(lo,hh,ss(xe-3.4,xe+1.8,p.x));
  let e=length((p-vec2f(-88.,-12.))/vec2f(31.,29.))+.09*(n-.5);
  h-=13.5*ss(1.,.35,e);
  let r=riv(p);
  h=min(h,mix(r.y-r.w,h+.2,ss(-1.8,8.5,r.x)));
  let m=ss(165.,520.,length(p));
  return h+m*m*(8.+95.*f2(p*.0075+2.,5));
}
fn cps(p:vec3f,a:vec3f,b:vec3f,ra:f32,rb:f32)->f32 { let v=b-a; let t=clamp(dot(p-a,v)/dot(v,v),0.,1.); return length(p-a-v*t)-mix(ra,rb,t); }
fn ell(p:vec3f,r:vec3f)->f32 { let k=length(p/r); return k*(k-1.)/max(length(p/(r*r)),1e-3); }
fn smin(a:f32,b:f32,k:f32)->f32 { let h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
fn cave(p0:vec3f)->f32 {
  let p=p0+(vec3f(vn(p0*.17),vn(p0*.17+40.),vn(p0*.17+80.))-.5)*3.4;
  var d=ell(p-vec3f(72.,5.,-6.),vec3f(24.,12.5,19.));
  d=smin(d,cps(p,vec3f(27.,11.,-3.),vec3f(36.,9.5,-3.),6.4,4.6),3.);
  d=smin(d,cps(p,vec3f(36.,9.5,-3.),vec3f(46.,8.,-1.),4.4,4.2),3.);
  d=smin(d,cps(p,vec3f(46.,8.,-1.),vec3f(57.,6.,-4.),4.2,5.),3.);
  d=smin(d,cps(p,vec3f(58.,-.5,2.),vec3f(45.,-1.,10.),3.6,3.2),3.);
  d=smin(d,cps(p,vec3f(45.,-1.,10.),vec3f(30.,-.2,17.),3.2,3.8),3.);
  d=smin(d,cps(p,vec3f(82.,-4.,-6.),vec3f(91.,-16.,-3.),4.2,3.4),3.);
  d=smin(d,cps(p,vec3f(91.,-16.,-3.),vec3f(102.,-19.,-5.),3.4,4.),3.);
  d=smin(d,ell(p-vec3f(109.,-20.,-5.),vec3f(17.,8.5,15.)),4.);
  d=smin(d,cps(p,vec3f(88.,11.,-3.),vec3f(104.,16.,-1.),3.,2.6),2.);
  d=smin(d,cps(p,vec3f(104.,16.,-1.),vec3f(124.,14.,1.),2.6,3.4),2.);
  d=min(d,cps(p,vec3f(-44.,-33.,-2.),vec3f(-10.,-29.,-.5),1.6,2.4));
  d=min(d,cps(p,vec3f(0.,-27.,-1.),vec3f(14.,-22.,-1.),2.6,1.7));
  d=smin(d,cps(p,vec3f(46.,-14.,-1.5),vec3f(58.,-9.,-1.),1.5,2.),2.);
  d+=(fb(p0*.33,4)-.5)*2.6;
  let sh=length((p0.xz-vec2f(74.,-6.))*vec2f(1.,1.05))-mix(7.,10.5,ss(13.,36.,p0.y))+(vn(p0*.4)-.5)*1.8;
  return smin(d,max(sh,10.-p0.y),2.5);
}
fn dens(p:vec3f,h:f32,g:vec2f)->f32 {
  let gl=length(g); let st=clamp(gl-.7,0.,1.);
  var d=(p.y-h)/sqrt(1.+gl*gl*.8);
  let f=fb(p*.28,4);
  d+=st*ss(1.2,3.5,h-p.y)*((f-.5)*2.2+.4*sin(p.y*1.5+f*5.))+(f-.5)*.35;
  let c=-cave(p); let k=.9; let m=max(k-abs(d-c),0.)/k;
  return max(d,c)+m*m*k*.25;
}
`;

// Bake: terrain columns, the signed distance, the noise texture, and the light
export const BAKE_COL = NOISE + GEO + /* wgsl */`
struct B { o:vec4f, n:vec4u }
@group(0) @binding(0) var<uniform> b:B;
@group(0) @binding(1) var<storage,read_write> col:array<vec4f>;
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u) {
  if(id.x>=b.n.x||id.y>=b.n.z){return;}
  let p=b.o.xz+vec2f(id.xy)*b.o.w; let h=terr(p);
  let g=vec2f(terr(p+vec2f(.6,0.))-terr(p-vec2f(.6,0.)),terr(p+vec2f(0.,.6))-terr(p-vec2f(0.,.6)))/1.2;
  let m=min(riv(p).x,length(p-vec2f(74.,-6.))-13.);
  col[id.x+id.y*b.n.x]=vec4f(h,m,g);
}`;
export const BAKE_SDF = NOISE + GEO + /* wgsl */`
struct B { o:vec4f, n:vec4u }
@group(0) @binding(0) var<uniform> b:B;
@group(0) @binding(1) var<storage,read> col:array<vec4f>;
@group(0) @binding(2) var<storage,read_write> o:array<u32>;
fn at(x:u32,y:u32,z:u32)->f32 { let c=col[x+z*b.n.x]; return clamp(dens(b.o.xyz+vec3f(vec3u(x,y,z))*b.o.w,c.x,c.zw),-24.,24.); }
@compute @workgroup_size(4,4,4) fn main(@builtin(global_invocation_id) id:vec3u) {
  let x=id.x*2u; if(x>=b.n.x||id.y>=b.n.y||id.z>=b.n.z){return;}
  o[(x+b.n.x*(id.y+b.n.y*id.z))/2u]=pack2x16float(vec2f(at(x,id.y,id.z),at(x+1u,id.y,id.z)));
}`;
export const BAKE_NOISE = /* wgsl */`
@group(0) @binding(0) var o:texture_storage_3d<rgba8unorm,write>;
fn h3(p:vec3i,m:i32,s:u32)->vec3f { let q=vec3u(((p%m)+m)%m); var n=(q.x*1597334677u)^(q.y*3812015801u)^(q.z*2798796415u)^(s*2654435761u);
  var v=vec3f(0.); for(var i=0;i<3;i++){ n=(n^(n>>15u))*2246822519u; n=(n^(n>>13u))*3266489917u; n^=n>>16u; v[i]=f32(n)*2.3283064e-10; } return v; }
fn gr(p:vec3f,m:i32,s:u32)->f32 { let i=vec3i(floor(p)); let f=fract(p); let w=f*f*f*(f*(f*6.-15.)+10.); var r=0.;
  for(var k=0;k<8;k++){ let c=vec3i(k&1,(k>>1)&1,k>>2); let g=h3(i+c,m,s)*2.-1.; let cf=vec3f(c); let t=mix(1.-w,w,cf); r+=dot(g,f-cf)*t.x*t.y*t.z; } return r; }
fn wo(p:vec3f,m:i32)->f32 { let i=vec3i(floor(p)); let f=fract(p); var d=9.;
  for(var k=0;k<27;k++){ let c=vec3i(k%3,(k/3)%3,k/9)-1; d=min(d,length(vec3f(c)+h3(i+c,m,5u)-f)); } return d; }
@compute @workgroup_size(4,4,4) fn main(@builtin(global_invocation_id) id:vec3u) {
  let p=vec3f(id)/64.;
  let a=gr(p*4.,4,1u)+.5*gr(p*8.,8,2u)+.25*gr(p*16.,16,3u);
  let b=gr(p*4.,4,7u)+.5*gr(p*8.,8,8u)+.25*gr(p*16.,16,9u);
  let c=gr(p*10.,10,4u)+.6*gr(p*20.,20,6u);
  textureStore(o,id,vec4f(clamp(a*.62+.5,0.,1.),clamp(b*.62+.5,0.,1.),clamp(c*.7+.5,0.,1.),clamp(wo(p*8.,8),0.,1.)));
}`;
export const BAKE_LIGHT = /* wgsl */`
struct L { o:vec4f, s:vec4f, sun:vec4f, z:vec4u }
@group(0) @binding(0) var<uniform> l:L;
@group(0) @binding(1) var t:texture_3d<f32>;
@group(0) @binding(2) var smp:sampler;
@group(0) @binding(3) var o:texture_storage_3d<rgba8unorm,write>;
fn sd(p:vec3f)->f32 { let q=(p-l.o.xyz)/l.s.xyz; if(q.y>1.||any(q.xz<vec2f(0.))||any(q.xz>vec2f(1.))){return 9.;} return textureSampleLevel(t,smp,q,0.).r; }
fn ray(p:vec3f,d:vec3f,k:f32,m:f32)->f32 { var s=l.o.w*1.2; var r=1.;
  for(var i=0;i<44;i++){ let q=p+d*s; let e=sd(q); r=min(r,k*e/s+.35); if(r<.02||s>m){break;} s+=clamp(e*.8,l.o.w*.7,7.); }
  return clamp((r-.02)/.98,0.,1.); }
@compute @workgroup_size(4,4,4) fn main(@builtin(global_invocation_id) id0:vec3u) {
  let id=id0+vec3u(0u,0u,l.z.x); let dm=textureDimensions(o); if(any(id>=dm)){return;}
  var p=l.o.xyz+(vec3f(id)+.5)/vec3f(dm)*l.s.xyz; let e=l.o.w;
  let d=sd(p);
  if(d<e) { let g=vec3f(sd(p+vec3f(e,0.,0.))-sd(p-vec3f(e,0.,0.)),sd(p+vec3f(0.,e,0.))-sd(p-vec3f(0.,e,0.)),sd(p+vec3f(0.,0.,e))-sd(p-vec3f(0.,0.,e)));
    if(d<-e*5.){ textureStore(o,id,vec4f(0.)); return; } p+=normalize(g+1e-5)*(e-d); }
  let sun=ray(p,l.sun.xyz,9.,150.);
  var sky=0.; for(var i=0;i<14;i++){ let y=(f32(i)+.5)/14.; let a=f32(i)*2.39996; let r=sqrt(1.-y*y); sky+=ray(p,vec3f(cos(a)*r,y,sin(a)*r),5.,70.); }
  var zen=0.; for(var i=0;i<5;i++){ let a=f32(i)*1.2566; zen+=ray(p,normalize(vec3f(cos(a)*.1,1.,sin(a)*.1)),12.,70.); }
  textureStore(o,id,vec4f(sun,sky/14.,zen/5.,1.));
}`;

// Shared by everything drawn
export const COMMON = NOISE + /* wgsl */`
struct U { vp:mat4x4f, eye:vec4f, right:vec4f, up:vec4f, fwd:vec4f, sun:vec4f, res:vec4f, wat:vec4f, cut:vec4f, env:vec4f, vo:vec4f, vs:vec4f, x:vec4f, cab:array<vec4f,4> }
@group(0) @binding(0) var<uniform> u:U;
@group(0) @binding(1) var smp:sampler;
@group(0) @binding(2) var sdfT:texture_3d<f32>;
@group(0) @binding(3) var litT:texture_3d<f32>;
@group(0) @binding(4) var noiT:texture_3d<f32>;
@group(0) @binding(5) var rep:sampler;
@group(0) @binding(6) var hgtT:texture_2d<f32>;
const SUNC=vec3f(3.9,2.75,1.6);
const WSIG=vec3f(.105,.036,.027);
fn noi(p:vec3f)->vec4f { return textureSampleLevel(noiT,rep,p,0.); }
fn vq(p:vec3f)->vec3f { return (p-u.vo.xyz+.5*u.vo.w)/u.vs.xyz; }
fn inV(p:vec3f)->bool { let q=vq(p); return all(q>vec3f(.004))&&all(q<vec3f(.996)); }
fn sdf(p:vec3f)->f32 { return textureSampleLevel(sdfT,smp,vq(p),0.).r; }
fn rf(p:vec2f)->f32 { return ss(34.,92.,p.x-.22*p.y)*u.env.x; }
fn lit(p:vec3f)->vec4f {
  var l=vec4f(1.); let q=vq(p);
  if(p.z<=u.cut.x&&q.y<1.&&all(q.xz>vec2f(0.))&&all(q.xz<vec2f(1.))){ l=textureSampleLevel(litT,smp,q,0.); }
  let r=rf(p.xz); l.r*=1.-.72*r; l.g*=1.-.3*r; return l;
}
fn hcol(p:vec2f)->vec4f { // terrain column: height, distance from streams, slope
  let q=clamp((p-u.vo.xz)/u.vo.w,vec2f(0.),vec2f(u.x.xy)-1.01); let i=vec2i(floor(q)); let f=fract(q);
  return mix(mix(textureLoad(hgtT,i,0),textureLoad(hgtT,i+vec2i(1,0),0),f.x),mix(textureLoad(hgtT,i+vec2i(0,1),0),textureLoad(hgtT,i+vec2i(1,1),0),f.x),f.y);
}
// The water table: seasons and the slider move it, it rises under the plateau, and the pump draws a cone into it
fn WT(p:vec2f)->f32 { let d=p-vec2f(-29.,0.); return u.wat.x+u.wat.y*ss(10.,60.,p.x)-u.wat.z*log(1.+900./(dot(d,d)+.8))*ss(26.,6.,p.x); }
fn inW(p:vec3f)->bool { return p.y<WT(p.xz)&&p.z<u.cut.x&&inV(p); }
fn clayT(x:f32)->f32 { return ss(22.,-4.,x)*5.; }
fn limeY(p:vec2f)->f32 { return mix(-21.,44.,ss(6.,24.,p.x))+1.2*sin(p.x*.07+p.y*.02)+.8*sin(p.x*.031-p.y*.04+2.); }
fn bedY(p:vec2f)->f32 { return -40.+3.*sin(p.x*.028+1.)+2.*sin(p.x*.07-p.y*.03); }
// Layers: 0 soil, 1 sand and gravel, 2 clay, 3 limestone, 4 bedrock
fn layer(p:vec3f,h:f32)->i32 {
  let ly=limeY(p.xz); if(p.y<bedY(p.xz)){return 4;}
  if(h-p.y<1.4+.8*sin(p.x*.4)*sin(p.x*.13+1.)){return 0;}
  if(p.y<ly){return 3;} if(p.y<ly+clayT(p.x)){return 2;} return 1;
}
fn pore(k:i32)->f32 { return array<f32,5>(.75,1.,.14,.6,.05)[k]; }
fn bow(rd:vec3f)->vec3f {
  let a=degrees(acos(clamp(dot(rd,-u.sun.xyz),-1.,1.)));
  let q=(vec3f(a)-vec3f(42.3,41.25,40.1))/vec3f(.72,.72,.8); let s=(vec3f(a)-vec3f(50.4,51.6,53.))/1.05;
  return exp(-q*q)*vec3f(1.,.82,1.05)+.3*exp(-s*s)*vec3f(1.,.82,1.05)+.13*ss(42.,35.,a)-.055*ss(42.6,43.6,a)*ss(51.,49.5,a);
}
fn sky(rd0:vec3f,eye:vec3f)->vec3f {
  var rd=rd0; let y=max(rd.y,0.); let sd=max(dot(rd,u.sun.xyz),0.);
  var c=mix(vec3f(.78,.68,.6),vec3f(.12,.27,.55),pow(y,.48));
  c=mix(c,vec3f(1.35,.82,.45),pow(sd,5.)*.55*exp(-y*2.4));
  c+=vec3f(1.,.72,.42)*(pow(sd,90.)*.8+pow(sd,1500.)*9.);
  if(rd.y>.005) {
    let t=(150.-eye.y)/rd.y; let h=eye.xz+rd.xz*t; let w=u.eye.w*.6;
    let st=ss(20.,170.,h.x-.22*h.y+20.)*u.env.x;
    let q=vec3f(h.x+w*3.,u.eye.w*.5,h.y)*.0017;
    let n=noi(q).r*.6+noi(q*2.7).g*.28+noi(q*7.1).b*.16;
    let cov=ss(.54-.28*st,.78-.3*st,n)*exp(-t*.0007);
    let th=ss(.45,.95,n+.15*st);
    var cc=mix(vec3f(1.5,1.2,.95),vec3f(.52,.5,.56),th)+vec3f(1.6,.9,.45)*pow(sd,8.)*(1.-th);
    cc=mix(cc,mix(vec3f(.36,.4,.47),vec3f(.17,.2,.26),th),st);
    c=mix(c,cc,cov*.95);
    c=mix(c,vec3f(.3,.34,.4),st*.45);
  } else { c=mix(c,vec3f(.52,.5,.47),ss(0.,-.25,rd.y)); }
  let east=ss(-.1,.9,rd.x)*ss(.35,0.,abs(rd.y))*u.env.x; return mix(c,vec3f(.4,.43,.48),east*.6);
}
fn caus(p:vec3f)->f32 { let t=u.eye.w; let a=noi(vec3f(p.xz*.055+t*.012,t*.02)).r; let b=noi(vec3f(p.zx*.071-t*.014,t*.023+.5)).g; return pow(1.-min(abs(a-b)*3.4,1.),5.); }
fn shade(alb0:vec3f,n:vec3f,p:vec3f,spec:f32,ao:f32)->vec3f {
  let l=lit(p+n*u.vo.w*1.2); let w=WT(p.xz); let v=u.eye.xyz-p; let d2=dot(v,v); let vd=v/sqrt(d2+1e-4);
  var alb=alb0; let dark=1.-ss(.0,.4,l.g); let under=inW(p); let band=p.y-w;
  if(p.z<u.cut.x&&p.y>w-.2&&inV(p)){ alb*=mix(.55,1.,ss(.0,1.1,band+.25*noi(p*.21).r)); }
  var sc=1.; if(under){ sc=.4+1.15*caus(p); }
  var c=SUNC*max(dot(n,u.sun.xyz),0.)*l.r*sc;
  let ga=vec3f(.2,.17,.12);
  c+=mix(ga,vec3f(.55,.68,.95),n.y*.5+.5)*l.g*mix(1.,l.g,.6)*.95*mix(1.,sc,.5)+vec3f(.6,.72,.9)*l.b*(1.-l.r)*max(n.y,0.)*.8*sc;
  c+=ga*SUNC*.14*l.r*max(dot(n,normalize(vec3f(-u.sun.x,.2,-u.sun.z)))*.5+.5,0.);
  c+=vec3f(.034,.04,.052)*(1.+.5*n.y)+vec3f(.12,.14,.17)*ss(0.,.12,l.g)*dark;
  c+=vec3f(1.,.8,.56)*3.4*u.cut.z*dark*max(dot(n,vd)*.75+.25,0.)/(1.+d2*.011);
  c+=vec3f(.8,.82,.86)*u.cut.y*dark*(max(n.z,0.)*.75+.22)*exp((p.z-u.cut.x)*.05);
  let glow=exp(-abs(band)*.5)*dark; c+=vec3f(.03,.3,.38)*glow*(.55+1.6*caus(p+vec3f(0.,0.,3.)));
  if(under){ c+=vec3f(.02,.16,.2)*dark*(.4+1.3*caus(p)); }
  c*=ao;
  let hv=normalize(u.sun.xyz+vd); let sp=pow(max(dot(n,hv),0.),mix(12.,90.,spec))*spec*l.r;
  let sp2=pow(max(dot(n,vd),0.),24.)*spec*u.cut.z*dark*1.4/(1.+d2*.02);
  return alb*c+vec3f(1.5,1.1,.75)*sp+vec3f(1.,.85,.6)*sp2;
}
fn ray(uv:vec2f)->vec3f { let n=vec2f(uv.x*2.-1.,1.-uv.y*2.); return u.fwd.xyz+u.right.xyz*n.x*u.right.w+u.up.xyz*n.y*u.up.w; }
fn proj(p:vec3f)->vec4f { return u.vp*vec4f(p,1.); }
fn ign(p:vec2f)->f32 { return fract(52.9829189*fract(dot(p,vec2f(.06711056,.00583715)))); }
fn r1(i:u32)->f32 { var n=i*747796405u+2891336453u; n=((n>>((n>>28u)+4u))^n)*277803737u; n=(n>>22u)^n; return f32(n)*2.3283064e-10; }
`;

// ---- Solid things
export const GROUND = /* wgsl */`
struct V { @builtin(position) c:vec4f, @location(0) p:vec3f, @location(1) n:vec3f, @location(2) h:f32 }
@vertex fn vs(@location(0) p:vec3f)->V {
  let e=u.vo.w*.8; let k=vec2f(1.,-1.);
  let n=normalize(k.xyy*sdf(p+k.xyy*e)+k.yyx*sdf(p+k.yyx*e)+k.yxy*sdf(p+k.yxy*e)+k.xxx*sdf(p+k.xxx*e)+1e-5);
  var o:V; o.c=proj(p); o.p=p; o.n=n; o.h=hcol(p.xz).x; return o;
}
@vertex fn vr(@location(0) g:vec2f)->V { // beyond the baked volume: the same terrain, coarser
  var o:V; let p=g; let e=2.; let h=terr(p);
  o.n=normalize(vec3f(terr(p-vec2f(e,0.))-terr(p+vec2f(e,0.)),2.*e,terr(p-vec2f(0.,e))-terr(p+vec2f(0.,e))));
  o.p=vec3f(p.x,h-.25,p.y); o.c=proj(o.p); o.h=h; return o;
}
fn rock(p:vec3f,n0:vec3f,h:f32,far:bool)->vec4f {
  let dist=length(u.eye.xyz-p); var k=layer(p,h); if(k==0&&n0.y<.6&&p.y<limeY(p.xz)){k=3;} var n=normalize(n0);
  let a=noi(p*.061); let b=noi(p*.19); let fd=ss(90.,10.,dist); let d=noi(p*.83);
  n=normalize(n+(a.rgb-.5)*.5+(b.rgb-.5)*.9+(d.rgb-.5)*1.1*fd);
  var c:vec3f; var sp=.12; let up0=n0.y;
  if(k==0){ c=mix(vec3f(.17,.105,.06),vec3f(.3,.2,.12),b.r); }
  else if(k==1){ c=mix(vec3f(.5,.37,.2),vec3f(.72,.58,.36),b.g)*(.75+.5*noi(vec3f(p.x*.02,p.y*.5,p.z*.02)).r); }
  else if(k==2){ c=mix(vec3f(.42,.27,.21),vec3f(.52,.4,.34),noi(vec3f(p.x*.03,p.y*.6,p.z*.03)).r); }
  else if(k==3){ let bed=noi(vec3f(p.x*.008,p.y*.16,p.z*.008)+a.r*.06).r; let run=noi(vec3f(p.x*.07,p.y*.009,p.z*.07)).g;
    c=mix(vec3f(.19,.18,.165),vec3f(.4,.375,.335),ss(.3,.7,bed))*(.45+1.1*b.b); c=mix(c,vec3f(.31,.21,.13),ss(.5,.8,run)*.6); c=mix(c,vec3f(.17,.16,.15),ss(.5,.3,run)*.55*ss(.3,-.1,up0)); c*=mix(1.,.5+.75*d.r,fd)*.84; c*=mix(1.,.62+.76*noi(p*2.3).b,ss(45.,6.,dist)); c*=mix(.5,1.,ss(3.,10.,abs(p.z+26.2)+b.r*3.)); sp=.25; }
  else { c=mix(vec3f(.15,.15,.19),vec3f(.31,.3,.33),b.r); sp=.25; }
  let l=lit(p+n*1.2); let up=n0.y; let w=WT(p.xz);
  if(l.g>.12&&h-p.y<2.6) { // grass and moss where the sky reaches
    let gr=ss(.55,.8,up+(a.r-.5)*.5)*ss(.12,.4,l.g);
    let g1=mix(vec3f(.065,.105,.028),vec3f(.17,.18,.055),noi(p*vec3f(.012,.012,.012)).r+(b.g-.5)*.6);
    c=mix(c,mix(g1,vec3f(.07,.16,.05),rf(p.xz)*.6),gr);
    let forest=ss(.46,.6,noi(vec3f(p.xz*.0031,.3)).g)*ss(120.,200.,length(p.xz)); c=mix(c,vec3f(.045,.085,.04)*(.6+.9*b.r),forest*gr);
  } else if(k==3&&l.g>.05) { c=mix(c,vec3f(.1,.17,.06),ss(.5,.7,a.r+up*.22-.06)*ss(.05,.3,l.g)*.65); }
  if(!far){ let m=hcol(p.xz).y; let bank=ss(2.4,.2,m+(b.r-.5)*1.8)*ss(3.,1.,h-p.y); c=mix(c,mix(vec3f(.3,.26,.2),vec3f(.55,.5,.42),d.b)*(.7+.6*noi(p*.45).a),bank*ss(.3,.6,up)); }
  let lake=ss(1.1,-.7,p.y-max(w,-2.6))*ss(-40.,-52.,p.x); c=mix(c,mix(vec3f(.42,.36,.24),vec3f(.6,.53,.38),b.r),lake*.85);
  let wet=max(rf(p.xz)*l.b,ss(.25,.0,l.g)*.5); c*=mix(1.,.62,wet); sp=max(sp*mix(1.,2.,wet),wet*.5);
  let ao=.62+.38*ss(.3,.62,b.r*.5+a.r*.5);
  if(!far){ for(var i=0u;i<4u;i++){ // beside a cabin and in its shadow (assets.js)
    let cb=u.cab[i]; if(cb.y<-900.||abs(p.y-cb.y)>9.||dot(p.xz-cb.xz,p.xz-cb.xz)>900.){continue;} let cc=cos(cb.w); let cs=sin(cb.w); let q=p-cb.xyz; let lp=vec3f(q.x*cc-q.z*cs,q.y,q.x*cs+q.z*cc);
    let e=vec2f(abs(lp.x)-3.1,abs(lp.z-.9)-3.4); let dd=length(max(e,vec2f(0.)))+min(max(e.x,e.y),0.); c*=mix(.42,1.,ss(-.6,1.7,dd+(b.r-.5)*.5));
    let sr=vec3f(u.sun.x*cc-u.sun.z*cs,u.sun.y,u.sun.x*cs+u.sun.z*cc); var sh=0.;
    for(var j=0u;j<2u;j++){ let hb=select(vec3f(3.7,1.6,3.1),vec3f(3.7,1.2,1.3),j==1u); let o2=lp-vec3f(0.,select(1.4,3.6,j==1u),select(.2,0.,j==1u)); let ta=(-hb-o2)/sr; let tb=(hb-o2)/sr; let mn=min(ta,tb); let mx=max(ta,tb); let t1=min(mx.x,min(mx.y,mx.z))-max(max(mn.x,max(mn.y,mn.z)),0.); sh=max(sh,ss(0.,.7,t1)); }
    c*=1.-.6*sh*l.r; sp*=1.-sh;
  } }
  var o=shade(c,n,p,sp,ao);
  if(k==3&&l.g<.3){ let s=noi(p*1.7).b*noi(p*2.3+u.eye.xyz*.01).g; o+=vec3f(.7,.9,1.)*ss(.5,.62,s)*.5*u.cut.z; } // mineral sparkle
  return vec4f(o,1.);
}
@fragment fn fs(v:V)->@location(0) vec4f { if(v.p.z>u.cut.x){discard;} return rock(v.p,v.n,v.h,false); }
@fragment fn fr(v:V)->@location(0) vec4f {
  if(v.p.z>u.cut.x){discard;} let lo=u.vo.xz+2.; let hi2=u.vo.xz+u.vs.xz-2.5; if(all(v.p.xz>lo)&&all(v.p.xz<hi2)){discard;} return rock(v.p,v.n,v.h,true); }
`;
export const GROUND_GEO = GEO;

// The cutaway's face: layers, pores and the glowing water table
export const CAP = /* wgsl */`
struct V { @builtin(position) c:vec4f, @location(0) p:vec3f }
@vertex fn vs(@builtin(vertex_index) i:u32)->V { let q=vec2f(f32(i&1u),f32(i>>1u)); var o:V; o.p=vec3f(mix(-420.,420.,q.x),mix(-800.,70.,q.y),u.cut.x); o.c=proj(o.p); return o; }
fn ce(p:vec2f,s:f32)->vec3f { // Worley: nearest, edge, id
  let i=floor(p); let f=fract(p); var a=9.; var b=9.; var id=0.;
  for(var y=-1;y<=1;y++){ for(var x=-1;x<=1;x++){ let g=vec2f(f32(x),f32(y)); let c=vec3i(vec3f(i+g,s)); let o=vec2f(hi(c),hi(c+vec3i(0,0,77))); let d=length(g+o-f);
    if(d<a){b=a;a=d;id=o.x;}else if(d<b){b=d;} } } return vec3f(a,b-a,id);
}
@fragment fn fs(v:V)->@location(0) vec4f {
  let p=v.p; let x=p.xy; var h:f32; var s:f32;
  if(inV(p)){ h=hcol(p.xz).x; s=sdf(p); } else { h=terr(p.xz); s=p.y-h; }
  if(s>.1||u.cut.y<.01){discard;}
  let k=layer(p,h); let px=fwidth(x.x)+fwidth(x.y); let near=ss(.34,.06,px);
  let w=WT(p.xz)+.05*sin(p.x*1.3+u.eye.w*1.2)+.04*sin(p.x*.53-u.eye.w*.8); let sat=ss(.12,-.25,p.y-w); let t=u.eye.w;
  var c:vec3f; var vo=.0; let a=noi(vec3f(x*.03,.2)); let b=noi(vec3f(x*.13,.7));
  if(k==0){ c=mix(vec3f(.12,.07,.04),vec3f(.24,.155,.09),b.r); let e=ce(x*2.2,1.); c=mix(c,vec3f(.33,.26,.19),ss(.28,.16,e.x)*step(.75,e.z)*near);
    vo=.5*b.g+.25; }
  else if(k==1){ let bed=noi(vec3f(x.x*.006,x.y*.11,.4)).r; let gv=ss(.5,.62,bed); let sc=mix(2.6,1.15,gv); let e=ce(x*sc+vec2f(x.y*.15,0.),2.+gv);
    let peb=ss(.5,.34,e.x); let cs=mix(vec3f(.58,.44,.25),vec3f(.79,.66,.43),e.z)*mix(1.,.8+.3*e.z,gv); c=mix(mix(vec3f(.5,.37,.2),vec3f(.66,.53,.33),a.r)*.8,cs,peb*mix(.35,.9,near))*(.82+.36*bed);
    vo=mix(.62,1.-peb*.8,near); }
  else if(k==2){ let lam=noi(vec3f(x.x*.012,x.y*.9+a.r*.5,.1)).r; c=mix(vec3f(.36,.24,.21),vec3f(.5,.37,.33),lam); c=mix(c,vec3f(.3,.33,.36),ss(.5,.64,noi(vec3f(x.x*.01,x.y*.2,.6)).g)*.5); vo=.35; }
  else if(k==3){ let row=floor(x.y/2.6+.35*sin(x.x*.05)); let ry=fract(x.y/2.6+.35*sin(x.x*.05)); let rx=fract(x.x/5.+hi(vec3i(i32(row),3,1))+.12*(b.r-.5));
    let j=min(min(ry,1.-ry)*2.6,min(rx,1.-rx)*5.)+(b.g-.5)*.5; let e=ce(x*.23+(a.rg-.5)*1.2,5.); let cr=e.y*4.3;
    let jl=ss(.22,.04,j)*.8; let cl=ss(.34,.05,cr)*.9; vo=max(max(jl,cl),.08+.2*b.b);
    c=mix(vec3f(.56,.52,.43),vec3f(.78,.74,.65),hi(vec3i(i32(row),i32(floor(x.x/5.+hi(vec3i(i32(row),3,1)))),2))*.6+a.r*.4)*(.8+.3*b.b); c*=1.-.5*max(jl,cl);
    c=mix(c,vec3f(.6,.42,.26),ss(.56,.72,a.g)*.35); }
  else { let vn1=abs(fract((x.x+x.y*.7)*.045+a.r*.8)-.5); c=mix(vec3f(.12,.12,.155),vec3f(.24,.235,.265),b.r*.6+a.r*.4); c=mix(c,vec3f(.46,.4,.42),ss(.03,.008,vn1)*.5); c*=.8+.4*noi(vec3f(x*.9,.1)).b; vo=.15; }
  // roots
  let dp=h-p.y; if(dp<7.&&dp>0.&&p.x<30.&&p.z>-2.) { let cell=floor(p.x/4.2); let r0=hi(vec3i(i32(cell),8,8)); let len=2.+4.5*r0;
    for(var q=0;q<3;q++){ let fq=f32(q); let cx=(cell+.3+.4*r0)*4.2+(fq-1.)*dp*.22*(.5+r0)+.3*sin(dp*1.7+fq*2.+cell)+.12*sin(dp*4.1+fq); let th=.11*(1.-dp/len); c=mix(c,vec3f(.4,.28,.17),ss(th,th*.3,abs(p.x-cx))*step(dp,len)*step(.35,r0)); } }
  var conf=0.; if(k>=3&&p.x<20.){ conf=ss(24.,14.,p.x); } // the aquifer confined under the clay stays full
  let wetn=max(sat,conf*.75); let po=pore(k);
  let flow=.75+.5*noi(vec3f(x.x*.05+t*.016,x.y*.05,t*.01)).r;
  let blue=mix(vec3f(.03,.2,.36),vec3f(.1,.62,.85),vo*flow);
  let deep=exp(-max(w-p.y,0.)*.02);
  var o=c*.95*(.75+.25*ss(-60.,30.,p.y));
  let lm=f32(k>=3); o=mix(o,o*vec3f(.3,.52,.68),wetn*(.35+.65*po)*(1.-.45*lm));
  o+=blue*wetn*po*mix(.22+.75*vo,1.25*vo*vo,lm)*(.55+.45*deep);
  // capillary fringe and the line
  o*=mix(1.,.78,exp(-max(p.y-w,0.)*.9)*(1.-sat)*po);
  let dl=abs(p.y-w); let vis=mix(.25,1.,po)*(1.-conf*step(2.5,f32(k)));
  let lw=max(px*1.1,.1); o+=(vec3f(.5,1.,1.1)*1.5*ss(lw*1.6,lw*.4,dl)+vec3f(.06,.5,.7)*exp(-dl*1.1)*.55)*vis;
  // rim of caves and of the ground surface
  let rim=ss(-1.4,-.1,s); o*=1.-.45*rim;
  // the wells' pipes
  let wx=p.x+29.; if(abs(wx)<.5&&p.y>-15.5&&p.y<h){ let wl=WT(vec2f(-29.,0.)); let inw=step(p.y,wl); let scr=step(p.y,-9.)*step(.5,fract(p.y*1.2)); o=mix(vec3f(.05,.06,.07),vec3f(.12,.75,.95),inw); o=mix(o,vec3f(.5,.52,.55),ss(.28,.36,abs(wx))*(1.-scr*.75)); }
  let ax=p.x+57.; if(abs(ax)<.45&&p.y>-27.&&p.y<h+.2){ let sh=.7+.5*noi(vec3f(0.,p.y*.08-t*.35,0.)).r; o=mix(vec3f(.14,.8,1.)*sh,vec3f(.5,.52,.55),ss(.24,.32,abs(ax))); }
  return vec4f(o*u.x.z,1.);
}`;
export const SKY = /* wgsl */`
struct V { @builtin(position) c:vec4f, @location(0) uv:vec2f }
@vertex fn vs(@builtin(vertex_index) i:u32)->V { let q=vec2f(f32((i<<1u)&2u),f32(i&2u)); var o:V; o.c=vec4f(q*2.-1.,0.,1.); o.uv=vec2f(q.x,1.-q.y); return o; }
@fragment fn fs(v:V)->@location(0) vec4f { return vec4f(sky(normalize(ray(v.uv)),u.eye.xyz),1.); }
`;

export const PLANTS = /* wgsl */`
struct V { @builtin(position) c:vec4f, @location(0) p:vec3f, @location(1) n:vec3f, @location(2) uv:vec3f, @location(3) col:vec3f }
@vertex fn vs(@location(0) p:vec3f,@location(1) n:vec3f,@location(2) uv:vec3f,@location(3) a:vec4f,@location(4) b:vec4f)->V {
  let cs=cos(b.x); let sn=sin(b.x); var q=p*a.w; q=vec3f(q.x*cs+q.z*sn,q.y,q.z*cs-q.x*sn);
  let wd=sin(u.eye.w*1.3+a.x*.3+q.y*.4)*.05+sin(u.eye.w*3.1+a.z+p.x*3.+p.y*2.)*.025; q+=vec3f(wd,0.,wd*.6)*q.y*.35*(1.+rf(a.xz));
  var o:V; o.p=a.xyz+q; o.c=proj(o.p); o.n=vec3f(n.x*cs+n.z*sn,n.y,n.z*cs-n.x*sn); o.uv=uv;
  o.col=mix(mix(vec3f(.05,.1,.028),vec3f(.12,.15,.04),b.y),mix(vec3f(.03,.07,.035),vec3f(.06,.1,.043),b.y),b.z); if(uv.z<0.){o.col=vec3f(.16,.11,.075);} return o;
}
@fragment fn fs(v:V)->@location(0) vec4f {
  if(v.p.z>u.cut.x){discard;}
  var al=1.; var n=normalize(v.n); var c=v.col;
  if(v.uv.z>=0.) { let q=noi(vec3f(v.uv.xy*.36+v.uv.z*3.7,v.uv.z)); let r=length(v.uv.xy); al=clamp((1.02-r-(q.b-.42)*1.9-ss(.4,.62,q.a)*.35)*5.,0.,1.); if(al<.2){discard;} n=normalize(n+(q.rgb-.5)*1.1); c*=.4+1.1*q.g; }
  let l=lit(v.p+n); let vd=normalize(u.eye.xyz-v.p); let back=pow(max(dot(-vd,u.sun.xyz),0.),3.)*l.r;
  var o=shade(c,n,v.p,.08,select(.55+.45*clamp(v.n.y*.5+.6,0.,1.),.8,v.uv.z<0.)); if(v.uv.z>=0.){ o+=c*SUNC*vec3f(.9,1.,.3)*back*.32; }
  return vec4f(o,al);
}
struct G { @builtin(position) c:vec4f, @location(0) p:vec3f, @location(1) n:vec3f, @location(2) k:vec3f }
override GN:u32=230u;
@vertex fn vg(@builtin(vertex_index) vi:u32,@builtin(instance_index) ii:u32)->G {
  let sp=.2; let c0=floor((u.eye.xz+u.fwd.xz*17.)/sp)-f32(GN)*.5; let ce=c0+vec2f(f32(ii%GN),f32(ii/GN)); let c3=vec3i(vec3f(ce,4.));
  let r=vec4f(hi(c3),hi(c3+vec3i(0,0,9)),hi(c3+vec3i(0,0,21)),hi(c3+vec3i(0,0,33))); let xz=(ce+r.xy)*sp; let h=hcol(xz); let dist=length(u.eye.xyz-vec3f(xz.x,h.x,xz.y));
  var o:G; o.c=vec4f(2.,2.,2.,1.);
  let pat=noi(vec3f(xz*.02,.4)).r; let q=vq(vec3f(xz.x,0.,xz.y));
  let keep=ss(1.6,3.2,h.y+r.z)*ss(1.1,.55,length(h.zw))*ss(34.,20.,dist)*step(max(WT(xz),select(-9.,-2.5,xz.x<-46.))+1.3*step(xz.x,-46.),h.x)*ss(.3,.45,pat+.25*r.w);
  if(keep<.05||xz.y>u.cut.x||any(q.xz<vec2f(.01))||any(q.xz>vec2f(.99))){return o;}
  let tall=mix(.2,.62,r.w*r.w)*mix(.7,1.5,ss(.42,.65,pat))*keep; let f=f32(vi/2u)/3.; let side=f32(vi&1u)*2.-1.; let a=r.z*6.283; let dir=vec2f(cos(a),sin(a));
  let wv=noi(vec3f(xz*.025+vec2f(u.eye.w*.05,0.),.2)).r-.45; let bend=(.25+.5*r.x+wv*1.5)*f*f*tall; let wdt=mix(.012,.024,r.y)*(1.-f*.95)*(1.+dist*.07);
  var bs=vec3f(xz.x,h.x-.1,xz.y); if(sdf(vec3f(xz.x,h.x-.9,xz.y))>-.1){return o;}
  o.p=bs+vec3f(dir.x*bend+dir.y*wdt*side,tall*f,dir.y*bend-dir.x*wdt*side); o.c=proj(o.p); o.n=normalize(vec3f(dir.y*side*.5,1.,-dir.x*side*.5)); o.k=vec3f(f,r.w,pat); return o;
}
@fragment fn fg(v:G)->@location(0) vec4f {
  var c=mix(mix(vec3f(.07,.12,.03),vec3f(.2,.22,.065),v.k.z),vec3f(.33,.27,.12),v.k.y*v.k.y*.5)*mix(.45,1.15,v.k.x); if(v.k.y>.965&&v.k.x>.8){ c=mix(vec3f(.9,.75,.2),vec3f(.75,.5,.85),step(.982,v.k.y)); }
  let vd=normalize(u.eye.xyz-v.p); let l=lit(v.p+vec3f(0.,1.,0.)); return vec4f(shade(c,normalize(v.n),v.p,.1,1.)+c*SUNC*pow(max(dot(-vd,u.sun.xyz),0.),3.)*l.r*.5*v.k.x,1.);
}`;

// Stalactites and stalagmites, the wells' machinery, bats and fish
export const THINGS = /* wgsl */`
struct V { @builtin(position) c:vec4f, @location(0) p:vec3f, @location(1) n:vec3f, @location(2) k:vec4f }
@vertex fn vd(@builtin(vertex_index) vi:u32,@location(0) a:vec4f,@location(1) b:vec4f)->V {
  let S=9u; let q=vi/6u; let s=q%S; let r=q/S; let e=array<vec2u,6>(vec2u(0,0),vec2u(1,0),vec2u(0,1),vec2u(0,1),vec2u(1,0),vec2u(1,1))[vi%6u];
  let t=f32(r+e.y)/6.; let an=f32((s+e.x)%S)/f32(S)*6.2832; let fl=ss(.22,0.,t); let pr=pow(1.-t,.8)*(1.+.14*sin(t*17.+b.z*9.)+.16*sin(an*3.+b.z*20.)*(1.-t))+fl*fl*.9;
  let rad=b.x*mix(pr,max(pr,.45),b.w); let bx=sin(b.z*40.)*.06*a.w*t;
  var o:V; let d=vec3f(cos(an),0.,sin(an)); o.p=a.xyz+d*rad+vec3f(bx,b.y*(t*a.w-.35*(1.-t)),0.); o.n=normalize(d+vec3f(0.,b.y*.3,0.)); o.c=proj(o.p); o.k=vec4f(t,b.z,0.,0.); return o;
}
@fragment fn fd(v:V)->@location(0) vec4f {
  if(v.p.z>u.cut.x){discard;} let a=noi(v.p*.31); let c=mix(vec3f(.34,.27,.19),vec3f(.58,.53,.45),a.r*.6+.4*noi(vec3f(v.p.x*.05,v.p.y*.5,v.p.z*.05)).g);
  return vec4f(shade(c,normalize(v.n+(a.rgb-.5)*.9),v.p,.55,mix(.7,1.,v.k.x)),1.);
}
@vertex fn vm(@location(0) p0:vec3f,@location(1) n0:vec3f,@location(2) c:vec4f)->V { // windmill and well heads, c.a 1: the wheel, turning while the pump draws water
  var p=p0; var n=n0; if(c.a>.5){ let a=u.x.w; let o=vec3f(-29.,9.9,-2.); let q=p-o; p=o+vec3f(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a),q.z); n=vec3f(n.x*cos(a)-n.y*sin(a),n.x*sin(a)+n.y*cos(a),n.z); }
  var o:V; o.p=p; o.n=n; o.c=proj(p); o.k=vec4f(c.rgb,0.); return o;
}
@fragment fn fm(v:V,@builtin(front_facing) ff:bool)->@location(0) vec4f { if(v.p.z>u.cut.x){discard;} let n=normalize(v.n)*select(-1.,1.,ff); return vec4f(shade(v.k.rgb*(.8+.4*noi(v.p*.4).r),n,v.p,.3,1.),1.); }
fn path(t0:f32)->vec3f {
  var q=array<vec3f,12>(vec3f(80.,10.,-8.),vec3f(70.,10.,-6.),vec3f(58.,7.,-4.),vec3f(46.,8.,-1.5),vec3f(36.,9.6,-3.),vec3f(26.,12.,-2.),vec3f(14.,17.,2.),vec3f(4.,23.,10.),vec3f(-6.,31.,4.),vec3f(-14.,39.,-8.),vec3f(-34.,48.,-12.),vec3f(-70.,56.,-4.));
  let t=clamp(t0,0.,.9999)*9.; let i=i32(floor(t)); let f=t-floor(t); let a=q[i]; let b=q[i+1]; let c=q[i+2]; let d=q[i+3];
  return .5*(2.*b+(c-a)*f+(2.*a-5.*b+4.*c-d)*f*f+(3.*b-a-3.*c+d)*f*f*f);
}
fn batp(i:u32,t:f32)->vec3f {
  let r=r1(i*5u); let w=fract(t*.032*(.85+.3*r1(i*5u+1u))+pow(r,1.4)); let c=path(w); let o=ss(.42,.75,w);
  let a=t*(.9+r1(i*5u+2u))+r1(i*5u+3u)*6.283+w*9.*o; let rr=mix(.5+1.6*r1(i*5u+4u),2.+9.*r1(i*5u+4u),o);
  return c+vec3f(cos(a)*rr*.6,sin(a*1.3+r*6.)*rr*.45,sin(a)*rr);
}
@vertex fn vb(@builtin(vertex_index) vi:u32,@builtin(instance_index) ii:u32)->V {
  let t=u.eye.w; let p=batp(ii,t); var f=batp(ii,t+.07)-p; f=normalize(f+vec3f(1e-4,0.,0.)); let s=normalize(cross(f,vec3f(0.,1.,0.))); let up=cross(s,f);
  var g=array<vec2f,12>(vec2f(.06,.16),vec2f(.5,.22),vec2f(.44,-.2),vec2f(.06,.16),vec2f(.44,-.2),vec2f(0.,-.3),vec2f(.5,.22),vec2f(1.,-.1),vec2f(.44,-.2),vec2f(.06,.16),vec2f(.1,.34),vec2f(0.,.2));
  let sd=select(-1.,1.,vi<12u); let q=g[vi%12u]; let ph=t*(13.+5.*r1(ii+900u))+r1(ii)*6.28; let sz=.5+.2*r1(ii+77u);
  let y=sin(ph-q.x*1.1)*pow(q.x,1.25)*.62; var o:V; o.p=p+(s*q.x*sd*(1.-.25*abs(sin(ph))*q.x)+f*q.y+up*y)*sz; o.c=proj(o.p); o.n=up; o.k=vec4f(q.x,0.,0.,1.); return o;
}
fn fishp(i:u32,t:f32)->vec4f {
  let r=r1(i*7u); let a0=r1(i*7u+1u)*6.283; let dir=select(-1.,1.,(i&1u)==0u); let sp=.14+.1*r1(i*7u+2u); let a=a0+t*sp*dir; let k=i%3u; // two in three in the lake, the rest in the flooded cavern
  if(k<2u){ let rr=6.+15.*r; return vec4f(-88.+cos(a)*rr*1.1,u.wat.x-1.6-4.5*r1(i*7u+3u)*ss(24.,8.,rr)+.3*sin(t*.7+a0),-12.+sin(a)*rr,0.); }
  let rr=3.+9.*r; return vec4f(109.+cos(a)*rr,min(-20.+4.*(r1(i*7u+3u)-.5),u.wat.x+u.wat.y-1.)+.3*sin(t*.6+a0),-5.+sin(a)*rr*.85,1.);
}
@vertex fn vf(@builtin(vertex_index) vi:u32,@builtin(instance_index) ii:u32)->V {
  let t=u.eye.w; let p=fishp(ii,t); let f=normalize(fishp(ii,t+.1).xyz-p.xyz); let s=normalize(cross(f,vec3f(0.,1.,0.))); let up=cross(s,f);
  let q=vi/6u; let sg=q%5u; let k=q/5u; let e=array<vec2u,6>(vec2u(0,0),vec2u(1,0),vec2u(0,1),vec2u(0,1),vec2u(1,0),vec2u(1,1))[vi%6u];
  var rr=array<vec3f,6>(vec3f(1.,.02,.02),vec3f(.6,.2,.13),vec3f(.1,.27,.16),vec3f(-.45,.12,.07),vec3f(-.7,.05,.03),vec3f(-1.05,.3,.01));
  let x=rr[sg+e.x]; let an=f32(k+e.y)*1.0472; let wv=sin(t*9.+f32(ii)-x.x*2.4)*.16*(1.-x.x)*.6; let sz=mix(.42,.3,p.w)*(.7+.7*r1(ii+300u));
  var o:V; o.p=p.xyz+(f*x.x+up*x.y*sin(an)+s*(x.z*cos(an)+wv))*sz*1.5; o.n=normalize(up*sin(an)+s*cos(an)); o.c=proj(o.p);
  o.k=vec4f(mix(mix(vec3f(.1,.13,.08),vec3f(.4,.38,.3),ss(.3,-.6,sin(an))),vec3f(.5,.4,.38),p.w),2.); return o;
}
@fragment fn fb2(v:V)->@location(0) vec4f {
  if(v.p.z>u.cut.x){discard;}
  if(v.k.w>1.5){ return vec4f(shade(v.k.rgb,normalize(v.n),v.p,.5,1.),1.); }
  let l=lit(v.p); let vd=normalize(u.eye.xyz-v.p); let tr=pow(max(dot(-vd,u.sun.xyz),0.),2.)*l.r; return vec4f(vec3f(.018,.014,.014)*(.4+2.*l.g)+vec3f(.5,.2,.1)*tr*v.k.x*.6+vec3f(.06,.045,.035)*u.cut.z*(1.-l.g),1.);
}`;

// ---- Air and water: half-resolution march, then onto the picture
export const MARCH = /* wgsl */`
@group(1) @binding(0) var dep:texture_depth_multisampled_2d;
struct V { @builtin(position) c:vec4f, @location(0) uv:vec2f }
@vertex fn vs(@builtin(vertex_index) i:u32)->V { let q=vec2f(f32((i<<1u)&2u),f32(i&2u)); var o:V; o.c=vec4f(q*2.-1.,0.,1.); o.uv=vec2f(q.x,1.-q.y); return o; }
struct O { @location(0) s:vec4f, @location(1) t:vec4f }
@fragment fn fs(v:V)->O {
  let z=textureLoad(dep,vec2i(v.uv*u.res.xy),0); let r=ray(v.uv); let rl=length(r); let rd=r/rl;
  let tm=select(900.,u.fwd.w/z*rl,z>1e-5); let tmax=min(tm,300.);
  var S=vec3f(0.); var T=vec3f(1.); var rn=0.; let j=ign(v.c.xy); let mu=dot(rd,u.sun.xyz); let g=.72; let hg=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.08+.06;
  let n=26; var t0=0.;
  for(var i=0;i<n;i++) {
    let t1=tmax*pow(f32(i+1)/f32(n),1.7); let dt=t1-t0; let t=t0+dt*j; t0=t1; let p=u.eye.xyz+rd*t;
    let l=lit(p); let fr=p.z>u.cut.x;
    if(inW(p)&&!fr) {
      let a=exp(-WSIG*dt); let cs=.5+1.3*caus(vec3f(p.x+u.sun.x*p.y*-.4,0.,p.z)); let dk=exp(-max(WT(p.xz)-p.y,0.)*.06);
      let em=SUNC*l.r*hg*cs*vec3f(.3,.65,.7)*.5*dk+vec3f(.04,.2,.29)*l.g*dk*.7+vec3f(.1,.34,.42)*l.b*dk*.5+vec3f(.004,.03,.04);
      S+=T*em*(1.-exp(-vec3f(.05)*dt)); T*=a;
    } else {
      let rr=rf(p.xz); let d0=.0011+.0016*rr; let inv=ss(60.,20.,p.y);
      var d=d0*inv+.0075*exp(-max(p.y-2.,0.)*.22)*(1.-.6*l.g)*step(p.x,40.)*.25+.0045*(1.-ss(.0,.3,l.g));
      let m1=p-vec3f(22.5,2.,-25.5); d+=u.wat.w*.016*exp(-dot(m1*vec3f(1.,.8,1.),m1)*.018); let m2=p-vec3f(77.,3.,-7.); d+=.012*exp(-dot(m2,m2)*.03);
      d*=.6+.8*noi(p*.013+vec3f(u.eye.w*.004,0.,0.)).r; if(fr){ d*=.05; }
      let em=SUNC*l.r*hg*(1.+2.*ss(.5,.0,l.g))+vec3f(.42,.52,.7)*l.g*.35+vec3f(.75,.86,1.)*l.b*(1.-ss(.2,.46,l.g))*1.7+vec3f(.02,.022,.026);
      let a=exp(-d*dt); S+=T*em*(1.-a); T*=a;
      if(!fr){ rn+=rr*l.b*ss(.02,.2,l.r)*dt*dot(T,vec3f(.333))*step(p.y,120.); }
    }
  }
  if(tm>300.&&u.eye.z+rd.z*tm<u.cut.x-.5){ let p=u.eye.xyz+rd*300.; rn+=rf(p.xz)*min(tm-300.,160.)*ss(.5,.0,rd.y); }
  var o:O; o.s=vec4f(S,rn); o.t=vec4f(T,1.); return o;
}`;
export const COMPOSITE = /* wgsl */`
@group(1) @binding(0) var dep:texture_depth_multisampled_2d;
@group(1) @binding(1) var scn:texture_2d<f32>;
@group(1) @binding(2) var sT:texture_2d<f32>;
@group(1) @binding(3) var tT:texture_2d<f32>;
struct V { @builtin(position) c:vec4f, @location(0) uv:vec2f }
@vertex fn vs(@builtin(vertex_index) i:u32)->V { let q=vec2f(f32((i<<1u)&2u),f32(i&2u)); var o:V; o.c=vec4f(q*2.-1.,0.,1.); o.uv=vec2f(q.x,1.-q.y); return o; }
@fragment fn fs(v:V)->@location(0) vec4f {
  let zc=u.fwd.w/max(textureLoad(dep,vec2i(v.c.xy),0),1e-5); var S=vec4f(0.); var T=vec3f(0.); var ws=0.;
  for(var y=-1;y<=1;y++){ for(var x=-1;x<=1;x++){ // depth-aware blur of the jittered march
    let uv=v.uv+vec2f(f32(x),f32(y))*u.res.zw*1.7; let z=u.fwd.w/max(textureLoad(dep,vec2i(clamp(uv,vec2f(0.),vec2f(.999))*u.res.xy),0),1e-5); let w=1./(.03+abs(z-zc)/zc);
    S+=textureSampleLevel(sT,smp,uv,0.)*w; T+=textureSampleLevel(tT,smp,uv,0.).rgb*w; ws+=w; } }
  S/=ws; T/=ws; let rd=normalize(ray(v.uv));
  var c=textureSampleLevel(scn,smp,v.uv,0.).rgb*T+S.rgb;
  let rv=1.-exp(-S.a*.0085); let st=noi(vec3f(atan2(rd.x,rd.z)*9.,rd.y*.7+u.eye.w*.5,.3)).b;
  c=mix(c,vec3f(.4,.44,.5)*(.93+.14*st),rv*.5);
  c+=bow(rd)*rv*vec3f(1.,.86,.72)*.82;
  return vec4f(c,1.);
}`;

// ---- Water surfaces, falls, rain and other see-through things (premultiplied, over a copy of the picture)
export const WATER = /* wgsl */`
@group(1) @binding(0) var dep:texture_depth_multisampled_2d;
@group(1) @binding(1) var scn:texture_2d<f32>;
fn zAt(uv:vec2f)->f32 { return u.fwd.w/max(textureLoad(dep,vec2i(clamp(uv,vec2f(0.),vec2f(.9995))*u.res.xy),0),1e-5); }
fn vz(p:vec3f)->f32 { return dot(p-u.eye.xyz,u.fwd.xyz); }
struct V { @builtin(position) c:vec4f, @location(0) p:vec3f, @location(1) @interpolate(flat) k:u32 }
const Q=array<vec2u,6>(vec2u(0,0),vec2u(1,0),vec2u(0,1),vec2u(0,1),vec2u(1,0),vec2u(1,1));
@vertex fn vw(@builtin(vertex_index) vi:u32,@builtin(instance_index) k:u32)->V { // 0 the water table, 1 the lowland river, 2 the plateau's
  let c=vi/6u; let g=(vec2f(f32(c%150u),f32(c/150u))+vec2f(Q[vi%6u]))/vec2f(150.,100.); var o:V; o.k=k;
  var a=u.vo.xz+1.; var b=u.vo.xz+u.vs.xz-1.; if(k==1u){ a=vec2f(-70.,-36.); b=vec2f(42.,26.); } if(k==2u){ a=vec2f(26.,-92.); b=u.vo.xz+vec2f(u.vs.x-1.,119.2); }
  let x=mix(a,b,g); var y=WT(x); if(k>0u){ let r=riv(x); y=r.y-select(0.,1.7*(1.-u.wat.w),r.z<.5)-select(0.,4.5*(1.-u.env.y),r.z==1.)-select(0.,.9*(1.-u.wat.w),r.z>1.5);
    if(x.x<-58.){ y=min(y,max(WT(x),y-3.)); } }
  o.p=vec3f(x.x,y,x.y); o.c=proj(o.p); return o;
}
fn wn(p:vec3f,k:u32,l:vec4f)->vec3f {
  let t=u.eye.w; var a=.35; var fl=vec2f(.03,.02); if(k>0u){ a=1.; fl=vec2f(.16,.05); if(k==2u){fl=vec2f(.16,-.1);} } else { a=mix(.12,.5,l.g); }
  let q=p.xz*.09; var n=(noi(vec3f(q+fl*t,t*.04)).rg-.5)*a*.5+(noi(vec3f(q*2.9+fl*t*1.9+.3,t*.07)).gb-.5)*a*.45+(noi(vec3f(q.yx*7.-fl*t*2.6,t*.11)).rb-.5)*a*.3;
  let rr=rf(p.xz)*l.b; if(rr>.02){ for(var i=0;i<2;i++){ let s=p.xz*(.9+.5*f32(i))+f32(i)*7.3; let c=floor(s); let h=vec2f(hi(vec3i(vec3f(c,1.))),hi(vec3i(vec3f(c,2.)))); let ph=fract(t*(.8+h.x*.5)+h.y); let d=fract(s)-.3-.4*h; let dl=length(d); n+=d/(dl+.01)*sin((dl-ph*.5)*40.)*exp(-abs(dl-ph*.5)*22.)*(1.-ph)*rr*.5; } }
  return normalize(vec3f(n.x,1.,n.y));
}
@fragment fn fw(v:V)->@location(0) vec4f {
  let p=v.p; if(p.z>u.cut.x){discard;}
  let z=vz(p); let uv=v.c.xy*u.res.zw; let zs=zAt(uv); if(zs<z-.02){discard;}
  var foam=0.;
  if(v.k>0u){ let r=riv(p.xz); if(r.x>5.||(v.k==2u&&length(p.xz-vec2f(74.,-6.))<10.6)){discard;} if(r.y-.2>p.y+3.){discard;}
    foam=ss(.55,.72,noi(vec3f(p.xz*.16+vec2f(u.eye.w*.11,0.),u.eye.w*.05)).r*.7+.3*noi(p*.9+vec3f(u.eye.w*.3,0.,0.)).b)*select(.07,.4,v.k==2u);
    if(v.k==1u){ foam=max(foam,ss(8.,2.,length(p.xz-vec2f(23.5,-25.6)))*(.5+.6*noi(vec3f(p.xz*.3,u.eye.w*.35)).b)*u.wat.w); } }
  else { if(sdf(p)<-.4){discard;} if(p.x<40.&&p.x>-54.&&hcol(p.xz).x>p.y&&hcol(p.xz).x<p.y+3.2&&hcol(p.xz).y<2.5){discard;} foam=.8*ss(5.,1.5,length(p.xz-vec2f(77.4,-7.)))*noi(vec3f(p.xz*.4,u.eye.w*.4)).b; }
  let l=lit(p+vec3f(0.,.7,0.)); var n=wn(p,v.k,l); let e=u.eye.xyz-p; let d=length(e); let vd=e/d; let below=vd.y<0.; if(below){n=-n;}
  n=normalize(mix(n,vec3f(0.,sign(n.y),0.),ss(20.,160.,d)*.6));
  let nv=max(dot(n,vd),.02); var F=.02+.98*pow(1.-nv,5.); if(below){ F=ss(.78,.6,nv)*.92+.06; }
  let th=max(zs-z,0.); var o=n.xz*vec2f(.05)*min(th*.4,1.); o=vec2f(dot(vec3f(o.x,0.,o.y),u.right.xyz),-dot(vec3f(o.x,0.,o.y),u.fwd.xyz)*.6); if(below){o*=2.4;}
  var ruv=uv+o; if(zAt(ruv)<z){ruv=uv;} var c=textureSampleLevel(scn,smp,ruv,0.).rgb;
  if(v.k>0u){ c*=exp(-WSIG*min(th,8.)*2.2); c+=vec3f(.02,.06,.06)*(1.-exp(-th*.4))*l.g; }
  if(below){ c=mix(c,c+vec3f(.05,.1,.12)*l.g,.6); }
  // reflection: through the picture, then the sky
  let rd=reflect(-vd,n); var rc=sky(vec3f(rd.x,abs(rd.y)*.98+.01,rd.z),p)*l.g*l.g; if(!below){ rc+=bow(rd)*.28*ss(0.,.5,rd.x)*u.env.x*l.g; }
  if(below){ rc=vec3f(.02,.09,.11)*(.3+l.g); } else { rc=mix(vec3f(.02,.03,.035),rc,ss(.0,.3,l.g)); }
  var s=.35; let jt=ign(v.c.xy);
  for(var i=0;i<22;i++){ let q=p+rd*s*(1.+.3*jt); let w=proj(q); if(w.w<.1){break;} let nd=w.xy/w.w; if(any(abs(nd)>vec2f(1.))){break;} let su=vec2f(nd.x*.5+.5,.5-nd.y*.5); let dz=w.w-zAt(su);
    if(dz>0.&&dz<.6+s*.55){ let ed=ss(1.,.8,max(abs(nd.x),abs(nd.y))); rc=mix(rc,textureSampleLevel(scn,smp,su,0.).rgb,ed); break; } s*=1.28; }
  c=mix(c,rc,F);
  if(!below){ let hv=normalize(vd+u.sun.xyz); c+=SUNC*pow(max(dot(n,hv),0.),320.)*l.r*5.; }
  c=mix(c,vec3f(.85,.9,.92)*(l.g*.75+l.r*.6+.04),clamp(foam,0.,1.)*.75);
  if(l.g<.3&&!below){ c+=vec3f(.015,.12,.15)*(1.-l.g/.3)*(.5+.9*caus(p)); }
  if(u.cut.w>.5){ c=mix(vec3f(.012,.07,.085)*(.3+l.g),c,exp(-d*.035)); } else { c=mix(c,vec3f(.5,.5,.5)*l.g,1.-exp(-d*.0016*l.g)); }
  let al=ss(0.,.28,th*max(abs(vd.y),.2)*2.2)*select(1.,ss(.0,.35,u.wat.w),v.k==1u&&p.x>-999.&&false); return vec4f(c*al,al);
}
// the cut face of open water
struct C { @builtin(position) c:vec4f, @location(0) p:vec3f }
@vertex fn vc(@builtin(vertex_index) i:u32)->C { let q=vec2f(f32(i&1u),f32(i>>1u)); var o:C; o.p=vec3f(mix(u.vo.x,u.vo.x+u.vs.x,q.x),mix(-50.,12.,q.y),u.cut.x); o.c=proj(o.p); return o; }
@fragment fn fc(v:C)->@location(0) vec4f {
  let p=v.p; if(u.cut.y<.01||!inV(p)){discard;} if(sdf(p)<.05||zAt(v.c.xy*u.res.zw)<vz(p)-.1){discard;}
  let w=WT(p.xz)+.05*sin(p.x*1.3+u.eye.w*1.2)+.04*sin(p.x*.53-u.eye.w*.8); let d=w-p.y; let px=fwidth(p.y)+fwidth(p.x); let lw=max(px*1.1,.1);
  if(p.x>-52.&&p.x<30.&&d<3.&&hcol(p.xz).y<3.&&p.y>-5.){discard;}
  let a=ss(0.,.1,d)*.3; return vec4f(vec3f(.02,.22,.32)*a*1.4+vec3f(.5,1.,1.1)*1.4*ss(lw*1.6,lw*.4,abs(d))+vec3f(.06,.5,.7)*exp(-abs(d)*1.2)*.4,a);
}
// falls: sheets whose streaks speed up as they drop
struct F { @builtin(position) c:vec4f, @location(0) p:vec3f, @location(1) uv:vec4f }
@vertex fn vl(@builtin(vertex_index) vi:u32,@builtin(instance_index) k:u32)->F {
  let c=vi/6u; let g=(vec2f(f32(c%10u),f32(c/10u))+vec2f(Q[vi%6u]))/vec2f(10.,40.); let sm=k>=3u; let ly=f32(k%3u);
  let lip=select(vec3f(31.6,31.6,-26.2),vec3f(84.3,32.75,-7.),sm); let dr=select(31.9,31.2,sm); let wd=select(6.4,1.5,sm)*mix(.72,1.,u.wat.w)*(1.-.13*ly); let vx=select(3.1,2.3,sm)-.28*ly;
  let t=g.y*g.y*.25+g.y*.75; let tau=sqrt(2.*dr*t/9.8); let x=g.x*2.-1.; var o:F;
  let wob=(noi(vec3f(x*.4+ly,tau*.55-u.eye.w*.5,ly*.3)).r-.5)*.9*t;
  o.p=lip+vec3f(-vx*tau+wob+x*x*.7*(1.-t),-dr*t,x*wd*.5*(1.+.28*t)); if(g.y<.001){o.p.x+=2.2;} o.c=proj(o.p); o.uv=vec4f(x,tau,ly,select(0.,1.,sm)); return o;
}
@fragment fn fl(v:F)->@location(0) vec4f {
  if(v.p.z>u.cut.x){discard;} let z=vz(v.p); let zs=zAt(v.c.xy*u.res.zw); if(zs<z-.05){discard;}
  let wd=mix(3.2,.8,v.uv.w); let q=vec3f(v.uv.x*wd*.11+v.uv.z*.37,(v.uv.y-u.eye.w)*.13,v.uv.z*.21+u.eye.w*.02);
  let a=noi(vec3f(q.x,q.y*1.6,q.z)).r; let b=noi(vec3f(q.x*3.1,q.y*2.6,q.z)).g; let d=noi(vec3f(q.x*7.,q.y*4.,q.z+.4)).b;
  let th=a*.5+b*.35+d*.25; let fr=v.uv.y/2.55; let ed=ss(1.,.55,abs(v.uv.x)+(b-.5)*.5); var al=ss(.4-.06*(1.-fr),.64,th)*ed*mix(.95,.72,fr)*ss(.02,.3,u.wat.w+v.uv.w*.1); al*=ss(0.,.5,zs-z+.1);
  let l=lit(v.p+vec3f(-1.,0.,0.)); let vd=normalize(u.eye.xyz-v.p); let tr=pow(max(dot(-vd,u.sun.xyz),0.),3.);
  let w=WT(v.p.xz); if(v.uv.w>.5&&v.p.y<w){discard;}
  let c=(SUNC*l.r*(.2+.16*th+tr*.5)+vec3f(.5,.62,.82)*(l.g*.7+l.b*.25)+vec3f(.1,.09,.07)*u.cut.z*(1.-l.g))*mix(vec3f(.62,.82,.86),vec3f(1.),ss(.4,.75,th));
  return vec4f(c*al*.85,al*.8);
}
// billboards. Instances: mist and fountains, rain, seeping droplets
struct P { @builtin(position) c:vec4f, @location(0) uv:vec2f, @location(1) k:vec4f, @location(2) p:vec3f }
const OFF=vec4f(2.,2.,2.,1.);
@vertex fn vp(@builtin(vertex_index) vi:u32,@builtin(instance_index) i:u32)->P {
  let q=vec2f(Q[vi])*2.-1.; var o:P; o.c=OFF; let a=r1(i*6u); let b=r1(i*6u+1u); let c=r1(i*6u+2u); let d=r1(i*6u+3u); let t=u.eye.w; var p:vec3f; var sz=1.; var al=0.; var kind=0.;
  if(i<150u){ let w=fract(t*(.09+.06*a)+b); let an=c*6.283; p=vec3f(22.8,.4,-25.6)+vec3f(cos(an)*(1.+w*8.)*d-w*2.,w*9.*a+.3,sin(an)*(1.+w*7.)*d); sz=.9+w*3.6; al=ss(0.,.12,w)*(1.-w)*(1.-w)*.1*u.wat.w; }
  else if(i<200u){ let w=fract(t*(.1+.06*a)+b); let an=c*6.283; p=vec3f(77.4,WT(vec2f(77.,-7.))+.2,-7.)+vec3f(cos(an)*(.5+w*4.)*d,w*5.*a,sin(an)*(.5+w*4.)*d); sz=.5+w*2.2; al=ss(0.,.12,w)*(1.-w)*(1.-w)*.09; }
  else if(i<380u){ let s=f32(i-200u); let w=fract(t*.62+a); let tt=w*1.5; let an=c*6.283; let v0=u.env.w; p=vec3f(-57.,2.9,-1.2)+vec3f(cos(an)*.5*d*tt,v0*tt-4.9*tt*tt,sin(an)*.5*d*tt); sz=.07+.05*b; al=.7*step(1.5,p.y)*step(.4,v0); kind=1.; _=s; }
  else if(i<460u){ let w=fract(t*.9+a); p=vec3f(-27.6+.8*w*.6,2.35-w*w*1.3,-1.9+(c-.5)*.1); sz=.07; al=.7*u.wat.z/1.5; kind=1.; }
  else if(i>=620u){ let cb=u.cab[(i-620u)/30u]; if(cb.y<-900.){return o;} let w=fract(t*(.085+.02*a)+b); let cc=cos(cb.w); let cs=sin(cb.w); p=cb.xyz+vec3f(-3.42*cc,5.6,3.42*cs)+vec3f(w*w*3.4+sin(t*.6+c*6.283+w*3.)*.35*w,w*6.5,w*1.1+cos(t*.5+d*6.283+w*4.)*.35*w); sz=.18+w*1.25; al=ss(0.,.06,w)*(1.-w)*(1.-w)*.2; } // a cabin's smoke
  else { let w=fract(t*(.35+.3*a)+b); let an=c*6.283; p=vec3f(22.9,.3,-25.6)+vec3f(cos(an)*w*4.5*d-w,(3.+3.5*a)*w*1.4-8.*w*w,sin(an)*w*4.5*d); sz=.05+.06*d; al=.6*(1.-w)*step(.1,p.y)*u.wat.w; kind=1.; }
  if(p.z>u.cut.x){return o;} o.p=p; o.uv=q; let l=lit(p); o.k=vec4f(al,kind,l.r,l.g); o.c=proj(p+(u.right.xyz*q.x+u.up.xyz*q.y)*sz); return o;
}
@fragment fn fp(v:P)->@location(0) vec4f {
  let z=vz(v.p); let zs=zAt(v.c.xy*u.res.zw); if(zs<z-.3){discard;} let r=length(v.uv); var a=v.k.x*ss(1.,.1,r); if(v.k.y<.5){ a*=(.5+noi(vec3f(v.uv*.12+v.p.xz*.03,u.eye.w*.03)).r)*clamp((zs-z+.3)*.6,0.,1.); }
  let vd=normalize(u.eye.xyz-v.p); let c=SUNC*v.k.z*(.16+.6*pow(max(dot(-vd,u.sun.xyz),0.),4.))+vec3f(.5,.6,.78)*(v.k.w*.8+.05); return vec4f(c*a,a);
}
@vertex fn vr(@builtin(vertex_index) vi:u32,@builtin(instance_index) i:u32)->P {
  let q=vec2f(Q[vi])*2.-1.; var o:P; o.c=OFF; let B=vec3f(44.,30.,44.); let r=vec3f(r1(i*4u),r1(i*4u+1u),r1(i*4u+2u)); let s=13.+4.*r1(i*4u+3u);
  let w=r*B+vec3f(-u.eye.w*1.6,-u.eye.w*s,0.); let e=u.eye.xyz+u.fwd.xyz*14.; let p=e+(fract((w-e)/B)-.5)*B; let l=lit(p); let k=rf(p.xz)*l.b;
  if(k<.06||r1(i+5000u)>k*1.15||p.z>u.cut.x||p.y<hcol(p.xz).x-40.){return o;} let d=length(p-u.eye.xyz); let fall=normalize(vec3f(-1.6,-s,0.)); let sd=normalize(cross(fall,p-u.eye.xyz));
  o.p=p; o.uv=q; o.k=vec4f(.24*k*ss(.6,3.,d)*ss(24.,12.,d),l.r,l.g,0.); o.c=proj(p+fall*q.y*.42+sd*q.x*max(.008,.0011*d)); return o;
}
@fragment fn fr(v:P)->@location(0) vec4f { let z=vz(v.p); if(zAt(v.c.xy*u.res.zw)<z){discard;} let a=v.k.x*(1.-abs(v.uv.x))*(1.-v.uv.y*v.uv.y); let vd=normalize(u.eye.xyz-v.p);
  return vec4f((vec3f(.75,.83,.95)*(.25+.75*v.k.z)+SUNC*v.k.y*pow(max(dot(-vd,u.sun.xyz),0.),3.)*.8+bow(-vd)*1.6)*a,a*.7); }
@vertex fn vq2(@builtin(vertex_index) vi:u32,@builtin(instance_index) i:u32)->P { // on the cutaway's face: rain seeping down, then groundwater moving along
  let q=vec2f(Q[vi])*2.-1.; var o:P; o.c=OFF; if(u.cut.y<.02){return o;} let a=r1(i*5u); let b=r1(i*5u+1u); let c=r1(i*5u+2u); let t=u.eye.w; var p=vec3f(0.,0.,u.cut.x+.15); var al=1.; var sz=.13; var kind=0.;
  if(i<1500u) { let x=mix(-125.,128.,a); let rr=rf(vec2f(x,0.)); if(b>.28+.72*rr){return o;} let h=hcol(vec2f(x,0.)).x; let w=WT(vec2f(x,0.)); let lm=limeY(vec2f(x,0.)); let clay=ss(22.,-4.,x);
    let dp=max(h-w,.5); let w1=fract(t*mix(.9,1.7,c)/dp+b*7.); p.x=x+.35*sin(w1*dp*1.1+c*20.); p.y=h-w1*dp; let k=layer(p,h); al=ss(0.,.06,w1)*ss(1.,.9,w1); if(k==2){al*=.3;} _=lm; _=clay;
    if(hcol(vec2f(x,0.)).y<.4){return o;} }
  else if(i<2300u) { let x0=mix(-128.,128.,a); let dr=fract(t*(.016+.012*c)+b); let x=x0-dr*26.; let w=WT(vec2f(x,0.)); let dd=1.2+c*c*16.; p.x=x; p.y=w-dd+.5*sin(x*.3+c*9.); let k=layer(p,hcol(vec2f(x,0.)).x); if(k==2||k==4||p.x<u.vo.x+3.){return o;} al=ss(0.,.1,dr)*ss(1.,.9,dr)*.8; kind=1.; }
  else if(i<2500u) { let w=fract(t*(.1+.05*c)+b); let an=mix(-1.,1.,a); let x=-29.+an*(16.*(1.-w)+.4); let wt=WT(vec2f(x,0.)); p.x=x; p.y=min(wt-.6-c*5.*(1.-w),mix(wt-c*6.-.6,-11.,w*w)); al=ss(0.,.15,w)*u.wat.z/1.5*ss(1.,.93,w); kind=1.; }
  else if(i<2680u) { let g=(i&1u)==0u; let x=select(mix(-50.,-40.,a),mix(-24.,-8.,a),g); let y0=hcol(vec2f(x,0.)); let w=fract(t*.14+b); let wt=WT(vec2f(x,0.)); if(y0.y>1.5){return o;} p.x=x+(c-.5)*2.; p.y=select(mix(min(wt-5.,y0.x-4.),y0.x,w),mix(y0.x,min(wt,y0.x)-1.5,w),g); al=ss(0.,.15,w)*ss(1.,.85,w); kind=select(1.,0.,g); }
  else { let x=mix(-110.,30.,a); let w=fract(t*.02*(.6+c)+b); p.x=20.-w*105.; let ly=limeY(vec2f(p.x,0.)); let bd=bedY(vec2f(p.x,0.)); p.y=mix(bd+1.,ly-1.2,c)+.4*sin(p.x*.4+c*9.); al=ss(0.,.1,w)*ss(1.,.9,w)*.7; if(p.x<-56.5&&p.x>-58.){al=1.;} kind=1.; _=x; }
  if(sdf(p)>.15&&kind<2.){ al*=.25; }
  o.p=p; o.uv=q; o.k=vec4f(al,kind,0.,0.); let dc=length(p-u.eye.xyz); sz=max(sz,dc*.0016); o.c=proj(p+(u.right.xyz*q.x*select(1.,1.7,kind>.5)+u.up.xyz*q.y*select(1.6,1.,kind>.5))*sz); return o;
}
@fragment fn fq(v:P)->@location(0) vec4f { if(zAt(v.c.xy*u.res.zw)<vz(v.p)-.3){discard;} let a=v.k.x*u.cut.y*ss(1.,.0,length(v.uv)); return vec4f(mix(vec3f(.85,.97,1.15),vec3f(.3,.95,1.15),v.k.y)*a*1.25,a*.12); }
`;

// ---- Bloom and the final picture
export const POST = /* wgsl */`
struct U { vp:mat4x4f, eye:vec4f, right:vec4f, up:vec4f, fwd:vec4f, sun:vec4f, res:vec4f }
@group(0) @binding(0) var<uniform> u:U;
@group(0) @binding(1) var smp:sampler;
@group(1) @binding(0) var a:texture_2d<f32>;
@group(1) @binding(1) var b:texture_2d<f32>;
struct V { @builtin(position) c:vec4f, @location(0) uv:vec2f }
@vertex fn vs(@builtin(vertex_index) i:u32)->V { let q=vec2f(f32((i<<1u)&2u),f32(i&2u)); var o:V; o.c=vec4f(q*2.-1.,0.,1.); o.uv=vec2f(q.x,1.-q.y); return o; }
fn s(uv:vec2f)->vec3f { return min(textureSampleLevel(a,smp,uv,0.).rgb,vec3f(30.)); }
fn kr(c:vec3f)->vec3f { return c/(1.+dot(c,vec3f(.3,.5,.2))*.25); }
@fragment fn down(v:V)->@location(0) vec4f { let p=1./vec2f(textureDimensions(a)); return vec4f((kr(s(v.uv+p))+kr(s(v.uv-p))+kr(s(v.uv+p*vec2f(1.,-1.)))+kr(s(v.uv+p*vec2f(-1.,1.))))*.25,1.); }
@fragment fn upf(v:V)->@location(0) vec4f { let p=1./vec2f(textureDimensions(a)); var c=s(v.uv)*4.; c+=2.*(s(v.uv+vec2f(p.x,0.))+s(v.uv-vec2f(p.x,0.))+s(v.uv+vec2f(0.,p.y))+s(v.uv-vec2f(0.,p.y))); c+=s(v.uv+p)+s(v.uv-p)+s(v.uv+p*vec2f(1.,-1.))+s(v.uv+p*vec2f(-1.,1.)); return vec4f(c/16.,.6); }
fn tone(x:vec3f)->vec3f { let y=x*.82; return clamp((y*(2.51*y+.03))/(y*(2.43*y+.59)+.14),vec3f(0.),vec3f(1.)); }
@fragment fn fin(v:V)->@location(0) vec4f {
  var c=textureSampleLevel(a,smp,v.uv,0.).rgb; let bl=textureSampleLevel(b,smp,v.uv,0.).rgb; c=mix(c,bl,.11)+max(bl-1.1,vec3f(0.))*.05;
  let q=v.uv*2.-1.; c*=1.-.16*dot(q,q)*.5; c=tone(c*u.sun.w); c=mix(vec3f(dot(c,vec3f(.3,.59,.11))),c,1.08); c=pow(max(c,vec3f(0.)),vec3f(1./2.2));
  return vec4f(c+(fract(52.98*fract(dot(v.c.xy,vec2f(.0671,.00584))))-.5)/255.,1.);
}`;
