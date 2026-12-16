// A landscape screenshot shown in an upright iPhone: the phone is laid on its side (roll -90°) and
// its screen gets the screenshot turned a quarter clockwise, so the picture reads upright again.
// The turned copy is made once per picture and shared by preview, 3D and export.
const turned=new WeakMap();

export function turnedSource(media,turn){
  if(!turn||media?.kind!=='image'||!media.element||typeof document==='undefined')return media;
  const cached=turned.get(media);if(cached)return cached;
  const canvas=document.createElement('canvas');canvas.width=media.height;canvas.height=media.width;
  const context=canvas.getContext('2d');context.translate(canvas.width,0);context.rotate(Math.PI/2);
  context.drawImage(media.element,0,0,media.width,media.height);
  const result={...media,element:canvas,width:media.height,height:media.width};turned.set(media,result);return result;
}
