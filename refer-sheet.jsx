// Refer & earn banner in Settings: a Gram-blue card where 25% is the biggest thing on it,
// with a large gem as decoration. Opens the Refer & earn page.
import React from 'react';
import {t} from './i18n.js';
import {GramGlyph} from './referral-page.jsx';
import './refer-sheet.css';

export const REFERRAL_SHARE=25;
const haptic=()=>{try{window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('light');}catch{}};

export function ReferBanner({onOpen}){
  return <button type="button" className="refer-banner" aria-label={t('Refer & earn')+'. '+t('{percent}% of what friends spend').replace('{percent}',REFERRAL_SHARE)+', '+t('in Gram')} onClick={()=>{haptic();onOpen?.();}}>
    <GramGlyph className="refer-gem"/>
    <span className="refer-copy" aria-hidden="true">
      <span className="refer-title">{t('Refer & earn')}</span>
      <span className="refer-offer"><strong>{REFERRAL_SHARE}%</strong><span className="refer-unit"><GramGlyph className="refer-unit-gem"/>{t('in Gram')}</span></span>
    </span>
    <svg className="refer-go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
  </button>;
}
