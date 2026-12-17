import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.__APP_BUILD__='build-a';
const store=new Map();
globalThis.localStorage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,String(value)),removeItem:key=>store.delete(key)};
const {checkForUpdate,rememberResume,pendingResume,clearResume,recoverable}=await import('../app-update.js');

test('an update is found only when the published build differs',async()=>{
  globalThis.fetch=async()=>({ok:true,json:async()=>({build:'build-a'})});
  assert.equal(await checkForUpdate({force:true}),false);
  globalThis.fetch=async()=>({ok:true,json:async()=>({build:'build-b'})});
  assert.equal(await checkForUpdate({force:true}),true);
  globalThis.fetch=async()=>{throw new Error('offline');};
  assert.equal(await checkForUpdate({force:true}),false);
});

test('the draft to reopen survives the reload until it is used',()=>{
  rememberResume('draft-1');
  assert.equal(pendingResume(),'draft-1');
  assert.equal(pendingResume(),'draft-1');
  clearResume();
  assert.equal(pendingResume(),null);
  store.set('mockify.resume',JSON.stringify({draftId:'old',at:Date.now()-60*60*1000}));
  assert.equal(pendingResume(),null);
});

test('a tool file that cannot load shows the fallback instead of throwing',async()=>{
  const fallback=()=>null;
  assert.equal((await recoverable(()=>Promise.reject(new TypeError('Failed to fetch dynamically imported module')),fallback)()).default,fallback);
  assert.equal((await recoverable(()=>Promise.resolve(undefined),fallback)()).default,fallback);
  const real={default:()=>'tool'};
  assert.equal(await recoverable(()=>Promise.resolve(real),fallback)(),real);
});
