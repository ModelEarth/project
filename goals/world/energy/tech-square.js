import { atlantaBuildings, atlantaLines } from './tech-square-map.js';

export const deckLevel = 4.9;
export const deliveryRoute = [
  [25, deckLevel, -39], [25, deckLevel, -34], [25, deckLevel, -30],
  [31.8, deckLevel, -30], [32, deckLevel, -24], [34.35, deckLevel, -24],
];
export const deliveryStart = deliveryRoute[0];
export const trafficLanes = [
  ...[-2.6,-1.3,0,1.3,2.6].map(offset => ({line:atlantaLines.westCarriageway, offset, heading:1})),
  ...[-2.6,-1.3,0,1.3,2.6].map(offset => ({line:atlantaLines.eastCarriageway, offset, heading:-1})),
];

export function highwayX(line, z) {
  const i = z < line[1][1] || line.length === 2 ? 0 : 1;
  const [x1,z1] = line[i], [x2,z2] = line[i+1];
  const t = Math.max(0, Math.min(1, (z-z1)/(z2-z1)));
  return x1 + (x2-x1)*t;
}

export function addTechSquare(world, lights) {
  const pavement='#98968b', asphalt='#323e47', lawn='#607e4d', brick='#936357';
  const box=(...args)=>world.box(...args);
  const glow=(...args)=>lights.box(...args);
  const cyl=(...args)=>world.cylinder(...args);
  function ribbon(line, width, y, color, offset=0) {
    for(let i=1;i<line.length;i++) {
      const [x1,z1]=line[i-1],[x2,z2]=line[i];
      const length=Math.hypot(x2-x1,z2-z1);
      if(!length)continue;
      const dx=-(z2-z1)/length, dz=(x2-x1)/length;
      const edge=(x,z,side)=>[x+dx*(offset+side*width/2),y,z+dz*(offset+side*width/2)];
      world.quad(edge(x1,z1,-1),edge(x2,z2,-1),edge(x2,z2,1),edge(x1,z1,1),color);
    }
  }
  function tree(x,z,y=0,size=1) {
    cyl(x,y,z,.12*size,1.6*size,'#61534a',.08*size,6);
    cyl(x,y+1.15*size,z,.9*size,1.75*size,'#567754',.4*size,8);
    cyl(x+.19*size,y+1.96*size,z,.72*size,1.2*size,'#789861',.08*size,8);
  }
  function lamp(x,z,y=0) {
    cyl(x,y,z,.055,1.65,'#415057',.035,6);
    box(x+.14,y+1.64,z,.31,.07,.19,'#415057');
    glow(x+.19,y+1.59,z,.16,.05,.13,'#ffe0a1',.85);
  }
  function building(bounds,height,wall,glass,crown=false) {
    const [x0,z0,x1,z1]=bounds;
    const x=(x0+x1)/2,z=(z0+z1)/2,w=x1-x0,d=z1-z0;
    box(x,height/2,z,w,height,d,wall);
    box(x,height+.12,z,w+.15,.26,d+.15,'#737f83');
    const rows=Math.floor(height/1.25);
    for(let floor=0;floor<rows;floor++) {
      const y=.78+floor*1.25;
      for(let along=x0+.5, i=0;along<x1-.3;along+=1.12,i++) {
        const lit=(i*13+floor*7)%17<5;
        for(const face of [z0-.018,z1+.018]) {
          box(along,y,face,.78,.72,.045,glass);
          if(lit)glow(along,y,face+(face<z0?-.029:.029),.64,.56,.035,'#efc98e',.66);
        }
      }
      for(let along=z0+.56, i=0;along<z1-.3;along+=1.24,i++) {
        for(const face of [x0-.018,x1+.018]) {
          box(face,y,along,.045,.72,.78,glass);
          if((i*7+floor*11)%19<4)glow(face+(face<x0?-.029:.029),y,along,.035,.56,.64,'#f0cf93',.61);
        }
      }
    }
    if(crown) {
      box(x,height+.85,z,w*.65,1.5,d*.62,'#4f6171');
      glow(x,height+1.6,z,w*.68,.15,d*.66,'#b9e6ff',.9);
    }
  }

  // Ground and retaining walls follow the edges of the two mapped carriageways.
  const roadStations = [-82,-10,-4,8,82];
  for(const [lanes,side,outer] of [[atlantaLines.westCarriageway,-1,-128],[atlantaLines.eastCarriageway,1,129]]){
    const line=roadStations.map(z=>[highwayX(lanes,z),z]);
    const edge=line.map(([x,z])=>[x+4.12*side,z]);
    for(let i=1;i<edge.length;i++){
      const [x0,z0]=edge[i-1], [x1,z1]=edge[i];
      const a=[outer,0,z0], b=[x0,0,z0], c=[x1,0,z1], d=[outer,0,z1];
      if(side<0)world.quad(d,c,b,a,'#7f8477');
      else world.quad(a,b,c,d,'#84877b');
      world.quad(b,c,[x1,-5,z1],[x0,-5,z0],'#92958d');
    }
    ribbon(line,7.6,-4.96,asphalt);
    for(let z=-80;z<81;z+=4)for(const offset of [-1.95,-.65,.65,1.95]) {
      box(highwayX(lanes,z)+offset,-4.93,z,.065,.025,1.5,'#cdd0bd');
    }
  }
  box(9,-5.42,0,25,.85,165,'#51565a');
  box(7,-.35,.07,24.2,.7,11.8,'#969c92');
  for(const side of [-1,1]) {
    box(7,.1,side*4.15,24,.22,3.45,lawn);
    box(7,.24,side*5.94,24,.34,.15,'#c6c1a7');
    for(const x of [-3,1,5,9,13,17]) {
      tree(x,side*4.83,.22,.76);
      lamp(x+1.7,side*3.18,.22);
      box(x+1.06,.41,side*3.85,.82,.14,.28,'#8b6547');
      box(x+1.06,.24,side*3.85,.58,.29,.1,'#535754');
    }
  }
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

  building(atlantaBuildings.centergy,15.9,brick,'#40677c');
  building(atlantaBuildings.student,24.5,'#999f9c','#4f687e',true);
  building(atlantaBuildings.research,5.85,'#a8856c','#4c7689');
  building(atlantaBuildings.midcity,8,'#a38069','#577286');
  building(atlantaBuildings.george,17,'#638092','#3c657e',true);
  building(atlantaBuildings.scheller,4.7,'#9b6651','#4b6975');
  building(atlantaBuildings.architectureEast,4.2,'#925a48','#63706f');
  building(atlantaBuildings.architectureWest,3.8,'#965d4b','#63706f');
  building([21,5,51,20],8.8,'#8c7166','#426375');
  building([61,29,85,54],24,'#567587','#3c667f',true);
  for(const [x,z,w,d,h] of [[100,-21,11,13,33],[113,-45,10,12,44],[118,13,12,13,36],[106,34,10,13,30],[104,-59,12,12,31],[120,-12,9,10,24]]) {
    building([x-w/2,z-d/2,x+w/2,z+d/2],h,'#536777','#36556d',true);
  }

  // West-campus quads and paths.
  for(const [x,z] of [[-42,11],[-70,-15],[-92,8]]) {
    box(x,.04,z,23,.08,12,lawn);
    box(x,.1,z,23,.05,.65,pavement);
    box(x,.1,z,.65,.05,12,pavement);
    for(const side of [-1,1])for(let i=-9;i<=9;i+=4.5)tree(x+i,z+side*5,.1,1.13);
  }
  for(const [x,z] of [[-33,9],[-51,-13],[-71,12],[-97,-12]]) {
    building([x-6,z-3,x+6,z+3],4.3,'#9c6350','#617978');
    world.roof(x,4.33,z,12.4,6.4,1.3,'#64514c');
  }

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

  // Centergy's open-sided parking structure and roof-level solar tarps.
  const [x0,z0,x1,z1]=atlantaBuildings.deck;
  const deckX=(x0+x1)/2,deckZ=(z0+z1)/2;
  for(let level=0;level<=4;level++) {
    const y=level*deckLevel/4;
    box(deckX,y-.11,deckZ,x1-x0,.22,z1-z0,'#969791');
    box(x0+.16,y+.22,deckZ,.2,.32,z1-z0,'#7e8787');
    const eastEnd=level===4?-31:z1;
    box(x1-.16,y+.22,(z0+eastEnd)/2,.2,.32,eastEnd-z0,'#7e8787');
  }
  for(const x of [x0+.2,x1-.2])for(let z=z0+.4;z<z1;z+=3.1)box(x,deckLevel/2,z,.33,deckLevel,.33,'#b9b4a4');
  for(const z of [-46,-39,-34]) {
    for(const x of [19,30])for(const side of [-1,1])cyl(x,deckLevel,z+side*2.05,.07,2.5,'#879b9a',.05,7);
    function tarp(u,v,dy=0) { return [24.5+u*5.5,deckLevel+2.1+.34*u*v+.27*u*u+dy,z+v*2.1]; }
    for(let i=0;i<12;i++)for(let j=0;j<5;j++) {
      const u=i/6-1,v=j*.4-1;
      world.quad(tarp(u,v+.4),tarp(u+1/6,v+.4),tarp(u+1/6,v),tarp(u,v),'#a1c3c4');
      world.quad(tarp(u+.009,v+.392,.025),tarp(u+.156,v+.392,.025),tarp(u+.156,v+.009,.025),tarp(u+.009,v+.009,.025),j%2?'#32637b':'#244b62');
    }
    for(let i=0;i<7;i++)box(19.9+i*1.48,deckLevel+.025,z,.035,.025,3.9,'#d1c6a0');
  }
  // Loading vehicle with open rear doors. The large pack moves from its cargo floor.
  box(25,deckLevel+.76,-40.85,2.1,.24,2.65,'#899b9c');
  box(25,deckLevel+1.95,-40.98,2.12,.14,2.35,'#c1cbca');
  box(25,deckLevel+1.22,-42.25,2.14,1.4,.35,'#aeb9b6');
  box(25,deckLevel+1.36,-42.57,1.63,.46,.14,'#345865');
  for(const side of [-1,1]) {
    box(25+side*1.04,deckLevel+1.32,-41.1,.10,1.16,2.3,'#80979b');
    box(25+side*1.18,deckLevel+1.28,-39.3,.1,1.14,.65,'#c1cbca');
    for(const z of [-42,-40.05])box(25+side*.96,deckLevel+.37,z,.27,.72,.76,'#26333c');
  }
  for(const [x,z,color] of [[20.5,-46,'#c19269'],[28.2,-46,'#778f9b'],[20.4,-35,'#878b9c'],[28.3,-34,'#8ca69d']]) {
    box(x,deckLevel+.48,z,1.33,.67,2.6,color);
    box(x,deckLevel+.93,z-.16,1.1,.36,1.34,'#426373');
    for(const side of [-1,1])for(const dz of [-.83,.82])box(x+side*.63,deckLevel+.29,z+dz,.21,.51,.52,'#25313a');
  }

  // Mapped crossing and access stairs. Landings toward the apartment are simplified.
  ribbon(atlantaLines.walkway,1.55,deckLevel,'#c0c5b6');
  box(32,deckLevel-.14,-27,.96,.27,6.8,'#aeb8b6');
  box(28.55,deckLevel-.14,-30,7.1,.27,1.5,'#aeb8b6');
  box(33.15,deckLevel-.14,-24,2.6,.27,1.5,'#aeb8b6');
  ribbon([[31.4,-29],[32,-28.2],[38.2,-28.55]],1.1,deckLevel,'#c0c5b6');
  for(const side of [-1,1]) {
    box(32+side*.63,deckLevel+.45,-26.6,.08,.12,4.5,'#e0dfc9');
    for(let z=-28.7;z<-24.2;z+=.6)box(32+side*.63,deckLevel+.22,z,.08,.5,.08,'#838e8c');
  }
  for(const [line,width,top] of [[atlantaLines.stairs,.64,1.15],[atlantaLines.plazaStairs,1.03,3.2]]) {
    const [x,z0]=line[0], z1=line===atlantaLines.stairs?line[1][1]:line.at(-1)[1];
    const count=line===atlantaLines.stairs?10:22;
    for(let i=0;i<count;i++) {
      const height=top*(1-i/count);
      box(x,height/2,z0+(z1-z0)*(i+.5)/count,width,height,Math.abs(z1-z0)/count+.014,pavement);
    }
  }
}
