import {keptVideoSegments} from './video-edits.js';
import {musicEnd,musicGain,musicSpeed} from './music-model.js';
import {Input,ALL_FORMATS,BlobSource,Output,Mp4OutputFormat,BufferTarget,StreamTarget,CanvasSource,VideoSampleSink,AudioBufferSink,AudioBufferSource,Quality,canEncodeVideo,canEncodeAudio} from 'mediabunny';
import {createRenderer,loadWatermarkBadge} from './render.js';
import {loadTextFonts} from './text-fonts.js';
import {loadMarkAssets} from './watermark.js';
import {recordingsInScene,recordingInScene,videoPlan,effectPlan,clipTime,MAX_VIDEO_BYTES,timelineMediaSchedule,exportFps} from './video-plan.js';
import {evaluateTimeline,timelineFor} from './timeline-model.js';
import {releaseScrubCaches} from './scrub-frames.js';
import {isAndroid} from './perf-mode.js';
import {openOpfsExportWriter} from './opfs-storage.js';

const OPFS_PREFIX='mockify-export-';
const BLOB_BLOCK=1024*1024;
const blobSourceOptions=()=>isAndroid?{maxCacheSize:2*1024*1024}:undefined;

// Android MediaCodec (especially MediaTek Helio / Mali drivers in Android WebView) stalls or
// crashes with Aw, Snap! under latencyMode:'quality' + CBR. Use single-pass VBR on Android.
function videoSourceOptions(bitrate){
  return isAndroid
    ? {codec:'avc',quality:new Quality({bitrate}),latencyMode:'realtime',bitrateMode:'variable',keyFrameInterval:2}
    : {codec:'avc',quality:new Quality({bitrate}),latencyMode:'quality',bitrateMode:'variable',keyFrameInterval:2,contentHint:'detail'};
}

// Random-access chunked Blob sink for StreamTarget + fastStart:'reserve'. Works in Android
// WebView and iOS WebView (where OPFS createWritable() is unsupported) while keeping at most
// ~2 MB of raw Uint8Array in JS heap at once as completed 1 MB blocks move into Blob storage.
export function createChunkedBlobSink(){
  const blocks=[];
  let totalLength=0,sealedUpTo=-1;
  const stream=new WritableStream({
    async write(chunk){
      const data=chunk.data;
      let pos=chunk.position,offset=0;
      const end=pos+data.byteLength;
      if(end>totalLength)totalLength=end;
      while(offset<data.byteLength){
        const idx=Math.floor(pos/BLOB_BLOCK),inBlock=pos%BLOB_BLOCK;
        const take=Math.min(BLOB_BLOCK-inBlock,data.byteLength-offset);
        let block=blocks[idx];
        if(!block)block=blocks[idx]=new Uint8Array(BLOB_BLOCK);
        else if(block instanceof Blob)block=blocks[idx]=new Uint8Array(await block.arrayBuffer());
        block.set(data.subarray(offset,offset+take),inBlock);
        pos+=take;offset+=take;
        // Freeze completed blocks before the active write position into Blob storage.
        const sealLimit=idx-1;
        while(sealedUpTo<sealLimit){
          sealedUpTo++;
          if(blocks[sealedUpTo] instanceof Uint8Array)blocks[sealedUpTo]=new Blob([blocks[sealedUpTo]]);
        }
      }
    },
  });
  return {
    reserve:true,
    format:new Mp4OutputFormat({fastStart:'reserve'}),
    target:new StreamTarget(stream,{chunked:true,chunkSize:BLOB_BLOCK}),
    async toBlob(){
      if(!totalLength)return new Blob([],{type:'video/mp4'});
      const count=Math.ceil(totalLength/BLOB_BLOCK),parts=[];
      for(let i=0;i<count;i++){
        const expected=i===count-1?totalLength-i*BLOB_BLOCK:BLOB_BLOCK;
        const block=blocks[i];
        if(!block)parts.push(new Uint8Array(expected));
        else if(block instanceof Blob)parts.push(expected<BLOB_BLOCK?block.slice(0,expected):block);
        else parts.push(expected<BLOB_BLOCK?block.subarray(0,expected):block);
      }
      blocks.length=0;
      return new Blob(parts,{type:'video/mp4'});
    },
    async discard(){blocks.length=0;totalLength=0;},
  };
}

// Stream encoded MP4 chunks directly to OPFS flash storage via SyncAccessHandle Worker
// (supported in Android WebView 109+ & iOS WebView 15.2+), falling back to main-thread
// createWritable() or a 1 MB chunked Blob sink when OPFS is unavailable.
async function createMp4Sink(){
  const workerSink=await openOpfsExportWriter();
  if(workerSink){
    return {
      reserve:true,
      kind:'opfs-worker',
      format:new Mp4OutputFormat({fastStart:'reserve'}),
      target:new StreamTarget(workerSink.stream,{chunked:true,chunkSize:BLOB_BLOCK}),
      toBlob:workerSink.toBlob,
      discard:workerSink.discard,
    };
  }
  try{
    const root=await navigator.storage?.getDirectory?.();
    if(root&&typeof root.getFileHandle==='function'){
      // Prune previous temp files from earlier exports before creating a new one.
      if(typeof root.keys==='function'){
        for await(const key of root.keys()){
          if(key.startsWith(OPFS_PREFIX))await root.removeEntry(key).catch(()=>{});
        }
      }
      const name=`${OPFS_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2)}.mp4`;
      const handle=await root.getFileHandle(name,{create:true});
      if(typeof handle.createWritable==='function'){
        const writable=await handle.createWritable();
        let closed=false;
        const stream=new WritableStream({
          async write(chunk){await writable.write({type:'write',position:chunk.position,data:chunk.data});},
          async close(){if(!closed){closed=true;await writable.close();}},
          async abort(reason){if(!closed){closed=true;await writable.abort(reason).catch(()=>{});}},
        });
        return {
          reserve:true,
          kind:'opfs-writable',
          format:new Mp4OutputFormat({fastStart:'reserve'}),
          target:new StreamTarget(stream,{chunked:true,chunkSize:2*1024*1024}),
          async toBlob(){return new Blob([await handle.getFile()],{type:'video/mp4'});},
          async discard(){
            if(!closed){closed=true;await writable.abort().catch(()=>{});}
            await root.removeEntry(name).catch(()=>{});
          },
        };
      }
      await root.removeEntry(name).catch(()=>{});
    }
  }catch{}
  return createChunkedBlobSink();
}

// Cap the per-clip decode canvas to what the export resolution (plus any camera zoom) needs.
// render.js:frameScale() maps logical source coordinates to the actual canvas dimensions.
function decodeSurfaceSize(source,plan,maxZoom=1){
  const maxDim=Math.round(Math.max(plan.width,plan.height)*Math.max(1.25,Math.min(2.8,maxZoom)));
  const scale=Math.min(1,maxDim/Math.max(1,source.width,source.height));
  return {
    width:Math.max(2,Math.round(source.width*scale/2)*2),
    height:Math.max(2,Math.round(source.height*scale/2)*2),
  };
}

export async function offlineVideo(settings,sources,photo,quality,signal,report){
  releaseScrubCaches();
  const timeline=timelineFor(settings,sources);
  if(timeline)return offlineTimelineVideo({...settings,timeline},sources,photo,quality,signal,report);
  const primary=recordingInScene(settings,sources),plan=videoPlan(primary.settings,primary.source,quality);
  settings={...settings,renderSeconds:plan.seconds};
  if(!await canEncodeVideo('avc',{width:plan.width,height:plan.height}))return null;
  const inputs=[],states=[];let output,paint,videoSource,audioSource,canvas,sink;
  let disposed=false;
  const disposeInputs=()=>{if(disposed)return;disposed=true;for(const input of inputs)input.dispose();};
  const abort=()=>{if(output&&output.state!=='finalized')void output.cancel().catch(()=>{});disposeInputs();};
  signal.addEventListener('abort',abort,{once:true});
  const check=()=>{if(signal.aborted)throw new DOMException('Export canceled','AbortError');};
  try{
    check();if(plan.estimatedBytes>MAX_VIDEO_BYTES)throw new Error(quality==='high'?'Choose HD 720p for this recording.':'This recording is too long to send in one file.');
    let fps=30;
    for(const clip of recordingsInScene(settings,sources)){
      const input=new Input({formats:ALL_FORMATS,source:new BlobSource(clip.source.blob,blobSourceOptions())});inputs.push(input);
      const track=await input.getPrimaryVideoTrack();if(!track||!await track.canDecode())return null;
      check();const metrics=await track.computeFrameRateMetrics({targetPacketCount:100});
      if(clip.source===primary.source)fps=exportFps(metrics.bestGuessFrameRate);
      const audio=await input.getPrimaryAudioTrack();if(audio&&!await audio.canDecode())return null;
      states.push({clip,input,track,audio});
    }
    if(states.some(state=>state.audio)&&!await canEncodeAudio('aac',{sampleRate:48000,numberOfChannels:2}))return null;
    const count=Math.ceil(plan.seconds*fps-1e-7);canvas=document.createElement('canvas');canvas.width=plan.width;canvas.height=plan.height;
    // Export never uses the interactive low-resolution texture path.
    paint=createRenderer(canvas,{cacheScene:false});await Promise.all([loadTextFonts(settings),loadWatermarkBadge(settings.watermarkBadge),loadMarkAssets(settings.mark)]);
    sink=await createMp4Sink();output=new Output({format:sink.format,target:sink.target});
    videoSource=new CanvasSource(canvas,videoSourceOptions(plan.videoBitsPerSecond));
    output.addVideoTrack(videoSource,{frameRate:fps,...(sink.reserve?{maximumPacketCount:count+32}:{})});
    const audioStates=states.filter(state=>state.audio);
    if(audioStates.length){audioSource=new AudioBufferSource({codec:'aac',quality:new Quality({bitrate:128000})});output.addAudioTrack(audioSource,sink.reserve?{maximumPacketCount:Math.ceil(plan.seconds*48000/1024)+128}:undefined);}
    const maxZoom=Math.max(1,...(settings.showcase?.moments??[]).filter(m=>m.focus).map(m=>Math.min(2.8,m.zoom||1)));
    for(const state of states){
      state.segments=keptVideoSegments(state.clip.settings,state.clip.source.element.duration);
      function* times(){for(let i=0;i<count;i++)yield clipTime(state.clip,i/fps,state.segments);}
      state.frames=new VideoSampleSink(state.track).samplesAtTimestamps(times());
      const surface=decodeSurfaceSize(state.clip.source,plan,maxZoom);
      state.canvas=document.createElement('canvas');state.canvas.width=surface.width;state.canvas.height=surface.height;
      state.context=state.canvas.getContext('2d');state.canvas.readyState=4;state.canvas.currentTime=0;state.canvas.duration=state.clip.source.element.duration;state.media={...state.clip.source,element:state.canvas};
      if(state.audio){
        const sink=new AudioBufferSink(state.audio);
        let elapsed=0;
        state.audioSpans=state.segments.map(({start,end})=>{
          const span={start,end,outputStart:elapsed,outputEnd:elapsed+end-start};
          elapsed=span.outputEnd;
          return span;
        });
        async function* buffers(){
          for(const span of state.audioSpans){
            for await(const wrapped of sink.buffers(span.start,span.end))yield {span,wrapped};
          }
        }
        state.buffers=buffers();
        state.next=await state.buffers.next();
      }
    }
    await output.start();let audioSample=0,lastYield=performance.now();
    async function writeAudio(until){
      const sampleRate=48000;
      while(audioSource&&audioSample<Math.round(until*sampleRate)){
        check();
        const length=Math.min(sampleRate/2,Math.round(plan.seconds*sampleRate)-audioSample);
        if(!length)break;
        const from=audioSample/sampleRate,to=(audioSample+length)/sampleRate;
        const mixed=new AudioBuffer({length,numberOfChannels:2,sampleRate});
        for(const state of audioStates){
          while(!state.next.done){
            const {span,wrapped}=state.next.value,buffer=wrapped.buffer;
            const offset=span.outputStart-span.start;
            const start=Math.max(span.outputStart,wrapped.timestamp+offset);
            const stop=Math.min(span.outputEnd,wrapped.timestamp+wrapped.duration+offset);
            if(start>=to)break;
            if(stop>from){
              const first=Math.max(0,Math.ceil((start-from)*sampleRate));
              const last=Math.min(length,Math.ceil((stop-from)*sampleRate));
              for(let channel=0;channel<2;channel++){
                const data=buffer.getChannelData(Math.min(channel,buffer.numberOfChannels-1)),dest=mixed.getChannelData(channel);
                for(let i=first;i<last;i++){
                  const position=(from+i/sampleRate-wrapped.timestamp-offset)*buffer.sampleRate;
                  const index=Math.max(0,Math.min(data.length-1,Math.floor(position)));
                  const fraction=Math.max(0,Math.min(1,position-index));
                  dest[i]+=(data[index]+((data[index+1]??data[index])-data[index])*fraction)/audioStates.length;
                }
              }
            }
            if(stop>to+.000001)break;
            state.next=await state.buffers.next();
          }
        }
        await audioSource.add(mixed);audioSample+=length;
      }
    }
    const sourceMap=new Map(states.map(state=>[state.clip.source,state.media]));
    for(let i=0;i<count;i++){
      check();for(const state of states){const next=await state.frames.next(),sample=next.value;if(!sample)throw new Error('A video frame could not be decoded.');try{state.canvas.currentTime=clipTime(state.clip,i/fps,state.segments);state.context.clearRect(0,0,state.canvas.width,state.canvas.height);sample.draw(state.context,0,0,state.canvas.width,state.canvas.height);}finally{sample.close();}}
      const media=Array.isArray(sources)?sources.map(source=>sourceMap.get(source)??source):sourceMap.get(sources)??sources;
      paint(settings,media,photo,(i/fps)/plan.seconds);if(settings.background==='transparent'){const ctx=canvas.getContext('2d');ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.globalCompositeOperation='source-over';}
      await videoSource.add(i/fps,Math.min(1/fps,plan.seconds-i/fps));await writeAudio(Math.min(plan.seconds,(i+1)/fps));report(.95*(i+1)/count);
      if(performance.now()-lastYield>25){await(globalThis.scheduler?.yield?.()??new Promise(resolve=>setTimeout(resolve,0)));lastYield=performance.now();}
    }
    videoSource.close();audioSource?.close();check();await output.finalize();check();const blob=await sink.toBlob();if(blob.size>MAX_VIDEO_BYTES){await sink.discard();throw new Error('This file is too large. Choose HD 720p.');}report(1);return blob;
  }catch(error){await sink?.discard();if(signal.aborted)throw new DOMException('Export canceled','AbortError');throw error;}finally{
    signal.removeEventListener('abort',abort);
    if(output&&output.state!=='finalized')await output.cancel().catch(()=>{});
    for(const state of states){await state.frames?.return().catch(()=>{});await state.buffers?.return().catch(()=>{});if(state.canvas)state.canvas.width=state.canvas.height=1;}
    disposeInputs();paint?.dispose();if(canvas)canvas.width=canvas.height=1;
  }
}

// Resolve every video and audio sample on project time. Each clip instance owns
// its decoder iterator and draw surface, even when several instances reuse a file.
async function offlineTimelineVideo(settings,sources,photo,quality,signal,report){
  const primary=recordingInScene(settings,sources);
  if(!primary)return null;
  const plan=videoPlan(settings,primary.source,quality,sources);
  if(!(plan.seconds>0))throw new Error('Add a clip before exporting.');
  settings={...settings,renderSeconds:plan.seconds};
  if(!await canEncodeVideo('avc',{width:plan.width,height:plan.height}))return null;
  const schedule=timelineMediaSchedule(settings,sources),inputs=[],states=[];
  let output,paint,videoSource,audioSource,canvas,sink,disposed=false;
  const disposeInputs=()=>{if(disposed)return;disposed=true;for(const input of inputs)input.dispose();};
  const abort=()=>{if(output&&output.state!=='finalized')void output.cancel().catch(()=>{});disposeInputs();};
  const check=()=>{if(signal.aborted)throw new DOMException('Export canceled','AbortError');};
  signal.addEventListener('abort',abort,{once:true});
  try{
    check();
    if(plan.estimatedBytes>MAX_VIDEO_BYTES)throw new Error(quality==='high'?'Choose HD 720p for this recording.':'This recording is too long to send in one file.');
    let fps=primary.source.frameRate??30,foundPrimary=false;
    // Decode each uploaded file once for metadata; per-instance sinks below
    // still provide independent frame positions for simultaneous overlays.
    const files=new Map();
    for(const item of schedule){
      if(item.source.kind!=='video')continue;
      let file=files.get(item.source.blob??item.source);
      if(!file){
        const input=new Input({formats:ALL_FORMATS,source:new BlobSource(item.source.blob,blobSourceOptions())});inputs.push(input);
        const track=await input.getPrimaryVideoTrack();if(!track||!await track.canDecode())return null;
        const audio=await input.getPrimaryAudioTrack();
        file={input,track,audio};files.set(item.source.blob??item.source,file);
      }
      if(item.source===primary.source&&!foundPrimary){
        const metrics=await file.track.computeFrameRateMetrics({targetPacketCount:100});
        fps=Number.isFinite(metrics.bestGuessFrameRate)&&metrics.bestGuessFrameRate>0?metrics.bestGuessFrameRate:30;
        foundPrimary=true;
      }
      const audio=item.volume>0?file.audio:null;
      if(audio&&!await audio.canDecode())return null;
      states.push({...item,...file,audio});check();
    }
    fps=exportFps(fps);
    const audioStates=states.filter(state=>state.audio);
    // Music: each file is decoded once at the output rate; split clips share the decoded copy.
    const decoded=new Map(),music=[];
    for(const clip of settings._music??[]){
      if(!(clip.start<plan.seconds)||!clip.source?.blob)continue;
      if(!decoded.has(clip.source.blob))decoded.set(clip.source.blob,clip.source.blob.arrayBuffer().then(data=>new OfflineAudioContext(2,1,48000).decodeAudioData(data)));
      try{music.push({clip,buffer:await decoded.get(clip.source.blob)});}catch{throw new Error('A music file could not be decoded. Try an MP3, M4A or WAV file.');}
      check();
    }
    if((audioStates.length||music.length)&&!await canEncodeAudio('aac',{sampleRate:48000,numberOfChannels:2}))return null;
    const count=Math.ceil(plan.seconds*fps-1e-7);
    canvas=document.createElement('canvas');canvas.width=plan.width;canvas.height=plan.height;
    paint=createRenderer(canvas,{cacheScene:false});
    await Promise.all([loadTextFonts(settings),loadWatermarkBadge(settings.watermarkBadge),loadMarkAssets(settings.mark)]);
    sink=await createMp4Sink();
    output=new Output({format:sink.format,target:sink.target});
    videoSource=new CanvasSource(canvas,videoSourceOptions(plan.videoBitsPerSecond));
    output.addVideoTrack(videoSource,{frameRate:fps,...(sink.reserve?{maximumPacketCount:count+32}:{})});
    if(audioStates.length||music.length){audioSource=new AudioBufferSource({codec:'aac',quality:new Quality({bitrate:plan.audioBitsPerSecond||128000})});output.addAudioTrack(audioSource,sink.reserve?{maximumPacketCount:Math.ceil(plan.seconds*48000/1024)+128}:undefined);}
    const maxZoom=Math.max(1,...(settings.timeline?.cameras??[]).flatMap(c=>[c.zoom||1,...(c.keyframes??[]).map(k=>k.zoom||1)]));
    for(const state of states){
      function* times(){
        const first=Math.max(0,Math.ceil(state.start*fps-1e-7)),last=Math.min(count,Math.ceil(state.end*fps-1e-7));
        for(let frame=first;frame<last;frame++)yield Math.min(state.out-.000001,state.in+(frame/fps-state.start)*state.speed);
      }
      state.frames=new VideoSampleSink(state.track).samplesAtTimestamps(times());
      const surface=decodeSurfaceSize(state.source,plan,maxZoom);
      state.canvas=document.createElement('canvas');state.canvas.width=surface.width;state.canvas.height=surface.height;
      state.context=state.canvas.getContext('2d');state.canvas.readyState=4;state.canvas.currentTime=state.in;
      state.canvas.duration=state.source.element?.duration??state.source.duration??state.out;
      state.media={...state.source,element:state.canvas};
      if(state.audio){
        state.audioSpan={start:state.in,end:state.in+(state.end-state.start)*state.speed,outputStart:state.start,outputEnd:state.end};
        state.buffers=new AudioBufferSink(state.audio).buffers(state.audioSpan.start,state.audioSpan.end);
        state.nextAudio=await state.buffers.next();
      }
    }
    const byId=new Map(states.map(state=>[state.id,state]));
    await output.start();let audioSample=0,lastYield=performance.now();
    async function writeAudio(until){
      const sampleRate=48000;
      while(audioSource&&audioSample<Math.round(until*sampleRate)){
        check();
        const length=Math.min(sampleRate/4,Math.round(plan.seconds*sampleRate)-audioSample);
        if(!length)break;
        const from=audioSample/sampleRate,to=(audioSample+length)/sampleRate;
        const mixed=new AudioBuffer({length,numberOfChannels:2,sampleRate});
        for(const state of audioStates){
          // Output time T plays source time span.start+(T-outputStart)*speed (sped-up clips resample, so pitch rises).
          const span=state.audioSpan,speed=state.speed||1,toOutput=time=>span.outputStart+(time-span.start)/speed;
          while(!state.nextAudio.done){
            const wrapped=state.nextAudio.value,buffer=wrapped.buffer;
            const start=Math.max(span.outputStart,toOutput(wrapped.timestamp)),stop=Math.min(span.outputEnd,toOutput(wrapped.timestamp+wrapped.duration));
            if(start>=to)break;
            if(stop>from){
              const first=Math.max(0,Math.ceil((start-from)*sampleRate)),last=Math.min(length,Math.ceil((stop-from)*sampleRate));
              for(let channel=0;channel<2;channel++){
                const data=buffer.getChannelData(Math.min(channel,buffer.numberOfChannels-1)),dest=mixed.getChannelData(channel);
                for(let i=first;i<last;i++){
                  const position=(span.start+(from+i/sampleRate-span.outputStart)*speed-wrapped.timestamp)*buffer.sampleRate,index=Math.max(0,Math.min(data.length-1,Math.floor(position))),fraction=Math.max(0,Math.min(1,position-index));
                  dest[i]+=(data[index]+((data[index+1]??data[index])-data[index])*fraction)*state.volume;
                }
              }
            }
            if(stop>to+.000001)break;
            state.nextAudio=await state.buffers.next();
          }
        }
        for(const {clip,buffer} of music){
          const speed=musicSpeed(clip),first=Math.max(0,Math.ceil((clip.start-from)*sampleRate)),last=Math.min(length,Math.ceil((Math.min(musicEnd(clip),plan.seconds)-from)*sampleRate));
          for(let channel=0;channel<2&&first<last;channel++){
            const data=buffer.getChannelData(Math.min(channel,buffer.numberOfChannels-1)),dest=mixed.getChannelData(channel);
            for(let i=first;i<last;i++){
              const time=from+i/sampleRate,position=(clip.in+(time-clip.start)*speed)*buffer.sampleRate,index=Math.floor(position);
              if(index<0||index>=data.length)continue;
              dest[i]+=(data[index]+((data[index+1]??data[index])-data[index])*(position-index))*musicGain(clip,time,plan.seconds);
            }
          }
        }
        // Summing enabled tracks keeps solo-track volume intact; clip only the
        // final mixed signal instead of dividing by the number of audio files.
        for(let channel=0;channel<2;channel++){const data=mixed.getChannelData(channel);for(let i=0;i<data.length;i++)data[i]=Math.max(-1,Math.min(1,data[i]));}
        await audioSource.add(mixed);audioSample+=length;
      }
    }
    for(let frame=0;frame<count;frame++){
      check();const time=frame/fps,resolved=evaluateTimeline(settings,sources,time),media=Array.isArray(sources)?[...sources]:[sources];
      const replacements=new Map();
      for(const entry of resolved.entries){
        if(entry.source?.kind!=='video')continue;
        const state=byId.get(entry.id);if(!state)throw new Error('A video clip is missing from the timeline.');
        const sample=(await state.frames.next()).value;if(!sample)throw new Error('A video frame could not be decoded.');
        try{state.canvas.currentTime=entry.sourceTime;state.context.clearRect(0,0,state.canvas.width,state.canvas.height);sample.draw(state.context,0,0,state.canvas.width,state.canvas.height);}finally{sample.close();}
        const index=media.push(state.media)-1;
        replacements.set(entry.renderObjectId??entry.objectId,index);
      }
      const scene={...resolved.settings,_timelineTime:time,_timelineEvaluated:true,pageObjects:resolved.settings.pageObjects?.map(object=>replacements.has(object.id)?{...object,index:replacements.get(object.id)}:object)};
      paint(scene,media,photo,time/plan.seconds);
      if(settings.background==='transparent'){const ctx=canvas.getContext('2d');ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.globalCompositeOperation='source-over';}
      await videoSource.add(time,Math.min(1/fps,plan.seconds-time));
      await writeAudio(Math.min(plan.seconds,(frame+1)/fps));report(.95*(frame+1)/count);
      if(performance.now()-lastYield>25){await(globalThis.scheduler?.yield?.()??new Promise(resolve=>setTimeout(resolve,0)));lastYield=performance.now();}
    }
    videoSource.close();audioSource?.close();check();await output.finalize();check();
    const blob=await sink.toBlob();if(blob.size>MAX_VIDEO_BYTES){await sink.discard();throw new Error('This file is too large. Choose HD 720p.');}report(1);return blob;
  }catch(error){await sink?.discard();if(signal.aborted)throw new DOMException('Export canceled','AbortError');throw error;}
  finally{
    signal.removeEventListener('abort',abort);
    if(output&&output.state!=='finalized')await output.cancel().catch(()=>{});
    for(const state of states){await state.frames?.return().catch(()=>{});await state.buffers?.return().catch(()=>{});if(state.canvas)state.canvas.width=state.canvas.height=1;}
    disposeInputs();paint?.dispose();if(canvas)canvas.width=canvas.height=1;
  }
}

// Effects on a still mockup: render the effect's loop frame by frame (no source video), so the
// exported MP4 matches the editor preview exactly and loops seamlessly.
export async function effectVideo(settings,sources,photo,quality,signal,report){
  const plan=effectPlan(settings,quality);
  settings={...settings,renderSeconds:plan.seconds};
  if(!await canEncodeVideo('avc',{width:plan.width,height:plan.height}))return null;
  let output,paint,videoSource,canvas,sink;
  const abort=()=>{if(output&&output.state!=='finalized')void output.cancel().catch(()=>{});};
  signal.addEventListener('abort',abort,{once:true});
  const check=()=>{if(signal.aborted)throw new DOMException('Export canceled','AbortError');};
  try{
    check();
    const fps=plan.fps,count=Math.round(plan.seconds*fps);canvas=document.createElement('canvas');canvas.width=plan.width;canvas.height=plan.height;
    paint=createRenderer(canvas,{cacheScene:false});await Promise.all([loadTextFonts(settings),loadWatermarkBadge(settings.watermarkBadge),loadMarkAssets(settings.mark)]);
    sink=await createMp4Sink();output=new Output({format:sink.format,target:sink.target});
    videoSource=new CanvasSource(canvas,videoSourceOptions(plan.videoBitsPerSecond));output.addVideoTrack(videoSource,{frameRate:fps,...(sink.reserve?{maximumPacketCount:count+32}:{})});
    await output.start();let lastYield=performance.now();
    for(let i=0;i<count;i++){
      check();paint(settings,sources,photo,i/count);
      if(settings.background==='transparent'){const ctx=canvas.getContext('2d');ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.globalCompositeOperation='source-over';}
      await videoSource.add(i/fps,1/fps);report(.95*(i+1)/count);
      if(performance.now()-lastYield>25){await(globalThis.scheduler?.yield?.()??new Promise(resolve=>setTimeout(resolve,0)));lastYield=performance.now();}
    }
    videoSource.close();check();await output.finalize();check();
    const blob=await sink.toBlob();if(blob.size>MAX_VIDEO_BYTES){await sink.discard();throw new Error('This file is too large. Choose HD 720p.');}report(1);return blob;
  }catch(error){await sink?.discard();if(signal.aborted)throw new DOMException('Export canceled','AbortError');throw error;}finally{
    signal.removeEventListener('abort',abort);
    if(output&&output.state!=='finalized')await output.cancel().catch(()=>{});
    paint?.dispose();if(canvas)canvas.width=canvas.height=1;
  }
}

