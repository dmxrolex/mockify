// Pop out: lift part of a screenshot into its own floating card.
// The card is a frameless image of the same media with a crop, so it stays sharp (original pixels),
// non-destructive (the crop can be adjusted later) and works with every object tool.
// Boxes are {x,y,w,h} in source fractions (0–1), independent of preview and export size.

export const MIN_SIDE=.04;
export const popSizes=[['same','Same',1],['larger','Larger',1.2],['largest','Largest',1.45]];

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
// Keeps a box inside the object's visible crop and at least MIN_SIDE on each side.
export function clampBox(box,limit={x:0,y:0,w:1,h:1}){
  const w=clamp(box.w,MIN_SIDE,limit.w),h=clamp(box.h,MIN_SIDE,limit.h);
  return {x:clamp(box.x,limit.x,limit.x+limit.w-w),y:clamp(box.y,limit.y,limit.y+limit.h-h),w,h};
}
export function cropBox(crop){
  const c=crop??{},left=clamp(Number(c.left)||0,0,.9),top=clamp(Number(c.top)||0,0,.9);
  return {x:left,y:top,w:1-left-clamp(Number(c.right)||0,0,.95-left),h:1-top-clamp(Number(c.bottom)||0,0,.95-top)};
}
export const boxCrop=box=>({left:box.x,top:box.y,right:Math.max(0,1-box.x-box.w),bottom:Math.max(0,1-box.y-box.h)});

// Small greyscale copy of the source used to snap edges; built once per pop-out session.
export function lumaOf(element,width,height,max=640){
  const scale=Math.min(1,max/Math.max(width,height)),w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(element,0,0,w,h);
  const rgba=ctx.getImageData(0,0,w,h).data,data=new Float32Array(w*h);
  for(let i=0;i<w*h;i++)data[i]=.2126*rgba[i*4]+.7152*rgba[i*4+1]+.0722*rgba[i*4+2];
  canvas.width=canvas.height=1;
  return {data,width:w,height:h};
}

// Moves each edge of a rough box onto the nearest strong straight edge (a card, banner or row
// boundary), searching a few percent either way. Edges with no clear line stay where they were.
export function snapBox(luma,box,reach=.035){
  if(!luma)return box;
  const {data,width,height}=luma,px=v=>Math.round(v*width),py=v=>Math.round(v*height);
  const at=(x,y)=>data[clamp(y,0,height-1)*width+clamp(x,0,width-1)];
  // Mean contrast across a horizontal line at y (between rows y-1 and y), or a vertical one at x.
  const row=(y,x1,x2)=>{let sum=0,n=0;for(let x=x1;x<=x2;x++){sum+=Math.abs(at(x,y)-at(x,y-1));n++;}return n?sum/n:0;};
  const col=(x,y1,y2)=>{let sum=0,n=0;for(let y=y1;y<=y2;y++){sum+=Math.abs(at(x,y)-at(x-1,y));n++;}return n?sum/n:0;};
  function best(position,size,score){
    const span=Math.max(2,Math.round(reach*size));let pick=position,top=score(position)*1.25+.5;
    for(let p=Math.max(1,position-span);p<=Math.min(size-1,position+span);p++){const s=score(p);if(s>top&&s>5){top=s;pick=p;}}
    return pick;
  }
  // Score each edge along the box's inner 80%, so a neighbouring edge doesn't win the corner.
  const x1=px(box.x),x2=px(box.x+box.w),y1=py(box.y),y2=py(box.y+box.h);
  const ix1=Math.round(x1+(x2-x1)*.1),ix2=Math.round(x2-(x2-x1)*.1),iy1=Math.round(y1+(y2-y1)*.1),iy2=Math.round(y2-(y2-y1)*.1);
  const top=best(y1,height,y=>row(y,ix1,ix2)),bottom=best(y2,height,y=>row(y,ix1,ix2));
  const left=best(x1,width,x=>col(x,iy1,iy2)),right=best(x2,width,x=>col(x,iy1,iy2));
  if(bottom-top<MIN_SIDE*height||right-left<MIN_SIDE*width)return box;
  return {x:left/width,y:top/height,w:(right-left)/width,h:(bottom-top)/height};
}

// Pose for the new card. `region` is where the box sits on the export canvas now
// ({cx,cy,width,height} in pixels), `objectCx` the source object's centre.
// The card keeps its place, grows by `zoom`, and moves a little outward so it overhangs the phone.
export function popOutPose(media,box,region,canvas,{zoom=1.2,objectCx=canvas.width/2,adjust={}}={}){
  const crop=boxCrop(box),cw=media.width*box.w,ch=media.height*box.h;
  const base=Math.min(canvas.width*.82/cw,canvas.height*.8/ch);
  const width=Math.max(region.width,4)*zoom,scale=clamp(100*width/(cw*base),10,1000),w=cw*base*scale/100,h=ch*base*scale/100;
  const side=Math.sign(region.cx-objectCx)||1,nudge=zoom>1?canvas.width*.035*side:0;
  // Stay on the canvas when the card fits; otherwise centre it on the region.
  const fitX=w<canvas.width?clamp(region.cx+nudge,w/2,canvas.width-w/2):region.cx,fitY=h<canvas.height?clamp(region.cy,h/2,canvas.height-h/2):region.cy;
  const edges=clamp(Math.round(100*canvas.width*.022/Math.max(1,Math.min(w,h))),4,30);
  return {device:'flat',imageCrop:crop,scale:Math.round(scale*10)/10,x:(fitX/canvas.width-.5)*100,y:(fitY/canvas.height-.5)*100,roll:0,
    imageEdges:edges,shadowStyle:'lift',shadow:80,locked:false,autoLayout:false,...adjust};
}
