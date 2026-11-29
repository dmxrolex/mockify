import test from 'node:test';
import assert from 'node:assert/strict';
import {d1} from './d1.js';
import {cutoutRequest,CUTOUT_DAILY_LIMIT} from '../cutout-api.js';

const premium=account=>account.premium;
const images=(fail)=>({input(){return {transform(options){assert.deepEqual(options,{segment:'foreground'});return {async output(){if(fail)throw Error(fail);return {response:()=>new Response('png')};}};}};}});
const post=()=>new Request('https://x/api/cutout',{method:'POST',headers:{'Content-Type':'image/jpeg'},body:new Uint8Array([1,2,3])});
const user={id:'7'};

test('premium only, then BiRefNet output as PNG',async()=>{
  const env={DB:d1(),IMAGES:images()};
  assert.equal((await cutoutRequest(post(),env,user,{premium:false},premium)).status,402);
  const ok=await cutoutRequest(post(),env,user,{premium:true},premium);
  assert.equal(ok.status,200);assert.equal(ok.headers.get('Content-Type'),'image/png');assert.equal(await ok.text(),'png');
});
test('daily cap, refunds on failure, and the monthly free limit',async()=>{
  const env={DB:d1(),IMAGES:images('ERROR 9422: limit')};
  const res=await cutoutRequest(post(),env,user,{premium:true},premium);
  assert.equal(res.status,503);assert.equal((await res.json()).reason,'quota');
  env.IMAGES=images();
  for(let i=0;i<CUTOUT_DAILY_LIMIT;i++)assert.equal((await cutoutRequest(post(),env,user,{premium:true},premium)).status,200);
  assert.equal((await cutoutRequest(post(),env,user,{premium:true},premium)).status,429);
  assert.equal((await cutoutRequest(post(),{DB:env.DB},user,{premium:true},premium)).status,503);
});
