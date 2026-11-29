const destination='https://mockify.pages.dev';
let busy=false;
window.addEventListener('message',async event=>{
  if(event.origin!==destination||event.source!==window.opener||event.data?.type!=='mockify-draft-request'||busy)return;
  if(typeof event.data.initData!=='string'||event.data.initData.length>20000)return;
  busy=true;
  let database;
  try{
    const response=await fetch('/api/auth/telegram',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({initData:event.data.initData})});
    if(!response.ok)throw Error('Sign-in failed');
    const {user}=await response.json();
    if(!/^\d+$/.test(String(user?.id??'')))throw Error('Sign-in failed');
    database=await new Promise((resolve,reject)=>{
      const request=indexedDB.open('styleit-user-'+user.id,1);
      request.onupgradeneeded=()=>request.result.createObjectStore('drafts',{keyPath:'id'});
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    const list=await new Promise((resolve,reject)=>{
      const transaction=database.transaction('drafts','readonly'),read=transaction.objectStore('drafts').getAll();
      transaction.oncomplete=()=>resolve(read.result);
      transaction.onabort=()=>reject(transaction.error);
    });
    window.opener.postMessage({type:'mockify-draft-result',owner:String(user.id),drafts:list},destination);
    document.getElementById('status').textContent='Drafts found. Completing the transfer…';
  }catch{
    window.opener.postMessage({type:'mockify-draft-error'},destination);
    document.getElementById('status').textContent='Could not read previous drafts. Return to Mockify and retry.';
  }finally{database?.close();}
});
window.opener?.postMessage({type:'mockify-draft-ready'},destination);
