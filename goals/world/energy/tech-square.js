import { deckBounds, landmarks, atlantaLines, campusPaths } from './tech-square-map.js';

// Street access is at Level 3, pedestrian access at Level 5 and the scenario pickup at Level 8.
const floorSpacing = .98;
export const deckLevel = 5*floorSpacing;
export const crossingLevel = 2*floorSpacing;
export const vehicleScale = .40;
export const liftCenter = [30.25,-30.25];
export const officeLift = [36.1,-23.1];
export const dataCenterLevel = crossingLevel + 2*floorSpacing;
export const pickupBays = [[25,-39],[21.8,-46]];
export const apartmentPath = [[32,-28.2],[36.9,-28.65],[38.35,-29.58]];
export function routeFrom([x,z]) {
  const [lx,lz]=liftCenter;
  return [[x,deckLevel,z],[x,deckLevel,lz],[lx,deckLevel,lz],
    [lx,crossingLevel,lz],[32,crossingLevel,lz],[32,crossingLevel,-24],[36.1,crossingLevel,-24],[officeLift[0],crossingLevel,officeLift[1]],[officeLift[0],dataCenterLevel,officeLift[1]],[37.5,dataCenterLevel,-23.1]];
}
export const deliveryStart = routeFrom(pickupBays[0])[0];
export const trafficLanes = [
  ...[8,7].flatMap((count,i) => Array.from({length: count}, (_,lane) => ({
    line: i ? atlantaLines.eastCarriageway : atlantaLines.westCarriageway,
    offset: (lane - (count-1)/2)*.91, heading: i ? -1 : 1,
  }))),
];

export function highwayX(line, z) {
  let i = line.findIndex(point => point[1] >= z) - 1;
  if (i === -2) i = line.length-2;
  else i = Math.max(0,i);
  const [x1,z1] = line[i], [x2,z2] = line[i+1];
  const t = Math.max(0, Math.min(1, (z-z1)/(z2-z1)));
  return x1 + (x2-x1)*t;
}

// Clip the paved surface, including shoulders, against the same extent as the aerial.
export const mapHalfWidth=128, mapHalfDepth=82;
export function clipToMap(polygon) {
  for(const [axis,limit,sign] of [[0,-mapHalfWidth,-1],[0,mapHalfWidth,1],[2,-mapHalfDepth,-1],[2,mapHalfDepth,1]]) {
    const input=polygon;
    polygon=[];
    for(let i=0;i<input.length;i++) {
      const a=input[(i+input.length-1)%input.length], b=input[i];
      const insideA=(a[axis]-limit)*sign<=0, insideB=(b[axis]-limit)*sign<=0;
      if(insideA!==insideB) {
        const t=(limit-a[axis])/(b[axis]-a[axis]);
        polygon.push(a.map((v,j)=>j===axis?limit:v+t*(b[j]-v)));
      }
      if(insideB)polygon.push(b);
    }
  }
  return polygon;
}

export function addTechSquare(world, lights, shell=world, canopies=world, covers=world, officeShell=world) {
  const pavement='#98968b', asphalt='#323e47', lawn='#607e4d', brick='#936357';
  const garageSolids=[];
  let recordGarage=false;
  function box(x,y,z,w,h,d,...finish) {
    world.box(x,y,z,w,h,d,...finish);
    if(recordGarage)garageSolids.push([x-w/2,x+w/2,y-h/2,y+h/2,z-d/2,z+d/2]);
  }
  const glow=(...args)=>lights.box(...args);
  const cyl=(...args)=>world.cylinder(...args);
  function ribbon(line, width, y, color, offset=0) {
    for(let i=1;i<line.length;i++) {
      const [x1,z1]=line[i-1],[x2,z2]=line[i];
      const length=Math.hypot(x2-x1,z2-z1);
      if(!length)continue;
      const dx=-(z2-z1)/length, dz=(x2-x1)/length;
      const edge=(x,z,side)=>[x+dx*(offset+side*width/2),y,z+dz*(offset+side*width/2)];
      const paved=clipToMap([edge(x1,z1,1),edge(x2,z2,1),edge(x2,z2,-1),edge(x1,z1,-1)]);
      for(let j=2;j<paved.length;j++)world.triangle(paved[0],paved[j-1],paved[j],color);
    }
  }
  function tree(x,z,y=0,size=1) {
    // Open-grown deciduous crowns have visible trunks and irregular, overlapping lobes.
    cyl(x,y,z,.105*size,1.72*size,'#655443',.065*size,8);
    const seed=x*3.13+z*1.73;
    for(let j=0;j<6;j++) {
      const angle=seed+j*2.4, reach=j===5?0:.72*size;
      const cx=x+reach*Math.cos(angle),cz=z+reach*Math.sin(angle);
      const base=y+(1.17+(j===5?.62:.12*Math.sin(angle)))*size;
      const radius=(j===5?1.02:.91)*size;
      const shade=['#526d40','#608148','#789452'][j%3];
      cyl(cx,base,cz,radius*.45,.55*size,shade,radius,9);
      cyl(cx,base+.55*size,cz,radius,.47*size,shade,radius*.89,9);
      cyl(cx,base+1.02*size,cz,radius*.89,.27*size,shade,radius*.63,9);
      cyl(cx,base+1.29*size,cz,radius*.63,.13*size,shade,radius*.28,9);
    }
  }
  function lamp(x,z,y=0) {
    cyl(x,y,z,.055,1.65,'#415057',.035,6);
    box(x+.14,y+1.64,z,.31,.07,.19,'#415057');
    glow(x+.19,y+1.59,z,.16,.05,.13,'#ffe0a1',.85);
  }
  const facades = {brick: ['#a77159',-2],glass: ['#758e9b',-3],apartments: ['#b5b2a6',-4],deck: ['#afa99a',-5]};
  for(const [id,,height,kind,rings,roof] of landmarks) {
    const [color,material]=facades[kind];
    for(const ring of rings) for(let j=0;j<ring.length;j++) {
      const [x,z]=ring[j],[ex,ez]=ring[(j+1)%ring.length];
      const facade=id===42706826 && z<-23 && ez<-23 ? officeShell : world;
      facade.quad([x,0,z],[x,height,z],[ex,height,ez],[ex,0,ez],color,material);
      if(height>15 && kind==='glass') {
        const len=Math.hypot(ex-x,ez-z);
        const ox=(ez-z)/len*.045,oz=(x-ex)/len*.045;
        lights.quad([x+ox,height-.14,z+oz],[x+ox,height,z+oz],
          [ex+ox,height,ez+oz],[ex+ox,height-.14,ez+oz],'#d4ecf3',.82);
      }
    }
    const pts=rings.flat();
    for(let j=0;j<roof.length;j+=3) {
      const face=roof.slice(j,j+3).map(i=>[pts[i][0],height,pts[i][1]]);
      world.triangle(...face,'#a6a7a1',id===1355836113?0:-6);
    }
  }
  // The newer paired towers rise separately from their common podium on Spring.
  for(const [x,z,w,d,h] of [[64,-9,8.7,14,15],[80.5,-10,9.8,12.5,17]]) {
    box(x,(h+3.4)/2,z,w,h-3.4,d,'#849ca8',-3);
    box(x,h+.12,z,w+.18,.25,d+.18,'#aab6b8');
    box(x,h+.48,z,w*.72,.72,d*.70,'#828b8d');
    glow(x,h+.86,z,w*.74,.08,d*.72,'#c9eaff',.82);
  }

  // Ground and retaining walls follow the edges of the two mapped carriageways.
  const roadStations = [...new Set([-mapHalfDepth,mapHalfDepth,...[...atlantaLines.westCarriageway,...atlantaLines.eastCarriageway].map(p=>p[1]).filter(z=>Math.abs(z)<mapHalfDepth)])].sort((a,b)=>a-b);
  for(const [lanes,side,outer] of [[atlantaLines.westCarriageway,-1,-mapHalfWidth],[atlantaLines.eastCarriageway,1,mapHalfWidth]]){
    const line=roadStations.map(z=>[highwayX(lanes,z),z]);
    const edge=line.map(([x,z])=>[x+4.12*side,z]);
    for(let i=1;i<edge.length;i++){
      const [x0,z0]=edge[i-1], [x1,z1]=edge[i];
      const a=[outer,0,z0], b=[x0,0,z0], c=[x1,0,z1], d=[outer,0,z1];
      if(side<0)world.quad(d,c,b,a,'#7f8477',-1);
      else world.quad(a,b,c,d,'#84877b',-1);
      world.quad(b,c,[x1,-5,z1],[x0,-5,z0],'#92958d');
    }
    ribbon(line,side<0?7.7:6.9,-4.96,asphalt);
    for(let z=-80;z<81;z+=4)for(const offset of Array.from({length:side<0?7:6},(_,n)=>(n-(side<0?3:2.5))*.91)) {
      box(highwayX(lanes,z)+offset,-4.93,z,.065,.025,1.5,'#cdd0bd');
    }
  }
  box(8,-5.44,0,46,.86,164,'#605f5b');
  // North lawn and south promenade have different depths in the engineers' photographs.
  box(6,-.47,-.95,21.8,.94,13.9,'#bebcaf');
  for(const x of [-4.6,6.6,16.6]) box(x,-2.55,-.95,.65,4.1,13.6,'#969b93');
  for(const side of [-1,1]) {
    const outer=side<0?-7.86:5.9;
    box(6,.10,(outer+side*2.5)/2,21.7,.2,Math.abs(outer-side*2.5),'#b49584');
    box(6,.18,side<0?-5.83:4.71,18.4,.25,side<0?3.42:.93,'#789455');
    box(6,.43,outer,21.85,.84,.21,'#c4c4b9');
    for(let x=-4;x<17;x+=.86)box(x,.93,outer,.044,.61,.045,'#53615e');
    box(6,1.22,outer,21.85,.055,.055,'#586561');
    for(const x of [-2,2.1,6.2,10.3,14.4]) {
      if(side<0)tree(x,-7,.25,.74);
      lamp(x+.8,side*3.1,.18);
      box(x,.39,side*3.81,.87,.12,.28,'#896952');
      box(x,.28,side*3.81,.48,.19,.15,'#626766');
    }
  }
  // Open steel trellis and seat wall beside the trolley stop.
  for(let x=3;x<=12;x+=3)for(const z of [3.15,3.97])box(x,.76,z,.085,1.42,.085,'#6d7b78');
  for(const z of [3.1,4.0])box(7.5,1.52,z,9.6,.1,.09,'#7c8d87');
  for(let x=2.7;x<12.6;x+=.44)box(x,1.59,3.56,.08,.09,1.27,'#908c78');
  const mainStreet = [[-125,-3],...atlantaLines.fifth,[125,2.45]];
  ribbon(mainStreet,4.35,.06,asphalt);
  for(const side of [-1,1])ribbon(mainStreet,1.2,.075,pavement,side*2.79);
  for(const road of [atlantaLines.spring,atlantaLines.williams,atlantaLines.westPeachtree]) ribbon(road,2.5,.065,asphalt);
  ribbon(atlantaLines.sixth,1.55,.07,asphalt);
  ribbon(atlantaLines.abercrombie,1.65,.07,asphalt);
  box(33.65,.067,-31.4,1.9,.13,10.5,asphalt);
  for(let x=-118;x<123;x+=4)box(x,.083,x*.021,1.62,.018,.056,'#e7c36c');
  for(const x of [18.5,55.5,90])for(const z of [-1.65,2.6])for(let i=0;i<7;i++) {
    box(x+(i-3)*.28,.112,z,.12,.016,.72,'#dedac7');
  }
  for(let x=-57;x<91;x+=6)for(const side of [-1,1]) {
    if(x>-7&&x<20)continue;
    tree(x,x*.02+side*3.42,0,.82);
    lamp(x+2,x*.02+side*2.8);
  }

  for(const path of campusPaths)ribbon(path,.48,.05,'#c2b9a2');
  // Plant the campus canopy along mapped paths visible in the overhead photograph.
  for(const [x,z] of [[-8,-5],[-18,-4],[-25,-5],[-30,3],[-37,4],[-44,-5],[-51,4],[-62,4],[-73,6],[-84,3],[-96,5],[-103,7],[-115,6],[-55,29],[-62,26],[-66,27],[-70,30],[-77,33]])tree(x,z,.05,1.37);
  // Street-level shopfronts, awnings, tables and planters.
  for(let i=0;i<13;i++) {
    const x=21+i*2.3,z=i<6?-3.34:4.96;
    const direction=i<6?1:-1;
    box(x,.72,z,1.9,1.37,.14,'#355664');
    glow(x,.85,z+direction*.082,1.6,.81,.065,'#e6ae72',.68);
    box(x,1.52,z+direction*.24,1.95,.11,.57,['#7e4240','#466b61','#bb976d'][i%3]);
    for(const dx of [-.44,.44]){
      cyl(x+dx,.09,z+direction*.82,.045,.53,'#515a58',.05,6);
      cyl(x+dx,.56,z+direction*.82,.23,.068,'#d1ae80',.23,8);
    }
  }

  // Fifth & Spring: projecting bookstore glass fin, white cornice, deep awnings,
  // black signal arms and green cycle crossings seen in Tech Square ATL photographs.
  const front=4.97;
  box(61.0,2.7,front,2.96,5.36,.22,'#6a8994',-3);
  for(const dx of [-1.50,1.50])box(61+dx,2.75,front-.14,.1,5.55,.31,'#ccd0c9');
  for(let y=1.2;y<5.45;y+=.54)box(61,y,front-.17,2.99,.06,.16,'#c3c9c7');
  world.sign(61,1.05,front-.2,2.94,.34,0,Math.PI);
  world.sign(61,.79,front-.21,2.72,.18,1,Math.PI);
  for(let x=64;x<84;x+=2.0){
    box(x,1.31,5.01,1.76,.13,.75,'#324c44');
    box(x,4.70,5.19,2.02,.14,.62,'#c9c9b8');
    box(x,4.90,5.04,.09,.08,.77,'#a9b6b4');
  }
  world.sign(44.6,1.45,4.35,4.2,.38,7,Math.PI);
  world.sign(24.7,deckLevel-.51,-28.15,3.6,.49,5);
  world.sign(29,.99,-3.12,1.5,.32,6);
  for(const [x,z,dx] of [[53.6,3.92,1],[57.8,-1.86,-1]]) {
    cyl(x,.10,z,.055,1.79,'#353d3d',.055,8);
    box(x+dx*.98,1.84,z,2.04,.075,.075,'#36423d');
    world.sign(x+dx*.92,1.97,z-.045,.96,.22,2,Math.PI);
    world.sign(x,1.61,z,.77,.20,3,-Math.PI/2);
    box(x+dx*1.9,1.56,z,.23,.56,.17,'#353c38');
    glow(x+dx*1.9,1.42,z-.10,.115,.12,.04,'#6fd99e',.9);
  }
  for(let x=54.2;x<57.6;x+=.47)for(const z of [-.56,2.66])box(x,.125,z,.28,.018,.46,'#4c957d');
  // Geometric lattice radio mast atop the historic Biltmore, visible down Fifth.
  // Biltmore's light-colored cap and vertical masonry piers terminate the view east.
  for(const [id,,height,,rings] of landmarks)if(id===886034013) {
    for(const ring of rings)for(let j=0;j<ring.length;j++){
      const [x,z]=ring[j],[ex,ez]=ring[(j+1)%ring.length];
      const len=Math.hypot(ex-x,ez-z);
      if(len<1)continue;
      const ox=(ez-z)/len*.045,oz=(x-ex)/len*.045;
      for(const y of [1.05, height-1.08,height-.34,height-.09])
        world.quad([x+ox,y,z+oz],[x+ox,y+.1,z+oz],[ex+ox,y+.1,ez+oz],[ex+ox,y,ez+oz],'#d7cbb6');
      const bays=Math.floor(len/2.4);
      for(let k=0;k<bays;k++) {
        const f=(k+.5)/bays;
        box(x+(ex-x)*f+ox,height/2,z+(ez-z)*f+oz,.13,height-.4,.14,'#c8b9a3');
      }
    }
  }
  for(let j=0;j<10;j++){
    const y=16.25+j*.52,span=.55*(1-j/11);
    for(const dx of [-span,span])cyl(96+dx,y,1,.042,.55,'#a28d80',.035,5);
    box(96,y,1,span*2,.055,.09,'#a39786');
    world.quad([96-span,y,1],[96-span+.05,y,1],[96+span,y+.52,1],[96+span-.05,y+.52,1],'#a39990');
  }
  // Centergy's open-sided parking structure and roof-level solar tarps.
  recordGarage=true;
  const [x0,z0,x1,z1]=deckBounds;
  const deckX=(x0+x1)/2,deckZ=(z0+z1)/2;
  for(let level=3;level<=8;level++) {
    const y=(level-3)*floorSpacing;
    // The three lower stories share a removable section on the west frontage.
    const zStart=-49,zEnd=-36.8,back=20;
    if(level<=5){
      for(const [lo,hi] of [[z0,zStart],[zEnd,z1]]){
        box(deckX,y-.11,(lo+hi)/2,x1-x0,.22,hi-lo,'#969791');
        box(x0+.16,y+.22,(lo+hi)/2,.2,.32,hi-lo,'#7e8787');
      }
      const mid=(zStart+zEnd)/2,span=zEnd-zStart;
      box((back+x1)/2,y-.11,mid,x1-back,.22,span,'#969791');
      const slab=level===3?world:shell;
      slab.box((x0+back)/2,y-.11,mid,back-x0,.22,span,'#969791');
      shell.box(x0+.16,y+.22,mid,.2,.32,span,'#7e8787');
      garageSolids.push([x0,back,y-.22,y,zStart,zEnd],[x0+.06,x0+.26,y+.06,y+.38,zStart,zEnd]);
    }else{
      const [lx,lz]=liftCenter, left=lx-.85,right=lx+.85,front=lz-.8,back=lz+.8;
      for(const [a,b,c,d] of [[x0,left,z0,z1],[right,x1,z0,z1],[left,right,z0,front],[left,right,back,z1]]) {
        box((a+b)/2,y-.11,(c+d)/2,b-a,.22,d-c,'#969791');
      }
      box(x0+.16,y+.22,deckZ,.2,.32,z1-z0,'#7e8787');
    }
    const eastEnd=level===8 || level===5 ? -31.2 : z1;
    const eastRail = (from,to)=>box(x1-.16,y+.22,(from+to)/2,.2,.32,to-from,'#7e8787');
    if(level===5) {
      eastRail(z0,-34.85);
      eastRail(-34.08,eastEnd);
    } else eastRail(z0,eastEnd);
  }
  for(const x of [x0+.2,x1-.2])for(let z=z0+.4;z<z1;z+=3.1){
    if(x<x0+1 && z>-49 && z<-36.8){
      const top=3*floorSpacing;
      shell.box(x,top/2,z,.33,top,.33,'#b9b4a4');
      box(x,(top+deckLevel)/2,z,.33,deckLevel-top,.33,'#b9b4a4');
      garageSolids.push([x-.165,x+.165,0,top,z-.165,z+.165]);
    }else box(x,deckLevel/2,z,.33,deckLevel,.33,'#b9b4a4');
  }
  for(const z of [-46,-39,-34]) {

    for(const x of [19,30])for(const side of [-1,1])canopies.cylinder(x,deckLevel,z+side*2.05,.065,1.55,'#879b9a',.05,7);
    function tarp(u,v,dy=0) { return [24.5+u*5.5,deckLevel+1.36+.10*u*v+.09*u*u+dy,z+v*2.1]; }
    for(let i=0;i<12;i++)for(let j=0;j<5;j++) {
      const u=i/6-1,v=j*.4-1;
      canopies.quad(tarp(u,v+.4),tarp(u+1/6,v+.4),tarp(u+1/6,v),tarp(u,v),'#a1c3c4');
      canopies.quad(tarp(u+.009,v+.392,.025),tarp(u+.156,v+.392,.025),tarp(u+.156,v+.009,.025),tarp(u+.009,v+.009,.025),j%2?'#32637b':'#244b62');
    }
    for(let i=0;i<7;i++)box(19.9+i*1.48,deckLevel+.025,z,.035,.025,3.9,'#d1c6a0');
  }
  // Loading vehicle with open rear doors. The large pack moves from its cargo floor.
  function vehicleAt(x,z) {
    return (dx,dy,dz,w,h,d,color)=>box(x+dx*vehicleScale,deckLevel+dy*vehicleScale,
      z+dz*vehicleScale,w*vehicleScale,h*vehicleScale,d*vehicleScale,color);
  }
  for(const [x,z] of pickupBays) {
    const van=vehicleAt(x,z);
    van(0,.76,-1.85,2.1,.24,2.65,'#899b9c');
    van(0,1.95,-1.98,2.12,.14,2.35,'#c1cbca');
    van(0,1.22,-3.25,2.14,1.4,.35,'#aeb9b6');
    van(0,1.36,-3.57,1.63,.46,.14,'#345865');
    for(const side of [-1,1]) {
      van(side*1.04,1.32,-2.1,.10,1.16,2.3,'#80979b');
      van(side*1.18,1.28,-.3,.1,1.14,.65,'#c1cbca');
      for(const dz of [-3,-1.05])van(side*.96,.37,dz,.27,.72,.76,'#26333c');
    }
  }
  for(const [x,z,color] of [[19.9,-46,'#c19269'],[28.2,-46,'#778f9b'],[20.1,-35,'#878b9c'],[28.3,-34,'#8ca69d']]) {
    const car=vehicleAt(x,z);
    car(0,.48,0,1.33,.67,2.6,color);
    car(0,.93,-.16,1.1,.36,1.34,'#426373');
    covers.box(x,deckLevel+.47,z-.06,.54,.045,.76,'#244b62');
    for(const side of [-1,1])covers.quad([x+side*.27,deckLevel+.49,z-.44],[x+side*.27,deckLevel+.49,z+.32],[x+side*.36,deckLevel+.21,z+.47],[x+side*.36,deckLevel+.21,z-.56],'#32637b');
    for(const side of [-1,1])for(const dz of [-.83,.82])car(side*.63,.29,dz,.21,.51,.52,'#25313a');
  }

  // A covered breezeway from Level 5. Leave the turning and delivery clearances open.
  for(const side of [-1,1]) for(let z=-28.2;z<=-24;z+=1.05)
    box(32+side*.64,crossingLevel+.69,z,.055,1.38,.055,'#7f8d88');
  box(32,crossingLevel+1.43,-26.1,1.48,.105,4.45,'#cbd2c7');
  // Mapped crossing and access stairs. Landings toward the apartment are simplified.
  ribbon(atlantaLines.walkway,1.55,crossingLevel,'#c0c5b6');
  box(32,crossingLevel-.14,-27,.96,.27,6.8,'#aeb8b6');
  box(28.55,crossingLevel-.14,-30,7.1,.27,1.5,'#aeb8b6');
  box(33.15,crossingLevel-.14,-24,2.6,.27,1.5,'#aeb8b6');
  ribbon(apartmentPath,1.12,crossingLevel,'#c0c5b6');
  box(38.09,crossingLevel+.37,-29.72,.12,.74,.83,'#516b70');
  world.sign(38.0,crossingLevel+.88,-29.74,1.0,.23,10,-Math.PI/2);
  world.sign(31.44,crossingLevel+.38,-31.65,.86,.23,9,Math.PI/2);
  // Illustrative office receiving point at the south end of the delivery route.
  box(34.19,crossingLevel+.34,-24.77,1.15,.69,.15,'#33454a');
  world.sign(34.19,crossingLevel+.59,-24.68,1.11,.18,8);

  // Internal garage lift guides and the Centergy One elevator.
  for(const x of [29.47,31.03])for(const z of [-30.89,-29.60])
    box(x,(deckLevel+crossingLevel)/2,z,.055,deckLevel-crossingLevel+.46,.055,'#657671');
  box(29.15,deckLevel-.07,-30.25,.36,.14,1.0,'#a9b2ac');
  // Internal Centergy One receiving floor, shaft and upper data-center floor, visible through the north facade on the tour.
  for(const y of [crossingLevel,dataCenterLevel]) {
    box(38.0,y-.09,-22.4,6,.18,2.6,'#aeb8b6');
    box(36.1,y+.42,-22.2,1.6,.84,.08,'#53666c');
  }
  for(const x of [35.32,36.88])box(x,(crossingLevel+dataCenterLevel)/2,-23.55,.08,dataCenterLevel-crossingLevel+.8,.08,'#657671');
  box(37.5,dataCenterLevel+.46,-22.35,.75,.92,.68,'#293840');
  for(let j=0;j<6;j++)box(37.5,dataCenterLevel+.11+j*.13,-22.71,.63,.08,.04,'#b3c3c6');
  box(37.5,dataCenterLevel+.15,-23.1,.9,.3,.68,'#526667');
  // Connect the mapped garage steps at the top and the access road at their foot.
  box(31.57,crossingLevel-.055,-34.48,.64,.11,.62,'#b8b5a9');
  ribbon([atlantaLines.stairs.at(-1),[33.65,-34.72]],.64,.10,pavement);
  ribbon([atlantaLines.plazaStairs.at(-1),[34.62,-26.32]],1.02,.10,pavement);

  for(const side of [-1,1]) {
    box(32+side*.63,crossingLevel+.45,-26.6,.08,.12,4.5,'#e0dfc9');
    for(let z=-28.7;z<-24.2;z+=.6)box(32+side*.63,crossingLevel+.22,z,.08,.5,.08,'#838e8c');
  }
  function railing(a,b,yA,yB) {
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const dx=(b[1]-a[1])*.032/length,dz=(a[0]-b[0])*.032/length;
    world.quad([a[0]+dx,yA+.27,a[1]+dz],[a[0]+dx,yA+.32,a[1]+dz],
               [b[0]+dx,yB+.32,b[1]+dz],[b[0]+dx,yB+.27,b[1]+dz],'#dde2d9');
    const posts=Math.ceil(length/.5);
    for(let i=0;i<=posts;i++){
      const f=i/posts;
      cyl(a[0]+(b[0]-a[0])*f,yA+(yB-yA)*f,a[1]+(b[1]-a[1])*f,.026,.3,'#787e7a',.026,5);
    }
  }
  for(const [path,width,reverse] of [[atlantaLines.stairs,.60,false],[atlantaLines.plazaStairs,.94,false]]) {
    const line=reverse?[...path].reverse():path;
    const lengths=line.slice(1).map(([x,z],i)=>Math.hypot(x-line[i][0],z-line[i][1]));
    const total=lengths.reduce((a,b)=>a+b,0);
    let walked=0;
    for(let j=0;j<lengths.length;j++){
      const a=line[j],b=line[j+1],length=lengths[j],steps=Math.ceil(length/.14);
      const height=t=>crossingLevel*(1-(walked+length*t)/total);
      const nx=(b[1]-a[1])/length,nz=(a[0]-b[0])/length;
      const at=(f,side,y)=>[a[0]+(b[0]-a[0])*f+nx*width*side,y,a[1]+(b[1]-a[1])*f+nz*width*side];
      for(let i=0;i<steps;i++){
        const f=i/steps,g=(i+1)/steps,y=height(f);
        world.quad(at(f,-.5,y),at(g,-.5,y),at(g,.5,y),at(f,.5,y),pavement);
        world.quad(at(g,-.5,y),at(g,.5,y),at(g,.5,height(g)),at(g,-.5,height(g)),'#928f84');
      }
      for(const sign of [-.5,.5])railing([a[0]+nx*width*sign,a[1]+nz*width*sign],[b[0]+nx*width*sign,b[1]+nz*width*sign],height(0),height(1));
      walked+=length;
    }
  }
  for(let i=1;i<apartmentPath.length;i++){
    const a=apartmentPath[i-1],b=apartmentPath[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    for(const sign of [-1,1]){
      const ox=(b[1]-a[1])/length*.53*sign,oz=(a[0]-b[0])/length*.53*sign;
      railing([a[0]+ox,a[1]+oz],[b[0]+ox,b[1]+oz],crossingLevel,crossingLevel);
    }
  }
  return garageSolids;
}
