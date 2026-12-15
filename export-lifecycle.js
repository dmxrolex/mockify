// Telegram may retain a minimized webview. Treat loss of activity during an
// export as abandonment, rather than resuming stale decoder/upload promises.
export function watchExportLifecycle(telegram,abandon){
  let fired=false;
  const stop=()=>{if(fired)return;fired=true;abandon();};
  const visibility=()=>{if(document.visibilityState==='hidden')stop();};
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',stop);
  document.addEventListener('freeze',stop);
  const native=telegram?.isVersionAtLeast?.('8.0');if(native)telegram.onEvent('deactivated',stop);
  return()=>{document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',stop);document.removeEventListener('freeze',stop);if(native)telegram.offEvent('deactivated',stop);};
}

// Keeps the screen on while an export runs (a dimmed or locked screen ends the export). The lock
// is released by the browser when the page hides, so it is requested again if it was dropped.
export function keepScreenOn(){
  let lock=null,stopped=false;
  const acquire=async()=>{if(stopped||document.visibilityState!=='visible'||!navigator.wakeLock)return;try{lock=await navigator.wakeLock.request('screen');if(stopped)lock.release().catch(()=>{});}catch{}};
  const again=()=>{if(!lock||lock.released)acquire();};
  document.addEventListener('visibilitychange',again);acquire();
  return()=>{stopped=true;document.removeEventListener('visibilitychange',again);lock?.release?.().catch(()=>{});lock=null;};
}
