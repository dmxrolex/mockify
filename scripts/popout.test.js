import test from 'node:test';
import assert from 'node:assert/strict';
import {clampBox,cropBox,boxCrop,snapBox,popOutPose,MIN_SIDE} from '../popout-model.js';

test('boxes stay inside the visible crop and round-trip through crops',()=>{
  const limit=cropBox({left:.1,top:.2,right:.1,bottom:.1});
  const box=clampBox({x:0,y:0,w:2,h:.001},limit);
  assert.ok(box.x>=.1&&box.y>=.2&&box.x+box.w<=.9+1e-9&&box.h===MIN_SIDE);
  const crop=boxCrop({x:.1,y:.3,w:.5,h:.2});
  assert.deepEqual(cropBox(crop),{x:.1,y:.3,w:.5,h:.2*1+0*crop.bottom});
});

test('edges snap to a nearby card boundary',()=>{
  const width=200,height=200,data=new Float32Array(width*height).fill(20);
  for(let y=60;y<120;y++)for(let x=30;x<170;x++)data[y*width+x]=230; // a bright card
  const snapped=snapBox({data,width,height},{x:.17,y:.32,w:.68,h:.27});
  assert.ok(Math.abs(snapped.y-.3)<.01&&Math.abs(snapped.y+snapped.h-.6)<.01);
  assert.ok(Math.abs(snapped.x-.15)<.01&&Math.abs(snapped.x+snapped.w-.85)<.01);
});

test('a popped card keeps its place, grows and stays on the canvas',()=>{
  const media={width:1000,height:2000},canvas={width:1000,height:1000};
  const pose=popOutPose(media,{x:.1,y:.1,w:.8,h:.1},{cx:500,cy:200,width:300,height:75},canvas,{zoom:1.2,objectCx:500});
  assert.equal(pose.device,'flat');
  assert.deepEqual(pose.imageCrop,boxCrop({x:.1,y:.1,w:.8,h:.1}));
  const base=Math.min(820/800,800/200),w=800*base*pose.scale/100;
  assert.ok(Math.abs(w-360)<1);
  assert.equal(pose.locked,false);
});
