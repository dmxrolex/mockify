// Captions: short timed text over the video, typed by hand.
// Stored per page as settings.chatCaptions = {style, items:[{id,start,end,text,side}]}, in project time.
// 'bubble' is the light chat look (green sent, white received); 'blue' is blue sent, grey received.
export const CAPTION_STYLES=['bubble','blue','subtitle','minimal'];
export const CAPTION_LOOKS={bubble:'Chat',blue:'Blue',subtitle:'Subtitle',minimal:'Minimal'};
export const bubbleStyle=style=>style==='bubble'||style==='blue';
export const MIN_CAPTION=.5;
const id=()=>globalThis.crypto?.randomUUID?.()??'caption-'+Date.now().toString(36)+Math.random().toString(36).slice(2);

export const captionItems=captions=>captions?.items??[];
// The latest caption that has started wins, so a quick reply replaces the previous one.
export function captionAt(captions,time){
  let found=null;
  for(const item of captionItems(captions))if(time>=item.start&&time<item.end&&(!found||item.start>=found.start))found=item;
  return found;
}

export function addCaption(captions,{start,duration,text='',side='out'}){
  const end=Math.min(duration,start+2.5);
  const item={id:id(),start,end:Math.max(end,Math.min(duration,start+MIN_CAPTION)),text,side};
  return {style:captions?.style??'bubble',items:[...captionItems(captions),item].sort((a,b)=>a.start-b.start)};
}
export const updateCaption=(captions,itemId,patch)=>({...captions,items:captionItems(captions).map(item=>item.id===itemId?{...item,...patch}:item)});
export const removeCaption=(captions,itemId)=>({...captions,items:captionItems(captions).filter(item=>item.id!==itemId)});
