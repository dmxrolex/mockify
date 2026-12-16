import test from 'node:test';
import assert from 'node:assert/strict';
import {clipSpan,toSourceTime,toProjectTime,timelineDuration,placedClips,splitTimelineClip,effectTime} from '../timeline-model.js';

const timeline={version:2,main:[{id:'a',objectId:'o',in:0,out:4,speed:2},{id:'b',objectId:'o',in:4,out:8}],overlays:[],gestures:[{id:'g',clipId:'b',time:6,gesture:'tap'}],cameras:[]};
test('a 2× clip takes half the ruler',()=>{
  assert.equal(clipSpan(timeline.main[0]),2);
  assert.equal(timelineDuration(timeline),6);
  assert.deepEqual(placedClips(timeline).map(c=>[c.start,c.end]),[[0,2],[2,6]]);
});
test('project and source time convert both ways',()=>{
  const clip={...timeline.main[0],start:0};
  assert.equal(toSourceTime(clip,1.5),3);assert.equal(toProjectTime(clip,3),1.5);
  assert.equal(effectTime(timeline,timeline.gestures[0]),4);
});
test('splitting a sped-up clip cuts at the same picture and keeps the speed',()=>{
  const next=splitTimelineClip(timeline,'a',1);
  assert.equal(next.main[0].out,2);assert.equal(next.main[1].in,2);assert.equal(next.main[1].speed,2);
  assert.equal(timelineDuration(next),6);
});
