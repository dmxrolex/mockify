import test from 'node:test';
import assert from 'node:assert/strict';
import {bubblesFromLines,cleanText,newMessages,sameText,normalizeText,timeCaptions,captionAt} from '../captions-model.js';

test('bubble times and ticks go, times inside a message stay',()=>{
  assert.equal(cleanText('Let us do a quick call at 3:30 12:41 ✓✓'),'Let us do a quick call at 3:30');
  assert.equal(cleanText('Sure edited 9:05 PM'),'Sure');
});
test('OCR noise and cut-off bubbles still match',()=>{
  assert.ok(sameText(normalizeText('Can you check the dark mode colours?'),normalizeText('Can you check the dark rnode colours?')));
  assert.ok(sameText(normalizeText('the dark mode colours?'),normalizeText('Can you check the dark mode colours?')));
  assert.ok(!sameText(normalizeText('Friday works for me'),normalizeText('Shipping Friday?')));
});
const W=720,H=1560,line=(text,x0,y0,x1)=>({text,confidence:90,bbox:{x0,y0,x1,y1:y0+30}});
test('lines become sided bubbles; header, dates, field and keyboard are skipped',()=>{
  const bubbles=bubblesFromLines([
    line('Alex',300,60,420),line('Today',320,300,400),
    line('Shipping',40,400,300),line('Friday? 12:40',40,432,320),
    line('Friday works for me 12:41',380,520,690),
    line('Message',60,1450,300),
  ],{width:W,height:H});
  assert.deepEqual(bubbles.map(b=>[b.text,b.side]),[['Shipping Friday?','in'],['Friday works for me','out']]);
  const typing=bubblesFromLines([line('Hello there',380,500,690),line('Draft text',60,800,400),line('q w e r t y u i o p',20,900,700)],{width:W,height:H});
  assert.deepEqual(typing.map(b=>b.text),['Hello there']);
});
test('only messages that appear later become captions, timed to read',()=>{
  const bubble=(text,side)=>({text,side,key:normalizeText(text)});
  const found=newMessages([{onset:0,bubbles:[bubble('Old message here','in')]},{onset:2,bubbles:[bubble('Old message here','in'),bubble('New one','out')]},{onset:5,bubbles:[bubble('New one','out'),bubble('Reply','in')]}]);
  assert.deepEqual(found.map(f=>[f.text,f.start]),[['New one',2],['Reply',5]]);
  const captions=timeCaptions(found,8);
  assert.equal(captions[0].end,4.2);assert.equal(captions[1].end,7.2);
  assert.equal(captionAt({items:captions},3).text,'New one');assert.equal(captionAt({items:captions},7.5),null);
});
