import {useEffect,useRef} from 'react';
import {musicGain,musicSourceTime,musicSpeed} from './music-model.js';
// Preview of the music lane: one <audio> per clip, steered by the project clock. A clip only
// plays while the playhead is inside it; small drift is left alone so playback stays smooth.
export function useMusicPlayback(music=[],current=0,playing=false,duration=Infinity){
  const players=useRef(new Map());
  useEffect(()=>{
    const live=players.current,wanted=new Set(music.map(clip=>clip.id));
    for(const [id,player] of live)if(!wanted.has(id)||player.url!==music.find(clip=>clip.id===id)?.source?.url){player.element.pause();player.element.removeAttribute('src');live.delete(id);}
    for(const clip of music){
      if(!clip.source?.url)continue;
      let player=live.get(clip.id);
      if(!player){const element=new Audio(clip.source.url);element.preload='auto';player={element,url:clip.source.url};live.set(clip.id,player);}
      const element=player.element,gain=musicGain(clip,current,duration);
      if(!playing||gain<=0&&!(current>=clip.start&&current<clip.start+.05)){if(!element.paused)element.pause();if(!playing)player.synced=false;continue;}
      const target=musicSourceTime(clip,current),rate=musicSpeed(clip);
      element.volume=Math.min(1,gain);element.playbackRate=rate;element.preservesPitch=false;
      if(!player.synced||Math.abs(element.currentTime-target)>.3){element.currentTime=Math.max(0,target);player.synced=true;}
      if(element.paused)element.play().catch(()=>{});
    }
  });
  useEffect(()=>()=>{for(const player of players.current.values()){player.element.pause();player.element.removeAttribute('src');}players.current.clear();},[]);
}
