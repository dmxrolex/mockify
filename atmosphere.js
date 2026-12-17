// Atmosphere: cinematic particles over the page background (stars, snow, bokeh…).
// Every particle is placed by a seeded generator and moved as a pure function of time,
// so previews, still exports, MP4 and GIF frames always match, and motion loops every LOOP seconds.
// Soft particles use pre-blurred sprites rather than ctx.filter, which older WebKit lacks.

export const LOOP=8;
export const atmosphereKeys=['none','stars','snow','bokeh','dust','sparkle','fireflies'];
export const atmospheres={
  none:{name:'None'},
  stars:{name:'Stars',color:'#ffffff'},
  snow:{name:'Snow',color:'#ffffff'},
  bokeh:{name:'Bokeh',color:'#9db7ff'},
  dust:{name:'Dust',color:'#ffd79a'},
  sparkle:{name:'Sparkle',color:'#fff3d1'},
  fireflies:{name:'Fireflies',color:'#d9ff8f'},
};
// Scenes that suggest an atmosphere get it when a page has never chosen one.
export const sceneAtmosphere={cosmic:'stars',nebula:'stars',midnight:'stars',noir:'dust',ember:'dust',forest:'fireflies'};
export const atmosphereOf=value=>{
  const kind=atmospheres[value?.kind]?value.kind:'none';
  return {kind,amount:Math.max(0,Math.min(100,value?.amount??50)),color:value?.color??atmospheres[kind].color??'#ffffff',front:!!value?.front};
};

// Depth layers: far (small, sharp, slow), mid, near (large, blurred, sparse).
// [count, size (share of the short side), softness 0–1, alpha, vertical cycles per loop]
const layouts={
  stars:[[150,.0022,.25,.85,0],[55,.0038,.35,.9,0],[9,.006,.4,1,0]],
  snow:[[90,.0035,.3,.75,1],[45,.007,.5,.8,2],[12,.022,1,.45,3]],
  bokeh:[[8,.035,.7,.3,0],[10,.06,.85,.24,0],[5,.1,1,.17,1]],
  dust:[[70,.0022,.3,.55,-1],[35,.0042,.5,.6,-1],[8,.014,1,.35,-2]],
  sparkle:[[30,.006,.2,.9,0],[16,.011,.25,1,0],[6,.018,.3,1,0]],
  fireflies:[[10,.004,.5,.8,0],[12,.007,.6,.9,0],[5,.013,.9,.7,0]],
};

function random(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const seeds={stars:11,snow:23,bokeh:37,dust:41,sparkle:53,fireflies:67};
const fields=new Map();
function field(kind){
  if(fields.has(kind))return fields.get(kind);
  const next=random(seeds[kind]);
  // Generated at the largest count once; smaller amounts draw a prefix, so particles never jump.
  const list=layouts[kind].map(([count,size,soft,alpha,cycles],depth)=>Array.from({length:Math.ceil(count*2.6)},()=>({
    depth,x:next(),y:next(),size:size*(.6+next()*.8),soft,alpha:alpha*(.55+next()*.45),cycles,phase:next(),
    sway:(.004+next()*.012)*(depth+1),swayF:1+Math.floor(next()*2),twinkF:1+Math.floor(next()*3),wanderA:.02+next()*.05,wanderF:[1+Math.floor(next()*2),1+Math.floor(next()*2)],
  })));
  fields.set(kind,list);return list;
}

// White soft discs, tinted per colour; five softness steps keep the cache small.
const sprites=new Map();
function sprite(color,soft){
  const step=Math.round(soft*4),key=color+step;
  if(sprites.has(key))return sprites.get(key);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const g=canvas.getContext('2d'),gradient=g.createRadialGradient(32,32,0,32,32,32),core=Math.max(0,.62-step*.15);
  gradient.addColorStop(0,'#fff');gradient.addColorStop(core,'rgba(255,255,255,.95)');
  gradient.addColorStop(Math.min(.98,core+.2+step*.06),'rgba(255,255,255,'+(.42-step*.05)+')');gradient.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=gradient;g.fillRect(0,0,64,64);
  g.globalCompositeOperation='source-in';g.fillStyle=color;g.fillRect(0,0,64,64);
  if(sprites.size>48)sprites.delete(sprites.keys().next().value);
  sprites.set(key,canvas);return canvas;
}

const TAU=Math.PI*2,frac=value=>value-Math.floor(value);
function glint(ctx,x,y,r,color,alpha){
  ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.beginPath();
  for(const [dx,dy] of [[1,0],[0,1]]){ctx.moveTo(x-dx*r,y-dy*r);ctx.lineTo(x+dy*r*.09,y+dx*r*.09);ctx.lineTo(x+dx*r,y+dy*r);ctx.lineTo(x-dy*r*.09,y-dx*r*.09);ctx.closePath();}
  ctx.fill();
}

// pass: 'back' draws every layer unless the near layer goes in front; 'front' draws only that layer.
export function paintAtmosphere(ctx,width,height,value,time=0,pass='back',sizeScale=1){
  const look=atmosphereOf(value);if(look.kind==='none'||!look.amount)return;
  if(pass==='front'&&!look.front)return;
  const short=Math.min(width,height),aspect=Math.max(width,height)/short,u=frac(time/LOOP),scale=look.amount/50*Math.min(aspect,2.2);
  const kind=look.kind,margin=.12;
  ctx.save();
  for(const [depth,list] of field(kind).entries()){
    if(look.front&&(pass==='front')!==(depth===2))continue;
    const count=Math.min(list.length,Math.round(layouts[kind][depth][0]*scale));
    for(let index=0;index<count;index++){
      const p=list[index];let x=p.x,y=p.y,alpha=p.alpha,size=p.size;
      if(kind==='fireflies'){
        x+=p.wanderA*Math.sin(TAU*(p.wanderF[0]*u+p.phase));y+=p.wanderA*Math.cos(TAU*(p.wanderF[1]*u+p.phase*1.7));
        alpha*=.35+.65*Math.pow(.5+.5*Math.sin(TAU*(p.twinkF*u+p.phase)),2);
      }else{
        y=frac(p.y+p.cycles*u)*(1+margin*2)-margin;
        if(kind==='bokeh')x+=.03*Math.sin(TAU*(u+p.phase));
        else if(p.cycles)x+=p.sway*Math.sin(TAU*(p.swayF*u+p.phase));
        if(kind==='stars')alpha*=.45+.55*(.5+.5*Math.sin(TAU*(p.twinkF*u+p.phase)));
        if(kind==='sparkle')alpha*=Math.pow(Math.max(0,Math.sin(TAU*(p.twinkF*u+p.phase))),4);
      }
      if(alpha<.01)continue;
      const px=x*width,py=y*height,r=Math.max(size*short*sizeScale,short<200?.9:.6);
      if(kind==='sparkle'){glint(ctx,px,py,r*2.2,look.color,alpha);ctx.globalAlpha=alpha*.8;const dot=sprite(look.color,.5);ctx.drawImage(dot,px-r*.6,py-r*.6,r*1.2,r*1.2);continue;}
      if(kind==='stars'&&depth===2)glint(ctx,px,py,r*2.4,look.color,alpha*.5);
      if(kind==='fireflies'){ctx.globalAlpha=alpha*.35;const halo=sprite(look.color,1);ctx.drawImage(halo,px-r*3,py-r*3,r*6,r*6);}
      ctx.globalAlpha=alpha;ctx.drawImage(sprite(look.color,p.soft),px-r,py-r,r*2,r*2);
    }
  }
  ctx.restore();
}

// Small still swatches for the picker, drawn once per kind and colour.
const previews=new Map();
export function atmospherePreview(kind,color){
  const key=kind+color;if(previews.has(key))return previews.get(key);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=120;const g=canvas.getContext('2d');
  const base=g.createLinearGradient(0,0,0,120);base.addColorStop(0,'#1b1d2b');base.addColorStop(1,'#07070b');g.fillStyle=base;g.fillRect(0,0,120,120);
  paintAtmosphere(g,120,120,{kind,amount:kind==='bokeh'||kind==='fireflies'||kind==='sparkle'?100:35,color},LOOP*.3,'back',kind==='bokeh'?1.2:2.4);
  const url=canvas.toDataURL();previews.set(key,url);return url;
}
