import test from 'node:test';
import assert from 'node:assert/strict';
import {d1} from './d1.js';
import {chargeLocalVideo} from '../worker.js';
test('device export debits once per page, even on lost replies',async()=>{
  const db=d1();
  db.raw.exec("INSERT INTO users(id,profile,created_at,last_seen_at,credits) VALUES ('u','{}',0,0,3.5)");
  const charge=(id,account={})=>chargeLocalVideo(db,'u',id,'high',account);
  await charge('first');
  await charge('first');
  assert.equal(db.raw.prepare('SELECT credits FROM users').get().credits,0);
  await assert.rejects(charge('second'),/insufficient_credits/);
  await charge('second',{subscription:{expiresAt:Date.now()+60000}});
  assert.equal(db.raw.prepare('SELECT count(*) AS n FROM export_charges').get().n,2);
});
