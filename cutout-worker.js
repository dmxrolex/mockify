// Background removal worker: keeps the editor responsive while the model runs.
// Model: "silueta", a compressed U²-Net (Apache-2.0, 44 MB), shipped in two parts so each file
// stays under the hosting limit. Pipeline: 320² saliency mask → drop stray specks → edge-aware
// guided filter against the photo at up to 1024 px, which pulls the mask onto real edges.
import part0 from './assets/models/silueta.part0.bin?url';
import part1 from './assets/models/silueta.part1.bin?url';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

const SIZE=320;
let session=null;
async function model(){
  session??=(async()=>{
    const ort=await import('onnxruntime-web/wasm');
    ort.env.wasm.wasmPaths={wasm:wasmUrl};ort.env.wasm.numThreads=1;
    const parts=await Promise.all([part0,part1].map(async url=>{const response=await fetch(url);if(!response.ok)throw Error('model');return new Uint8Array(await response.arrayBuffer());}));
    const bytes=new Uint8Array(parts[0].length+parts[1].length);bytes.set(parts[0]);bytes.set(parts[1],parts[0].length);
    return {ort,run:await ort.InferenceSession.create(bytes,{executionProviders:['wasm'],graphOptimizationLevel:'all'})};
  })().catch(error=>{session=null;throw error;});
  return session;
}

async function saliency(small){
  const {ort,run}=await model(),plane=SIZE*SIZE,data=new Float32Array(plane*3),px=small.data;
  let max=1;for(let i=0;i<px.length;i+=4)max=Math.max(max,px[i],px[i+1],px[i+2]);
  const mean=[.485,.456,.406],std=[.229,.224,.225];
  for(let i=0;i<plane;i++)for(let c=0;c<3;c++)data[c*plane+i]=(px[i*4+c]/max-mean[c])/std[c];
  const out=(await run.run({[run.inputNames[0]]:new ort.Tensor('float32',data,[1,3,SIZE,SIZE])}))[run.outputNames[0]].data;
  let lo=Infinity,hi=-Infinity;for(const v of out){if(v<lo)lo=v;if(v>hi)hi=v;}
  const mask=new Float32Array(plane),span=hi-lo||1;for(let i=0;i<plane;i++)mask[i]=(out[i]-lo)/span;
  return mask;
}

// Keep the subject's own pieces: connected areas smaller than 4% of the largest are noise.
export function dropSpecks(mask,w,h){
  const label=new Int32Array(w*h).fill(-1),sizes=[],stack=[];
  for(let start=0;start<mask.length;start++){
    if(mask[start]<.5||label[start]>=0)continue;
    const id=sizes.length;let size=0;label[start]=id;stack.push(start);
    while(stack.length){const i=stack.pop();size++;const x=i%w,y=(i/w)|0;
      for(const j of [x>0?i-1:-1,x<w-1?i+1:-1,y>0?i-w:-1,y<h-1?i+w:-1])if(j>=0&&label[j]<0&&mask[j]>=.5){label[j]=id;stack.push(j);}}
    sizes.push(size);
  }
  if(!sizes.length)return mask;
  const keep=Math.max(...sizes)*.04;
  // Soft pixels next to a removed speck fade with it; those near kept areas stay.
  const out=new Float32Array(mask);for(let i=0;i<out.length;i++)if(label[i]>=0&&sizes[label[i]]<keep)out[i]=0;
  return out;
}

// Box mean over radius r with a summed-area table (O(1) per pixel).
function boxMean(src,w,h,r){
  const sat=new Float64Array((w+1)*(h+1));
  for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){row+=src[y*w+x];sat[(y+1)*(w+1)+x+1]=sat[y*(w+1)+x+1]+row;}}
  const out=new Float32Array(w*h);
  for(let y=0;y<h;y++){const y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);for(let x=0;x<w;x++){const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1);
    out[y*w+x]=(sat[y1*(w+1)+x1]-sat[y0*(w+1)+x1]-sat[y1*(w+1)+x0]+sat[y0*(w+1)+x0])/((x1-x0)*(y1-y0));}}
  return out;
}
// He et al.'s guided filter: the output follows the mask but takes its edges from the photo.
export function guidedFilter(guide,p,w,h,r,eps){
  const n=w*h,Ip=new Float32Array(n),II=new Float32Array(n);
  for(let i=0;i<n;i++){Ip[i]=guide[i]*p[i];II[i]=guide[i]*guide[i];}
  const mI=boxMean(guide,w,h,r),mp=boxMean(p,w,h,r),mIp=boxMean(Ip,w,h,r),mII=boxMean(II,w,h,r),a=new Float32Array(n),b=new Float32Array(n);
  for(let i=0;i<n;i++){const cov=mIp[i]-mI[i]*mp[i],varI=mII[i]-mI[i]*mI[i];a[i]=cov/(varI+eps);b[i]=mp[i]-a[i]*mI[i];}
  const ma=boxMean(a,w,h,r),mb=boxMean(b,w,h,r),q=new Float32Array(n);
  for(let i=0;i<n;i++)q[i]=Math.max(0,Math.min(1,ma[i]*guide[i]+mb[i]));
  return q;
}
function upsample(mask,size,w,h){
  const out=new Float32Array(w*h);
  for(let y=0;y<h;y++){const fy=Math.max(0,(y+.5)*size/h-.5),y0=Math.min(size-1,fy|0),y1=Math.min(size-1,y0+1),ty=fy-y0;
    for(let x=0;x<w;x++){const fx=Math.max(0,(x+.5)*size/w-.5),x0=Math.min(size-1,fx|0),x1=Math.min(size-1,x0+1),tx=fx-x0;
      out[y*w+x]=(mask[y0*size+x0]*(1-tx)+mask[y0*size+x1]*tx)*(1-ty)+(mask[y1*size+x0]*(1-tx)+mask[y1*size+x1]*tx)*ty;}}
  return out;
}
const curve=v=>{const t=Math.max(0,Math.min(1,(v-.1)/.8));return t*t*(3-2*t);};

self.onmessage=async({data})=>{
  if(data.type==='warm'){try{await model();self.postMessage({type:'warm'});}catch{self.postMessage({type:'error'});}return;}
  try{
    const {small,image}=data,w=image.width,h=image.height;
    const mask=dropSpecks(await saliency(small),SIZE,SIZE),coarse=upsample(mask,SIZE,w,h);
    const guide=new Float32Array(w*h),px=image.data;for(let i=0;i<w*h;i++)guide[i]=(px[i*4]*.299+px[i*4+1]*.587+px[i*4+2]*.114)/255;
    const fine=guidedFilter(guide,coarse,w,h,Math.max(2,Math.round(Math.max(w,h)/170)),1.5e-3);
    const alpha=new Uint8ClampedArray(w*h);
    // Inside the subject trust the model; along the edges use the refined mask.
    for(let i=0;i<w*h;i++){const c=coarse[i],v=c>.92||c<.04?c:fine[i];alpha[i]=Math.round(curve(v)*255);}
    self.postMessage({type:'done',alpha,width:w,height:h},[alpha.buffer]);
  }catch(error){self.postMessage({type:'error',message:String(error?.message??error)});}
};
