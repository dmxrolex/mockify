// Music on the video timeline. Clips live in the page settings as plain data (`music`), each
// pointing at an audio file kept once in `project.audio`, so split and duplicate never copy the
// file. Times: `start` is project time; `in`/`out` are seconds in the audio file; `speed` plays
// the file faster or slower, so a clip lasts (out - in) / speed on the timeline.
export const MIN_MUSIC=.2,MUSIC_SPEEDS=[.5,1,1.5,2,3,4];
export const musicSpeed=clip=>Math.max(.25,Math.min(4,Number(clip.speed)||1));
export const musicLength=clip=>Math.max(0,((clip.out??0)-(clip.in??0))/musicSpeed(clip));
export const musicEnd=clip=>clip.start+musicLength(clip);
export const musicSourceTime=(clip,time)=>clip.in+(time-clip.start)*musicSpeed(clip);
const id=()=>globalThis.crypto?.randomUUID?.()??'music-'+Date.now().toString(36)+Math.random().toString(36).slice(2);

// Loudness at project time `time`: a short fade in, and (unless turned off) a fade out over the
// last 1.5 s of the clip or of the video, whichever ends first.
export function musicGain(clip,time,videoEnd=Infinity){
  const local=time-clip.start,length=Math.min(musicLength(clip),Math.max(0,videoEnd-clip.start));
  if(!(local>=0&&local<length))return 0;
  let gain=Math.max(0,Math.min(1,clip.volume??1));
  const fadeIn=Math.min(.12,length/4);if(local<fadeIn)gain*=local/fadeIn;
  if(clip.fade!==false){const fade=Math.min(1.5,length/3),left=length-local;if(left<fade)gain*=left/fade;}
  return gain;
}

export function addMusicClip(list=[],audio,{start=0,videoDuration=0,clipId=id()}={}){
  const length=Math.max(MIN_MUSIC,videoDuration>start?Math.min(audio.duration,videoDuration-start):audio.duration);
  return [...list,{id:clipId,audioId:audio.id,start,in:0,out:Math.min(audio.duration,length),volume:1,speed:1,fade:true}];
}
export const updateMusic=(list=[],clipId,patch)=>list.map(clip=>clip.id===clipId?{...clip,...patch}:clip);
export const removeMusic=(list=[],clipId)=>list.filter(clip=>clip.id!==clipId);
export function splitMusic(list=[],clipId,time){
  return list.flatMap(clip=>{
    if(clip.id!==clipId||time-clip.start<MIN_MUSIC||musicEnd(clip)-time<MIN_MUSIC)return [clip];
    const cut=musicSourceTime(clip,time);
    return [{...clip,out:cut,fade:false},{...clip,id:id(),start:time,in:cut}];
  });
}
// The copy goes right after the original, so it continues the music.
export function duplicateMusic(list=[],clipId){
  const index=list.findIndex(clip=>clip.id===clipId);if(index<0)return list;
  const clip=list[index];return [...list.slice(0,index+1),{...clip,id:id(),start:musicEnd(clip)},...list.slice(index+1)];
}
