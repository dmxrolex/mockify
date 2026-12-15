import {dismissBackdrop} from './dialog-dismiss.js';
import {assetLibrary,assetGroups,assetPreview} from './asset-library.js';
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {t} from './i18n.js';
import {ensurePages,pageFor,selectPage,selectObject,assignObject,pageMediaChoices,addPage,finishPages,deletePage} from './page-model.js';
import './page-controls.css';
import {jellyPress,switchPanel} from './ui-motion.js';
import {Picker,ColorPicker,QuickColours} from './editor-controls.jsx';
import {shadowParams,contactDepth} from './shadow-look.js';
import {SelectionIcon} from './selection-toolbar.jsx';
import TunePanel,{PanelHeader} from './tune-panel.jsx';
import {hapticSelection,unlockClick,detentClick} from './haptics.js';

export function PageIcon({name}){
  const paths={merge:'M3 7h7v10H3ZM14 7h7v10h-7ZM10 12h4',pages:'M8 3h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 8v11a3 3 0 0 0 3 3h9',page:'M6 3h9l4 4v14H6Zm9 0v5h4',left:'m14 6-6 6 6 6',right:'m10 6 6 6-6 6',plus:'M12 5v14M5 12h14',check:'m5 12 4 4L19 6',trash:'M4 7h16M9 4h6M6 7l1 13h10l1-13M10 10v7m4-7v7',split:'M3 5h6v14H3ZM15 5h6v14h-6M12 3v3m0 3v3m0 3v3m0 3v1',play:'M8 5.5v13l10.5-6.5Z',stop:'M7 7h10v10H7Z'};
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}
export function PageNavigation({index,count,onChange,onManage,disabled=false}){
  const total=Math.max(1,count);
  return <nav className="page-navigation" aria-label={t('Pages')}><button type="button" aria-label={t('Previous page')} onPointerDown={jellyPress} disabled={disabled||index===0} onClick={()=>onChange(index-1)}><PageIcon name="left"/></button><button type="button" className="page-count" aria-label={t('Manage pages')} disabled={disabled} onPointerDown={jellyPress} onClick={onManage}><PageIcon name="pages"/><span><strong>{index+1}</strong><span aria-hidden="true"> / </span>{total}</span></button><button type="button" aria-label={t('Next page')} onPointerDown={jellyPress} disabled={disabled||index>=total-1} onClick={()=>onChange(index+1)}><PageIcon name="right"/></button></nav>;
}
// Small pills under the canvas: page switcher and page manager, plus the canvas size menu.
const formats=[['square','1:1',[6,6,12,12]],['portrait','4:5',[6.5,5,11,14]],['story','9:16',[8,3.5,8,17]],['wide','16:9',[3.5,8,17,8]],['appstore','App Store',[8.5,2.5,7,19],'Store']];
export function EditorContextRow({index,count,onPage,onManage,disabled=false,ratio,onRatio,effectPlaying=false,onEffectPlay}){
  const sizeButton=useRef(null),[sizeOpen,setSizeOpen]=useState(false),current=formats.find(([key])=>key===ratio)??formats[0];
  return <div className="editor-context-row">
    {count>1&&<PageNavigation index={index} count={count} onChange={onPage} onManage={onManage} disabled={disabled}/>}
    <button className="merge-action" type="button" disabled={disabled} onPointerDown={jellyPress} onClick={onManage}><PageIcon name="pages"/>{t(count>1?'Pages':'Page')}</button>
    {onRatio&&<button ref={sizeButton} className="merge-action size-action" type="button" aria-haspopup="menu" aria-expanded={sizeOpen} aria-label={t('Canvas size')+', '+t(current[1])} onPointerDown={jellyPress} onClick={()=>setSizeOpen(!sizeOpen)}><FormatGlyph box={current[2]}/>{t(current[3]??current[1])}</button>}
    {/* Watch the page's effect without opening the Effects panel. */}
    {onEffectPlay&&<button className="merge-action effect-play-action" type="button" aria-pressed={effectPlaying} aria-label={t(effectPlaying?'Stop effect preview':'Play effect')} title={t(effectPlaying?'Stop effect preview':'Play effect')} onPointerDown={jellyPress} onClick={onEffectPlay}><PageIcon name={effectPlaying?'stop':'play'}/></button>}
    {sizeOpen&&<Picker anchor={sizeButton} label={t('Canvas size')} className="size-picker" onClose={()=>setSizeOpen(false)}>
      <div className="size-picker-options" role="menu">{formats.map(([key,label,box])=><button key={key} type="button" role="menuitemradio" aria-checked={key===ratio} onClick={()=>{onRatio(key);setSizeOpen(false);}}><FormatGlyph box={box}/><span>{t(label)}</span></button>)}</div>
    </Picker>}
  </div>;
}
function FormatGlyph({box:[x,y,w,h]}){return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x={x} y={y} width={w} height={h} rx="2"/></svg>;}
export function pageSwipeMargin(preview,event){
  if(event.target.closest('button,input,textarea,a,.artboard-frame,.video-timeline,.preview-zoom,.editor-context-row'))return false;
  const artboard=preview.querySelector('.artboard');
  const bounds=artboard?.getBoundingClientRect();
  if(!bounds||event.clientY<bounds.top||event.clientY>bounds.bottom)return false;
  const canvas=artboard.querySelector('.artboard-frame')?.getBoundingClientRect();
  return canvas&&(event.clientX<canvas.left||event.clientX>canvas.right||event.clientY<canvas.top||event.clientY>canvas.bottom);
}

export function usePageSwipe({index,count,onPage,onTap,disabled}){
  const gesture=useRef(null);
  return {
    onPointerDown:event=>{
      if(disabled||count<2||!event.isPrimary||event.button!==0||!pageSwipeMargin(event.currentTarget,event))return;
      gesture.current={id:event.pointerId,x:event.clientX,y:event.clientY};
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerUp:event=>{
      const start=gesture.current;
      if(start?.id!==event.pointerId)return;
      gesture.current=null;
      const x=event.clientX-start.x,y=event.clientY-start.y;
      if(Math.abs(x)>=40&&Math.abs(x)>Math.abs(y)*1.35){
        const next=index+(x<0?1:-1);
        if(next>=0&&next<count)onPage(next);
      }else if(Math.hypot(x,y)<8)onTap();
    },
    onPointerCancel:()=>{gesture.current=null;},
    onLostPointerCapture:()=>{gesture.current=null;}
  };
}

const adjustIcons={
  brightness:<><circle cx="12" cy="12" r="4"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17m10-10 1.4-1.4"/></>,
  contrast:<><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor"/></>,
  saturation:<path d="M12 3.5c-3 4-6.5 7.2-6.5 10.7a6.5 6.5 0 0 0 13 0c0-3.5-3.5-6.7-6.5-10.7Z"/>,
  warmth:<path d="M10 5a2 2 0 0 1 4 0v8.6a4 4 0 1 1-4 0ZM12 9v7"/>,
};
// Shadow, after Keynote (drop/contact/curved), Canva (glow, page lift) and Photoroom (separate
// softness and intensity, direction by dragging on a preview): pick a look, then move the light.
const shadowLooks=[['none','None'],['soft','Soft'],['hard','Hard'],['lift','Floating'],['contact','Contact'],['curved','Curved'],['long','Long'],['glow','Glow'],['reflection','Reflection']];
const shadowColours=['#000000','#2a1d45','#0b2a5c','#0a84ff','#af52de','#ff2d55','#ff9500','#30d158','#ffffff'];
export const shadowDefaults=settings=>({...(settings?.device==='flat'?{shadow:38,shadowAngle:0}:{shadow:55,shadowAngle:45}),shadowStyle:'soft',shadowSoftness:undefined,shadowDistance:undefined,shadowColor:undefined});
const reduceMotion=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// CSS stand-in of the canvas shadow, same proportions as shadow-look.js, for tiles and the stage.
function miniShadow(look,width,height){
  const unit=Math.sqrt(width*height),a=(look.angle+90)*Math.PI/180,x=Math.cos(a),y=Math.sin(a),alpha=Math.min(1,Math.max(.35,look.strength/100)*(look.style==='contact'||look.style==='curved'?1.5:1));
  const rgba=(k)=>{const n=parseInt(look.color.slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${(alpha*k).toFixed(2)})`;};
  const blur=k=>(unit*k).toFixed(1)+'px';
  if(look.style==='none')return {card:{}};
  // Reflection: a fading mirror of the card on the floor just below it.
  if(look.style==='reflection')return {card:{},extras:[{className:'shade-reflect',style:{width,height:height*.55,left:'50%',top:`calc(50% + ${(height/2+1+height*.55/2+look.distance/100*height*.04).toFixed(1)}px)`,opacity:(.25+look.strength/100*.45).toFixed(2)}}]};
  if(look.style==='glow')return {card:{boxShadow:`0 0 ${blur(.04+look.softness/100*.3)} ${blur(.03)} ${rgba(1)}`}};
  if(look.style==='long'){const reach=unit*(.15+look.distance/100*.7);return {card:{boxShadow:Array.from({length:12},(_,i)=>{const d=reach*(i+1)/12;return `${(x*d).toFixed(1)}px ${(y*d).toFixed(1)}px ${(look.softness/100*3).toFixed(1)}px ${rgba(.5*(1-i/13))}`;}).join(',')}};}
  // Ground shapes are exaggerated a little so they read at thumbnail size.
  if(look.style==='contact'){const depth=contactDepth(width,height,look.distance)*1.8;return {card:{},extras:[{className:'shade-ground',style:{width:width*1.02,height:depth*2,left:`calc(50% + ${(x*width*.16*look.distance/100).toFixed(1)}px)`,top:`calc(50% + ${(height/2+depth*.45).toFixed(1)}px)`,filter:`blur(${Math.max(1,unit*(.012+look.softness/100*.07)).toFixed(1)}px)`,background:rgba(1)}}]};}
  if(look.style==='curved')return {card:{},extras:[-1,1].map(side=>({className:'shade-curl',style:{width:width*.52,height:Math.max(4,height*.1),left:`calc(50% + ${(side*width*.27).toFixed(1)}px)`,top:`calc(50% + ${(height/2+height*.03+height*.05*look.distance/100).toFixed(1)}px)`,rotate:side*(3+look.distance/100*6)+'deg',filter:`blur(${Math.max(1,unit*(.015+look.softness/100*.05)).toFixed(1)}px)`,background:rgba(1)}}))};
  const offset=unit*look.distance/100*.25;
  return {card:{boxShadow:`${(x*offset).toFixed(1)}px ${(y*offset).toFixed(1)}px ${blur(look.softness/100*.24)} ${rgba(.8)}`}};
}
function MiniScene({look,width,height,className}){
  const {card,extras=[]}=miniShadow(look,width,height);
  return <span className={className} aria-hidden="true">{extras.map((extra,i)=><i key={i} className={extra.className} style={extra.style}/>)}<b className="shade-card" style={{width,height,...card}}/></span>;
}
// The light: drag the sun anywhere on the stage. The shadow falls away from it; the further the
// sun from the centre, the longer the shadow. Snaps to the centre and to every 45°.
function LightStage({look,disabled,onChange}){
  const ref=useRef(null),last=useRef(null),[active,setActive]=useState(false);
  const [size,setSize]=useState({width:220,height:150});
  useEffect(()=>{const node=ref.current;if(!node)return;const observer=new ResizeObserver(()=>setSize({width:node.clientWidth||220,height:node.clientHeight||150}));observer.observe(node);return ()=>observer.disconnect();},[]);
  const rx=Math.max(40,size.width/2-20),ry=Math.max(30,size.height/2-20),inner=.42,light=(look.angle+90)*Math.PI/180-Math.PI;
  const reach=inner+(1-inner)*look.distance/100,sun={x:Math.cos(light)*rx*reach,y:Math.sin(light)*ry*reach};
  const directional=!disabled&&look.style!=='glow'&&look.style!=='reflection';
  function place(event){
    const r=ref.current.getBoundingClientRect(),dx=(event.clientX-r.left-r.width/2)/rx,dy=(event.clientY-r.top-r.height/2)/ry;
    let distance=Math.round(Math.max(0,Math.min(1,(Math.hypot(dx,dy)-inner)/(1-inner)))*100),angle=Math.round((Math.atan2(dy,dx)*180/Math.PI+90+360)%360);
    const snap=Math.round(angle/45)*45%360,near=Math.min(Math.abs(snap-angle),360-Math.abs(snap-angle))<6;if(near)angle=snap;
    if(distance<4)distance=0;
    const stop=near?'a'+snap:'s'+Math.floor(angle/15);
    if(stop!==last.current){if(last.current!==null){detentClick();hapticSelection();}last.current=stop;}
    onChange({shadowAngle:angle,shadowDistance:distance});
  }
  const stopDrag=()=>{last.current=null;setActive(false);};
  return <div ref={ref} className="shade-stage" role="slider" aria-label={t('Light position')} aria-valuemin={0} aria-valuemax={359} aria-valuenow={look.angle} aria-valuetext={`${look.angle}°, ${look.distance}%`} aria-disabled={!directional||undefined} tabIndex={directional?0:-1} data-active={active||undefined}
    onPointerDown={event=>{if(!directional)return;unlockClick();event.currentTarget.setPointerCapture(event.pointerId);setActive(true);place(event);}}
    onPointerMove={event=>{if(active&&event.currentTarget.hasPointerCapture(event.pointerId))place(event);}}
    onPointerUp={stopDrag} onPointerCancel={stopDrag}
    onKeyDown={event=>{if(!directional)return;const turn={ArrowLeft:-5,ArrowRight:5}[event.key],push={ArrowUp:5,ArrowDown:-5}[event.key];
      if(turn){event.preventDefault();onChange({shadowAngle:(look.angle+turn+360)%360});}else if(push){event.preventDefault();onChange({shadowDistance:Math.max(0,Math.min(100,look.distance+push))});}}}>
    <svg className="shade-stage-guide" viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
      <ellipse cx={size.width/2} cy={size.height/2} rx={rx} ry={ry}/>
      <ellipse className="shade-stage-inner" cx={size.width/2} cy={size.height/2} rx={rx*inner} ry={ry*inner}/>
      {[0,45,90,135,180,225,270,315].map(mark=>{const m=mark*Math.PI/180;return <circle key={mark} className="shade-stage-dot" cx={size.width/2+Math.cos(m)*rx} cy={size.height/2+Math.sin(m)*ry} r="1.6"/>;})}
      {directional?<line x1={size.width/2+sun.x} y1={size.height/2+sun.y} x2={size.width/2} y2={size.height/2}/>:null}
    </svg>
    <MiniScene className="shade-stage-scene" look={look} width={36} height={50}/>
    <span className="shade-sun" data-hidden={!directional||undefined} style={{left:`calc(50% + ${sun.x.toFixed(1)}px)`,top:`calc(50% + ${sun.y.toFixed(1)}px)`}} aria-hidden="true">
      <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M12 3.2v2M12 18.8v2M3.2 12h2M18.8 12h2M5.8 5.8l1.4 1.4M16.8 16.8l1.4 1.4M5.8 18.2l1.4-1.4M16.8 7.2l1.4-1.4"/></svg>
    </span>
  </div>;
}
// Slim iOS volume-style capsule: drag up or down anywhere on it; shows its value while held.
function SlimBar({value,label,icon,disabled,onChange}){
  const drag=useRef(null),[active,setActive]=useState(false);
  function move(event){const g=drag.current;if(!g)return;
    const next=Math.round(Math.max(0,Math.min(100,g.value+(g.y-event.clientY)/g.height*100)));
    if(next!==g.last){if(Math.floor(next/10)!==Math.floor(g.last/10)||next===0||next===100)hapticSelection();g.last=next;onChange(next);}}
  const end=()=>{drag.current=null;setActive(false);};
  return <div className="shade-bar" role="slider" aria-orientation="vertical" aria-label={t(label)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-valuetext={value+'%'} aria-disabled={disabled||undefined} tabIndex={disabled?-1:0} data-active={active||undefined}
    onPointerDown={event=>{if(disabled)return;event.currentTarget.setPointerCapture(event.pointerId);drag.current={y:event.clientY,value,last:value,height:event.currentTarget.querySelector('.shade-bar-track').getBoundingClientRect().height};setActive(true);}}
    onPointerMove={move} onPointerUp={end} onPointerCancel={end}
    onKeyDown={event=>{if(disabled)return;const step={ArrowUp:5,ArrowRight:5,ArrowDown:-5,ArrowLeft:-5,PageUp:10,PageDown:-10}[event.key];if(step){event.preventDefault();onChange(Math.max(0,Math.min(100,value+step)));}}}>
    <output className="shade-bar-value" aria-hidden="true">{value}</output>
    <span className="shade-bar-track"><span className="shade-bar-fill" style={{blockSize:value+'%'}}/></span>
    <svg className="shade-bar-icon" viewBox="0 0 24 24" aria-hidden="true">{icon}</svg>
  </div>;
}
const strengthIcon=<><rect x="4" y="4" width="11" height="11" rx="2.5"/><path d="M9 19h8.5a2.5 2.5 0 0 0 2.5-2.5V8" opacity=".55"/></>;
const softnessIcon=<><circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r="7.5" strokeDasharray="1.5 3"/></>;
export function ShadowInspector({settings,update,onDone}){
  const root=useRef(null),[view,setView]=useState('main');
  const defaults=shadowDefaults(settings),look=shadowParams({...defaults,...Object.fromEntries(Object.entries(settings).filter(([,value])=>value!==undefined))}),none=look.style==='none';
  const changed=look.style!=='soft'||look.strength!==defaults.shadow||look.angle!==defaults.shadowAngle||settings.shadowSoftness!=null||settings.shadowDistance!=null||settings.shadowColor!=null;
  const go=next=>switchPanel(root.current,()=>setView(next));
  function choose(style){if(style===look.style)return;hapticSelection();
    // A new look starts from its own softness and distance; colour carries over except into/out of Glow.
    const glowSwap=(style==='glow')!==(look.style==='glow');
    update({shadowStyle:style,shadowSoftness:undefined,shadowDistance:undefined,...(glowSwap?{shadowColor:undefined}:{}),...(style!=='none'&&!settings.shadow?{shadow:defaults.shadow}:{})});}
  return <section ref={root} className="tune-panel shadow-panel" aria-label={t('Shadow')}>
    <PanelHeader title={view==='colour'?'Shadow colour':'Shadow'} onBack={view==='main'?onDone:()=>go('main')} onDone={view==='main'?onDone:()=>go('main')} actions={view==='main'?<button type="button" className="tune-text" disabled={!changed} onClick={()=>update(defaults)}>{t('Reset')}</button>:null}/>
    {view==='colour'?<div className="text-colour-panel"><ColorPicker compact value={look.color} onChange={shadowColor=>update({shadowColor})} onClose={()=>go('main')}/></div>:<>
    <div className="shade-looks" role="radiogroup" aria-label={t('Shadow style')}>{shadowLooks.map(([key,label])=><button key={key} type="button" role="radio" aria-checked={look.style===key} onClick={()=>choose(key)}>
      {key==='none'?<span className="shade-tile shade-tile-none" aria-hidden="true"><b className="shade-card" style={{width:20,height:27}}/><svg viewBox="0 0 24 24"><path d="M5 19 19 5"/></svg></span>
        :<MiniScene className="shade-tile" look={shadowParams({...look,style:undefined,shadowStyle:key,shadow:Math.max(55,look.strength),shadowAngle:look.angle,shadowColor:key===look.style||(key!=='glow'&&look.style!=='glow')?settings.shadowColor:undefined})} width={20} height={27}/>}
      <small>{t(label)}</small></button>)}</div>
    <div className="shade-main" data-disabled={none||undefined}>
      <LightStage look={look} disabled={none} onChange={update}/>
      <SlimBar label="Shadow intensity" icon={strengthIcon} value={look.strength} disabled={none} onChange={shadow=>update({shadow})}/>
      <SlimBar label="Softness" icon={softnessIcon} value={look.softness} disabled={none} onChange={shadowSoftness=>update({shadowSoftness})}/>
    </div>
    <QuickColours label="Shadow colour" colours={shadowColours} value={look.color} disabled={none} onChange={shadowColor=>update({shadowColor})} onMore={()=>go('colour')}/>
    </>}
  </section>;
}
export function AdjustInspector({settings,update,onDone,disabled=false}){
  const items=[['brightness','Brightness','#ff9f0a'],['contrast','Contrast','#8e9aaf'],['saturation','Saturation','#bf5af2'],['warmth','Warmth','#ff6b4a']].map(([key,label,tint])=>({key,label,tint,icon:adjustIcons[key],min:-100,max:100,initial:0,value:settings[key]??0,disabled,onChange:value=>update({[key]:value})}));
  return <TunePanel title="Adjust" items={items} onDone={onDone} onReset={()=>update({brightness:0,contrast:0,saturation:0,warmth:0})}/>;
}
export function ToolsSheet({onClose,onInsert,getCanvasRect}){
  const dialog=useRef(null),closing=useRef(false),drag=useRef(null),[ghost,setGhost]=useState(null),[pending,setPending]=useState(null),[group,setGroup]=useState(()=>{try{return assetGroups.some(([key])=>key===sessionStorage.getItem('mockify.assetGroup'))?sessionStorage.getItem('mockify.assetGroup'):assetGroups[0][0];}catch{return assetGroups[0][0];}});
  function chooseGroup(key){setGroup(key);try{sessionStorage.setItem('mockify.assetGroup',key);}catch{}}
  const native='popover' in HTMLElement.prototype;
  useLayoutEffect(()=>{const element=dialog.current;const source=document.querySelector('[data-tool="tools"]');native?element.showPopover(source?{source}:undefined):element.show();const escape=event=>{if(event.key==='Escape'){event.preventDefault();close();}};document.addEventListener('keydown',escape);return()=>document.removeEventListener('keydown',escape);},[]);
  useLayoutEffect(()=>{const outside=event=>{if(!dialog.current.contains(event.target)&&!event.target.closest('[data-tool="tools"]'))close();};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);},[]);
  async function close(){if(closing.current)return;closing.current=true;const element=dialog.current;if(!matchMedia('(prefers-reduced-motion: reduce)').matches){try{await element.animate([{translate:'0 0',opacity:1},{translate:'0 100%',opacity:.5}],{duration:180,easing:'ease-in',fill:'forwards'}).finished;}catch{}}native?element.hidePopover():element.close();onClose();}
  async function insert(kind,point){if(pending)return;setPending(kind);if(await onInsert(kind,point)!==false)close();else setPending(null);}
  function begin(event,kind){if(event.button!==0||pending)return;event.currentTarget.setPointerCapture(event.pointerId);drag.current={kind,x:event.clientX,y:event.clientY,moved:false,pointer:event.pointerId};}
  function move(event){const state=drag.current;if(!state||state.pointer!==event.pointerId)return;if(Math.hypot(event.clientX-state.x,event.clientY-state.y)>6)state.moved=true;if(state.moved)setGhost({kind:state.kind,x:event.clientX,y:event.clientY});}
  function end(event,cancel=false){const state=drag.current;if(!state||state.pointer!==event.pointerId)return;drag.current=null;setGhost(null);if(!cancel&&state.moved){const rect=getCanvasRect();if(rect&&event.clientX>=rect.left&&event.clientX<=rect.right&&event.clientY>=rect.top&&event.clientY<=rect.bottom)insert(state.kind,{x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.height});}if(state.moved)event.currentTarget.dataset.suppressClick='true';}
  return <dialog ref={dialog} popover={native?'manual':undefined} className="merge-sheet bottom-sheet tools-sheet" aria-labelledby="tools-title"><span className="merge-grabber" aria-hidden="true"/><header className="merge-heading"><span/><h2 id="tools-title">{t('Assets')}</h2><button type="button" autoFocus onClick={close}>{t('Done')}</button></header><div className="ios-segment asset-groups" role="radiogroup" aria-label={t('Asset category')} style={{'--count':assetGroups.length,'--segment':assetGroups.findIndex(([key])=>key===group)}}>{assetGroups.map(([key,label])=><button key={key} type="button" role="radio" aria-checked={group===key} onClick={()=>chooseGroup(key)}>{t(label)}</button>)}</div><div className="asset-library-grid">{assetLibrary.filter(asset=>asset.group===group).map(asset=><button type="button" className="asset-library-card" key={asset.id} disabled={!!pending} aria-label={t(asset.name)} title={t(asset.name)} onPointerDown={event=>begin(event,asset.id)} onPointerMove={move} onPointerUp={event=>end(event)} onPointerCancel={event=>end(event,true)} onLostPointerCapture={event=>end(event,true)} onClick={event=>{if(event.currentTarget.dataset.suppressClick){delete event.currentTarget.dataset.suppressClick;return;}insert(asset.id);}}><span><img src={assetPreview(asset.id)} alt="" draggable={false}/></span><small>{t(asset.name)}</small></button>)}</div>{ghost&&<img className="asset-drag-ghost" src={assetPreview(ghost.kind)} alt="" draggable={false} style={{left:ghost.x,top:ghost.y}}/>}</dialog>;
}
export function PagesSheet({project,onApply,onClose,renderPreview}){
  const dialog=useRef(null),[draft,setDraft]=useState(()=>ensurePages(project)),page=pageFor(draft),index=draft.pageIndex??0;
  const visiblePages=draft.pages.map((page,index)=>({page,index})).filter(item=>item.page.keepEmpty||item.page.objects.length||item.page.photo||item.index===index||(item.page.settings.layers??[]).some(layer=>layer.type==='text'));
  const pageNumbers=new Map(visiblePages.map(({index},i)=>[index,i+1]));
  const choices=pageMediaChoices(draft),currentMedia=choices.filter(choice=>choice.pageIndex===index);
  const otherMedia=choices.filter(choice=>choice.pageIndex!==index);
  const closing=useRef(false),rail=useRef(null),hold=useRef(null),[newPageId,setNewPageId]=useState(null),[pageMenu,setPageMenu]=useState(null);
  useLayoutEffect(()=>{dialog.current.showModal();},[]);
  useEffect(()=>{const cancel=()=>{clearTimeout(hold.current?.timer);hold.current?.source?.removeAttribute('data-holding');hold.current=null;};window.addEventListener('blur',cancel);return()=>{cancel();window.removeEventListener('blur',cancel);};},[]);
  useLayoutEffect(()=>{if(newPageId)rail.current?.querySelector('[data-new="true"]')?.scrollIntoView({block:'nearest',inline:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});},[newPageId]);
  function cancelHold(){clearTimeout(hold.current?.timer);hold.current?.source?.removeAttribute('data-holding');}
  function openActions(source,id){cancelHold();setPageMenu({id,anchor:{current:source}});}
  function beginHold(event,id){
    if(event.button!==0)return;cancelHold();const source=event.currentTarget,state={x:event.clientX,y:event.clientY,fired:false,id,source};
    state.timer=setTimeout(()=>{state.fired=true;source.dataset.holding='true';},450);hold.current=state;
  }
  function moveHold(event){const state=hold.current;if(state&&Math.hypot(event.clientX-state.x,event.clientY-state.y)>8){state.fired=false;cancelHold();}}
  function endHold(event,id){const state=hold.current;cancelHold();if(event.button===2||state?.id===id&&state.fired){event.preventDefault();const source=event.currentTarget;setTimeout(()=>{if(source.isConnected&&!closing.current)openActions(source,id);},0);}}
  function choosePage(actual,id){cancelHold();if(hold.current?.id===id&&hold.current.fired){hold.current=null;return;}setPageMenu(null);setDraft(prior=>selectPage(prior,actual));}
  function createPage(){setPageMenu(null);cancelHold();const next=addPage(draft);setNewPageId(pageFor(next).id);setDraft(next);}
  function removePage(id){setPageMenu(null);setDraft(prior=>{const target=prior.pages.findIndex(item=>item.id===id);return target<0?prior:deletePage(prior,target);});requestAnimationFrame(()=>dialog.current?.querySelector('.page-actions')?.focus({preventScroll:true}));}
  async function close(apply=false){if(closing.current)return;closing.current=true;setPageMenu(null);cancelHold();const element=dialog.current;if(!matchMedia('(prefers-reduced-motion: reduce)').matches){try{await element.animate([{translate:'0 0',opacity:1},{translate:'0 100%',opacity:.5}],{duration:180,easing:'ease-in',fill:'forwards'}).finished;}catch{}}if(apply)onApply(finishPages(draft));element.close();}
  function extractMedia(ids){
    setPageMenu(null);
    setDraft(prior=>ids.reduceRight((next,id)=>assignObject(next,page.id,id,false),prior));
  }
  function moveHere(event,id){
    const keyboard=event.detail===0;
    setDraft(prior=>assignObject(prior,page.id,id));
    if(keyboard)requestAnimationFrame(()=>dialog.current?.querySelector('.page-media-current [aria-pressed="true"]')?.focus({preventScroll:true}));
  }
  function mediaTile(choice,i,move=false){
    const origin=t('Page')+' '+pageNumbers.get(choice.pageIndex);
    const label=t(choice.source.kind==='video'?'Video':'Image')+' '+(i+1);
    const selected=page.settings.selectedLayerId===choice.id;
    return <button type="button" className="merge-image-choice" key={choice.id}
      aria-label={move?t('Move to this page')+' · '+origin+' · '+label:label}
      aria-pressed={move?undefined:selected}
      onClick={move?event=>moveHere(event,choice.id):()=>setDraft(prior=>selectObject(prior,choice.id))}>
      <span className="merge-source-art">
        {choice.source.kind==='video'?<video src={choice.source.url} muted playsInline preload="metadata" aria-hidden="true"/>
          :<img src={choice.source.url} alt="" loading="lazy" draggable={false}/>}
        {(move||selected)&&<span className="merge-check"><PageIcon name={move?'plus':'check'}/></span>}
      </span>
      {move&&<span className="merge-media-origin">{origin}</span>}
    </button>;
  }
  return <dialog ref={dialog} className="merge-sheet bottom-sheet pages-sheet" closedby="any" onClick={event=>dismissBackdrop(event,()=>close())} aria-labelledby="pages-title" onClose={onClose} onCancel={event=>{event.preventDefault();close();}}><form method="dialog" onSubmit={event=>{event.preventDefault();close(true);}}>
    <span className="merge-grabber" aria-hidden="true"/><header className="merge-heading"><button type="button" className="ios-text-back" onClick={()=>close()}>{t('Cancel')}</button><h2 id="pages-title">{t('Page')}</h2><button type="submit" className="ios-text-done">{t('Done')}</button></header>
    <div ref={rail} className="merge-page-rail" role="group" aria-label={t('Select a page')} onScroll={cancelHold}>{visiblePages.map(({page:item,index:actual},i)=><button type="button" key={item.id} className={'merge-page-card'+(!('CSSStartingStyleRule' in window)?' page-entry-fallback':'')} data-new={item.id===newPageId?'true':undefined} aria-label={t('Page')+' '+(i+1)} aria-pressed={actual===index} aria-haspopup="menu" onPointerDown={event=>beginHold(event,item.id)} onPointerMove={moveHold} onPointerUp={event=>endHold(event,item.id)} onPointerCancel={()=>{cancelHold();hold.current=null;}} onContextMenu={event=>event.preventDefault()} onKeyDown={event=>{if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){event.preventDefault();openActions(event.currentTarget,item.id);}}} onClick={()=>choosePage(actual,item.id)}><span className="merge-page-art">{renderPreview(draft,actual)}</span><span>{i+1}{item.objects.length>1&&<small>{item.objects.length}</small>}</span></button>)}<button type="button" className="merge-page-card merge-new-page" aria-label={t('New page')} onPointerDown={jellyPress} onClick={createPage}><span className="merge-page-art"><PageIcon name="plus"/></span><span>{t('New page')}</span></button></div>
    <div className="merge-section-heading">
      <h3 id="page-media-title">{t('On this page')}</h3>
      <div className="page-heading-actions">
        <button type="button" disabled={currentMedia.length<2} aria-label={t('Split into pages')} onClick={()=>extractMedia(currentMedia.slice(1).map(choice=>choice.id))}><PageIcon name="split"/>{t('Split')}</button>
        <button type="button" className="page-actions" aria-label={t('Page actions')} aria-haspopup="menu" aria-expanded={!!pageMenu} onClick={event=>openActions(event.currentTarget,page.id)}><SelectionIcon name="more"/></button>
      </div>
    </div>
    {currentMedia.length?<div className="merge-image-grid page-media-current" role="group" aria-labelledby="page-media-title">{currentMedia.map((choice,i)=>mediaTile(choice,i))}</div>
      :<p className="page-media-empty">{t('No images on this page.')}</p>}
    {otherMedia.length>0&&<>
      <div className="merge-section-heading page-media-next"><h3 id="page-move-title">{t('Move from another page')}</h3></div>
      <div className="merge-image-grid" role="group" aria-labelledby="page-move-title">{otherMedia.map((choice,i)=>mediaTile(choice,i,true))}</div>
    </>}
  </form>{pageMenu&&<Picker menu anchor={pageMenu.anchor} placement="above" label={t('Page actions')} className="action-menu page-context-menu" onClose={()=>setPageMenu(null)}>
    {pageMenu.id===page.id&&currentMedia.length>1&&<button type="button" disabled={!currentMedia.some(choice=>choice.id===page.settings.selectedLayerId)} onClick={()=>extractMedia([page.settings.selectedLayerId])}><PageIcon name="split"/><span>{t('Move to new page')}</span></button>}
    <button type="button" className="destructive" onClick={()=>removePage(pageMenu.id)}><SelectionIcon name="trash"/><span>{t('Delete page')}</span></button>
  </Picker>}</dialog>;
}
