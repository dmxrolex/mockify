import {videoPlan,effectPlan,recordingInScene,BOT_ATTACHMENT_BYTES,motionFps,setMotionFps} from './video-plan.js';
import {hapticSelection} from './haptics.js';
import {playSound} from './sounds.js';
import {sceneHasMotion,sceneUsesPremiumAngle} from './motion-effects.js';
import {watchExportLifecycle,keepScreenOn} from './export-lifecycle.js';
import {exportPageIndices} from './page-model.js';
import {sceneFor} from './project.js';
import { t } from './i18n.js';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { prepareImage, ensureBotAccess, deliverToBot, saveBrowserFile } from './download-client.js';
import { switchPanel } from './ui-motion.js';
import './download-sheet.css';
import AnimatedSticker from './animated-sticker.jsx';
import {exportCreditCost,premiumActive} from './credit-model.js';
import {accountRequest} from './account-client.js';
import {CreditAmount} from './credits-ui.jsx';
import {HeaderCoin} from './coin-motion.jsx';
import {releaseScrubCaches} from './scrub-frames.js';



export default function DownloadSheet({project,telegram,onClose,onAbandon,account,onAccount=()=>{},onPremium}) {
  const dialog=useRef(null),body=useRef(null),task=useRef(null),urls=useRef([]),prepared=useRef(null),closing=useRef(false);
  const [quality,setQualityState]=useState(()=>{let saved=null;try{saved=localStorage.getItem('mockify.exportQuality');}catch{}return saved==='standard'?'standard':'high';}),[fps,setFps]=useState(motionFps),[phase,setPhase]=useState('choose'),[progress,setProgress]=useState(0),[error,setError]=useState('');
  const setQuality=value=>{setQualityState(value);try{localStorage.setItem('mockify.exportQuality',value);}catch{}};
  const scene=sceneFor(project),recording=recordingInScene(scene.settings,scene.source),animated=!recording&&sceneHasMotion(scene.settings),moving=!!recording||animated;
  const planFor=value=>{value=value==='gif'?'standard':value;return recording?videoPlan(recording.settings,recording.source,value,scene.source):effectPlan(scene.settings,value,fps);};
  const megabytes=value=>Math.max(1,Math.round(planFor(value).estimatedBytes/1024/1024));
  const largeVideo=moving&&quality!=='gif'&&planFor(quality).estimatedBytes>BOT_ATTACHMENT_BYTES;
  const [saving,setSaving]=useState(false),[handedOff,setHandedOff]=useState(false);
  const pageIndices=exportPageIndices(project),totalPages=pageIndices.length;
  const localFile=phase==='local'?prepared.current?.file:null;
  const canShare=localFile&&navigator.canShare?.({files:[localFile]});
  function price(value,owner=account,from=0){let cost=0;for(let index=from;index<totalPages;index++){const page=sceneFor(project,pageIndices[index]);cost+=exportCreditCost(recordingInScene(page.settings,page.source)||sceneHasMotion(page.settings)?'video':'image',value,premiumActive(owner));}return cost;}
  // App Store pages export at exactly 1320 × 2868, so there is one size to offer.
  const storeOnly=!moving&&pageIndices.every(index=>sceneFor(project,index).settings.ratio==='appstore');
  useLayoutEffect(()=>{if(storeOnly&&quality!=='standard')setQualityState('standard');},[storeOnly,quality]);
  const included=premiumActive(account),effectLocked=!included&&pageIndices.some(index=>{const settings=sceneFor(project,index).settings;return sceneUsesPremiumAngle(settings);}),exportKey=quality+(animated?':'+fps:''),remaining=prepared.current?.quality===exportKey?prepared.current.confirmed:0;
  const go=next=>switchPanel(body.current,()=>setPhase(next));
  useLayoutEffect(()=>{dialog.current.showModal();return()=>{task.current?.abort();for(const url of urls.current)setTimeout(()=>URL.revokeObjectURL(url),30000);};},[]);
  useEffect(()=>phase==='working'?keepScreenOn():undefined,[phase]);
  useLayoutEffect(()=>watchExportLifecycle(telegram,()=>{if(!task.current)return;closing.current=true;task.current.abort();prepared.current=null;onAbandon();}),[telegram]);
  async function close(value='') {
    if(closing.current)return;closing.current=true;task.current?.abort();const element=dialog.current;
    element.dataset.closing='';
    await Promise.allSettled(element.getAnimations().map(animation=>animation.finished));
    if(element.open)element.close(value);
  }
  async function download(){
    if(task.current)return;
    if(!totalPages){setError(t('Add content before exporting.'));return;}
    const audio=null;releaseScrubCaches();for(const item of project.items)if(item.source.kind==='video')item.source.element.pause();
    const controller=new AbortController();task.current=controller;setError('');setProgress(0);
    try {
      if(telegram){
        const owner=await accountRequest(telegram);
        onAccount(owner);
        const from=prepared.current?.quality===exportKey?prepared.current.confirmed:0;
        if(owner.credits<price(quality,owner,from))throw new Error('Not enough stars.');
        if(!largeVideo||totalPages>1)await ensureBotAccess(telegram);
      }
      await go('working');if(controller.signal.aborted)return;
      if(prepared.current?.quality!==exportKey)prepared.current={quality:exportKey,id:crypto.randomUUID(),confirmed:0,file:null};
      const plan=prepared.current,total=totalPages;
      for(let index=plan.confirmed;index<total;index++){
        const file=plan.file??await prepareImage(project,quality,controller.signal,value=>setProgress(Math.floor((index+value*.8)/total*100)),pageIndices[index],audio);
        if(controller.signal.aborted)return;plan.file=file;setProgress(Math.floor((index+.8)/total*100));
        if(file.type==='video/mp4'&&(file.size>BOT_ATTACHMENT_BYTES||(largeVideo&&total===1))){
          setHandedOff(false);
          await go('local');
          return;
        }
        if(telegram){const delivered=await deliverToBot(telegram,file,plan.id+'-'+index,controller.signal,value=>setProgress(Math.floor((index+.8+value*.18)/total*100)),quality);onAccount(delivered.account);}
        else {const url=URL.createObjectURL(file);urls.current.push(url);saveBrowserFile({file,url});}
        if(controller.signal.aborted)return;plan.confirmed=index+1;plan.file=null;setProgress(Math.floor((index+1)/total*100));
      }
      await go('done');playSound('success');
    }catch(failure){if(failure.account)onAccount(failure.account);if(!controller.signal.aborted){playSound('error');setError(failure?.name==='NotReadableError'||failure?.name==='NotFoundError'?t('A photo in this design can no longer be read. Add it again and retry.'):t(failure.message)||'Download could not be prepared.');await go('choose');}}
    finally{if(task.current===controller)task.current=null;if(audio&&audio.context.state!=='closed')audio.context.close().catch(()=>{});}
  }

  async function saveVideo(action){
    if(saving||!localFile)return;
    setSaving(true);setError('');
    const plan=prepared.current;
    try{
      let browserDownload=false;
      if(action==='share')await navigator.share({files:[localFile]});
      else if(action==='save'&&window.showSaveFilePicker&&window.top===window.self&&!plan.pickerFailed){
        const handle=await window.showSaveFilePicker({suggestedName:localFile.name,types:[{description:'MP4',accept:{'video/mp4':['.mp4']}}]});
        await localFile.stream().pipeTo(await handle.createWritable());
      }else if(action!=='confirm'){
        const url=plan.url??=URL.createObjectURL(localFile);
        if(!urls.current.includes(url))urls.current.push(url);
        saveBrowserFile({file:localFile,url});
        browserDownload=true;
      }
      setHandedOff(true);
      if(telegram&&!plan.charged){
        const owner=await accountRequest(telegram,'/api/exports/local',{'X-Export-ID':plan.id+'-'+plan.confirmed,'X-Export-Quality':quality});
        plan.charged=true;
        onAccount(owner);
      }
      // Links provide no completion event. Keep the file for repeat saves at no extra cost.
      if(browserDownload||closing.current)return;
      plan.charged=false;
      plan.local=true;plan.confirmed++;plan.file=null;plan.url=null;
      if(plan.confirmed<totalPages)await download();
      else {setProgress(100);await go('done');playSound('success');}
    }catch(failure){
      if(failure.account)onAccount(failure.account);
      if(failure.name!=='AbortError'){
        if(action==='save')plan.pickerFailed=true;
        setError(t(failure.message)||t('Could not save video.'));
      }
    }finally{setSaving(false);}
  }

  return <dialog ref={dialog} className="download-sheet" aria-labelledby="download-title" onCancel={event=>{event.preventDefault();close();}} onClose={()=>{const choice=dialog.current.returnValue;dialog.current.returnValue='';onClose(choice);}}>
    <span className="download-grabber" aria-hidden="true"/>
    <header className="download-heading"><h2 id="download-title" className="visually-hidden">{t("Download")}</h2><button type="button" aria-label={t("Close download")} onClick={()=>close()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg></button></header>
    <div ref={body} className="download-body" data-phase={phase}>
      {/* A duck for each moment: preparing, finished, or something went wrong. */}
      {(sticker=><AnimatedSticker key={sticker} slot={sticker} className="download-animation" loop/>)(phase==='done'?(telegram&&!prepared.current?.local?'sent':'done'):error?'error':phase==='working'?'download':'choose')}
      {phase==='choose'&&<>
        <fieldset className="download-quality"><legend className="visually-hidden">{t("Download quality")}</legend>
          {/* Named by outcome: what the file will be, not an abstract quality level. */}
          {(moving?[['standard','HD 720p','Smaller file · Faster to send'],['high','Full HD 1080p','Sharper video · Larger file'],['gif','GIF','Loops in chats, sites and READMEs · No sound']]:storeOnly?[['standard','App Store size','1320 × 2868 · Ready to upload']]:[['standard','Full HD','Smaller file · Faster to send'],['high','Ultra HD','Sharpest detail · Larger file']]).map(([value,label,detail])=><label key={value}><span><strong>{t(label)}</strong><small>{moving&&value!=='gif'?t(detail.split(' · ')[0])+' · '+megabytes(value)+' MB':t(detail)}</small></span><CreditAmount included={included} value={price(value)}/><input type="radio" name="download-quality" value={value} checked={quality===value} onChange={()=>setQuality(value)}/></label>)}
        </fieldset>
        {/* Effects on a still: 60 fps reads as smooth motion; 30 fps makes a smaller file. */}
        {animated&&<label className="download-smooth"><span><strong>{t('Smooth motion')}</strong><small>{t(fps===60?'60 fps · Best for effects':'30 fps · Smaller file')}</small></span>
          <input type="checkbox" role="switch" checked={fps===60} onChange={event=>{const next=event.target.checked?60:30;hapticSelection();setMotionFps(next);setFps(next);}}/></label>}
        {effectLocked&&<p className="download-limit download-effect-lock">{t('This design uses a Premium 3D angle. Get Premium to export it, or pick a free angle.')}</p>}
        {largeVideo&&<p className="download-limit">{t('Large videos save directly to your device.')}</p>}
        {/* Balance rides on top of the Download button as a small gold tab. */}
        <div className="download-pay">
          {account&&<span className="download-balance"><span>{t('Your balance')}</span><strong><HeaderCoin/>{(account.credits??0).toLocaleString(document.documentElement.lang)}</strong></span>}
        <button type="button" className="download-primary download-priced" autoFocus aria-label={t(effectLocked?'Get Premium':'Download')} disabled={effectLocked&&!onPremium} onClick={effectLocked?onPremium:download}>{effectLocked?<span>{t('Get Premium')}</span>:<><span>{t("Download")}</span><CreditAmount included={included} freeLabel="Free with Premium" value={price(quality,account,remaining)}/></>}</button>
        </div>
        {!included&&onPremium&&<button type="button" className="download-premium" onClick={onPremium}>{t('Unlimited exports with Premium')}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>}
      </>}
      {localFile&&<>
        <p className="download-sent">{localFile.name} · {Math.ceil(localFile.size/1048576)} MB</p>
        <button className="download-primary" type="button" disabled={saving} onClick={()=>saveVideo('save')}>{t('Save video')}</button>
        {canShare&&<button className="download-home" type="button" disabled={saving} onClick={()=>saveVideo('share')}>{t('Share video')}</button>}
        {handedOff&&<button className="download-home" type="button" disabled={saving} onClick={()=>saveVideo('confirm')}>{t('I saved the video')}</button>}
      </>}
      {phase==='working'&&<div className="download-working"><div className="download-progress-label"><span>{t("Downloading…")}</span><output aria-live="polite">{progress}%</output></div><progress max="100" value={progress} aria-label={t("Download progress")}/><p className="download-keepopen" role="note"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 2.8 19.5h18.4Z"/><path d="M12 10v4.5M12 17.2v.1"/></svg>{t('Keep this page open until it finishes')}</p></div>}
      {phase==='done'&&<><div className="download-complete" role="status"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg><h3>{t("Done")}</h3></div>
        {telegram&&!prepared.current?.local&&<p className="download-sent">{t(totalPages>1?'Your files are in the bot chat':'Sent to your bot chat')}</p>}
        <button type="button" className="download-primary" onClick={()=>close('home')}>{t("Back to home")}</button><button type="button" className="download-home" onClick={()=>close('edit')}>{t("Keep editing")}</button></>}
      {error&&<p className="download-error" role="alert">{error}</p>}
    </div>
  </dialog>;
}
