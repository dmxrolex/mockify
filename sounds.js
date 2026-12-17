// Short UI sounds, synthesized with Web Audio: no sound files to download or license.
// They mark moments that finish something (export done, draft saved, delete, a switch, a lift
// and drop on the timeline), never ordinary taps. Quiet by design, and switchable in Settings.
let context=null,master=null,enabled=true,last=0;

export function setSoundsEnabled(value){enabled=value!==false;}

// "Ambient" audio mixes with the user's music and follows the ring/silent switch where the
// browser supports the Audio Session API (Safari 16.4+); elsewhere Web Audio behaves alike.
try{if(globalThis.navigator?.audioSession)navigator.audioSession.type='ambient';}catch{}

// WebKit only starts audio inside a user gesture, so the context is created or resumed on a
// pointerdown and reused afterwards (the detent wheels in haptics.js share it).
export function audioContext(){
  try{
    if(!context){
      const Context=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Context)return null;
      context=new Context({latencyHint:'interactive'});
      master=context.createGain();master.gain.value=.2;master.connect(context.destination);
    }
    if(context.state!=='running')context.resume?.()?.catch?.(()=>{});
  }catch{context=null;}
  return context;
}

function tone(at,{freq,to,type='sine',gain=.5,attack=.004,decay=.18}){
  const osc=context.createOscillator(),level=context.createGain();
  osc.type=type;osc.frequency.setValueAtTime(freq,at);
  if(to)osc.frequency.exponentialRampToValueAtTime(to,at+attack+decay*.7);
  level.gain.setValueAtTime(0,at);level.gain.linearRampToValueAtTime(gain,at+attack);
  level.gain.exponentialRampToValueAtTime(.0001,at+attack+decay);
  osc.connect(level).connect(master);osc.start(at);osc.stop(at+attack+decay+.02);
}
// A filtered noise sweep: a soft paper-like swish for deletes.
function swish(at,{from,to,gain,decay}){
  const length=Math.round(context.sampleRate*(decay+.02)),buffer=context.createBuffer(1,length,context.sampleRate),data=buffer.getChannelData(0);
  for(let i=0;i<length;i++)data[i]=Math.random()*2-1;
  const source=context.createBufferSource(),band=context.createBiquadFilter(),level=context.createGain();
  source.buffer=buffer;band.type='bandpass';band.Q.value=1.1;
  band.frequency.setValueAtTime(from,at);band.frequency.exponentialRampToValueAtTime(to,at+decay);
  level.gain.setValueAtTime(0,at);level.gain.linearRampToValueAtTime(gain,at+.012);level.gain.exponentialRampToValueAtTime(.0001,at+decay);
  source.connect(band).connect(level).connect(master);source.start(at);
}

const SOUNDS={
  // Two bright glassy notes, a fifth apart, with a faint overtone.
  success:t=>{tone(t,{freq:1318.5,gain:.4,decay:.22});tone(t+.085,{freq:1975.5,gain:.34,decay:.36});tone(t+.085,{freq:3951,gain:.05,decay:.2});},
  error:t=>{tone(t,{freq:392,type:'triangle',gain:.45,decay:.12});tone(t+.11,{freq:311,type:'triangle',gain:.45,decay:.2});},
  delete:t=>swish(t,{from:2600,to:480,gain:.6,decay:.17}),
  lift:t=>tone(t,{freq:420,to:660,gain:.35,decay:.09}),
  drop:t=>tone(t,{freq:600,to:340,gain:.4,decay:.1}),
  on:t=>{tone(t,{freq:1046.5,type:'triangle',gain:.22,decay:.05});tone(t+.045,{freq:1568,type:'triangle',gain:.2,decay:.08});},
  off:t=>{tone(t,{freq:1568,type:'triangle',gain:.2,decay:.05});tone(t+.045,{freq:1046.5,type:'triangle',gain:.22,decay:.08});},
};

export function playSound(name){
  if(!enabled||!SOUNDS[name])return;
  // Only into a context that already runs: queued notes would otherwise burst out later at once.
  if(!context||context.state!=='running')return;
  const now=performance.now();if(now-last<50)return;last=now;
  try{SOUNDS[name](context.currentTime+.005);}catch{}
}

// Delete buttons and settings switches share classes across editors, so one delegated listener
// covers them instead of a call in every panel.
const DELETE='.text-delete-action,.layer-delete,.draft-delete[data-confirm],.callout-delete';
if(typeof document!=='undefined'){
  document.addEventListener('pointerdown',()=>{if(enabled)audioContext();},{capture:true,passive:true});
  document.addEventListener('click',event=>{if(event.target.closest?.(DELETE))playSound('delete');},{capture:true,passive:true});
  document.addEventListener('change',event=>{const input=event.target;if(input?.matches?.('input[role=switch]'))playSound(input.checked?'on':'off');},{capture:true,passive:true});
  // Let the audio hardware sleep while Mockify is in the background.
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&context?.state==='running')context.suspend?.().catch?.(()=>{});});
}
