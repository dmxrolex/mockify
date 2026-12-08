// Auto backdrop: a three-stop gradient taken from a picture's own colours, so an imported
// screenshot sits on a background that belongs to it. Grey pictures get a soft neutral.
let sampler;const cache=new WeakMap();
// Hex output: every canvas and CSS engine in Telegram's webviews reads it.
function hsl(h,s,l){h=((h%360)+360)%360;s/=100;l/=100;const k=n=>(n+h/30)%12,a=s*Math.min(l,1-l),f=n=>l-a*Math.max(-1,Math.min(k(n)-3,9-k(n),1));return '#'+[0,8,4].map(n=>Math.round(f(n)*255).toString(16).padStart(2,'0')).join('');}

export function imageColors(media){
  const element=media?.element;if(!element||!media.width||!media.height)return null;
  if(media.kind!=='video'&&cache.has(element))return cache.get(element);
  try{
    sampler??=document.createElement('canvas');sampler.width=sampler.height=40;
    const ctx=sampler.getContext('2d',{willReadFrequently:true});ctx.clearRect(0,0,40,40);ctx.drawImage(element,0,0,40,40);
    const colors=paletteFrom(ctx.getImageData(0,0,40,40).data);if(media.kind!=='video')cache.set(element,colors);return colors;
  }catch{return null;}
}

// Pixels vote for one of 18 hue bins by how colourful they are; the winning bin sets the hue.
export function paletteFrom(data){
  const bins=Array.from({length:18},()=>({weight:0,x:0,y:0,s:0})),total={n:0,l:0};
  for(let i=0;i<data.length;i+=4){
    if(data[i+3]<128)continue;
    const r=data[i]/255,g=data[i+1]/255,b=data[i+2]/255,max=Math.max(r,g,b),min=Math.min(r,g,b),l=(max+min)/2,d=max-min;
    total.n++;total.l+=l;
    const s=d?d/(1-Math.abs(2*l-1)):0;if(s<.22||l<.12||l>.92)continue;
    const h=(max===r?((g-b)/d+6)%6:max===g?(b-r)/d+2:(r-g)/d+4)*60,w=s*d,bin=bins[Math.floor(h/20)%18];
    bin.weight+=w;bin.x+=Math.cos(h*Math.PI/180)*w;bin.y+=Math.sin(h*Math.PI/180)*w;bin.s+=s*w;
  }
  const best=bins.reduce((a,b)=>b.weight>a.weight?b:a),light=total.n?total.l/total.n:.5;
  // Less than a few per cent of colourful pixels: a calm neutral, darker for light screenshots.
  if(!total.n||best.weight<total.n*.012)return light>.55?['#9aa3b5','#5b6377','#262a35']:['#eef0f5','#c3c8d3','#8b92a3'];
  const h=(Math.atan2(best.y,best.x)*180/Math.PI+360)%360,s=Math.min(78,Math.max(38,best.s/best.weight*100));
  return [hsl(h-8,s*.85,80),hsl(h,s,56),hsl(h+12,s*.9,27)];
}
// Cut-out images (logos, stickers): at least 4% clear pixels, including some on the outer edge.
const alphaCache=new WeakMap();
export function hasTransparency(media){
  const element=media?.element;if(!element||media.kind==='video'||!media.width||!media.height)return false;
  if(alphaCache.has(element))return alphaCache.get(element);
  let result=false;
  try{const c=document.createElement('canvas');c.width=c.height=48;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(element,0,0,48,48);
    const d=ctx.getImageData(0,0,48,48).data;let clear=0,edge=0;
    for(let i=0,p=0;i<d.length;i+=4,p++){if(d[i+3]<200){clear++;const x=p%48,y=(p/48)|0;if(x<2||y<2||x>45||y>45)edge++;}}
    result=clear>48*48*.04&&edge>8;}catch{}
  alphaCache.set(element,result);return result;
}
