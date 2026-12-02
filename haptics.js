// Native Telegram haptics replace the old synthesized sounds; the preference lives in Settings.
let enabled=true,last=0;
const feedback=()=>globalThis.Telegram?.WebApp?.HapticFeedback;
export function setHapticsEnabled(value){enabled=value!==false;}
export function hapticSelection(){
  if(!enabled)return;const now=performance.now();if(now-last<40)return;last=now;
  try{feedback()?.selectionChanged?.();}catch{}
}
export function hapticImpact(style='light'){if(!enabled)return;try{feedback()?.impactOccurred?.(style);}catch{}}
// A soft mechanical click for detent wheels. Web Audio must be created/resumed inside a
// user gesture (WebKit), so wheels call unlockClick() on pointerdown. Follows the haptics setting.
let audio,click,lastClick=0;
export function unlockClick(){
  if(!enabled)return;
  try{
    audio??=new (globalThis.AudioContext||globalThis.webkitAudioContext)();
    if(audio.state!=='running')audio.resume?.();
    if(!click){const length=Math.round(audio.sampleRate*.006);click=audio.createBuffer(1,length,audio.sampleRate);const data=click.getChannelData(0);
      for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/length,4);}
  }catch{audio=null;}
}
export function detentClick(){
  if(!enabled||!audio||!click||audio.state!=='running')return;const now=performance.now();if(now-lastClick<28)return;lastClick=now;
  try{const source=audio.createBufferSource(),tone=audio.createBiquadFilter(),gain=audio.createGain();
    tone.type='bandpass';tone.frequency.value=3200;tone.Q.value=1.2;gain.gain.value=.35;
    source.buffer=click;source.connect(tone).connect(gain).connect(audio.destination);source.start();}catch{}
}
