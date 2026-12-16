import test from 'node:test';
import assert from 'node:assert/strict';
import {setObjectBorder,borderChoice,pageScene} from '../page-model.js';
import {frameAspectFor,innerBox} from '../asset-library.js';

const project={settings:{device:'flat'},items:[{id:'a',source:{kind:'image',width:1600,height:900}}],
  pages:[{id:'p',mode:'editor',objects:[{id:'o',itemId:'a',pose:{device:'flat',scale:80,x:5,y:-3,roll:4,locked:false}}],selectedObjectId:'o',settings:{device:'flat',selectedLayerId:'o',layers:[{id:'o',type:'image'}]}}],pageIndex:0};
const pose=p=>p.pages[0].objects[0].pose;

test('every frame keeps the photo uncropped: its inner area has the photo proportions',()=>{
  for(const kind of ['border','browser','polaroid','film','glass','box']){
    const fa=frameAspectFor(kind,16/9,{borderWidth:9}),box=innerBox(kind,{borderWidth:9},fa*1000,1000);
    assert.ok(Math.abs(box.width/box.height-16/9)<1e-3,kind);
  }
});

test('plain borders, frames, the iPhone and back to none',()=>{
  let next=setObjectBorder(project,'o','white',{width:10});
  assert.equal(pose(next).assetKind,'border');assert.equal(pose(next).borderStyle,'white');assert.equal(pose(next).borderWidth,10);
  assert.equal(borderChoice(pose(next)),'white');
  assert.equal(pose(next).x,5);assert.equal(pose(next).roll,4);
  next=setObjectBorder(next,'o','film');
  assert.equal(pose(next).assetKind,'film');assert.equal(pose(next).borderStyle,undefined);assert.equal(borderChoice(pose(next)),'film');
  next=setObjectBorder(next,'o','phone');
  assert.equal(pose(next).device,'iphone18');assert.equal(pose(next).assetKind,undefined);assert.equal(borderChoice(pose(next)),'phone');
  next=setObjectBorder(next,'o','none');
  assert.equal(pose(next).device,'flat');assert.equal(pose(next).assetKind,undefined);assert.equal(borderChoice(pose(next)),'none');
  assert.equal(pageScene(next,0).settings.pageObjects[0].pose.frameAspect,undefined);
});

test('a crop made before a border stays on the photo inside it, and comes back without the border',()=>{
  const crop={left:.25,right:.25,top:0,bottom:0},cropped={...project,pages:[{...project.pages[0],objects:[{...project.pages[0].objects[0],pose:{...pose(project),imageCrop:crop}}]}]};
  let next=setObjectBorder(cropped,'o','white',{width:4});
  assert.deepEqual(pose(next).photoCrop,crop);assert.equal(pose(next).imageCrop,undefined);
  const box=innerBox('border',pose(next),pose(next).frameAspect*1000,1000);
  assert.ok(Math.abs(box.width/box.height-800/900)<1e-3,'border takes the cropped shape');
  next=setObjectBorder(next,'o','gold');
  assert.deepEqual(pose(next).photoCrop,crop);
  next=setObjectBorder(next,'o','none');
  assert.deepEqual(pose(next).imageCrop,crop);assert.equal(pose(next).photoCrop,undefined);
});

test('a cropped photo keeps its crop and rotation when it goes into the iPhone',()=>{
  const crop={left:.25,right:.25},cropped={...project,pages:[{...project.pages[0],objects:[{...project.pages[0].objects[0],pose:{...pose(project),imageCrop:crop}}]}]};
  let next=setObjectBorder(cropped,'o','phone');
  assert.deepEqual(pose(next).imageCrop,crop);assert.equal(pose(next).roll,4,'cropped near-square, it stays upright');
  next=setObjectBorder(setObjectBorder(cropped,'o','white'),'o','phone');
  assert.deepEqual(pose(next).imageCrop,crop);assert.equal(pose(next).photoCrop,undefined);
});

test('a landscape picture goes into the iPhone on its side, and back upright without it',()=>{
  let next=setObjectBorder(project,'o','phone');
  assert.equal(pose(next).device,'iphone18');assert.equal(pose(next).screenTurn,90);assert.equal(pose(next).roll,4-90);assert.equal(pose(next).cleanup,'off');
  next=setObjectBorder(next,'o','white');
  assert.equal(pose(next).screenTurn,90);assert.equal(pose(next).roll,4-90);
  const box=innerBox('border',pose(next),pose(next).frameAspect*1000,1000);
  assert.ok(Math.abs(box.width/box.height-900/1600)<1e-3,'the border wraps the turned picture');
  next=setObjectBorder(next,'o','phone');
  assert.equal(pose(next).roll,4-90,'turning only happens once');
});

test('a cropped landscape picture turns its crop with it',()=>{
  const crop={top:.1},cropped={...project,pages:[{...project.pages[0],objects:[{...project.pages[0].objects[0],pose:{...pose(project),imageCrop:crop}}]}]};
  const next=setObjectBorder(cropped,'o','phone');
  assert.equal(pose(next).screenTurn,90);assert.deepEqual(pose(next).imageCrop,{left:0,top:0,right:.1,bottom:0});
});
