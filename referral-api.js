// Mockify's own referral program. A friend opens Mockify through your link; whenever they buy
// stars or Premium, you earn 25% of the Stars they paid. Earnings are kept in Stars and shown
// in TON at today's rate (Stars → USD at the Star rate, USD → TON at the live TON price), so
// their TON value moves with the market. Each earning unlocks 21 days after the purchase;
// from 1 TON you can withdraw to your connected wallet. The owner gets a bot message with the
// address and amount, sends it, and taps Sent (or Reject, which returns it to the balance).
import {normalizeTonAddress} from './ton-address.js';

export const REFERRAL_SHARE=.25,HOLD_DAYS=21,MIN_WITHDRAW_TON=1;
const DAY=86400000,RATE_TTL=10*60000;
export const starUsd=env=>Number(env.STAR_USD)>0?Number(env.STAR_USD):.013;

const schema=[
  'ALTER TABLE users ADD COLUMN ref_code TEXT','ALTER TABLE users ADD COLUMN referred_by TEXT',
  'ALTER TABLE users ADD COLUMN referred_at INTEGER','ALTER TABLE users ADD COLUMN ton_address TEXT',
  'CREATE UNIQUE INDEX IF NOT EXISTS users_ref_code ON users(ref_code)',
  'CREATE INDEX IF NOT EXISTS users_referred_by ON users(referred_by)',
  "CREATE TABLE IF NOT EXISTS referral_earnings (id TEXT PRIMARY KEY, referrer_id TEXT NOT NULL, referee_id TEXT NOT NULL, kind TEXT NOT NULL, stars_spent INTEGER NOT NULL, reward_stars REAL NOT NULL, created_at INTEGER NOT NULL, available_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'active', withdrawal_id TEXT)",
  'CREATE INDEX IF NOT EXISTS referral_earnings_referrer ON referral_earnings(referrer_id, available_at)',
  'CREATE INDEX IF NOT EXISTS referral_earnings_withdrawal ON referral_earnings(withdrawal_id)',
  "CREATE TABLE IF NOT EXISTS referral_withdrawals (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, stars REAL NOT NULL, ton REAL NOT NULL, ton_usd REAL NOT NULL, address TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, messages TEXT)",
  'CREATE INDEX IF NOT EXISTS referral_withdrawals_user ON referral_withdrawals(user_id, created_at)',
  'CREATE TABLE IF NOT EXISTS app_cache (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)',
];
const ready=new WeakMap();
export function ensureReferralSchema(env){
  let pending=ready.get(env.DB);
  if(!pending){pending=(async()=>{for(const sql of schema){try{await env.DB.prepare(sql).run();}catch(error){if(!/duplicate column|already exists/i.test(String(error?.message)))throw error;}}})().catch(error=>{ready.delete(env.DB);throw error;});ready.set(env.DB,pending);}
  return pending;
}

// ---- TON price: tonapi, then CoinGecko; cached 10 minutes in memory and in D1 -------------
let memoryRate=null;
async function fetchTonUsd(fetcher){
  const sources=[['https://tonapi.io/v2/rates?tokens=ton&currencies=usd',data=>data?.rates?.TON?.prices?.USD],
    ['https://api.coingecko.com/api/v3/simple/price?ids=the-open-network&vs_currencies=usd',data=>data?.['the-open-network']?.usd]];
  for(const [url,read] of sources){try{const response=await fetcher(url,{headers:{accept:'application/json'},signal:AbortSignal.timeout(4000)});if(!response.ok)continue;const value=Number(read(await response.json()));if(value>0&&value<10000)return value;}catch{}}
  return null;
}
export async function tonUsd(env,{now=Date.now(),fetcher=fetch}={}){
  if(memoryRate&&now-memoryRate.at<RATE_TTL)return memoryRate.value;
  const cached=await env.DB.prepare("SELECT value,updated_at FROM app_cache WHERE key='ton_usd'").first();
  if(cached&&now-cached.updated_at<RATE_TTL){memoryRate={value:Number(cached.value),at:cached.updated_at};return memoryRate.value;}
  const fresh=await fetchTonUsd(fetcher);
  if(fresh){memoryRate={value:fresh,at:now};await env.DB.prepare("INSERT INTO app_cache (key,value,updated_at) VALUES ('ton_usd',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").bind(String(fresh),now).run();return fresh;}
  return cached?Number(cached.value):null;// a stale price beats none; withdrawals still need one
}
export const starsToTon=(stars,env,rate)=>rate?stars*starUsd(env)/rate:0;
export const formatTon=value=>{const n=Number(value)||0;return n>=100?n.toFixed(1):n>=1?n.toFixed(2):n.toFixed(3);};
export const resetRateCache=()=>{memoryRate=null;};

// ---- codes and attribution ------------------------------------------------------------------
const alphabet='abcdefghjkmnpqrstuvwxyz23456789';
export async function refCodeFor(env,userId){
  await ensureReferralSchema(env);
  for(let attempt=0;attempt<6;attempt++){
    const row=await env.DB.prepare('SELECT ref_code FROM users WHERE id=?').bind(String(userId)).first();
    if(!row)return null;if(row.ref_code)return row.ref_code;
    const bytes=crypto.getRandomValues(new Uint8Array(7)),code=[...bytes].map(b=>alphabet[b%alphabet.length]).join('');
    try{await env.DB.prepare('UPDATE users SET ref_code=? WHERE id=? AND ref_code IS NULL').bind(code,String(userId)).run();}catch{}
  }
  return null;
}
// Only new accounts (first seen in the last 7 days, nothing bought yet) can be referred, once.
export async function attributeReferral(env,userId,startParam,now=Date.now()){
  const match=/^ref_([a-z0-9]{5,12})$/.exec(String(startParam??''));if(!match)return false;
  await ensureReferralSchema(env);
  const referrer=await env.DB.prepare('SELECT id,referred_by FROM users WHERE ref_code=?').bind(match[1]).first();
  if(!referrer||referrer.id===String(userId)||referrer.referred_by===String(userId))return false;
  const result=await env.DB.prepare("UPDATE users SET referred_by=?,referred_at=? WHERE id=? AND referred_by IS NULL AND created_at>? AND NOT EXISTS (SELECT 1 FROM payment_orders WHERE user_id=? AND status='paid')").bind(referrer.id,now,String(userId),now-7*DAY,String(userId)).run();
  return result.meta.changes>0;
}

// After a purchase is applied: 25% of the Stars paid goes to the referrer (once per payment).
export async function creditReferral(env,order,chargeId,now=Date.now()){
  await ensureReferralSchema(env);
  const buyer=await env.DB.prepare('SELECT referred_by,profile FROM users WHERE id=?').bind(String(order.user_id)).first();
  if(!buyer?.referred_by)return null;
  const reward=Math.round(order.stars*REFERRAL_SHARE*100)/100;if(!(reward>0))return null;
  const result=await env.DB.prepare('INSERT OR IGNORE INTO referral_earnings (id,referrer_id,referee_id,kind,stars_spent,reward_stars,created_at,available_at) VALUES (?,?,?,?,?,?,?,?)').bind(String(chargeId),buyer.referred_by,String(order.user_id),order.kind,order.stars,reward,now,now+HOLD_DAYS*DAY).run();
  if(!result.meta.changes)return null;
  let name='A friend';try{name=JSON.parse(buyer.profile)?.firstName||name;}catch{}
  return {referrerId:buyer.referred_by,reward,kind:order.kind,name,availableAt:now+HOLD_DAYS*DAY};
}

// ---- the page's data, in one request ---------------------------------------------------------
const displayName=profile=>{try{const p=JSON.parse(profile);return [p.firstName,p.lastName?p.lastName[0]+'.':''].filter(Boolean).join(' ')||'Friend';}catch{return 'Friend';}};
export async function referralOverview(env,user,{now=Date.now(),fetcher}={}){
  await ensureReferralSchema(env);
  const id=String(user.id),code=await refCodeFor(env,id),rate=await tonUsd(env,{now,fetcher}).catch(()=>null);
  const sums=await env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN withdrawal_id IS NULL AND available_at<=? THEN reward_stars END),0) AS available, COALESCE(SUM(CASE WHEN withdrawal_id IS NULL AND available_at>? THEN reward_stars END),0) AS pending, COALESCE(SUM(reward_stars),0) AS total, MIN(CASE WHEN withdrawal_id IS NULL AND available_at>? THEN available_at END) AS next_unlock FROM referral_earnings WHERE referrer_id=? AND status='active'").bind(now,now,now,id).first();
  const friends=(await env.DB.prepare("SELECT u.profile, u.referred_at, COUNT(e.id) AS purchases, COALESCE(SUM(e.reward_stars),0) AS earned, COALESCE(SUM(CASE WHEN e.available_at>? AND e.withdrawal_id IS NULL THEN e.reward_stars END),0) AS pending FROM users u LEFT JOIN referral_earnings e ON e.referee_id=u.id AND e.referrer_id=? AND e.status='active' WHERE u.referred_by=? GROUP BY u.id ORDER BY earned DESC, u.referred_at DESC LIMIT 100").bind(now,id,id).all()).results;
  const withdrawals=(await env.DB.prepare('SELECT id,ton,status,created_at,address FROM referral_withdrawals WHERE user_id=? ORDER BY created_at DESC LIMIT 20').bind(id).all()).results;
  const friendCount=(await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE referred_by=?').bind(id).first()).n;
  const wallet=(await env.DB.prepare('SELECT ton_address FROM users WHERE id=?').bind(id).first())?.ton_address??null;
  return {code,share:REFERRAL_SHARE,holdDays:HOLD_DAYS,minWithdraw:MIN_WITHDRAW_TON,starUsd:starUsd(env),tonUsd:rate,
    available:sums.available,pending:sums.pending,total:sums.total,nextUnlock:sums.next_unlock??null,friendCount,wallet,
    friends:friends.map(f=>({name:displayName(f.profile),joinedAt:f.referred_at,purchases:f.purchases,earned:f.earned,pending:f.pending})),
    withdrawals:withdrawals.map(w=>({id:w.id,ton:w.ton,status:w.status,createdAt:w.created_at,address:w.address}))};
}

export async function setWallet(env,user,address){
  await ensureReferralSchema(env);
  const value=address==null||address===''?null:normalizeTonAddress(address);
  if(address&&!value)return {status:400,body:{error:'This wallet address isn’t valid.',reason:'address'}};
  await env.DB.prepare('UPDATE users SET ton_address=? WHERE id=?').bind(value,String(user.id)).run();
  return {status:200,body:{wallet:value}};
}

// Locks every unlocked earning into one withdrawal at today's rate.
export async function requestWithdrawal(env,user,{now=Date.now(),fetcher,notify}={}){
  await ensureReferralSchema(env);
  const id=String(user.id),wallet=(await env.DB.prepare('SELECT ton_address FROM users WHERE id=?').bind(id).first())?.ton_address;
  if(!wallet)return {status:400,body:{error:'Connect a wallet first.',reason:'wallet'}};
  if(await env.DB.prepare("SELECT 1 FROM referral_withdrawals WHERE user_id=? AND status='pending'").bind(id).first())return {status:409,body:{error:'Your last withdrawal is still on its way.',reason:'pending'}};
  const rate=await tonUsd(env,{now,fetcher});if(!rate)return {status:503,body:{error:'TON price is unavailable right now. Try again in a minute.',reason:'rate'}};
  const wid=crypto.randomUUID();
  await env.DB.prepare("UPDATE referral_earnings SET withdrawal_id=? WHERE referrer_id=? AND status='active' AND withdrawal_id IS NULL AND available_at<=?").bind(wid,id,now).run();
  const stars=(await env.DB.prepare('SELECT COALESCE(SUM(reward_stars),0) AS s FROM referral_earnings WHERE withdrawal_id=?').bind(wid).first()).s;
  const ton=Math.floor(starsToTon(stars,env,rate)*1e4)/1e4;
  if(ton<MIN_WITHDRAW_TON){await env.DB.prepare('UPDATE referral_earnings SET withdrawal_id=NULL WHERE withdrawal_id=?').bind(wid).run();return {status:400,body:{error:`You can withdraw from ${MIN_WITHDRAW_TON} TON.`,reason:'minimum'}};}
  await env.DB.prepare("INSERT INTO referral_withdrawals (id,user_id,stars,ton,ton_usd,address,status,created_at,updated_at) VALUES (?,?,?,?,?,?,'pending',?,?)").bind(wid,id,stars,ton,rate,wallet,now,now).run();
  const withdrawal={id:wid,userId:id,ton,stars,tonUsd:rate,address:wallet,createdAt:now};
  if(notify){try{const messages=await notify(withdrawal);if(messages?.length)await env.DB.prepare('UPDATE referral_withdrawals SET messages=? WHERE id=?').bind(JSON.stringify(messages),wid).run();}catch{}}
  return {status:200,body:{withdrawal:{id:wid,ton,status:'pending',createdAt:now,address:wallet}}};
}

// The owner's Sent / Reject tap. Returns what changed so the caller can update the messages.
export async function decideWithdrawal(env,withdrawalId,decision,now=Date.now()){
  await ensureReferralSchema(env);
  const status=decision==='paid'?'paid':'rejected';
  const changed=await env.DB.prepare("UPDATE referral_withdrawals SET status=?,updated_at=? WHERE id=? AND status='pending'").bind(status,now,String(withdrawalId)).run();
  const row=await env.DB.prepare('SELECT * FROM referral_withdrawals WHERE id=?').bind(String(withdrawalId)).first();
  if(!changed.meta.changes)return {changed:false,withdrawal:row};
  if(status==='rejected')await env.DB.prepare('UPDATE referral_earnings SET withdrawal_id=NULL WHERE withdrawal_id=?').bind(String(withdrawalId)).run();
  return {changed:true,withdrawal:row};
}

// Owner chats for withdrawal requests: ADMIN_USER_IDS, else accounts with the admin usernames.
export async function adminChatIds(env){
  const ids=String(env.ADMIN_USER_IDS??'').split(',').map(v=>v.trim()).filter(v=>/^\d+$/.test(v));
  if(ids.length)return ids;
  const pinned=await env.DB.prepare("SELECT value FROM app_cache WHERE key='owner_id'").first().catch(()=>null);
  if(pinned)return [pinned.value];
  const names=String(env.ADMIN_USERNAMES??'DMX_ROLEX').split(',').map(v=>v.trim().toLowerCase()).filter(Boolean);
  const rows=(await env.DB.prepare(`SELECT id FROM users WHERE lower(json_extract(profile,'$.username')) IN (${names.map(()=>'?').join(',')})`).bind(...names).all()).results;
  return rows.map(row=>String(row.id));
}

// A refunded purchase takes its 25% back, depending on where that money is now:
// - still locked or unlocked but not withdrawn: the earning is simply removed;
// - inside a withdrawal the owner hasn't sent yet: the withdrawal shrinks (or is cancelled if
//   it falls under the minimum, returning the rest to the balance);
// - already paid out: a negative entry is added, so it comes off future earnings.
// The 21-day lock exists so that almost every refund lands in the first case.
export async function reverseReferral(env,chargeId,now=Date.now()){
  await ensureReferralSchema(env);
  const earning=await env.DB.prepare("SELECT * FROM referral_earnings WHERE id=? AND status='active'").bind(String(chargeId)).first();
  if(!earning||earning.reward_stars<=0)return null;
  const base={referrerId:earning.referrer_id,refereeId:earning.referee_id,reward:earning.reward_stars};
  const withdrawal=earning.withdrawal_id?await env.DB.prepare('SELECT * FROM referral_withdrawals WHERE id=?').bind(earning.withdrawal_id).first():null;
  if(withdrawal?.status==='paid'){
    await env.DB.prepare('INSERT OR IGNORE INTO referral_earnings (id,referrer_id,referee_id,kind,stars_spent,reward_stars,created_at,available_at) VALUES (?,?,?,?,0,?,?,?)').bind('refund:'+earning.id,earning.referrer_id,earning.referee_id,'refund',-earning.reward_stars,now,now).run();
    return {...base,mode:'debt'};
  }
  await env.DB.prepare("UPDATE referral_earnings SET status='reversed',withdrawal_id=NULL WHERE id=?").bind(earning.id).run();
  if(withdrawal?.status!=='pending')return {...base,mode:'removed'};
  const stars=(await env.DB.prepare("SELECT COALESCE(SUM(reward_stars),0) AS s FROM referral_earnings WHERE withdrawal_id=? AND status='active'").bind(withdrawal.id).first()).s;
  const ton=Math.floor(stars*starUsd(env)/withdrawal.ton_usd*1e4)/1e4;
  if(ton<MIN_WITHDRAW_TON){
    await env.DB.prepare("UPDATE referral_withdrawals SET status='rejected',updated_at=? WHERE id=? AND status='pending'").bind(now,withdrawal.id).run();
    await env.DB.prepare('UPDATE referral_earnings SET withdrawal_id=NULL WHERE withdrawal_id=?').bind(withdrawal.id).run();
    return {...base,mode:'withdrawal_cancelled',withdrawal:{...withdrawal,status:'rejected'}};
  }
  await env.DB.prepare('UPDATE referral_withdrawals SET stars=?,ton=?,updated_at=? WHERE id=?').bind(stars,ton,now,withdrawal.id).run();
  return {...base,mode:'withdrawal_reduced',withdrawal:{...withdrawal,stars,ton}};
}
