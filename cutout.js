// Remove background, on the device: U²-Net-p (Apache-2.0, 4.6 MB) run by onnxruntime-web (MIT).
// Nothing is uploaded and nothing is paid per image. The model and runtime load on first use
// only, then stay cached by the browser.
import modelUrl from './assets/models/u2netp.onnx?url';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import {loadMedia} from './media.js';

const SIZE=320,MAX_SIDE=2048;
let session=null;
async function model(){
  session??=(async()=>{
    const ort=await import('onnxruntime-web/wasm');
    ort.env.wasm.wasmPaths={wasm:wasmUrl};ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
    return {ort,run:await ort.InferenceSession.create(modelUrl,{executionProviders:['wasm'],graphOptimizationLevel:'all'})};
  })().catch(error=>{session=null;throw error;});
  return session;
}
export const preloadCutout=()=>model().catch(()=>{});

// The salient-object mask at 320×320, scaled to 0–1.
async function maskFor(element){
  const {ort,run}=await model();
  const input=document.createElement('canvas');input.width=input.height=SIZE;
  const ctx=input.getContext('2d',{willReadFrequently:true});ctx.drawImage(element,0,0,SIZE,SIZE);
  const pixels=ctx.getImageData(0,0,SIZE,SIZE).data,plane=SIZE*SIZE,data=new Float32Array(plane*3);
  let max=1;for(let i=0;i<pixels.length;i+=4)max=Math.max(max,pixels[i],pixels[i+1],pixels[i+2]);
  const mean=[.485,.456,.406],std=[.229,.224,.225];
  for(let i=0;i<plane;i++)for(let c=0;c<3;c++)data[c*plane+i]=(pixels[i*4+c]/max-mean[c])/std[c];
  const result=await run.run({[run.inputNames[0]]:new ort.Tensor('float32',data,[1,3,SIZE,SIZE])});
  const out=result[run.outputNames[0]].data;let lo=Infinity,hi=-Infinity;
  for(const v of out){if(v<lo)lo=v;if(v>hi)hi=v;}
  const mask=new Float32Array(plane),span=hi-lo||1;for(let i=0;i<plane;i++)mask[i]=(out[i]-lo)/span;
  return mask;
}

// Crisp but soft edges: lift the mask's contrast so backgrounds drop out and subjects stay solid.
const curve=v=>{const t=Math.max(0,Math.min(1,(v-.12)/.76));return t*t*(3-2*t);};

export async function removeBackground(media){
  if(media?.kind!=='image'||!media.element)throw Error('Choose a photo first');
  const mask=await maskFor(media.element);
  const alpha=document.createElement('canvas');alpha.width=alpha.height=SIZE;
  const a=alpha.getContext('2d'),image=a.createImageData(SIZE,SIZE);
  for(let i=0;i<mask.length;i++){image.data[i*4+3]=Math.round(curve(mask[i])*255);}
  a.putImageData(image,0,0);
  const scale=Math.min(1,MAX_SIDE/Math.max(media.width,media.height)),w=Math.round(media.width*scale),h=Math.round(media.height*scale);
  const out=document.createElement('canvas');out.width=w;out.height=h;
  const ctx=out.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';
  ctx.drawImage(media.element,0,0,w,h);ctx.globalCompositeOperation='destination-in';ctx.drawImage(alpha,0,0,w,h);
  // Trim the empty margin so the cut-out sits and scales like any other object.
  const px=ctx.getImageData(0,0,w,h).data;let left=w,top=h,right=-1,bottom=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(px[(y*w+x)*4+3]>12){if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;if(y>bottom)bottom=y;}
  if(right<0)throw Error('No clear subject was found in this photo');
  const pad=Math.round(Math.max(w,h)*.01),cx=Math.max(0,left-pad),cy=Math.max(0,top-pad),cw=Math.min(w,right+pad+1)-cx,ch=Math.min(h,bottom+pad+1)-cy;
  const trimmed=document.createElement('canvas');trimmed.width=cw;trimmed.height=ch;trimmed.getContext('2d').drawImage(out,cx,cy,cw,ch,0,0,cw,ch);
  const blob=await new Promise((resolve,reject)=>trimmed.toBlob(value=>value?resolve(value):reject(Error('Could not save the cut-out')),'image/png'));
  out.width=out.height=trimmed.width=trimmed.height=1;
  return loadMedia({kind:'image',name:(media.name||'photo').replace(/\.[^.]+$/,'')+' cut-out.png',blob});
}
