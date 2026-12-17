import {captionAt} from './captions-model.js';

// Draws the chat caption for the current time on the canvas, so previews, GIFs and exports match.
const FONT='-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const easeBack=t=>{const c=1.4;return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2);};

function wrap(ctx,text,maxWidth,maxLines=5){
  const lines=[];let line='';
  const push=value=>{lines.push(value);return lines.length<maxLines;};
  for(const word of text.split(/\s+/).filter(Boolean)){
    const next=line?line+' '+word:word;
    if(ctx.measureText(next).width<=maxWidth){line=next;continue;}
    if(line&&!push(line)){line='';break;}
    line=word;
    // A word wider than the bubble breaks by characters.
    while(ctx.measureText(line).width>maxWidth&&line.length>1){
      let cut=line.length-1;while(cut>1&&ctx.measureText(line.slice(0,cut)).width>maxWidth)cut--;
      if(!push(line.slice(0,cut))){line='';break;}line=line.slice(cut);
    }
    if(lines.length>=maxLines){line='';break;}
  }
  if(line&&lines.length<maxLines)lines.push(line);
  if(lines.length===maxLines&&lines.join(' ').length<text.replace(/\s+/g,' ').length){
    let last=lines.at(-1);while(last.length>1&&ctx.measureText(last+'…').width>maxWidth)last=last.slice(0,-1);lines[lines.length-1]=last+'…';
  }
  return lines;
}

// Chat bubble: evenly rounded corners and a curved tail at the bottom on the sender's side.
// X() measures from the tail edge outward, so one path serves both sides.
function bubblePath(ctx,x,y,w,h,r,side){
  const dir=side==='out'?1:-1,edge=side==='out'?x+w:x,X=e=>edge+dir*e,k=r*.8,b=y+h;
  ctx.beginPath();
  ctx.moveTo(X(-(w-r)),y);ctx.lineTo(X(-r),y);ctx.arcTo(X(0),y,X(0),y+r,r);
  ctx.lineTo(X(0),b-r);
  ctx.bezierCurveTo(X(0),b-r*.35,X(k*.2),b-k*.08,X(k*.62),b);
  ctx.bezierCurveTo(X(k*.05),b+k*.04,X(-k*.38),b-k*.12,X(-k*.62),b-k*.3);
  ctx.quadraticCurveTo(X(-k*.95),b,X(-r*1.35),b);
  ctx.lineTo(X(-(w-r)),b);ctx.arcTo(X(-w),b,X(-w),b-r,r);ctx.lineTo(X(-w),y+r);ctx.arcTo(X(-w),y,X(-(w-r)),y,r);
  ctx.closePath();
}
// Sent and received colours of each bubble look: [fill, text].
const BUBBLES={bubble:{out:['#effedd','#000'],in:['#ffffff','#000']},blue:{out:['#0a84ff','#fff'],in:['#e9e9eb','#000']}};

export function drawChatCaption(ctx,captions,time,width,height){
  const item=captionAt(captions,time),text=item?.text?.trim();if(!text)return;
  const style=captions.style??'bubble',unit=Math.min(width,height);
  const enter=clamp((time-item.start)/.3,0,1),leave=clamp((item.end-time)/.18,0,1);
  const alpha=Math.min(clamp(enter*2.2,0,1),leave),scale=.86+.14*easeBack(enter);
  ctx.save();ctx.globalAlpha=alpha;ctx.textBaseline='alphabetic';
  if(style==='subtitle'){
    const size=clamp(unit*.058,16,96);ctx.font=`800 ${size}px ${FONT}`;ctx.textAlign='center';
    const lines=wrap(ctx,text,width*.84,3),lineHeight=size*1.18,bottom=height*(width>height?.9:.88),x=width/2;
    ctx.translate(x,bottom);ctx.scale(scale,scale);
    ctx.lineJoin='round';ctx.lineWidth=size*.18;ctx.strokeStyle='rgba(0,0,0,.9)';ctx.fillStyle='#fff';
    lines.forEach((line,index)=>{const y=-(lines.length-1-index)*lineHeight;ctx.strokeText(line,0,y);ctx.fillText(line,0,y);});
  }else if(style==='minimal'){
    const size=clamp(unit*.04,14,68);ctx.font=`600 ${size}px ${FONT}`;ctx.textAlign='center';
    const lines=wrap(ctx,text,width*.78,3),lineHeight=size*1.25,padX=size*.9,padY=size*.55;
    const w=Math.max(...lines.map(line=>ctx.measureText(line).width))+padX*2,h=lines.length*lineHeight+padY*2;
    const bottom=height*(width>height?.92:.9);
    ctx.translate(width/2,bottom-h/2);ctx.scale(scale,scale);
    ctx.beginPath();ctx.roundRect(-w/2,-h/2,w,h,Math.min(h/2,size*1.1));ctx.fillStyle='rgba(0,0,0,.66)';ctx.fill();
    ctx.fillStyle='#fff';lines.forEach((line,index)=>ctx.fillText(line,0,-h/2+padY+size*.98+index*lineHeight));
  }else{
    const size=clamp(unit*.044,15,76);ctx.font=`400 ${size}px ${FONT}`;ctx.textAlign='left';
    const out=item.side!=='in',colors=(BUBBLES[style]??BUBBLES.bubble)[out?'out':'in'];
    const lines=wrap(ctx,text,width*.64,5),lineHeight=size*1.3,padX=size*.78,padY=size*.48,r=size*1.02;
    const h=lines.length*lineHeight+padY*2-(lineHeight-size)*.5,w=Math.max(r*2.7,Math.max(...lines.map(line=>ctx.measureText(line).width))+padX*2);
    const margin=width*.06+r*.6,bottom=height*.88,x=out?width-margin-w:margin,y=bottom-h;
    // Scale from the tail, like a sent message popping in.
    const originX=out?x+w:x,originY=y+h;ctx.translate(originX,originY);ctx.scale(scale,scale);ctx.translate(-originX,-originY);
    ctx.shadowColor='rgba(0,0,0,.18)';ctx.shadowBlur=size*.6;ctx.shadowOffsetY=size*.1;
    bubblePath(ctx,x,y,w,h,Math.min(r,h/2),out?'out':'in');ctx.fillStyle=colors[0];ctx.fill();
    ctx.shadowColor='transparent';ctx.fillStyle=colors[1];
    lines.forEach((line,index)=>ctx.fillText(line,x+padX,y+padY+size*.92+index*lineHeight));
  }
  ctx.restore();
}
