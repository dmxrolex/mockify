// One description of an object's shadow, shared by the inspector, the flat-image and phone
// renderers and exports. Older drafts only stored style/strength/angle; their missing values
// fall back to the style's preset, so they keep their look.
export const shadowPresets={
  soft:{softness:50,distance:22},
  hard:{softness:8,distance:20},
  lift:{softness:32,distance:48},
  contact:{softness:40,distance:25},
  curved:{softness:40,distance:40},
  long:{softness:50,distance:42},
  glow:{softness:55,distance:0},
  // A mirror image on a glossy floor, fading out; distance is the gap below the object.
  reflection:{softness:35,distance:6},
};
export const shadowStyles=['none',...Object.keys(shadowPresets)];
const clamp=(value,fallback)=>Number.isFinite(value)?Math.max(0,Math.min(100,value)):fallback;
export function shadowParams(settings={}){
  const style=shadowStyles.includes(settings.shadowStyle)?settings.shadowStyle:'soft',preset=shadowPresets[style]??shadowPresets.soft;
  return {style,strength:clamp(settings.shadow,0),angle:Number.isFinite(settings.shadowAngle)?settings.shadowAngle:45,
    softness:clamp(settings.shadowSoftness,preset.softness),distance:clamp(settings.shadowDistance,preset.distance),
    color:/^#[0-9a-f]{6}$/i.test(settings.shadowColor??'')?settings.shadowColor:style==='glow'?'#ffffff':'#000000'};
}
export function shadowRgba(hex,alpha){
  const n=parseInt(hex.slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${Math.max(0,Math.min(1,alpha)).toFixed(3)})`;
}
// Sets the canvas shadow used while the object's own pixels are drawn (drop and glow), or
// paints the separate ground shapes (contact, curved). Local units: the object is w×h centred
// on the current origin. Canvas shadows ignore the transform, so sizes are converted to pixels.
export function applyShadow(ctx,params,{width,height}){
  const {style,strength,angle,softness,distance,color}=params;if(!strength||style==='none'||style==='long'||style==='reflection')return;
  const m=ctx.getTransform(),scale=Math.hypot(m.a,m.b)||1,unit=Math.sqrt(width*height),alpha=Math.min(1,strength/100*(style==='contact'||style==='curved'?1.5:1));
  const direction=(angle+90)*Math.PI/180;
  if(style==='glow'){ctx.shadowColor=shadowRgba(color,alpha);ctx.shadowBlur=unit*scale*(.03+softness/100*.22);ctx.shadowOffsetX=ctx.shadowOffsetY=0;return;}
  if(style==='contact'||style==='curved'){
    const shapes=style==='contact'?[
      {x:Math.cos(direction)*width*.16*distance/100,y:height/2+contactDepth(width,height,distance)*.4,rx:width*.48,ry:contactDepth(width,height,distance),blur:.012+softness/100*.07,alpha:1},
      {x:0,y:height/2,rx:width*.44,ry:Math.max(height*.012,width*.016),blur:.008,alpha:.8},
    ]:[-1,1].map(side=>({x:side*width*.28+Math.cos(direction)*width*.05*distance/100,y:height/2+height*.01+height*.035*distance/100,rx:width*.24,ry:Math.max(height*.03,width*.035),rotate:side*(2+distance/100*5)*Math.PI/180,blur:.012+softness/100*.05,alpha:1}));
    // Draw each shape far off-canvas and offset only its blurred shadow back into place.
    const far=(ctx.canvas.width+ctx.canvas.height)*2,rotation=Math.atan2(m.b,m.a);
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#000';ctx.shadowOffsetX=far;ctx.shadowOffsetY=0;
    for(const shape of shapes){const point=m.transformPoint(new DOMPoint(shape.x,shape.y));
      ctx.shadowColor=shadowRgba(color,alpha*shape.alpha);ctx.shadowBlur=unit*scale*shape.blur;
      ctx.beginPath();ctx.ellipse(point.x-far,point.y,shape.rx*scale,shape.ry*scale,rotation+(shape.rotate??0),0,Math.PI*2);ctx.fill();}
    ctx.restore();return;
  }
  const offset=unit*scale*distance/100*.25;
  ctx.shadowColor=shadowRgba(color,alpha*.8);ctx.shadowBlur=unit*scale*softness/100*.24;
  ctx.shadowOffsetX=Math.cos(direction)*offset;ctx.shadowOffsetY=Math.sin(direction)*offset;
}
// Preview of a playing video: the drop or glow shadow of a picture whose outline stays the same
// (a phone frame around a playing recording) is blurred once into a small sprite and reused each
// frame. A large canvas shadow blur redrawn every frame is one of the costliest draws on phones.
// Same geometry as applyShadow: blur and offset are device pixels, so they are converted to local
// units through the current transform. Exports keep the exact live shadow.
let sprite=null;
export function drawShadowSprite(ctx,params,image,{width,height,key,flip=false}){
  const {style,strength,angle,softness,distance,color}=params;
  if(!strength||!['soft','hard','lift','glow'].includes(style)||!image?.width)return false;
  const m=ctx.getTransform(),det=m.a*m.d-m.b*m.c;if(!det)return false;
  const unit=Math.sqrt(width*height),alpha=Math.min(1,strength/100),glow=style==='glow';
  const blur=unit*(glow?.03+softness/100*.22:softness/100*.24),pad=blur*1.6;
  const k=Math.min(1,512/Math.max(width,height)),id=[key,width,height,style,softness,color,strength].join('|');
  if(sprite?.id!==id){
    const canvas=sprite?.canvas??document.createElement('canvas');
    canvas.width=Math.ceil((width+pad*2)*k);canvas.height=Math.ceil((height+pad*2)*k);
    const g=canvas.getContext('2d'),far=(canvas.width+canvas.height)*2;g.clearRect(0,0,canvas.width,canvas.height);
    // Draw the picture off-canvas and keep only its blurred shadow.
    g.shadowColor=shadowRgba(color,glow?alpha:alpha*.8);g.shadowBlur=blur*k;g.shadowOffsetX=far;
    g.drawImage(image,pad*k-far,pad*k,width*k,height*k);
    sprite={id,canvas};
  }
  // The device-space offset of applyShadow, mapped back into local units.
  const scale=Math.hypot(m.a,m.b)||1,direction=(angle+90)*Math.PI/180,offset=glow?0:unit*scale*distance/100*.25;
  const dx=Math.cos(direction)*offset,dy=Math.sin(direction)*offset,lx=(m.d*dx-m.c*dy)/det,ly=(m.a*dy-m.b*dx)/det;
  ctx.save();ctx.translate(lx,ly);if(flip)ctx.scale(-1,1);
  ctx.drawImage(sprite.canvas,-width/2-pad,-height/2-pad,width+pad*2,height+pad*2);ctx.restore();
  return true;
}
// Vertical radius of the contact shadow: it widens as the light moves away from overhead.
export const contactDepth=(width,height,distance)=>Math.max(height*.035,width*.045)*(.6+distance/100*1.6);
// The long cast shadow's reach and edge, from the same distance and softness controls.
export const longShadowReach=(params,canvasUnit)=>canvasUnit*(.06+params.distance/100*.6);

// Floor reflection: the object's own image mirrored below its lowest point, fading out with
// distance. Local units like applyShadow; `bottom` is the object's lowest y in the image.
let reflectionCanvas;
export function drawReflection(ctx,image,params,{x,y,width,height,bottom=y+height}){
  const {strength,softness,distance}=params;if(!strength||!image?.width)return;
  const scale=Math.hypot(ctx.getTransform().a,ctx.getTransform().b)||1;
  // Work at roughly on-screen size: a reflection is soft, so this stays cheap on every frame.
  const w=Math.max(1,Math.min(1600,Math.round(width*scale))),reach=height*(.18+(100-softness)/100*.3),h=Math.max(1,Math.round(reach*scale));
  reflectionCanvas??=document.createElement('canvas');
  if(reflectionCanvas.width!==w||reflectionCanvas.height!==h){reflectionCanvas.width=w;reflectionCanvas.height=h;}
  const g=reflectionCanvas.getContext('2d');g.clearRect(0,0,w,h);g.save();
  // Mirror the strip just above `bottom` into the reflection canvas.
  const sourceTop=(bottom-y)/height*image.height,sourceReach=reach/height*image.height;
  g.translate(0,h);g.scale(1,-1);
  const strip=Math.min(sourceReach,sourceTop),drawn=h*strip/sourceReach;
  if(strip>0)g.drawImage(image,0,sourceTop-strip,image.width,strip,0,h-drawn,w,drawn);
  g.restore();
  g.globalCompositeOperation='destination-in';
  const fade=g.createLinearGradient(0,0,0,h);fade.addColorStop(0,`rgba(0,0,0,${(.55*strength/100).toFixed(3)})`);fade.addColorStop(1,'rgba(0,0,0,0)');
  g.fillStyle=fade;g.fillRect(0,0,w,h);g.globalCompositeOperation='source-over';
  ctx.drawImage(reflectionCanvas,x,bottom+height*distance/100*.04,width,reach);
}
