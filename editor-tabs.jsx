import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { t } from './i18n.js';
import { builtInLooks, lookPreview, sameLook } from './looks.js';
import { LookThumb, useLookPress } from './looks-ui.jsx';
import { hapticSelection, hapticImpact } from './haptics.js';
import { dismissBackdrop } from './dialog-dismiss.js';
import { PanelHeader } from './tune-panel.jsx';
import { jellyPress } from './ui-motion.js';
import './editor-tabs.css';
import {glyph as lucideGlyph} from './icons.js';
import * as Lucide from 'lucide';

const glyph={
  plus:lucideGlyph(Lucide.Plus),
  check:lucideGlyph(Lucide.Check),
  close:lucideGlyph(Lucide.X),
  back:lucideGlyph(Lucide.ChevronLeft),
};
const Glyph=({name})=><svg viewBox="0 0 24 24" aria-hidden="true">{glyph[name]}</svg>;

function LookFace({look}){
  const p=lookPreview(look);
  return <span className="look-face" style={{'--look-bg':p.background,'--look-finish':p.finish}} data-long={p.long||undefined}><i/></span>;
}

// Your Looks first (whole saved designs: tap to use on this page, long-press for more), then the
// quick styles that only recolour the background and phones.
export function LooksRow({settings,onApply,onSave,templates=[],onUseTemplate,onManageTemplate,currentTemplate}){
  const press=useLookPress(look=>onUseTemplate?.(look),look=>onManageTemplate?.(look));
  const styleId=builtInLooks.find(look=>sameLook(look,settings))?.id;
  return <div className="looks-row" role="group" aria-label={t('Looks')}>
    <button type="button" className="look-tile look-save" onClick={()=>onSave?.()}><span className="look-face"><Glyph name="plus"/></span><small>{t('Save look')}</small></button>
    {templates.map(look=><div key={look.id} className="look-cell"><button type="button" className="look-tile is-template" aria-pressed={look.id===currentTemplate} aria-label={look.name} {...press(look)}><span className="look-face look-face-template"><LookThumb look={look}/></span><small>{look.name}</small></button></div>)}
    {templates.length>0&&<span className="looks-divider" aria-hidden="true"/>}
    {builtInLooks.map(look=><div key={look.id} className="look-cell">
      <button type="button" className="look-tile" aria-pressed={look.id===styleId&&!currentTemplate} onClick={()=>{hapticSelection();onApply(look);}}><LookFace look={look}/><small>{t(look.name)}</small></button>
    </div>)}
  </div>;
}

// The bottom tab bar: few, stable entries. `context` marks the tab for what was last tapped.
// `active` marks the open tool, for the desktop rail where the tools stay visible beside the panel.
export function ToolTabs({tabs,context,onOpen,active,className=''}){
  return <div className={'toolstrip tool-tabs '+className} role="toolbar" aria-label={t('Editor tools')}>
    {tabs.map(tab=><button key={tab.key} data-tool={tab.key} type="button" disabled={tab.disabled} data-context={context===tab.key||undefined} aria-pressed={active===undefined?undefined:active===tab.key} title={active===undefined?undefined:t(tab.label)} onClick={()=>{hapticSelection();onOpen(tab.key);}}>
      <span>{tab.icon}</span>{t(tab.label)}
    </button>)}
  </div>;
}

// A tab's panel: back, then chips for the tools it merges, then that tool's controls.
export function GroupPanel({label,chips,active,onChip,onBack,children}){
  const row=useRef(null);
  // Keep the chosen chip visible by scrolling only the chip row, never the panel.
  useLayoutEffect(()=>{const node=row.current,chip=node?.querySelector('[aria-pressed=true]');if(!chip)return;const left=chip.offsetLeft-node.offsetLeft,right=left+chip.offsetWidth;if(left<node.scrollLeft)node.scrollLeft=left-8;else if(right>node.scrollLeft+node.clientWidth)node.scrollLeft=right-node.clientWidth+8;},[active]);
  return <div className="group-panel" role="group" aria-label={t(label)}>
    {/* Several sections show as tabs in the title's place; a single one is just the title. */}
    <PanelHeader title={label} onBack={onBack} onDone={onBack}>{chips.length>1?<div ref={row} className="group-chips" role="tablist" aria-label={t(label)}>
        {chips.map(chip=><button key={chip.key} type="button" role="tab" aria-selected={active===chip.key} aria-pressed={active===chip.key} disabled={chip.disabled} onClick={()=>{hapticSelection();onChip(chip.key);}}>{t(chip.label)}</button>)}
      </div>:null}</PanelHeader>
    <div className="group-body" key={active}>{children}</div>
  </div>;
}

export function MorePanel({items,onBack}){
  return <div className="group-panel more-panel" role="group" aria-label={t('More tools')}>
    <PanelHeader title="More" onBack={onBack} onDone={onBack}/>
    <div className="more-grid" style={{'--count':items.length}}>{items.map(item=><button key={item.key} type="button" data-tool={item.key} disabled={item.disabled} onClick={()=>{hapticSelection();item.action();}}><span>{item.icon}</span>{t(item.label)}</button>)}</div>
  </div>;
}

// The single "+" entry point for everything that can be added.
// The + on the canvas opens a radial menu: the + turns into ×, and the options swing out clockwise
// around it on a quarter arc, then swing back anticlockwise when it closes. Escape, a tap outside
// or picking an option closes it.
// Each option sits on the arc; its label sits just outside it, pointing away from the +.
function dialPlace(angle,index){
  const radians=angle*Math.PI/180,x=Math.cos(radians),y=Math.sin(radians);
  return {'--angle':angle+'deg','--i':index,'--lx':(x*31).toFixed(1)+'px','--ly':(y*31).toFixed(1)+'px','--tx':(-50+50*x).toFixed(0)+'%','--ty':(-50+50*y).toFixed(0)+'%'};
}

export function AddDial({open,items,onOpen,onClose,disabled,plus}){
  const root=useRef(null),button=useRef(null);
  useEffect(()=>{
    if(!open)return;
    const key=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();button.current?.focus({preventScroll:true});onClose();}};
    const outside=event=>{if(!root.current?.contains(event.target)&&!event.target.closest?.('.add-scrim'))onClose();};
    document.addEventListener('keydown',key,true);document.addEventListener('pointerdown',outside,true);
    const frame=requestAnimationFrame(()=>root.current?.querySelector('.add-item:not(:disabled)')?.focus({preventScroll:true}));
    return()=>{cancelAnimationFrame(frame);document.removeEventListener('keydown',key,true);document.removeEventListener('pointerdown',outside,true);};
  },[open]);
  const step=items.length>1?90/(items.length-1):0;
  return <>
    {open&&<div className="add-scrim" aria-hidden="true" onPointerDown={event=>{event.preventDefault();event.stopPropagation();onClose();}}/>}
    <div ref={root} className="add-dial" data-open={open||undefined}>
      <div className="add-orbit" role="menu" aria-label={t('Add')} inert={open?undefined:''}>
        {items.map((item,index)=><button key={item.key} type="button" role="menuitem" className="add-item" data-add={item.key} style={dialPlace(180-index*step,index)} aria-label={item.caption?t(item.label)+'. '+t(item.caption):t(item.label)} disabled={item.disabled} onClick={()=>{hapticImpact('light');onClose();item.action();}}>
          <span className="add-face"><span className="add-bubble">{item.icon}</span><small>{t(item.label)}</small></span>
        </button>)}
      </div>
      <button ref={button} type="button" className="round-action add-media" aria-haspopup="menu" aria-expanded={open} aria-label={t(open?'Close':'Add media')} disabled={disabled} onPointerDown={jellyPress} onClick={()=>{hapticSelection();if(open)onClose();else onOpen();}}>{plus}</button>
    </div>
  </>;
}

