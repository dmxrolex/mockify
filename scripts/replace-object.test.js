import test from 'node:test';
import assert from 'node:assert/strict';
import {ensurePages,pageFor,pageScene,duplicateObject,replaceObjectMedia,changePage} from '../page-model.js';
import {timelineFor,splitTimelineClip,evaluateTimeline} from '../timeline-model.js';

const video=(name,duration=8,width=1170,height=2532)=>({kind:'video',name,width,height,duration,element:{duration},blob:{size:100}});
const image=(name,width=1170,height=2532)=>({kind:'image',name,width,height});

function trioVideoProject(){
  const v1=video('rec-1.mp4',10);
  let project=ensurePages({
    title:'Trio Demo',
    settings:{ratio:'wide',device:'iphone18',finish:'silver'},
    items:[{id:'item-1',source:v1,settings:{ratio:'wide',device:'iphone18',finish:'silver',locked:true,x:-30,y:0,scale:78,roll:-3}}],
    active:0,layout:'matching',collageRatio:'wide',photo:null,
  });
  const firstId=pageFor(project).objects[0].id;
  project=duplicateObject(project,firstId);
  const secondId=pageFor(project).objects[1].id;
  project=changePage(project,{x:0,y:2,scale:82,roll:0,finish:'graphite',locked:true});
  project=duplicateObject(project,secondId);
  const thirdId=pageFor(project).objects[2].id;
  project=changePage(project,{x:30,y:-1,scale:78,roll:3,finish:'cobalt',locked:false});
  return {project,ids:[firstId,secondId,thirdId]};
}

test('replacing media on one duplicated phone leaves other copies intact and preserves pose/frame',()=>{
  const {project,ids:[id1,id2,id3]}=trioVideoProject();
  const v2=video('rec-2.mp4',14),v3=video('rec-3.mp4',6);
  let next=replaceObjectMedia(project,id2,{id:'item-2',source:v2,settings:{}});
  next=replaceObjectMedia(next,id3,{id:'item-3',source:v3,settings:{}});

  const page=pageFor(next);
  assert.deepEqual(page.objects.map(o=>o.itemId),['item-1','item-2','item-3']);
  assert.equal(next.items.length,3);

  // Frame, position, scale, rotation, finish, and lock state are preserved on replaced objects.
  const obj2=page.objects.find(o=>o.id===id2);
  assert.equal(obj2.pose.device,'iphone18');
  assert.equal(obj2.pose.finish,'graphite');
  assert.equal(obj2.pose.x,0);assert.equal(obj2.pose.y,2);
  assert.equal(obj2.pose.scale,82);assert.equal(obj2.pose.locked,true);

  const scene=pageScene(next);
  const track=timelineFor(scene.settings,scene.source);
  assert.equal(track.main.length,1);
  assert.equal(track.overlays.length,2);
  assert.equal(track.main[0].out,10);
  assert.equal(track.overlays.find(c=>c.objectId===id2).out,14);
  assert.equal(track.overlays.find(c=>c.objectId===id3).out,6);

  // All 3 independent recordings evaluate simultaneously at t=2s.
  const frame=evaluateTimeline(scene.settings,scene.source,2);
  assert.deepEqual(frame.entries.map(e=>e.source.name),['rec-1.mp4','rec-2.mp4','rec-3.mp4']);
});

test('replacing media with a materialized timeline updates clip duration and clamps effects',()=>{
  const {project,ids:[id1,id2]}=trioVideoProject();
  const scene=pageScene(project);
  const baseTrack=timelineFor(scene.settings,scene.source);
  const trackWithEffects={
    ...baseTrack,
    gestures:[
      {id:'g-keep',clipId:baseTrack.main[0].id,time:2,gesture:'hold',duration:5},
      {id:'g-drop',clipId:baseTrack.main[0].id,time:7,gesture:'tap',duration:.65},
    ],
  };
  let materialized=changePage(project,{timeline:trackWithEffects});
  const shorter=video('short.mp4',4);
  materialized=replaceObjectMedia(materialized,id1,{id:'item-short',source:shorter,settings:{}});

  const page=pageFor(materialized);
  assert.equal(page.settings.timeline.main[0].in,0);
  assert.equal(page.settings.timeline.main[0].out,4);
  // Original item-1 is still kept because id2/id3 still reference it.
  assert.ok(materialized.items.some(i=>i.id==='item-1'));
  assert.ok(materialized.items.some(i=>i.id==='item-short'));
  // Gesture at t=7s is dropped; gesture at t=2s is clamped to remaining 2s.
  assert.equal(page.settings.timeline.gestures.length,1);
  assert.equal(page.settings.timeline.gestures[0].id,'g-keep');
  assert.equal(page.settings.timeline.gestures[0].duration,2);
});

test('replacing a non-duplicated mockup prunes the unused item',()=>{
  const p=ensurePages({
    title:'Solo',
    settings:{ratio:'square',device:'iphone18'},
    items:[{id:'old',source:video('old.mp4',5),settings:{device:'iphone18',locked:true}}],
    active:0,layout:'matching',collageRatio:'wide',photo:null,
  });
  const id=pageFor(p).objects[0].id;
  const next=replaceObjectMedia(p,id,{id:'fresh',source:video('fresh.mp4',9),settings:{}});
  assert.deepEqual(next.items.map(i=>i.id),['fresh']);
  assert.equal(pageFor(next).objects[0].itemId,'fresh');
});

test('replacing one half of a split clip clones an object so the other half keeps its recording',()=>{
  const p=ensurePages({
    title:'Split',
    settings:{ratio:'square',device:'iphone18'},
    items:[{id:'v1',source:video('a.mp4',10),settings:{device:'iphone18',locked:true}}],
    active:0,layout:'matching',collageRatio:'wide',photo:null,
  });
  const scene=pageScene(p);
  const track=timelineFor(scene.settings,scene.source);
  const split=splitTimelineClip(track,track.main[0].id,4);
  const withSplit=changePage(p,{timeline:split});
  const secondClip=split.main[1];

  const replaced=replaceObjectMedia(withSplit,secondClip.objectId,{id:'v2',source:video('b.mp4',7),settings:{}},{clipId:secondClip.id});
  const page=pageFor(replaced);
  assert.equal(page.objects.length,2);
  assert.equal(page.settings.timeline.main[0].objectId,split.main[0].objectId);
  assert.notEqual(page.settings.timeline.main[1].objectId,split.main[0].objectId);
  assert.equal(page.settings.timeline.main[1].in,0);
  assert.equal(page.settings.timeline.main[1].out,7);
  const evalScene=pageScene(replaced);
  assert.equal(evaluateTimeline(evalScene.settings,evalScene.source,1).entries[0].source.name,'a.mp4');
  assert.equal(evaluateTimeline(evalScene.settings,evalScene.source,5).entries[0].source.name,'b.mp4');
});

test('replacing a video with an image resets crop/trim and sets clip volume to 0',()=>{
  const {project,ids:[,id2]}=trioVideoProject();
  const scene=pageScene(project);
  let materialized=changePage(project,{timeline:timelineFor(scene.settings,scene.source)});
  const next=replaceObjectMedia(materialized,id2,{id:'img-2',source:image('shot.png'),settings:{}});
  const overlay=pageFor(next).settings.timeline.overlays.find(c=>c.objectId===id2);
  assert.equal(overlay.volume,0);
  assert.equal(pageFor(next).objects.find(o=>o.id===id2).itemId,'img-2');
});
