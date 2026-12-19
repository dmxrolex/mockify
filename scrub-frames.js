// Scrubbing preview for recordings. A precise video seek has to decode from the previous keyframe,
// which on phones can take a few hundred milliseconds per position, so dragging the playhead
// lagged. While the user scrubs, we decode small frames in order in the background (sequential
// decoding is fast) and keep them as JPEGs; the canvas shows the nearest one at once and the
// exact frame replaces it when the real seek lands.
import {Input,ALL_FORMATS,BlobSource,CanvasSink} from 'mediabunny';

const STEP=1/8,WIDTH=360,MAX_FRAMES=1200,KEEP_BITMAPS=16;
const activeScrubs=new Set();

// Free all scrub preview bitmaps, JPEGs and background decoders before a heavy video export
// so weak mobile devices don't run two VideoDecoders or hold hundreds of JPEGs in RAM at once.
export function releaseScrubCaches(){
  for(const scrub of activeScrubs)scrub.clear();
}

export function scrubFrames(media){
  const blobs=new Map(),bitmaps=new Map(),pending=new Set(),stand=new WeakMap();
  let stopped=false,started=false,generation=0,listeners=new Set();
  async function build(from,gen){
    started=true;
    const input=new Input({formats:ALL_FORMATS,source:new BlobSource(media.blob)});
    try{
      const track=await input.getPrimaryVideoTrack();if(!track||stopped||gen!==generation)return;
      const start=await track.getFirstTimestamp(),end=await track.computeDuration();
      const count=Math.min(MAX_FRAMES,Math.floor((end-start)/STEP)+1),first=Math.max(0,Math.min(count-1,Math.round(from/STEP)));
      // From where the user is scrubbing to the end, then the beginning.
      const order=[...Array(count).keys()].map(i=>(first+i)%count);
      const scale=Math.min(1,WIDTH/Math.max(1,track.displayWidth));
      const sink=new CanvasSink(track,{width:Math.max(2,Math.round(track.displayWidth*scale)),height:Math.max(2,Math.round(track.displayHeight*scale)),fit:'fill',poolSize:1});
      let index=0;
      for await(const wrapped of sink.canvasesAtTimestamps(order.map(i=>start+i*STEP))){
        if(stopped||gen!==generation)break;const slot=order[index++];
        if(!wrapped)continue;
        const canvas=wrapped.canvas,blob=canvas.convertToBlob?await canvas.convertToBlob({type:'image/jpeg',quality:.72}):await new Promise(done=>canvas.toBlob(done,'image/jpeg',.72));
        if(stopped||gen!==generation)break;
        if(blob)blobs.set(slot,blob);
        if(index%4===0)for(const listener of listeners)listener();
        await new Promise(done=>setTimeout(done,0));
      }
    }catch(error){console.warn('Mockify: scrub preview unavailable',error);}
    finally{input.dispose?.();}
  }
  function nearest(slot){
    for(let d=0;d<=24;d++){if(bitmaps.has(slot-d))return slot-d;if(bitmaps.has(slot+d))return slot+d;}
    return null;
  }
  function load(slot,onReady){
    if(pending.has(slot)||bitmaps.has(slot)||!blobs.has(slot))return;
    pending.add(slot);
    createImageBitmap(blobs.get(slot)).then(bitmap=>{
      pending.delete(slot);if(stopped){bitmap.close();return;}
      bitmaps.set(slot,bitmap);
      while(bitmaps.size>KEEP_BITMAPS){const [old,image]=bitmaps.entries().next().value;bitmaps.delete(old);image.close();}
      onReady?.();
    },()=>pending.delete(slot));
  }
  const api={
    // Start decoding (once) from the scrub position.
    warm(time){if(!started&&!stopped&&media.blob)void build(time,generation);},
    onProgress(listener){listeners.add(listener);return()=>listeners.delete(listener);},
    // A stand-in media for the frame nearest `time`, or null. Calls onReady when a closer one is decoded.
    frameAt(time,onReady){
      const slot=Math.round(time/STEP);
      if(!bitmaps.has(slot)){let blobSlot=null;for(let d=0;d<=24&&blobSlot===null;d++){if(blobs.has(slot-d))blobSlot=slot-d;else if(blobs.has(slot+d))blobSlot=slot+d;}if(blobSlot!==null)load(blobSlot,onReady);}
      const found=nearest(slot);if(found===null)return null;
      const bitmap=bitmaps.get(found);
      if(!stand.has(bitmap))stand.set(bitmap,{...media,kind:'image',element:bitmap,scrubbing:true});
      return stand.get(bitmap);
    },
    clear(){generation++;started=false;for(const image of bitmaps.values())image.close();bitmaps.clear();blobs.clear();},
    dispose(){stopped=true;generation++;activeScrubs.delete(api);listeners.clear();for(const image of bitmaps.values())image.close();bitmaps.clear();blobs.clear();},
  };
  activeScrubs.add(api);
  return api;
}
