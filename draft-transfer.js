import {drafts} from './media.js';
export const previousOrigin='https://styleit-miniapp.smokikj.workers.dev';
export const currentOrigin='https://mockify.pages.dev';
export function transferDrafts(telegram,owner){
  return new Promise((resolve,reject)=>{
    const popup=window.open(previousOrigin+'/draft-transfer.html','mockify-drafts','popup,width=440,height=640');
    if(!popup){reject(Error('Allow the draft transfer window, then retry.'));return;}
    let processing=false;
    const timer=setTimeout(()=>finish(Error('Draft transfer timed out. Please retry.')),60000);
    function finish(error,count){
      clearTimeout(timer);window.removeEventListener('message',receive);popup.close();
      error?reject(error):resolve(count);
    }
    async function receive(event){
      if(event.origin!==previousOrigin||event.source!==popup)return;
      if(event.data?.type==='mockify-draft-ready'){
        popup.postMessage({type:'mockify-draft-request',initData:telegram.initData},previousOrigin);
      }
      if(event.data?.type==='mockify-draft-error')finish(Error('Could not read previous drafts. Please retry.'));
      if(event.data?.type!=='mockify-draft-result'||processing)return;
      if(event.data.owner!==String(owner)||!Array.isArray(event.data.drafts))return;
      processing=true;clearTimeout(timer);
      try{
        const existing=new Map((await drafts.list()).map(item=>[item.id,item]));
        let count=0;
        for(const item of event.data.drafts){
          if(typeof item?.id!=='string'||!Number.isFinite(item.updated)||existing.has(item.id))continue;
          await drafts.save(item);existing.set(item.id,item);count++;
        }
        finish(null,count);
      }catch{finish(Error('Could not save transferred drafts. Please retry.'));}
    }
    window.addEventListener('message',receive);
  });
}
