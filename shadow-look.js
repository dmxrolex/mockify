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
  const {style,strength,angle,softness,distance,color}=params;if(!strength||style==='none'||style==='long')return;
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
// Vertical radius of the contact shadow: it widens as the light moves away from overhead.
export const contactDepth=(width,height,distance)=>Math.max(height*.035,width*.045)*(.6+distance/100*1.6);
// The long cast shadow's reach and edge, from the same distance and softness controls.
export const longShadowReach=(params,canvasUnit)=>canvasUnit*(.06+params.distance/100*.6);
