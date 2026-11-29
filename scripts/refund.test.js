import test from 'node:test';
import assert from 'node:assert/strict';
import {d1} from './d1.js';
import {ensureSchema} from '../promo-api.js';
import {applyRefund} from '../payments.js';
import {attributeReferral,creditReferral,referralOverview,setWallet,requestWithdrawal,refCodeFor,decideWithdrawal,resetRateCache} from '../referral-api.js';
import {handleReferralRefund} from '../referral-bot.js';
import {extendMonths} from '../subscription-model.js';

const DAY=86400000,price=usd=>async()=>new Response(JSON.stringify({rates:{TON:{prices:{USD:usd}}}}));
async function setup(){
  resetRateCache();
  const env={DB:d1(),STAR_USD:'0.013',ADMIN_USER_IDS:'900'};await ensureSchema(env);const now=Date.now();
  for(const [id,age] of [['1',30],['2',1],['900',99]])env.DB.raw.prepare('INSERT INTO users (id,profile,created_at,last_seen_at) VALUES (?,?,?,?)').run(id,JSON.stringify({firstName:'U'+id}),now-age*DAY,now);
  await attributeReferral(env,'2','ref_'+await refCodeFor(env,'1'));
  await setWallet(env,{id:'1'},'0:'+'ab'.repeat(32));
  env.calls=[];env.bot=async(_,method,body)=>{env.calls.push([method,body]);return {message_id:1};};
  return env;
}
// A paid order with its receipt, as applyPayment leaves it, plus the referral credit.
async function buy(env,{id,kind='credits',stars=1000,credits=1000,months=0,ago=0}){
  const at=Date.now()-ago*DAY;
  env.DB.raw.prepare("INSERT INTO payment_orders (id,user_id,product_id,kind,stars,credits,months,status,created_at,paid_at) VALUES (?,?,?,?,?,?,?,'paid',?,?)").run(id,'2','p',kind,stars,credits,months,at,at);
  env.DB.raw.prepare('INSERT INTO payment_receipts (charge_id,order_id,user_id,stars,applied,paid_at) VALUES (?,?,?,?,1,?)').run('ch-'+id,id,'2',stars,at);
  if(kind==='credits')env.DB.raw.prepare('UPDATE users SET credits=credits+? WHERE id=?').run(credits,'2');
  await creditReferral(env,{user_id:'2',stars,kind},'ch-'+id,at);
}
const refund=async(env,id)=>{const result=await applyRefund(env,'ch-'+id);if(result&&!result.already)await handleReferralRefund(env,env.bot,'ch-'+id);return result;};
const view=env=>referralOverview(env,{id:'1'},{fetcher:price(2.6)});

test('refund within the lock: stars come back off (never below 0) and the 25% simply disappears',async()=>{
  const env=await setup();await buy(env,{id:'a'});
  env.DB.raw.prepare('UPDATE users SET credits=300 WHERE id=?').run('2');// 700 already spent
  assert.equal((await view(env)).pending,250);
  await refund(env,'a');
  assert.equal(env.DB.raw.prepare('SELECT credits FROM users WHERE id=?').get('2').credits,0);
  const after=await view(env);assert.equal(after.pending,0);assert.equal(after.total,0);
  assert.ok(env.calls.some(([m,b])=>m==='sendMessage'&&b.chat_id==='1'&&/refunded/.test(b.text)));
  assert.equal((await refund(env,'a')).already,true,'twice is harmless');
});

test('refunded Premium shortens the subscription by its months',async()=>{
  const env=await setup(),until=Date.now()+90*DAY;
  env.DB.raw.prepare('UPDATE users SET subscription_expires_at=? WHERE id=?').run(until,'2');
  await buy(env,{id:'p',kind:'premium',stars:149,credits:0,months:3});
  await refund(env,'p');
  const expires=env.DB.raw.prepare('SELECT subscription_expires_at FROM users WHERE id=?').get('2').subscription_expires_at;
  assert.ok(Math.abs(expires-Math.max(Date.now(),extendMonths(until,-3)))<5000);
});

test('refund while a withdrawal waits: it shrinks, or is cancelled under 1 TON',async()=>{
  const env=await setup();await buy(env,{id:'a',ago:30});await buy(env,{id:'b',ago:30});// 2 × 250⭐ = 2.5 TON
  let {body:{withdrawal}}=await requestWithdrawal(env,{id:'1'},{fetcher:price(2.6),notify:async()=>[{chat_id:'900',message_id:7}]});
  assert.equal(withdrawal.ton,2.5);
  await refund(env,'a');
  let row=env.DB.raw.prepare('SELECT * FROM referral_withdrawals WHERE id=?').get(withdrawal.id);
  assert.equal(row.status,'pending');assert.equal(row.ton,1.25);
  assert.ok(env.calls.some(([m,b])=>m==='editMessageText'&&/Reduced/.test(b.text)&&b.reply_markup),'owner sees the new amount, buttons kept');
  // Now refund the other: under 1 TON, so the withdrawal is cancelled and nothing is left.
  await refund(env,'b');
  row=env.DB.raw.prepare('SELECT * FROM referral_withdrawals WHERE id=?').get(withdrawal.id);
  assert.equal(row.status,'rejected');assert.equal((await view(env)).available,0);
});

test('refund after payout: a negative entry comes off future earnings',async()=>{
  const env=await setup();await buy(env,{id:'a',ago:30});await buy(env,{id:'b',ago:30});
  const {body:{withdrawal}}=await requestWithdrawal(env,{id:'1'},{fetcher:price(2.6)});
  await decideWithdrawal(env,withdrawal.id,'paid');
  await refund(env,'a');
  let v=await view(env);assert.equal(v.available,-250);assert.equal(v.total,250);
  await buy(env,{id:'c',ago:30});await buy(env,{id:'d',ago:30});// +500⭐ later
  v=await view(env);assert.equal(v.available,250,'the debt is taken from new earnings');
});
