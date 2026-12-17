// New releases never interrupt an open session. Each build publishes /version.json; the app checks
// it quietly (on return to the foreground and every few minutes) and only offers the update. The
// person keeps editing until they choose to save and update, which reopens their draft afterwards.
export const BUILD=typeof __APP_BUILD__==='string'?__APP_BUILD__:'dev';
const RESUME_KEY='mockify.resume',RESUME_WINDOW=15*60*1000,CHECK_EVERY=5*60*1000;
let checking=null,lastCheck=0;

export async function checkForUpdate({force=false}={}){
  if(BUILD==='dev')return false;
  if(!force&&Date.now()-lastCheck<60*1000)return false;
  lastCheck=Date.now();
  checking??=fetch('/version.json',{cache:'no-store'}).then(response=>response.ok?response.json():null).then(data=>!!data?.build&&data.build!==BUILD).catch(()=>false).finally(()=>{checking=null;});
  return checking;
}

export function watchForUpdate(onReady,telegram){
  if(BUILD==='dev')return()=>{};
  let done=false;
  const ready=()=>{if(done)return;done=true;stop();onReady();};
  const check=()=>{if(!document.hidden)checkForUpdate().then(found=>{if(found)ready();});};
  // A tool file that no longer exists on the server means a release went out.
  const failed=()=>checkForUpdate({force:true}).then(found=>{if(found)ready();});
  const timer=setInterval(check,CHECK_EVERY),first=setTimeout(check,30*1000);
  document.addEventListener('visibilitychange',check);
  window.addEventListener('vite:preloadError',failed);
  telegram?.onEvent?.('activated',check);
  function stop(){clearInterval(timer);clearTimeout(first);document.removeEventListener('visibilitychange',check);window.removeEventListener('vite:preloadError',failed);telegram?.offEvent?.('activated',check);}
  return stop;
}

// The draft to reopen after the reload that applies an update.
export function rememberResume(draftId){try{localStorage.setItem(RESUME_KEY,JSON.stringify({draftId,at:Date.now()}));}catch{}}
export function pendingResume(){
  try{const saved=JSON.parse(localStorage.getItem(RESUME_KEY)||'null');return saved?.draftId&&Date.now()-saved.at<RESUME_WINDOW?saved.draftId:null;}
  catch{return null;}
}
export function clearResume(){try{localStorage.removeItem(RESUME_KEY);}catch{}}

// Lazy screens and tools: if their file cannot load (usually because a newer release replaced it),
// show a small notice with a safe reload instead of crashing the editor and losing the work.
export const UPDATE_REQUEST='mockify:update-request';
export function requestUpdate(){window.dispatchEvent(new Event(UPDATE_REQUEST));}
export function recoverable(load,fallback){return()=>load().then(module=>module??{default:fallback}).catch(()=>({default:fallback}));}
