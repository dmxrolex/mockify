import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { t } from './i18n.js';
import { builtInLooks, lookPreview, sameLook } from './looks.js';
import { LookThumb, useLookPress } from './looks-ui.jsx';
import { hapticSelection, hapticImpact } from './haptics.js';
import { dismissBackdrop } from './dialog-dismiss.js';
import { PanelHeader } from './tune-panel.jsx';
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
export function ToolTabs({tabs,context,onOpen}){
  return <div className="toolstrip tool-tabs" role="toolbar" aria-label={t('Editor tools')}>
    {tabs.map(tab=><button key={tab.key} data-tool={tab.key} type="button" disabled={tab.disabled} data-context={context===tab.key||undefined} onClick={()=>{hapticSelection();onOpen(tab.key);}}>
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
export function AddSheet({items,onClose}){
  const dialog=useRef(null),choice=useRef(null);
  useLayoutEffect(()=>{dialog.current.showModal();dialog.current.querySelector('button')?.focus({preventScroll:true});},[]);
  return <dialog ref={dialog} className="add-sheet" closedby="any" aria-label={t('Add')} onClick={event=>dismissBackdrop(event,()=>dialog.current.close())} onClose={()=>{const action=choice.current;onClose();action?.();}}>
    <div className="add-grid" style={{'--count':items.length}}>{items.map((item,index)=><button key={item.key} type="button" data-add={item.key} style={{'--i':index}} aria-label={item.caption?t(item.label)+'. '+t(item.caption):t(item.label)} disabled={item.disabled} onClick={()=>{hapticImpact('light');choice.current=item.action;dialog.current.close();}}><span className="add-tile">{item.icon}</span><strong>{t(item.label)}</strong></button>)}</div>
  </dialog>;
}

