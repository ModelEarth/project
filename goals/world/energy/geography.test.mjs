import test from 'node:test';
import assert from 'node:assert/strict';
import {landmarks, atlantaLines, deckBounds} from './tech-square-map.js';
import {highwayX, deliveryStart} from './tech-square.js';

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
