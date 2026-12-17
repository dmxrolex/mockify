import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {mediaMapping} from './render.js';
import {t} from './i18n.js';
import {PanelHeader} from './tune-panel.jsx';
import {hapticSelection} from './haptics.js';
import {clampBox,cropBox,lumaOf,snapBox,popSizes,MIN_SIDE} from './popout-model.js';
import './popout-editor.css';

const unit=v=>Math.max(0,Math.min(1,v));

// The box is drawn straight on the screenshot, through the same mapping the renderer uses,
// so it follows tilted and 3D phones. A drag draws, a tap picks the row under the finger,
// and both snap to the nearest card edges; the box can then be moved or resized by its corners.
export function PopOutCanvas({settings,source,session,setSession}){
  const root=useRef(null),gesture=useRef(null),frame=useRef(0),[bounds,setBounds]=useState({width:0,height:0}),[live,setLive]=useState(null);
  const sources=Array.isArray(source)?source:[source],index=Math.max(0,settings.pageObjects?.findIndex(item=>item.id===session.id)??0);
  const object=settings.pageObjects?.[index],media=sources[object?.index??index];
  const limit=object?.pose.device==='flat'?cropBox(object.pose.imageCrop):{x:0,y:0,w:1,h:1};
  const mapping=media?mediaMapping(settings,media,bounds.width,bounds.height,index):null;
  const luma=useMemo(()=>{try{return media?.element?lumaOf(media.element,media.width,media.height):null;}catch{return null;}},[media?.element]);
  useLayoutEffect(()=>{const node=root.current,observer=new ResizeObserver(()=>setBounds({width:node.clientWidth,height:node.clientHeight}));observer.observe(node);return()=>observer.disconnect();},[]);
  useEffect(()=>()=>cancelAnimationFrame(frame.current),[]);
  if(!media||!mapping)return <div className="popout-canvas" ref={root}/>;
  const point=event=>{const b=root.current.getBoundingClientRect();return mapping.from({x:(event.clientX-b.left)/b.width*bounds.width,y:(event.clientY-b.top)/b.height*bounds.height});};
  const inside=p=>p.x>=limit.x&&p.x<=limit.x+limit.w&&p.y>=limit.y&&p.y<=limit.y+limit.h;
  const box=live??session.box;
  function begin(event,type,corner){
    if(event.button!==0)return;event.stopPropagation();event.preventDefault();
    const p=point(event);
    if(type==='draw'&&!inside(p)){if(session.box)setSession(s=>({...s,box:null}));return;}
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current={pointer:event.pointerId,type,corner,start:{x:unit(p.x),y:unit(p.y)},original:session.box,item:session.box,moved:false};
  }
  function move(event){
    const g=gesture.current;if(!g||g.pointer!==event.pointerId)return;event.stopPropagation();
    const p={x:unit(point(event).x),y:unit(point(event).y)},a=g.original;
    if(Math.hypot(p.x-g.start.x,p.y-g.start.y)>.006)g.moved=true;
    if(!g.moved)return;
    if(g.type==='draw')g.item={x:Math.min(g.start.x,p.x),y:Math.min(g.start.y,p.y),w:Math.abs(p.x-g.start.x),h:Math.abs(p.y-g.start.y)};
    else if(g.type==='move')g.item=clampBox({...a,x:a.x+p.x-g.start.x,y:a.y+p.y-g.start.y},limit);
    else{const anchor={x:g.corner.includes('w')?a.x+a.w:a.x,y:g.corner.includes('n')?a.y+a.h:a.y};g.item=clampBox({x:Math.min(anchor.x,p.x),y:Math.min(anchor.y,p.y),w:Math.max(MIN_SIDE,Math.abs(p.x-anchor.x)),h:Math.max(MIN_SIDE,Math.abs(p.y-anchor.y))},limit);}
    if(!frame.current)frame.current=requestAnimationFrame(()=>{frame.current=0;setLive(gesture.current?.item?{...gesture.current.item}:null);});
  }
  function finish(event,cancel=false){
    const g=gesture.current;if(!g||g.pointer!==event.pointerId)return;
    gesture.current=null;cancelAnimationFrame(frame.current);frame.current=0;setLive(null);if(cancel)return;
    let next=g.item;
    if(g.type==='draw'){
      // A tap picks a full-width strip around the finger; a drag keeps the drawn box. Both snap.
      const rough=g.moved&&g.item.w>.01&&g.item.h>.01?g.item:{x:limit.x+limit.w*.04,y:g.start.y-.05,w:limit.w*.92,h:.1};
      next=clampBox(snapBox(luma,clampBox(rough,limit)),limit);
    }
    if(next){hapticSelection();setSession(s=>({...s,box:next}));}
  }
  const handlers=(type,corner)=>({onPointerDown:e=>begin(e,type,corner),onPointerMove:move,onPointerUp:e=>finish(e),onPointerCancel:e=>finish(e,true),onLostPointerCapture:e=>finish(e,true)});
  const corners=b=>[{x:b.x,y:b.y},{x:b.x+b.w,y:b.y},{x:b.x+b.w,y:b.y+b.h},{x:b.x,y:b.y+b.h}].map(p=>mapping.to(p));
  const outline=corners(limit),shape=box?corners(box):null,path=points=>'M'+points.map(p=>p.x+' '+p.y).join('L')+'Z';
  const nudge=event=>{if(!session.box||!event.key.startsWith('Arrow'))return;event.preventDefault();const step=event.shiftKey?.03:.005,dx=event.key==='ArrowRight'?step:event.key==='ArrowLeft'?-step:0,dy=event.key==='ArrowDown'?step:event.key==='ArrowUp'?-step:0;setSession(s=>({...s,box:clampBox({...s.box,x:s.box.x+dx,y:s.box.y+dy},limit)}));};
  return <div className="popout-canvas" ref={root}>
    <svg className="popout-surface" viewBox={`0 0 ${bounds.width||1} ${bounds.height||1}`} aria-label={t('Draw the part to pop out')} {...handlers('draw')}>
      <path className="popout-dim" fillRule="evenodd" d={'M0 0H'+bounds.width+'V'+bounds.height+'H0Z'+path(shape??outline)}/>
      {!shape&&<path className="popout-outline" d={path(outline)}/>}
      {shape&&<path className="popout-box" d={path(shape)} {...handlers('move')}/>}
    </svg>
    {shape&&<>{shape.map((p,i)=><button key={i} type="button" className="popout-corner" style={{left:p.x,top:p.y}} aria-label={t('Resize area')} {...handlers('resize',['nw','ne','se','sw'][i])}><i/></button>)}
      <button type="button" className="popout-focus" style={{left:(shape[0].x+shape[2].x)/2,top:(shape[0].y+shape[2].y)/2}} aria-label={t('Selected area. Arrow keys move it.')} onKeyDown={nudge}/></>}
    {!shape&&<p className="popout-hint" role="status">{t('Drag over a card, banner or button')}</p>}
  </div>;
}

export function PopOutInspector({session,setSession,onPop,onCancel,disabled}){
  const size=popSizes.findIndex(([key])=>key===session.size);
  return <section className="tune-panel popout-panel" aria-label={t('Pop out')} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();onCancel();}}}>
    <PanelHeader title="Pop out" onBack={onCancel} backLabel="Cancel pop out"/>
    <div className="ios-segment popout-size" role="radiogroup" aria-label={t('Card size')} style={{'--segment':Math.max(0,size),'--count':popSizes.length}}>
      {popSizes.map(([key,label])=><button key={key} type="button" role="radio" aria-checked={session.size===key} onClick={()=>{if(session.size!==key){hapticSelection();setSession(s=>({...s,size:key}));}}}>{t(label)}</button>)}
    </div>
    <div className="popout-actions">
      <button type="button" className="popout-clear" disabled={!session.box} onClick={()=>setSession(s=>({...s,box:null}))}>{t('Redraw')}</button>
      <button type="button" className="popout-go" disabled={!session.box||disabled} onClick={onPop}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 10V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/><rect x="2" y="13" width="10" height="7" rx="2"/></svg>{t('Pop out')}</button>
    </div>
  </section>;
}
