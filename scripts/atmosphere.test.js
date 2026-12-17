import test from 'node:test';
import assert from 'node:assert/strict';
import {atmosphereOf,atmospheres,sceneAtmosphere} from '../atmosphere.js';

test('atmosphere settings fall back to safe defaults',()=>{
  assert.deepEqual(atmosphereOf(undefined),{kind:'none',amount:50,color:'#ffffff',front:false});
  assert.equal(atmosphereOf({kind:'bogus'}).kind,'none');
  assert.equal(atmosphereOf({kind:'dust'}).color,atmospheres.dust.color);
  assert.equal(atmosphereOf({kind:'snow',amount:400}).amount,100);
  for(const kind of Object.values(sceneAtmosphere))assert.ok(atmospheres[kind]);
});
