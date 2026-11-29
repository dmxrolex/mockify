// Remove background: the photo goes to our worker, which uses Cloudflare Images' BiRefNet
// (see cutout-api.js). Nothing to download on the phone; the result is trimmed here.
import {loadMedia} from './media.js';

const MAX_SIDE=2048;
function encode(media){
  const scale=Math.min(1,MAX_SIDE/Math.max(media.width,media.height)),w=Math.round(media.width*scale),h=Math.round(media.height*scale);
  const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(media.element,0,0,w,h);
  // PNG keeps any transparency the photo already has; everything else goes as a sharp JPEG.
  const png=media.blob?.type==='image/png'&&w*h<=1600*1600;
  return new Promise((resolve,reject)=>c.toBlob(blob=>{c.width=c.height=1;blob?resolve(blob):reject(Error('Could not read this photo'));},png?'image/png':'image/jpeg',.93));
}
async function trim(blob){
  const media=await loadMedia({kind:'image',name:'cut.png',blob}),w=media.width,h=media.height;
  const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(media.element,0,0);
  const px=ctx.getImageData(0,0,w,h).data;let left=w,top=h,right=-1,bottom=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(px[(y*w+x)*4+3]>12){if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;if(y>bottom)bottom=y;}
  URL.revokeObjectURL(media.url);
  if(right<0)throw Error('No clear subject was found in this photo');
  const pad=Math.round(Math.max(w,h)*.01),x=Math.max(0,left-pad),y=Math.max(0,top-pad),cw=Math.min(w,right+pad+1)-x,ch=Math.min(h,bottom+pad+1)-y;
  const out=document.createElement('canvas');out.width=cw;out.height=ch;out.getContext('2d').drawImage(c,x,y,cw,ch,0,0,cw,ch);c.width=c.height=1;
  return new Promise((resolve,reject)=>out.toBlob(value=>{out.width=out.height=1;value?resolve(value):reject(Error('Could not save the cut-out'));},'image/png'));
}

export async function removeBackground(media,telegram){
  if(media?.kind!=='image'||!media.element)throw Error('Choose a photo first');
  if(!telegram?.initData)throw Error('Open Mockify in Telegram to remove backgrounds');
  const body=await encode(media);
  let response;
  try{response=await fetch('/api/cutout',{method:'POST',headers:{'Content-Type':body.type,'X-Telegram-Init-Data':telegram.initData},body});}
  catch{throw Error('No connection. Check your internet and try again.');}
  if(!response.ok){const data=await response.json().catch(()=>({}));const error=Error(data.error||'Could not remove the background. Try again.');error.reason=data.reason;throw error;}
  const blob=await trim(await response.blob());
  return loadMedia({kind:'image',name:(media.name||'photo').replace(/\.[^.]+$/,'')+' cut-out.png',blob});
}
