import test from 'node:test';
import assert from 'node:assert/strict';
import {d1} from './d1.js';
import {ensureSchema} from '../promo-api.js';
import {attributeReferral,creditReferral,referralOverview,setWallet,requestWithdrawal,refCodeFor,resetRateCache,HOLD_DAYS} from '../referral-api.js';
import {handleWithdrawalCallback} from '../referral-bot.js';
import {normalizeTonAddress} from '../ton-address.js';

const DAY=86400000,RAW='0:'+'ab'.repeat(32);
const price=usd=>async()=>new Response(JSON.stringify({rates:{TON:{prices:{USD:usd}}}}));
async function setup(){
  resetRateCache();
  const env={DB:d1(),STAR_USD:'0.013',ADMIN_USER_IDS:'900'};await ensureSchema(env);
  const now=Date.now();
  for(const [id,name,age] of [['1','Ana',30],['2','Ben',1],['3','Cy',1],['900','Owner',99]])env.DB.raw.prepare('INSERT INTO users (id,profile,created_at,last_seen_at) VALUES (?,?,?,?)').run(id,JSON.stringify({firstName:name,username:name.toLowerCase()}),now-age*DAY,now);
  return env;
}

test('TON addresses: raw and friendly forms normalise to UQ…, bad ones are refused',()=>{
  const friendly=normalizeTonAddress(RAW);
  assert.match(friendly,/^UQ[A-Za-z0-9_-]{46}$/);
  assert.equal(normalizeTonAddress(friendly),friendly);
  assert.equal(normalizeTonAddress(friendly.slice(0,-1)+(friendly.endsWith('A')?'B':'A')),null);
  assert.equal(normalizeTonAddress('hello'),null);
});

test('a new friend is attributed once; old accounts and self-referrals are not',async()=>{
  const env=await setup(),code=await refCodeFor(env,'1');
  assert.ok(await attributeReferral(env,'2','ref_'+code));
  assert.ok(!await attributeReferral(env,'2','ref_'+code),'only once');
  assert.ok(!await attributeReferral(env,'1','ref_'+code),'not yourself');
  const other=await refCodeFor(env,'2');
  assert.ok(!await attributeReferral(env,'1','ref_'+other),'Ana is 30 days old');
  assert.ok(!await attributeReferral(env,'3','ref_nope1'));
});

test('25% of each purchase, held 21 days, shown in TON, withdrawn from 1 TON',async()=>{
  const env=await setup(),code=await refCodeFor(env,'1'),now=Date.now();
  await attributeReferral(env,'2','ref_'+code);
  assert.equal(await creditReferral(env,{user_id:'3',stars:500,kind:'credits'},'c0'),null,'Cy was not referred');
  const credit=await creditReferral(env,{user_id:'2',stars:1000,kind:'premium'},'c1',now);
  assert.equal(credit.reward,250);assert.equal(credit.referrerId,'1');
  assert.equal(await creditReferral(env,{user_id:'2',stars:1000,kind:'premium'},'c1',now),null,'same payment once');
  let view=await referralOverview(env,{id:'1'},{now,fetcher:price(2.6)});
  assert.equal(view.pending,250);assert.equal(view.available,0);assert.equal(view.friendCount,1);assert.equal(view.friends[0].name,'Ben');
  // Too early: nothing unlocked yet; no wallet.
  assert.equal((await requestWithdrawal(env,{id:'1'},{now,fetcher:price(2.6)})).body.reason,'wallet');
  await setWallet(env,{id:'1'},RAW);
  assert.equal((await requestWithdrawal(env,{id:'1'},{now,fetcher:price(2.6)})).body.reason,'minimum');
  // After 21 days: 250 stars × $0.013 = $3.25 = 1.25 TON at $2.60.
  const later=now+HOLD_DAYS*DAY+1000;resetRateCache();
  view=await referralOverview(env,{id:'1'},{now:later,fetcher:price(2.6)});
  assert.equal(view.available,250);assert.equal(view.pending,0);
  const sent=[];const notify=async w=>{sent.push(w);return [{chat_id:'900',message_id:7}];};
  const result=await requestWithdrawal(env,{id:'1'},{now:later,fetcher:price(2.6),notify});
  assert.equal(result.status,200);assert.equal(result.body.withdrawal.ton,1.25);assert.equal(sent[0].address,normalizeTonAddress(RAW));
  assert.equal((await requestWithdrawal(env,{id:'1'},{now:later,fetcher:price(2.6)})).body.reason,'pending');
  view=await referralOverview(env,{id:'1'},{now:later,fetcher:price(2.6)});assert.equal(view.available,0);
  return result.body.withdrawal.id;
});

test('owner buttons: Reject returns the balance, Sent completes; others cannot decide',async()=>{
  const env=await setup(),code=await refCodeFor(env,'1'),now=Date.now();
  await attributeReferral(env,'2','ref_'+code);await creditReferral(env,{user_id:'2',stars:1000,kind:'premium'},'c1',now-22*DAY);
  await setWallet(env,{id:'1'},RAW);
  const calls=[],bot=async(_,method,body)=>{calls.push([method,body]);return {message_id:1};};
  const {body:{withdrawal}}=await requestWithdrawal(env,{id:'1'},{fetcher:price(2.6)});
  await handleWithdrawalCallback(env,bot,{id:'q1',from:{id:5,username:'someone'},data:'wd:paid:'+withdrawal.id});
  assert.equal((await env.DB.prepare('SELECT status FROM referral_withdrawals').first()).status,'pending');
  await handleWithdrawalCallback(env,bot,{id:'q2',from:{id:900},data:'wd:no:'+withdrawal.id,message:{chat:{id:900},message_id:3}});
  assert.equal((await env.DB.prepare('SELECT status FROM referral_withdrawals').first()).status,'rejected');
  assert.equal((await referralOverview(env,{id:'1'},{fetcher:price(2.6)})).available,250,'back in the balance');
  assert.ok(calls.some(([m,b])=>m==='sendMessage'&&b.chat_id==='1'&&/declined/.test(b.text)));
  const again=await requestWithdrawal(env,{id:'1'},{fetcher:price(2.6)});
  await handleWithdrawalCallback(env,bot,{id:'q3',from:{id:900},data:'wd:paid:'+again.body.withdrawal.id});
  const row=await env.DB.prepare("SELECT status FROM referral_withdrawals WHERE id=?").bind(again.body.withdrawal.id).first();
  assert.equal(row.status,'paid');
  assert.ok(calls.some(([m,b])=>m==='sendMessage'&&b.chat_id==='1'&&/on its way/.test(b.text)));
});
