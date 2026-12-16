import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {t} from './i18n.js';
import {loadMedia,mediaInfo,releaseMedia} from './media.js';
import {MIN_CAPTION} from './captions-model.js';
import {MIN_MUSIC,MUSIC_SPEEDS,musicEnd,musicLength,musicSpeed} from './music-model.js';
import {VideoIcon} from './video-icons.jsx';
import {clamp} from './showcase-model.js';
import {CLIP_SPEEDS,clipSpan,clipSpeed,effectDuration,effectTiming,toProjectTime,toSourceTime} from './timeline-model.js';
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
const minimum=.1;
const kindTitle={clip:'Clip',overlay:'Overlay',tap:'Tap',hold:'Hold',swipe:'Swipe',camera:'Zoom'};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export default function VideoTimeline({timeline={main:[],overlays:[],gestures:[],cameras:[]},objects=[],sources=[],current=0,duration=0,playing=false,selection,editingEffects=false,effect=null,onEffect,onOpenEffect,onPlay,onSeek,onSelect,onPatch,onSplit,onDelete,onAdd,onReorder,music=[],onAddMusic,onMusic,captions=null,captionJob=null,onCaptions,onAutoCaptions,onCancelCaptions}){
  const fitted=useRef(false),root=useRef(null),scroll=useRef(null),gesture=useRef(null),points=useRef(new Map()),hold=useRef(null),lastSeek=useRef(0),currentRef=useRef(current),ignoreScroll=useRef(null),dragMoved=useRef(false);
  currentRef.current=current;
  const [volumeOpen,setVolumeOpen]=useState(false),[speedOpen,setSpeedOpen]=useState(false),[captionPanel,setCaptionPanel]=useState(null),[scale,setScale]=useState(36),[viewport,setViewport]=useState(300),[menu,setMenu]=useState(null),[draft,setDraft]=useState(null),[cluster,setCluster]=useState(null),[announcement,setAnnouncement]=useState('');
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
  useEffect(()=>()=>{clearTimeout(hold.current);cancelAnimationFrame(lastSeek.current);},[]);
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
    gesture.current={pointer:event.pointerId,type,item:{...item},owner,action,x:event.clientX,scale,scrollPosition:scroll.current?.scrollLeft??0,patch:null,origin:currentRef.current};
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
    const g=gesture.current;if(!g||g.pointer!==event.pointerId)return;event.stopPropagation();const dx=event.clientX-g.x;
    if(Math.abs(dx)<4&&!g.moved)return;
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
      patch=g.action==='out'
        ?effectTiming(owner,item,g.type,{duration:effectDuration(item,g.type)+delta*clipSpeed(owner)})
        :effectTiming(owner,item,g.type,{time:toSourceTime(owner,snapTime(start+delta,event))});
    }
    g.patch=patch;setDraft({id:item.id,patch});
    g.preview=previewFrame(g,patch);seek(g.preview);
  }
  function finish(event,cancel=false){
    const g=gesture.current;if(!g||g.pointer!==event.pointerId)return;gesture.current=null;setDraft(null);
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
  function keyEdit(event,type,item,action){
    if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();if(type==='music'){onMusic?.('delete',item.id);return;}if(type==='caption'){onCaptions?.('delete',item.id);return;}onSelect?.(type,item.id);onDelete?.(type,item.id);return;}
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
    const lifted=typeof menu==='object'&&menu?.id===item.id;
    const bodyEvents={
      onPointerDown:event=>{
        if(event.button!==0)return;
        dragMoved.current=false;clearTimeout(hold.current);
        const target=event.currentTarget,{pointerId,clientX,clientY}=event;
        if(type==='overlay')start(event,type,item);
        else if(event.pointerType==='mouse')target.setPointerCapture(pointerId);
        hold.current=setTimeout(()=>{
          const point=points.current.get(pointerId);
          if(!point||distance(point,{x:clientX,y:clientY})>5||!target.isConnected)return;
          // Reordering only makes sense with several clips; otherwise a hold just offers Delete.
          if(type==='clip'&&main.length>1)start({button:0,pointerId,clientX,currentTarget:target,stopPropagation(){}},type,item,'reorder');
          openClipMenu(target,type,item);
          navigator.vibrate?.(8);
          dragMoved.current=true;
        },420);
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
    return <div key={item.id} className={'sequence-clip '+(type==='overlay'?'is-overlay':'')+(active?' selected':'')+(lifted?' is-lifted':'')+(draft?.id===item.id&&draft.translate!==undefined?' is-reordering':'')} data-clip-id={item.id} data-kind={type} style={{left:pad+item.start*scale,width:Math.max(4,pixels-2),translate:draft?.id===item.id&&draft.translate!==undefined?draft.translate+'px 0':undefined}}>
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
    return {item,from:toProjectTime(owner,start),originalFrom:toProjectTime(owner,Math.max(owner.in,raw.time)),
      length:(Math.min(owner.out,item.time+effectDuration(item,type))-start)/clipSpeed(owner)};
  }
  function effectBlock({item,from,length},type){
    const kind=type==='camera'?'zoom':item.gesture??'tap',active=editingEffects&&selected(type,item.id),dot=kind==='tap';
    const label=t(kindTitle[type==='camera'?'camera':kind])+' · '+videoTime(from);
    const pixels=dot?0:length*scale,moving=draft?.id===item.id;
    return <div key={item.id} className={'sequence-effect'+(active?' selected':'')+(dot?' is-dot':'')+(moving?' is-moving':'')} data-kind={kind} style={{left:pad+from*scale,width:pixels,'--effect-length':pixels+'px'}}>
      <button type="button" className="sequence-effect-body" aria-label={label} aria-pressed={active} title={label} {...events(type,item,'move')} onKeyDown={event=>keyEdit(event,type,item)} onClick={event=>{if(event.detail===0||!dragMoved.current)select(type,item,from);}}>
        <span className="sequence-effect-capsule"><VideoIcon name={kind}/></span>
      </button>
      {active&&!dot&&<button type="button" className="sequence-duration" aria-label={t('Adjust duration')+' · '+length.toFixed(1)+'s'} title={t('Adjust duration')} {...events(type,item,'out')} onKeyDown={event=>keyEdit(event,type,item,'out')}><span/></button>}
      {moving&&!dot&&<span className="sequence-effect-readout" aria-hidden="true">{length.toFixed(1)}s</span>}
    </div>;
  }
  function effects(items,type){
    const positions=items.map(item=>effectPosition(item,type)).filter(Boolean).sort((a,b)=>a.originalFrom-b.originalFrom),groups=[];
    const gap=editingEffects?28:10;
    for(const position of positions){
      const focus=selected(type,position.item.id),last=groups.at(-1);
      if(!focus&&last&&!last.focus&&(position.originalFrom-last.from)*scale<gap)last.items.push(position);
      else groups.push({focus,from:position.originalFrom,items:[position]});
    }
    return groups.map(group=>group.items.length===1?effectBlock(group.items[0],type):<button type="button" key={group.items[0].item.id} className="sequence-cluster" style={{left:pad+group.from*scale}} aria-label={group.items.length+' '+t(type==='camera'?'Camera animations':'Gestures')} onClick={()=>setCluster({type,items:group.items})}><span>{group.items.length}</span></button>);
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
      {fx?<div className={'sequence-fx'+(moving?' is-moving':'')} style={{left:pad+fx.from*scale,width:Math.max(2,(fx.to-fx.from)*scale)}}>
        <button type="button" className="sequence-fx-body" aria-label={fx.label+' · '+videoTime(fx.from)+' – '+videoTime(fx.to)} title={t('Drag to move, drag the ends to resize')} {...events('motion',fx,'move')} onKeyDown={event=>nudge(event,'move')} onClick={event=>{if(event.detail===0||!dragMoved.current)onOpenEffect();}}>
          <span className="sequence-fx-name">{fx.label}</span>{moving&&<span className="sequence-fx-time">{(fx.to-fx.from).toFixed(1)}s</span>}
        </button>
        {handle('in')}{handle('out')}
      </div>
      :<button type="button" className="sequence-fx-add" style={{left:pad}} onClick={()=>{setMenu(null);onOpenEffect();}}><i aria-hidden="true">+</i>{t('Effect')}</button>}
    </div>;
  }
  function musicBlock(raw){
    const item=preview(raw),active=selected('music',item.id),length=musicLength(item),name=(item.source?.name??t('Music')).replace(/\.[a-z0-9]+$/i,''),moving=draft?.id===item.id;
    return <div key={item.id} className={'sequence-music'+(active?' selected':'')+(moving?' is-moving':'')} style={{left:pad+item.start*scale,width:Math.max(4,length*scale-2)}}>
      <button type="button" className="sequence-music-body" aria-label={t('Music')+' · '+name+' · '+videoTime(item.start)} aria-pressed={active} title={name} {...events('music',item,'move')} onKeyDown={event=>keyEdit(event,'music',item)} onClick={event=>{if(event.detail===0||!dragMoved.current)select('music',item);}}>
        <VideoIcon name="music"/><span>{name}</span>{musicSpeed(item)!==1&&<b>{musicSpeed(item)}×</b>}
      </button>{active&&[trim('music',item,'in'),trim('music',item,'out')]}
    </div>;
  }
  function captionBlock(raw){
    const item=preview(raw),active=selected('caption',item.id),moving=draft?.id===item.id,label=item.text?.trim()||t('Empty caption');
    return <div key={item.id} className={'sequence-caption'+(active?' selected':'')+(moving?' is-moving':'')} data-side={item.side} style={{left:pad+item.start*scale,width:Math.max(4,(item.end-item.start)*scale-2)}}>
      <button type="button" className="sequence-caption-body" aria-label={t('Caption')+' · '+label+' · '+videoTime(item.start)} aria-pressed={active} title={label} {...events('caption',item,'move')} onKeyDown={event=>keyEdit(event,'caption',item)} onClick={event=>{if(event.detail===0||!dragMoved.current)select('caption',item,Math.min(item.start+.4,(item.start+item.end)/2));}}>
        <span>{label}</span>
      </button>{active&&[trim('caption',item,'in'),trim('caption',item,'out')]}
    </div>;
  }
  const visibleWidth=duration*scale+viewport+44;
  const bounds=root.current?.getBoundingClientRect(),above=bounds?.top??0,below=typeof window==='undefined'?0:window.innerHeight-(bounds?.top??0)-48;
  const floatAbove=above>below,menuStyle={top:floatAbove?'auto':52,bottom:floatAbove?'calc(100% - 48px)':'auto',maxHeight:Math.max(88,Math.min(380,(floatAbove?above:below)-12))};
  return <section ref={root} className="video-timeline sequence-timeline" data-effects={editingEffects} data-layers={overlays.length?'true':undefined} data-music={music.length?'true':undefined} data-captions={captionList.length?'true':undefined} data-fx={onOpenEffect?'true':undefined} data-playing={playing} aria-label={t('Video timeline')} onKeyDown={event=>{if(event.key==='Escape'){if(menu||cluster){setMenu(null);setCluster(null);}else if(selection)onSelect?.(null);}}}>
    <div className="video-timeline-heading">
      <TimelineAction className="sequence-play" icon={playing?'pause':'play'} label={playing?'Pause video':'Play video'} onClick={onPlay}/>
      <output>{videoTime(value)}<span> / {shortTime(duration)}</span></output>
      <div className="video-timeline-actions">
        {onCaptions&&<span className="sequence-menu-anchor"><TimelineAction className="sequence-add-captions" icon="captions" label="Captions" pressed={menu==='captions'} disabled={!!captionJob} onClick={()=>setMenu(menu==='captions'?null:'captions')}/></span>}
        {onAddMusic&&<TimelineAction className="sequence-add-music" icon="music" label="Add music" onClick={()=>{setMenu(null);onAddMusic();}}/>}
        <span className="sequence-menu-anchor"><TimelineAction icon="more" label="Timeline actions" pressed={menu==='selection'} onClick={()=>setMenu(menu==='selection'?null:'selection')}/></span>
      </div>
    </div>
    <div className="sequence-track-window">
      <div ref={scroll} className="sequence-scroll" onScroll={event=>{
        const position=event.currentTarget.scrollLeft;
        if(ignoreScroll.current!==null&&Math.abs(position-ignoreScroll.current)<1){ignoreScroll.current=null;return;}
        if(gesture.current||points.current.size>1)return;
        const time=clamp(position/scale,0,full);if(Math.abs(time-currentRef.current)>.008)seek(time);
      }} onPointerDownCapture={event=>{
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
            <div className="sequence-row sequence-gesture-row" role="group" aria-label={t('Gestures')}><span className="sequence-lane-icon" aria-hidden="true"><VideoIcon name="gestures"/></span><span className="sequence-lane-track" style={{width:duration*scale}}/>{!gestures.length&&<span className="sequence-lane-hint" aria-hidden="true">{t('Touches')}</span>}{effects(gestures,'gesture')}</div>
            <div className="sequence-row sequence-camera-row" role="group" aria-label={t('Camera animations')}><span className="sequence-lane-icon" aria-hidden="true"><VideoIcon name="zoom"/></span><span className="sequence-lane-track" style={{width:duration*scale}}/>{!cameras.length&&<span className="sequence-lane-hint" aria-hidden="true">{t('Zooms')}</span>}{effects(cameras,'camera')}</div>
            {overlays.map((item,index)=><div key={item.id} className="sequence-row sequence-overlay-row" role="group" aria-label={t('Overlay')+' '+(index+1)}>{clipBlock(preview(item),index,'overlay')}</div>)}
          </div>
        </div>
      </div>
      <div className="sequence-playhead" aria-hidden="true"/>
    </div>
    {/* A tapped clip swaps the add row for its actions, in the same place and height. */}
    {captionJob?<div className="sequence-job-row" role="status" aria-live="polite">
        <span className="sequence-job-bar" style={{'--progress':Math.round(captionJob.progress*100)+'%'}}/>
        <span className="sequence-job-label">{t(captionJob.stage==='loading'?'Preparing text reader…':'Reading the chat…')} {Math.round(captionJob.progress*100)}%</span>
        <button type="button" className="sequence-volume-done" onClick={onCancelCaptions}>{t('Cancel')}</button>
      </div>
    :captionItem?(captionPanel==='text'?<div className="sequence-caption-edit" role="group" aria-label={t('Edit caption')}>
        <input type="text" value={captionItem.text} autoFocus maxLength={280} enterKeyHint="done" aria-label={t('Caption text')} placeholder={t('Type a caption')} onChange={event=>onCaptions?.('patch',captionItem.id,{text:event.target.value})} onKeyDown={event=>{if(event.key==='Enter'||event.key==='Escape'){event.preventDefault();event.stopPropagation();setCaptionPanel(null);}}}/>
        <button type="button" className="sequence-volume-done" onClick={()=>setCaptionPanel(null)}>{t('Done')}</button>
      </div>
      :captionPanel==='look'?<div className="sequence-speed-row" role="radiogroup" aria-label={t('Caption look')}>
        {[['bubble','Bubble'],['subtitle','Subtitle'],['minimal','Minimal']].map(([style,label])=><button key={style} type="button" role="radio" aria-checked={captionStyle===style} onClick={()=>onCaptions?.('style',null,style)}>{t(label)}</button>)}
        <button type="button" className="sequence-volume-done" onClick={()=>setCaptionPanel(null)}>{t('Done')}</button>
      </div>
      :<div className="sequence-add-row sequence-clip-actions" role="group" aria-label={t('Caption actions')}>
        <button type="button" aria-label={t('Edit text')} title={t('Edit text')} onClick={()=>setCaptionPanel('text')}><VideoIcon name="edit"/></button>
        <button type="button" aria-label={t('Caption look')} title={t('Caption look')} onClick={()=>setCaptionPanel('look')}><VideoIcon name="text"/></button>
        <button type="button" aria-label={t(captionItem.side==='in'?'Received · switch to sent':'Sent · switch to received')} title={t('Switch side')} disabled={captionStyle!=='bubble'} onClick={()=>onCaptions?.('patch',captionItem.id,{side:captionItem.side==='in'?'out':'in'})}><VideoIcon name="swap"/></button>
        <button type="button" className="destructive" aria-label={t('Delete')} title={t('Delete')} onClick={()=>onCaptions?.('delete',captionItem.id)}><VideoIcon name="trash"/></button>
        <button type="button" className="sequence-clip-done" aria-label={t('Deselect clip')} title={t('Deselect clip')} onClick={()=>onSelect?.(null)}><VideoIcon name="check"/></button>
      </div>)
    :musicItem?(volumeOpen?<div className="sequence-volume-row" role="group" aria-label={t('Volume')}>
        <VideoIcon name={(musicItem.volume??1)>0?'volume':'mute'}/>
        <input type="range" min={0} max={100} step={1} value={Math.round((musicItem.volume??1)*100)} aria-label={t('Volume')} aria-valuetext={Math.round((musicItem.volume??1)*100)+'%'} style={{'--fill':Math.round((musicItem.volume??1)*100)+'%'}} onChange={event=>onMusic?.('patch',musicItem.id,{volume:event.target.valueAsNumber/100})}/>
        <button type="button" className="sequence-fade" aria-pressed={musicItem.fade!==false} title={t('Fade out at the end')} onClick={()=>onMusic?.('patch',musicItem.id,{fade:musicItem.fade===false})}>{t('Fade')}</button>
        <button type="button" className="sequence-volume-done" onClick={()=>setVolumeOpen(false)}>{t('Done')}</button>
      </div>
      :speedOpen?<div className="sequence-speed-row" role="radiogroup" aria-label={t('Speed')}>
        {MUSIC_SPEEDS.map(speed=><button key={speed} type="button" role="radio" aria-checked={musicSpeed(musicItem)===speed} onClick={()=>onMusic?.('speed',musicItem.id,speed)}>{speed}×</button>)}
        <button type="button" className="sequence-volume-done" onClick={()=>setSpeedOpen(false)}>{t('Done')}</button>
      </div>
      :<div className="sequence-add-row sequence-clip-actions sequence-music-actions" role="group" aria-label={t('Music actions')}>
        <button type="button" aria-label={t('Split')} title={t('Split')} disabled={!canSplitMusic} onClick={()=>onMusic?.('split',musicItem.id,value)}><VideoIcon name="split"/></button>
        <button type="button" aria-label={t('Duplicate')} title={t('Duplicate')} onClick={()=>onMusic?.('duplicate',musicItem.id)}><VideoIcon name="copy"/></button>
        <button type="button" aria-label={t('Volume')} title={t('Volume')} onClick={()=>setVolumeOpen(true)}><VideoIcon name={(musicItem.volume??1)>0?'volume':'mute'}/></button>
        <button type="button" aria-label={t('Speed')+' · '+musicSpeed(musicItem)+'×'} title={t('Speed')} onClick={()=>setSpeedOpen(true)}><span className="sequence-speed-value">{musicSpeed(musicItem)}×</span></button>
        <button type="button" className="destructive" aria-label={t('Delete')} title={t('Delete')} onClick={()=>onMusic?.('delete',musicItem.id)}><VideoIcon name="trash"/></button>
        <button type="button" className="sequence-clip-done" aria-label={t('Deselect clip')} title={t('Deselect clip')} onClick={()=>onSelect?.(null)}><VideoIcon name="check"/></button>
      </div>)
    :clipSelected&&speedOpen&&canVolume?<div className="sequence-speed-row" role="radiogroup" aria-label={t('Speed')}>
        {CLIP_SPEEDS.map(speed=><button key={speed} type="button" role="radio" aria-checked={clipSpeed(selectionItem)===speed} onClick={()=>onPatch?.(selection.type,selection.id,{speed})}>{speed}×</button>)}
        <button type="button" className="sequence-volume-done" onClick={()=>setSpeedOpen(false)}>{t('Done')}</button>
      </div>
    :clipSelected?(volumeOpen&&canVolume?<div className="sequence-volume-row" role="group" aria-label={t('Volume')}>
        <VideoIcon name={volume>0?'volume':'mute'}/>
        <input type="range" min={0} max={100} step={1} value={Math.round(volume*100)} aria-label={t('Volume')} aria-valuetext={Math.round(volume*100)+'%'} style={{'--fill':Math.round(volume*100)+'%'}} onChange={event=>onPatch?.(selection.type,selection.id,{volume:event.target.valueAsNumber/100})}/>
        <output>{Math.round(volume*100)}%</output>
        <button type="button" className="sequence-volume-done" onClick={()=>setVolumeOpen(false)}>{t('Done')}</button>
      </div>
      :<div className="sequence-add-row sequence-clip-actions" role="group" aria-label={t('Clip actions')}>
        <button type="button" aria-label={t('Split')} title={t('Split')} disabled={!canSplit} onClick={()=>{setMenu(null);onSplit?.();}}><VideoIcon name="split"/></button>
        <button type="button" aria-label={t('Volume')} title={t('Volume')} disabled={!canVolume} onClick={()=>{setMenu(null);setVolumeOpen(true);}}><VideoIcon name={volume>0?'volume':'mute'}/></button>
        <button type="button" disabled={!canVolume} aria-label={t('Speed')+' · '+clipSpeed(selectionItem)+'×'} title={t('Speed')} onClick={()=>{setMenu(null);setSpeedOpen(true);}}><span className="sequence-speed-value">{clipSpeed(selectionItem)}×</span></button>
        <button type="button" className="destructive" aria-label={t('Delete')} title={t('Delete')} disabled={selection.type==='clip'&&main.length<2} onClick={()=>{setMenu(null);onDelete?.(selection.type,selection.id);}}><VideoIcon name="trash"/></button>
        <button type="button" className="sequence-clip-done" aria-label={t('Deselect clip')} title={t('Deselect clip')} onClick={()=>onSelect?.(null)}><VideoIcon name="check"/></button>
      </div>)
    :<div className="sequence-add-row sequence-add-touch" role="group" aria-label={t('Add at playhead')}>
      {[['tap','Tap'],['hold','Hold'],['swipe','Swipe'],['zoom','Zoom']].map(([kind,label])=><button key={kind} type="button" data-kind={kind} disabled={!underPlayhead} onClick={()=>{setMenu(null);onAdd?.(kind);}}><VideoIcon name={kind}/><span>{t(label)}</span></button>)}
    </div>}
    <input className="sequence-seek" type="range" aria-label={t('Video position')} aria-valuetext={videoTime(value)} min={0} max={full} step="any" value={value} onChange={event=>onSeek?.(event.target.valueAsNumber)}/>
    {typeof menu==='object'&&menu&&<div className="sequence-menu sequence-clip-menu" style={{left:menu.x,top:menu.y}} role="group" aria-label={t('Clip actions')}>
      <TimelineAction icon="trash" label="Delete clip" destructive disabled={menu.type==='clip'&&main.length<2} onClick={()=>{onDelete?.(menu.type,menu.id);setMenu(null);}}/>
    </div>}
    {menu==='captions'&&<div className="sequence-menu sequence-caption-menu" style={menuStyle} role="group" aria-label={t('Captions')}>
      <button type="button" onClick={()=>{setMenu(null);onAutoCaptions?.();}}><VideoIcon name="sparkles"/><span>{t(captionList.length?'Read the chat again':'Captions from the chat')}<small>{t('Reads new messages as they appear')}</small></span></button>
      <button type="button" onClick={()=>{setMenu(null);editNext.current=true;onCaptions?.('add',null,value);}}><VideoIcon name="caption-add"/><span>{t('Add caption here')}</span></button>
    </div>}
    {menu==='selection'&&<div className="sequence-menu" style={menuStyle} role="group" aria-label={t('Timeline actions')}>
      <div className="sequence-menu-pair">
        <button type="button" aria-label={t('Zoom out timeline')} title={t('Zoom out timeline')} disabled={scale<=12} onClick={()=>changeZoom(scale/1.5)}><VideoIcon name="zoom-out"/></button>
        <button type="button" aria-label={t('Zoom in timeline')} title={t('Zoom in timeline')} disabled={scale>=240} onClick={()=>changeZoom(scale*1.5)}><VideoIcon name="zoom-in"/></button>
        <button type="button" aria-label={t('Move earlier')} title={t('Move earlier')} disabled={selectedIndex<=0} onClick={()=>{onReorder?.(selection.id,selectedIndex-1);setMenu(null);}}><VideoIcon name="left"/></button>
        <button type="button" aria-label={t('Move later')} title={t('Move later')} disabled={selectedIndex<0||selectedIndex>=main.length-1} onClick={()=>{onReorder?.(selection.id,selectedIndex+1);setMenu(null);}}><VideoIcon name="right"/></button>
      </div>
      <button type="button" className="destructive" disabled={!selectionItem||(selection?.type==='clip'&&main.length<2)} onClick={()=>{onDelete?.(selection?.type,selection?.id);setMenu(null);}}><VideoIcon name="trash"/>{t('Delete')}</button>
    </div>}
    {cluster&&<div className="sequence-cluster-menu" style={menuStyle} role="group" aria-label={t('Choose animation')}>{cluster.items.map(({item,from})=><button key={item.id} type="button" onClick={()=>select(cluster.type,item,from)}><VideoIcon name={cluster.type==='camera'?'zoom':item.gesture??'tap'}/><span>{t(kindTitle[cluster.type==='camera'?'camera':item.gesture??'tap'])}</span><time>{videoTime(from)}</time></button>)}</div>}
    <span className="visually-hidden" role="status">{announcement}</span>
  </section>;
}
