// Callouts on the canvas (drag the shape, pull its handles) and their inspector. A gesture stays
// with the callout it started on until release; the floating toolbar hides for the whole gesture.
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {flushSync} from 'react-dom';
import {t} from './i18n.js';
import {hapticSelection} from './haptics.js';
import {switchPanel} from './ui-motion.js';
import {captureCanvasGesture,releaseCanvasGesture} from './canvas-gesture.js';
import SelectionToolbar,{SelectionIcon} from './selection-toolbar.jsx';
import {PanelHeader} from './tune-panel.jsx';
import {ColorPicker,QuickColours} from './editor-controls.jsx';
import {Range,Switch} from './text-editor.jsx';
import {sceneLayers} from './text-model.js';
import {calloutGeometry,calloutKinds,calloutModel,calloutNames,arrowPath,isCallout,newCallout} from './callout-model.js';
import './callout-editor.css';

export const calloutGlyphs={
  arrow:<path d="M5 19C8 12 11.5 8.5 18 6.5M13.2 5.2 18.4 6l-1.6 5"/>,
  box:<rect x="4" y="6" width="16" height="12" rx="3"/>,
  step:<><circle cx="12" cy="12" r="8"/><path d="M10.6 9.4 12.4 8v8"/></>,
  spotlight:<><rect x="3" y="4" width="18" height="16" rx="3" opacity=".45"/><rect x="8" y="8.5" width="8" height="7" rx="2"/></>,
  zoom:<><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5M8 10.5h5M10.5 8v5"/></>,
};
const Glyph=({name})=><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{calloutGlyphs[name]}</svg>;
const fit=v=>Math.max(-.1,Math.min(1.1,v));

function hitShape(g,width,height){
  const m=g.model;
  if(m.kind==='arrow'){const p=arrowPath(g);return <path d={`M${g.a.x} ${g.a.y}Q${p.control.x} ${p.control.y} ${g.b.x} ${g.b.y}`} className="callout-hit is-line" style={{strokeWidth:Math.max(28,g.stroke+18)}}/>;}
  if(m.kind==='step')return <circle cx={g.a.x} cy={g.a.y} r={Math.max(22,g.stepRadius)} className="callout-hit"/>;
  if(m.kind==='zoom')return <><circle data-part="lens" cx={g.b.x} cy={g.b.y} r={g.lens} className="callout-hit"/><circle data-part="source" cx={g.a.x} cy={g.a.y} r={Math.max(22,g.source)} className="callout-hit"/></>;
  // A spotlight is its dimmed area: tap anywhere in the shade to select, move or delete it.
  if(m.kind==='spotlight'){const r=g.rect;return <path d={`M0 0H${width}V${height}H0Z M${r.x} ${r.y}v${r.height}h${r.width}v${-r.height}Z`} fillRule="evenodd" className="callout-hit" style={{pointerEvents:'fill'}}/>;}
  // Boxes are grabbed by their edge, so whatever is inside stays tappable.
  return <rect x={g.rect.x} y={g.rect.y} width={g.rect.width} height={g.rect.height} rx={8} className="callout-hit is-line" style={{strokeWidth:28}}/>;
}

export function CalloutHandles({settings,update,onSelect}){
  const root=useRef(null),gesture=useRef(null),frame=useRef(0),pending=useRef(null),latest=useRef(settings);latest.current=settings;
  const [bounds,setBounds]=useState({width:0,height:0}),[dragging,setDragging]=useState(false);
  useLayoutEffect(()=>{const parent=root.current.parentElement,measure=()=>{const b=parent.getBoundingClientRect();setBounds({width:b.width,height:b.height});};const observer=new ResizeObserver(measure);observer.observe(parent);measure();return()=>observer.disconnect();},[]);
  // A tap on empty canvas clears the selection; taps on other objects select those instead.
  useEffect(()=>{const surface=root.current.closest('.preview')??root.current.parentElement;const deselect=event=>{const id=latest.current.selectedLayerId;if(sceneLayers(latest.current).some(layer=>layer.id===id&&isCallout(layer))&&!event.target.closest('.callout-hit,.callout-handle,.text-floating-toolbar,.selection-more-menu,.control-sheet'))update({selectedLayerId:null});};surface.addEventListener('pointerdown',deselect);return()=>surface.removeEventListener('pointerdown',deselect);},[update]);
  useEffect(()=>()=>{cancelAnimationFrame(frame.current);releaseCanvasGesture(root.current);},[]);
  const layers=sceneLayers(settings),callouts=layers.map((layer,index)=>({layer,index})).filter(({layer})=>isCallout(layer));
  const patchLayer=(id,changes)=>update({layers:sceneLayers(latest.current).map(layer=>layer.id===id?{...layer,...changes}:layer)});
  const flush=()=>{cancelAnimationFrame(frame.current);frame.current=0;if(pending.current){const [id,changes]=pending.current;pending.current=null;flushSync(()=>patchLayer(id,changes));}};
  function begin(event,layer,part){
    if(event.button!==0)return;event.stopPropagation();
    const m=calloutModel(layer);
    if(latest.current.selectedLayerId!==layer.id){update({selectedLayerId:layer.id});hapticSelection();}
    onSelect?.();if(m.locked)return;
    if(!captureCanvasGesture(root.current,event,{move,end}))return;
    const rect=root.current.getBoundingClientRect();
    gesture.current={id:layer.id,part,model:m,rect,start:{x:event.clientX,y:event.clientY}};setDragging(true);
  }
  function move(event){
    const g=gesture.current;if(!g)return;
    const dx=(event.clientX-g.start.x)/g.rect.width,dy=(event.clientY-g.start.y)/g.rect.height,{a,b}=g.model,unit=Math.min(g.rect.width,g.rect.height);
    let next;
    if(g.part==='body')next={a:{x:fit(a.x+dx),y:fit(a.y+dy)},b:{x:fit(b.x+dx),y:fit(b.y+dy)}};
    else if(g.part==='a'||g.part==='source')next={a:{x:fit(a.x+dx),y:fit(a.y+dy)}};
    else if(g.part==='b'||g.part==='lens')next={b:{x:fit(b.x+dx),y:fit(b.y+dy)}};
    else if(g.part==='size'){const cx=g.rect.left+b.x*g.rect.width,cy=g.rect.top+b.y*g.rect.height;next={size:Math.round(Math.max(10,Math.min(45,Math.hypot(event.clientX-cx,event.clientY-cy)/unit*100)))};}
    else{// Box and spotlight corners: each corner moves its own x and y edge.
      const [v,h]=g.part.split(''),left=Math.min(a.x,b.x),right=Math.max(a.x,b.x),top=Math.min(a.y,b.y),bottom=Math.max(a.y,b.y);
      const box={left,right,top,bottom};
      if(h==='w')box.left=Math.min(right-.03,fit(left+dx));else box.right=Math.max(left+.03,fit(right+dx));
      if(v==='n')box.top=Math.min(bottom-.03,fit(top+dy));else box.bottom=Math.max(top+.03,fit(bottom+dy));
      next={a:{x:box.left,y:box.top},b:{x:box.right,y:box.bottom}};
    }
    pending.current=[g.id,next];if(!frame.current)frame.current=requestAnimationFrame(flush);
  }
  function end(){flush();gesture.current=null;setDragging(false);}
  function nudge(event,layer,part){
    if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();remove(layer.id);return;}
    const keys={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];if(!keys||calloutModel(layer).locked)return;
    event.preventDefault();event.stopPropagation();const step=(event.shiftKey?10:2)/Math.max(1,bounds.width),m=calloutModel(layer),shift=p=>({x:fit(p.x+keys[0]*step),y:fit(p.y+keys[1]*step)});
    patchLayer(layer.id,part==='a'?{a:shift(m.a)}:part==='b'?{b:shift(m.b)}:{a:shift(m.a),b:shift(m.b)});
  }
  function remove(id){update({layers:sceneLayers(latest.current).filter(layer=>layer.id!==id),selectedLayerId:null});}
  function duplicate(layer){const copy={...structuredClone(layer),id:crypto.randomUUID(),locked:false},m=calloutModel(layer),shift=p=>({x:fit(p.x+.04),y:fit(p.y+.04)});copy.a=shift(m.a);copy.b=shift(m.b);if(copy.kind==='step')copy.n=Math.max(0,...sceneLayers(latest.current).filter(l=>isCallout(l)&&l.kind==='step').map(l=>l.n||0))+1;const list=[...sceneLayers(latest.current)],index=list.findIndex(l=>l.id===layer.id);list.splice(index+1,0,copy);update({layers:list,selectedLayerId:copy.id});}
  function stack(layer,front){const list=sceneLayers(latest.current).filter(l=>l.id!==layer.id);update({layers:front?[...list,layer]:[layer,...list]});}
  const selected=callouts.find(({layer})=>layer.id===settings.selectedLayerId);
  const handle=(layer,part,x,y,label)=><button key={part} type="button" className={'callout-handle is-'+part} style={{left:x,top:y}} aria-label={t(label)} onPointerDown={event=>begin(event,layer,part)} onKeyDown={event=>nudge(event,layer,part)}><span/></button>;
  return <div ref={root} className="callout-layer" data-dragging={dragging||undefined}>
    {bounds.width>0&&callouts.map(({layer,index})=>{const g=calloutGeometry(layer,bounds.width,bounds.height);
      return <svg key={layer.id} className="callout-targets" style={{zIndex:2+index*2}} width={bounds.width} height={bounds.height} aria-hidden="true" onPointerDown={event=>{const part=event.target.dataset.part;if(event.target.classList.contains('callout-hit'))begin(event,layer,part??'body');}}>{hitShape(g,bounds.width,bounds.height)}</svg>;})}
    {selected&&bounds.width>0&&(()=>{const {layer}=selected,g=calloutGeometry(layer,bounds.width,bounds.height),m=g.model,name=calloutNames[m.kind];
      const handles=m.locked?[]:m.kind==='arrow'?[handle(layer,'a',g.a.x,g.a.y,'Move arrow start'),handle(layer,'b',g.b.x,g.b.y,'Move arrow tip')]
        :m.kind==='box'||m.kind==='spotlight'?[['nw',g.rect.x,g.rect.y],['ne',g.rect.x+g.rect.width,g.rect.y],['sw',g.rect.x,g.rect.y+g.rect.height],['se',g.rect.x+g.rect.width,g.rect.y+g.rect.height]].map(([part,x,y])=>handle(layer,part,x,y,'Resize '+name.toLowerCase()))
        :m.kind==='zoom'?[handle(layer,'size',g.b.x+g.lens*.7071,g.b.y+g.lens*.7071,'Resize magnifier')]:[];
      return <>
        <div className="callout-outline" style={{left:g.bounds.x-6,top:g.bounds.y-6,width:g.bounds.width+12,height:g.bounds.height+12}} aria-hidden="true"/>
        <button type="button" className="callout-focus visually-hidden" aria-label={t(name)+'. '+t('Use arrow keys to move.')} onKeyDown={event=>nudge(event,layer,'body')}/>
        {handles}
        {!dragging&&<SelectionToolbar label={'Selected '+name.toLowerCase()} locked={m.locked} onLock={()=>patchLayer(layer.id,{locked:!m.locked})} target={{host:root.current,top:g.bounds.y,bottom:g.bounds.y+g.bounds.height,cx:g.bounds.x+g.bounds.width/2}}
          items={[{label:'Bring to front',icon:'front',action:()=>stack(layer,true)},{label:'Send to back',icon:'back',action:()=>stack(layer,false)}]}>
          <button type="button" aria-label={t('Duplicate')} onClick={()=>duplicate(layer)}><SelectionIcon name="duplicate"/></button>
          <button type="button" className="text-delete-action" aria-label={t('Delete')} onClick={()=>remove(layer.id)}><SelectionIcon name="trash"/></button>
        </SelectionToolbar>}
      </>;})()}
  </div>;
}

// Inspector: tiles add a callout (tap Step again for 2, 3…); below them, the selected one's options.
export function CalloutInspector({settings,update,onDone}){
  const root=useRef(null),[view,setView]=useState('main');
  const layers=sceneLayers(settings),layer=layers.find(item=>item.id===settings.selectedLayerId&&isCallout(item)),m=layer&&calloutModel(layer);
  useEffect(()=>{if(!layer&&view!=='main')setView('main');},[!!layer]);
  const go=next=>switchPanel(root.current,()=>setView(next));
  const patch=changes=>{if(layer)update({layers:sceneLayers(settings).map(item=>item.id===layer.id?{...item,...changes}:item)});};
  function add(kind){hapticSelection();const next=newCallout(kind,layers);update({layers:[...layers,next],selectedLayerId:next.id});}
  return <section ref={root} className="callout-inspector" aria-label={t('Annotate')} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();view==='main'?onDone():go('main');}}}>
    <PanelHeader title={view==='colour'?'Colour':'Annotate'} onBack={view==='main'?onDone:()=>go('main')} backLabel={view==='main'?'Back to editor controls':'Back to Annotate'} onDone={view==='main'?onDone:()=>go('main')}/>
    {view==='main'?<div className="callout-body">
      <div className="callout-kinds" role="group" aria-label={t('Add')}>
        {calloutKinds.map(kind=><button key={kind} type="button" className="polished-option callout-kind" aria-pressed={m?.kind===kind} onClick={()=>add(kind)}><span className="callout-face"><Glyph name={kind}/></span><small>{t(calloutNames[kind])}</small></button>)}
      </div>
      <fieldset className="callout-options ios-settings-group" disabled={!m}>
        {m?.kind!=='spotlight'&&<button type="button" className="ios-setting-row" onClick={()=>go('colour')}><span className="ios-setting-icon colour"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor"/></svg></span><span>{t('Colour')}</span><span className="ios-setting-value"><i className="ios-colour-dot" style={{background:m?.color??'#ff3b30'}}/></span><svg className="ios-next" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>}
        {m?.kind!=='spotlight'&&<QuickColours value={m?.color??'#ff3b30'} disabled={!m} onChange={color=>patch({color})} onMore={()=>go('colour')}/>}
        {(!m||m.kind==='arrow')&&<><Range label="Arrow thickness" caption="Thickness" min={2} max={16} value={m?.width??7} onChange={width=>patch({width})}/><Range label="Arrow curve" caption="Curve" min={-40} max={40} value={m?.bend??22} onChange={bend=>patch({bend})}/></>}
        {m?.kind==='box'&&<><Switch label="Highlight fill" caption="Highlight" checked={!!m.fill} onChange={fill=>patch({fill})}/><Range label="Box thickness" caption="Thickness" min={2} max={16} value={m.width} onChange={width=>patch({width})}/></>}
        {m?.kind==='step'&&<><div className="text-switch-row callout-number"><span>{t('Number')}</span><span className="callout-stepper"><button type="button" aria-label={t('Previous number')} disabled={(m.n??1)<=1} onClick={()=>patch({n:Math.max(1,(m.n??1)-1)})}>−</button><output>{m.n??1}</output><button type="button" aria-label={t('Next number')} disabled={(m.n??1)>=99} onClick={()=>patch({n:Math.min(99,(m.n??1)+1)})}>+</button></span></div><Range label="Step size" caption="Size" min={12} max={48} value={m.size} onChange={size=>patch({size})}/></>}
        {m?.kind==='spotlight'&&<Range label="Dim the rest" caption="Dim" min={20} max={85} suffix="%" value={m.dim} onChange={dim=>patch({dim})}/>}
        {m&&<button type="button" className="ios-setting-row callout-delete" onClick={()=>update({layers:sceneLayers(settings).filter(item=>item.id!==layer.id),selectedLayerId:null})}><span className="ios-setting-icon"><SelectionIcon name="trash"/></span><span>{t('Delete')+' '+t(calloutNames[m.kind]).toLowerCase()}</span></button>}
        {m?.kind==='zoom'&&<><Range label="Magnification" caption="Zoom" min={15} max={50} value={Math.round(m.zoom*10)} display={m.zoom.toFixed(1)+'×'} onChange={value=>patch({zoom:value/10})}/><Range label="Magnifier size" caption="Size" min={10} max={45} value={m.size} onChange={size=>patch({size})}/></>}
      </fieldset>
    </div>:<div className="text-colour-panel"><ColorPicker compact value={m?.color??'#ff3b30'} onChange={color=>patch({color})} onClose={()=>go('main')}/></div>}
  </section>;
}
