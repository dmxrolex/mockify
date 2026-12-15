// Remove background on Cloudflare: the Images binding's `segment: 'foreground'` runs BiRefNet.
// The Images Free plan covers 5,000 unique transformations a month and never bills past that
// (new requests are refused instead), so this costs nothing. Premium only, with a daily cap per
// person so one account can't use up everyone's monthly allowance.
import {CUTOUT_DAILY_LIMIT} from './cutout-limits.js';
export {CUTOUT_DAILY_LIMIT};
const MAX_BYTES=8*1024*1024,types=['image/jpeg','image/png','image/webp'];
const ready=new WeakMap();
function ensureTable(db){
  let pending=ready.get(db);
  if(!pending){pending=db.prepare('CREATE TABLE IF NOT EXISTS cutout_usage (user_id TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day))').run().catch(error=>{ready.delete(db);throw error;});ready.set(db,pending);}
  return pending;
}
const fail=(error,status,reason)=>Response.json({error,...(reason?{reason}:{})},{status,headers:{'Cache-Control':'no-store'}});

export async function cutoutRequest(request,env,user,account,premiumActive){
  if(!env.IMAGES)return fail('Background removal is not set up yet.',503);
  if(!premiumActive(account))return fail('Remove background is part of Premium',402,'premium');
  const type=(request.headers.get('Content-Type')??'').split(';')[0];
  if(!types.includes(type))return fail('Choose a JPG, PNG or WebP photo',415);
  if(Number(request.headers.get('Content-Length'))>MAX_BYTES)return fail('This photo is too large',413);
  const bytes=await request.arrayBuffer();if(!bytes.byteLength||bytes.byteLength>MAX_BYTES)return fail('This photo is too large',413);
  await ensureTable(env.DB);
  const day=new Date().toISOString().slice(0,10);
  // Reserve one use first; give it back if the removal fails.
  const used=await env.DB.prepare('INSERT INTO cutout_usage (user_id,day,count) VALUES (?,?,1) ON CONFLICT(user_id,day) DO UPDATE SET count=count+1 WHERE count<? RETURNING count').bind(String(user.id),day,CUTOUT_DAILY_LIMIT).first();
  if(!used)return fail('You’ve used today’s 10 background removals. More tomorrow.',429,'daily');
  const refund=()=>env.DB.prepare('UPDATE cutout_usage SET count=MAX(0,count-1) WHERE user_id=? AND day=?').bind(String(user.id),day).run().catch(()=>{});
  try{
    const result=await env.IMAGES.input(new Blob([bytes]).stream()).transform({segment:'foreground'}).output({format:'image/png'});
    const response=result.response();
    return new Response(response.body,{headers:{'Content-Type':'image/png','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }catch(error){
    await refund();
    // 9422: the month's free allowance is used up.
    if(String(error?.message??error).includes('9422'))return fail('Background removal is busy this month. Try again later.',503,'quota');
    return fail('Could not remove the background. Try again.',502);
  }
}
