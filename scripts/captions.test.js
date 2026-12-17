import test from 'node:test';
import assert from 'node:assert/strict';
import {addCaption,captionAt,removeCaption,updateCaption} from '../captions-model.js';

test('captions are added in time order and edited or removed by id',()=>{
  let captions=addCaption(null,{start:3,duration:10,text:'Later'});
  captions=addCaption(captions,{start:1,duration:10,text:'First'});
  assert.deepEqual(captions.items.map(item=>item.text),['First','Later']);
  assert.equal(captions.style,'bubble');
  const [first]=captions.items;
  assert.equal(updateCaption(captions,first.id,{text:'Hi'}).items[0].text,'Hi');
  assert.equal(removeCaption(captions,first.id).items.length,1);
});

test('a caption never runs past the video, and the latest started one shows',()=>{
  const captions=addCaption(addCaption(null,{start:1,duration:4,text:'A'}),{start:2,duration:4,text:'B'});
  assert.equal(captions.items.at(-1).end,4);
  assert.equal(captionAt(captions,1.5).text,'A');
  assert.equal(captionAt(captions,2.5).text,'B');
  assert.equal(captionAt(captions,4.5),null);
});
