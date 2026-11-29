// Bot messages for the referral program: the owner's withdrawal request (copyable address,
// amount, a one-tap wallet link, Sent / Reject) and the short notes people receive.
import {formatTon,starsToTon,tonUsd,adminChatIds,decideWithdrawal,reverseReferral} from './referral-api.js';
import {isOwner} from './promo-api.js';

const escape=text=>String(text??'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]);
const usd=value=>'$'+(Number(value)||0).toFixed(2);
const date=ms=>new Date(ms).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const short=address=>address.slice(0,4)+'…'+address.slice(-4);

async function profileOf(env,id){
  const row=await env.DB.prepare('SELECT profile FROM users WHERE id=?').bind(String(id)).first();
  try{return JSON.parse(row?.profile??'{}');}catch{return {};}
}
export function withdrawalText(w,profile,status){
  const who=[profile.firstName,profile.lastName].filter(Boolean).join(' ')||'User';
  const lines=[
    status==='paid'?'✅ <b>Withdrawal sent</b>':status==='rejected'?'❌ <b>Withdrawal rejected</b>':'💎 <b>Withdrawal request</b>','',
    `<b>${formatTon(w.ton)} TON</b> · ≈ ${usd(w.ton*w.ton_usd)}`,
    `<code>${escape(w.address)}</code>`,'',
    `${escape(who)}${profile.username?' · @'+escape(profile.username):''} · <code>${escape(w.user_id)}</code>`,
    `1 TON = ${usd(w.ton_usd)} · ${date(w.created_at)}`,
  ];
  return lines.join('\n');
}
function keyboard(w){
  const nano=Math.round(w.ton*1e9);
  return {inline_keyboard:[
    [{text:'💸 Pay in Tonkeeper',url:`https://app.tonkeeper.com/transfer/${w.address}?amount=${nano}&text=${encodeURIComponent('Mockify referral')}`}],
    [{text:'✅ Sent',callback_data:'wd:paid:'+w.id},{text:'❌ Reject',callback_data:'wd:no:'+w.id}],
  ]};
}

// Called right after a withdrawal is created; returns the messages to edit later.
export async function notifyOwner(env,bot,withdrawal){
  const row={...withdrawal,user_id:withdrawal.userId,ton_usd:withdrawal.tonUsd,created_at:withdrawal.createdAt},profile=await profileOf(env,withdrawal.userId),sent=[];
  for(const chat of await adminChatIds(env)){
    try{const message=await bot(env,'sendMessage',{chat_id:chat,text:withdrawalText(row,profile),parse_mode:'HTML',reply_markup:keyboard(row),link_preview_options:{is_disabled:true}});sent.push({chat_id:chat,message_id:message.message_id});}catch{}
  }
  return sent;
}

// The owner's button tap from the webhook.
export async function handleWithdrawalCallback(env,bot,query){
  const match=/^wd:(paid|no):([0-9a-f-]{36})$/.exec(String(query.data??''));if(!match)return false;
  const from={id:String(query.from?.id),username:query.from?.username??''};
  if(!await isOwner(env,from)){await bot(env,'answerCallbackQuery',{callback_query_id:query.id,text:'Not allowed'}).catch(()=>{});return true;}
  const {changed,withdrawal}=await decideWithdrawal(env,match[2],match[1]==='paid'?'paid':'rejected');
  if(!withdrawal){await bot(env,'answerCallbackQuery',{callback_query_id:query.id,text:'Not found'}).catch(()=>{});return true;}
  await bot(env,'answerCallbackQuery',{callback_query_id:query.id,text:changed?(withdrawal.status==='paid'?'Marked as sent':'Rejected, balance returned'):'Already '+withdrawal.status}).catch(()=>{});
  const profile=await profileOf(env,withdrawal.user_id),text=withdrawalText(withdrawal,profile,withdrawal.status);
  let messages=[];try{messages=JSON.parse(withdrawal.messages??'[]');}catch{}
  if(query.message&&!messages.some(m=>String(m.chat_id)===String(query.message.chat.id)&&m.message_id===query.message.message_id))messages.push({chat_id:query.message.chat.id,message_id:query.message.message_id});
  for(const message of messages)await bot(env,'editMessageText',{...message,text,parse_mode:'HTML',link_preview_options:{is_disabled:true}}).catch(()=>{});
  if(changed){
    const note=withdrawal.status==='paid'
      ?`💎 <b>${formatTon(withdrawal.ton)} TON</b> is on its way to your wallet ${escape(short(withdrawal.address))}.`
      :`Your withdrawal of ${formatTon(withdrawal.ton)} TON was declined. The amount is back in your referral balance.`;
    await bot(env,'sendMessage',{chat_id:withdrawal.user_id,text:note,parse_mode:'HTML'}).catch(()=>{});
  }
  return true;
}

// A friend's purchase: the referrer hears about it straight away.
export async function notifyReferrer(env,bot,credit){
  const rate=await tonUsd(env).catch(()=>null),ton=starsToTon(credit.reward,env,rate);
  const what=credit.kind==='premium'?'Premium':'stars';
  const text=`💎 ${escape(credit.name)} bought ${what} — you earned <b>${rate?formatTon(ton)+' TON':credit.reward+' ⭐'}</b>.\nIt unlocks on ${date(credit.availableAt)}.`;
  await bot(env,'sendMessage',{chat_id:credit.referrerId,text,parse_mode:'HTML'});
}

// A refunded purchase: reverse its 25%, keep the owner's withdrawal message accurate, and tell
// the referrer in one line.
export async function handleReferralRefund(env,bot,chargeId){
  const result=await reverseReferral(env,chargeId);if(!result)return null;
  if(result.withdrawal){
    const w=result.withdrawal,profile=await profileOf(env,w.user_id);let messages=[];try{messages=JSON.parse(w.messages??'[]');}catch{}
    const text=withdrawalText(w,profile,w.status==='rejected'?'rejected':undefined)+(w.status==='rejected'?'\n\n<i>Cancelled: a referred purchase was refunded.</i>':'\n\n<i>Reduced: a referred purchase was refunded.</i>');
    for(const message of messages)await bot(env,'editMessageText',{...message,text,parse_mode:'HTML',link_preview_options:{is_disabled:true},...(w.status==='pending'?{reply_markup:keyboard(w)}:{})}).catch(()=>{});
  }
  const rate=await tonUsd(env).catch(()=>null),amount=rate?formatTon(starsToTon(result.reward,env,rate))+' TON':result.reward+' ⭐';
  await bot(env,'sendMessage',{chat_id:result.referrerId,text:`A friend’s purchase was refunded, so its ${amount} referral reward was removed.`}).catch(()=>{});
  return result;
}
