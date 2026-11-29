// Remove background, on the device and off the main thread (see cutout-worker.js). Nothing is
// uploaded and nothing is paid per image; the model loads on first use and stays cached.
import {loadMedia} from './media.js';

const SIZE=320,WORK=1024,MAX_SIDE=2048;
let worker=null;
function getWorker(){worker??=new Worker(new URL('./cutout-worker.js',import.meta.url),{type:'module'});return worker;}
function ask(message,transfer=[]){
  return new Promise((resolve,reject)=>{const w=getWorker();
    const done=({data})=>{if(data.type==='progress')return;w.removeEventListener('message',done);w.removeEventListener('error',fail);data.type==='error'?reject(Error(data.message||'cutout')):resolve(data);};
    const fail=event=>{w.removeEventListener('message',done);w.removeEventListener('error',fail);worker?.terminate();worker=null;reject(Error(event.message||'worker'));};
    w.addEventListener('message',done);w.addEventListener('error',fail);w.postMessage(message,transfer);});
}
// Start loading the model as soon as someone opens the menu that offers it.
export function preloadCutout(){ask({type:'warm'}).catch(()=>{});}

function pixels(element,w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';ctx.drawImage(element,0,0,w,h);const data=ctx.getImageData(0,0,w,h);c.width=c.height=1;return data;}

export async function removeBackground(media){
  if(media?.kind!=='image'||!media.element)throw Error('Choose a photo first');
  const scaleWork=Math.min(1,WORK/Math.max(media.width,media.height)),ww=Math.max(1,Math.round(media.width*scaleWork)),wh=Math.max(1,Math.round(media.height*scaleWork));
  const small=pixels(media.element,SIZE,SIZE),image=pixels(media.element,ww,wh);
  const {alpha}=await ask({type:'cut',small,image},[small.data.buffer,image.data.buffer]);
  const mask=document.createElement('canvas');mask.width=ww;mask.height=wh;const m=mask.getContext('2d'),data=m.createImageData(ww,wh);
  for(let i=0;i<alpha.length;i++)data.data[i*4+3]=alpha[i];m.putImageData(data,0,0);
  const scale=Math.min(1,MAX_SIDE/Math.max(media.width,media.height)),w=Math.round(media.width*scale),h=Math.round(media.height*scale);
  const out=document.createElement('canvas');out.width=w;out.height=h;
  const ctx=out.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';
  ctx.drawImage(media.element,0,0,w,h);ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0,w,h);
  // Trim the empty margin (found on the small mask) so the cut-out sits and scales like any object.
  let left=ww,top=wh,right=-1,bottom=-1;
  for(let y=0;y<wh;y++)for(let x=0;x<ww;x++)if(alpha[y*ww+x]>12){if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;if(y>bottom)bottom=y;}
  if(right<0)throw Error('No clear subject was found in this photo');
  const k=w/ww,pad=Math.round(Math.max(w,h)*.01),cx=Math.max(0,Math.floor(left*k)-pad),cy=Math.max(0,Math.floor(top*k)-pad),cw=Math.min(w,Math.ceil((right+1)*k)+pad)-cx,ch=Math.min(h,Math.ceil((bottom+1)*k)+pad)-cy;
  const trimmed=document.createElement('canvas');trimmed.width=cw;trimmed.height=ch;trimmed.getContext('2d').drawImage(out,cx,cy,cw,ch,0,0,cw,ch);
  const blob=await new Promise((resolve,reject)=>trimmed.toBlob(value=>value?resolve(value):reject(Error('Could not save the cut-out')),'image/png'));
  out.width=out.height=trimmed.width=trimmed.height=mask.width=mask.height=1;
  return loadMedia({kind:'image',name:(media.name||'photo').replace(/\.[^.]+$/,'')+' cut-out.png',blob});
}
