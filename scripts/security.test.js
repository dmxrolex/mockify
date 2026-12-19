import test from 'node:test';
import assert from 'node:assert/strict';
import {d1} from './d1.js';
import {isOwner} from '../promo-api.js';
import {rateLimited} from '../worker.js';
import {lowPowerDevice,constrainedVideoDevice} from '../perf-mode.js';

test('owner: matched by username once, then pinned to that account id',async()=>{
  const env={DB:d1()};
  assert.ok(!await isOwner(env,{id:'5',username:'someone'}));
  assert.ok(await isOwner(env,{id:'7',username:'DMX_ROLEX'}),'first sign-in with the username pins id 7');
  assert.ok(!await isOwner(env,{id:'9',username:'dmx_rolex'}),'a later account taking the username is refused');
  assert.ok(await isOwner(env,{id:'7',username:'renamed'}),'the owner keeps access after renaming');
  assert.ok(await isOwner({DB:d1(),ADMIN_USER_IDS:'3'},{id:'3'}));
  assert.ok(!await isOwner({DB:d1(),ADMIN_USER_IDS:'3'},{id:'7',username:'DMX_ROLEX'}));
});

test('rate limit: a burst is stopped, a new window starts fresh',()=>{
  const now=1e6;
  for(let i=0;i<40;i++)assert.equal(rateLimited('u1:/x',40,60000,now),false);
  assert.equal(rateLimited('u1:/x',40,60000,now),true);
  assert.equal(rateLimited('u2:/x',40,60000,now),false,'other users unaffected');
  assert.equal(rateLimited('u1:/x',40,60000,now+61000),false);
});

test('low-power detection follows Telegram Android’s performance class',()=>{
  const ua=cls=>`Mozilla/5.0 (Linux; Android 13) Telegram-Android/11.4.2 (Samsung SM-A135F; Android 13; SDK 33; ${cls})`;
  assert.equal(lowPowerDevice(ua('LOW'),{}),true);
  assert.equal(lowPowerDevice(ua('AVERAGE'),{deviceMemory:2}),false,'Telegram’s class wins');
  assert.equal(lowPowerDevice('Mozilla/5.0 (iPhone)',{deviceMemory:2}),true);
  assert.equal(lowPowerDevice('Mozilla/5.0 (iPhone)',{hardwareConcurrency:6}),false);
  assert.equal(constrainedVideoDevice(ua('LOW'),{}),true);
  assert.equal(constrainedVideoDevice(ua('AVERAGE'),{}),true,'mid-range Android WebView stays at 30 fps');
  assert.equal(constrainedVideoDevice(ua('HIGH'),{}),false,'flagship Android keeps 60 fps');
  assert.equal(constrainedVideoDevice('Mozilla/5.0 (Linux; Android 14; Pixel 6; wv) AppleWebKit/537.36',{}),true);
  assert.equal(constrainedVideoDevice('Mozilla/5.0 (iPhone)',{hardwareConcurrency:6}),false);
});
