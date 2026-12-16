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

function bubblePath(ctx,x,y,w,h,r,side){
  // Telegram-style bubble: round corners, a tighter corner and a small tail at the bottom on the sender's side.
  const small=r*.35,tail=r*.55;
  ctx.beginPath();
  if(side==='out'){
    ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.arcTo(x+w,y,x+w,y+r,r);ctx.lineTo(x+w,y+h-small);
    ctx.quadraticCurveTo(x+w,y+h,x+w+tail,y+h);ctx.quadraticCurveTo(x+w-tail*.2,y+h,x+w-tail*1.1,y+h-tail*.25);
    ctx.quadraticCurveTo(x+w-tail*1.6,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.arcTo(x,y+h,x,y+h-r,r);ctx.lineTo(x,y+r);ctx.arcTo(x,y,x+r,y,r);
  }else{
    ctx.moveTo(x+w-r,y);ctx.lineTo(x+r,y);ctx.arcTo(x,y,x,y+r,r);ctx.lineTo(x,y+h-small);
    ctx.quadraticCurveTo(x,y+h,x-tail,y+h);ctx.quadraticCurveTo(x+tail*.2,y+h,x+tail*1.1,y+h-tail*.25);
    ctx.quadraticCurveTo(x+tail*1.6,y+h,x+r,y+h);ctx.lineTo(x+w-r,y+h);ctx.arcTo(x+w,y+h,x+w,y+h-r,r);ctx.lineTo(x+w,y+r);ctx.arcTo(x+w,y,x+w-r,y,r);
  }
  ctx.closePath();
}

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
    const size=clamp(unit*.042,14,72);ctx.font=`400 ${size}px ${FONT}`;ctx.textAlign='left';
    const out=item.side!=='in',lines=wrap(ctx,text,width*.66,5),lineHeight=size*1.28,padX=size*.72,padY=size*.5;
    const w=Math.max(...lines.map(line=>ctx.measureText(line).width))+padX*2,h=lines.length*lineHeight+padY*2,r=Math.min(size*1.05,h/2);
    const margin=width*.07,bottom=height*(width>height?.9:.9),x=out?width-margin-w:margin,y=bottom-h;
    // Scale from the tail, like a sent message popping in.
    const originX=out?x+w:x,originY=y+h;ctx.translate(originX,originY);ctx.scale(scale,scale);ctx.translate(-originX,-originY);
    ctx.shadowColor='rgba(0,0,0,.22)';ctx.shadowBlur=size*.5;ctx.shadowOffsetY=size*.12;
    bubblePath(ctx,x,y,w,h,r,out?'out':'in');ctx.fillStyle=out?'#e2ffc7':'#ffffff';ctx.fill();
    ctx.shadowColor='transparent';ctx.fillStyle='#000';
    lines.forEach((line,index)=>ctx.fillText(line,x+padX,y+padY+size*.98+index*lineHeight));
  }
  ctx.restore();
}
