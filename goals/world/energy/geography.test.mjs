import test from 'node:test';
import assert from 'node:assert/strict';
import {landmarks, atlantaLines, deckBounds} from './tech-square-map.js';
import {highwayX, deliveryStart, pickupBays, deckLevel, crossingLevel, routeFrom, apartmentPath, officeLift, dataCenterLevel} from './tech-square.js';

function area(ring) {
  return ring.reduce((sum,[x,z],i) => {
    const [nextX,nextZ] = ring[(i+1)%ring.length];
    return sum+(x*nextZ-z*nextX)/2;
  },0);
}

test('roofs cover each mapped footprint and leave courtyard holes open', () => {
  for (const [id,,height,,rings,indices] of landmarks) {
    const points=rings.flat();
    const footprint=rings.reduce((sum,ring)=>sum+area(ring),0);
    assert.ok(height>0 && footprint>0, String(id));
    let roof=0;
    for (let i=0;i<indices.length;i+=3) {
      const tri=indices.slice(i,i+3).map(index=>points[index]);
      roof+=Math.abs(area(tri));
    }
    assert.ok(Math.abs(roof-footprint)<.02, String(id));
  }
});

test('both carriageways curve through the district and the pickup sits inside the garage', () => {
  const {eastCarriageway:east,westCarriageway:west}=atlantaLines;
  for(const z of [-75,-45,0,45,75])assert.ok(highwayX(west,z)<highwayX(east,z));
  assert.ok(highwayX(east,70)-highwayX(east,0)>5);
  const [x,,z]=deliveryStart;
  assert.ok(x>deckBounds[0] && x<deckBounds[2] && z>deckBounds[1] && z<deckBounds[3]);
});

test('each rooftop pickup descends to Level 5 before crossing the road; the apartment spur meets the footprint', () => {
  assert.ok(deckLevel>crossingLevel && crossingLevel>0);
  for(const bay of pickupBays) {
    const route=routeFrom(bay);
    assert.deepEqual(route[0],[bay[0],deckLevel,bay[1]]);
    const crossing=route.findIndex(p=>p[1]===crossingLevel);
    assert.ok(crossing>0);
    assert.equal(route[crossing][0],route[crossing-1][0]);
    assert.equal(route[crossing][2],route[crossing-1][2]);
    const roadZ=atlantaLines.sixth[0][1];
    assert.ok(route[crossing][2]<roadZ && route.at(-1)[2]>roadZ);
    assert.ok(route.slice(crossing,-2).every(p=>p[1]===crossingLevel));
    assert.deepEqual(route.at(-2),[officeLift[0],dataCenterLevel,officeLift[1]]);
    assert.ok(route.at(-1)[1]===dataCenterLevel);
  }
  const [, , , , [outline]]=landmarks.find(row=>row[0]===536884432);
  const [x,z]=apartmentPath.at(-1);
  let inside=false;
  for(let i=0;i<outline.length;i++){
    const [ax,az]=outline[i],[bx,bz]=outline[(i+1)%outline.length];
    if((az>z)!==(bz>z) && x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside;
  }
  assert.ok(inside);
});
