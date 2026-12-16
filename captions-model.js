// Chat captions: timed text read from the chat bubbles in a screen recording.
// Stored per page as settings.chatCaptions = {style, items:[{id,start,end,text,side}]}, in project time.
export const CAPTION_STYLES=['bubble','subtitle','minimal'];
export const MIN_CAPTION=.5;
const id=()=>globalThis.crypto?.randomUUID?.()??'caption-'+Date.now().toString(36)+Math.random().toString(36).slice(2);

export const captionItems=captions=>captions?.items??[];
// The latest caption that has started wins, so a quick reply replaces the previous one.
export function captionAt(captions,time){
  let found=null;
  for(const item of captionItems(captions))if(time>=item.start&&time<item.end&&(!found||item.start>=found.start))found=item;
  return found;
}

// ---- Reading text ----
// Telegram prints the send time (and ticks or “edited”) at the end of each bubble; times inside the
// message itself (“call at 3:30”) stay.
const TRAILING=/(?:\s+(?:edited|изменено))?(?:\s+\d{1,2}[:.]\d{2}(?:\s?[ap]\.?\s?m\.?)?)?(?:\s*[✓✔√]+)?\s*$/i;
const SERVICE=/^(today|yesterday|сегодня|вчера|online|в сети|typing|печатает|last seen|был[аи]? в сети|unread messages|непрочитанные сообщения|message|сообщение|write a message|напишите сообщение)\b/i;
export function cleanText(text){
  return String(text??'')
    .replace(/\s+/g,' ')
    .replace(TRAILING,'')
    .replace(/[|]+/g,' ')
    .replace(/\s+/g,' ')
    .replace(/^[^\p{L}\p{N}"«(@#]+|[^\p{L}\p{N}.!?…)"»]+$/gu,'')
    .trim();
}
export const normalizeText=text=>cleanText(text).toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const letters=text=>(text.match(/\p{L}/gu)??[]).length;

function distance(a,b){
  if(a===b)return 0;
  const row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){
    let previous=row[0];row[0]=i;
    for(let j=1;j<=b.length;j++){const saved=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,previous+(a[i-1]===b[j-1]?0:1));previous=saved;}
  }
  return row[b.length];
}
// OCR reads the same bubble slightly differently from frame to frame, and a bubble cut by the top
// edge shows only part of its text, so matching is forgiving.
export function sameText(a,b){
  if(!a||!b)return false;if(a===b)return true;
  const [short,long]=a.length<b.length?[a,b]:[b,a];
  if(short.length>=8&&long.includes(short))return true;
  if(long.length>240)return false;
  return 1-distance(a,b)/long.length>=.8;
}

// Lines from OCR (with boxes in frame pixels) become bubbles. The status bar and chat header at the
// top, and the message field and keyboard at the bottom, are ignored.
export function bubblesFromLines(lines,{width,height}){
  const usable=[];let keyboardTop=Infinity;
  for(const line of lines){
    const words=String(line.text??'').trim().split(/\s+/).filter(Boolean),box=line.bbox;
    if(!box||!words.length)continue;
    const middle=(box.y0+box.y1)/2;
    if(middle>height*.45&&words.length>=4&&words.filter(word=>word.length===1).length/words.length>=.6){keyboardTop=Math.min(keyboardTop,box.y0);continue;}
    usable.push({...line,text:words.join(' '),middle});
  }
  const bottom=Math.min(height*.9,keyboardTop-height*.07),top=height*.1;
  const kept=usable.filter(line=>line.middle>top&&line.middle<bottom&&(line.confidence??100)>=50&&letters(line.text)>=2&&letters(line.text)/line.text.replace(/\s/g,'').length>=.45).sort((a,b)=>a.bbox.y0-b.bbox.y0);
  const groups=[];
  for(const line of kept){
    const lineHeight=line.bbox.y1-line.bbox.y0,last=groups.at(-1);
    const overlap=last&&Math.min(last.x1,line.bbox.x1)-Math.max(last.x0,line.bbox.x0)>0;
    if(last&&overlap&&line.bbox.y0-last.y1<lineHeight*.9){last.lines.push(line.text);last.x0=Math.min(last.x0,line.bbox.x0);last.x1=Math.max(last.x1,line.bbox.x1);last.y1=Math.max(last.y1,line.bbox.y1);}
    else groups.push({lines:[line.text],x0:line.bbox.x0,x1:line.bbox.x1,y0:line.bbox.y0,y1:line.bbox.y1});
  }
  return groups.flatMap(group=>{
    const text=cleanText(group.lines.join(' ')),center=(group.x0+group.x1)/2/width;
    if(letters(text)<2||SERVICE.test(text))return [];
    // Centred text is a date or service note, not a message.
    const side=center<.47?'in':center>.53?'out':null;
    if(!side)return [];
    return [{text,side,key:normalizeText(text),y0:group.y0,y1:group.y1}];
  });
}

// Frames: [{onset, bubbles}] in time order; onset is when the screen started changing before the
// frame settled. Bubbles in the first frame are already on screen, so they never become captions.
export function newMessages(frames){
  const seen=[],found=[];
  frames.forEach((frame,index)=>{
    let order=0;
    for(const bubble of frame.bubbles){
      if(!bubble.key||seen.some(key=>sameText(key,bubble.key)))continue;
      seen.push(bubble.key);
      if(index>0)found.push({text:bubble.text,side:bubble.side,start:frame.onset+order++*.7});
    }
  });
  return found;
}

// Each caption stays up long enough to read (about 15 characters a second), until the next one.
export function timeCaptions(messages,duration){
  const sorted=[...messages].sort((a,b)=>a.start-b.start).filter(item=>item.start<duration-MIN_CAPTION);
  return sorted.map((item,index)=>{
    const read=Math.max(2.2,Math.min(5,1+item.text.length/15)),next=sorted[index+1]?.start??Infinity;
    const end=Math.min(duration,Math.max(item.start+MIN_CAPTION,Math.min(next,item.start+read)));
    return {id:id(),start:Math.max(0,item.start),end,text:item.text,side:item.side};
  });
}

export function addCaption(captions,{start,duration,text='',side='out'}){
  const end=Math.min(duration,start+2.5);
  const item={id:id(),start,end:Math.max(end,Math.min(duration,start+MIN_CAPTION)),text,side};
  return {style:captions?.style??'bubble',items:[...captionItems(captions),item].sort((a,b)=>a.start-b.start)};
}
export const updateCaption=(captions,itemId,patch)=>({...captions,items:captionItems(captions).map(item=>item.id===itemId?{...item,...patch}:item)});
export const removeCaption=(captions,itemId)=>({...captions,items:captionItems(captions).filter(item=>item.id!==itemId)});
