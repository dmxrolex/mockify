import React,{useEffect,useLayoutEffect,useRef} from 'react';
import {t} from './i18n.js';
import {hapticSelection} from './haptics.js';
import {motionEffects,effectOf,effectSeconds,hasMotion,MIN_EFFECT_SECONDS,MAX_EFFECT_SECONDS} from './motion-effects.js';
import './magic-tray.css';

// Outlined marks for each effect.
export const effectMarks={
  still:<><circle cx="12" cy="12" r="8.5"/><path d="m6 18 12-12"/></>,
  spin:<><rect className="effect-phone" x="9" y="6" width="6" height="12" rx="1.8" transform="rotate(-18 12 12)"/><path d="M20.2 9.5A8.8 8.8 0 0 0 5.6 6"/><path d="m20.6 5.6-.3 4-3.9-.6"/><path d="M3.8 14.5A8.8 8.8 0 0 0 18.4 18" opacity=".45"/></>,
  float:<><rect className="effect-phone" x="9" y="3" width="6" height="12" rx="1.8"/><ellipse cx="12" cy="20" rx="4.5" ry="1.2" opacity=".5"/><path d="M5 8v4m14-6v4" opacity=".45"/></>,
  sway:<><path className="effect-phone" d="M9 6.5 15 5v14l-6-1.5Z"/><path d="M5 9.5c-1.4 1.6-1.4 3.4 0 5M19 9.5c1.4 1.6 1.4 3.4 0 5"/><path d="m3.6 13.2 1.4 1.3 1.3-1.4M20.4 10.8 19 9.5l-1.3 1.4" opacity=".6"/></>,
  push:<><rect className="effect-phone" x="9.5" y="7.5" width="5" height="9" rx="1.5"/><path d="M4 8V5a1 1 0 0 1 1-1h3m8 0h3a1 1 0 0 1 1 1v3m0 8v3a1 1 0 0 1-1 1h-3m-8 0H5a1 1 0 0 1-1-1v-3"/></>,
  zoomout:<><rect className="effect-phone" x="9.5" y="7.5" width="5" height="9" rx="1.5"/><path d="M3.5 7.5h4v-4M20.5 7.5h-4v-4M3.5 16.5h4v4M20.5 16.5h-4v4"/></>,
  pulse:<><rect className="effect-phone" x="9.5" y="7" width="5" height="10" rx="1.5"/><rect x="6.5" y="4" width="11" height="16" rx="3" opacity=".55"/><rect x="3.5" y="1.5" width="17" height="21" rx="4.5" opacity=".25"/></>,
  orbit:<><path className="effect-phone" d="M10 7 14.5 6v12l-4.5-1Z"/><ellipse cx="12" cy="12" rx="9.5" ry="3.6" opacity=".55"/><path d="m19.6 9.2 1.9 2.3-2.8.8"/></>,
  hover:<><path className="effect-phone" d="M9.5 4.5 15 3.5v11l-5.5-1Z"/><ellipse cx="12" cy="20" rx="4.5" ry="1.2" opacity=".5"/><path d="M5.5 9.5c-.9 1-.9 2.2 0 3.2M18.5 7.5c.9 1 .9 2.2 0 3.2" opacity=".55"/></>,
  reveal:<><path className="effect-phone" d="M10.5 6.5 15.5 5v14l-5-1.5Z"/><path d="M5.5 9H2.5M6 13H3M5.5 17H2.5" opacity=".55"/><path d="m19.5 3.5.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6Z"/></>,
  rise:<><rect className="effect-phone" x="9" y="3" width="6" height="11" rx="1.8"/><path d="M12 21.5v-4.5m-2.5 2 2.5-2.5 2.5 2.5" opacity=".7"/></>,
  swing:<><rect className="effect-phone" x="9" y="7" width="6" height="12" rx="1.8" transform="rotate(12 12 7)"/><path d="M12 2.5V7M5 8.5a8 8 0 0 0 14 0" opacity=".55"/></>,
  drift:<><rect className="effect-phone" x="9" y="6" width="6" height="12" rx="1.8"/><path d="M2.5 12h3.5m-1.6-1.8L2.5 12l1.9 1.8M21.5 12H18m1.6-1.8 1.9 1.8-1.9 1.8" opacity=".7"/></>,
  // 3D: the phone turns on its own axis (360°), turns round to its back (Flip), or tilts in depth.
  turn360:<><rect className="effect-phone" x="9" y="5" width="6" height="14" rx="1.8"/><path d="M17.5 9.4c2.5.6 4 1.6 4 2.6 0 1.9-4.3 3.5-9.5 3.5S2.5 13.9 2.5 12c0-1 1.5-2 4-2.6"/><path d="m10.4 13.6 1.6 1.9-1.8 1.6"/></>,
  flip:<><rect className="effect-phone" x="9" y="5" width="6" height="14" rx="1.8"/><circle className="effect-phone" cx="11.3" cy="7.6" r=".9"/><path d="M4.5 9a7.5 7.5 0 0 1 3-3.4M19.5 15a7.5 7.5 0 0 1-3 3.4"/><path d="m3.6 6.2.9 2.8 2.8-.7M20.4 17.8l-.9-2.8-2.8.7"/></>,
  tilt:<><path className="effect-phone" d="m8 6.5 7-2.5 1 13-7 2.5Z"/><path d="M12 2v2M12.5 20v2M3 12h2.5m13 0H21" opacity=".55"/></>,
  bounce:<><rect className="effect-phone" x="9" y="3" width="6" height="11" rx="1.8"/><path d="M5 20.5h14" opacity=".55"/><path d="M3.5 17c1-3 2.5-3 3.5 0M17 17c1-3 2.5-3 3.5 0" opacity=".55"/></>,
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
