import { t } from './i18n.js';
import React, { useEffect, useLayoutEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { hapticSelection } from './haptics.js';
import { zoomLevel } from './render.js';
import { scenes, sceneKeys, sceneCss } from './backdrop-scenes.js';
import { atmospheres, atmosphereKeys, atmosphereOf, atmospherePreview, sceneAtmosphere } from './atmosphere.js';
import { imageColors } from './image-colors.js';
import { effectOf, isDepthEffect, anglePresets, presetFor, hasAngle, isPremiumAngle } from './motion-effects.js';

function Glyph({name}) {
  const shapes={
    zoom:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.2 15.2 5.3 5.3M7.5 10.5h6m-3-3v6"/></>,
    blur:<><circle cx="12" cy="12" r="8" strokeDasharray="1 3"/><circle cx="12" cy="12" r="4.5" strokeDasharray="1 2.5"/><circle cx="12" cy="12" r="1"/></>,
    square:<rect x="4" y="4" width="16" height="16" rx="4"/>,
    portrait:<rect x="5" y="3.5" width="14" height="17" rx="3.5"/>,
    fillcanvas:<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>,
    story:<rect x="7" y="2.5" width="10" height="19" rx="3"/>,
    wide:<rect x="2.5" y="7" width="19" height="10" rx="3"/>,
    video:<><rect x="3" y="5" width="12" height="14" rx="3"/><path d="m15 10 6-4v12l-6-4"/></>,
    gallery:<><rect x="4" y="3" width="17" height="17" rx="4"/><path d="M2 8v11a3 3 0 0 0 3 3h11m-11-8 4-4 4 4 3-2 4 4"/><circle cx="15.5" cy="8" r="1.5"/></>,
    color:<><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16Z" fill="currentColor"/></>,
    check:<path d="m5 12 4 4L19 6"/>,next:<path d="M5 12h14m-6-6 6 6-6 6"/>,
    shadow:<><rect x="5" y="3" width="10" height="15" rx="3"/><path d="M10 21h6a3 3 0 0 0 3-3V8"/></>,
    none:<><circle cx="12" cy="12" r="8"/><path d="m6.5 17.5 11-11"/></>,
    statusbar:<><rect x="2" y="5" width="20" height="14" rx="4"/><path d="M5 10h3m8 0h3"/><rect x="9.5" y="8" width="5" height="2.5" rx="1.25"/></>,
    sound:<path d="M10 5 5 9H2v6h3l5 4ZM14 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>,
    muted:<path d="M10 5 5 9H2v6h3l5 4ZM15 9l6 6m0-6-6 6"/>,
    edges:<path d="M8 3H6a3 3 0 0 0-3 3v2m13-5h2a3 3 0 0 1 3 3v2M3 16v2a3 3 0 0 0 3 3h2m8 0h2a3 3 0 0 0 3-3v-2"/>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true">{shapes[name]}</svg>;
}

export function Picker({anchor,label,onClose,className='',children,placement='above',menu=false}) {
  const popup=useRef(null),close=useRef(onClose);close.current=onClose;
  const native='popover' in HTMLElement.prototype;
  const id=useId();
  useLayoutEffect(()=>{
    const element=popup.current,source=anchor.current;
    const anchored=CSS.supports('position-area: block-start');
    const anchorName='--picker-'+element.id.replace(/[^a-z0-9]/gi,'');
    if(!source?.isConnected){close.current();return;}
    source.style.setProperty('anchor-name',anchorName);element.style.setProperty('position-anchor',anchorName);
    if(native)element.showPopover({source});
    const group=element.querySelector('[focusgroup]'),nativeFocus='focusGroup' in HTMLElement.prototype;
    if(group&&!nativeFocus){group.setAttribute('role','menu');for(const item of group.querySelectorAll('button')){item.setAttribute('role','menuitem');item.tabIndex=-1;}}
    const place=()=>{
      if(anchored)return;
      const b=source.getBoundingClientRect(),box=element.getBoundingClientRect(),view=window.visualViewport;
      const left=view?.offsetLeft||0,top=view?.offsetTop||0,width=view?.width||innerWidth,height=view?.height||innerHeight;
      element.style.left=Math.max(left+10,Math.min(b.left,left+width-box.width-10))+'px';
      const targetTop=placement==='below'?b.bottom+10:b.top-box.height-12;
      if(placement==='below')element.style.maxHeight=Math.max(44,top+height-b.bottom-20)+'px';
      element.style.top=(placement==='below'?Math.max(top+10,targetTop):Math.max(top+10,Math.min(targetTop,top+height-box.height-10)))+'px';
    };
    place();
    const toggle=event=>{if(event.newState==='closed')close.current();};
    const outside=event=>{if(!element.contains(event.target)&&!source.contains(event.target))close.current();};
    const escape=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();source.focus({preventScroll:true});close.current();}};
    const keys=event=>{
      if(!menu)return;
      if(event.key==='Tab'){source.focus({preventScroll:true});close.current();return;}
      if(!['Home','End',...(!nativeFocus?['ArrowUp','ArrowDown']:[])].includes(event.key))return;
      const items=[...group.querySelectorAll('button:not(:disabled)')],index=items.indexOf(document.activeElement);if(!items.length)return;
      event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowUp'?-1:1)+items.length)%items.length;items[next].focus({preventScroll:true});
    };
    element.addEventListener('toggle',toggle);element.addEventListener('keydown',keys);document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    window.addEventListener('resize',place);window.addEventListener('scroll',place,true);window.visualViewport?.addEventListener('resize',place);window.visualViewport?.addEventListener('scroll',place);
    element.querySelector('button,input')?.focus({preventScroll:true});
    return()=>{element.removeEventListener('toggle',toggle);element.removeEventListener('keydown',keys);document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true);window.visualViewport?.removeEventListener('resize',place);window.visualViewport?.removeEventListener('scroll',place);source.style.removeProperty('anchor-name');};
  },[anchor,native,placement,menu]);
  return createPortal(<div ref={popup} id={id} popover={native?'auto':undefined} role={menu?undefined:'group'} aria-label={menu?undefined:label} data-placement={placement} className={'editor-picker '+className}>{menu?<div focusgroup="menu nomemory" aria-label={label}>{children}</div>:children}</div>,anchor.current?.closest('dialog')??document.body);
}

// Automatic motion for the selected phone or image. The chosen effect's preview phone moves,
// so each choice shows what it does without extra text.
const PremiumStar=()=><span className="effect-premium" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8Z"/></svg></span>;

// Still 3D angles for the phone: one tap presets, plus dragging the phone on the canvas while this
// panel is open. Light only matters once the phone is turned, so it stays visible but disabled
// until then.
const angleMarks={
  front:<rect className="effect-phone" x="8" y="3.5" width="8" height="17" rx="2.2"/>,
  tilt:<path className="effect-phone" d="M8.5 4.2 15.8 3a1.6 1.6 0 0 1 1.8 1.6v14.8a1.6 1.6 0 0 1-1.8 1.6l-7.3-1.2a1.7 1.7 0 0 1-1.4-1.7V5.9a1.7 1.7 0 0 1 1.4-1.7Z"/>,
  hero:<path className="effect-phone" d="M15.5 4.6 8.2 3a1.6 1.6 0 0 0-1.9 1.6v14.8A1.6 1.6 0 0 0 8.2 21l7.3-1.6a1.7 1.7 0 0 0 1.3-1.7V6.3a1.7 1.7 0 0 0-1.3-1.7Z"/>,
  side:<><path className="effect-phone" d="M10 3.5h3.2a1.3 1.3 0 0 1 1.3 1.3v14.4a1.3 1.3 0 0 1-1.3 1.3H10a1.3 1.3 0 0 1-1.3-1.3V4.8A1.3 1.3 0 0 1 10 3.5Z"/><path d="M14.5 5.5h1.3v4.2h-1.3" opacity=".6"/></>,
  flat:<><path className="effect-phone" d="M8 7.5h8l2.6 10.2a1.5 1.5 0 0 1-1.5 1.8H6.9a1.5 1.5 0 0 1-1.5-1.8Z"/><path d="M4 21.5h16" opacity=".45"/></>,
  back:<><rect className="effect-phone" x="8" y="3.5" width="8" height="17" rx="2.2"/><circle cx="10.6" cy="6.6" r="1.1"/><circle cx="10.6" cy="9.6" r="1.1"/><circle cx="13.1" cy="8.1" r="1.1"/></>,
};
const lightLabels=[['auto','Auto'],['studio','Studio'],['warm','Warm'],['dark','Dark']];
export function AngleControls({settings,update,premium=false}){
  const chosen=presetFor(settings),turned=hasAngle(settings)||isDepthEffect(effectOf(settings)),light=lightLabels.some(([key])=>key===settings.light)?settings.light:'auto',lightIndex=lightLabels.findIndex(([key])=>key===light);
  return <div className="angle-options">
    <div className="effect-row angle-row" role="radiogroup" aria-label={t('Angle')}>
      {anglePresets.map(({id,label,yaw,pitch,premium:paid})=><button key={id} type="button" role="radio" aria-checked={chosen===id} aria-label={paid&&!premium?t(label)+', '+t('Premium'):undefined} className={'effect-choice angle-'+id} onClick={()=>{if(chosen===id)return;hapticSelection();update({yaw,pitch});}}>
        <span className="effect-symbol"><svg viewBox="0 0 24 24" aria-hidden="true">{angleMarks[id]}</svg>{paid&&!premium&&<PremiumStar/>}</span>
        <span className="effect-label">{t(label)}</span>
      </button>)}
    </div>
    <p className="angle-hint">{!premium&&isPremiumAngle(settings)?t('Premium angle · free to try'):t('Drag the phone to turn it')}</p>
    <div className="ios-segment angle-light" role="radiogroup" aria-label={t('Lighting')} aria-disabled={!turned||undefined} style={{'--count':lightLabels.length,'--segment':lightIndex}}>
      {lightLabels.map(([key,label])=><button key={key} type="button" role="radio" aria-checked={light===key} disabled={!turned} onClick={()=>{if(light===key)return;hapticSelection();update({light:key});}}>{t(label)}</button>)}
    </div>
  </div>;
}
const clock=seconds=>{const s=Math.max(0,seconds);return Math.floor(s/60)+':'+(s%60).toFixed(1).padStart(4,'0');};
export function SizeControls({settings,update}) {
  return <div className="choice-row polished-size" role="radiogroup" aria-label={t('Aspect ratio')}>{Object.entries({square:'1:1',portrait:'4:5',story:'9:16',wide:'16:9'}).map(([key,label])=><button type="button" role="radio" key={key} className="polished-option" aria-label={label} aria-checked={settings.ratio===key} aria-pressed={settings.ratio===key} onClick={()=>{if(settings.ratio===key)return;hapticSelection();update({ratio:key});}}><span className="option-face"><Glyph name={key}/></span><small>{t(label)}</small></button>)}</div>;
}

export function EdgesControls({settings,update,source,label='Corners'}) {
  const requested=Math.max(0,Number.isFinite(settings.imageEdges)?settings.imageEdges:4),value=Math.min(50,requested);
  const shortest=Math.max(1,Math.min(source?.width??100,source?.height??100)),pixels=Math.round(shortest*requested/100);
  const [draft,setDraft]=useState(String(pixels)),[editing,setEditing]=useState(false);
  useEffect(()=>{if(!editing)setDraft(String(pixels));},[pixels,editing]);
  function commit(event){
    const raw=event.currentTarget.value.trim(),number=Math.round(Number(raw)),next=raw!==''&&Number.isSafeInteger(number)?Math.max(0,number):pixels;
    setDraft(String(next));setEditing(false);if(next!==pixels)update({imageEdges:next/shortest*100});
  }
  return <div className="image-edges-controls"><label className="shadow-strength"><span className="strength-label"><Glyph name="edges"/>{t(label)}</span><input className="ios-range" style={{'--to':value*2+'%'}} type="range" aria-label={t("Image corners")} aria-valuetext={Math.round(shortest*value/100)+' px'} min="0" max="50" step="0.01" value={value} onChange={event=>update({imageEdges:event.target.valueAsNumber})}/></label><label className="corner-value"><input type="text" inputMode="decimal" enterKeyHint="done" aria-label={t('Corner radius in pixels')} value={draft} onFocus={event=>{setEditing(true);event.currentTarget.select();}} onChange={event=>setDraft(event.target.value)} onBlur={commit} onKeyDown={event=>{if(event.key==='Escape'){event.currentTarget.value=String(pixels);event.currentTarget.blur();}if(event.key==='Enter'){event.preventDefault();event.currentTarget.blur();}}}/><span aria-hidden="true">px</span></label></div>;
}

export function ImageControls({update,replaceSource,isVideo=false,onFit}) {
  const fit=mode=>onFit?onFit(mode):update({x:0,y:0,scale:100,roll:0});
  return <div className="ios-settings-group image-settings"><button type="button" className="ios-setting-row" onClick={replaceSource}><span className="ios-setting-icon"><Glyph name={isVideo?"video":"gallery"}/></span>{t(isVideo?"Replace video":"Replace image")}<Glyph name="next"/></button><button type="button" className="ios-setting-row" onClick={()=>fit('fit')}><span className="ios-setting-icon position"><Glyph name="square"/></span>{t('Fit to canvas')}<span className="ios-setting-value">{t('Whole image')}</span></button><button type="button" className="ios-setting-row" onClick={()=>fit('fill')}><span className="ios-setting-icon position"><Glyph name="fillcanvas"/></span>{t('Fill canvas')}<span className="ios-setting-value">{t('Edge to edge')}</span></button></div>;
}

export function PreviewZoom({settings,update}) {
  const value=zoomLevel(settings.zoom),position=(value+100)/2;
  const amount=(Math.abs(value)/50).toFixed(1).replace(/\.0$/,'');
  const label=value===0?'0':`${value>0?'+':'−'}${amount}×`;
  const description=value===0?'Full phone':`${amount} zoom, ${value>0?'top':'bottom'} of phone`;
  return <div className="preview-zoom" role="group" aria-label={t("Preview zoom")}>
    <div className="preview-zoom-track">
      <output className="zoom-value" aria-hidden="true" style={{left:`calc(8px + (100% - 16px) * ${position/100})`}}>{t(label)}</output>
      <div className="zoom-ruler-ticks" aria-hidden="true">{Array.from({length:25},(_,index)=><i key={index} className={index%6===0?'major':''} style={{left:(index/24*100)+'%'}}/>)}</div>
      <input type="range" aria-label={t("Zoom")} aria-valuetext={description} min="-100" max="100" step="1" value={value} onChange={event=>update({zoom:event.target.valueAsNumber})}/>
      <div className="zoom-checkpoints" role="group" aria-label={t("Zoom checkpoints")}>{[-100,-50,0,50,100].map(level=><button type="button" key={level} style={{left:`calc(8px + (100% - 16px) * ${(level+100)/200})`}} aria-label={level===0?'Full phone':`${level>0?'Top':'Bottom'} ${Math.abs(level)/50}× zoom`} aria-pressed={value===level} onClick={()=>update({zoom:value===level?0:level})}><span>{level===0?'0':`${level<0?'−':''}${Math.abs(level)/50}×`}</span></button>)}</div>
    </div>
    <button type="button" className="zoom-reset" aria-label={t("Reset zoom")} disabled={value===0} onClick={()=>update({zoom:0})}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 4-5 5 5 5M3 9h11a7 7 0 0 1 0 14" transform="translate(1 -2)"/></svg></button>
  </div>;
}

function hsvToHex(h,s,v) {
  const f=n=>{const k=(n+h/60)%6;return Math.round(255*(v-v*s*Math.max(0,Math.min(k,4-k,1)))).toString(16).padStart(2,'0');};
  return '#'+f(5)+f(3)+f(1);
}
function hexToHsv(hex) {
  const rgb=[1,3,5].map(n=>parseInt(hex.slice(n,n+2),16)/255),max=Math.max(...rgb),min=Math.min(...rgb),delta=max-min;
  const h=delta?(max===rgb[0]?(rgb[1]-rgb[2])/delta:max===rgb[1]?(rgb[2]-rgb[0])/delta+2:(rgb[0]-rgb[1])/delta+4)*60:0;
  return[(h+360)%360,max?delta/max:0,max];
}
// One-tap colours for text and annotations; the rainbow swatch opens the full picker.
const swatchColours=['#ffffff','#111111','#ff3b30','#ff9500','#ffcc00','#30d158','#0a84ff','#af52de','#ff2d55'];
export function QuickColours({value,onChange,onMore,label='Colour',disabled=false,colours=swatchColours}) {
  const current=String(value??'').toLowerCase();
  return <div className="quick-swatches" role="radiogroup" aria-label={t(label)}>
    {colours.map(colour=><button key={colour} type="button" role="radio" aria-checked={current===colour} aria-label={colour} disabled={disabled} onClick={()=>{hapticSelection();onChange(colour);}}><span style={{background:colour}}/></button>)}
    <button type="button" className="quick-swatches-more" aria-label={t('More colours')} aria-pressed={!colours.includes(current)} disabled={disabled} onClick={onMore}><span/></button>
  </div>;
}
export function ColorPicker({value,onChange,onClose,compact=false}) {
  const [hsv,setHsv]=useState(()=>hexToHsv(value)),[h,s,v]=hsv;
  const change=next=>{setHsv(next);onChange(hsvToHex(...next));};
  const pick=event=>{
    const bounds=event.currentTarget.getBoundingClientRect(),inset=12;
    change([h,Math.max(0,Math.min(1,(event.clientX-bounds.left-inset)/(bounds.width-inset*2))),1-Math.max(0,Math.min(1,(event.clientY-bounds.top-inset)/(bounds.height-inset*2)))]);
  };
  const colours={'#ffffff':'white','#b5b5bd':'grey','#151515':'black','#ff5f65':'coral','#ffbc56':'orange','#ffdc65':'gold','#9df0c2':'mint','#81d0f5':'blue','#a78bfa':'purple','#ffb4c0':'pink'};
  return <div className="colour-picker-content">
    {!compact&&<div className="picker-heading"><strong>{t("Colours")}</strong><button type="button" className="colour-picker-done" aria-label={t("Done choosing colour")} onClick={onClose}>{t("Done")}</button></div>}
    <div className="colour-spectrum" style={{'--hue':`hsl(${h} 100% 50%)`}} onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId);pick(event);}} onPointerMove={event=>{if(event.currentTarget.hasPointerCapture(event.pointerId))pick(event);}}><span className="spectrum-thumb" style={{left:`calc(12px + (100% - 24px) * ${s})`,top:`calc(12px + (100% - 24px) * ${1-v})`,background:value}}/></div>
    <input className="hue-slider" aria-label={t("Hue")} type="range" min="0" max="359" step="1" value={h} style={{'--selected-hue':`hsl(${h} 100% 50%)`}} onChange={event=>change([event.target.valueAsNumber,s,v])}/>
    <div className="colour-accessible-sliders"><input aria-label={t("Colour saturation")} type="range" min="0" max="100" value={Math.round(s*100)} onChange={event=>change([h,event.target.valueAsNumber/100,v])}/><input aria-label={t("Colour brightness")} type="range" min="0" max="100" value={Math.round(v*100)} onChange={event=>change([h,s,event.target.valueAsNumber/100])}/></div>
    <div className="quick-colours" role="group" aria-label={t("Preset colours")}>{Object.entries(colours).map(([colour,name])=><button key={colour} type="button" aria-label={'Choose '+name} aria-pressed={value===colour} onClick={()=>change(hexToHsv(colour))}><span style={{background:colour}}/></button>)}</div>
  </div>;
}

export function BackgroundControls({settings,update,pickPhoto,photo,source}) {
  const [open,setOpen]=useState(false),trigger=useRef(null);
  // "From photo": the gradient made from the selected picture's colours (what imports start with).
  const own=(source?.kind?imageColors(source):null)??settings.imageColors,isOwn=settings.background==='gradient'&&settings.palette==='image';
  return <div className="choice-row polished-background">
    <button type="button" className="background-option gallery-option" aria-label={t("Upload background")} aria-pressed={settings.background==='photo'} onClick={()=>photo?update({background:'photo',selectedLayerId:'background'}):pickPhoto()}><span className="background-face">{photo?.url?<img src={photo.url} alt=""/>:<Glyph name="gallery"/>}</span></button>
    <button ref={trigger} type="button" className="background-option" aria-label={t("Choose background colour")} aria-expanded={open} aria-pressed={settings.background==='solid'} onClick={()=>setOpen(!open)}><span className="background-face colour-wheel"><Glyph name="color"/>{settings.background==='solid'&&<i className="background-colour-dot" style={{background:settings.color}}/>}</span></button>
    {open&&<Picker anchor={trigger} label={t("Background colour picker")} className="colour-picker" onClose={()=>setOpen(false)}><ColorPicker value={settings.color} onChange={color=>update({background:'solid',palette:'custom',color})} onClose={()=>{setOpen(false);trigger.current.focus({preventScroll:true});}}/></Picker>}
    <button type="button" className="background-option" aria-label={t('Screenshot blur')} aria-pressed={settings.background==='blur'} onClick={()=>update({background:'blur'})}><span className="background-face"><Glyph name="blur"/></span></button>
    {own&&<button type="button" className="background-option" aria-label={t('From photo')} aria-pressed={isOwn} onClick={()=>update({background:'gradient',palette:'image',imageColors:own})}><span className="background-face preset-face" style={{background:'linear-gradient(140deg,'+own.join(',')+')'}}/>{isOwn&&<span className="background-selected"><Glyph name="check"/></span>}</button>}
    <span className="background-divider" aria-hidden="true"/>
    {sceneKeys.map(key=><button type="button" key={key} className="background-option" aria-label={t(scenes[key].name)} title={t(scenes[key].name)} aria-pressed={settings.background==='scene'&&settings.scene===key} onClick={()=>update({background:'scene',scene:key,...(!settings.atmosphere||settings.atmosphere.auto?{atmosphere:sceneAtmosphere[key]?{kind:sceneAtmosphere[key],auto:true}:undefined}:{})})}><span className="background-face preset-face" style={{background:sceneCss(key)}}/>{settings.background==='scene'&&settings.scene===key&&<span className="background-selected"><Glyph name="check"/></span>}</button>)}
  </div>;
}

// Particles over the background. A scene's suggested atmosphere stays "auto" until the user edits it.
export function AtmosphereControls({settings,update}) {
  const look=atmosphereOf(settings.atmosphere),[open,setOpen]=useState(false),trigger=useRef(null),off=look.kind==='none';
  const set=patch=>update({atmosphere:{kind:look.kind,amount:look.amount,color:look.color,front:look.front,...patch}});
  // A default colour follows the preset; a chosen colour carries over.
  const choose=key=>{if(key===look.kind)return;hapticSelection();set({kind:key,color:look.color===atmospheres[look.kind].color?atmospheres[key].color:look.color});};
  return <div className="atmosphere-controls">
    <div className="choice-row polished-background atmosphere-row" role="radiogroup" aria-label={t('Atmosphere')}>{atmosphereKeys.map(key=><button type="button" key={key} role="radio" className="background-option" aria-label={t(atmospheres[key].name)} aria-checked={look.kind===key} aria-pressed={look.kind===key} onClick={()=>choose(key)}>
      <span className="background-face preset-face" style={key==='none'?undefined:{backgroundImage:'url('+atmospherePreview(key,atmospheres[key].color)+')',backgroundSize:'cover'}}>{key==='none'&&<Glyph name="none"/>}</span>
      <small>{t(atmospheres[key].name)}</small></button>)}</div>
    <fieldset className="atmosphere-tools" disabled={off}>
      <label className="atmosphere-amount"><span>{t('Amount')}</span><input className="ios-range" type="range" min="0" max="100" step="1" value={look.amount} style={{'--to':look.amount+'%'}} aria-label={t('Amount')} aria-valuetext={look.amount+'%'} onChange={event=>set({amount:event.target.valueAsNumber})}/></label>
      <button ref={trigger} type="button" className="atmosphere-tool" aria-label={t('Particle colour')} title={t('Particle colour')} aria-expanded={open} onClick={()=>setOpen(!open)}><i className="atmosphere-colour" style={{background:look.color}}/></button>
      {open&&!off&&<Picker anchor={trigger} label={t('Particle colour')} className="colour-picker" onClose={()=>setOpen(false)}><ColorPicker value={look.color} onChange={color=>set({color})} onClose={()=>{setOpen(false);trigger.current?.focus({preventScroll:true});}}/></Picker>}
      <button type="button" className="atmosphere-tool" aria-label={t('In front of mockup')} title={t('In front of mockup')} aria-pressed={look.front} onClick={()=>{hapticSelection();set({front:!look.front});}}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="8" height="8" rx="2"/><path d="M4 10a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2"/><path d="M14 20a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2"/></svg></button>
    </fieldset>
  </div>;
}

// Dial and wheel detents use native Telegram haptics.
const detents={unlock(){},tick:hapticSelection};

export function ShadowControls({settings,update,wheel,onWheelChange}) {
  const sound=detents,previous=useRef(null),value=useRef(settings.shadowAngle);value.current=settings.shadowAngle;
  const angleAt=event=>{const b=event.currentTarget.getBoundingClientRect();return Math.atan2(event.clientX-b.left-b.width/2,event.clientY-b.top-b.height/2)*180/Math.PI;};
  const move=event=>{
    if(previous.current===null)return;
    const angle=angleAt(event);let delta=angle-previous.current;if(delta>180)delta-=360;if(delta< -180)delta+=360;previous.current=angle;
    const next=(Math.round(value.current-delta)+360)%360;if(Math.floor(next/3)!==Math.floor(value.current/3))sound.tick();value.current=next;update({shadowAngle:next});
  };
  return wheel?<div className="shadow-workbench">
    <div className="shadow-dial" onMouseDown={sound.unlock} onTouchStart={sound.unlock} onPointerDown={event=>{sound.unlock();event.currentTarget.querySelector('input').focus({preventScroll:true});event.currentTarget.setPointerCapture(event.pointerId);previous.current=angleAt(event);}} onPointerMove={move} onPointerUp={()=>{previous.current=null;}} onPointerCancel={()=>{previous.current=null;}}>
      <svg viewBox="0 0 120 120" className="dial-ticks" style={{transform:`rotate(${settings.shadowAngle}deg)`}} aria-hidden="true">{Array.from({length:60},(_,index)=><path key={index} d={`M60 ${index%5===0?7:10}V15`} transform={`rotate(${index*6} 60 60)`} className={index%5===0?'major':''}/>)}</svg>
      <output>{settings.shadowAngle}<small>°</small></output><span className="dial-stop" aria-hidden="true"/>
      <input className="dial-input" type="range" aria-label={t("Shadow direction")} aria-valuetext={settings.shadowAngle+' degrees'} min="0" max="359" value={settings.shadowAngle} onKeyDown={sound.unlock} onChange={event=>{sound.tick();update({shadowAngle:event.target.valueAsNumber});}}/>
    </div>
    <label className="shadow-strength"><span className="strength-label"><Glyph name="shadow"/>{t("Intensity")}</span><input className="ios-range" style={{'--to':settings.shadow+'%'}} type="range" aria-label={t("Shadow intensity")} aria-valuetext={settings.shadow+' percent'} min="0" max="100" value={settings.shadow} onChange={event=>update({shadow:event.target.valueAsNumber,shadowStyle:settings.shadowStyle==='none'?'soft':settings.shadowStyle})}/><output>{settings.shadow}%</output></label>
  </div>:<div className="choice-row shadow-choices">{['none','soft'].map(key=><button type="button" key={key} className="polished-option" aria-label={key+' shadow'} aria-pressed={settings.shadowStyle===key} onClick={()=>update({shadowStyle:key})}><span className="option-face"><Glyph name={key==='none'?'none':'shadow'}/></span></button>)}<button className="polished-option" type="button" aria-label={t("Adjust shadow direction")} aria-pressed={settings.shadowStyle==='long'} onClick={()=>{update({shadowStyle:'long'});onWheelChange(true);}}><span className="option-face shadow-angle-label">{settings.shadowAngle}°</span></button></div>;
}

export function StatusControls({settings,update,openTime}) {
  const [open,setOpen]=useState(false),trigger=useRef(null),battery=settings.statusBattery??100,enabled=settings.cleanup!=='off';
  return <div className="choice-row polished-status">
    <button type="button" className="polished-option" aria-label={t("Use original status bar")} aria-pressed={!enabled} onClick={()=>{setOpen(false);update({cleanup:'off'});}}><span className="option-face"><Glyph name="none"/></span><small>{t("Original")}</small></button>
    <button type="button" className="polished-option" aria-label={t("Use iOS status bar")} aria-pressed={enabled} onClick={()=>update({cleanup:'auto'})}><span className="option-face"><Glyph name="statusbar"/></span><small>{t("iOS")}</small></button>
    <button type="button" className="polished-option time-option" aria-label={t("Change status bar time")} disabled={!enabled} onClick={openTime}><span className="option-face time-face">{settings.statusTime.replace(/^0/,'')}</span><small>{t("Time")}</small></button>
    <button ref={trigger} type="button" className="polished-option" aria-label={t("Change battery level")} disabled={!enabled} aria-expanded={open} onClick={()=>setOpen(!open)}><span className="option-face"><span className="battery-glyph"><i style={{width:battery+'%'}}/></span></span><small>{t("Battery")}</small></button>
    {open&&<Picker anchor={trigger} label={t("Battery level")} className="battery-picker" onClose={()=>setOpen(false)}><output>{battery}%</output><div className="battery-well"><div className="battery-fluid" style={{height:battery+'%'}}/><input type="range" aria-label={t("Battery percentage")} aria-valuetext={battery+' percent'} min="0" max="100" value={battery} onChange={event=>update({statusBattery:event.target.valueAsNumber,cleanup:'replace'})}/></div><button className="round-action battery-confirm" type="button" aria-label={t("Confirm battery level")} onClick={()=>{setOpen(false);trigger.current.focus({preventScroll:true});}}><Glyph name="next"/></button></Picker>}
  </div>;
}

function TimeWheel({label,options,initial,onChange,tick,unlock}) {
  const wheel=useRef(null),[selected,setSelected]=useState(initial),previous=useRef(initial);
  useEffect(()=>{wheel.current.scrollTop=initial*44;},[]);
  const select=index=>wheel.current.scrollTo({top:Math.max(0,Math.min(options.length-1,index))*44,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  return <div ref={wheel} className="time-wheel" role="spinbutton" tabIndex="0" aria-label={label} aria-valuemin="0" aria-valuemax={options.length-1} aria-valuenow={selected} aria-valuetext={String(options[selected])} onPointerDown={unlock} onScroll={()=>{const index=Math.max(0,Math.min(options.length-1,Math.round(wheel.current.scrollTop/44)));if(index!==previous.current){previous.current=index;setSelected(index);onChange(index);tick();}}} onKeyDown={event=>{unlock();if(['ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(event.key)){event.preventDefault();select(event.key==='Home'?0:event.key==='End'?options.length-1:previous.current+{ArrowUp:-1,ArrowDown:1,PageUp:-5,PageDown:5}[event.key]);}}}>{options.map((item,index)=><div key={index} aria-hidden="true" className={'time-step'+(index===selected?' selected':'')} onClick={()=>select(index)}>{item}</div>)}</div>;
}

export function TimeControls({value,onDone}) {
  const [initialHour,initialMinute]=value.split(':').map(Number),[hour,setHour]=useState(initialHour%12||12),[minute,setMinute]=useState(initialMinute),[period,setPeriod]=useState(initialHour>=12?1:0);
  const unlock=()=>{},tick=hapticSelection;
  return <div className="time-picker-content"><div className="time-wheel-labels"><span>{t("Hour")}</span><span>{t("Minute")}</span><span>{t("Period")}</span></div><div className="time-wheel-group"><div className="time-selection-band" aria-hidden="true"/>
    <TimeWheel label={t("Hour")} options={Array.from({length:12},(_,index)=>index+1)} initial={(initialHour%12||12)-1} onChange={index=>setHour(index+1)} tick={tick} unlock={unlock}/><TimeWheel label={t("Minute")} options={Array.from({length:60},(_,index)=>String(index).padStart(2,'0'))} initial={initialMinute} onChange={setMinute} tick={tick} unlock={unlock}/><TimeWheel label={t("Period")} options={['AM','PM']} initial={initialHour>=12?1:0} onChange={setPeriod} tick={tick} unlock={unlock}/>
    </div><div className="time-picker-footer"><button type="button" className="time-confirm" onClick={()=>onDone(String(hour%12+period*12).padStart(2,'0')+':'+String(minute).padStart(2,'0'))}>{t("Done")}</button></div></div>;
}
