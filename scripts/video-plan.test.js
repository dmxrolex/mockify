import test from 'node:test';
import assert from 'node:assert/strict';
import {videoPlan,exportFps,BOT_ATTACHMENT_BYTES,videoPresets} from '../video-plan.js';
import {changePage,ensurePages,pageScene} from '../page-model.js';

const clip=seconds=>({settings:{ratio:'story'},source:{kind:'video',duration:seconds}});
const plan=(seconds,quality)=>{const {settings,source}=clip(seconds);return videoPlan(settings,source,quality);};
test('short clips keep the full bitrate',()=>{
  assert.equal(plan(20,'high').videoBitsPerSecond,videoPresets.high.videoBitsPerSecond);
  assert.equal(plan(20,'standard').videoBitsPerSecond,videoPresets.standard.videoBitsPerSecond);
});
test('all video aspect ratios export exact even H.264 dimensions in HD and Full HD',()=>{
  const expected={
    square:{standard:[720,720],high:[1080,1080]},
    portrait:{standard:[720,900],high:[1080,1350]},
    story:{standard:[720,1280],high:[1080,1920]},
    wide:{standard:[1280,720],high:[1920,1080]},
  };
  const source={kind:'video',duration:12};
  for(const [ratio,sizes] of Object.entries(expected)){
    for(const [quality,[width,height]] of Object.entries(sizes)){
      const p=videoPlan({ratio},source,quality);
      assert.equal(p.width,width,`${ratio} ${quality} width`);
      assert.equal(p.height,height,`${ratio} ${quality} height`);
      assert.equal(p.width%2,0);assert.equal(p.height%2,0);
    }
  }
});
test('changing a video page ratio preserves its timeline and updates export dimensions',()=>{
  const video={kind:'video',width:1170,height:2532,duration:10,element:{duration:10}};
  const timeline={version:2,main:[{id:'clip-1',objectId:'v1',in:1,out:6,volume:1}],overlays:[],gestures:[{id:'g1',clipId:'clip-1',time:2,gesture:'tap',x:.5,y:.5}],cameras:[]};
  const project=ensurePages({
    title:'Demo',
    settings:{ratio:'square',device:'iphone18'},
    items:[{id:'v1',source:video,settings:{ratio:'square',device:'iphone18',locked:true,timeline}}],
    active:0,layout:'matching',collageRatio:'wide',photo:null,
  });
  const updated=changePage(project,{ratio:'wide'});
  const scene=pageScene(updated);
  assert.equal(scene.settings.ratio,'wide');
  assert.deepEqual(scene.settings.timeline,timeline);
  const p=videoPlan(scene.settings,video,'high',scene.source);
  assert.equal(p.width,1920);assert.equal(p.height,1080);assert.equal(p.seconds,5);
});
test('a 1:26 clip fits Full HD by lowering the bitrate, with headroom under the limit',()=>{
  const p=plan(86,'high');
  assert.equal(p.width,1080);assert.equal(p.height,1920);
  assert.ok(p.videoBitsPerSecond<videoPresets.high.videoBitsPerSecond&&p.videoBitsPerSecond>=videoPresets.high.minBitsPerSecond);
  assert.ok(p.estimatedBytes<=BOT_ATTACHMENT_BYTES*.93);
});
test('long edits retain their selected resolution and can exceed 100 MB',()=>{
  for(const quality of ['standard','high']){
    const p=plan(240,quality);
    assert.ok(p.estimatedBytes>100*1024*1024);
    assert.equal(p.videoBitsPerSecond,videoPresets[quality].videoBitsPerSecond);
    assert.equal(p.seconds,240);
  }
});
test('export frame rate is capped at 60 and defaults to 30',()=>{
  assert.equal(exportFps(120),60);assert.equal(exportFps(30),30);assert.equal(exportFps(NaN),30);assert.equal(exportFps(0),30);
});
