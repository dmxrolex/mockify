import React,{useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Picker} from './editor-controls.jsx';
import {t} from './i18n.js';
import {glyph} from './icons.js';
import * as Lucide from 'lucide';
export function SelectionIcon({name}){
  const shapes={
    pattern:glyph(Lucide.LayoutGrid),
    duplicate:glyph(Lucide.Copy),
    more:glyph(Lucide.Ellipsis),
    lock:glyph(Lucide.Lock),
    unlock:glyph(Lucide.LockOpen),
    front:glyph(Lucide.BringToFront),
    back:glyph(Lucide.SendToBack),
    crop:glyph(Lucide.Crop),
    popout:glyph(Lucide.PictureInPicture2),
    frame:glyph(Lucide.Smartphone),
    frameoff:<><path d="M6 7V5a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v8m0 4v2a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-8M10 5h4M3 3l18 18"/></>,
    flip:glyph(Lucide.FlipHorizontal2),
    trash:glyph(Lucide.Trash2),
    corners:glyph(Lucide.SquareRoundCorner),
    shadow:<><rect x="3" y="3" width="13" height="13" rx="3"/><path d="M19 8.5V17a2 2 0 0 1-2 2H8.5" opacity=".55"/><path d="M21.5 11v7a3.5 3.5 0 0 1-3.5 3.5h-7" opacity=".3"/></>,
    cutout:glyph(Lucide.Scissors),
    restore:glyph(Lucide.RotateCcw),
    fill:glyph(Lucide.Expand),
    replace:glyph(Lucide.Replace),
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{shapes[name]??shapes.more}</svg>;
}
// Floating actions for the selected object, placed like Canva's: in the stage around the canvas,
// above the object when there is room, otherwise below it, and pinned to the stage's top edge
// only when the object fills the stage. Never over the middle of the object.
// `target` is {host, top, bottom, cx}: the object's extent in `host`'s coordinates.
const GAP=20,BAR=46,EDGE=6;
export function placeToolbar({host,top,bottom,cx},width,{avoid=[]}={}){
  const stage=host.closest('.artboard')??host.parentElement,stageRect=stage.getBoundingClientRect(),hostRect=host.getBoundingClientRect();
  const dy=hostRect.top-stageRect.top,dx=hostRect.left-stageRect.left,half=width/2;
  // The canvas's own buttons (+ and Magic) are never covered.
  const blocks=[...avoid,...[...stage.querySelectorAll('.add-dial,.magic-pill')].map(node=>node.getBoundingClientRect())].map(r=>({left:r.left-stageRect.left,right:r.right-stageRect.left,top:r.top-stageRect.top,bottom:r.bottom-stageRect.top}));
  let x=Math.max(EDGE+half,Math.min(stageRect.width-EDGE-half,cx+dx));
  const hits=(x,y)=>blocks.filter(r=>x+half>r.left&&x-half<r.right&&y+BAR>r.top&&y<r.bottom);
  const fits=y=>y>=EDGE&&y+BAR<=stageRect.height-EDGE&&!hits(x,y).length;
  const above=top+dy-GAP-BAR,below=bottom+dy+GAP,lower=bottom+dy+GAP+40;
  const y=[above,below,lower].find(fits)??Math.max(EDGE,Math.min(above,stageRect.height-EDGE-BAR));
  // No free row: slide sideways off whatever it would cover, when there is room.
  for(const r of hits(x,y)){const left=r.left-EDGE-half,right=r.right+EDGE+half;if(left>=EDGE+half)x=Math.min(x,left);else if(right<=stageRect.width-EDGE-half)x=Math.max(x,right);}
  return {stage,left:x,top:y};
}
export default function SelectionToolbar({children,style,label,items=[],locked=false,onLock,target}){
  const anchor=useRef(null),bar=useRef(null),[open,setOpen]=useState(false),[place,setPlace]=useState(null);
  const key=target?[target.top,target.bottom,target.cx].map(Math.round).join(','):'';
  useLayoutEffect(()=>{
    if(!target?.host?.isConnected)return;
    const avoid=[...(target.host.closest('.preview')?.querySelectorAll('.add-media,.image-transform-control.is-rotate,.text-other-handle')??[])].map(element=>element.getBoundingClientRect());
    setPlace(placeToolbar(target,bar.current?.offsetWidth||200,{avoid}));
  },[key,target?.host]);
  const toolbar=<div ref={bar} className="text-floating-toolbar" role="toolbar" aria-label={t(label)} style={target?(place?{left:place.left,top:place.top}:{visibility:'hidden'}):style} onPointerDown={e=>{e.stopPropagation();e.preventDefault();}}>
    {onLock&&<button type="button" className="selection-lock" aria-label={t(locked?'Unlock':'Lock')} aria-pressed={locked} onClick={onLock}><SelectionIcon name={locked?'lock':'unlock'}/></button>}{children}<button ref={anchor} type="button" aria-label={t('More actions')} aria-haspopup="menu" aria-expanded={open} onKeyDown={event=>{if(event.key==='ArrowDown'){event.preventDefault();setOpen(true);}}} onClick={()=>{if(!open)for(const item of items)item.preload?.();setOpen(!open);}}><SelectionIcon name="more"/></button>
  </div>;
  return <>{target&&place?.stage?createPortal(toolbar,place.stage):toolbar}
  {open&&<Picker menu anchor={anchor} placement="above" label={t('More actions')} className="selection-more-menu action-menu" onClose={()=>setOpen(false)}>{items.map(item=><button key={item.label} type="button" disabled={item.disabled} onClick={()=>{anchor.current?.focus({preventScroll:true});setOpen(false);item.action();}}><SelectionIcon name={item.icon}/><span>{t(item.label)}</span>{item.premium&&<em className="menu-premium">{t('Premium')}</em>}</button>)}</Picker>}</>;
}
