import React,{useEffect,useLayoutEffect,useRef} from 'react';
import {t} from './i18n.js';
import {hapticSelection} from './haptics.js';
import {motionEffects,effectOf,effectSeconds,hasMotion,MIN_EFFECT_SECONDS,MAX_EFFECT_SECONDS} from './motion-effects.js';
import './magic-tray.css';

// One outlined family: the same phone in every mark, plus a single stroke that shows the motion.
export const effectMarks={
  still:<><circle cx="12" cy="12" r="8.5"/><path d="m6 18 12-12"/></>,
  spin:<><rect className="effect-phone" x="8.5" y="5.5" width="7" height="13" rx="2"/><path d="M3.8 7.2a9.5 9.5 0 0 1 16.4 0"/><path d="m20.6 3.9-.4 3.3-3.3-.5"/></>,
  float:<><rect className="effect-phone" x="8.5" y="3.5" width="7" height="13" rx="2"/><path d="M9.5 20h5"/></>,
  sway:<><rect className="effect-phone" x="8.5" y="5.5" width="7" height="13" rx="2"/><path d="M5 9a5 5 0 0 0 0 6M19 9a5 5 0 0 1 0 6"/></>,
  push:<><rect className="effect-phone" x="8.5" y="5.5" width="7" height="13" rx="2"/><path d="M3.5 7.5v-4h4M16.5 3.5h4v4M20.5 16.5v4h-4M7.5 20.5h-4v-4"/></>,
  zoomout:<><rect className="effect-phone" x="8.5" y="5.5" width="7" height="13" rx="2"/><path d="M7.5 3.5v4h-4M16.5 3.5v4h4M16.5 20.5v-4h4M7.5 20.5v-4h-4"/></>,
  pulse:<><rect className="effect-phone" x="8.5" y="5.5" width="7" height="13" rx="2"/><path d="M3 12h2M19 12h2M4.6 6.6l1.6 1M17.8 16.4l1.6 1M19.4 6.6l-1.6 1M6.2 16.4l-1.6 1"/></>,
  orbit:<><rect className="effect-phone" x="8.5" y="5.5" width="7" height="13" rx="2"/><path d="M8.5 9.6C5 10.1 2.5 11 2.5 12c0 1.7 4.3 3 9.5 3s9.5-1.3 9.5-3c0-1-2.5-1.9-6-2.4"/><circle cx="19.2" cy="14.2" r="1.1" fill="currentColor" stroke="none"/></>,
  hover:<><rect className="effect-phone" x="8.5" y="3.5" width="7" height="13" rx="2"/><path d="M9.5 20.5h5M19.5 7.5v6m-1.5-4.5 1.5-1.5 1.5 1.5m-3 3 1.5 1.5 1.5-1.5"/></>,
  reveal:<><rect className="effect-phone" x="8.5" y="5.5" width="7" height="13" rx="2"/><path d="M19.5 2.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z"/></>,
  rise:<><rect className="effect-phone" x="8.5" y="2.5" width="7" height="13" rx="2"/><path d="M12 22v-3.5m-2 2 2-2 2 2"/></>,
  swing:<><path d="M12 2.5v3"/><rect className="effect-phone" x="8.5" y="5.5" width="7" height="12" rx="2" transform="rotate(12 12 5.5)"/><path d="M6.5 19.5a7 7 0 0 0 11 0"/></>,
  drift:<><rect className="effect-phone" x="8.5" y="3.5" width="7" height="13" rx="2"/><path d="M6 20h12m-10-2-2 2 2 2m8-4 2 2-2 2"/></>,
  bounce:<><rect className="effect-phone" x="8.5" y="2.5" width="7" height="13" rx="2"/><path d="M4.5 21h15M7 18.5l-1.2-1M17 18.5l1.2-1"/></>,
  turn360:<><rect className="effect-phone" x="8.5" y="5.5" width="7" height="13" rx="2"/><path d="M8.5 9.6C5 10.1 2.5 11 2.5 12c0 1.7 4.3 3 9.5 3s9.5-1.3 9.5-3c0-1-2.5-1.9-6-2.4"/><path d="m10.3 13.3 1.8 1.7-1.8 1.7"/></>,
  flip:<><rect className="effect-phone" x="8.5" y="5.5" width="7" height="13" rx="2"/><path d="M4.5 9a7.5 7.5 0 0 1 3-3.4M19.5 15a7.5 7.5 0 0 1-3 3.4"/><path d="m3.6 6.2.9 2.8 2.8-.7M20.4 17.8l-.9-2.8-2.8.7"/></>,
  tilt:<><path className="effect-phone" d="M8 6 16 3.5v17L8 18Z"/><path d="M5 21a9 2.5 0 0 0 14 0"/></>,
};

const lengths=[2,3,4,6,8,12,20];
const reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;

// Length as an iOS segmented row: one tap per value, disabled (but kept in place) for None.
export function EffectLength({settings,update,video=false,defaultSeconds=4,className='',onPick}){
  const on=hasMotion(settings),fallback=Math.max(MIN_EFFECT_SECONDS,Math.min(MAX_EFFECT_SECONDS,Math.round(defaultSeconds))),seconds=effectSeconds(settings)||fallback;
  const values=[...new Set([...lengths,seconds])].sort((a,b)=>a-b),label=t(video?'Repeats every':'Length');
  return <div className={'effect-lengths '+className} role="radiogroup" aria-label={label} aria-disabled={!on||undefined}>
    <span className="effect-lengths-caption" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 2.5h5"/></svg><span>{label}</span></span>
    <span className="effect-lengths-track">{values.map(value=><button key={value} type="button" role="radio" aria-checked={on&&value===seconds} aria-label={value+' '+t('seconds')} disabled={!on} onClick={()=>{if(value===seconds&&effectSeconds(settings))return;hapticSelection();update({motionSeconds:value});onPick?.();}}>{value}<small>{t('s')}</small></button>)}</span>
  </div>;
}

// The Magic button in the canvas's bottom-left corner. Tapping it grows the pill up and right into a
// frosted tray with every effect (None first) and the length; the canvas keeps playing the chosen
// effect underneath while the rest of the editor softens. Close with ×, Escape or a tap outside.
export default function MagicTray({open,onOpen,onClose,settings,update,video=false,pages=1,onMagic,onApplyAll,onPreview,defaultSeconds=4,disabled=false}){
  const root=useRef(null),pill=useRef(null),row=useRef(null),current=effectOf(settings),on=hasMotion(settings);
  useLayoutEffect(()=>{const node=pill.current,tray=root.current;if(!node||!tray)return;const size=()=>tray.style.setProperty('--pill',node.offsetWidth+'px');size();const observer=new ResizeObserver(size);observer.observe(node);return()=>observer.disconnect();},[]);
  useEffect(()=>{
    if(!open)return;
    const key=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();pill.current?.focus({preventScroll:true});onClose();}};
    const outside=event=>{if(!root.current?.contains(event.target)&&!event.target.closest?.('.magic-scrim'))onClose();};
    document.addEventListener('keydown',key,true);document.addEventListener('pointerdown',outside,true);
    const frame=requestAnimationFrame(()=>{const chosen=row.current?.querySelector('[aria-checked=true]');chosen?.scrollIntoView({inline:'center',block:'nearest',behavior:'auto'});chosen?.focus({preventScroll:true});});
    return()=>{cancelAnimationFrame(frame);document.removeEventListener('keydown',key,true);document.removeEventListener('pointerdown',outside,true);};
  },[open]);
  const choose=(id,target)=>{if(current===id)return;hapticSelection();target.scrollIntoView({inline:'nearest',block:'nearest',behavior:reduced()?'auto':'smooth'});update({motion:id==='still'?undefined:id});if(id!=='still')onPreview?.();};
  return <>
    {open&&<div className="magic-scrim" aria-hidden="true" onPointerDown={event=>{event.preventDefault();event.stopPropagation();onClose();}}/>}
    <div ref={root} className="magic-tray" data-open={open||undefined} role={open?'dialog':undefined} aria-label={open?t('Effects'):undefined}>
      <div className="magic-head">
        <button ref={pill} type="button" className="magic-pill" aria-expanded={open} aria-label={t(open?'Close effects':'Effects')} disabled={disabled} onClick={()=>{hapticSelection();if(open)onClose();else onOpen();}}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 20 11-11M13 4l.7 1.8L15.5 6.5l-1.8.7L13 9l-.7-1.8-1.8-.7 1.8-.7ZM19 10l.5 1.2 1.2.5-1.2.5L19 13.4l-.5-1.2-1.2-.5 1.2-.5ZM7.5 3.5l.4 1 1 .4-1 .4-.4 1-.4-1-1-.4 1-.4Z"/></svg>
          <span>{t('Magic')}</span>
        </button>
        <div className="magic-head-actions" inert={open?undefined:''}>
          <EffectLength className="magic-lengths" settings={settings} update={update} video={video} defaultSeconds={defaultSeconds} onPick={onPreview}/>
          {onMagic&&<button type="button" className="magic-icon-button" aria-label={t(pages>1?'Shuffle pages':'Surprise me')} title={t(pages>1?'Shuffle pages':'Surprise me')} onClick={()=>{hapticSelection();onMagic(effectSeconds(settings));}}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg></button>}
          {onApplyAll&&pages>1&&<button type="button" className="magic-icon-button" aria-label={t('Use on all pages')} title={t('Use on all pages')} disabled={!on} onClick={()=>{hapticSelection();onApplyAll(current,effectSeconds(settings));}}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="3" width="12" height="15" rx="2.5"/><path d="M5 7v11a3 3 0 0 0 3 3h8"/></svg></button>}
          <button type="button" className="magic-icon-button magic-close" aria-label={t('Close effects')} onClick={()=>{hapticSelection();pill.current?.focus({preventScroll:true});onClose();}}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button>
        </div>
      </div>
      <div className="magic-body" inert={open?undefined:''}>
        <div ref={row} className="magic-effects" role="radiogroup" aria-label={t('Effects')}>
          {motionEffects.map(({id,label},index)=><button key={id} type="button" role="radio" aria-checked={current===id} className={'magic-chip effect-'+id} style={{'--i':index}} onClick={event=>choose(id,event.currentTarget)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">{effectMarks[id]}</svg><span>{t(label)}</span>
          </button>)}
        </div>
      </div>
    </div>
  </>;
}
