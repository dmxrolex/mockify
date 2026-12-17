// Premium backgrounds drawn in code: a deep base, soft colour glows, an optional dot or line
// texture, a vignette and fine grain. Resolution-independent, so previews and exports match.
// Glow positions are fractions of the canvas; radii are fractions of its longer side.
export const scenes={
  midnight:{name:'Midnight',base:'#05060b',glows:[[.5,-.08,.78,'#3d5afe',.55],[.08,1.05,.6,'#1a2a6c',.5]],vignette:0.45,grain:.07},
  cosmic:{name:'Cosmic',base:'#070617',glows:[[.22,.18,.72,'#4f46e5',.62],[.88,.86,.7,'#0ea5e9',.42],[.74,.12,.42,'#a855f7',.38]],vignette:0.35,grain:.07},
  nebula:{name:'Nebula',base:'#0a0510',glows:[[.82,.18,.72,'#ff2d87',.5],[.14,.86,.76,'#7c3aed',.55]],vignette:.4,grain:.07},
  studio:{name:'Studio',base:'#101012',glows:[[.5,-.2,1,'#ffffff',.2]],floor:.55,vignette:.5,grain:.05},
  graphite:{name:'Graphite',base:'#0b0b0e',glows:[[.5,.45,.62,'#6366f1',.24]],texture:'dots',vignette:.6,grain:.05},
  aurora:{name:'Aurora',base:'#041417',glows:[[.18,.12,.72,'#14b8a6',.5],[.88,.42,.62,'#8b5cf6',.48],[.42,1,.6,'#ec4899',.32]],vignette:.3,grain:.07},
  ember:{name:'Ember',base:'#0d0604',glows:[[.5,1.12,.85,'#ff6a00',.55],[.92,.16,.5,'#ff2d55',.28]],vignette:0.45,grain:.07},
  noir:{name:'Noir gold',base:'#0a0907',glows:[[0,0,.85,'#e0b25a',.5],[1,1,.7,'#9a6a28',.4]],vignette:.4,grain:.06},
  ocean:{name:'Ocean',base:'#03131d',glows:[[.5,-.05,.8,'#0ea5e9',.45],[.92,.92,.55,'#22d3ee',.22]],texture:'grid',vignette:0.45,grain:.06},
  forest:{name:'Forest',base:'#050f0a',glows:[[.2,.08,.7,'#22c55e',.32],[.9,.95,.7,'#0f766e',.5]],vignette:0.45,grain:.07},
  sunset:{name:'Sunset',base:'#160a26',glows:[[.86,.96,.72,'#f97316',.6],[.16,.78,.7,'#ec4899',.52],[.3,.02,.62,'#6366f1',.48]],vignette:0.25,grain:.07},
  pearl:{name:'Pearl',base:'#f3f0ea',light:true,glows:[[.12,.08,.7,'#c7d2fe',.75],[.92,.3,.62,'#fbcfe8',.7],[.5,1.02,.7,'#bae6fd',.7]],vignette:0,grain:.04},
};
export const sceneKeys=Object.keys(scenes);

const alpha=(hex,a)=>{const n=parseInt(hex.slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${Math.max(0,Math.min(1,a)).toFixed(3)})`;};

// A CSS stand-in for picker tiles and Look cards (no grain or texture).
export function sceneCss(key){
  const scene=scenes[key];if(!scene)return null;
  const boost=scene.light?1:1.55;
  return [...scene.glows.map(([x,y,r,color,base])=>{const a=Math.min(1,base*boost);return `radial-gradient(circle at ${x*100}% ${y*100}%,${alpha(color,a)},${alpha(color,a*.35)} ${r*45}%,transparent ${r*100}%)`;}),scene.base].join(',');
}

// One fixed noise tile, so the grain never shimmers between frames or differs between exports.
let noiseTile;
function noise(){
  if(noiseTile)return noiseTile;
  noiseTile=document.createElement('canvas');noiseTile.width=noiseTile.height=128;
  const g=noiseTile.getContext('2d'),image=g.createImageData(128,128);let seed=7;
  for(let i=0;i<image.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;const v=seed>>>24;image.data[i]=image.data[i+1]=image.data[i+2]=v;image.data[i+3]=255;}
  g.putImageData(image,0,0);return noiseTile;
}

export function paintScene(ctx,width,height,key){
  const scene=scenes[key]??scenes.midnight,long=Math.max(width,height),short=Math.min(width,height);
  ctx.save();
  ctx.fillStyle=scene.base;ctx.fillRect(0,0,width,height);
  // Glows add light on dark bases; on a light base they tint it.
  ctx.globalCompositeOperation=scene.light?'source-over':'screen';
  // Dark scenes need luminous glows to read as lit, not muddy.
  const boost=scene.light?1:1.55;
  for(const [x,y,r,color,base] of scene.glows){const a=Math.min(1,base*boost);
    const glow=ctx.createRadialGradient(x*width,y*height,0,x*width,y*height,r*long);
    glow.addColorStop(0,alpha(color,a));glow.addColorStop(.35,alpha(color,a*.62));glow.addColorStop(.7,alpha(color,a*.18));glow.addColorStop(1,alpha(color,0));
    ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
  }
  ctx.globalCompositeOperation='source-over';
  if(scene.floor){const floor=ctx.createLinearGradient(0,height*.55,0,height);floor.addColorStop(0,'rgba(0,0,0,0)');floor.addColorStop(1,alpha('#000000',scene.floor));ctx.fillStyle=floor;ctx.fillRect(0,0,width,height);}
  if(scene.texture){
    // Fine texture, strongest in the middle and fading out towards the edges.
    const step=short/30,cx=width/2,cy=height/2,reach=long*.62;
    ctx.fillStyle=ctx.strokeStyle='#ffffff';ctx.lineWidth=Math.max(1,short/1400);
    if(scene.texture==='dots'){const r=Math.max(.8,short/900);
      for(let y=step/2;y<height;y+=step)for(let x=step/2;x<width;x+=step){const a=.3*(1-Math.min(1,Math.hypot(x-cx,y-cy)/reach));if(a<=.005)continue;ctx.globalAlpha=a;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
    }else{
      for(let x=0;x<=width;x+=step){ctx.globalAlpha=.07*(1-Math.min(1,Math.abs(x-cx)/(width*.6)));ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke();}
      for(let y=0;y<=height;y+=step){ctx.globalAlpha=.07*(1-Math.min(1,Math.abs(y-cy)/(height*.6)));ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke();}
    }
    ctx.globalAlpha=1;
  }
  if(scene.vignette){const v=ctx.createRadialGradient(width/2,height/2,short*.25,width/2,height/2,long*.78);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,alpha('#000000',scene.vignette));ctx.fillStyle=v;ctx.fillRect(0,0,width,height);}
  if(scene.grain){
    // Grain is sized to the output, so a 4K export keeps the same fine texture as the preview.
    const pattern=ctx.createPattern(noise(),'repeat'),scale=Math.max(.5,short/1100);
    pattern.setTransform?.(new DOMMatrix().scale(scale,scale));
    ctx.globalAlpha=scene.grain;ctx.globalCompositeOperation='overlay';ctx.fillStyle=pattern;ctx.fillRect(0,0,width,height);
  }
  ctx.restore();
}
