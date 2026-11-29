import test from 'node:test';
import assert from 'node:assert/strict';
import {d1} from './d1.js';

// Two "fresh worker" runs of /start: the second must reuse the stored video file_id and emoji
// pack instead of uploading the video by URL and asking Telegram for the pack again.
test('/start reuses the welcome video file_id and emoji pack across restarts',async()=>{
  const env={DB:d1(),TELEGRAM_BOT_TOKEN:'t',PAYMENTS_BASE_URL:'https://example.test',TELEGRAM_BOT_USERNAME:'Mockify_app'};
  const calls=[];
  globalThis.fetch=async(url,init)=>{
    const method=String(url).split('/').pop(),body=init?.body?JSON.parse(init.body):{};calls.push([method,body]);
    const result=method==='getStickerSet'?{stickers:[{custom_emoji_id:'1',emoji:'👋'},{custom_emoji_id:'2',emoji:'🎨'}]}:method==='sendAnimation'?{animation:{file_id:'FILE123'}}:{};
    return new Response(JSON.stringify({ok:true,result}));
  };
  const message={chat:{id:5,type:'private'},from:{id:5,first_name:'A'},text:'/start'};
  const first=await import('../payments.js?run=1');await first.sendStart(env,message);
  const firstCalls=calls.splice(0);
  assert.ok(firstCalls.some(([m])=>m==='getStickerSet'));
  assert.equal(firstCalls.find(([m])=>m==='sendAnimation')[1].animation,'https://example.test/bot/welcome-v1.mp4');
  const second=await import('../payments.js?run=2');await second.sendStart(env,message);
  assert.ok(!calls.some(([m])=>m==='getStickerSet'),'pack comes from D1');
  assert.equal(calls.find(([m])=>m==='sendAnimation')[1].animation,'FILE123','video by file_id');
});
