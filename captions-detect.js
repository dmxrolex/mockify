import {Input,ALL_FORMATS,BlobSource,CanvasSink} from 'mediabunny';
import {bubblesFromLines,newMessages,timeCaptions} from './captions-model.js';

// Reads chat messages from the screen recording, on the device. Frames are sampled twice a second;
// text is read only where the screen has settled after a change (a message arrived or the chat
// scrolled), so a typical recording needs a handful of reads, not one per frame.
const STEP=.5,THRESHOLD=1.4,SIGNATURE_W=36,SIGNATURE_H=72,OCR_WIDTH=720;

function signature(canvas,scratch){
  const ctx=scratch.getContext('2d',{willReadFrequently:true});
  // The middle of the screen only: status bar clocks and a blinking text cursor are not changes.
  ctx.drawImage(canvas,0,canvas.height*.1,canvas.width,canvas.height*.78,0,0,SIGNATURE_W,SIGNATURE_H);
  const data=ctx.getImageData(0,0,SIGNATURE_W,SIGNATURE_H).data,values=new Float32Array(SIGNATURE_W*SIGNATURE_H);
  for(let i=0;i<values.length;i++)values[i]=data[i*4]*.299+data[i*4+1]*.587+data[i*4+2]*.114;
  return values;
}
const difference=(a,b)=>{let sum=0;for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i]);return sum/a.length;};

// clips: the main video clips in project time: [{start,end,in,speed,source}]
export async function detectChatCaptions(clips,{duration,signal,report=()=>{},language='en'}){
  const check=()=>{if(signal?.aborted)throw new DOMException('Canceled','AbortError');};
  report(0,'loading');
  const {createWorker,PSM}=await import('tesseract.js');check();
  const languages=language==='ru'?['eng','rus']:['eng'];
  // Everything comes from our own origin (see vite.config.js): no CDN, and it fits the app's CSP.
  const base=new URL(import.meta.env.BASE_URL+'ocr/',location.href).href;
  const worker=await createWorker(languages,1,{workerPath:base+'worker.min.js',corePath:base,langPath:base+'lang',workerBlobURL:false,logger:message=>{if(message.status==='recognizing text')return;if(Number.isFinite(message.progress))report(Math.min(.15,message.progress*.15),'loading');}});
  const stop=()=>{void worker.terminate();};
  signal?.addEventListener('abort',stop,{once:true});
  try{
    await worker.setParameters({tessedit_pageseg_mode:PSM.AUTO,preserve_interword_spaces:'1'});check();
    const frames=[],scratch=document.createElement('canvas');scratch.width=SIGNATURE_W;scratch.height=SIGNATURE_H;
    let previous=null,onset=null,lastCanvas=null,lastTime=0,first=true;
    async function read(canvas,time){
      const {data}=await worker.recognize(canvas,{},{blocks:true,text:false});check();
      const lines=(data.blocks??[]).flatMap(block=>block.paragraphs.flatMap(paragraph=>paragraph.lines));
      frames.push({time,onset:onset??time,bubbles:bubblesFromLines(lines,{width:canvas.width,height:canvas.height})});
    }
    for(const clip of clips){
      const blob=clip.source?.blob;if(!blob||clip.source.kind!=='video')continue;
      const input=new Input({source:new BlobSource(blob),formats:ALL_FORMATS});
      try{
        const track=await input.getPrimaryVideoTrack();if(!track||!await track.canDecode())continue;
        const width=Math.min(OCR_WIDTH,track.displayWidth),height=Math.round(width*track.displayHeight/track.displayWidth/2)*2;
        const times=[],projectTimes=[];
        for(let time=clip.start;time<clip.end-.01;time+=STEP){projectTimes.push(time);times.push(clip.in+(time-clip.start)*(clip.speed||1));}
        const sink=new CanvasSink(track,{width,height,fit:'fill'});let index=0;
        for await(const wrapped of sink.canvasesAtTimestamps(times)){
          check();const time=projectTimes[index++];
          if(!wrapped)continue;
          const canvas=wrapped.canvas,current=signature(canvas,scratch);
          if(first){first=false;await read(canvas,time);}
          else if(difference(current,previous)>THRESHOLD){onset??=time;}
          else if(onset!==null){await read(canvas,time);onset=null;}
          previous=current;lastCanvas=canvas;lastTime=time;
          report(.15+.85*Math.min(1,time/Math.max(.001,duration)),'reading');
        }
      }finally{input.dispose();}
    }
    // The recording ended mid-change: read the last frame too.
    if(onset!==null&&lastCanvas)await read(lastCanvas,lastTime);
    report(1,'reading');
    return timeCaptions(newMessages(frames),duration);
  }finally{signal?.removeEventListener('abort',stop);stop();}
}
