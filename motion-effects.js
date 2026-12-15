// Automatic motion for a phone or image, in the spirit of Rotato's presets (circle spin,
// floating, turn, zoom). Every effect is a pure function of progress (0..1), so the editor
// preview, selection handles and the exported video all show exactly the same frame.
// Ids `push` and `sway` are kept from the original effects so saved drafts keep working.
export const motionEffects=[
  {id:'still',label:'None'},
  {id:'spin',label:'Spin'},
  {id:'float',label:'Float'},
  {id:'sway',label:'Turn'},
  {id:'push',label:'Zoom in'},
  {id:'zoomout',label:'Zoom out'},
  {id:'pulse',label:'Pulse'},
  // Real 3D: the phone model turns in space and shows its sides and back.
  {id:'turn360',label:'360°',depth:true},
  // Premium: richer camera-style moves, the kind promo videos and keynotes use.
  {id:'orbit',label:'Orbit',premium:true},
  {id:'hover',label:'Hover',premium:true},
  {id:'reveal',label:'Reveal',premium:true},
  {id:'rise',label:'Rise',premium:true},
  {id:'swing',label:'Swing',premium:true},
  {id:'drift',label:'Drift',premium:true},
  {id:'bounce',label:'Bounce',premium:true},
  {id:'flip',label:'Flip',premium:true,depth:true},
  {id:'tilt',label:'Tilt 3D',premium:true,depth:true},
];
const depthIds=new Set(motionEffects.filter(effect=>effect.depth).map(effect=>effect.id));
export const isDepthEffect=id=>depthIds.has(id);
// Any page object (or the single scene) that needs the 3D phone model.
export const sceneUsesDepthEffect=settings=>[settings,...(settings?.pageObjects??[]).map(object=>object.pose)].some(pose=>isDepthEffect(effectOf(pose))||(pose?.device!=='flat'&&hasAngle(pose)));

// A still 3D angle chosen for a phone (degrees). Yaw turns it on its long axis, pitch leans it back.
export const poseAngle=pose=>({yaw:Number(pose?.yaw)||0,pitch:Number(pose?.pitch)||0});
export const hasAngle=pose=>{const {yaw,pitch}=poseAngle(pose);return Math.abs(yaw%360)>.01||Math.abs(pitch)>.01;};
// One tap angles. The gentle ones are free; turned further (side, back, flat on a table) is Premium.
export const anglePresets=[
  {id:'front',label:'Front',yaw:0,pitch:0},
  {id:'tilt',label:'Tilt',yaw:-16,pitch:6},
  {id:'hero',label:'Hero',yaw:28,pitch:-8},
  {id:'side',label:'Side',yaw:-62,pitch:4,premium:true},
  {id:'flat',label:'Flat',yaw:-14,pitch:52,premium:true},
  {id:'back',label:'Rear',yaw:200,pitch:6,premium:true},
];
const signed=yaw=>((yaw%360)+540)%360-180;
export const isPremiumAngle=pose=>{if(pose?.device==='flat')return false;const {yaw,pitch}=poseAngle(pose);return Math.abs(signed(yaw))>35||Math.abs(pitch)>20;};
export const sceneUsesPremiumAngle=settings=>[settings,...(settings?.pageObjects??[]).map(object=>object.pose)].some(isPremiumAngle);
export const presetFor=pose=>{const {yaw,pitch}=poseAngle(pose);return anglePresets.find(preset=>Math.abs(signed(preset.yaw-yaw))<.5&&Math.abs(preset.pitch-pitch)<.5)?.id??null;};
const premiumIds=new Set(motionEffects.filter(effect=>effect.premium).map(effect=>effect.id));
export const isPremiumEffect=id=>premiumIds.has(id);
// Any page object (or the single scene) using a Premium effect.
export const sceneUsesPremiumEffect=settings=>[settings,...(settings?.pageObjects??[]).map(object=>object.pose)].some(pose=>isPremiumEffect(effectOf(pose)));
export const EFFECT_SECONDS=4;            // default length of the video a still mockup exports as
export const MIN_EFFECT_SECONDS=2,MAX_EFFECT_SECONDS=20;
const ids=new Set(motionEffects.map(effect=>effect.id));
export const effectOf=pose=>ids.has(pose?.motion)?pose.motion:'still';
export const hasMotion=pose=>effectOf(pose)!=='still';
// Any object on the page (or the single scene) that moves.
export const sceneHasMotion=settings=>hasMotion(settings)||!!settings?.pageObjects?.some(object=>hasMotion(object.pose));

// `motionSeconds` is how long one run of the effect takes. Unset keeps the old behaviour: a still
// exports EFFECT_SECONDS, and a recording plays the effect once across its whole length.
export const effectSeconds=pose=>{const n=Number(pose?.motionSeconds);return Number.isFinite(n)&&n>=MIN_EFFECT_SECONDS&&n<=MAX_EFFECT_SECONDS?n:0;};
// Length of the video a still mockup exports as: the longest effect on the page.
export function effectLength(settings){
  const poses=[settings,...(settings?.pageObjects??[]).map(object=>object.pose)].filter(hasMotion);
  return poses.reduce((longest,pose)=>Math.max(longest,effectSeconds(pose)||EFFECT_SECONDS),0)||EFFECT_SECONDS;
}
// Progress inside one run of the effect, given progress through the whole video (`total` seconds).
export function cycleProgress(pose,progress,total){
  const cycle=effectSeconds(pose);if(!cycle||!(total>0))return progress;
  const x=progress*total/cycle;return x-Math.floor(x+1e-9);
}

const wave=p=>Math.sin(p*Math.PI*2);
const smooth=p=>p<.5?4*p*p*p:1-(-2*p+2)**3/2;
const outCubic=t=>1-(1-t)**3;
const outBack=t=>{const c=1.4,u=t-1;return 1+(c+1)*u*u*u+c*u*u;};
const part=(p,length)=>Math.min(1,p/length);
const between=(p,a,b)=>smooth(Math.max(0,Math.min(1,(p-a)/(b-a))));

// Offsets on top of the pose: scale factor, roll in degrees, x/y in the pose's percent units,
// turn added to the phone's left/right perspective (-1..1), and for 3D effects yaw/pitch in degrees.
// Every 3D effect is upright (yaw and pitch 0) at the start, so still exports stay pixel-exact.
export function motionAt(pose,progress=0){
  const p=Math.max(0,Math.min(1,Number(progress)||0));
  switch(effectOf(pose)){
    // One full turn with a gentle pull back halfway, so the loop starts and ends upright.
    case 'spin':return {scale:1-.1*Math.sin(Math.PI*p),roll:360*smooth(p),x:0,y:0,turn:0};
    // Weightless bob with a slight counter-tilt; seamless when the video loops.
    case 'float':return {scale:1,roll:2.2*wave(p+.25),x:0,y:-2.4*wave(p),turn:0};
    case 'sway':return {scale:1,roll:7*wave(p),x:0,y:0,turn:.55*wave(p)};
    case 'push':return {scale:1+.16*(1-Math.cos(p*Math.PI))/2,roll:0,x:0,y:0,turn:0};
    case 'zoomout':return {scale:1.16-.16*(1-Math.cos(p*Math.PI))/2,roll:0,x:0,y:0,turn:0};
    // Two soft beats a loop, like a breathing button.
    case 'pulse':return {scale:1+.045*(1-Math.cos(p*Math.PI*4))/2,roll:0,x:0,y:0,turn:0};
    // Swings round from one side to the other, drifting with the turn so it reads as a camera orbit.
    case 'orbit':return {scale:1+.025*Math.cos(p*Math.PI*4),roll:-1.5*wave(p),x:1.6*wave(p),y:0,turn:.95*wave(p)};
    // Float with a slow 3D tilt.
    case 'hover':return {scale:1,roll:1.6*wave(p+.25),x:.8*wave(p+.25),y:-2*wave(p),turn:.32*wave(p)};
    // Keynote-style entrance: turns in from the side and settles, then holds.
    case 'reveal':{const e=outCubic(part(p,.45));return {scale:.84+.16*e,roll:-8*(1-e),x:0,y:8*(1-e),turn:-.9*(1-e)};}
    // Slides up from below with a small overshoot, then holds.
    case 'rise':{const e=outBack(part(p,.4));return {scale:.96+.04*part(p,.4),roll:0,x:0,y:28*(1-e),turn:0};}
    // Pendulum swing; the side shift makes it feel hung from the top.
    case 'swing':return {scale:1,roll:8*wave(p),x:-1.4*wave(p),y:0,turn:0};
    case 'drift':return {scale:1,roll:-1.2*wave(p),x:4*wave(p),y:0,turn:.35*wave(p)};
    // Two hops a loop; each lands softly back in place.
    case 'bounce':return {scale:1,roll:0,x:0,y:-6*Math.abs(Math.sin(p*Math.PI*2)),turn:0};
    // A full turn around the phone's own axis with a slight lean, like a product turntable.
    case 'turn360':return {scale:1-.06*Math.sin(Math.PI*p),roll:0,x:0,y:0,turn:0,yaw:360*smooth(p),pitch:7*Math.sin(Math.PI*p)};
    // Turns round to show the back, holds, then completes the turn to the front.
    case 'flip':return {scale:1-.05*Math.sin(Math.PI*p),roll:0,x:0,y:0,turn:0,yaw:180*between(p,.1,.42)+180*between(p,.6,.92),pitch:5*Math.sin(Math.PI*p)};
    // Slow figure-eight tilt, like a phone held up to the light.
    case 'tilt':return {scale:1,roll:0,x:0,y:-1*wave(p),turn:0,yaw:24*wave(p),pitch:-9*Math.sin(p*Math.PI*4)};
    default:return {scale:1,roll:0,x:0,y:0,turn:0};
  }
}

// Optional window on a recording (`motionFrom`/`motionTo`, seconds of the video): outside it the
// object rests; inside, the effect runs once across the window, or repeats every motionSeconds.
export function effectWindow(pose,total){
  const from=Number(pose?.motionFrom),to=Number(pose?.motionTo);
  if(!(total>0)||!Number.isFinite(from)&&!Number.isFinite(to))return null;
  const start=Math.max(0,Math.min(total,Number.isFinite(from)?from:0)),end=Math.max(0,Math.min(total,Number.isFinite(to)?to:total));
  return end-start>=.2?{start,end}:null;
}
// Progress through the effect for a given progress through the whole video, or null while resting.
export function effectProgress(pose,progress,total){
  const window=effectWindow(pose,total);
  if(!window)return cycleProgress(pose,progress,total);
  const time=progress*total;if(time<window.start||time>window.end)return null;
  const span=window.end-window.start,cycle=effectSeconds(pose);
  if(!cycle)return (time-window.start)/span;
  const x=(time-window.start)/cycle;return x-Math.floor(x+1e-9);
}
// The pose with its effect applied; perspective is clamped to what the device art supports.
export function movedPose(pose,progress,total){
  // The still angle applies to phones; effects turn from it.
  const base=pose?.device==='flat'?{yaw:0,pitch:0}:poseAngle(pose);
  const at=effectProgress(pose,progress,total);if(at===null)return {pose,turn:0,...base};
  const m=motionAt(pose,at);
  if(!hasMotion(pose))return {pose,turn:0,...base};
  return {pose:{...pose,scale:(pose.scale??100)*m.scale,roll:(pose.roll??0)+m.roll,x:(pose.x??0)+m.x,y:(pose.y??0)+m.y},turn:m.turn,yaw:base.yaw+(m.yaw??0),pitch:base.pitch+(m.pitch??0),effectYaw:m.yaw??0};
}
export const turnedDirection=(angle,turn)=>Math.max(-1,Math.min(1,({front:0,left:-1,right:1}[angle]??0)+turn));

// Magic: one tap picks a fitting effect for every page, varied page to page so a set of
// screenshots plays like a promo. Phones get turning, camera-like moves; flat images get softer
// ones. Premium effects are used only for Premium accounts.
const magicSets={phone:{premium:['orbit','tilt','reveal','turn360','hover','flip'],free:['float','sway','turn360','push']},flat:{premium:['rise','float','pulse','hover','push'],free:['float','pulse','push','zoomout']}};
export function magicEffect(pose,pageIndex,premium=false){
  const set=magicSets[pose?.device==='flat'?'flat':'phone'][premium?'premium':'free'];
  return set[((pageIndex%set.length)+set.length)%set.length];
}
