// Refer & earn: your TON earnings on top, your link with Copy and Share, the friends you
// brought, and withdrawals to your own wallet (TON Connect). One request loads the page.
import React,{useCallback,useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {t} from './i18n.js';
import {connectWallet,disconnectWallet} from './ton-wallet.js';
import AnimatedSticker from './animated-sticker.jsx';
import './referral-page.css';

const haptic=type=>{try{const h=window.Telegram?.WebApp?.HapticFeedback;type==='success'||type==='error'?h?.notificationOccurred?.(type):h?.impactOccurred?.('light');}catch{}};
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

export function TonLogo({className='ton-logo'}){
  return <svg className={className} viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="28" fill="#0098EA"/><path d="M37.6 15.6H18.4c-3.5 0-5.8 3.8-4 6.9l11.8 20.5c.8 1.3 2.7 1.3 3.5 0l11.8-20.5c1.8-3.1-.4-6.9-3.9-6.9Zm-11.3 21.2-2.6-5-6.2-11.1c-.4-.7.1-1.6.9-1.6h7.9v17.7Zm12.2-16.1-6.2 11.1-2.6 5V19.1h7.9c.8 0 1.3.9.9 1.6Z" fill="#fff"/></svg>;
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
  const load=useCallback(()=>{setError('');call(telegram,{action:'overview'}).then(setData).catch(failure=>setError(t(failure.message)));},[telegram]);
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
      <span className="ref-who"><strong>{data.wallet?data.wallet.slice(0,6)+'…'+data.wallet.slice(-6):t('No wallet connected')}</strong><small>{data.wallet?t('Withdrawals go here'):t('Needed to withdraw')}</small></span>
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
