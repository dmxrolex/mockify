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
  assert.deepEqual(motionEffects.map(e=>e.id),['still','spin','float','sway','push','zoomout','pulse','turn360','orbit','hover','reveal','rise','swing','drift','bounce','flip','tilt']);
  close(motionAt({motion:'zoomout'},0).scale,1.16);close(motionAt({motion:'zoomout'},1).scale,1);
});
test('entrances settle into the pose; Premium is flagged per effect and per scene',()=>{
  for(const id of ['reveal','rise']){const m=motionAt({motion:id},.7);close(m.scale,1);close(m.y,0);close(m.roll,0);close(m.turn,0);}
  // Every effect is free for everyone.
  assert.equal(isPremiumEffect('orbit'),false);assert.equal(isPremiumEffect('spin'),false);
  assert.equal(sceneUsesPremiumEffect({pageObjects:[{pose:{motion:'float'}},{pose:{motion:'bounce'}}]}),false);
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
test('Magic varies effects by page, gives everyone the same set, and skips stickers',async()=>{
  const {magicEffect,isPremiumEffect}=await import('../motion-effects.js');
  const {applyEffectToPages}=await import('../page-model.js');
  const free=[0,1,2,3,4,5].map(i=>magicEffect({device:'iphone'},i,false));
  assert.ok(free.every(id=>!isPremiumEffect(id)));assert.notEqual(free[0],free[1]);
  assert.deepEqual([0,1,2].map(i=>magicEffect({device:'flat'},i,false)),[0,1,2].map(i=>magicEffect({device:'flat'},i,true)));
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

test('3D effects start and end upright, and screen points round-trip through the 3D view',async()=>{
  const {motionAt,isDepthEffect,sceneUsesDepthEffect}=await import('../motion-effects.js');
  const {projectArtPoint,unprojectViewPoint,hasDepth}=await import('../phone-depth.js');
  for(const id of ['turn360','flip','tilt']){
    assert.ok(isDepthEffect(id));
    for(const p of [0,1]){const m=motionAt({motion:id},p);assert.ok(!hasDepth(m.yaw,m.pitch),id+' upright at '+p);}
    assert.ok(hasDepth(motionAt({motion:id},.3).yaw,motionAt({motion:id},.3).pitch));
  }
  assert.ok(sceneUsesDepthEffect({pageObjects:[{pose:{motion:'flip'}}]}));
  assert.ok(!sceneUsesDepthEffect({motion:'spin'}));
  for(const [yaw,pitch] of [[0,0],[35,-8],[-60,10],[170,4]]){
    for(const [x,y] of [[675,1380],[100,300],[1200,2500]]){
      const v=projectArtPoint(x,y,yaw,pitch),back=unprojectViewPoint(v.x,v.y,yaw,pitch);
      assert.ok(Math.abs(back.x-x)<.01&&Math.abs(back.y-y)<.01,`round trip ${yaw},${pitch}`);
    }
  }
  // Upright, the front plane maps 1:1 onto the view (so 2D and 3D frames line up).
  const c=projectArtPoint(0,0,0,0);assert.ok(Math.abs(c.x-(1566/2-675))<1&&Math.abs(c.y-(3008/2-1380))<1);
});
test('still 3D angles: presets, premium limits and effects turning from the base angle',async()=>{
  const {anglePresets,isPremiumAngle,presetFor,sceneUsesPremiumAngle,sceneUsesDepthEffect}=await import('../motion-effects.js');
  for(const preset of anglePresets){
    const pose={device:'iphone',yaw:preset.yaw,pitch:preset.pitch};
    assert.equal(presetFor(pose),preset.id);
    assert.equal(isPremiumAngle(pose),!!preset.premium,preset.id);
  }
  assert.equal(isPremiumAngle({device:'flat',yaw:90}),false);
  assert.equal(sceneUsesDepthEffect({device:'iphone'}),false);
  assert.equal(sceneUsesDepthEffect({device:'iphone',pageObjects:[{pose:{device:'iphone',yaw:28}}]}),true);
  assert.equal(sceneUsesPremiumAngle({device:'iphone',pageObjects:[{pose:{device:'iphone',yaw:-62}}]}),true);
  const still=movedPose({device:'iphone',yaw:28,pitch:-8},.5,4);
  assert.equal(still.yaw,28);assert.equal(still.pitch,-8);
  const flat=movedPose({device:'flat',yaw:28},.5,4);assert.equal(flat.yaw,0);
});
test('projected bounds grow when the phone turns',async()=>{
  const {projectedBounds}=await import('../phone-depth.js');
  const front=projectedBounds(0,0),side=projectedBounds(-62,4);
  assert.ok(front.width>0&&front.height>0);
  assert.ok(side.width<front.width*1.2&&side.height>=front.height*.9);
});
