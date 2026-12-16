import test from 'node:test';
import assert from 'node:assert/strict';
import {addMusicClip,duplicateMusic,musicEnd,musicGain,musicLength,musicSourceTime,splitMusic,updateMusic} from '../music-model.js';

const audio={id:'song',duration:30};
test('new music fills the video from the playhead, not past it',()=>{
  const [clip]=addMusicClip([],audio,{start:2,videoDuration:10});
  assert.equal(clip.start,2);assert.equal(clip.out,8);assert.equal(clip.fade,true);
});
test('speed shortens the clip and reads the file faster',()=>{
  const clip={start:1,in:4,out:12,speed:2};
  assert.equal(musicLength(clip),4);assert.equal(musicEnd(clip),5);assert.equal(musicSourceTime(clip,2),6);
});
test('split keeps the music continuous and duplicate follows the original',()=>{
  const list=addMusicClip([],audio,{start:0,videoDuration:10,clipId:'a'});
  const [first,second]=splitMusic(list,'a',4);
  assert.equal(first.out,4);assert.equal(second.start,4);assert.equal(second.in,4);assert.equal(first.fade,false);
  const copies=duplicateMusic(updateMusic(list,'a',{out:3}),'a');
  assert.equal(copies.length,2);assert.equal(copies[1].start,3);assert.notEqual(copies[1].id,'a');
});
test('fade out ends at the clip or the video, whichever is first',()=>{
  const clip={start:0,in:0,out:20,speed:1,volume:1,fade:true};
  assert.equal(musicGain(clip,5,10),1);
  assert.ok(musicGain(clip,9.5,10)<.4);assert.equal(musicGain(clip,10,10),0);
  assert.equal(musicGain({...clip,fade:false},9.9,10),1);
});
