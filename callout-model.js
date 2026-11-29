// Callouts: arrows, boxes, numbered steps, spotlights and a zoom lens that point at something in
// the picture. Each is a page layer {type:'callout', kind, a, b} with two points in canvas
// fractions (0–1), so they survive ratio changes, previews and full-size exports alike.
export const calloutKinds=['arrow','box','step','spotlight','zoom'];
export const calloutNames={arrow:'Arrow',box:'Box',step:'Step',spotlight:'Spotlight',zoom:'Magnify'};
const red='#ff3b30';
const defaults={
  arrow:{a:{x:.3,y:.3},b:{x:.58,y:.56},color:red,width:7,bend:22},
  box:{a:{x:.3,y:.36},b:{x:.7,y:.6},color:red,width:6,fill:false},
  step:{a:{x:.5,y:.5},color:red,size:24},
  spotlight:{a:{x:.28,y:.34},b:{x:.72,y:.6},dim:58},
  zoom:{a:{x:.42,y:.46},b:{x:.72,y:.28},size:26,zoom:2.4,color:'#ffffff'},
};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(v))?Number(v):min));
const point=(p,f)=>({x:clamp(p?.x??f.x,-.2,1.2),y:clamp(p?.y??f.y,-.2,1.2)});

export function calloutModel(layer){
  const kind=calloutKinds.includes(layer?.kind)?layer.kind:'arrow',d=defaults[kind];
  return {...d,...layer,kind,a:point(layer?.a,d.a),b:point(layer?.b,d.b??d.a),locked:!!layer?.locked};
}
export const isCallout=layer=>layer?.type==='callout';

// A new callout lands near the middle, nudged so repeated taps don't stack exactly.
export function newCallout(kind,layers=[]){
  const d=defaults[kind],count=layers.filter(isCallout).length,shift=(count%5)*.04,move=p=>p&&{x:p.x+shift,y:p.y+shift};
  const steps=layers.filter(layer=>isCallout(layer)&&layer.kind==='step').map(layer=>layer.n||0);
  return {...structuredClone(d),a:move(d.a),...(d.b?{b:move(d.b)}:{}),id:crypto.randomUUID(),type:'callout',kind,...(kind==='step'?{n:Math.max(0,...steps)+1}:{})};
}

const unitOf=(width,height)=>Math.min(width,height);
// Screen geometry: points in pixels, the rectangle for boxes/spotlights, radii for step and lens.
export function calloutGeometry(layer,width,height){
  const m=calloutModel(layer),unit=unitOf(width,height),a={x:m.a.x*width,y:m.a.y*height},b={x:m.b.x*width,y:m.b.y*height};
  const rect={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(b.x-a.x),height:Math.abs(b.y-a.y)};
  const lens=m.kind==='zoom'?unit*m.size/100:0,stepRadius=m.kind==='step'?unit*m.size/480:0;
  const stroke=unit*(m.width??6)/480;
  let bounds;
  if(m.kind==='step')bounds={x:a.x-stepRadius,y:a.y-stepRadius,width:stepRadius*2,height:stepRadius*2};
  else if(m.kind==='zoom'){const source=lens/m.zoom,left=Math.min(a.x-source,b.x-lens),top=Math.min(a.y-source,b.y-lens);bounds={x:left,y:top,width:Math.max(a.x+source,b.x+lens)-left,height:Math.max(a.y+source,b.y+lens)-top};}
  else bounds=rect;
  return {model:m,a,b,rect,lens,source:lens/(m.zoom||1),stepRadius,stroke,bounds,unit,radius:Math.min(rect.width,rect.height,unit*.08)*.35};
}

// The arrow bends a little to one side, like a quick hand-drawn arrow, and ends in a filled head.
export function arrowPath(g){
  const {a,b}=g,dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy)||1,bend=(g.model.bend??0)/100;
  const control={x:(a.x+b.x)/2-dy*bend,y:(a.y+b.y)/2+dx*bend};
  const head=Math.min(length*.45,g.stroke*4.2+g.unit*.012),angle=Math.atan2(b.y-control.y,b.x-control.x);
  // Stop the shaft inside the head so the rounded cap doesn't poke through its tip.
  const end={x:b.x-Math.cos(angle)*head*.6,y:b.y-Math.sin(angle)*head*.6};
  return {control,end,head,angle};
}

function snapshot(ctx){
  const copy=document.createElement('canvas');copy.width=ctx.canvas.width;copy.height=ctx.canvas.height;
  copy.getContext('2d').drawImage(ctx.canvas,0,0);return copy;
}

export function drawCallout(ctx,layer,width,height){
  const g=calloutGeometry(layer,width,height),m=g.model;
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  if(m.kind==='arrow'){
    const p=arrowPath(g);
    ctx.shadowColor='#0000004d';ctx.shadowBlur=g.stroke*1.4;ctx.shadowOffsetY=g.stroke*.35;
    ctx.strokeStyle=ctx.fillStyle=m.color;ctx.lineWidth=g.stroke;
    ctx.beginPath();ctx.moveTo(g.a.x,g.a.y);ctx.quadraticCurveTo(p.control.x,p.control.y,p.end.x,p.end.y);ctx.stroke();
    ctx.translate(g.b.x,g.b.y);ctx.rotate(p.angle);ctx.beginPath();
    ctx.moveTo(0,0);ctx.lineTo(-p.head,-p.head*.62);ctx.quadraticCurveTo(-p.head*.78,0,-p.head,p.head*.62);ctx.closePath();
    ctx.lineWidth=g.stroke*.5;ctx.fill();ctx.stroke();
  }else if(m.kind==='box'){
    const {x,y,width:w,height:h}=g.rect,r=Math.min(w,h)/2,radius=Math.min(r,g.unit*.022+g.stroke);
    ctx.beginPath();ctx.roundRect(x,y,w,h,radius);
    if(m.fill){ctx.globalAlpha=.32;ctx.fillStyle=m.color;ctx.fill();ctx.globalAlpha=1;}
    else{ctx.shadowColor='#00000040';ctx.shadowBlur=g.stroke*1.2;ctx.strokeStyle=m.color;ctx.lineWidth=g.stroke;ctx.stroke();}
  }else if(m.kind==='step'){
    const r=g.stepRadius;
    ctx.shadowColor='#00000059';ctx.shadowBlur=r*.35;ctx.shadowOffsetY=r*.1;
    ctx.fillStyle=m.color;ctx.beginPath();ctx.arc(g.a.x,g.a.y,r,0,Math.PI*2);ctx.fill();
    ctx.shadowColor='transparent';ctx.lineWidth=r*.12;ctx.strokeStyle='#ffffff';ctx.stroke();
    ctx.fillStyle=readableOn(m.color);ctx.font=`700 ${r*1.1}px -apple-system,BlinkMacSystemFont,"SF Pro Rounded","Segoe UI",Roboto,sans-serif`;
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(m.n??1),g.a.x,g.a.y+r*.04);
  }else if(m.kind==='spotlight'){
    const {x,y,width:w,height:h}=g.rect,radius=Math.min(w,h)/2,round=Math.min(radius,g.unit*.035);
    ctx.fillStyle=`rgba(0,0,0,${clamp(m.dim,0,90)/100})`;
    ctx.beginPath();ctx.rect(0,0,width,height);ctx.roundRect(x,y,w,h,round);ctx.fill('evenodd');
  }else if(m.kind==='zoom'){
    const copy=snapshot(ctx),s=g.source,L=g.lens;
    // A soft connector, the small ring on the detail, then the lens with a white rim.
    ctx.strokeStyle=m.color;ctx.lineWidth=Math.max(1.5,g.unit*.004);ctx.globalAlpha=.9;
    const d=Math.hypot(g.b.x-g.a.x,g.b.y-g.a.y);
    if(d>s+L){const ux=(g.b.x-g.a.x)/d,uy=(g.b.y-g.a.y)/d;ctx.setLineDash([ctx.lineWidth*2.4,ctx.lineWidth*2.4]);ctx.beginPath();ctx.moveTo(g.a.x+ux*s,g.a.y+uy*s);ctx.lineTo(g.b.x-ux*L,g.b.y-uy*L);ctx.stroke();ctx.setLineDash([]);}
    ctx.beginPath();ctx.arc(g.a.x,g.a.y,s,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;
    ctx.save();ctx.shadowColor='#00000066';ctx.shadowBlur=L*.18;ctx.shadowOffsetY=L*.05;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(g.b.x,g.b.y,L,0,Math.PI*2);ctx.fill();ctx.restore();
    ctx.save();ctx.beginPath();ctx.arc(g.b.x,g.b.y,L,0,Math.PI*2);ctx.clip();
    ctx.drawImage(copy,g.a.x-s,g.a.y-s,s*2,s*2,g.b.x-L,g.b.y-L,L*2,L*2);ctx.restore();
    ctx.lineWidth=Math.max(2,L*.045);ctx.strokeStyle=m.color;ctx.beginPath();ctx.arc(g.b.x,g.b.y,L,0,Math.PI*2);ctx.stroke();
    copy.width=copy.height=1;
  }
  ctx.restore();
}

export function readableOn(hex){
  const n=parseInt(String(hex).slice(1,7),16);if(!Number.isFinite(n))return '#fff';
  const [r,g,b]=[n>>16&255,n>>8&255,n&255];return (r*299+g*587+b*114)/1000>170?'#111':'#fff';
}
