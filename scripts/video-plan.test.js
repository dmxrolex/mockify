import test from 'node:test';
import assert from 'node:assert/strict';
import {videoPlan,exportFps,BOT_ATTACHMENT_BYTES,videoPresets} from '../video-plan.js';

const clip=seconds=>({settings:{ratio:'story'},source:{kind:'video',duration:seconds}});
const plan=(seconds,quality)=>{const {settings,source}=clip(seconds);return videoPlan(settings,source,quality);};
test('short clips keep the full bitrate',()=>{
  assert.equal(plan(20,'high').videoBitsPerSecond,videoPresets.high.videoBitsPerSecond);
  assert.equal(plan(20,'standard').videoBitsPerSecond,videoPresets.standard.videoBitsPerSecond);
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
