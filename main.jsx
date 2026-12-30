import {useStarPayments} from './payments-client.js';
import {WelcomeCredits,DraftLimitSheet,PurchaseSuccessSheet} from './credits-ui.jsx';
import {FREE_DRAFT_LIMIT,premiumActive} from './credit-model.js';
import './video-timeline.css';
import { ToolTabs, GroupPanel, MorePanel, AddDial } from './editor-tabs.jsx';

import { captureTemplate, pageFromTemplate, projectFromPage, fillSpots, emptySpots, applyTemplateToPage, askedTexts, lookLimit } from './templates.js';
import { starterLooks } from './starter-looks.js';
import { loadLooks, saveLook as storeLook, deleteLook as removeLook } from './looks-client.js';
import { LookSaveSheet, LookManageSheet } from './looks-ui.jsx';
import './showcase.css';
import './timeline-inspector.css';
import {useSequencePlayback} from './use-sequence-playback.js';
import {useMusicPlayback} from './use-music-playback.js';
import {addCaption,captionItems,removeCaption,updateCaption} from './captions-model.js';
import {addMusicClip,duplicateMusic,removeMusic,splitMusic,updateMusic} from './music-model.js';
import {timelineFor,timelineDuration,placedClips,timelineOwner,effectTime,cameraValue,cameraFrames,timelineId,updateTimeline,removeTimelineItem,splitTimelineClip,clipSpan,toSourceTime,toProjectTime} from './timeline-model.js';
import {recordingInScene} from './video-plan.js';
import {assetLibrary,assetFor,loadAsset} from './asset-library.js';
import React, { useCallback, useEffect, useLayoutEffect, useId, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {flushSync} from 'react-dom';
import { backdrops, mediaMapping, pageObjectGeometry, createRenderer, defaults, detectPhone, finishes, loadDeviceArt, loadPhone3d, loadWatermarkBadge, ratios, suggestDevice, templates, zoomLevel } from './render.js';
import { drafts, VideoSizeError, fromFile, isAudio, isMedia, loadMedia, releaseMedia, setDraftOwner } from './media.js';
import {useDrafts} from './use-drafts.js';
import { authenticateTelegram, connectTelegram } from './telegram.js';
import {dismissBackdrop} from './dialog-dismiss.js';
import CropInspector from './crop-editor.jsx';
import {backgroundGeometry} from './image-model.js';
import {canvasGestureActive} from './canvas-gesture.js';
import TelegramEntry from './telegram-entry.jsx';
import './referral-page.css';
import DownloadSheet from './download-sheet.jsx';
import AnimatedSticker, { preloadStickers } from './animated-sticker.jsx';
import './terms-sheet.css';
import './purchase-ui.css';
import './promo-sheet.css';
import './refer-sheet.css';
import './settings-page.css';
import './balance-page.css';
import './subscription-page.css';
import {lowPower} from './perf-mode.js';
// Screens outside the editor load when first opened, so startup parses less on weak phones.
// Editor tools that only some projects use (video, blur, layers, watermark) load the same way,
// and are fetched in the background once the editor is idle so opening them stays instant.
// A file that cannot load (a newer release replaced it) shows ToolNeedsUpdate instead of crashing.
const safe=load=>recoverable(load,ToolNeedsUpdate);
const named=(load,name)=>React.lazy(()=>safe(load)().then(module=>({default:module[name]??module.default})));
const loadVideo=()=>import('./video-timeline.jsx'),loadShowcase=()=>import('./showcase-editor.jsx'),loadLayers=()=>import('./layers.jsx'),loadBlur=()=>import('./blur-editor.jsx'),loadMark=()=>import('./watermark-sheet.jsx');
const VideoTimeline=React.lazy(safe(loadVideo)),Layers=React.lazy(safe(loadLayers)),WatermarkSheet=React.lazy(safe(loadMark));
const ShowcaseCanvas=named(loadShowcase,'ShowcaseCanvas'),TouchRecorder=named(loadShowcase,'TouchRecorder'),BlurInspector=named(loadBlur,'BlurInspector'),BlurCanvas=named(loadBlur,'BlurCanvas');
function preloadEditorTools(){const run=()=>{for(const load of [loadVideo,loadShowcase,loadLayers,loadBlur,loadMark])load().catch(()=>{});};'requestIdleCallback' in window?requestIdleCallback(run,{timeout:4000}):setTimeout(run,2500);}
const loadScreens=[()=>import('./settings-page.jsx'),()=>import('./balance-page.jsx'),()=>import('./subscription-page.jsx'),()=>import('./referral-page.jsx')];
const [SettingsPage,BalancePage,SubscriptionPage,ReferralPage]=loadScreens.map(load=>React.lazy(safe(load)));
// Fetch the other screens once the app is idle, so a release published later cannot break them.
function preloadScreens(){const run=()=>{for(const load of loadScreens)load().catch(()=>{});};'requestIdleCallback' in window?requestIdleCallback(run,{timeout:8000}):setTimeout(run,5000);}
function ToolNeedsUpdate(){
  return <div className="tool-needs-update" role="status">
    <p>{t('This part of Mockify was updated.')}</p>
    <button type="button" onClick={requestUpdate}>{t('Update')}</button>
  </div>;
}
import { subscriptionInfo } from './subscription-model.js';
import { discountFor } from './promo-model.js';
import { PanelHeader } from './tune-panel.jsx';
import MagicTray from './magic-tray.jsx';
import { HeaderCoin } from './coin-motion.jsx';
import { sceneHasMotion, sceneUsesDepthEffect, EFFECT_SECONDS, effectLength, magicEffect, hasMotion, motionEffects } from './motion-effects.js';
import { setLanguage, t } from './i18n.js';
import { setHapticsEnabled } from './haptics.js';
import { setSoundsEnabled, playSound } from './sounds.js';
import { installPressLight } from './glass-press.js';
installPressLight();
import { changeScene, itemId, loadProject, newProject, ownedMedia, saveProject, sceneFor } from './project.js';
import { Picker, AngleControls, EdgesControls, ImageControls, PreviewZoom, SizeControls, BackgroundControls, AtmosphereControls, ShadowControls, StatusControls, TimeControls } from './editor-controls.jsx';
import HomeScreen from './home.jsx';
import DraftGrid from './draft-tiles.jsx';
import ToolScroller from './tool-scroller.jsx';
import {useProjectHistory} from './use-project-history.js';
import {sameProjectContent} from './project-history.js';
import { TextInspector, TextHandles } from './text-editor.jsx';
import { CalloutHandles, CalloutInspector } from './callout-editor.jsx';
import { addText, patchText, textModel,sceneLayers} from './text-model.js';
import { switchPanel,jellyPress } from './ui-motion.js';
import { presentationFor, imageLayers, imageSettings, patchImage } from './image-model.js';
import ImageHandles from './image-editor.jsx';
import PageObjects,{toggleFrameAtCurrentSize,applyBorderAtCurrentSize,fitObjectToCanvas} from './page-objects.jsx';
import BorderInspector from './border-panel.jsx';
import {EditorContextRow,pageSwipeMargin,usePageSwipe,PagesSheet,ToolsSheet,AdjustInspector,ShadowInspector} from './page-controls.jsx';
import {setObjectCutout,restoreObjectCutout,applyEffectToPages,insertPopOut} from './page-model.js';
import {PopOutCanvas,PopOutInspector} from './popout-editor.jsx';
import {popOutPose,popSizes} from './popout-model.js';
import {removeBackground} from './cutout.js';
import {hapticImpact} from './haptics.js';
import {objectKeys,defaultImagePattern,ensurePages,pageFor,pageCount,pageMediaChoices,selectPage,selectObject,changePage,appendItems,addLibraryAsset,fillAssetFrame,replaceObjectMedia,duplicateObject,removeObject,setObjectLock} from './page-model.js';
import './blur-editor.css';
import { blurEffect, blurTargets, patchBlur } from './blur-model.js';
import PatternInspector from './pattern-editor.jsx';
import {makeProfileBadge,loadBadgeAvatar} from './profile-badge.js';
import {markOf,loadMarkAssets} from './watermark.js';
import './watermark-sheet.css';
import { loadTextFonts } from './text-fonts.js';
import './styles.css';
import './navigation.css';
import './text-editor.css';
import './desktop.css';
import {glyph} from './icons.js';
import {watchForUpdate,checkForUpdate,rememberResume,pendingResume,clearResume,recoverable,requestUpdate,UPDATE_REQUEST} from './app-update.js';
import * as Lucide from 'lucide';

// New touches keep the ring style the user last chose.
const ringOf=gesture=>gesture?.ring?{ring:gesture.ring}:{};

const paths = {
  // Animation: the touch disc used across the timeline, with motion sparks.
  showcase:glyph(Lucide.Pointer),
  adjust:glyph(Lucide.SlidersHorizontal),
  tools:glyph(Lucide.Shapes),
  person:glyph(Lucide.UserRound),
  coin: <><circle cx="12" cy="12" r="9.3"/><circle cx="12" cy="12" r="7.1"/><path d="m12 6.5 1.55 3.15 3.45.5-2.5 2.44.59 3.44L12 14.4l-3.09 1.63.59-3.44L7 10.15l3.45-.5Z"/><path d="M7 3.7 5.5 5M17 3.7 18.5 5M4 8l-.4 2M20 8l.4 2"/></>,
  files:glyph(Lucide.Files),
  navhome: <><path d="M3.6 10.3a2 2 0 0 1 .7-1.5l6.4-5.5a2 2 0 0 1 2.6 0l6.4 5.5a2 2 0 0 1 .7 1.5V19a2 2 0 0 1-2 2H5.6a2 2 0 0 1-2-2Z"/><path className="nav-cut" d="M9.5 21v-6.2a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V21"/></>,
  navfiles: <path d="M3 7.2A2.2 2.2 0 0 1 5.2 5h3.6a2 2 0 0 1 1.5.7l1.3 1.5h7.2A2.2 2.2 0 0 1 21 9.4v8.4a2.2 2.2 0 0 1-2.2 2.2H5.2A2.2 2.2 0 0 1 3 17.8Z"/>,
  navsettings: <><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2Z"/><circle className="nav-cut" cx="12" cy="12" r="3"/></>,
  plus:glyph(Lucide.Plus),
  home:glyph(Lucide.House),
  drafts:glyph(Lucide.Folder),
  settings:glyph(Lucide.Settings),
  back:glyph(Lucide.ChevronLeft),
  arrowback:glyph(Lucide.ArrowLeft),
  next:glyph(Lucide.ChevronRight),
  save:glyph(Lucide.Bookmark),
  undo:glyph(Lucide.Undo2),
  redo:glyph(Lucide.Redo2),
  more:glyph(Lucide.Ellipsis),
  pages:glyph(Lucide.Copy),
  text:glyph(Lucide.Type),
  annotate:glyph(Lucide.PenLine),
  mark:glyph(Lucide.Stamp),
  export:glyph(Lucide.Download),
  look:glyph(Lucide.CopyPlus),
  device: <><rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 6h2"/></>,
  background:glyph(Lucide.Wallpaper),
  screen:glyph(Lucide.PanelTop),
  motion:glyph(Lucide.Sparkles),
  video:glyph(Lucide.Video),
  play:glyph(Lucide.Play),
  pause:glyph(Lucide.Pause),
  close:glyph(Lucide.X),
  trash:glyph(Lucide.Trash2),
  swap:glyph(Lucide.ArrowLeftRight),
  size:glyph(Lucide.Ratio),
  borders:glyph(Lucide.SquareRoundCorner),
  shadow: <><path d="M10 20h6a3 3 0 0 0 3-3V9"/><rect x="5" y="4" width="10" height="13" rx="2.5"/></>,
  watermark:glyph(Lucide.Type),
  image:glyph(Lucide.Image),
  edges:glyph(Lucide.SquareRoundCorner),
  layers:glyph(Lucide.Layers),
  blur:glyph(Lucide.CircleDotDashed),
  collage: <><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M12 5v14"/></>,
  matching: <><rect x="3" y="5" width="7" height="14" rx="2"/><rect x="14" y="5" width="7" height="14" rx="2"/><path d="M8 12h8"/></>,
  individual: <><rect x="3" y="5" width="7" height="14" rx="2"/><rect x="14" y="5" width="7" height="14" rx="2"/></>,
  check:glyph(Lucide.Check),
  time:glyph(Lucide.Clock),
};

function Icon({ name }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}

function IconButton({ name, label, onClick, disabled }) {
  return <button className="icon-button" type="button" aria-label={t(label)} title={label} onClick={onClick} disabled={disabled}><Icon name={name}/></button>;
}


const blank = { kind: 'image', width: 1179, height: 2556, blank: true };
const screenStyles = { auto: 'iOS status bar', off: 'Original status bar' };
const frameNames = { iphone18: 'iPhone 18 Pro', flat: 'Frameless' };
const backgroundStyles = { gradient: 'Gradient', solid: 'Solid', blur: 'Blur', photo: 'Photo', transparent: 'None' };
const sizes = { square: '1:1', portrait: '4:5', story: '9:16', wide: '16:9' };
const tabs = [['home', 'Home'], ['files', 'Files'], ['settings', 'Settings']];
const panels = [['adjust','Adjust'], ['size', 'Size'], ['background', 'Background'], ['device', 'Phone'], ['edges','Edges'], ['shadow', 'Shadow'], ['screen', 'Status bar'], ['blur','Blur'], ['watermark', 'Text'], ['layers', 'Layers'], ['motion', 'Effects'], ['tools','Assets']];

function readPage() {
  const route = location.hash.slice(1);
  return route === 'drafts' ? 'files' : ['files', 'settings', 'editor', 'profile','balance','subscription','referral'].includes(route) ? route : 'home';
}

function restorePreferences() {
  let stored;try{stored=JSON.parse(localStorage.getItem('styleit.preferences'));}catch{}
  const result={haptics:true,sounds:true,...stored,cleanup:stored?.cleanup==='off'?'off':'auto',language:stored?.language==='ru'?'ru':'en'};
  setLanguage(result.language);setHapticsEnabled(result.haptics);setSoundsEnabled(result.sounds);return result;
}

function FrameCanvas({ settings, source = blank, photo, ready, thumbnail = false, time = 0, interactive=false, loop = 0, live = null }) {
  const canvas = useRef(null);
  const render = useRef(null);
  const frame = useRef(0);
  const [width, height] = ratios[settings.ratio];
  const [scale, setScale] = useState(.08);
  const allSources=Array.isArray(source)?source:[source];
  const videos=allSources.filter((media,index)=>media?.kind==='video'&&(!settings._timelineEvaluated||settings.pageObjects?.some(o=>o.index===index)));
  const videoKey=JSON.stringify(videos.map(media=>media.url));
  const snapshot=useRef(null),playingLive=useRef(false);
  snapshot.current={settings,source,photo,time,interactive,videos};
  // Effects preview: loop the effect on the canvas without re-rendering React every frame.
  useEffect(()=>{
    if(!loop)return;
    let id=0,last=0;const start=performance.now();
    const tick=now=>{id=requestAnimationFrame(tick);if(lowPower&&now-last<30)return;last=now;snapshot.current={...snapshot.current,time:((now-start)/1000/loop)%1};paint();};
    id=requestAnimationFrame(tick);
    return()=>{cancelAnimationFrame(id);snapshot.current={...snapshot.current,time};queuePaint();};
  },[loop]);
  // Playback: paint each display frame from the playback clock (which follows the recording),
  // so the video and its effects move together without waiting for React. Slow phones paint at ~30 fps.
  useEffect(()=>{
    if(!live)return;
    playingLive.current=true;let id=0,last=0;
    // Live glass blur over a canvas that repaints every frame is GPU work on each frame: pause it.
    document.documentElement.dataset.playing='';
    const tick=now=>{
      id=requestAnimationFrame(tick);
      if(lowPower&&now-last<30)return;
      const frame=live();if(!frame)return;last=now;
      const base=snapshot.current;
      snapshot.current={...base,source:frame.sources,time:frame.progress,settings:{...base.settings,pageObjects:frame.settings.pageObjects,layers:frame.settings.layers,_timelineTime:frame.settings._timelineTime,_timelineCameras:frame.settings._timelineCameras,_timelineLegacyCameras:frame.settings._timelineLegacyCameras,_timelineGestures:frame.settings._timelineGestures}};
      paint();
    };
    id=requestAnimationFrame(tick);
    return()=>{cancelAnimationFrame(id);playingLive.current=false;delete document.documentElement.dataset.playing;queuePaint();};
  },[live]);
  useEffect(()=>()=>{render.current?.dispose();render.current=null;},[]);
  useEffect(() => {
    const element = canvas.current;
    let resolution;
    const measure = () => {
      const bounds = element.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const density = Math.min(lowPower?1.5:Infinity,Math.max(videos.length&&!thumbnail?1.5:1,window.devicePixelRatio || 1));
      // Match the physical display pixels, with a bounded allocation on large monitors.
      const next = Math.min(
        Math.max(bounds.width / width, bounds.height / height) * density,
        4096 / Math.max(width, height), Math.sqrt((lowPower?3000000:8000000) / (width * height)),
      );
      setScale(previous => Math.abs(previous - next) < .001 ? previous : next);
    };
    const watchDensity = () => {
      resolution?.removeEventListener('change', watchDensity);
      resolution = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      resolution.addEventListener('change', watchDensity);
      measure();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener('resize', measure);
    watchDensity();
    return () => {
      observer.disconnect();
      resolution?.removeEventListener('change', watchDensity);
      window.removeEventListener('resize', measure);
    };
  }, [width, height, videoKey, thumbnail]);
  function paint() {
    const state=snapshot.current;
    // A paint queued by a loop's cleanup can land after the canvas unmounts (leaving the editor).
    if(!canvas.current)return;
    if(state.settings._timelineWaiting)return;
    // While a recording is still seeking, show its nearest scrub preview frame instead of waiting.
    let source=state.source;
    if(state.videos.some(({element})=>element.seeking||element.readyState<2)){
      const list=Array.isArray(source)?source:[source];let missing=false;
      const swapped=list.map(media=>{if(media?.kind!=='video'||!(media.element.seeking||media.element.readyState<2))return media;const stand=media.scrub?.frameAt(media.scrubTarget??media.element.currentTime,queuePaint);if(!stand)missing=true;return stand??media;});
      if(missing)return;
      source=Array.isArray(source)?swapped:swapped[0];
    }
    render.current??=createRenderer(canvas.current);
    render.current(state.settings,source,state.photo,state.time,state.interactive);
  }
  function queuePaint() {
    if(frame.current||playingLive.current)return;
    frame.current=requestAnimationFrame(()=>{frame.current=0;paint();});
  }
  useLayoutEffect(()=>{
    const callbacks=new Map();
    const seeked=event=>{
      const video=event.currentTarget;
      queuePaint();
      if(!video.paused||!video.requestVideoFrameCallback)return;
      if(callbacks.has(video))video.cancelVideoFrameCallback?.(callbacks.get(video));
      callbacks.set(video,video.requestVideoFrameCallback(()=>{
        callbacks.delete(video);
        queuePaint();
      }));
    };
    const timeChanged=event=>{if(event.currentTarget.paused)queuePaint();};
    for(const {element} of videos){
      element.addEventListener('seeked',seeked);
      element.addEventListener('timeupdate',timeChanged);
      element.addEventListener('loadeddata',queuePaint);
    }
    return ()=>{
      cancelAnimationFrame(frame.current);
      frame.current=0;
      for(const [video,id] of callbacks)video.cancelVideoFrameCallback?.(id);
      for(const {element} of videos){
        element.removeEventListener('seeked',seeked);
        element.removeEventListener('timeupdate',timeChanged);
        element.removeEventListener('loadeddata',queuePaint);
      }
    };
  },[videoKey]);
  useLayoutEffect(queuePaint,[settings,source,photo,ready,time,scale,width,height,interactive]);
  useEffect(()=>{
    let alive=true;
    Promise.allSettled([loadWatermarkBadge(settings.watermarkBadge),loadMarkAssets(settings.mark),loadTextFonts(settings),sceneUsesDepthEffect(settings)?loadPhone3d():null]).then(()=>{if(alive)queuePaint();});
    return ()=>{alive=false;};
  },[settings]);
  return <canvas ref={canvas} width={Math.round(width * scale)} height={Math.round(height * scale)} aria-hidden={thumbnail ? true : undefined} role={thumbnail ? undefined : 'img'} aria-label={thumbnail ? undefined : 'Mockup preview'}/>;
}

function HeaderProfile({ profile, onOpen }) {
  const name=[profile?.firstName,profile?.lastName].filter(value=>typeof value==='string'&&value.trim()).map(value=>value.trim()).join(' ')||t('Guest');
  return <button type="button" className="profile-pill glass-pill" aria-label={t("Open settings")} onClick={onOpen}>
    <span className="profile-avatar">{profile?.photoUrl ? <img src={profile.photoUrl} alt="" referrerPolicy="no-referrer"/> : <Icon name="person"/>}</span>
    <strong>{name}</strong><Icon name="next"/>
  </button>;
}

function Pills({ label, options, value, onChange }) {
  return <fieldset className="field"><legend>{t(label)}</legend><div className="pills">
    {Object.entries(options).map(([key, text]) => <button type="button" key={key} aria-pressed={value === key} onClick={() => onChange(key)}>{t(text)}</button>)}
  </div></fieldset>;
}

function Select({ label, value, onChange, options }) {
  return <label className="control-row"><span>{t(label)}</span><select value={value} onChange={event => onChange(event.target.value)}>
    {Object.entries(options).map(([key, text]) => <option value={key} key={key}>{t(text)}</option>)}
  </select></label>;
}

function Slider({ label, value, min = 0, max = 100, step = 1, suffix = '%', onChange }) {
  const id = useId();
  return <label className="range-field" htmlFor={id}><span>{label}<output aria-hidden="true">{value}{suffix}</output></span>
    <input id={id} className="ios-range" style={{'--to':(value-min)/(max-min)*100+'%'}} type="range" aria-valuetext={value + suffix} min={min} max={max} step={step} value={value} onChange={event => onChange(event.target.valueAsNumber)}/>
  </label>;
}

function Swatches({ label, options, value, onChange, children }) {
  return <fieldset className="field"><legend>{t(label)}</legend><div className="swatches">
    {Object.entries(options).map(([key, item]) => <button type="button" key={key} title={item.name} aria-label={item.name} aria-pressed={value === key} onClick={() => onChange(key)}>
      <span style={{ background: item.swatch ?? `linear-gradient(135deg, ${item.colors.join(',')})` }}/>
    </button>)}
    {children}
  </div></fieldset>;
}

function RoundChoice({label, selected, onClick, children, caption, className = ''}) {
  return <button type="button" className={'round-choice ' + className} aria-label={t(label)} aria-pressed={selected} onClick={onClick}>
    <span className="choice-disc">{children}</span>{caption && <small>{caption}</small>}
  </button>;
}

function EditorControls({ videoTime=0, videoLength=0, premium=false, onPremium, effectPages=1, onMagicEffects, onApplyEffectToAll, videoSeconds, fitObject, panel, settings, update, source, photo, pickPhoto, replaceSource, openTime, collage, shadowWheel, onShadowWheel, removeFrame }) {
  const change = key => value => update({ [key]: value });
  switch (panel) {
    case 'edges': return <EdgesControls settings={settings} update={update} source={source}/>;
    case 'image': return <ImageControls update={update} replaceSource={replaceSource} isVideo={source?.kind==='video'} onFit={fitObject}/>;
    case 'size': return <SizeControls settings={settings} update={update} collage={collage}/>;
    case 'background': return <BackgroundControls settings={settings} update={update} pickPhoto={pickPhoto} photo={photo} source={source}/>;
    case 'atmosphere': return <AtmosphereControls settings={settings} update={update}/>;
    case 'device':
      return <>
        <div className="choice-row">
          <RoundChoice label={t("Frameless")} selected={settings.device==='flat'} onClick={()=>removeFrame?removeFrame():change('device')('flat')}><span className="none-symbol"/></RoundChoice>
          {Object.entries(finishes).map(([key,finish])=><RoundChoice key={key} label={finish.name} selected={settings.device!=='flat'&&settings.finish===key} onClick={()=>update({device:settings.device==='flat'?'iphone18':settings.device,finish:key})}><i className="color-disc" style={{background:finish.swatch}}/></RoundChoice>)}
        </div>
        {settings.device!=='flat'&&source?.kind!=='video'&&<AngleControls settings={settings} update={update} premium={premium}/>}
      </>;
    case 'shadow': return <ShadowControls settings={settings} update={update} wheel={shadowWheel} onWheelChange={onShadowWheel}/>;
    case 'screen': return <StatusControls settings={settings} update={update} openTime={openTime}/>;
    default:return null;
  }
}

function ExitPrompt({ onChoice, title='Save changes before leaving?', save='Save', discard="Don't save" }) {
  const dialog=useRef(null),choice=useRef('stay'),labelId=useId();
  useLayoutEffect(()=>{dialog.current.showModal();dialog.current.querySelector('.exit-save')?.focus({preventScroll:true});},[]);
  const pick=value=>{choice.current=value;dialog.current.close();};
  return <dialog ref={dialog} className="exit-prompt" closedby="any" aria-labelledby={labelId} onClick={event=>dismissBackdrop(event,()=>dialog.current.close())} onClose={()=>onChoice(choice.current)}>
    <p id={labelId}>{t(title)}</p>
    <div className="exit-actions">
      <button type="button" className="exit-discard" onClick={()=>pick('discard')}>{t(discard)}</button>
      <button type="button" className="exit-save" onClick={()=>pick('save')}>{t(save)}</button>
    </div>
  </dialog>;
}

function Sheet({ title, onClose, children, className = '', initialFocus }) {
  const dialog = useRef(null);
  const labelId = useId();
  useLayoutEffect(() => {
    dialog.current.showModal();
    if(initialFocus)dialog.current.querySelector(initialFocus)?.focus({preventScroll:true});
  }, [initialFocus]);
  return <dialog ref={dialog} className={'bottom-sheet ' + className} closedby="any" onClick={event=>dismissBackdrop(event,()=>dialog.current.close())} aria-labelledby={labelId} onClose={onClose}>
    <div className="dialog-header"><h2 id={labelId}>{title}</h2><IconButton name="close" label={'Close ' + title.toLowerCase()} onClick={() => dialog.current.close()}/></div>
    {children}
  </dialog>;
}

function TimeSheet({ settings, update, onClose }) {
  return <Sheet title={t("Status bar time")} onClose={onClose} className="time-sheet polished-time-sheet">
    <TimeControls value={settings.statusTime} onDone={statusTime=>{update({statusTime,cleanup:'replace'});onClose();}}/>
  </Sheet>;
}

function Artboard({ popSession=null, setPopSession, magic=null, peeking=false, effectLoop=0, livePlayback=null, onEmptyAdd, touchRecorder, scene, ready, time, onAdd, busy, video, add=null, textEditing, updateText, onSelectText, textFocus, onSelectImage, onImageEdges, blurSession, setBlurSession, changeBlur, blurPreview, setBlurPreview, blurAdjusting, objectActions, showcaseEditor, showcaseEditing, showcasePlaying, onTextTyping, typingHost, onCrop, onBackgroundDuplicate, pickPhoto, mediaError, onRetryMedia, onSelectCallout, cutoutBusy }) {
  const { settings, source, photo } = scene;
  const [blurView,setBlurView]=useState({scale:1,x:0,y:0});
  useEffect(()=>{setBlurView({scale:1,x:0,y:0});},[!!blurSession,blurSession?.target]);
  return <div className={'artboard ' + settings.ratio + (settings.background === 'transparent' ? ' transparent' : '')}>
    <div className="artboard-frame">
      <div className="artboard-content" style={blurSession?{transform:`translate(${blurView.x}px,${blurView.y}px) scale(${blurView.scale})`}:undefined}>
      {!blurSession&&!popSession&&settings.background==='photo'&&photo&&settings.selectedLayerId==='background'&&<ImageHandles background settings={{...settings,imagePattern:null,scale:100,x:0,y:0,roll:0,imageEdges:0,imageFlip:false,...settings.backgroundPose,locked:settings.backgroundPose?.locked??false,selectedLayerId:'device'}} media={photo} geometryFor={backgroundGeometry} update={patch=>{const {selectedLayerId,...pose}=patch;updateText({backgroundPose:{...settings.backgroundPose,...pose},...('selectedLayerId' in patch?{selectedLayerId:selectedLayerId===null?null:'background'}:{})});}} onSelect={()=>{}} onEdges={()=>{}} onDuplicate={onBackgroundDuplicate} onRemove={()=>updateText({background:'gradient',selectedLayerId:null})} onMore={[{label:'Crop',icon:'crop',action:()=>onCrop('background')},{label:'Replace image',icon:'fill',action:pickPhoto}]}/>}
      <FrameCanvas settings={blurPreview&&blurSession?{...settings,...patchBlur(settings,blurSession.target,{regions:blurPreview})}:{...settings,_showcaseEditing:showcaseEditing}} source={source ?? blank} photo={photo} ready={ready} time={time} interactive={blurAdjusting||!!blurPreview} loop={effectLoop} live={blurSession?null:livePlayback}/>
      {!blurSession&&!popSession&&!showcaseEditor&&!showcasePlaying&&!effectLoop&&!peeking&&!magic?.open&&!add?.open&&settings.pageObjects&&objectActions&&<PageObjects settings={video?{...settings,renderProgress:time}:settings} sources={source} {...objectActions}/>}
      {!blurSession&&!popSession&&!showcaseEditor&&!showcasePlaying&&updateText&&source&&!Array.isArray(source)&&settings.device==='flat'&&imageLayers(settings).map(layer=><ImageHandles key={layer.id} id={layer.id} settings={settings} media={source} update={updateText} onSelect={onSelectImage} onEdges={onImageEdges} onMore={[{label:'Crop',icon:'crop',action:()=>onCrop(layer.id)}]}/>)}
      {!blurSession&&!popSession&&!showcaseEditor&&!showcasePlaying&&!effectLoop&&!peeking&&updateText&&settings.pageObjects&&<CalloutHandles settings={settings} update={updateText} onSelect={onSelectCallout}/>}
      {!blurSession&&!popSession&&!showcaseEditor&&!showcasePlaying&&updateText&&<TextHandles settings={settings} update={updateText} onSelect={onSelectText} focusRequest={textFocus} menuOpen={textEditing} onTyping={onTextTyping} typingHost={typingHost}/>}
      <React.Suspense fallback={null}>
      {blurSession&&blurEffect(settings,blurSession.target).mode==='area'&&<BlurCanvas key={blurSession.target} settings={video?{...settings,renderProgress:time}:settings} source={source} session={blurSession} setSession={setBlurSession} change={changeBlur} onPreview={setBlurPreview} view={blurView} onView={setBlurView}/>}
      {popSession&&<PopOutCanvas settings={settings} source={source} session={popSession} setSession={setPopSession}/>}
      {showcaseEditor&&<ShowcaseCanvas settings={settings} {...showcaseEditor}/>}
      {touchRecorder&&<TouchRecorder settings={settings} {...touchRecorder}/>}
      </React.Suspense>
      {onEmptyAdd&&!video&&Array.isArray(settings.pageObjects)&&!settings.pageObjects.length&&!(settings.layers??[]).some(layer=>layer.type==='text')&&<button type="button" className="canvas-empty-add" onClick={onEmptyAdd}><span><Icon name="plus"/></span>{t('Add photo or video')}</button>}
      </div>
      {cutoutBusy&&<div className="cutout-status" role="status"><span className="sequence-loading-dot"/>{t('Removing background…')}</div>}
      {settings._timelineWaiting&&<div className="sequence-media-state" role="status">{mediaError?<><span>{t('Could not load clip')}</span><button type="button" onClick={onRetryMedia}>{t('Retry')}</button></>:<><span className="sequence-loading-dot"/>{t('Loading clip…')}</>}</div>}
      {blurSession&&blurView.scale>1.01&&<button type="button" className="round-action blur-fit-view" aria-label={t('Reset canvas view')} onClick={()=>setBlurView({scale:1,x:0,y:0})}><Icon name="size"/></button>}
      {add && <AddDial {...add} disabled={busy} plus={<Icon name="plus"/>}/>}
      {magic&&!blurSession&&!showcaseEditor&&<MagicTray {...magic}/>}
    </div>
  </div>;
}

function Editor({ onPremium, fillSpot, looks=[], onUseLook, onManageLook, onSaveLook, project, profile, telegram, ready, exporting=false, backHandler, update:saveUpdate, chooseSource, replaceSource, replaceVideoSource, replaceObjectSource, removeSource, pickPhoto, notify, busy, undo, canUndo, mutateProject }) {
  useEffect(preloadEditorTools,[]);
  project=ensurePages(project);
  const [panel, setPanel] = useState(null);
  const [timelineSelection,setTimelineSelection]=useState(null),[keyframeId,setKeyframeId]=useState(null),[zoomPeek,setZoomPeek]=useState(false);
  const sequenceInput=useRef(null),sequenceImport=useRef(null),musicInput=useRef(null);
  const [fillTarget,setFillTarget]=useState(null),[assetBusy,setAssetBusy]=useState(false);
  const fillInput=useRef(null),fillRequest=useRef(null),assetAlive=useRef(true);
  useEffect(()=>()=>{assetAlive.current=false;},[]);
  async function insertAsset(kind,point){
    if(assetBusy)return false;
    const chosen=pageFor(project)?.objects.find(object=>object.id===pageFor(project).selectedObjectId&&object.id===settings.selectedLayerId);
    if(assetFor(kind)?.frame&&!point&&chosen&&(!chosen.pose.assetKind||chosen.pose.assetKind==='border'||(assetFor(chosen.pose.assetKind)?.frame&&!chosen.pose.assetEmpty))&&project.items.find(item=>item.id===chosen.itemId)?.source.kind==='image'){
      mutateProject(prior=>applyBorderAtCurrentSize(prior,chosen.id,kind));return true;
    }
    setAssetBusy(true);
    try{const source=await loadAsset(kind);if(!assetAlive.current){releaseMedia(source);return false;}const item={id:itemId(),source,settings:{...defaults,assetKind:kind}};mutateProject(prior=>addLibraryAsset(prior,item,kind,point));return true;}catch{notify('Could not add asset');return false;}finally{if(assetAlive.current)setAssetBusy(false);}
  }
  async function fillUpload(file){
    const target=fillRequest.current;fillRequest.current=null;if(!file||!target||!file.type.startsWith('image/'))return;
    try{const source=await loadMedia(fromFile(file));if(!assetAlive.current){releaseMedia(source);return;}mutateProject(prior=>{if(!prior.pages?.some(page=>page.objects.some(object=>object.id===target))){releaseMedia(source);return prior;}const item={id:itemId(),source,settings:{...defaults,...presentationFor(source)}};return fillAssetFrame({...prior,items:[...prior.items,item]},target,item.id);});}catch(error){notify(error.message||'Could not open media');}finally{if(assetAlive.current)setAssetBusy(false);}
  }
  const [popSession,setPopSession]=useState(null);
  const [blurSession,setBlurSession]=useState({target:'background',tool:'box',size:.12,erase:false,selected:null});
  const [blurPreview,setBlurPreview]=useState(null);
  const [blurAdjusting,setBlurAdjusting]=useState(false);
  const [shadowWheel,setShadowWheel] = useState(false);
  const [textFocus,setTextFocus] = useState(0);
  const [typing,setTyping]=useState(false);
  const typingHost=useRef(null);
  const toolPosition=useRef(0);
  const [sheet, setSheet] = useState(null);

  const controlStage = useRef(null);
  const scene = sceneFor(project);
  const baseSettings=scene.settings,photo=scene.photo;
  const sequence=useSequencePlayback(baseSettings,scene.source);
  const {timeline,current,playing}=sequence;
  const musicClips=timeline?baseSettings._music??[]:[];
  useMusicPlayback(musicClips,current,playing,sequence.duration);
  useEffect(()=>{if(exporting)sequence.seek(current);},[exporting]);
  useEffect(()=>{setTimelineSelection(null);sequence.seek(0);},[project.pages?.[project.pageIndex??0]?.id]);
  const activeMain=placedClips(timeline).find(c=>current>=c.start&&current<c.end)??placedClips(timeline).at(-1);
  const chatCaptions=timeline?baseSettings.chatCaptions??null:null;
  const selectedTimelineItem=timelineSelection&&(timelineSelection.type==='caption'?captionItems(chatCaptions):timelineSelection.type==='music'?musicClips:{clip:timeline?.main,overlay:timeline?.overlays,gesture:timeline?.gestures,camera:timeline?.cameras}[timelineSelection.type]??[]).find(c=>c.id===timelineSelection.id);
  const effectEditing=!!selectedTimelineItem&&(timelineSelection.type==='gesture'||timelineSelection.type==='camera');
  // Touches are placed on the plain frame; a chosen zoom shows its real framing at the playhead
  // (it is anchored on its focus point, so the ring stays put), so Start zoomed in shows at once.
  const plainFrame=effectEditing&&timelineSelection.type==='gesture';
  const timelineTarget=selectedTimelineItem&&timelineSelection.type!=='clip'?timelineSelection:activeMain?{type:'clip',id:activeMain.id}:null;
  const selectedEntry=timelineTarget&&({clip:timeline?.main,overlay:timeline?.overlays,gesture:timeline?.gestures,camera:timeline?.cameras}[timelineTarget.type]??[]).find(c=>c.id===timelineTarget.id);
  const owner=selectedEntry?timelineOwner(timeline,selectedEntry.clipId??selectedEntry.id):null;
  const targetObject=baseSettings.pageObjects?.find(o=>o.id===owner?.objectId);
  const settings=timeline&&targetObject?{...baseSettings,...targetObject.pose,...owner?.pose,selectedLayerId:baseSettings.layers?.some(l=>l.id===baseSettings.selectedLayerId&&l.type==='text')?baseSettings.selectedLayerId:targetObject.id}:baseSettings;
  function update(patch){
    if(timeline&&targetObject&&owner&&!Object.prototype.hasOwnProperty.call(patch,'selectedLayerId')&&Object.keys(patch).some(key=>objectKeys.includes(key))){
      const pose=Object.fromEntries(Object.entries(patch).filter(([key])=>objectKeys.includes(key))),pagePatch=Object.fromEntries(Object.entries(patch).filter(([key])=>!objectKeys.includes(key)));
      const kind=timeline.main.some(c=>c.id===owner.id)?'clip':'overlay';
      mutateProject(prior=>changePage(selectObject(prior,targetObject.id),{...pagePatch,timeline:updateTimeline(timeline,kind,owner.id,{pose:{...owner.pose,...pose}})}));
    }else saveUpdate(patch);
  }
  const source = targetObject?scene.source[targetObject.index]:project.items[project.active]?.source;
  const multiple = project.items.length > 1;
  const collage = project.pages?scene.source.length>1:multiple&&project.layout==='collage';
  const fillMediaIds=fillTarget?new Set(pageMediaChoices(project).map(choice=>choice.itemId)):null;
  const currentPage=project.pages?pageFor(project):null,pageIndex=project.pages?project.pageIndex??0:project.active,count=project.pages?pageCount(project):project.items.length;
  // Remove background (Premium): Cloudflare's BiRefNet via our worker. The canvas stays usable
  // meanwhile; Undo or Restore brings the photo back.
  const [cutoutBusy,setCutoutBusy]=useState(false);
  async function cutoutObject(id){
    if(!premiumActive(profile)){notify(t('Remove background is part of Premium'));onPremium?.();return;}
    const object=pageFor(project)?.objects.find(item=>item.id===id),item=project.items.find(entry=>entry.id===object?.itemId);
    if(!item||cutoutBusy)return;setCutoutBusy(true);
    try{const source=await removeBackground(item.source,telegram);mutateProject(prior=>setObjectCutout(prior,id,{id:itemId(),source,settings:{...item.settings}}));hapticImpact('medium');}
    catch(error){if(error.reason==='premium'){onPremium?.();}notify(t(error.message||'Could not remove the background. Try again.'));}
    finally{setCutoutBusy(false);}
  }
  const objectActions={onCutout:cutoutObject,onRestoreCutout:id=>mutateProject(prior=>restoreObjectCutout(prior,id)),onPattern:(id,pattern)=>{
    mutateProject(prior=>{
      const object=pageFor(prior)?.objects.find(item=>item.id===id);
      return object?changePage(selectObject(prior,id),{imagePattern:pattern??object.pose.imagePattern??defaultImagePattern}):prior;
    });
    switchControls('pattern');
  },onFill:(id,button)=>setFillTarget({id,anchor:{current:button}}),onDropIntoFrame:(sourceId,frameId)=>mutateProject(prior=>{const page=pageFor(prior),object=page.objects.find(object=>object.id===sourceId);return object?fillAssetFrame(prior,frameId,object.itemId,sourceId):prior;}),onSelect:id=>{if(timeline){const main=placedClips(timeline).find(c=>c.objectId===id&&current>=c.start&&current<c.end),overlay=timeline.overlays.find(c=>c.objectId===id&&current>=c.start&&current<c.start+clipSpan(c));if(main||overlay)setTimelineSelection({type:main?'clip':'overlay',id:(main??overlay).id});}mutateProject(prior=>selectObject(prior,id));if(sheet==='text'||sheet==='layers')switchPanel(controlStage.current,()=>setSheet(null));},onDeselect:()=>update({selectedLayerId:null}),onCrop:id=>{mutateProject(prior=>selectObject(prior,id));switchControls('crop');},onPopOut:id=>{mutateProject(prior=>selectObject(prior,id));setPopSession({id,box:null,size:'larger'});switchControls('popout');},onUpdate:(id,patch)=>{
    // A manual move, resize or rotate makes the object the user's: auto layout leaves it alone from now on.
    if(['x','y','scale','roll'].some(key=>key in patch)&&!patch._stack)patch={...patch,autoLayout:false};
    const main=timeline&&placedClips(timeline).find(c=>c.objectId===id&&current>=c.start&&current<c.end),overlay=timeline?.overlays.find(c=>c.objectId===id&&current>=c.start&&current<c.start+clipSpan(c)),entry=main??overlay;
    if(entry){const type=main?'clip':'overlay';if(timelineSelection?.id!==entry.id)setTimelineSelection({type,id:entry.id});mutateProject(prior=>changePage(selectObject(prior,id),Object.keys(patch).length?{timeline:updateTimeline(timeline,type,entry.id,{pose:{...entry.pose,...patch}})}:{}));}
    else mutateProject(prior=>changePage(selectObject(prior,id),patch));
  },onFillSpot:id=>fillSpot?.(id),onReplace:(id,kind)=>replaceObjectSource?.(id,kind),onDuplicate:id=>mutateProject(prior=>duplicateObject(prior,id)),onRemove:id=>{if(timeline&&owner?.objectId===id)deleteTimeline(timeline.main.some(c=>c.id===owner.id)?'clip':'overlay',owner.id);else mutateProject(prior=>removeObject(prior,id));},onFrame:id=>mutateProject(prior=>toggleFrameAtCurrentSize(prior,id)),onShadow:id=>{mutateProject(prior=>selectObject(prior,id));switchControls('shadow');},onEdges:id=>{mutateProject(prior=>selectObject(prior,id));switchControls('borders');}};
  const recording=recordingInScene(settings,scene.source),video=recording?.source.element??null;
  const videoSettings=settings;
  const duration=sequence.duration,progress=duration?current/duration:0;
  const hasSelectedObject=!!targetObject||!!settings.pageObjects?.some(item=>item.id===settings.selectedLayerId);
  const activePanel=panel;
  // While Effects is open on a still mockup, the canvas plays the effect as it will export.
  const [reduceMotion]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  // Music lives beside the timeline in page settings; the file itself is stored once per draft.
  function changeMusic(action,id,value){
    const list=pageFor(project)?.settings.music??[];
    const next=action==='patch'?updateMusic(list,id,value):action==='speed'?updateMusic(list,id,{speed:value}):action==='split'?splitMusic(list,id,value):action==='duplicate'?duplicateMusic(list,id):action==='delete'?removeMusic(list,id):list;
    if(next===list)return;
    mutateProject(prior=>{const used=new Set([...(prior.pages??[]).filter(page=>page.id!==pageFor(prior).id).flatMap(page=>page.settings.music??[]),...next].map(clip=>clip.audioId));return {...changePage(ensurePages(prior),{music:next}),audio:(prior.audio??[]).filter(track=>used.has(track.id))};});
    if(action==='delete')setTimelineSelection(null);
    if(action==='duplicate'){const index=list.findIndex(clip=>clip.id===id);if(next[index+1])setTimelineSelection({type:'music',id:next[index+1].id});}
    if(action==='split'){const index=list.findIndex(clip=>clip.id===id);if(next[index+1])setTimelineSelection({type:'music',id:next[index+1].id});}
  }
  async function importMusic(file){
    if(!file)return;
    setAssetBusy(true);
    try{
      if(!isAudio(file)&&!/^video\//.test(file.type))throw Error('Choose an audio file');
      const source=await loadMedia({kind:'audio',blob:file,name:file.name});
      const pageId=pageFor(project)?.id,start=current>=duration-.3?0:current,track={id:itemId(),source},clipId=itemId();
      mutateProject(prior=>{
        const prepared=ensurePages(prior),page=pageFor(prepared);if(page?.id!==pageId)return prior;
        const music=addMusicClip(page.settings.music,{id:track.id,duration:source.duration},{start,videoDuration:duration,clipId});
        return {...changePage(prepared,{music}),audio:[...(prior.audio??[]),track]};
      });
      setTimelineSelection({type:'music',id:clipId});
    }catch(error){notify(error.message||'Could not open audio');}
    finally{if(assetAlive.current)setAssetBusy(false);}
  }
  // Captions are typed by hand and timed on the timeline.
  function commitCaptions(next){mutateProject(prior=>changePage(ensurePages(prior),{chatCaptions:captionItems(next).length?next:null}));}
  function changeCaptions(action,id,value){
    const captions=chatCaptions??{style:'bubble',items:[]};
    if(action==='add'){const next=addCaption(captions,{start:Math.min(value,Math.max(0,duration-.5)),duration}),known=new Set(captionItems(captions).map(item=>item.id)),added=captionItems(next).find(item=>!known.has(item.id));commitCaptions(next);if(added){setTimelineSelection({type:'caption',id:added.id});sequence.seek(Math.min(added.start+.35,(added.start+added.end)/2));}return;}
    if(action==='style'){commitCaptions({...captions,style:value});return;}
    if(action==='delete'){commitCaptions(removeCaption(captions,id));setTimelineSelection(null);return;}
    if(action==='patch')commitCaptions(updateCaption(captions,id,value));
  }
  function commitTimeline(next){mutateProject(prior=>changePage(ensurePages(prior),{timeline:next,showcase:null}));}
  function patchSequence(type,id,patch){commitTimeline(updateTimeline(timeline,type,id,patch));}
  function selectTimeline(type,id,{settings=false}={}){
    if(!type){setTimelineSelection(null);return;}
    sequence.seek(current);setTimelineSelection({type,id});setKeyframeId(null);
    const entry=({clip:timeline.main,overlay:timeline.overlays,gesture:timeline.gestures,camera:timeline.cameras}[type]??[]).find(c=>c.id===id);
    const parent=type==='gesture'||type==='camera'?timelineOwner(timeline,entry?.clipId):timelineOwner(timeline,id);
    if(parent?.objectId)mutateProject(prior=>baseSettings.pageObjects.some(o=>o.id===parent.objectId)?selectObject(prior,parent.objectId):changePage(prior,{selectedLayerId:parent.objectId}));
    if(type==='gesture'||type==='camera'){sequence.seek(effectTime(timeline,entry));if(activePanel)switchControls(null);}
    else {if(parent&&(current<parent.start||current>=parent.start+clipSpan(parent)))sequence.seek(parent.start);const text=baseSettings.layers.some(l=>l.id===parent?.objectId&&l.type==='text');
      // Selecting a clip keeps the open panel; only text or an explicit Clip settings request switches it.
      if(text)switchControls(null,'text');}
  }
  function deleteTimeline(type=timelineTarget?.type,id=timelineTarget?.id){if(!id)return;const next=removeTimelineItem(timeline,type,id);if(next===timeline)return;mutateProject(prior=>{let p=changePage(ensurePages(prior),{timeline:next,showcase:null});const entry=({clip:timeline.main,overlay:timeline.overlays}[type]??[]).find(e=>e.id===id);if(entry&&![...next.main,...next.overlays].some(e=>e.objectId===entry.objectId)){const page=pageFor(p);p={...p,pages:p.pages.map(pg=>pg.id===page.id?{...pg,objects:pg.objects.filter(o=>o.id!==entry.objectId),settings:{...pg.settings,layers:pg.settings.layers.filter(l=>l.id!==entry.objectId)}}:pg)};}return p;});setTimelineSelection(null);setKeyframeId(null);}
  function splitVideo(){const clip=timelineTarget?.type==='overlay'?owner:activeMain;if(clip)commitTimeline(splitTimelineClip(timeline,clip.id,current));}
  function updateVideo(patch){update(patch);}
  const selectedMoment=timelineTarget?.type==='gesture'?selectedEntry:null;
  const selectedCamera=timelineTarget?.type==='camera'?selectedEntry:null;
  const cameraKeys=selectedCamera?cameraFrames(selectedCamera,owner):[];
  const selectedKeyframe=cameraKeys.find(k=>k.id===keyframeId)??cameraKeys.reduce((a,b)=>Math.abs(b.time-toSourceTime(owner,current))<Math.abs(a.time-toSourceTime(owner,current))?b:a,cameraKeys[0]);
  const placementMoment=selectedMoment??(selectedCamera?{
    ...selectedCamera,...(selectedKeyframe??selectedCamera.legacyMoment??{x:.5,y:.5,zoom:1.65}),
    ...(selectedCamera.preset?{zoom:Math.max(1,...cameraKeys.map(key=>key.zoom))}:{}),gesture:'none',focus:true
  }:null);
  function patchPlacement(patch){
    // Touches and zoom points stay on the screen: a ring past the edge would be cut off mid-way.
    patch=Object.fromEntries(Object.entries(patch).map(([key,value])=>['x','y','endX','endY'].includes(key)&&Number.isFinite(value)?[key,Math.max(.02,Math.min(.98,value))]:[key,value]));
    if(selectedMoment)patchSequence('gesture',selectedMoment.id,patch);
    else if(selectedCamera){
      const keys=cameraKeys.map(k=>selectedCamera.preset||k.id===selectedKeyframe?.id?{...k,...patch,id:k.id,time:k.time,zoom:k.zoom}:k);
      patchSequence('camera',selectedCamera.id,{legacy:false,composition:selectedCamera.composition??selectedCamera.legacy,keyframes:keys});
    }
  }
  function addSequenceEffect(kind,point,replace=false){
    const previous=replace?(selectedMoment??selectedCamera):null;
    const parent=previous?owner:timelineTarget?.type==='overlay'&&owner&&targetObject&&current>=owner.start&&current<owner.start+clipSpan(owner)?owner:activeMain;
    if(!parent)return;
    let sourceTime=previous?.time??Math.max(parent.in,Math.min(parent.out-.001,toSourceTime(parent,current)));const id=previous?.id??timelineId();
    // Tap, Hold, Tap… in a row play one after another: a new effect starts where the touch (or
    // zoom) already at the playhead ends, instead of stacking on the same instant.
    if(!previous){
      // A touch ring appears ~0.37 s before the finger lands; one at the clip's first frame would
      // lose that and flash by. New touches start at least 0.45 s in.
      if(kind!=='zoom'&&sourceTime<parent.in+.45&&parent.out-parent.in>1.2)sourceTime=parent.in+.45;
      const same=kind==='zoom'?timeline.cameras.map(c=>({time:c.time,end:c.time+(c.duration??1.9),clipId:c.clipId})):timeline.gestures.map(g=>({time:g.time,end:g.time+(g.duration??.65),clipId:g.clipId}));
      let moved=true;while(moved){moved=false;for(const item of same)if(item.clipId===parent.id&&item.time<=sourceTime+.01&&item.end>sourceTime+.01){sourceTime=item.end+.1;moved=true;}}
      if(sourceTime>parent.out-.3){notify(t('No room after the last effect. Move the playhead to add one.'));return;}
    }
    const position=point??(previous?{x:placementMoment?.x??.5,y:placementMoment?.y??.5}:{x:.5,y:.5});
    const gestures=timeline.gestures.filter(item=>item.id!==id),cameras=timeline.cameras.filter(item=>item.id!==id);
    const savedDuration=previous&&previous.gesture!=='tap'?previous.duration:undefined;
    if(kind==='zoom'){
      const length=Math.min(savedDuration??1.9,parent.out-sourceTime),ramp=Math.min(.35,length/3),holdEnd=sourceTime+length-ramp;
      const key=(time,zoom)=>({id:timelineId(),time,...position,zoom,easing:'smooth'});
      const camera={id,clipId:parent.id,time:sourceTime,duration:length,preset:true,keyframes:[key(sourceTime,1),key(sourceTime+ramp,1.65),key(holdEnd,1.65),key(sourceTime+length,1)]};
      commitTimeline({...timeline,gestures,cameras:[...cameras,camera]});setTimelineSelection({type:'camera',id});setKeyframeId(null);
    }else{
      const gesture={id,clipId:parent.id,time:sourceTime,gesture:kind,duration:Math.min(kind==='tap'?.65:Math.min(4,Math.max(.3,savedDuration??1)),parent.out-sourceTime),...position,endX:previous?.endX??position.x,endY:previous?.endY??(position.y>.25?position.y-.25:position.y+.25),...ringOf(previous??gestures.at(-1))};
      commitTimeline({...timeline,cameras,gestures:[...gestures,gesture]});setTimelineSelection({type:'gesture',id});setKeyframeId(null);
    }
    // Show the new effect: the playhead goes to where it starts.
    sequence.seek(previous?current:Math.max(parent.start,toProjectTime(parent,sourceTime)));if(activePanel)switchControls(null);return id;
  }
  function addTimeline(kind){
    if(assetBusy)return;
    if(kind==='clip'||kind==='overlay'||kind==='media'){sequenceImport.current={kind,pageId:currentPage.id,start:current};sequenceInput.current.accept=kind==='clip'?'video/*':'image/*,video/*';sequenceInput.current.click();return;}
    if(kind==='text'){createText();return;}
    addSequenceEffect(kind);
  }
  async function importSequence(files){
    const request=sequenceImport.current;sequenceImport.current=null;if(!request||!files.length)return;
    let loaded=[];setAssetBusy(true);
    try{
      for(const file of files){if(!isMedia(file))throw Error('Choose an image or video');const source=await loadMedia(fromFile(file));loaded.push({id:itemId(),source,settings:{...defaults,...presentationFor(source)}});}
      if(!assetAlive.current){for(const item of loaded)releaseMedia(item.source);return;}
      mutateProject(prior=>{
        const prepared=ensurePages(prior);if(pageFor(prepared)?.id!==request.pageId){for(const item of loaded)releaseMedia(item.source);return prior;}
        const before=sceneFor(prepared),track=timelineFor(before.settings,before.source),oldIds=new Set(pageFor(prepared).objects.map(o=>o.id));
        let next=appendItems(prepared,loaded,{overlay:true}),page=pageFor(next);
        const added=page.objects.filter(o=>!oldIds.has(o.id)),main=[...track.main],overlays=[...track.overlays];
        // Media in the video editor: a video joins the end of the video as a clip; a photo goes on
        // top of it at the playhead.
        const kindOf=media=>request.kind==='media'?(media.kind==='video'?'clip':'overlay'):request.kind,kinds=new Map();
        for(const object of added){const media=next.items.find(i=>i.id===object.itemId).source,kind=kindOf(media),duration=media.kind==='video'?media.element.duration:Math.max(.1,timelineDuration(track)-request.start);kinds.set(object.id,kind);
          const entry={id:timelineId(),objectId:object.id,in:0,out:duration,volume:kind==='clip'?1:0};
          if(kind==='clip')main.push(entry);else overlays.push({...entry,start:request.start});
        }
        next={...next,pages:next.pages.map(pg=>pg.id===page.id?{...pg,objects:pg.objects.map(object=>{if(!added.some(o=>o.id===object.id))return object;const original=loaded.find(i=>i.id===object.itemId);return {...object,slot:{x:0,y:0,width:1,height:1},pose:{...object.pose,...presentationFor(original.source),autoLayout:false,...(kinds.get(object.id)==='overlay'?{scale:46}:{} )}};})}:pg)};next=changePage(next,{timeline:{...track,main,overlays},showcase:null});return next;
      });
    }catch(error){for(const item of loaded)releaseMedia(item.source);notify(error.message||'Could not open media');}finally{if(assetAlive.current)setAssetBusy(false);}
  }
  function changeBlur(changes,remember=false){
    update(patchBlur(settings,blurSession.target,changes));
  }
  function openBlur(){sequence.seek(current);const targets=blurTargets(settings,scene.source);setBlurSession(s=>({...s,target:targets.some(item=>item.id===settings.selectedLayerId)?settings.selectedLayerId:'background',selected:null}));switchControls('blur');}


  // Lifts the boxed part of the selected screenshot into a new card above it (one undo step).
  function popOut(){
    const box=popSession?.box,objects=settings.pageObjects??[],index=objects.findIndex(item=>item.id===popSession?.id),object=objects[index];
    const sources=Array.isArray(scene.source)?scene.source:[scene.source],media=object&&sources[object.index];
    if(!box||!media)return;
    const [width,height]=ratios[settings.ratio],map=mediaMapping(settings,media,width,height,index);
    const [a,b,c,mid]=[{x:box.x,y:box.y},{x:box.x+box.w,y:box.y},{x:box.x,y:box.y+box.h},{x:box.x+box.w/2,y:box.y+box.h/2}].map(map.to);
    const region={cx:mid.x,cy:mid.y,width:Math.hypot(b.x-a.x,b.y-a.y),height:Math.hypot(c.x-a.x,c.y-a.y)};
    const adjust=Object.fromEntries(['brightness','contrast','saturation','warmth'].filter(key=>object.pose[key]!=null).map(key=>[key,object.pose[key]]));
    const pose=popOutPose(media,box,region,{width,height},{zoom:popSizes.find(([key])=>key===popSession.size)?.[2]??1.2,objectCx:pageObjectGeometry(settings,media,width,height,object).cx,adjust});
    mutateProject(prior=>insertPopOut(prior,popSession.id,pose));setPopSession(null);switchControls(null);notify(t('Popped out'));
  }
  async function switchControls(next, modal = null) {
    if(next===panel&&modal===sheet)return;
    const stage=controlStage.current,previous=panel;
    const changed=await switchPanel(stage,()=>{setPanel(next);setShadowWheel(false);if(modal||next==='pattern')setSheet(modal);});
    if(changed&&!modal)stage.querySelector(next?'.panel-back,.controls-back':`[data-tool="${previous}"]`)?.focus({preventScroll:true});
  }

  function openText() {
    const model=textModel(settings);
    if(model.enabled&&model.text.trim()&&!Array.isArray(settings.layers))update(patchText(settings,{}));
    sequence.seek(current);
    switchControls(null,'text');
  }
  function closeTools() {
    setSheet(null);
    controlStage.current?.querySelector('[data-tool="tools"]')?.focus({preventScroll:true});
  }
  function createText() {const patch=addText(baseSettings,'Text');if(timeline){const id=patch.selectedLayerId;patch.timeline={...timeline,overlays:[...timeline.overlays,{id:timelineId(),objectId:id,start:current,in:0,out:Math.max(.1,duration-current),volume:0}]};}update(patch);sequence.seek(current);setTextFocus(value=>value+1);switchControls(null,'text');}
  function selectText() {sequence.seek(current);if(sheet!=='text')switchControls(null,'text');}
  // Tapping the phone keeps tool groups open (and moves Background/More to Phone); other inspectors close.
  function selectImage(){if(settings.imagePattern&&!settings.locked){switchControls('pattern');return;}
    if(sheet){switchPanel(controlStage.current,()=>setSheet(null));return;}
    if(panel==='canvas'||panel==='more'){switchControls('phone');return;}
    if(panel&&panel!=='edges'&&panel!=='phone')switchPanel(controlStage.current,()=>{setPanel(null);setShadowWheel(false);});}
  function openImageEdges(id=settings.selectedLayerId??'device'){update({selectedLayerId:id});switchPanel(controlStage.current,()=>{setSheet(null);setPanel(id==='background'?'edges':'borders');});}
  function dismissSelection(){
    if(settings.selectedLayerId!=null)update({selectedLayerId:null});
    document.activeElement?.blur();
    // Only animate when something is actually open; otherwise the tools would blink on every tap.
    if(panel||sheet||shadowWheel)switchPanel(controlStage.current,()=>{setSheet(null);setPanel(null);setShadowWheel(false);});
  }
  function goToPage(index){
    sequence.seek(current);
    setBlurPreview(null);
    mutateProject(prior=>selectPage(prior,index));
  }
  const swipeEnabled=!typing&&!sheet&&!effectEditing&&!busy&&count>1;
  const pageSwipe=usePageSwipe({index:pageIndex,count,onPage:goToPage,onTap:dismissSelection,disabled:!swipeEnabled});
  useEffect(()=>{
    const dismiss=event=>{
      if(canvasGestureActive()||!event.target.closest('.app-shell.is-editor')||event.target.closest('button,a,input,textarea,label,.control-sheet,.text-floating-toolbar,.selection-more-menu,.picker,.bottom-sheet'))return;
      const preview=event.target.closest('.preview');
      if(swipeEnabled&&preview&&pageSwipeMargin(preview,event))return;
      dismissSelection();
    };
    document.addEventListener('pointerdown',dismiss);return()=>document.removeEventListener('pointerdown',dismiss);
  },[panel,sheet,update,settings.selectedLayerId,swipeEnabled]);
  useLayoutEffect(()=>{
    if(!typing)return;
    const viewport=window.visualViewport;
    const editor=typingHost.current?.closest('.editor');
    const shell=editor?.closest('.app-shell');
    const resize=()=>shell?.style.setProperty('--typing-height',Math.floor(viewport?.height??innerHeight)+'px');
    resize();
    viewport?.addEventListener('resize',resize);
    window.addEventListener('resize',resize);
    return()=>{
      viewport?.removeEventListener('resize',resize);
      window.removeEventListener('resize',resize);
      shell?.style.removeProperty('--typing-height');
    };
  },[typing]);
  async function closeInspector() {
    document.activeElement?.blur();
    const changed=await switchPanel(controlStage.current,()=>setSheet(null));
    if(changed)controlStage.current?.querySelector(`[data-tool="${sheet==='layers'?'layers':sheet==='mark'?'mark':'watermark'}"]`)?.focus({preventScroll:true});
  }

  useLayoutEffect(()=>{
    if(!backHandler)return;
    const dismiss=()=>{
      const dialog=[...document.querySelectorAll('dialog[open]')].at(-1);
      if(dialog){dialog.dispatchEvent(new Event('cancel',{cancelable:true}));return true;}
      const menu=document.querySelector('.sequence-menu,.sequence-cluster-menu,.selection-more-menu');
      if(menu){menu.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));document.activeElement?.blur();return true;}
      if(typing){document.activeElement?.blur();setTyping(false);return true;}
      if(sheet){
        const inspector=controlStage.current?.querySelector('.text-inspector');
        if(inspector)inspector.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
        else closeInspector();
        return true;
      }
      if(panel){if(shadowWheel)setShadowWheel(false);else switchControls(null);return true;}
      if(fillTarget){setFillTarget(null);return true;}
      return false;
    };
    backHandler.current=dismiss;return()=>{if(backHandler.current===dismiss)backHandler.current=null;};
  });
  function togglePlayback(){sequence.toggle();}
  const visibleScene=timeline?{...scene,settings:{...sequence.settings,_timelineWaiting:!sequence.ready,_showcaseEditing:plainFrame&&!playing},source:sequence.sources}:scene;
  // Play under the canvas is an explicit request, so it runs even with reduced motion; the panel's automatic loop does not.
  // Effects automation across pages. Both are one undoable step through mutateProject.
  function magicEffects(seconds){const premium=premiumActive(profile);mutateProject(prior=>applyEffectToPages(prior,(pose,index)=>({motion:magicEffect(pose,index,premium),...(seconds?{motionSeconds:seconds}:{})})));notify(t(count>1?'Magic effects added to every page':'Magic effect added'));}
  function applyEffectToAll(motion,seconds){mutateProject(prior=>applyEffectToPages(prior,()=>({motion,motionSeconds:seconds||undefined})));notify(t('Effect added to every page'));}
  const [effectPreview,setEffectPreview]=useState(false),[magicOpen,setMagicOpen]=useState(false),stillHasMotion=!video&&sceneHasMotion(visibleScene.settings);
  // Fetch the 3D phone as soon as a 3D effect is on the page, so the first turn is already solid.
  const usesDepth=sceneUsesDepthEffect(visibleScene.settings);
  useEffect(()=>{if(usesDepth)loadPhone3d().catch(()=>{});},[usesDepth]);
  useEffect(()=>{setEffectPreview(false);},[activePanel,pageIndex]);
  useEffect(()=>{setMagicOpen(false);},[activePanel,pageIndex,sheet,typing]);
  // Effects live in the canvas's Magic tray; it works on the selected object, or the first phone.
  function openMagic(){setAddOpen(false);if(!hasSelectedObject){const first=currentPage?.objects.find(object=>!object.pose.hideDevice&&!object.pose.assetKind);if(first)mutateProject(prior=>selectObject(prior,first.id));}setMagicOpen(true);}
  const effectLoop=stillHasMotion&&((magicOpen&&!reduceMotion)||effectPreview)?effectLength(visibleScene.settings):0;
  const [groupTool,setGroupTool]=useState({phone:'device',canvas:'background'}),[addOpen,setAddOpen]=useState(false);
  // Animation panel open + video playing: tap, hold or slide on the screen where the finger went.
  // Touches are kept while the video plays and added together when it pauses or the panel closes.
  const [recordedCount,setRecordedCount]=useState(0),recorded=useRef([]),currentRef=useRef(current);
  currentRef.current=current;
  // Touches are added with the Tap / Hold / Swipe / Zoom buttons under the timeline; playing
  // the video never records them.
  const liveTouches=false;
  function gestureFrom(track,touch){
    const parent=placedClips(track).find(c=>touch.time>=c.start&&touch.time<c.end);if(!parent)return null;
    const time=toSourceTime(parent,touch.time),room=Math.max(.001,parent.out-time);
    return {id:timelineId(),clipId:parent.id,time,gesture:touch.kind,x:touch.x,y:touch.y,endX:touch.endX??touch.x,endY:touch.endY??touch.y,duration:touch.kind==='tap'?Math.min(.65,room):Math.min(room,4,Math.max(.3,touch.duration??1)),...ringOf(track.gestures.at(-1)),...(touch.auto?{auto:true}:{})};
  }
  function commitRecorded(){
    const touches=recorded.current;recorded.current=[];setRecordedCount(0);if(!touches.length)return;
    mutateProject(prior=>{const ready=ensurePages(prior),current=sceneFor(ready),track=timelineFor(current.settings,current.source);if(!track)return prior;
      const gestures=touches.map(touch=>gestureFrom(track,touch)).filter(Boolean);
      return changePage(ready,{timeline:{...track,gestures:[...track.gestures,...gestures]},showcase:null});});
    notify(t('{count} touches added').replace('{count}',touches.length));
  }
  useEffect(()=>{if(!liveTouches&&recorded.current.length)commitRecorded();},[liveTouches]);
  const framed=settings.device!=='flat',selectedText=!!baseSettings.layers?.some(l=>l.id===baseSettings.selectedLayerId&&l.type==='text');
  const tabContext=sheet==='mark'?'more':sheet==='tools'?'tools':sheet==='text'||selectedText?'watermark':activePanel==='shadow'?'shadow':activePanel==='motion'?'more':hasSelectedObject?'phone':null;
  const phoneChips=[{key:framed?'device':'image',label:framed?'Phone':source?.kind==='video'?'Video':'Image'},{key:'screen',label:'Status bar',disabled:!framed},...(video?[{key:'size',label:'Ratio'}]:[])];
  const canvasChips=[{key:'background',label:'Background'},{key:'atmosphere',label:'Atmosphere'}];
  const firstPhoneTool=phoneChips[0].key,phoneTool=phoneChips.find(chip=>chip.key===groupTool.phone&&!chip.disabled)?.key??(groupTool.phone==='device'||groupTool.phone==='image'?firstPhoneTool:firstPhoneTool),canvasTool=canvasChips.some(chip=>chip.key===groupTool.canvas)?groupTool.canvas:'background';
  // While the Phone panel is open, dragging the selected phone turns it in 3D instead of moving it.
  objectActions.orbit=activePanel==='phone'&&phoneTool==='device'&&!video;
  // Status bar controls: glide the preview in on the top of the phone so time and battery
  // changes are visible, then glide back to the user's own zoom when the controls close.
  const statusPeek=!video&&activePanel==='phone'&&phoneTool==='screen'&&!!settings.pageObjects?.some(item=>item.id===settings.selectedLayerId);
  const [peek,setPeek]=useState(0);
  useEffect(()=>{
    const target=statusPeek?1:0;if(reduceMotion){setPeek(target);return;}
    let frame=0,start=null,from=null;
    const step=now=>{start??=now;setPeek(prior=>{from??=prior;const t=Math.min(1,(now-start)/380),e=1-(1-t)**3;return from+(target-from)*e;});if(now-start<380)frame=requestAnimationFrame(step);};
    frame=requestAnimationFrame(step);return()=>cancelAnimationFrame(frame);
  },[statusPeek]);
  const previewSeconds=video?duration:effectLoop||0,sceneWithSeconds=previewSeconds&&sceneHasMotion(visibleScene.settings)?{...visibleScene,settings:{...visibleScene.settings,renderSeconds:previewSeconds}}:visibleScene;
  const artboardScene=peek>.001&&visibleScene.settings.pageObjects?{...sceneWithSeconds,settings:{...sceneWithSeconds.settings,pageObjects:visibleScene.settings.pageObjects.map(item=>item.id===settings.selectedLayerId?{...item,pose:{...item.pose,zoom:zoomLevel(item.pose.zoom)+(80-zoomLevel(item.pose.zoom))*peek}}:item)}}:sceneWithSeconds;
  const tabs=[{key:'phone',label:framed?'Phone':source?.kind==='video'?'Video':'Image',icon:<Icon name={framed?'device':source?.kind==='video'?'video':'image'}/>,disabled:!settings.pageObjects?.length},{key:'borders',label:'Borders',icon:<Icon name="borders"/>,disabled:!settings.pageObjects?.length},{key:'canvas',label:'Background',icon:<Icon name="background"/>},{key:'watermark',label:'Text',icon:<Icon name="text"/>},{key:'tools',label:'Assets',icon:<Icon name="tools"/>},{key:'shadow',label:'Shadow',icon:<Icon name="shadow"/>,disabled:!settings.pageObjects?.length},{key:'more',label:'More',icon:<Icon name="more"/>}];
  const moreItems=[
    ...(settings.pageObjects?[{key:'annotate',label:'Annotate',icon:<Icon name="annotate"/>,action:()=>switchControls(null,'callout')}]:[]),
    {key:'adjust',label:'Adjust',icon:<Icon name="adjust"/>,disabled:!hasSelectedObject,action:()=>{mutateProject(prior=>ensurePages(prior));switchControls('adjust');}},
    {key:'blur',label:'Blur',icon:<Icon name="blur"/>,action:openBlur},
    {key:'layers',label:'Layers',icon:<Icon name="layers"/>,action:()=>switchControls(null,'layers')},
    {key:'mark',label:'Watermark',icon:<Icon name="mark"/>,action:()=>openGroup('mark')},
  ];
  const addItems=[
    {key:'media',label:'Media',caption:video?'Photos go on top, videos join the end':'Photos and videos from your gallery',icon:<Icon name="image"/>,action:()=>timeline?addTimeline('media'):chooseSource()},
    {key:'text',label:'Text',caption:'Title or caption',icon:<Icon name="text"/>,action:createText},
    ...(settings.pageObjects?[{key:'annotate',label:'Annotate',caption:'Arrows, steps, zoom',icon:<Icon name="annotate"/>,action:()=>switchControls(null,'callout')}]:[]),
    {key:'asset',label:'Assets',caption:'Mockups, shapes and art',icon:<Icon name="tools"/>,action:()=>setSheet('tools')},
  ];
  // The Telegram profile is ready before the Watermark sheet opens: one tap uses it.
  const [profileMark,setProfileMark]=useState(null);
  useEffect(()=>{
    if(!profile)return;let alive=true;
    makeProfileBadge(profile,telegram).then(async({text,badge})=>{if(badge.avatar)await loadBadgeAvatar(badge.avatar);if(alive)setProfileMark({name:[profile.firstName,profile.lastName].filter(Boolean).join(' ')||text,handle:text,avatar:badge.avatar??'',initials:badge.initials??''});}).catch(()=>{});
    return()=>{alive=false;};
  },[profile?.id]);
  const mod=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent)?'⌘':'Ctrl+';
  const railTab=sheet==='text'?'watermark':sheet==='tools'?'tools':sheet==='mark'?'more':activePanel==='canvas'||activePanel==='phone'||activePanel==='borders'||activePanel==='shadow'||activePanel==='more'?activePanel:null;
  function closeAll(){setSheet(null);switchControls(null);}
  // Desktop keyboard: Delete removes the selection, ⌘/Ctrl+D duplicates it, Esc closes the panel or deselects.
  const keyActions=useRef(null);
  keyActions.current={selected:hasSelectedObject?pageFor(project)?.selectedObjectId:null,panel:activePanel||sheet,remove:objectActions.onRemove,duplicate:objectActions.onDuplicate,close:closeAll,deselect:()=>objectActions.onDeselect?.()};
  useEffect(()=>{
    const keydown=event=>{
      const a=keyActions.current,target=event.target;
      if(event.defaultPrevented||target.closest?.('input,textarea,select,[contenteditable="true"],dialog[open]')||document.querySelector('dialog[open]'))return;
      if((event.key==='Delete'||event.key==='Backspace')&&a.selected){event.preventDefault();a.remove(a.selected);}
      else if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='d'&&a.selected){event.preventDefault();a.duplicate(a.selected);}
      else if(event.key==='Escape'){if(a.panel){event.preventDefault();a.close();}else if(a.selected){event.preventDefault();a.deselect();}}
    };
    document.addEventListener('keydown',keydown);return()=>document.removeEventListener('keydown',keydown);
  },[]);
  function openGroup(key){
    if(key==='watermark')return openText();
    if(key==='tools')return setSheet('tools');
    if(key==='mark'){sequence.seek(current);return switchControls(null,'mark');}
    if((key==='phone'||key==='motion'||key==='shadow'||key==='borders')&&!hasSelectedObject){const first=currentPage?.objects.find(object=>!object.pose.hideDevice&&!object.pose.assetKind);if(first)mutateProject(prior=>selectObject(prior,first.id));}
    if(panel===key)return;
    switchControls(key);
  }
  function controlsFor(key){
    const flat=!settings.pageObjects&&settings.device==='flat'&&['edges','image','shadow'].includes(key),locked=!hasSelectedObject&&['motion','device','image','edges','shadow','screen'].includes(key);
    return <fieldset className="control-fields" disabled={locked} {...(locked?{inert:''}:{})}><EditorControls videoTime={current} videoLength={duration} premium={premiumActive(profile)} onPremium={onPremium} effectPages={count} onMagicEffects={project.pages?magicEffects:undefined} onApplyEffectToAll={project.pages?applyEffectToAll:undefined} videoSeconds={duration} fitObject={mode=>{const id=pageFor(project)?.selectedObjectId;if(id)mutateProject(prior=>fitObjectToCanvas(prior,id,mode));}} panel={key} settings={flat?imageSettings(settings):settings} update={patch=>update(flat&&imageLayers(settings).some(layer=>layer.id===settings.selectedLayerId)?patchImage(settings,settings.selectedLayerId,patch):patch)} source={source} photo={photo} pickPhoto={pickPhoto} replaceSource={source?.kind==='video'?replaceVideoSource:replaceSource}
      removeSource={removeSource} openTime={() => setSheet('time')} collage={collage} removeFrame={project.pages&&settings.device!=='flat'?()=>mutateProject(prior=>toggleFrameAtCurrentSize(prior,pageFor(prior).selectedObjectId)):undefined} shadowWheel={shadowWheel} onShadowWheel={setShadowWheel}/></fieldset>;
  }
  return <div className="editor page" data-magic={magicOpen?'true':undefined} data-typing={typing?'true':undefined} data-video={video?'true':undefined} data-sheet={sheet ?? undefined} data-panel={activePanel ?? undefined} data-free={settings.device==='flat'?'true':undefined} data-shadow-wheel={activePanel==='shadow'&&shadowWheel?'true':undefined}>
    {/* Desktop: the tools stay in a rail beside the canvas; CSS hides it on phones. */}
    <ToolTabs className="editor-rail" tabs={tabs} context={tabContext} active={railTab} onOpen={key=>railTab===key&&key!=='tools'&&key!=='watermark'?closeAll():openGroup(key)}/>
    <div className="preview" style={{'--canvas-ratio':{portrait:.8,story:.5625,wide:16/9,appstore:1320/2868}[visibleScene.settings.ratio]??1,'--canvas-cap':'100dvh'}} data-page-swipe={swipeEnabled?true:undefined} {...pageSwipe}>
      <Artboard key={currentPage?.id??'single'} magic={settings.pageObjects?.length&&!typing&&timelineSelection?.type!=='caption'?{open:magicOpen,onClose:()=>setMagicOpen(false),onOpen:openMagic,settings,update,video,pages:count,onMagic:video?undefined:magicEffects,onPreview:video&&timeline?()=>{const from=Number.isFinite(settings.motionFrom)?settings.motionFrom:current>=duration-.5?0:current;sequence.play(from);}:undefined,onApplyAll:project.pages?applyEffectToAll:undefined,defaultSeconds:video&&duration?duration:EFFECT_SECONDS,disabled:busy}:null} effectLoop={effectLoop} livePlayback={video&&playing&&timeline?sequence.liveFrame:null} peeking={peek>.001} onEmptyAdd={()=>chooseSource()} touchRecorder={liveTouches?{source:scene.source[targetObject.index],index:visibleScene.settings.pageObjects.findIndex(o=>o.id===targetObject.id),now:()=>currentRef.current,count:recordedCount,onTouch:touch=>{recorded.current.push(touch);setRecordedCount(recorded.current.length);}}:null} scene={artboardScene} mediaError={sequence.error} onRetryMedia={sequence.retry} ready={ready} time={video ? progress : 0} add={{open:addOpen,items:addItems,onOpen:()=>{setMagicOpen(false);setAddOpen(true);},onClose:()=>setAddOpen(false)}} busy={busy||assetBusy} video={video} textEditing={sheet==='text'} onTextTyping={setTyping} typingHost={typingHost} onCrop={()=>switchControls('crop')} pickPhoto={pickPhoto} onBackgroundDuplicate={()=>{if(photo)mutateProject(prior=>appendItems(ensurePages(prior),[{id:itemId(),source:photo,settings:{...defaults,device:'flat',fit:'contain',cleanup:'off'}}],{overlay:true}));}} updateText={update} onSelectCallout={()=>{if(sheet!=='callout')switchControls(null,'callout');}} onSelectText={selectText} textFocus={textFocus} onSelectImage={selectImage} onImageEdges={openImageEdges} blurSession={activePanel==='blur'?blurSession:null} setBlurSession={setBlurSession} popSession={activePanel==='popout'?popSession:null} setPopSession={setPopSession} changeBlur={changeBlur} blurPreview={blurPreview} setBlurPreview={setBlurPreview} blurAdjusting={blurAdjusting} objectActions={objectActions} cutoutBusy={cutoutBusy} showcaseEditing={!!video&&!playing&&plainFrame} showcasePlaying={!!video&&playing} showcaseEditor={timeline&&effectEditing&&!playing&&!zoomPeek&&placementMoment&&targetObject?{source:scene.source[targetObject.index],media:visibleScene.source,index:visibleScene.settings.pageObjects.findIndex(o=>o.id===targetObject.id),moment:placementMoment,onAdd:point=>addSequenceEffect('tap',point),onPatch:patchPlacement,disabled:false}:null}/>
      {video&&!settings.imagePattern&&activePanel==='phone'&&phoneTool!=='size'&&videoSettings.device!=='flat'&&settings.pageObjects?.length>0&&<PreviewZoom settings={videoSettings} update={updateVideo}/>}
      {!video&&settings.pageObjects&&<EditorContextRow disabled={busy||!project.items.length} index={pageIndex} count={count} onPage={goToPage} onManage={()=>setSheet('merge')} ratio={settings.ratio} onRatio={ratio=>update({ratio})} effectPlaying={!!effectLoop} onEffectPlay={stillHasMotion&&activePanel!=='motion'?()=>setEffectPreview(on=>!on):undefined}/>}
      {video&&count>1&&<EditorContextRow disabled={busy||!project.items.length} index={pageIndex} count={count} onPage={goToPage} onManage={()=>setSheet('merge')}/>}
      <React.Suspense fallback={null}>
      {timeline&&<VideoTimeline timeline={timeline} objects={baseSettings.pageObjects} sources={scene.source} current={current} duration={duration} playing={playing} selection={selectedTimelineItem?timelineSelection:null} editingEffects={effectEditing} onPeekZoom={setZoomPeek}
        effect={hasSelectedObject&&hasMotion(settings)?{id:'motion',label:t(motionEffects.find(item=>item.id===settings.motion)?.label??'Effect'),from:Number.isFinite(settings.motionFrom)?settings.motionFrom:0,to:Number.isFinite(settings.motionTo)?Math.min(duration,settings.motionTo):duration}:null}
        onEffect={patch=>update(patch)} onOpenEffect={settings.pageObjects?.length?openMagic:undefined}
        onPlay={togglePlayback} onSeek={sequence.seek} onSelect={selectTimeline} onPatch={patchSequence} onSplit={splitVideo} onReplace={(id,kind,clipId)=>replaceObjectSource?.(id,kind,clipId)} onDelete={deleteTimeline} onAdd={addTimeline}
        captions={chatCaptions} onCaptions={changeCaptions}
        music={musicClips} onAddMusic={()=>musicInput.current?.click()} onMusic={changeMusic}
        onReorder={(id,index)=>{const main=[...timeline.main],from=main.findIndex(c=>c.id===id);if(from<0)return;const [clip]=main.splice(from,1);main.splice(index,0,clip);commitTimeline({...timeline,main});}}/>}
      </React.Suspense>
    </div>
    <div className="control-sheet">
      <div className="text-typing-host" ref={typingHost}/>
      <div className="control-stage" ref={controlStage}>
      <React.Suspense fallback={null}>
      {activePanel==='pattern'&&settings.imagePattern&&hasSelectedObject?<PatternInspector pattern={settings.imagePattern} onChange={imagePattern=>update({imagePattern})} onDone={()=>switchControls(null)}/>:activePanel==='crop'?<CropInspector edges={settings.selectedLayerId==='background'?settings.backgroundPose?.imageEdges:settings.imageEdges} onEdges={imageEdges=>update(settings.selectedLayerId==='background'?{backgroundPose:{...settings.backgroundPose,imageEdges}}:{imageEdges})} value={settings.selectedLayerId==='background'?settings.backgroundPose?.imageCrop:settings.imageCrop} onChange={imageCrop=>update(settings.selectedLayerId==='background'?{backgroundPose:{...settings.backgroundPose,imageCrop}}:{imageCrop})} onDone={()=>switchControls(null)}/>:activePanel==='shadow'&&hasSelectedObject?<ShadowInspector settings={settings} update={update} onDone={()=>switchControls(null)}/>:activePanel==='borders'?<BorderInspector settings={settings} source={source} update={update} disabled={!hasSelectedObject} onChoose={(choice,width)=>{const id=pageFor(project)?.selectedObjectId;if(id)mutateProject(prior=>applyBorderAtCurrentSize(prior,id,choice,width));}} onDone={()=>switchControls(null)}/>:activePanel==='adjust'?<AdjustInspector settings={settings} disabled={!!settings.pageObjects&&!settings.pageObjects.some(item=>item.id===settings.selectedLayerId)} update={update} onDone={()=>switchControls(null)}/>:sheet==='callout'?<CalloutInspector settings={settings} update={update} onDone={()=>{if(sceneLayers(settings).some(layer=>layer.id===settings.selectedLayerId&&layer.type==='callout'))update({selectedLayerId:null});closeInspector();}}/>:sheet==='mark'?<WatermarkSheet ratio={settings.ratio} mark={markOf(settings)} profile={profileMark} onChange={patch=>update({mark:{...markOf(settings),...patch}})} onDone={closeInspector}/>:sheet==='layers'?<Layers settings={settings} update={update} onEdit={kind=>kind==='image'?selectImage():switchControls(null,'text')} onLock={(id,locked)=>{if(settings.pageObjects?.some(item=>item.id===id))mutateProject(prior=>setObjectLock(prior,id,locked));else update({layers:sceneLayers(settings).map(layer=>layer.id===id?{...layer,locked}:layer),textOverlay:null,watermark:'none'});}} onSelectLayer={id=>{if(settings.pageObjects?.some(item=>item.id===id))mutateProject(prior=>selectObject(prior,id));else update({selectedLayerId:id});}} onDone={closeInspector}/>:sheet==='text' ? <TextInspector settings={settings} update={update} onAdd={createText} onProfile={null} profile={profile} onDone={closeInspector}/> : activePanel==='popout'&&popSession?<PopOutInspector session={popSession} setSession={setPopSession} onPop={popOut} onCancel={()=>{setPopSession(null);switchControls(null);}}/>: activePanel==='blur'?<BlurInspector settings={settings} source={scene.source} session={blurSession} setSession={setBlurSession} change={changeBlur} undo={undo} canUndo={canUndo} onDone={()=>switchControls(null)} onAdjusting={setBlurAdjusting}/>: activePanel==='phone'||activePanel==='canvas'?<GroupPanel label={activePanel==='phone'?'Phone':'Background'} chips={activePanel==='phone'?phoneChips:canvasChips} active={activePanel==='phone'?phoneTool:canvasTool} onChip={key=>setGroupTool(prior=>({...prior,[activePanel]:key}))} onBack={()=>shadowWheel?setShadowWheel(false):switchControls(null)}><div className="control-options">{controlsFor(activePanel==='phone'?phoneTool:canvasTool)}</div></GroupPanel>:activePanel==='more'?<MorePanel items={moreItems} onBack={()=>switchControls(null)}/>: activePanel ? <>
        
        <div className="controls" key={activePanel + ':' + project.active}>
          <PanelHeader title={{motion:'Effects',edges:'Corners',image:'Image',device:'Phone',screen:'Status bar',shadow:'Shadow',time:'Time',showcase:'Effects'}[activePanel]??'Edit'} backLabel={shadowWheel?'Back to shadow options':'Back to editor controls'} onBack={()=>shadowWheel?setShadowWheel(false):switchControls(null)} onDone={()=>{setShadowWheel(false);switchControls(null);}}/>
          <div className="control-options"><fieldset className="control-fields" disabled={!hasSelectedObject&&['motion','device','image','edges','shadow','screen'].includes(activePanel)} {...(!hasSelectedObject&&['motion','device','image','edges','shadow','screen'].includes(activePanel)?{inert:''}:{})}>
          <EditorControls videoTime={current} videoLength={duration} premium={premiumActive(profile)} onPremium={onPremium} effectPages={count} onMagicEffects={project.pages?magicEffects:undefined} onApplyEffectToAll={project.pages?applyEffectToAll:undefined} fitObject={mode=>{const id=pageFor(project)?.selectedObjectId;if(id)mutateProject(prior=>fitObjectToCanvas(prior,id,mode));}} panel={activePanel} settings={!settings.pageObjects&&settings.device==='flat'&&['edges','image','shadow'].includes(activePanel)?imageSettings(settings):settings} update={patch=>update(!settings.pageObjects&&settings.device==='flat'&&['edges','image','shadow'].includes(activePanel)&&imageLayers(settings).some(layer=>layer.id===settings.selectedLayerId)?patchImage(settings,settings.selectedLayerId,patch):patch)} source={source} photo={photo} pickPhoto={pickPhoto} replaceSource={source?.kind==='video'?replaceVideoSource:replaceSource}
            removeSource={removeSource} openTime={() => setSheet('time')} collage={collage} removeFrame={project.pages&&settings.device!=='flat'?()=>mutateProject(prior=>toggleFrameAtCurrentSize(prior,pageFor(prior).selectedObjectId)):undefined} shadowWheel={shadowWheel} onShadowWheel={setShadowWheel}/>
          </fieldset></div>
        </div>
      </> : <div className="editor-root">
        {/* The zoom ruler sits where the Looks row was, right above the tools. */}
        {!video&&<div className="editor-zoom-slot">{!settings.imagePattern&&settings.device!=='flat'&&settings.pageObjects?.length>0&&<PreviewZoom settings={settings} update={update}/>}</div>}
        <ToolTabs tabs={tabs} context={tabContext} onOpen={openGroup}/>
        <div className="editor-desk-hint">
          <span className="editor-desk-hint-art" aria-hidden="true"><Icon name="tools"/></span>
          <h2>{t(hasSelectedObject?'Edit the selection':'Pick a tool')}</h2>
          <p>{t(hasSelectedObject?'Choose Borders, Shadow or Phone on the left, or drag the handles on the canvas.':'Choose a tool on the left, or click something on the canvas to edit it.')}</p>
          <dl className="editor-shortcuts">
            {[[mod+'Z','Undo'],['⇧'+mod+'Z','Redo'],[mod+'D','Duplicate'],['⌫','Delete'],['Esc','Close panel']].map(([keys,label])=><div key={label}><dt><kbd>{keys}</kbd></dt><dd>{t(label)}</dd></div>)}
          </dl>
        </div>
      </div>}
      </React.Suspense>
      </div>
    </div>
    {sheet==='tools'&&<ToolsSheet onClose={closeTools} onInsert={insertAsset} getCanvasRect={()=>controlStage.current?.closest('.editor')?.querySelector('.artboard-frame')?.getBoundingClientRect()}/>}
    <input ref={musicInput} type="file" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac,video/mp4" hidden onChange={event=>{const file=event.target.files[0];event.target.value='';importMusic(file);}}/>
    <input ref={sequenceInput} type="file" accept="video/*" multiple hidden onChange={event=>{const files=[...event.target.files];event.target.value='';importSequence(files);}}/>
    <input ref={fillInput} type="file" accept="image/*" hidden onChange={event=>{const file=event.target.files[0];event.target.value='';fillUpload(file);}}/>
    {fillTarget&&<Picker anchor={fillTarget.anchor} label={t('Fill image')} className="asset-fill-picker" onClose={()=>setFillTarget(null)}><div className="asset-fill-grid">{project.items.filter(item=>!item.settings?.assetKind&&item.source.kind==='image'&&fillMediaIds.has(item.id)).map((item,index)=><button type="button" key={item.id} aria-label={t('Image')+' '+(index+1)} onClick={()=>{mutateProject(prior=>fillAssetFrame(prior,fillTarget.id,item.id));setFillTarget(null);}}><img src={item.source.url} alt="" draggable={false}/></button>)}</div><button type="button" className="asset-fill-upload" onClick={()=>{fillRequest.current=fillTarget.id;setFillTarget(null);fillInput.current.click();}}>{t('Upload image')}</button></Picker>}
    {sheet==='merge'&&<PagesSheet project={project} onApply={next=>mutateProject(prior=>({...next,id:prior.id}))} onClose={()=>setSheet(null)} renderPreview={(draft,index)=>{const preview=sceneFor(draft,index);return <FrameCanvas settings={preview.settings} source={preview.source} photo={preview.photo} ready={ready} thumbnail/>;}}/>}
    {sheet === 'time' && <TimeSheet settings={settings} update={update} onClose={() => setSheet(null)}/>}
  </div>;
}

function DraftPage({ list, onOpen, onRemove }) {
  if (!list) return <section className="page files-empty" aria-label={t("Loading saved work")} aria-busy="true"/>;
  if (!list.length) return <section className="page files-empty" aria-label={t("Saved work")}><AnimatedSticker slot="files" className="files-animation"/><p>{t("Your saved work will appear here.")}</p></section>;
  return <DraftGrid list={list} onOpen={onOpen} onRemove={onRemove}/>;
}

function ProfilePage({profile,authStatus,telegram,config,onRetry}) {
  return <div className="page preferences">
    <section className="profile-card" aria-label={t("Profile")}>
      {profile ? <>
        {profile.photoUrl ? <img src={profile.photoUrl} alt="" referrerPolicy="no-referrer"/> : <span className="profile-initial">{profile.firstName.slice(0, 1)}</span>}
        <div><strong>{profile.firstName} {profile.lastName}</strong><p>{profile.username ? '@' + profile.username : 'Telegram user'}</p><small>{t("Verified Telegram profile")}</small></div>
      </> : <div><strong>{telegram ? 'Telegram profile' : 'Guest'}</strong><p>{authStatus || 'Open this app from its Telegram bot to sign in.'}</p>
        {telegram && <button type="button" className="secondary action-pill" onClick={onRetry}>{t("Retry sign-in")}</button>}
        {!telegram && config?.botUsername && <a className="primary action-pill" href={'https://t.me/' + config.botUsername}>{t("Open in Telegram")}</a>}
      </div>}
    </section>
  </div>;
}


function projectSettings(preferences, template) {
  return { ...defaults, ...templates[template]?.settings, cleanup: preferences.cleanup };
}

// Holding a picture or link in a webview opens the browser's own menu (open image, copy link).
// Block it app-wide, except in text fields where it offers paste.
if(typeof document!=='undefined')document.addEventListener('contextmenu',event=>{if(!event.target.closest?.('input,textarea,[contenteditable="true"]'))event.preventDefault();},{capture:true});

function App({initialTelegram=null,initialProfile=null}) {
  const [page, setPage] = useState(readPage);
  const balanceReturn=useRef('settings');
  const subscriptionReturn=useRef('settings');
  const [ready, setReady] = useState(false);
  const [preferences, setPreferences] = useState(restorePreferences);
  const {project,setProject,undo,redo,canUndo,canRedo,past}=useProjectHistory(newProject,page==='editor');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedRevision,setSavedRevision] = useState(null);
  const [exitPrompt,setExitPrompt] = useState(null);
  const [updateReady,setUpdateReady]=useState(false),[updatePrompt,setUpdatePrompt]=useState(null),resumeDraft=useRef(null);
  if(resumeDraft.current===null)resumeDraft.current=pendingResume()??'';
  const exitPending=useRef(false);
  const routeState=useRef(null);
  const unsaved=project.items.length>0&&!sameProjectContent(project,savedRevision);
  const [saveBurst,setSaveBurst] = useState(0);
  const latestProject = useRef(project);
  latestProject.current = project;
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState('');
  const [telegram, setTelegram] = useState(initialTelegram);
  // Set by Settings while a sub-page (Language, Dashboard) is open: Telegram's back arrow returns from it.
  const [settingsBack,setSettingsBackState]=useState(null),setSettingsBack=useCallback(back=>setSettingsBackState(()=>back),[]);
  const [profile,setProfile]=useState(initialProfile);
  const {list:draftList,error:draftError,loading:draftsLoading,refresh:refreshDrafts}=useDrafts(String(profile?.id??''),telegram);
  const [draftLimitOpen,setDraftLimitOpen]=useState(false);
  const updateAccount=account=>{if(account)setProfile(prior=>prior?{...prior,...account}:prior);};
  const payment=useStarPayments(telegram,profile?.id,updateAccount);
  useEffect(()=>payment.clear(),[page]);
  const [authStatus,setAuthStatus]=useState('');
  const [config,setConfig]=useState(null);
  const input = useRef(null);
  const uploadIntent = useRef('new');
  const photoInput = useRef(null);
  const feedTimer = useRef(null);
  const request = useRef(0);
  const photoRequest = useRef(0);
  const main = useRef(null);
  const mediaInUse = useRef(new Set());

  function notify(text) {
    setMessage(text);
    clearTimeout(feedTimer.current);
    feedTimer.current = setTimeout(() => setMessage(''), 3000);
  }

  function abandonExport(){
    ++request.current;++photoRequest.current;clearTimeout(feedTimer.current);
    flushSync(()=>{setExporting(false);setBusy(false);setSaving(false);setMessage('');setSavedRevision(null);
      setProject(newProject(),{reset:true});setPage('home');});
    history.replaceState(null,'',location.pathname+location.search+'#home');
  }

  // Opened from the bot's "Make mockup" button: load that chat file with the saved look.
  const frameRequest=useRef(new URLSearchParams(location.search).get('frame')),chatLook=useRef(false);
  async function openFramedFile(app){
    const token=frameRequest.current;if(!token||!app?.initData)return;frameRequest.current=null;
    try{const url=new URL(location.href);url.searchParams.delete('frame');history.replaceState(history.state,'',url.pathname+url.search+url.hash);}catch{}
    notify(t('Opening your file…'));
    try{
      const response=await fetch('/api/frame-file',{method:'POST',headers:{'Content-Type':'application/json','X-Telegram-Init-Data':app.initData},body:JSON.stringify({token}),credentials:'same-origin'});
      if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||'Could not open the file');}
      const blob=await response.blob(),name=response.headers.get('X-Frame-Name')||'telegram.jpg';
      chatLook.current=true;await importSource([new File([blob],name,{type:blob.type})],'new');
    }catch(error){notify(t(error.message));}
    finally{chatLook.current=false;}
  }
  async function signIn(app) {
    setAuthStatus('Signing in...');
    try {
      const user=await authenticateTelegram(app);
      setDraftOwner(user.id);
      setProfile(user);
      setAuthStatus('');
      openFramedFile(app);
    }catch(error){setAuthStatus(error.message);}
  }

  function purchaseSelection(){if(preferences.haptics)telegram?.HapticFeedback?.selectionChanged();}

  function openBalance(){balanceReturn.current=page==='balance'?'settings':page;switchPanel(main.current,()=>navigate('balance'));}
  function closeBalance(){switchPanel(main.current,()=>navigate(balanceReturn.current));}
  function openReferral(){switchPanel(main.current,()=>navigate('referral'));}
  function closeReferral(){switchPanel(main.current,()=>navigate('settings'));}
  function openSubscription(){subscriptionReturn.current=page==='subscription'?'settings':page;switchPanel(main.current,()=>navigate('subscription'));}
  function closeSubscription(){switchPanel(main.current,()=>navigate(subscriptionReturn.current));}

  // Looks: saved whole-page designs (server for Telegram users, this device in development).
  const [looks,setLooks]=useState(null),[lookSave,setLookSave]=useState(null),[managingLook,setManagingLook]=useState(null),[lookBusy,setLookBusy]=useState(false),[lookError,setLookError]=useState('');
  const premium=premiumActive(profile);
  useEffect(()=>{if(telegram&&!profile)return;let alive=true;loadLooks(telegram,premium).then(data=>{if(alive)setLooks(data.looks);}).catch(()=>{if(alive)setLooks([]);});return()=>{alive=false;};},[telegram,!!profile,premium]);
  const lookMedia=kind=>loadAsset(kind).catch(()=>null);
  async function useLook(look,inEditor){
    setManagingLook(null);
    try{
      if(look.starter)look={...look,layers:look.layers.map(layer=>layer.type==='text'?{...layer,text:t(layer.text)}:layer)};
      const built=await pageFromTemplate(look,{media:lookMedia,defaults:{...defaults,cleanup:preferences.cleanup}});
      if(inEditor&&project.items.length)setProject(prior=>applyTemplateToPage(prior,built));
      else{setProject(projectFromPage(built,look.starter?t(look.name):look.name,{...defaults,cleanup:preferences.cleanup}),{reset:true});navigate('editor');}
      const spots=built.page.objects.filter(object=>object.pose.lookSlot).length;
      notify(inEditor&&project.items.length?'Look applied':spots?'Tap + to add your screenshots':'Look ready');
    }catch{notify('Could not open this look');}
  }
  function lookThumb(){
    const canvas=document.querySelector('.artboard canvas');if(!canvas?.width)return '';
    const scale=Math.min(1,320/Math.max(canvas.width,canvas.height)),thumb=document.createElement('canvas');thumb.width=Math.round(canvas.width*scale);thumb.height=Math.round(canvas.height*scale);
    thumb.getContext('2d').drawImage(canvas,0,0,thumb.width,thumb.height);try{return thumb.toDataURL('image/jpeg',.78);}catch{return '';}
  }
  function openLookSave(update=null){
    // Editing a page that came from one of your Looks updates that Look instead of adding one.
    const own=pageFor(ensurePages(project))?.settings.lookId;update??=looks?.find(look=>look.id===own)??null;
    const page=pageFor(ensurePages(project)),texts=(page?.settings.layers??[]).filter(layer=>layer.type==='text'&&layer.text?.trim());
    setLookError('');setLookSave({thumb:lookThumb(),texts,update,name:update?.name??(page?.settings.lookId&&looks?.find(look=>look.id===page.settings.lookId)?.name)??t('My look')+((looks?.length??0)?' '+((looks?.length??0)+1):'')});
  }
  async function commitLookSave(name,ask){
    setLookBusy(true);setLookError('');
    try{
      const captured=captureTemplate(project,{name,ask,thumb:lookSave.thumb});
      const look=lookSave.update?{...captured,id:lookSave.update.id,createdAt:lookSave.update.createdAt}:captured;
      const data=await storeLook(telegram,look,premium);setLooks(data.looks);setLookSave(null);notify(lookSave.update?'Look updated':'Look saved');
      setProject(prior=>changeScene(prior,{lookId:look.id}));
    }catch(error){setLookError(error.message==='look_limit'?'':t(error.message||'Could not save the look.'));if(error.message==='look_limit')setLookSave(prior=>prior&&{...prior,full:true});}
    finally{setLookBusy(false);}
  }
  async function renameLook(look,name){try{const data=await storeLook(telegram,{...look,name},premium);setLooks(data.looks);setManagingLook(null);}catch(error){notify(error.message||'Could not rename the look');}}
  async function deleteSavedLook(look){try{const data=await removeLook(telegram,look.id,premium);setLooks(data.looks);setManagingLook(null);notify('Look deleted');}catch{notify('Could not delete the look');}}

  function navigate(next) {
    routeState.current.page=next;
    setPage(next);
    if (location.hash !== '#' + next) location.hash = next;
  }

  const editorBack=useRef(null);
  function requestEditorExit(next='home',returnUrl=null) {
    if(editorBack.current?.())return;
    if(exitPending.current||busy||saving)return;
    function leave() {
      ++request.current;++photoRequest.current;
      setSavedRevision(null);
      setProject(newProject(),{reset:true});
      if(returnUrl){
        history.replaceState(null,'',returnUrl);
        setPage(next);
      }else navigate(next);
    }
    if(!unsaved){leave();return;}

    exitPending.current=true;
    let answered=false;
    async function resolve(choice) {
      if(answered)return;
      answered=true;
      setExitPrompt(null);
      try {
        if(choice==='discard')leave();
        if(choice==='save'&&await saveDraft()&&sameProjectContent(latestProject.current,project))leave();
      } finally {exitPending.current=false;}
    }
    // One compact in-app prompt on every platform; dismissing it keeps editing.
    setExitPrompt(()=>resolve);
  }

  // Updates: never reload on our own. The person picks when; their draft reopens after the reload.
  function reloadInto(draftId){if(draftId)rememberResume(draftId);location.reload();}
  function applyUpdate(){
    if(page!=='editor'||!project.items.length){reloadInto(null);return;}
    if(!unsaved){reloadInto(project.id);return;}
    let answered=false;
    setUpdatePrompt(()=>async choice=>{
      if(answered)return;answered=true;setUpdatePrompt(null);
      if(choice==='discard')reloadInto(project.id);
      else if(choice==='save'){const id=await saveDraft();if(id)reloadInto(id);}
    });
  }
  const updateActions=useRef(null);updateActions.current=applyUpdate;
  useEffect(()=>watchForUpdate(()=>setUpdateReady(true),telegram),[telegram]);
  useEffect(()=>{preloadScreens();const request=()=>{setUpdateReady(true);updateActions.current();};window.addEventListener(UPDATE_REQUEST,request);return()=>window.removeEventListener(UPDATE_REQUEST,request);},[]);
  // Exporting needs every encoder file, so check for a newer release right when it starts.
  useEffect(()=>{if(exporting)checkForUpdate({force:true}).then(found=>{if(found)setUpdateReady(true);});},[exporting]);
  useEffect(()=>{const id=resumeDraft.current;if(!id||!draftList)return;resumeDraft.current='';clearResume();const draft=draftList.find(item=>item.id===id);if(draft)void openDraft(draft);},[draftList]);

  routeState.current={page,requestEditorExit,exporting};

  useEffect(() => {
    initialTelegram?.ready();
    preloadStickers().catch(()=>{});
    loadDeviceArt().then(() => setReady(true)).catch(()=>notify('Device artwork could not load'));
    if(!initialTelegram)connectTelegram().then(app=>{
      if(!app)return;
      app.ready();
      setTelegram(app);
      signIn(app);
    }).catch(error=>setAuthStatus(error.message));
    fetch('/api/config').then(response=>response.ok?response.json():null).then(setConfig).catch(()=>{});

    const route = () => {
      const next=readPage(),current=routeState.current;
      if(current.page==='editor'&&next!=='editor'){
        const returnUrl=location.href;
        history.replaceState(null,'',location.pathname+location.search+'#editor');
        if(current.exporting)setExporting(false);
        else current.requestEditorExit(next,returnUrl);
      }else setPage(next);
    };
    window.addEventListener('hashchange', route);
    return () => window.removeEventListener('hashchange', route);
  }, []);
  useEffect(() => {
    main.current?.scrollTo(0, 0);
    if (!telegram?.BackButton) return;
    const goHome = () => exporting?setExporting(false):page==='settings'&&settingsBack?settingsBack():page==='balance'?closeBalance():page==='referral'?closeReferral():page==='subscription'?closeSubscription():page==='editor'?routeState.current.requestEditorExit():navigate('home');
    // Telegram's own back arrow handles every screen that sits on top of a tab.
    if (page === 'editor' || page === 'profile'||page==='balance'||page==='referral'||page==='subscription'||(page==='settings'&&settingsBack)) telegram.BackButton.show();
    else telegram.BackButton.hide();
    telegram.BackButton.onClick(goHome);
    return () => telegram.BackButton.offClick(goHome);
  }, [page, telegram, profile, exporting, settingsBack]);
  useEffect(()=>{
    if(page==='home'||page==='files')void refreshDrafts();
  },[page,refreshDrafts]);
  useEffect(()=>{
    if(!telegram?.isVersionAtLeast('6.2'))return;
    if(page==='editor'&&(unsaved||exporting||saving))telegram.enableClosingConfirmation?.();
    else telegram.disableClosingConfirmation?.();
  },[page,telegram,unsaved,exporting,saving]);
  useEffect(() => {
    const next = new Set([project,...past].flatMap(item=>[...ownedMedia(item)]));
    for (const media of mediaInUse.current) if (!next.has(media)) releaseMedia(media);
    mediaInUse.current = next;
  }, [project,past]);
  useEffect(()=>{if(page==='editor'&&!project.items.length&&!busy){setPage('home');history.replaceState(null,'',location.pathname+location.search+'#home');}},[page,project.items.length,busy]);
  useEffect(() => () => { for (const media of mediaInUse.current) releaseMedia(media); }, []);

  function pickSource(intent, kind = 'any') {
    setMessage('');
    uploadIntent.current = intent;
    input.current.multiple = intent !== 'replace' && intent !== 'replace-video' && !intent.startsWith('replace-object:') && kind !== 'video';
    input.current.accept = kind === 'image' ? 'image/*' : kind === 'video' ? 'video/*' : 'image/*,video/*';
    input.current.click();
  }

  async function importSource(files, intent) {
    if (!files.length) return;
    if (!files.every(isMedia)) { notify('Choose a screenshot or video'); return; }
    let entries;
    try { entries = files.map(fromFile); }
    catch (error) {
      if (!(error instanceof VideoSizeError)) { notify(t(error.message)); return; }
      // An unrestricted picker lets Android offer the original document instead of a converted gallery copy.
      clearTimeout(feedTimer.current);
      setMessage(<>{t(error.message)} <button type="button" onClick={()=>{
        setMessage('');
        uploadIntent.current = intent;
        input.current.multiple = false;
        input.current.removeAttribute('accept');
        input.current.click();
      }}>{t('Choose file')}</button></>);
      feedTimer.current = setTimeout(() => setMessage(''), 12000);
      return;
    }
    if (intent === 'replace-video' && entries[0].kind !== 'video') { notify(t('Choose a video')); return; }
    if (entries.some(entry=>entry.kind==='video') && entries.length>1) { notify('Open one recording at a time'); return; }
    const token=++request.current;
    ++photoRequest.current;
    setBusy(true);
    try {
      const loaded=await Promise.allSettled(entries.map(loadMedia));
      if(token!==request.current || loaded.some(result=>result.status==='rejected')) {
        for(const result of loaded) if(result.status==='fulfilled') releaseMedia(result.value);
        if(token===request.current) notify('This file could not be opened. Try a PNG, JPG or MP4.');
        return;
      }
      // A tiny image gets stretched to fill the frame; say so instead of silently looking blurry.
      if(loaded.some(result=>result.value.kind==='image'&&Math.min(result.value.width,result.value.height)<320))notify('This image is very small, so it may look blurry');
      const imported=loaded.map(result=>({id:itemId(),source:result.value,settings:{...projectSettings(preferences),...presentationFor(result.value,preferences.cleanup)}}));
      const source=imported[0].source;
      setProject(prior=>{
        if(intent==='new'){const next={...newProject(source.name.replace(/\.[^.]+$/,''),imported[0].settings),items:imported,layout:imported.length>1&&imported.some(item=>item.settings.device==='flat')?'individual':'matching'};return ensurePages(next);}
        if(intent.startsWith('replace-object:')){const [objectId,clipId]=intent.slice('replace-object:'.length).split('|');return replaceObjectMedia(prior,objectId,imported[0],{clipId:clipId||null});}
        if(intent==='replace-video'){if(prior.pages){const current=pageFor(prior),chosen=current.objects.find(object=>object.id===current.selectedObjectId)??current.objects.find(object=>prior.items.find(item=>item.id===object.itemId)?.source.kind==='video');return chosen?replaceObjectMedia(prior,chosen.id,imported[0]):prior;}const target=prior.items[prior.active]?.source.kind==='video'?prior.items[prior.active]:prior.items.find(item=>item.source.kind==='video');if(!target)return prior;const pose={trimStart:0,trimEnd:null,videoCuts:[],videoCutPoints:[]};return {...prior,settings:{...prior.settings,...pose},items:prior.items.map(item=>item.id===target.id?{...item,source,settings:{...item.settings,...pose}}:item)};}
        if(intent.startsWith('fill:'))return fillSpots(prior,imported,intent.slice(5));
        if(intent==='add')return appendItems(ensurePages(prior),imported);
        if(prior.pages&&intent==='replace'){const current=pageFor(prior),chosen=current.objects.find(object=>object.id===current.selectedObjectId);return chosen?replaceObjectMedia(prior,chosen.id,imported[0]):appendItems(prior,imported,{overlay:true});}
        if(intent==='replace'&&prior.items.length){
          const settings={...sceneFor(prior).settings,...presentationFor(source,preferences.cleanup)};
          if(Array.isArray(settings.layers)&&!settings.layers.some(layer=>layer.type==='device'))settings.layers=[{id:'device',type:'device'},...settings.layers];
          return {...prior,...(prior.layout!=='individual'?{settings}:{}),items:prior.items.map((item,index)=>index===prior.active?{...item,source,settings}:item)};
        }
        const individual=prior.layout==='individual'||sceneFor(prior).settings.device==='flat'||imported.some(item=>item.settings.device==='flat');
        const items=individual?prior.items.map((item,index)=>({...item,settings:{...sceneFor(prior,index).settings}})):prior.items;
        return ensurePages({...prior,items:[...items,...imported],active:prior.items.length,layout:individual?'individual':prior.layout});
      },{reset:intent==='new'});
      navigate('editor');
    }catch(error){notify(error.message);}
    finally{if(token===request.current)setBusy(false);}
  }

  async function importPhoto(file) {
    if (!file) return;
    const token = ++photoRequest.current;
    const target=project.items[project.active]?.id;
    const layout=project.layout,pageId=project.pages?pageFor(project)?.id:null;
    try {
      const photo = await loadMedia({ ...fromFile(file), kind: 'image' });
      if (token !== photoRequest.current) { releaseMedia(photo); return; }
      setProject(prior => {
        if(pageId&&prior.pages)return {...prior,pages:prior.pages.map(page=>page.id===pageId?{...page,photo,keepEmpty:false,settings:{...page.settings,background:'photo'}}:page)};
        if (layout === 'individual') {
          return { ...prior, items: prior.items.map(item => item.id === target
            ? { ...item, photo, settings: { ...prior.settings, ...item.settings, background: 'photo' } }
            : item) };
        }
        return { ...prior, photo, settings: { ...prior.settings, background: 'photo' } };
      });
    } catch (error) {
      if (token === photoRequest.current) notify(error.message);
    }
  }

  async function saveDraft() {
    if (saving) return;
    setSaving(true);
    const id = project.id ?? itemId();
    const token = request.current;
    try {
      const scene=sceneFor(project);
      await Promise.all([loadTextFonts(scene.settings),loadWatermarkBadge(scene.settings.watermarkBadge),loadMarkAssets(scene.settings.mark)]);
      const thumbnail=document.createElement('canvas');
      const [w,h]=ratios[scene.settings.ratio];
      thumbnail.width=384;thumbnail.height=Math.round(384*h/w);
      createRenderer(thumbnail)(scene.settings,scene.source,scene.photo);
      const preview=thumbnail.toDataURL('image/webp',.7);
      await drafts.save(await saveProject({ ...project, preview, title: project.title.trim() || 'Untitled', id, updated: Date.now() }),{limit:premiumActive(profile)?Infinity:FREE_DRAFT_LIMIT});
      refreshDrafts();
      if (token === request.current) {
        if (latestProject.current === project) {
          const saved = { ...project, id };
          setProject(saved);
          setSavedRevision(saved);
          setSaveBurst(value=>value+1);playSound('success');
        } else setProject(prior => ({ ...prior, id }));
      }
      return id;
    } catch(error) { if(error.code==='DRAFT_LIMIT')setDraftLimitOpen(true);else notify('Could not save the draft');return false; }
    finally { setSaving(false); }
  }

  async function toggleDraft() {
    if(saving)return;
    if(savedRevision!==project||!project.id)return saveDraft();
    setSaving(true);
    try {
      await drafts.remove(project.id);
      if(latestProject.current===project){setProject({...project,id:null});setSavedRevision(null);}
      refreshDrafts();
    } catch {notify('Could not remove the draft');}
    finally {setSaving(false);}
  }

  async function openDraft(draft) {
    const token = ++request.current;
    try {
      const opened = await loadProject(draft);
      if (token !== request.current) {
        for (const media of ownedMedia(opened)) releaseMedia(media);
        return;
      }
      const restored=ensurePages(opened);
      // Commit the restored media before WebKit dispatches the editor hash change.
      flushSync(()=>{setProject(restored,{reset:true});setSavedRevision(restored);setPage('editor');});
      if(location.hash!=='#editor')location.hash='editor';
    } catch (error) {
      if (token === request.current) notify(error.message);
    }
  }

  function updatePreferences(patch) {
    const result = { ...preferences, ...patch };
    setLanguage(result.language);setHapticsEnabled(result.haptics);setSoundsEnabled(result.sounds);
    setPreferences(result);
    try { localStorage.setItem('styleit.preferences', JSON.stringify(result)); }
    catch { notify('Could not store settings'); }
  }

  const editing = page === 'editor';
  const balancePage=page==='balance'||page==='referral';
  const subscriptionPage=page==='subscription';
  const activeSource = project.items[project.active]?.source;
  useEffect(()=>{
    if(!telegram)return;
    const app=telegram;
    const openSettings=()=>navigate('settings');
    app.SettingsButton?.show();
    app.SettingsButton?.onClick(openSettings);
    app.MainButton.hide();
    app.SecondaryButton?.hide();
    return ()=>{
      app.SettingsButton?.offClick(openSettings);
      app.MainButton.hide();
      app.SecondaryButton?.hide();
    };
  },[telegram,editing]);

  const welcomeOpen=Boolean(telegram&&profile&&profile.welcomeClaimed===false);
  const nativeBack=Boolean(telegram?.BackButton);
  return <div data-welcome={welcomeOpen?'true':undefined} onContextMenu={event=>{if(!event.target.closest('input,textarea,[contenteditable="true"]'))event.preventDefault();}} onCopy={event=>{if(!event.target.closest('input,textarea,[contenteditable="true"]'))event.preventDefault();}} className={'app-shell' + (editing ? ' is-editor' : '') + (balancePage?' is-balance':'') + (subscriptionPage?' is-subscription':'') + (telegram ? ' in-telegram' : '')}>
    {/* Inside Telegram, sub-pages use Telegram's back arrow, so their header is just the safe-area spacer. */}
    {nativeBack&&(subscriptionPage||balancePage||(page==='settings'&&settingsBack))?<header className="header is-bare" aria-hidden="true"/>:<header className="header">
      {subscriptionPage||balancePage?<><button type="button" className="balance-back" aria-label={t('Back')} onClick={subscriptionPage?closeSubscription:page==='referral'?closeReferral:closeBalance}><Icon name="arrowback"/></button>{subscriptionPage&&<><span className="store-title">{t('My subscription')}</span></>}</>:editing ? <>
        <button className="round-action editor-back" type="button" aria-label={t("Home")} title={t("Home")} onPointerDown={jellyPress} onClick={() => requestEditorExit()}><Icon name="navhome"/></button>
        <span className="editor-title" aria-hidden="true"/>
        <span className="history-pill"><button className="editor-undo" type="button" aria-label={t('Undo')} disabled={!canUndo} onPointerDown={jellyPress} onClick={undo}><Icon name="undo"/></button><button className="editor-redo" type="button" aria-label={t('Redo')} disabled={!canRedo} onPointerDown={jellyPress} onClick={redo}><Icon name="redo"/></button></span>
        <button className="round-action look-action" type="button" aria-label={t('Save look')} title={t('Save look')} onPointerDown={jellyPress} onClick={()=>openLookSave()} disabled={!activeSource||busy}><Icon name="look"/></button>
        <button className={'round-action draft-action'+(savedRevision===project?' is-saved':'')} type="button" aria-label={t("Save draft")} aria-pressed={savedRevision===project} title={savedRevision===project?'Remove saved draft':'Save draft'} aria-busy={saving} onPointerDown={jellyPress} disabled={saving || !project.items.length} onClick={toggleDraft}>
          <Icon name="save"/>
          {savedRevision===project&&saveBurst>0&&<span key={saveBurst} className="draft-sparkles" aria-hidden="true">{Array.from({length:6},(_,i)=><svg key={i} style={{'--spark':i}} viewBox="0 0 20 20"><path d="M10 0c1.2 7.1 2.9 8.8 10 10-7.1 1.2-8.8 2.9-10 10C8.8 12.9 7.1 11.2 0 10 7.1 8.8 8.8 7.1 10 0Z"/></svg>)}</span>}
        </button>
        <span className="visually-hidden" role="status">{savedRevision===project?'Draft saved':''}</span>
        <button className="round-action export-action" type="button" aria-label={t("Export")} onPointerDown={jellyPress} onClick={() => { if(emptySpots(project).length){notify('Add your screenshots to the empty spots first');return;} activeSource?.element?.pause?.(); setExporting(true); }} disabled={!activeSource || busy}><Icon name="export"/></button>
      </> : <>
        {/* Settings already shows the profile card, so its header carries the page title instead. */}
        {page==='settings'?<h1 className="header-page-title">{t('Settings')}</h1>:<HeaderProfile profile={profile} onOpen={()=>switchPanel(main.current,()=>navigate('settings'))}/>}
        <button className="balance-pill" type="button" aria-label={t("My balance")} onClick={openBalance}>
          <HeaderCoin/><strong>{(profile?.credits??0).toLocaleString(document.documentElement.lang)}</strong><span className="balance-pill-plus"><Icon name="plus"/></span>
        </button>
      </>}
    </header>}
    <main ref={main} className="content">
      {(page==='home'||page==='files')&&draftError&&<div className="draft-storage-notice" role="status">
        <span>{t('Could not load saved drafts. Your saved work has not been deleted.')}</span>
        <button type="button" disabled={draftsLoading} onClick={()=>refreshDrafts()}>{t('Retry')}</button>
      </div>}
      {page === 'home' && <HomeScreen busy={busy} onPick={kind => pickSource('new',kind)} onDrop={files => importSource(files, 'new')} recent={draftList} onOpen={openDraft} looks={looks} lookLimit={lookLimit(premiumActive(profile))} starters={starterLooks} onUseLook={look=>useLook(look,false)} onManageLook={setManagingLook}/>}
      {lookSave&&<LookSaveSheet thumb={lookSave.thumb} texts={lookSave.texts} initialName={lookSave.name} updating={!!lookSave.update} busy={lookBusy} error={lookError} limit={lookLimit(premium)} count={looks?.length??0} premium={premium} onPremium={()=>{setLookSave(null);openSubscription();}} onSave={commitLookSave} onClose={()=>setLookSave(null)}/>}
      {managingLook&&<LookManageSheet look={managingLook} onUse={()=>useLook(managingLook,editing)} onRename={name=>renameLook(managingLook,name)} onUpdate={editing&&!managingLook.starter?()=>{const target=managingLook;setManagingLook(null);openLookSave(target);}:null} onDelete={()=>deleteSavedLook(managingLook)} onClose={()=>setManagingLook(null)}/>}
      {page === 'files' && <DraftPage list={draftList} onOpen={openDraft} onRemove={draft => drafts.remove(draft.id).then(refreshDrafts).catch(() => notify('Could not delete the draft'))}/>}
      <React.Suspense fallback={null}>
      {page === 'settings' && <SettingsPage preferences={preferences} update={updatePreferences} onBalance={openBalance} onSubscription={openSubscription} onReferral={openReferral} profile={profile} botUsername={config?.botUsername} draftCount={draftList?.length??0} telegram={telegram} onAccount={updateAccount} nativeBack={nativeBack} onSubpage={setSettingsBack}/>}
      {page==='referral'&&<ReferralPage telegram={telegram} botUsername={config?.botUsername}/>}
      {page==='balance'&&<BalancePage onSubscription={openSubscription} balance={profile?.credits??0} premium={premiumActive(profile)} payment={payment} onSelection={purchaseSelection} discount={discountFor(profile,'credits')}/>}
      {subscriptionPage&&<SubscriptionPage subscription={profile?.subscription} payment={payment} onSelection={purchaseSelection} discount={discountFor(profile,'premium')}/>}
      </React.Suspense>
      {page === 'profile' && <ProfilePage profile={profile} authStatus={authStatus} telegram={telegram} config={config} onRetry={()=>signIn(telegram)}/>}
      {editing && <Editor onPremium={openSubscription} looks={looks??[]} onUseLook={look=>useLook(look,true)} onManageLook={setManagingLook} onSaveLook={()=>openLookSave()} backHandler={editorBack} exporting={exporting} project={project} profile={profile} telegram={telegram} mutateProject={setProject} ready={ready} notify={notify} busy={busy} undo={undo} canUndo={canUndo}
        update={patch => setProject(prior => changeScene(prior, patch))}
        removeSource={() => {
          ++photoRequest.current;
          setProject(prior => {
            const items = prior.items.filter((_, index) => index !== prior.active);
            const active = Math.max(0, Math.min(prior.active, items.length - 1));
            return { ...prior, items, active };
          });
        }}
        fillSpot={id=>pickSource('fill:'+id,'any')} chooseSource={kind => pickSource('add',kind??'any')} replaceSource={() => pickSource('replace')} replaceVideoSource={() => pickSource('replace-video','video')} replaceObjectSource={(id,kind,clipId)=>pickSource(`replace-object:${id}${clipId?'|'+clipId:''}`,kind==='video'?'video':'any')} pickPhoto={() => photoInput.current.click()}/>}
    </main>
    {!editing && !balancePage && !subscriptionPage && <nav aria-label={t("Main")} className="dock" style={{'--active-tab':Math.max(0,tabs.findIndex(([id])=>id===page))}}><span className="dock-brand" aria-hidden="true">Mockify</span>{tabs.map(([id, label]) => <a key={id} href={'#' + id} aria-current={page === id ? 'page' : undefined} onClick={() => { if (preferences.haptics) telegram?.HapticFeedback?.selectionChanged(); }}><Icon name={'nav'+id}/><span>{t(label)}</span></a>)}</nav>}
    <input ref={input} type="file" hidden accept="image/*,video/*" multiple onChange={event => { const files = [...event.target.files]; event.target.value = ''; importSource(files, uploadIntent.current); }}/>
    <input ref={photoInput} type="file" hidden accept="image/*" onChange={event => { const file = event.target.files[0]; event.target.value = ''; importPhoto(file); }}/>
    <div className="toast" role="status">{message}</div>
    {welcomeOpen&&<WelcomeCredits telegram={telegram} onClaim={updateAccount}/>}
    {payment.success&&<PurchaseSuccessSheet purchase={payment.success} onClose={payment.dismissSuccess}/>}
    {draftLimitOpen&&<DraftLimitSheet onClose={()=>setDraftLimitOpen(false)} onPremium={()=>{setDraftLimitOpen(false);openSubscription();}} onManage={()=>{setDraftLimitOpen(false);navigate('files');}}/>}
    {exitPrompt&&<ExitPrompt onChoice={exitPrompt}/>}
    {updatePrompt&&<ExitPrompt onChoice={updatePrompt} title="A new version of Mockify is ready. Save your work first?" save="Save and update" discard="Update without saving"/>}
    {updateReady&&!updatePrompt&&<div className="update-pill" role="status">
      <span>{t('New version ready')}</span>
      <button type="button" className="update-pill-go" onClick={applyUpdate}>{t('Update')}</button>
      <button type="button" className="update-pill-later" aria-label={t('Later')} title={t('Later')} onClick={()=>setUpdateReady(false)}><Icon name="close"/></button>
    </div>}
    {exporting && activeSource && <DownloadSheet project={project} telegram={telegram} account={profile} onAccount={updateAccount} onPremium={()=>{setExporting(false);openSubscription();}} onAbandon={abandonExport} onClose={choice=>{setExporting(false);if(choice==='home')requestEditorExit();}}/>}
  </div>;
}

restorePreferences();
createRoot(document.getElementById('root')).render(import.meta.env.PROD?<TelegramEntry>{session=><App {...session}/>}</TelegramEntry>:<App/>);
