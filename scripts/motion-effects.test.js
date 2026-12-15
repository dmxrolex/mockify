import test from 'node:test';
import assert from 'node:assert/strict';
import {motionAt,movedPose,sceneHasMotion,effectOf,motionEffects,turnedDirection,isPremiumEffect,sceneUsesPremiumEffect} from '../motion-effects.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} ≈ ${b}`);
test('looping effects start and end on the same frame',()=>{
  for(const id of ['spin','float','sway','pulse','orbit','hover','swing','drift','bounce']){
    const a=motionAt({motion:id},0),b=motionAt({motion:id},1);
    close(a.scale,b.scale);close(a.x,b.x);close(a.y,b.y);close(a.turn,b.turn);close(((a.roll%360)+360)%360,((b.roll%360)+360)%360);
  }
});
test('spin makes one full turn; zoom grows 16%; none changes nothing',()=>{
  close(motionAt({motion:'spin'},1).roll,360);
  close(motionAt({motion:'push'},1).scale,1.16);
  assert.deepEqual(motionAt({motion:'still'},.4),{scale:1,roll:0,x:0,y:0,turn:0});
  assert.equal(effectOf({motion:'unknown'}),'still');
  // Saved drafts rely on these ids staying put.
  assert.deepEqual(motionEffects.map(e=>e.id),['still','spin','float','sway','push','zoomout','pulse','orbit','hover','reveal','rise','swing','drift','bounce']);
  close(motionAt({motion:'zoomout'},0).scale,1.16);close(motionAt({motion:'zoomout'},1).scale,1);
});
test('entrances settle into the pose; Premium is flagged per effect and per scene',()=>{
  for(const id of ['reveal','rise']){const m=motionAt({motion:id},.7);close(m.scale,1);close(m.y,0);close(m.roll,0);close(m.turn,0);}
  assert.equal(isPremiumEffect('orbit'),true);assert.equal(isPremiumEffect('spin'),false);
  assert.equal(sceneUsesPremiumEffect({pageObjects:[{pose:{motion:'float'}},{pose:{motion:'bounce'}}]}),true);
  assert.equal(sceneUsesPremiumEffect({motion:'push',pageObjects:[{pose:{motion:'pulse'}}]}),false);
});
test('poses move without mutating, and scenes report motion from any object',()=>{
  const pose={motion:'float',scale:80,roll:5,x:1,y:2,angle:'left'};
  const {pose:moved,turn}=movedPose(pose,.25);
  assert.equal(pose.y,2);close(moved.y,2-2.4);assert.equal(turn,0);
  assert.equal(turnedDirection('left',-.55),-1);
  assert.equal(sceneHasMotion({pageObjects:[{pose:{}},{pose:{motion:'spin'}}]}),true);
  assert.equal(sceneHasMotion({pageObjects:[{pose:{motion:'still'}}]}),false);
});
test('Magic varies effects by page, uses Premium only for Premium, and skips stickers',async()=>{
  const {magicEffect,isPremiumEffect}=await import('../motion-effects.js');
  const {applyEffectToPages}=await import('../page-model.js');
  const free=[0,1,2,3,4,5].map(i=>magicEffect({device:'iphone'},i,false));
  assert.ok(free.every(id=>!isPremiumEffect(id)));assert.notEqual(free[0],free[1]);
  assert.ok([0,1,2,3,4].some(i=>isPremiumEffect(magicEffect({device:'flat'},i,true))));
  const project={pages:[{objects:[{id:'a',pose:{device:'iphone'}},{id:'s',pose:{assetKind:'sticker',motion:'spin'}}],settings:{}},{objects:[{id:'b',pose:{device:'flat'}}],settings:{}}]};
  const next=applyEffectToPages(project,()=>({motion:'float',motionSeconds:6}));
  assert.equal(next.pages[0].objects[0].pose.motion,'float');assert.equal(next.pages[1].objects[0].pose.motionSeconds,6);
  assert.equal(next.pages[0].objects[1].pose.motion,'spin');assert.equal(project.pages[0].objects[0].pose.motion,undefined);
});
test('an effect window rests outside it, runs once across it, or repeats inside it',async()=>{
  const {effectProgress,movedPose}=await import('../motion-effects.js');
  const pose={motion:'spin',motionFrom:2,motionTo:6};
  assert.equal(effectProgress(pose,1/10,10),null);assert.equal(effectProgress(pose,7/10,10),null);
  close(effectProgress(pose,4/10,10),.5);
  assert.deepEqual(movedPose({...pose,roll:3},1/10,10).pose.roll,3);
  close(effectProgress({...pose,motionSeconds:2},5/10,10),.5);
  close(effectProgress({motion:'spin'},.25,10),.25);
  assert.equal(effectProgress({motion:'spin',motionFrom:3,motionTo:3.1},.31,10),.31);
});
