// GIF export: the finished MP4 export is sampled at a GIF-friendly rate and size and encoded with
// gifenc, so the GIF shows exactly what the video shows (effects, touches, zooms) and loops.
import {Input,ALL_FORMATS,BlobSource,CanvasSink} from 'mediabunny';
import {GIFEncoder,quantize,applyPalette} from 'gifenc';

const LONG_SIDE=600,FPS=12;

export async function gifFromVideo(video,{signal,report=()=>{}}={}){
  const input=new Input({source:new BlobSource(video),formats:ALL_FORMATS});
  try{
    const track=await input.getPrimaryVideoTrack();if(!track)throw new Error('This video could not be turned into a GIF.');
    const duration=await track.computeDuration(),fit=Math.min(1,LONG_SIDE/Math.max(track.displayWidth,track.displayHeight));
    const width=Math.max(2,Math.round(track.displayWidth*fit/2)*2),height=Math.max(2,Math.round(track.displayHeight*fit/2)*2);
    const times=[];for(let time=0;time<duration-1e-3;time+=1/FPS)times.push(time);
    const sink=new CanvasSink(track,{width,height,fit:'fill',poolSize:1}),gif=GIFEncoder();let index=0;
    for await(const wrapped of sink.canvasesAtTimestamps(times)){
      if(signal?.aborted)throw new DOMException('Export canceled','AbortError');
      if(!wrapped)continue;
      const {data}=wrapped.canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,width,height);
      const palette=quantize(data,256),pixels=applyPalette(data,palette);
      gif.writeFrame(pixels,width,height,{palette,delay:Math.round(1000/FPS),repeat:0});
      report(++index/times.length);
      if(index%4===0)await new Promise(resolve=>setTimeout(resolve));
    }
    gif.finish();return new Blob([gif.bytes()],{type:'image/gif'});
  }finally{input.dispose?.();}
}
