// Refer & earn banner in Settings: 25% is the headline, TON is how it pays. Opens the page.
import React from 'react';
import {t} from './i18n.js';
import {TonLogo} from './referral-page.jsx';
import './refer-sheet.css';

export const REFERRAL_SHARE=25;
const haptic=()=>{try{window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('light');}catch{}};

export function ReferBanner({onOpen}){
  return <button type="button" className="refer-banner" onClick={()=>{haptic();onOpen?.();}}>
    <span className="refer-sparkles" aria-hidden="true">{Array.from({length:5},(_,i)=><i key={i} style={{'--i':i}}/>)}</span>
    <span className="refer-pct" aria-hidden="true">{REFERRAL_SHARE}%</span>
    <span className="refer-copy"><strong>{t('Refer & earn')}</strong><small><TonLogo className="refer-ton"/>{t('Paid in TON')}</small></span>
    <span className="visually-hidden">{t('{percent}% of what friends spend').replace('{percent}',REFERRAL_SHARE)}</span>
    <svg className="refer-go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
  </button>;
}
