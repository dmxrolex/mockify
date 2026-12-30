import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {t} from './i18n.js';
import {loadMedia,mediaInfo,releaseMedia} from './media.js';
import {MIN_CAPTION,CAPTION_STYLES,CAPTION_LOOKS,bubbleStyle} from './captions-model.js';
import {MIN_MUSIC,MUSIC_SPEEDS,musicEnd,musicLength,musicSpeed} from './music-model.js';
import {VideoIcon} from './video-icons.jsx';
import {hapticImpact} from './haptics.js';
import {playSound} from './sounds.js';
import {clamp} from './showcase-model.js';
import {CLIP_SPEEDS,cameraFrames,clipSpan,clipSpeed,effectDuration,effectTiming,toProjectTime,toSourceTime} from './timeline-model.js';
import './video-timeline.css';
export const videoTime=value=>{const time=Math.max(0,Number(value)||0);return Math.floor(time/60)+':'+String(Math.floor(time%60)).padStart(2,'0')+'.'+Math.floor(time%1*10);};
// Ruler and total length drop the tenths when they would only add noise.
const shortTime=value=>{const time=Math.max(0,Number(value)||0),whole=Math.abs(time-Math.round(time))<.05;return whole?Math.floor(Math.round(time)/60)+':'+String(Math.round(time)%60).padStart(2,'0'):videoTime(time);};
export function videoTicks(start,end){const duration=Math.max(0,end-start),step=[.1,.2,.5,1,2,5,10,15,30,60].find(value=>value>=duration/5)??Math.max(60,Math.ceil(duration/300)*60),ticks=[];for(let time=start;time<end;time+=step)ticks.push(time);if(ticks.length&&end-ticks.at(-1)<step*.6)ticks[ticks.length-1]=end;else ticks.push(end);return ticks;}
const thumbnails=new WeakMap();
async function makeThumbnails(source,signal,onFrame){
  let media;try{media=await loadMedia(mediaInfo(source));if(signal.aborted)return [];const video=media.element,canvas=document.createElement('canvas');canvas.width=80;canvas.height=60;const ctx=canvas.getContext('2d'),frames=[];
    for(let i=0;i<12;i++){if(signal.aborted)return [];const time=Math.min(video.duration-.01,(i+.5)/12*video.duration);await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>finish(new Error('Thumbnail seek timed out.')),5000),done=()=>finish(),fail=()=>finish(new DOMException('Canceled','AbortError'));function finish(error){clearTimeout(timeout);video.removeEventListener('seeked',done);video.removeEventListener('error',fail);signal.removeEventListener('abort',fail);error?reject(error):resolve();}video.addEventListener('seeked',done,{once:true});video.addEventListener('error',fail,{once:true});signal.addEventListener('abort',fail,{once:true});video.currentTime=time;});const scale=Math.max(80/media.width,60/media.height);ctx.drawImage(video,(80-media.width*scale)/2,(60-media.height*scale)/2,media.width*scale,media.height*scale);frames.push(canvas.toDataURL('image/jpeg',.65));onFrame([...frames]);}
    thumbnails.set(source,frames);return frames;
  }finally{releaseMedia(media);}
}

function TimelineAction({icon,label,onClick,disabled=false,pressed,destructive=false,className=''}){
  return <button type="button" className={'sequence-action '+className+(destructive?' destructive':'')} aria-label={t(label)} title={t(label)} aria-expanded={pressed} disabled={disabled} onClick={onClick}><VideoIcon name={icon}/></button>;
}
function ThumbStrip({source,inPoint=0,outPoint=1,pixels=100}){
  const [frames,setFrames]=useState(()=>source?thumbnails.get(source)??[]:[]);
  useEffect(()=>{if(!source||source.kind!=='video'){setFrames([]);return;}const task=new AbortController();setFrames(thumbnails.get(source)??[]);if(!thumbnails.has(source))makeThumbnails(source,task.signal,value=>{if(!task.signal.aborted)setFrames(value);}).then(value=>{if(!task.signal.aborted)setFrames(value);}).catch(()=>{});return()=>task.abort();},[source]);
  const count=Math.min(40,Math.max(1,Math.ceil(pixels/34))),duration=source?.element?.duration??source?.duration??outPoint;
  return <span className="sequence-thumbnails" aria-hidden="true">{Array.from({length:count},(_,i)=>{const time=inPoint+(i+.5)/count*(outPoint-inPoint),url=source?.kind==='image'?source.url:frames[Math.min(11,Math.max(0,Math.floor(time/Math.max(.001,duration)*12)))];return <span key={i}>{url&&<img src={url} alt="" draggable={false}/>}</span>;})}</span>;
}
const minimum=.1,effectRow=30,effectRowLimit=4,HOLD_MS=380;
const kindTitle={clip:'Clip',overlay:'Overlay',tap:'Tap',hold:'Hold',swipe:'Swipe',camera:'Zoom'};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export default function VideoTimeline({timeline={main:[],overlays:[],gestures:[],cameras:[]},objects=[],sources=[],current=0,duration=0,playing=false,selection,editingEffects=false,effect=null,onEffect,onOpenEffect,onPeekZoom,onPlay,onSeek,onSelect,onPatch,onSplit,onReplace,onDelete,onAdd,onReorder,music=[],onAddMusic,onMusic,captions=null,onCaptions}){
  const fitted=useRef(false),root=useRef(null),scroll=useRef(null),gesture=useRef(null),points=useRef(new Map()),hold=useRef(null),lastSeek=useRef(0),currentRef=useRef(current),ignoreScroll=useRef(null),dragMoved=useRef(false),lifted=useRef(false),pan=useRef(null),glide=useRef(0);
  currentRef.current=current;
  const [volumeOpen,setVolumeOpen]=useState(false),[speedOpen,setSpeedOpen]=useState(false),[captionPanel,setCaptionPanel]=useState(null),[scale,setScale]=useState(36),[viewport,setViewport]=useState(300),[menu,setMenu]=useState(null),[draft,setDraft]=useState(null),[cluster,setCluster]=useState(null),[announcement,setAnnouncement]=useState(''),[held,setHeld]=useState(null);
  const full=Math.max(minimum,Number(duration)||0),value=clamp(current,0,full),pad=viewport/2;
  const main=timeline.main??[],overlays=timeline.overlays??[],gestures=timeline.gestures??[],cameras=timeline.cameras??[];
  const selected=(type,id)=>selection?.type===type&&selection?.id===id;
  const preview=item=>draft?.id===item.id?{...item,...draft.patch}:item;
  const placements=[];let cursor=0;
  for(const clip of main){const item=preview(clip),length=Math.max(minimum,clipSpan(item));placements.push({...item,start:cursor,end:cursor+length,type:'clip'});cursor+=length;}
  const owners=new Map([...placements,...overlays.map(item=>({...preview(item),type:'overlay'}))].map(item=>[item.id,item]));
  const objectMap=new Map(objects.map(object=>[object.id,object]));
  const sourceFor=item=>{const object=objectMap.get(item.objectId);return object?sources[object.index]:null;};
  const sourceDuration=item=>{const source=sourceFor(item);return source?.kind==='video'?Math.max(item.out,source.element?.duration??source.duration??item.out):Math.max(item.out,full);};
  const captionList=captions?.items??[],captionItem=selection?.type==='caption'?captionList.find(item=>item.id===selection.id):null,captionStyle=captions?.style??'bubble';
  const musicItem=selection?.type==='music'?music.find(item=>item.id===selection.id):null;
  const selectionItem=captionItem??musicItem??(selection?.type==='clip'?main.find(item=>item.id===selection.id):selection?.type==='overlay'?overlays.find(item=>item.id===selection.id):selection?.type==='gesture'?gestures.find(item=>item.id===selection.id):cameras.find(item=>item.id===selection?.id));
  const selectedIndex=main.findIndex(item=>selection?.type==='clip'&&item.id===selection.id);
  const underPlayhead=placements.find(item=>value>=item.start&&value<item.end)??placements.at(-1);
  const splitOwner=selection?.type==='overlay'?owners.get(selection.id):underPlayhead;
  const clipSelected=!!selectionItem&&(selection?.type==='clip'||selection?.type==='overlay');
  const canVolume=clipSelected&&sourceFor(selectionItem)?.kind==='video',volume=clipSelected?(selectionItem.volume??(selection.type==='clip'?1:0)):0;
  // A caption added by hand opens straight into typing (the person just asked for it).
  const editNext=useRef(false);
  useEffect(()=>{setVolumeOpen(false);setSpeedOpen(false);setCaptionPanel(editNext.current&&selection?.type==='caption'?'text':null);editNext.current=false;},[selection?.id]);
  const canSplitMusic=!!musicItem&&value-musicItem.start>=MIN_MUSIC&&musicEnd(musicItem)-value>=MIN_MUSIC;
  const canSplit=!!splitOwner&&value-splitOwner.start>=minimum&&(splitOwner.start+clipSpan(splitOwner))-value>=minimum;
  useLayoutEffect(()=>{const node=scroll.current;if(!node)return;const measure=()=>{setViewport(node.clientWidth);if(!fitted.current&&node.clientWidth>0&&duration>0){fitted.current=true;setScale(clamp(Math.max(36,(node.clientWidth-68)/duration),12,240));}};const observer=new ResizeObserver(measure);observer.observe(node);measure();return()=>observer.disconnect();},[]);
  useLayoutEffect(()=>{const node=scroll.current;if(!node||gesture.current||points.current.size)return;const target=value*scale;if(Math.abs(node.scrollLeft-target)>.7){ignoreScroll.current=target;node.scrollLeft=target;}},[value,scale,viewport]);
  useEffect(()=>{if(!menu&&!cluster)return;const close=event=>{if(!event.target.closest('.sequence-menu,.sequence-cluster-menu,.sequence-menu-anchor')){setMenu(null);setCluster(null);}};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);},[menu,cluster]);
  useEffect(()=>()=>{clearTimeout(hold.current);cancelAnimationFrame(lastSeek.current);cancelAnimationFrame(glide.current);},[]);
  useEffect(()=>{
    // Once something is lifted, the finger drives it: stop the browser from scrolling the lanes.
    const node=scroll.current,block=event=>{if(lifted.current&&event.cancelable)event.preventDefault();};
    // A finger that lifts after its block re-rendered away never reaches the block's own handlers.
    // Forget it here, or the timeline would stop following the playhead.
    const release=event=>{points.current.delete(event.pointerId);const g=gesture.current;if(g&&g.pointer===event.pointerId){gesture.current=null;lifted.current=false;setDraft(null);setHeld(null);}};
    node?.addEventListener('touchmove',block,{passive:false});
    window.addEventListener('pointerup',release);window.addEventListener('pointercancel',release);
    return()=>{node?.removeEventListener('touchmove',block);window.removeEventListener('pointerup',release);window.removeEventListener('pointercancel',release);};
  },[]);
  useEffect(()=>{if(menu||cluster)root.current?.querySelector('.sequence-menu button:not(:disabled),.sequence-cluster-menu button')?.focus({preventScroll:true});},[menu,cluster]);
  const seek=time=>{cancelAnimationFrame(lastSeek.current);lastSeek.current=requestAnimationFrame(()=>onSeek?.(clamp(time,0,full)));};
  function settle(time){const target=clamp(time,0,full);seek(target);const node=scroll.current;if(node){ignoreScroll.current=target*scale;node.scrollLeft=ignoreScroll.current;}}
  function changeZoom(next){const nextScale=clamp(next,12,240);ignoreScroll.current=currentRef.current*nextScale;setScale(nextScale);if(scroll.current)scroll.current.scrollLeft=ignoreScroll.current;}
  function select(type,item,time){setMenu(null);setCluster(null);onSelect?.(type,item.id);if(Number.isFinite(time))seek(time);}
  function snapTime(time,event){if(event.altKey)return time;const options=[value,0,full,...placements.flatMap(item=>[item.start,item.end]),...[...gestures,...cameras].filter(item=>item.id!==gesture.current?.item.id).flatMap(item=>{const owner=owners.get(item.clipId);return owner?[toProjectTime(owner,item.time)]:[];})];const target=options.reduce((best,candidate)=>Math.abs(candidate-time)<Math.abs(best-time)?candidate:best,Infinity);return Math.abs(target-time)*scale<=6?target:time;}
  function start(event,type,item,action='move'){
    if(event.button!==0||gesture.current)return;event.stopPropagation();dragMoved.current=false;setMenu(null);setCluster(null);
    const owner=type==='gesture'||type==='camera'?owners.get(item.clipId):null;
    if((type==='gesture'||type==='camera')&&!owner)return;
    gesture.current={pointer:event.pointerId,type,item:{...item},owner,action,x:event.clientX,y:event.clientY,row:Number(event.currentTarget.closest?.('[data-row]')?.dataset.row??0),scale,scrollPosition:scroll.current?.scrollLeft??0,patch:null,origin:currentRef.current};
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  // While dragging, the canvas shows the exact frame at the edge being edited.
  function previewFrame(g,patch){
    const item={...g.item,...patch};
    if(g.type==='motion')return g.action==='out'?item.motionTo-.001:item.motionFrom;
    if(g.type==='music')return g.action==='out'?musicEnd(item)-.001:item.start;
    if(g.type==='caption')return g.action==='out'?item.end-.001:item.start;
    if(g.type==='clip'||g.type==='overlay')return g.action==='out'?item.start+clipSpan(item)-.001:item.start;
    const owner=g.owner,start=toProjectTime(owner,item.time);
    return g.action==='out'?start+effectDuration(item,g.type)/clipSpeed(owner):start;
  }
  function move(event){
    const g=gesture.current;if(!g||g.pointer!==event.pointerId)return;event.stopPropagation();const dx=event.clientX-g.x,dy=event.clientY-g.y,effect=g.type==='gesture'||g.type==='camera';
    if(Math.abs(dx)<4&&!(effect&&g.action==='move'&&Math.abs(dy)>=10)&&!g.moved)return;
    g.moved=true;dragMoved.current=true;clearTimeout(hold.current);
    setMenu(null);
    const item=g.item,delta=dx/g.scale;let patch={};
    if(g.action==='scrub'){
      const time=clamp(g.scrollPosition/g.scale-delta,0,full);
      scroll.current.scrollLeft=time*g.scale;
      seek(time);
      return;
    }
    if(g.action==='reorder'){
      const center=item.start+clipSpan(item)/2+delta;
      const target=placements.findIndex(clip=>center<clip.start+clipSpan(clip)/2);
      g.target=target<0?main.length-1:target;
      setDraft({id:item.id,patch:{},translate:dx});return;
    }
    if(g.type==='motion'){
      // The mockup effect's window: either edge stretches it, the middle slides it.
      const length=item.to-item.from;
      if(g.action==='in')patch={motionFrom:clamp(snapTime(item.from+delta,event),0,item.to-.2),motionTo:item.to};
      else if(g.action==='out')patch={motionFrom:item.from,motionTo:clamp(snapTime(item.to+delta,event),item.from+.2,full)};
      else{const from=clamp(snapTime(item.from+delta,event),0,Math.max(0,full-length));patch={motionFrom:from,motionTo:from+length};}
    }else if(g.type==='caption'){
      // Captions live on the ruler: the edges set when they appear and disappear.
      if(g.action==='in')patch.start=clamp(snapTime(item.start+delta,event),0,item.end-MIN_CAPTION);
      else if(g.action==='out')patch.end=clamp(snapTime(item.end+delta,event),item.start+MIN_CAPTION,full);
      else{const length=item.end-item.start,start=clamp(snapTime(item.start+delta,event),0,Math.max(0,full-length));patch={start,end:start+length};}
    }else if(g.type==='music'){
      // Music trims in file seconds; speed turns timeline distance into file distance.
      const speed=musicSpeed(item),fileLength=item.source?.duration??item.out;
      if(g.action==='in'){const change=clamp(delta*speed,-item.in,item.out-item.in-MIN_MUSIC*speed);patch={in:item.in+change,start:Math.max(0,item.start+change/speed)};}
      else if(g.action==='out')patch.out=clamp(item.out+delta*speed,item.in+MIN_MUSIC*speed,fileLength);
      else patch.start=clamp(snapTime(item.start+delta,event),0,Math.max(0,full-MIN_MUSIC));
    }else if(g.type==='clip'){
      // Trims move in file seconds: at 2× an edge dragged one ruler second trims two file seconds.
      const speed=clipSpeed(item);
      if(g.action==='in')patch.in=clamp(item.in+delta*speed,0,item.out-minimum*speed);
      if(g.action==='out')patch.out=clamp(item.out+delta*speed,item.in+minimum*speed,sourceDuration(item));
    }else if(g.type==='overlay'){
      const speed=clipSpeed(item);
      if(g.action==='in'){const change=clamp(delta*speed,-item.in,item.out-item.in-minimum*speed);patch={in:item.in+change,start:Math.max(0,item.start+change/speed)};}
      else if(g.action==='out')patch.out=clamp(item.out+delta*speed,item.in+minimum*speed,Math.min(sourceDuration(item),item.in+(full-item.start)*speed));
      else patch.start=clamp(snapTime(item.start+delta,event),0,Math.max(0,full-Math.max(minimum,clipSpan(item))));
    }else{
      // Effects only grow from their end; the whole block moves to start earlier.
      const owner=g.owner,start=toProjectTime(owner,item.time);
      // Dragging up or down moves it between rows; time only changes once it also moves sideways.
      if(g.action==='out')patch=effectTiming(owner,item,g.type,{duration:effectDuration(item,g.type)+delta*clipSpeed(owner)});
      else{
        if(Math.abs(dx)>=4)g.timed=true;
        patch={...(g.timed?effectTiming(owner,item,g.type,{time:toSourceTime(owner,snapTime(start+delta,event))}):{}),row:clamp(g.row+Math.round(dy/effectRow),0,effectRowLimit-1)};
      }
    }
    g.patch=patch;setDraft({id:item.id,patch});
    g.preview=previewFrame(g,patch);seek(g.preview);
  }
  function finish(event,cancel=false){
    const g=gesture.current;if(!g||g.pointer!==event.pointerId)return;gesture.current=null;if(lifted.current)playSound('drop');lifted.current=false;setDraft(null);setHeld(null);
    if(!cancel&&g.moved&&g.action!=='scrub'){
      if(g.action==='reorder'){if(g.target!==undefined)onReorder?.(g.item.id,g.target);}
      else if(g.patch){
        if(g.type==='motion')onEffect?.(g.patch);else if(g.type==='music')onMusic?.('patch',g.item.id,g.patch);else if(g.type==='caption')onCaptions?.('patch',g.item.id,g.patch);else onPatch?.(g.type,g.item.id,g.patch);
        // Keep the edited edge under the playhead so canvas and ruler agree.
        if(g.preview!==undefined)settle(g.preview);
      }
      setAnnouncement(t('Timeline updated'));
    }else if(g.moved&&g.action!=='scrub'&&g.action!=='reorder')settle(g.origin);
    if(event.currentTarget.hasPointerCapture?.(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
  }
  const events=(type,item,action)=>({onPointerDown:event=>start(event,type,item,action),onPointerMove:move,onPointerUp:event=>finish(event),onPointerCancel:event=>finish(event,true),onLostPointerCapture:event=>finish(event,true)});
  // Touch: a swipe that starts on a block scrolls the timeline; touch and hold lifts the block,
  // then it follows the finger. A mouse drags straight away, as it cannot scroll by dragging.
  function lift(target,pointerId,type,item,action='move'){
    const point=points.current.get(pointerId);
    if(!point||!target.isConnected||gesture.current)return false;
    start({button:0,pointerId,clientX:point.x,clientY:point.y,currentTarget:target,stopPropagation(){}},type,item,action);
    if(!gesture.current)return false;
    lifted.current=true;setHeld(item.id);hapticImpact('medium');navigator.vibrate?.(8);playSound('lift');
    return true;
  }
  // Blocks own their touches (touch-action:none), so the webview can never take a finger away
  // mid-gesture. A swipe that starts on a block scrolls the timeline here, with momentum;
  // holding still lifts the block instead.
  function panBy(event){
    const p=pan.current,node=scroll.current;if(!p||!node||p.pointer!==event.pointerId)return false;
    const dx=event.clientX-p.x,dy=event.clientY-p.y;
    if(!p.moved&&Math.hypot(dx,dy)<8)return true;
    if(!p.moved){p.moved=true;dragMoved.current=true;clearTimeout(hold.current);}
    node.scrollLeft=p.left-dx;node.scrollTop=p.top-dy;
    p.samples.push({t:event.timeStamp,x:event.clientX,y:event.clientY});if(p.samples.length>6)p.samples.shift();
    return true;
  }
  function endPan(event,cancel){
    const p=pan.current;if(!p||p.pointer!==event.pointerId)return;pan.current=null;
    const node=scroll.current,first=p.samples[0],last=p.samples.at(-1);
    if(cancel||!p.moved||!node||!first||last.t-first.t<8||event.timeStamp-last.t>80)return;
    let vx=(last.x-first.x)/(last.t-first.t),vy=(last.y-first.y)/(last.t-first.t),then=performance.now();
    const step=now=>{const dt=Math.min(32,now-then);then=now;node.scrollLeft-=vx*dt;node.scrollTop-=vy*dt;const decay=Math.pow(.995,dt);vx*=decay;vy*=decay;if(Math.hypot(vx,vy)>.02)glide.current=requestAnimationFrame(step);};
    glide.current=requestAnimationFrame(step);
  }
  const pressEvents=(type,item,onHold)=>({
    onPointerDown:event=>{
      if(event.button!==0)return;
      if(event.pointerType==='mouse'){start(event,type,item,'move');return;}
      if(gesture.current)return;
      dragMoved.current=false;clearTimeout(hold.current);cancelAnimationFrame(glide.current);
      const target=event.currentTarget,{pointerId}=event,node=scroll.current;
      target.setPointerCapture?.(pointerId);
      pan.current={pointer:pointerId,x:event.clientX,y:event.clientY,left:node?.scrollLeft??0,top:node?.scrollTop??0,moved:false,samples:[]};
      hold.current=setTimeout(()=>{
        if(!pan.current||pan.current.pointer!==pointerId||pan.current.moved||points.current.size>1)return;
        pan.current=null;
        if(lift(target,pointerId,type,item))onHold?.(target);
      },HOLD_MS);
    },
    onPointerMove:event=>{
      if(gesture.current?.pointer===event.pointerId){move(event);return;}
      if(points.current.size>1){pan.current=null;clearTimeout(hold.current);return;}
      panBy(event);
    },
    onPointerUp:event=>{clearTimeout(hold.current);endPan(event,false);finish(event);},
    onPointerCancel:event=>{clearTimeout(hold.current);endPan(event,true);finish(event,true);},
    onLostPointerCapture:event=>{endPan(event,true);finish(event,true);},
  });
  function keyEdit(event,type,item,action){
    if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();if(type==='music'){onMusic?.('delete',item.id);return;}if(type==='caption'){onCaptions?.('delete',item.id);return;}onSelect?.(type,item.id);onDelete?.(type,item.id);return;}
    if((type==='gesture'||type==='camera')&&!action&&(event.key==='ArrowUp'||event.key==='ArrowDown')){event.preventDefault();const row=Number(event.currentTarget.closest('[data-row]')?.dataset.row??0);onPatch?.(type,item.id,{row:clamp(row+(event.key==='ArrowDown'?1:-1),0,effectRowLimit-1)});return;}
    const amount=event.shiftKey?.25:1/30,delta=event.key==='ArrowLeft'?-amount:event.key==='ArrowRight'?amount:0;if(!delta)return;
    event.preventDefault();let patch={};
    if(type==='caption'){const length=item.end-item.start;if(action==='in')patch.start=clamp(item.start+delta,0,item.end-MIN_CAPTION);else if(action==='out')patch.end=clamp(item.end+delta,item.start+MIN_CAPTION,full);else{const start=clamp(item.start+delta,0,full-length);patch={start,end:start+length};}onCaptions?.('patch',item.id,patch);return;}
    if(type==='music'){const speed=musicSpeed(item);if(action==='in'){const change=clamp(delta*speed,-item.in,item.out-item.in-MIN_MUSIC*speed);patch={in:item.in+change,start:Math.max(0,item.start+change/speed)};}else if(action==='out')patch.out=clamp(item.out+delta*speed,item.in+MIN_MUSIC*speed,item.source?.duration??item.out);else patch.start=clamp(item.start+delta,0,Math.max(0,full-MIN_MUSIC));}
    else if(type==='clip'){if(action==='in')patch.in=clamp(item.in+delta,0,item.out-minimum);else if(action==='out')patch.out=clamp(item.out+delta,item.in+minimum,sourceDuration(item));else {seek(item.start+delta);return;}}
    else if(type==='overlay'){if(action==='out')patch.out=clamp(item.out+delta,item.in+minimum,sourceDuration(item));else if(action==='in')patch.in=clamp(item.in+delta,0,item.out-minimum);else patch.start=clamp(item.start+delta,0,full-minimum);}
    else{
      const owner=owners.get(item.clipId);if(!owner)return;
      patch=effectTiming(owner,item,type,action==='out'?{duration:effectDuration(item,type)+delta}:{time:item.time+delta});
      if(patch.time!==undefined)seek(toProjectTime(owner,patch.time));
    }
    if(type==='music'){onMusic?.('patch',item.id,patch);return;}
    onPatch?.(type,item.id,patch);
  }
  function trim(type,item,edge){return <button key={edge} type="button" className={'sequence-trim '+edge} aria-label={t(edge==='in'?'Trim start':'Trim end')+' · '+videoTime(type==='caption'?item[edge==='in'?'start':'end']:item[edge==='in'?'in':'out']??item.time+(item.duration??.65))} title={t(edge==='in'?'Trim start':'Trim end')} {...events(type,item,edge)} onKeyDown={event=>keyEdit(event,type,item,edge)}><span/></button>;}
  function openClipMenu(target,type,item){
    const clip=target.getBoundingClientRect(),section=root.current.getBoundingClientRect();
    setCluster(null);
    setMenu({type,id:item.id,x:clamp(clip.left+clip.width/2-section.left,40,section.width-40),y:clip.bottom-section.top+8});
  }
  function clipBlock(item,index,type='clip'){
    const active=selected(type,item.id),length=Math.max(minimum,clipSpan(item)),pixels=length*scale,source=sourceFor(item),title=t(type==='clip'?'Clip':'Overlay')+' '+(index+1);
    const menuOpen=typeof menu==='object'&&menu?.id===item.id;
    const bodyEvents=type==='overlay'?pressEvents('overlay',item,target=>openClipMenu(target,'overlay',item)):{
      onPointerDown:event=>{
        if(event.button!==0)return;
        dragMoved.current=false;clearTimeout(hold.current);
        const target=event.currentTarget,{pointerId,clientX,clientY}=event;
        if(event.pointerType==='mouse')target.setPointerCapture(pointerId);
        hold.current=setTimeout(()=>{
          const point=points.current.get(pointerId);
          if(!point||distance(point,{x:clientX,y:clientY})>5||!target.isConnected)return;
          // Reordering only makes sense with several clips; otherwise a hold just offers Delete.
          if(main.length>1)lift(target,pointerId,type,item,'reorder');
          openClipMenu(target,type,item);
          if(!lifted.current)navigator.vibrate?.(8);
          dragMoved.current=true;
        },HOLD_MS);
      },
      onPointerMove:event=>{
        const point=points.current.get(event.pointerId);
        if(type==='clip'&&!gesture.current&&event.pointerType==='mouse'&&point&&Math.abs(event.clientX-point.startX)>=5){
          start({button:0,pointerId:event.pointerId,clientX:point.startX,currentTarget:event.currentTarget,stopPropagation:()=>event.stopPropagation()},type,item,'scrub');
        }
        if(gesture.current)move(event);
      },
      onPointerUp:event=>{clearTimeout(hold.current);finish(event);},
      onPointerCancel:event=>{clearTimeout(hold.current);finish(event,true);},
      onLostPointerCapture:event=>finish(event,true)
    };
    return <div key={item.id} className={'sequence-clip '+(type==='overlay'?'is-overlay':'')+(active?' selected':'')+(menuOpen||held===item.id?' is-lifted':'')+(draft?.id===item.id&&draft.translate!==undefined?' is-reordering':'')} data-clip-id={item.id} data-kind={type} style={{left:pad+item.start*scale,width:Math.max(4,pixels-2),translate:draft?.id===item.id&&draft.translate!==undefined?draft.translate+'px 0':undefined}}>
      <button type="button" className="sequence-clip-body" aria-label={title+' · '+videoTime(item.start)} aria-pressed={active} title={source?.name??title} {...bodyEvents} onClick={event=>{if(event.detail===0||!dragMoved.current)select(type,item,event.detail===0?item.start:item.start+clamp((event.clientX-event.currentTarget.getBoundingClientRect().left)/scale,0,Math.max(0,length-.001)));}} onContextMenu={event=>{event.preventDefault();openClipMenu(event.currentTarget,type,item);}} onKeyDown={event=>{if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){event.preventDefault();openClipMenu(event.currentTarget,type,item);}else keyEdit(event,type,item);}}>
        <ThumbStrip source={source} inPoint={item.in} outPoint={item.out} pixels={pixels}/>
        {clipSpeed(item)!==1&&<span className="sequence-clip-speed">{clipSpeed(item)}×</span>}
        {source?.kind!=='video'&&<span className="sequence-clip-badge"><VideoIcon name={source?.kind==='image'?'image':'text'}/></span>}
      </button>{active&&[trim(type,item,'in'),trim(type,item,'out')]}
    </div>;
  }
  function effectPosition(raw,type){
    const item=preview(raw),owner=owners.get(item.clipId);
    if(!owner||item.time>=owner.out||item.time+effectDuration(item,type)<=owner.in)return null;
    const start=Math.max(owner.in,item.time);
    return {item,type,from:toProjectTime(owner,start),originalFrom:toProjectTime(owner,Math.max(owner.in,raw.time)),
      length:(Math.min(owner.out,item.time+effectDuration(item,type))-start)/clipSpeed(owner)};
  }
  function effectBlock({item,from,length,row=0,type}){
    const kind=type==='camera'?'zoom':item.gesture??'tap',active=selected(type,item.id),dot=kind==='tap';
    const label=t(kindTitle[type==='camera'?'camera':kind])+' · '+videoTime(from);
    const pixels=dot?0:length*scale,moving=draft?.id===item.id;
    return <div key={item.id} className={'sequence-effect'+(active?' selected':'')+(dot?' is-dot':'')+(moving?' is-moving':'')+(held===item.id?' is-held':'')} data-kind={kind} data-row={row} style={{left:pad+from*scale,width:pixels,top:row*effectRow,bottom:'auto',height:effectRow,'--effect-length':pixels+'px'}}>
      <button type="button" className="sequence-effect-body" aria-label={label} aria-pressed={active} title={label} {...pressEvents(type,item)} onKeyDown={event=>keyEdit(event,type,item)} onClick={event=>{if(event.detail===0||!dragMoved.current)select(type,item,from);}}>
        <span className="sequence-effect-capsule"><VideoIcon name={kind}/></span>
      </button>
      {active&&!dot&&<button type="button" className="sequence-duration" aria-label={t('Adjust duration')+' · '+length.toFixed(1)+'s'} title={t('Adjust duration')} {...events(type,item,'out')} onKeyDown={event=>keyEdit(event,type,item,'out')}><span/></button>}
      {moving&&!dot&&<span className="sequence-effect-readout" aria-hidden="true">{length.toFixed(1)}s</span>}
    </div>;
  }
  // Touches and zooms share one lane. Each keeps the row it was dragged to while that row has
  // room; otherwise it drops to the first free row below, so nothing hides behind another.
  function effectRows(){
    const list=[...gestures.map(item=>effectPosition(item,'gesture')),...cameras.map(item=>effectPosition(item,'camera'))].filter(Boolean).sort((a,b)=>a.from-b.from||a.type.localeCompare(b.type)),ends=[];
    for(const position of list){
      const left=position.from*scale-12,right=position.from*scale+position.length*scale+12,wanted=clamp(Math.round(position.item.row??0),0,effectRowLimit-1);
      let row=wanted;while(row<effectRowLimit&&(ends[row]??-Infinity)>left+2)row++;
      if(row>=effectRowLimit)row=wanted;
      ends[row]=Math.max(ends[row]??-Infinity,right);position.row=row;
    }
    return list;
  }
  function effectsLane(){
    const list=effectRows(),used=list.reduce((most,position)=>Math.max(most,position.row+1),1),rows=clamp(used+(draft&&list.some(position=>position.item.id===draft.id)?1:0),2,effectRowLimit),groups=[];
    // Only a full lane overlaps: those touches gather into one counted bubble.
    for(const position of list){
      const focus=selected(position.type,position.item.id),last=groups.findLast(group=>group.row===position.row);
      if(!focus&&last&&!last.focus&&last.type===position.type&&(position.from-last.from)*scale<20)last.items.push(position);
      else groups.push({focus,row:position.row,type:position.type,from:position.from,items:[position]});
    }
    return <div className="sequence-row sequence-effects-row" role="group" aria-label={t('Touches and zooms')} style={{blockSize:rows*effectRow}}>
      <span className="sequence-lane-icon" aria-hidden="true"><VideoIcon name="gestures"/></span>
      {Array.from({length:rows},(_,row)=><span key={row} className="sequence-lane-track" style={{width:duration*scale,top:row*effectRow+effectRow/2}}/>)}
      {!list.length&&<span className="sequence-lane-hint" style={{blockSize:effectRow}}>{t('Touches and zooms')}</span>}
      {groups.map(group=>group.items.length===1?effectBlock(group.items[0]):<button type="button" key={group.items[0].item.id} className="sequence-cluster" style={{left:pad+group.from*scale,top:group.row*effectRow+effectRow/2}} aria-label={group.items.length+' '+t(group.type==='camera'?'Camera animations':'Gestures')} onClick={()=>{setMenu(null);setCluster({type:group.type,items:group.items});}}><span>{group.items.length}</span></button>)}
    </div>;
  }
  function effectLane(){
    const moving=draft?.id==='motion',fx=effect&&(moving?{...effect,from:draft.patch.motionFrom,to:draft.patch.motionTo}:effect);
    const nudge=(event,action)=>{
      const amount=event.shiftKey?.5:.1,delta=event.key==='ArrowLeft'?-amount:event.key==='ArrowRight'?amount:0;if(!delta)return;event.preventDefault();
      const length=fx.to-fx.from;
      onEffect?.(action==='in'?{motionFrom:clamp(fx.from+delta,0,fx.to-.2),motionTo:fx.to}:action==='out'?{motionFrom:fx.from,motionTo:clamp(fx.to+delta,fx.from+.2,full)}:(()=>{const from=clamp(fx.from+delta,0,Math.max(0,full-length));return {motionFrom:from,motionTo:from+length};})());
    };
    const handle=edge=><button key={edge} type="button" className={'sequence-trim '+edge} aria-label={t(edge==='in'?'Effect start':'Effect end')+' · '+videoTime(edge==='in'?fx.from:fx.to)} title={t(edge==='in'?'Effect start':'Effect end')} {...events('motion',fx,edge)} onKeyDown={event=>nudge(event,edge)}><span/></button>;
    return <div className="sequence-row sequence-fx-row" role="group" aria-label={t('Effect')}>
      <span className="sequence-lane-track" style={{width:duration*scale}}/>
      {fx?<div className={'sequence-fx'+(moving?' is-moving':'')+(held==='motion'?' is-held':'')} style={{left:pad+fx.from*scale,width:Math.max(2,(fx.to-fx.from)*scale)}}>
        <button type="button" className="sequence-fx-body" aria-label={fx.label+' · '+videoTime(fx.from)+' – '+videoTime(fx.to)} title={t('Drag to move, drag the ends to resize')} {...pressEvents('motion',{...fx,id:'motion'})} onKeyDown={event=>nudge(event,'move')} onClick={event=>{if(event.detail===0||!dragMoved.current)onOpenEffect();}}>
          <span className="sequence-fx-name">{fx.label}</span>{moving&&<span className="sequence-fx-time">{(fx.to-fx.from).toFixed(1)}s</span>}
        </button>
        {handle('in')}{handle('out')}
      </div>
      :<button type="button" className="sequence-fx-add" style={{left:pad}} onClick={()=>{setMenu(null);onOpenEffect();}}><i aria-hidden="true">+</i>{t('Effect')}</button>}
    </div>;
  }
  function musicBlock(raw){
    const item=preview(raw),active=selected('music',item.id),length=musicLength(item),name=(item.source?.name??t('Music')).replace(/\.[a-z0-9]+$/i,''),moving=draft?.id===item.id;
    return <div key={item.id} className={'sequence-music'+(active?' selected':'')+(moving?' is-moving':'')+(held===item.id?' is-held':'')} style={{left:pad+item.start*scale,width:Math.max(4,length*scale-2)}}>
      <button type="button" className="sequence-music-body" aria-label={t('Music')+' · '+name+' · '+videoTime(item.start)} aria-pressed={active} title={name} {...pressEvents('music',item)} onKeyDown={event=>keyEdit(event,'music',item)} onClick={event=>{if(event.detail===0||!dragMoved.current)select('music',item);}}>
        <VideoIcon name="music"/><span>{name}</span>{musicSpeed(item)!==1&&<b>{musicSpeed(item)}×</b>}
      </button>{active&&[trim('music',item,'in'),trim('music',item,'out')]}
    </div>;
  }
  function captionBlock(raw){
    const item=preview(raw),active=selected('caption',item.id),moving=draft?.id===item.id,label=item.text?.trim()||t('Empty caption');
    return <div key={item.id} className={'sequence-caption'+(active?' selected':'')+(moving?' is-moving':'')+(held===item.id?' is-held':'')} data-side={item.side} style={{left:pad+item.start*scale,width:Math.max(4,(item.end-item.start)*scale-2)}}>
      <button type="button" className="sequence-caption-body" aria-label={t('Caption')+' · '+label+' · '+videoTime(item.start)} aria-pressed={active} title={label} {...pressEvents('caption',item)} onKeyDown={event=>keyEdit(event,'caption',item)} onClick={event=>{if(event.detail===0||!dragMoved.current)select('caption',item,Math.min(item.start+.4,(item.start+item.end)/2));}}>
        <span>{label}</span>
      </button>{active&&[trim('caption',item,'in'),trim('caption',item,'out')]}
    </div>;
  }
  // The strip above the ruler: tools while nothing is chosen, the chosen item's own icon actions
  // otherwise. Every state keeps the same height, so the timeline never jumps.
  const effectItem=selection?.type==='gesture'?gestures.find(item=>item.id===selection.id):selection?.type==='camera'?cameras.find(item=>item.id===selection.id):null;
  const effectOwner=effectItem?owners.get(effectItem.clipId):null;
  const zoomKeys=selection?.type==='camera'&&effectOwner?cameraFrames(effectItem,effectOwner):[];
  const zoomPeak=Math.max(1,...zoomKeys.map(key=>key.zoom)),instant=zoomKeys.length>1&&zoomPeak>1.001&&zoomKeys[0].zoom>=zoomPeak-.001;
  const peek=useRef(null);
  function patchZoom(keyframes){onPatch?.('camera',effectItem.id,{legacy:false,composition:effectItem.composition??effectItem.legacy,keyframes});}
  // One level scales the whole envelope, keeping its timing and easing.
  function zoomLevel(level){patchZoom(zoomKeys.map((key,index)=>{const strength=zoomPeak>1?(key.zoom-1)/(zoomPeak-1):index>0&&index<zoomKeys.length-1?1:0;return {...key,zoom:1+strength*(level-1)};}));}
  // Instant: the first frame is already zoomed (a cut in), instead of easing in from 1×.
  function toggleInstant(){if(zoomKeys.length>1)patchZoom(zoomKeys.map((key,index)=>index===0?{...key,zoom:instant?1:zoomPeak}:key));}
  // While the level slider is held, the canvas jumps to the zoom's fullest frame and shows it
  // live; letting go returns to where the playhead was.
  function peekZoom(on){
    if(on&&!peek.current&&zoomKeys.length){const key=zoomKeys.find(item=>item.zoom>=zoomPeak-.001)??zoomKeys[0];peek.current={back:currentRef.current};onPeekZoom?.(true);onSeek?.(clamp(toProjectTime(effectOwner,clamp(key.time,effectOwner.in,effectOwner.out-.01))+.02,0,full));}
    else if(!on&&peek.current){const back=peek.current.back;peek.current=null;onPeekZoom?.(false);onSeek?.(back);}
  }
  useEffect(()=>()=>{if(peek.current){peek.current=null;onPeekZoom?.(false);}},[selection?.id]);
  const button=(icon,label,onClick,{disabled=false,destructive=false,content=null,pressed,className}={})=><button type="button" className={destructive?'destructive':className} aria-label={t(label)} title={t(label)} aria-pressed={pressed} disabled={disabled} onClick={onClick}>{content??<VideoIcon name={icon}/>}</button>;
  const done=(onClick,label='Done')=><button type="button" className="sequence-strip-done" aria-label={t(label)} title={t(label)} onClick={onClick}><VideoIcon name="check"/></button>;
  const deselect=()=>done(()=>onSelect?.(null));
  const range=(value,min,max,label,text,onChange,extra={})=><input className="ios-range" type="range" min={min} max={max} step={1} value={value} aria-label={t(label)} aria-valuetext={text} style={{'--to':((value-min)/(max-min)*100)+'%'}} onChange={event=>onChange(event.target.valueAsNumber)} {...extra}/>;
  const chips=(label,options,current,onPick,format=value=>value+'×')=>options.map(option=><button key={option} type="button" role="radio" className="sequence-strip-chip" aria-checked={current===option} onClick={()=>onPick(option)}>{format(option)}</button>);
  function strip(){
    let mode,body;
    if(captionItem&&captionPanel==='text'){mode='caption-text';body=<>
      <input type="text" value={captionItem.text} autoFocus maxLength={280} enterKeyHint="done" aria-label={t('Caption text')} placeholder={t('Type a caption')} onChange={event=>onCaptions?.('patch',captionItem.id,{text:event.target.value})} onKeyDown={event=>{if(event.key==='Enter'||event.key==='Escape'){event.preventDefault();setCaptionPanel(null);}}}/>
      {done(()=>setCaptionPanel(null))}
    </>;}
    else if(captionItem&&captionPanel==='look'){mode='caption-look';body=<>
      <span className="sequence-strip-chips" role="radiogroup" aria-label={t('Caption look')}>{chips('Caption look',CAPTION_STYLES,captionStyle,style=>onCaptions?.('style',null,style),style=>t(CAPTION_LOOKS[style]))}</span>
      {done(()=>setCaptionPanel(null))}
    </>;}
    else if(captionItem){mode='caption';body=<>
      {button('edit','Edit text',()=>setCaptionPanel('text'))}
      {button('text','Caption look',()=>setCaptionPanel('look'))}
      {button('swap',captionItem.side==='in'?'Received · switch to sent':'Sent · switch to received',()=>onCaptions?.('patch',captionItem.id,{side:captionItem.side==='in'?'out':'in'}),{disabled:!bubbleStyle(captionStyle)})}
      {button('trash','Delete',()=>onCaptions?.('delete',captionItem.id),{destructive:true})}
      {deselect()}
    </>;}
    else if(musicItem&&volumeOpen){const level=Math.round((musicItem.volume??1)*100);mode='music-volume';body=<>
      <span className="sequence-strip-icon"><VideoIcon name={level>0?'volume':'mute'}/></span>
      {range(level,0,100,'Volume',level+'%',value=>onMusic?.('patch',musicItem.id,{volume:value/100}))}
      <button type="button" className="sequence-fade" aria-pressed={musicItem.fade!==false} title={t('Fade out at the end')} onClick={()=>onMusic?.('patch',musicItem.id,{fade:musicItem.fade===false})}>{t('Fade')}</button>
      {done(()=>setVolumeOpen(false))}
    </>;}
    else if(musicItem&&speedOpen){mode='music-speed';body=<>
      <span className="sequence-strip-chips" role="radiogroup" aria-label={t('Speed')}>{chips('Speed',MUSIC_SPEEDS,musicSpeed(musicItem),speed=>onMusic?.('speed',musicItem.id,speed))}</span>
      {done(()=>setSpeedOpen(false))}
    </>;}
    else if(musicItem){mode='music';body=<>
      {button('split','Split',()=>onMusic?.('split',musicItem.id,value),{disabled:!canSplitMusic})}
      {button('copy','Duplicate',()=>onMusic?.('duplicate',musicItem.id))}
      {button((musicItem.volume??1)>0?'volume':'mute','Volume',()=>setVolumeOpen(true))}
      {button(null,'Speed',()=>setSpeedOpen(true),{content:<span className="sequence-speed-value">{musicSpeed(musicItem)}×</span>})}
      {button('trash','Delete',()=>onMusic?.('delete',musicItem.id),{destructive:true})}
      {deselect()}
    </>;}
    else if(clipSelected&&canVolume&&speedOpen){mode='clip-speed';body=<>
      <span className="sequence-strip-chips" role="radiogroup" aria-label={t('Speed')}>{chips('Speed',CLIP_SPEEDS,clipSpeed(selectionItem),speed=>onPatch?.(selection.type,selection.id,{speed}))}</span>
      {done(()=>setSpeedOpen(false))}
    </>;}
    else if(clipSelected&&canVolume&&volumeOpen){const level=Math.round(volume*100);mode='clip-volume';body=<>
      <span className="sequence-strip-icon"><VideoIcon name={level>0?'volume':'mute'}/></span>
      {range(level,0,100,'Volume',level+'%',value=>onPatch?.(selection.type,selection.id,{volume:value/100}))}
      <output>{level}%</output>
      {done(()=>setVolumeOpen(false))}
    </>;}
    else if(clipSelected){const clipSource=sourceFor(selectionItem);mode='clip';body=<>
      {button('split','Split',()=>{setMenu(null);onSplit?.();},{disabled:!canSplit})}
      {button(volume>0?'volume':'mute','Volume',()=>{setMenu(null);setVolumeOpen(true);},{disabled:!canVolume})}
      {button(null,'Speed',()=>{setMenu(null);setSpeedOpen(true);},{disabled:!canVolume,content:<span className="sequence-speed-value">{clipSpeed(selectionItem)}×</span>})}
      {onReplace&&clipSource&&button('replace',clipSource.kind==='video'?'Replace video':'Replace image',()=>{setMenu(null);onReplace(selectionItem.objectId,clipSource.kind,selectionItem.id);})}
      {button('trash','Delete',()=>{setMenu(null);onDelete?.(selection.type,selection.id);},{destructive:true,disabled:selection.type==='clip'&&main.length<2})}
      {deselect()}
    </>;}
    else if(effectItem&&selection.type==='camera'){const level=Math.round(Math.max(1.1,zoomPeak)*100);mode='zoom';body=<>
      {button('trash','Delete zoom',()=>onDelete?.('camera',effectItem.id),{destructive:true})}
      {range(level,110,280,'Zoom',(level/100).toFixed(1)+'×',value=>zoomLevel(value/100),{disabled:!zoomKeys.length,onPointerDown:()=>peekZoom(true),onPointerUp:()=>peekZoom(false),onPointerCancel:()=>peekZoom(false),onLostPointerCapture:()=>peekZoom(false),onBlur:()=>peekZoom(false)})}
      <output>{(level/100).toFixed(1)}×</output>
      {button('instant','Start zoomed in',toggleInstant,{pressed:instant,disabled:zoomKeys.length<2,className:'sequence-instant'})}
      {deselect()}
    </>;}
    else if(effectItem){const ring=effectItem.ring??'clear';mode='touch';body=<>
      {button('trash','Delete animation',()=>onDelete?.('gesture',effectItem.id),{destructive:true})}
      <span className="ios-segment sequence-strip-segment" role="radiogroup" aria-label={t('Ring colour')} data-value={ring} style={{'--segment':ring==='blue'?1:0}}>
        {[['clear','Clear'],['blue','Blue']].map(([value,label])=><button key={value} type="button" role="radio" aria-checked={ring===value} onClick={()=>{if(ring!==value)onPatch?.('gesture',effectItem.id,{ring:value});}}><i className="ring-swatch" data-ring={value} aria-hidden="true"/>{t(label)}</button>)}
      </span>
      {deselect()}
    </>;}
    else{mode='tools';body=<>
      <output className="sequence-strip-time">{videoTime(value)}<span> / {shortTime(duration)}</span></output>
      {[['tap','Add tap'],['hold','Add hold'],['swipe','Add swipe'],['zoom','Add zoom']].map(([kind,label])=><button key={kind} type="button" data-kind={kind} aria-label={t(label)} title={t(label)} disabled={!underPlayhead} onClick={()=>{setMenu(null);onAdd?.(kind);}}><VideoIcon name={kind}/></button>)}
      {(onCaptions||onAddMusic)&&<span className="sequence-strip-divider" aria-hidden="true"/>}
      {onCaptions&&<button type="button" className="sequence-add-captions" aria-label={t('Add caption')} title={t('Add caption')} onClick={()=>{setMenu(null);editNext.current=true;onCaptions('add',null,value);}}><VideoIcon name="captions"/></button>}
      {onAddMusic&&<button type="button" className="sequence-add-music" aria-label={t('Add music')} title={t('Add music')} onClick={()=>{setMenu(null);onAddMusic();}}><VideoIcon name="music"/></button>}
    </>;}
    return <div key={mode} className="sequence-strip" data-mode={mode} role="group" aria-label={t({tools:'Add at playhead',clip:'Clip actions',music:'Music actions',caption:'Caption actions',zoom:'Zoom',touch:'Touch'}[mode]??'Edit')}>{body}</div>;
  }
  const visibleWidth=duration*scale+viewport+44;
  const bounds=root.current?.getBoundingClientRect(),above=bounds?.top??0,below=typeof window==='undefined'?0:window.innerHeight-(bounds?.top??0)-48;
  const floatAbove=above>below,menuStyle={top:floatAbove?'auto':52,bottom:floatAbove?'calc(100% - 48px)':'auto',maxHeight:Math.max(88,Math.min(380,(floatAbove?above:below)-12))};
  return <section ref={root} className="video-timeline sequence-timeline" data-effects={editingEffects} data-layers={overlays.length?'true':undefined} data-music={music.length?'true':undefined} data-captions={captionList.length?'true':undefined} data-fx={onOpenEffect?'true':undefined} data-playing={playing} aria-label={t('Video timeline')} onKeyDown={event=>{if(event.key==='Escape'){if(menu||cluster){setMenu(null);setCluster(null);}else if(selection)onSelect?.(null);}}}>
    <div className="video-timeline-heading">
      <TimelineAction className="sequence-play" icon={playing?'pause':'play'} label={playing?'Pause video':'Play video'} onClick={onPlay}/>
      {strip()}
    </div>
    <div className="sequence-track-window">
      <div ref={scroll} className="sequence-scroll" onScroll={event=>{
        const position=event.currentTarget.scrollLeft;
        if(ignoreScroll.current!==null&&Math.abs(position-ignoreScroll.current)<1){ignoreScroll.current=null;return;}
        if(gesture.current||points.current.size>1)return;
        const time=clamp(position/scale,0,full);if(Math.abs(time-currentRef.current)>.008)seek(time);
      }} onPointerDownCapture={event=>{
        cancelAnimationFrame(glide.current);
        points.current.set(event.pointerId,{x:event.clientX,y:event.clientY,startX:event.clientX});
        if(points.current.size===2){clearTimeout(hold.current);gesture.current=null;setDraft(null);const [a,b]=[...points.current.values()];points.current.distance=distance(a,b);points.current.scale=scale;event.currentTarget.setPointerCapture(event.pointerId);event.stopPropagation();event.preventDefault();}
      }} onPointerMoveCapture={event=>{
        const point=points.current.get(event.pointerId);if(!point)return;point.x=event.clientX;point.y=event.clientY;
        if(points.current.size===2){event.preventDefault();event.stopPropagation();const [a,b]=[...points.current.values()];changeZoom(points.current.scale*distance(a,b)/Math.max(1,points.current.distance));}
      }} onPointerUpCapture={event=>points.current.delete(event.pointerId)} onPointerCancelCapture={event=>{points.current.delete(event.pointerId);clearTimeout(hold.current);}}>
        <div className="sequence-content" style={{width:visibleWidth,'--timeline-pad':pad+'px'}} onClick={event=>{if(!event.target.closest('button')&&selection)onSelect?.(null);}}>
          <div className="sequence-ruler" aria-hidden="true">{videoTicks(0,Math.max(duration,.1)).map(time=><span key={time} style={{left:pad+time*scale}}>{shortTime(time)}</span>)}</div>
          <div className="sequence-main sequence-row" role="group" aria-label={t('Main clips')}>
            {placements.map((item,index)=>clipBlock(item,index))}
          </div>
          <div className="sequence-secondary">
            {captionList.length>0&&<div className="sequence-row sequence-caption-row" role="group" aria-label={t('Captions')}><span className="sequence-lane-icon" aria-hidden="true"><VideoIcon name="captions"/></span><span className="sequence-lane-track" style={{width:duration*scale}}/>{captionList.map(captionBlock)}</div>}
            {music.length>0&&<div className="sequence-row sequence-music-row" role="group" aria-label={t('Music')}><span className="sequence-lane-icon" aria-hidden="true"><VideoIcon name="music"/></span><span className="sequence-lane-track" style={{width:duration*scale}}/>{!music.length&&<span className="sequence-lane-hint" aria-hidden="true">{t('Music')}</span>}{music.map(musicBlock)}</div>}
            {onOpenEffect&&effectLane()}
            {effectsLane()}
            {overlays.map((item,index)=><div key={item.id} className="sequence-row sequence-overlay-row" role="group" aria-label={t('Overlay')+' '+(index+1)}>{clipBlock(preview(item),index,'overlay')}</div>)}
          </div>
        </div>
      </div>
      <div className="sequence-playhead" aria-hidden="true"/>
    </div>
    <input className="sequence-seek" type="range" aria-label={t('Video position')} aria-valuetext={videoTime(value)} min={0} max={full} step="any" value={value} onChange={event=>onSeek?.(event.target.valueAsNumber)}/>
    {typeof menu==='object'&&menu&&<div className="sequence-menu sequence-clip-menu" style={{left:menu.x,top:menu.y}} role="group" aria-label={t('Clip actions')}>
      <TimelineAction icon="trash" label="Delete clip" destructive disabled={menu.type==='clip'&&main.length<2} onClick={()=>{onDelete?.(menu.type,menu.id);setMenu(null);}}/>
    </div>}
    {cluster&&<div className="sequence-cluster-menu" style={menuStyle} role="group" aria-label={t('Choose animation')}>{cluster.items.map(({item,from})=><button key={item.id} type="button" onClick={()=>select(cluster.type,item,from)}><VideoIcon name={cluster.type==='camera'?'zoom':item.gesture??'tap'}/><span>{t(kindTitle[cluster.type==='camera'?'camera':item.gesture??'tap'])}</span><time>{videoTime(from)}</time></button>)}</div>}
    <span className="visually-hidden" role="status">{announcement}</span>
  </section>;
}
