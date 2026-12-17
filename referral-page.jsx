// Refer & earn: your TON earnings on top, your link with Copy and Share, the friends you
// brought, and withdrawals to your own wallet (TON Connect). One request loads the page.
import React,{useCallback,useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {t} from './i18n.js';
import {playSound} from './sounds.js';
import {connectWallet,disconnectWallet} from './ton-wallet.js';
import AnimatedSticker from './animated-sticker.jsx';
import './referral-page.css';

const haptic=type=>{try{const h=window.Telegram?.WebApp?.HapticFeedback;type==='success'||type==='error'?h?.notificationOccurred?.(type):h?.impactOccurred?.('light');}catch{}if(type)playSound(type);};
// Outside Telegram (the dev server) the page shows sample numbers so it can be designed.
const demo={code:'demo123',share:.25,holdDays:21,minWithdraw:1,starUsd:.013,tonUsd:2.6,available:150,pending:325,total:1475,nextUnlock:Date.now()+6*86400000,friendCount:0,wallet:null,
  friends:[],
  withdrawals:[{id:'w1',ton:2.4,status:'paid',createdAt:Date.now()-9*86400000,address:'UQBx…7f3c'}]};

async function call(telegram,body){
  if(!telegram?.initData){await new Promise(r=>setTimeout(r,300));if(body.action==='wallet')return {wallet:body.address?'UQDemoWalletAddressForDesignOnly0000000000000ab':null};if(body.action==='withdraw')throw Object.assign(Error('Open Mockify in Telegram to withdraw.'),{reason:'demo'});return demo;}
  const response=await fetch('/api/referrals',{method:'POST',headers:{'Content-Type':'application/json','X-Telegram-Init-Data':telegram.initData},body:JSON.stringify(body)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Object.assign(Error(data.error||'Something went wrong. Please retry.'),{reason:data.reason});
  return data;
}

// The Gram (TON) icon from Telegram's icon set: a gem with a sparkle, in a TON-blue disc.
const GRAM='M67.07,24.96 C65.39,24.44 63.53,24.44 59.81,24.44 C53.27,24.44 46.73,24.44 40.19,24.44 C36.47,24.44 34.61,24.44 32.92,24.96 C31.43,25.42 30.04,26.17 28.85,27.17 C27.51,28.31 26.5,29.87 24.49,33 C22.77,35.68 21.05,38.36 19.33,41.04 C17.79,43.44 17.01,44.64 16.8,45.9 C16.62,47.02 16.74,48.16 17.16,49.21 C17.63,50.4 18.64,51.41 20.66,53.43 C28.55,61.32 36.45,69.21 44.34,77.11 C46.32,79.09 47.31,80.08 48.45,80.45 C49.45,80.78 50.54,80.78 51.54,80.45 C52.69,80.08 53.68,79.09 55.66,77.11 C63.55,69.21 71.45,61.32 79.34,53.43 C81.36,51.41 82.36,50.4 82.84,49.21 C83.26,48.16 83.38,47.02 83.19,45.9 C82.99,44.64 82.21,43.44 80.67,41.04 C78.95,38.36 77.23,35.68 75.51,33 C73.5,29.87 72.49,28.31 71.14,27.17 C69.95,26.17 68.56,25.42 67.07,24.96zM57.83,31.55 C58.14,31.38 58.52,31.38 58.84,31.55 C59.19,31.74 59.44,32.47 59.91,33.91 C60.69,36.23 61.46,38.56 62.24,40.88 C62.33,41.17 62.38,41.31 62.46,41.43 C62.54,41.54 62.63,41.63 62.74,41.7 C62.86,41.79 63,41.84 63.29,41.93 C65.61,42.7 67.93,43.47 70.26,44.24 C71.7,44.72 72.42,44.97 72.62,45.33 C72.79,45.64 72.79,46.01 72.62,46.32 C72.42,46.68 71.7,46.92 70.26,47.41 C67.93,48.18 65.61,48.96 63.29,49.74 C63,49.83 62.86,49.88 62.74,49.96 C62.63,50.04 62.54,50.13 62.46,50.24 C62.38,50.36 62.33,50.5 62.24,50.79 C61.46,53.11 60.69,55.44 59.91,57.76 C59.44,59.2 59.19,59.92 58.84,60.12 C58.52,60.29 58.14,60.29 57.83,60.12 C57.47,59.92 57.23,59.2 56.75,57.76 C55.98,55.44 55.21,53.11 54.43,50.79 C54.34,50.5 54.29,50.36 54.2,50.24 C54.13,50.13 54.04,50.04 53.93,49.96 C53.81,49.88 53.66,49.83 53.38,49.74 C51.06,48.96 48.73,48.19 46.41,47.42 C44.97,46.94 44.24,46.69 44.05,46.33 C43.88,46.02 43.88,45.64 44.05,45.33 C44.24,44.97 44.97,44.73 46.41,44.25 C48.73,43.48 51.06,42.7 53.38,41.93 C53.66,41.84 53.81,41.79 53.93,41.7 C54.04,41.63 54.13,41.54 54.2,41.43 C54.29,41.31 54.34,41.17 54.43,40.88 C55.21,38.56 55.98,36.23 56.75,33.91 C57.23,32.47 57.47,31.74 57.83,31.55z';
// The gem alone, in the current text colour (for inline use and decoration).
export function GramGlyph({className='gram-glyph'}){
  return <svg className={className} viewBox="14 20 72 64" aria-hidden="true"><path fillRule="evenodd" d={GRAM} fill="currentColor"/></svg>;
}
export function TonLogo({className='ton-logo'}){
  return <svg className={className} viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="28" fill="#0098EA"/><path transform="translate(2 .7) scale(.52)" fillRule="evenodd" d={GRAM} fill="#fff"/></svg>;
}
const Glyph=({name})=>{const paths={
  copy:<><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>,
  share:<path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>,
  check:<path d="m5 12.5 4.5 4.5L19 7"/>,
  wallet:<><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17a2 2 0 0 1 2 2v1"/><rect x="4" y="8" width="16" height="11" rx="2.5"/><circle cx="15.5" cy="13.5" r="1.2" fill="currentColor" stroke="none"/></>,
  link:<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>,
  bag:<><path d="M6 8h12l-1 12H7Z"/><path d="M9 8a3 3 0 0 1 6 0"/></>,
  lock:<><rect x="5" y="10" width="14" height="10" rx="2.5"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/></>,
};return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;};

const tonText=n=>{const v=Number(n)||0;return v>=100?v.toFixed(1):v>=1?v.toFixed(2):v.toFixed(v>0?3:2);};
const day=(ms,lang)=>new Intl.DateTimeFormat(lang==='ru'?'ru-RU':'en-GB',{day:'numeric',month:'short'}).format(ms);

export default function ReferralPage({telegram,botUsername}){
  const lang=document.documentElement.lang||'en',bot=botUsername||'Mockify_app';
  const [data,setData]=useState(null),[error,setError]=useState(''),[copied,setCopied]=useState(false),[busy,setBusy]=useState(''),[confirm,setConfirm]=useState(false),[notice,setNotice]=useState(''),[toast,setToast]=useState('');
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),2600);return()=>clearTimeout(timer);},[toast]);
  const load=useCallback(()=>{setError('');call(telegram,{action:'overview'}).then(value=>{if(!value?.code)throw Error('Something went wrong. Please retry.');setData({...value,friends:value.friends??[],withdrawals:value.withdrawals??[]});}).catch(failure=>setError(t(failure.message)));},[telegram]);
  useEffect(load,[load]);
  if(!data)return <div className="page referral-page" aria-busy={!error}>{error?<div className="ref-error"><p>{error}</p><button type="button" onClick={load}>{t('Retry')}</button></div>:<div className="ref-skeleton"><i/><i/><i/></div>}</div>;

  const toTon=stars=>data.tonUsd?stars*data.starUsd/data.tonUsd:null,share=Math.round(data.share*100);
  const available=toTon(data.available),pending=toTon(data.pending),total=toTon(data.total);
  const link=`https://t.me/${bot}?startapp=ref_${data.code}`,canWithdraw=available!=null&&available>=data.minWithdraw;
  const hasPendingWithdrawal=data.withdrawals.some(w=>w.status==='pending');
  async function copy(){try{await navigator.clipboard.writeText(link);}catch{const input=document.createElement('textarea');input.value=link;document.body.append(input);input.select();document.execCommand('copy');input.remove();}haptic('success');setCopied(true);setTimeout(()=>setCopied(false),1600);}
  function shareLink(){haptic();const text=t('Make your screenshots look great with Mockify');const url=`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`;const app=window.Telegram?.WebApp;if(app?.openTelegramLink)app.openTelegramLink(url);else window.open(url,'_blank','noopener');}
  async function wallet(){
    setBusy('wallet');setNotice('');
    try{const raw=await connectWallet(bot);const saved=await call(telegram,{action:'wallet',address:raw});setData(d=>({...d,wallet:saved.wallet}));haptic('success');return saved.wallet;}
    catch(failure){if(!failure.cancelled){setNotice(t(failure.message||'Could not connect the wallet. Try again.'));haptic('error');}return null;}
    finally{setBusy('');}
  }
  async function unlink(){setBusy('wallet');await disconnectWallet(bot);try{await call(telegram,{action:'wallet',address:null});setData(d=>({...d,wallet:null}));}catch{}setBusy('');setConfirm(false);}
  async function withdraw(){
    if(!canWithdraw){haptic('error');setToast(t('You need at least {min} TON to withdraw').replace('{min}',data.minWithdraw));return;}
    if(!data.wallet){const address=await wallet();if(!address)return;}
    if(!confirm){haptic();setConfirm(true);return;}
    setBusy('withdraw');setNotice('');
    try{const {withdrawal}=await call(telegram,{action:'withdraw'});haptic('success');setConfirm(false);setData(d=>({...d,available:0,withdrawals:[withdrawal,...d.withdrawals]}));}
    catch(failure){haptic('error');setNotice(t(failure.message));setConfirm(false);load();}
    finally{setBusy('');}
  }
  const hint=hasPendingWithdrawal?t('Your withdrawal is on its way'):null;

  return <div className="page referral-page">
    <section className="ref-hero" aria-label={t('Available')+' '+(available==null?'':tonText(available))+' TON'}>
      <span className="ref-hero-glow" aria-hidden="true"/>
      <div className="ref-amount"><TonLogo/><strong>{available==null?'—':tonText(available)}</strong></div>
      {available!=null&&<div className="ref-sub"><span>≈ ${(available*data.tonUsd).toFixed(2)}</span></div>}
      <button type="button" className="ref-withdraw" data-confirm={confirm||undefined} data-short={!canWithdraw||undefined} disabled={hasPendingWithdrawal||!!busy} aria-busy={busy==='withdraw'} onClick={withdraw}>
        {busy==='withdraw'?<span className="ref-spinner" aria-hidden="true"/>:null}
        {confirm?t('Send {amount} TON to {wallet}').replace('{amount}',tonText(available)).replace('{wallet}',data.wallet.slice(0,4)+'…'+data.wallet.slice(-4)):t('Withdraw')}
      </button>
      {confirm?<button type="button" className="ref-cancel" onClick={()=>setConfirm(false)}>{t('Cancel')}</button>:hint&&<p className="ref-hint">{hint}</p>}
      {notice&&<p className="ref-notice" role="alert">{notice}</p>}
    </section>

    <section className="ref-invite">
      <div className="ref-share-pct"><strong>{share}%</strong><span>{t('of every purchase your friends make')}</span></div>
      <div className="ref-link"><Glyph name="link"/><span>{link.replace('https://','')}</span><button type="button" aria-label={t('Copy link')} onClick={copy} data-done={copied||undefined}><Glyph name={copied?'check':'copy'}/></button></div>
      <div className="ref-actions">
        <button type="button" className="ref-share" onClick={shareLink}><Glyph name="share"/>{t('Share link')}</button>
        <button type="button" className="ref-copy" onClick={copy}>{copied?t('Copied'):t('Copy')}</button>
      </div>
    </section>

    <section className="ref-stats" aria-label={t('Your stats')}>
      <div><strong>{data.friendCount}</strong><span>{t('Friends')}</span></div>
      <div><strong><TonLogo className="ton-logo ref-stat-icon"/>{total==null?'—':tonText(total)}</strong><span>{t('Earned')}</span></div>
      <div><strong><span className="ref-stat-lock"><Glyph name="lock"/></span>{pending==null?'—':tonText(pending)}</strong><span>{pending>0&&data.nextUnlock?t('Unlocks {date}').replace('{date}',day(data.nextUnlock,lang)):t('Locked {days} days').replace('{days}',data.holdDays)}</span></div>
    </section>

    <div className="ref-wallet">
      <span className="ref-avatar is-wallet"><Glyph name="wallet"/></span>
      <span className="ref-who"><strong className={data.wallet?'ref-address':undefined} title={data.wallet??undefined}>{data.wallet?data.wallet.slice(0,6)+'…'+data.wallet.slice(-6):t('Earnings go here')}</strong></span>
      <button type="button" className={data.wallet?'ref-wallet-off':'ref-wallet-on'} disabled={busy==='wallet'} onClick={data.wallet?unlink:wallet}>{busy==='wallet'?<span className="ref-spinner" aria-hidden="true"/>:t(data.wallet?'Disconnect':'Connect')}</button>
    </div>

    {data.friends.length?<ul className="ref-list" aria-label={t('Friends')}>{data.friends.map((friend,i)=><li key={i}>
      <span className="ref-avatar" style={{'--hue':(friend.name.charCodeAt(0)*47)%360}}>{friend.name[0]}</span>
      <span className="ref-who"><strong>{friend.name}</strong><small>{friend.purchases?t('{count} purchases').replace('{count}',friend.purchases):t('No purchases yet')}</small></span>
      <span className="ref-earned"><strong>{friend.earned?'+'+tonText(toTon(friend.earned)):'—'}</strong>{friend.pending>0&&<small><Glyph name="lock"/>{tonText(toTon(friend.pending))}</small>}</span>
    </li>)}</ul>:<div className="ref-empty">
      <AnimatedSticker slot="sent" className="ref-duck" fallback={<span className="ref-duck"/>}/>
      <strong>{t('No friends yet')}</strong>
      <span>{t('Share your link — friends who join show up here.')}</span>
    </div>}

    {data.withdrawals.length>0&&<ul className="ref-list" aria-label={t('Withdrawals')}>{data.withdrawals.map(w=><li key={w.id}>
      <span className="ref-avatar is-ton"><TonLogo/></span>
      <span className="ref-who"><strong>{tonText(w.ton)}</strong><small>{day(w.createdAt,lang)} · {w.address.slice(0,4)}…{w.address.slice(-4)}</small></span>
      <span className={'ref-status is-'+w.status}>{t({pending:'Processing',paid:'Sent',rejected:'Declined'}[w.status])}</span>
    </li>)}</ul>}
    {toast&&createPortal(<div className="ref-toast" role="status">{toast}</div>,document.body)}
  </div>;
}
