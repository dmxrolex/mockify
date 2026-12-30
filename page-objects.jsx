import {isAssetFrame,innerBox} from './asset-library.js';
import React,{useLayoutEffect,useRef,useState} from 'react';
import {flushSync} from 'react-dom';
import {t} from './i18n.js';
import {pageObjectGeometry,ratios} from './render.js';
import {pageScene,selectObject,changePage,toggleObjectFrame,objectSettings,setObjectBorder} from './page-model.js';
import ImageHandles from './image-editor.jsx';
export function toggleFrameAtCurrentSize(project,id){
  const before=pageScene(project),object=before.settings.pageObjects.find(item=>item.id===id);if(!object)return project;
  const media=before.source[object.index],[width,height]=ratios[before.settings.ratio],old=pageObjectGeometry(before.settings,media,width,height,object);
  let next=toggleObjectFrame(project,id),after=pageScene(next),target=after.settings.pageObjects.find(item=>item.id===id),box=pageObjectGeometry(after.settings,media,width,height,target);
  next=changePage(selectObject(next,id),{scale:Math.max(10,Math.min(1000,target.pose.scale*old.height/Math.max(1,box.height)))});
  after=pageScene(next);target=after.settings.pageObjects.find(item=>item.id===id);box=pageObjectGeometry(after.settings,media,width,height,target);
  return changePage(next,{x:target.pose.x+(old.cx-box.cx)/width*100,y:target.pose.y+(old.cy-box.cy)/height*100});
}
// The share of an object's height taken by its photo (frames and borders add a margin around it).
const photoShare=pose=>pose.device==='flat'&&pose.frameAspect&&pose.assetKind&&pose.assetKind!=='photo'?innerBox(pose.assetKind,pose,pose.frameAspect*1000,1000).height/1000:1;
// Apply a Borders choice, then rescale and recentre so the photo itself keeps its size and place.
export function applyBorderAtCurrentSize(project,id,choice,width){
  const before=pageScene(project),object=before.settings.pageObjects.find(item=>item.id===id);if(!object)return project;
  const media=before.source[object.index],[w,h]=ratios[before.settings.ratio],old=pageObjectGeometry(before.settings,media,w,h,object),oldPhoto=old.height*photoShare(object.pose);
  let next=selectObject(setObjectBorder(project,id,choice,{width}),id),after=pageScene(next),target=after.settings.pageObjects.find(item=>item.id===id),box=pageObjectGeometry(after.settings,media,w,h,target);
  next=changePage(next,{scale:Math.max(10,Math.min(1000,target.pose.scale*oldPhoto/Math.max(1,box.height*photoShare(target.pose))))});
  after=pageScene(next);target=after.settings.pageObjects.find(item=>item.id===id);box=pageObjectGeometry(after.settings,media,w,h,target);
  return changePage(next,{x:target.pose.x+(old.cx-box.cx)/w*100,y:target.pose.y+(old.cy-box.cy)/h*100});
}
// Fit: the whole object as large as the canvas allows, centred and straight. Fill: it covers the
// canvas edge to edge (the canvas crops what spills over). Works for photos, borders and frames.
export function fitObjectToCanvas(project,id,mode='fit'){
  const scene=pageScene(project),object=scene.settings.pageObjects.find(item=>item.id===id);if(!object)return project;
  const media=scene.source[object.index],[width,height]=ratios[scene.settings.ratio];
  const pose={...object.pose,x:0,y:0,roll:0,scale:100,autoLayout:false},box=pageObjectGeometry(scene.settings,media,width,height,{...object,pose});
  const factor=(mode==='fill'?Math.max:Math.min)(width/Math.max(1,box.width),height/Math.max(1,box.height));
  return changePage(selectObject(project,id),{x:0,y:0,roll:0,autoLayout:false,scale:Math.max(10,Math.min(1000,100*factor))});
}
export default function PageObjects({settings,sources,onSelect,onDeselect,onUpdate,onDuplicate,onRemove,onFrame,onEdges,onShadow,onFill,onFillSpot,onDropIntoFrame,onCrop,onPattern,onCutout,onRestoreCutout,onPopOut,onReplace,orbit=false}){
  const root=useRef(null),[bounds,setBounds]=useState({width:0,height:0}),[frameId,setFrameId]=useState(null),[dropId,setDropId]=useState(null);
  useLayoutEffect(()=>{const element=root.current,observer=new ResizeObserver(()=>flushSync(()=>setBounds({width:element.clientWidth,height:element.clientHeight})));observer.observe(element);return()=>observer.disconnect();},[]);
  const objects=settings.pageObjects??[];
  function targetAt(point,sourceId){
    if(!point)return null;const rect=root.current.getBoundingClientRect();
    return [...objects].reverse().find(object=>{if(object.id===sourceId||!isAssetFrame(object.pose))return false;const box=pageObjectGeometry(settings,sources[object.index],bounds.width,bounds.height,object),dx=point.x-rect.left-box.cx,dy=point.y-rect.top-box.cy,x=dx*Math.cos(box.angle)+dy*Math.sin(box.angle),y=-dx*Math.sin(box.angle)+dy*Math.cos(box.angle);return Math.abs(x)<box.width/2&&Math.abs(y)<box.height/2;});
  }
  const showSelection=objects.filter(object=>!object.pose.hideDevice).length+(settings.layers??[]).filter(layer=>layer.type==='text'&&layer.enabled!==false&&layer.text?.trim()).length>1;
  return <div ref={root} className="page-object-targets">{objects.map((object,index)=>{
    const media=sources[object.index];if(!media||object.pose.hideDevice)return null;
    const selected=settings.selectedLayerId===object.id;
    return <ImageHandles key={object.id} objectId={object.id} orbit={orbit&&selected&&object.pose.device!=='flat'} settings={{...objectSettings(settings,object.pose),hitOrder:2+(settings.layers??[]).findIndex(layer=>layer.id===object.id)*2,locked:object.pose.locked??false,layers:undefined,selectedLayerId:selected?'device':null}} media={media} onFill={isAssetFrame(object.pose)?event=>onFill(object.id,event.currentTarget):undefined} onDragOver={!object.pose.assetKind?point=>setDropId(targetAt(point,object.id)?.id??null):undefined} onDrop={!object.pose.assetKind?point=>{const target=targetAt(point,object.id);if(target)onDropIntoFrame(object.id,target.id);}:undefined} frameSelected={selected&&frameId===object.id} hideOutline={!showSelection&&!object.pose.assetKind&&object.pose.locked===true} onMore={[...(onReplace&&(!object.pose.assetKind||object.pose.assetKind==='border'||object.pose.assetKind==='phone')&&!object.pose.assetEmpty?[{label:media.kind==='video'?'Replace video':'Replace image',icon:'replace',action:()=>onReplace(object.id,media.kind)}]:[]),...(onPopOut&&media.kind==='image'&&!object.pose.assetKind&&!object.pose.imagePattern?[{label:'Pop out',icon:'popout',action:()=>onPopOut(object.id)}]:[]),...(onCutout&&media.kind==='image'&&object.pose.device==='flat'&&object.pose.assetKind!=='photo'&&!object.pose.imagePattern?[object.pose.cutoutOf?{label:'Restore background',icon:'restore',action:()=>onRestoreCutout(object.id)}:{label:'Remove background',icon:'cutout',premium:true,action:()=>onCutout(object.id)}]:[]),...(!object.pose.assetKind&&media.kind==='image'?[{label:object.pose.imagePattern?'Image pattern':'Repeat image',icon:'pattern',disabled:object.pose.locked,action:()=>onPattern(object.id)}]:[]),...(!object.pose.imagePattern&&!object.pose.assetKind&&object.pose.device==='flat'?[{label:'Crop',icon:'crop',action:()=>onCrop(object.id)}]:[]),...(object.pose.device==='flat'&&!isAssetFrame(object.pose)?[{label:'Corners',icon:'corners',action:()=>onEdges(object.id)}]:[]),{label:'Bring to front',icon:'front',action:()=>onUpdate(object.id,{_stack:'front'})},{label:'Send to back',icon:'back',action:()=>onUpdate(object.id,{_stack:'back'})}]} onSelectFrame={!object.pose.imagePattern&&(object.pose.device!=='flat'||object.framedPose)?kind=>{if(kind==='toggle'){onFrame(object.id);return;}setFrameId(object.id);onSelect(object.id);}:undefined} onSelect={()=>{setFrameId(null);if(object.pose.imagePattern&&!object.pose.locked)onPattern(object.id);else onSelect(object.id);}} onEdges={()=>onEdges(object.id)} update={patch=>{const {selectedLayerId,...pose}=patch;setFrameId(null);if(selectedLayerId===null){onDeselect();return;}onUpdate(object.id,pose);}} geometryFor={(pose,source,width,height)=>pageObjectGeometry(settings,source,width,height,{...object,pose})} onDuplicate={()=>onDuplicate(object.id)} onRemove={()=>{if(frameId===object.id){setFrameId(null);onFrame(object.id);}else onRemove(object.id);}}/>;
  })}{onFillSpot&&objects.filter(object=>object.pose.lookSlot&&object.pose.assetEmpty&&sources[object.index]).map(object=>{const box=pageObjectGeometry(settings,sources[object.index],bounds.width,bounds.height,object);
    // Empty spot from a Look: one round + right on it opens the gallery.
    return <button key={'spot-'+object.id} type="button" className="look-spot-add" style={{left:box.cx,top:box.cy}} aria-label={t('Add screenshot here')} onPointerDown={event=>event.stopPropagation()} onClick={()=>onFillSpot(object.id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>;
  })}{dropId&&(()=>{const object=objects.find(item=>item.id===dropId);if(!object)return null;const box=pageObjectGeometry(settings,sources[object.index],bounds.width,bounds.height,object);return <div className="asset-drop-target" style={{left:box.cx,top:box.cy,width:box.width,height:box.height,transform:`translate(-50%,-50%) rotate(${box.angle}rad)`}}/>;})()}</div>;
}
