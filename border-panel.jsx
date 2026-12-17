// Borders: the border style and thickness of the selected photo, and its corners: three
// ready-made shapes, or the exact radius with the slider and pixel field.
// Device and frame mockups live in Assets → Mockups.
import React,{useEffect,useState} from 'react';
import {t} from './i18n.js';
import {hapticSelection} from './haptics.js';
import {PanelHeader} from './tune-panel.jsx';
import {borderSwatches} from './asset-library.js';
import {borderChoice} from './page-model.js';
import './border-panel.css';
import {glyph} from './icons.js';
import * as Lucide from 'lucide';
import {EdgesControls} from './editor-controls.jsx';

// Slim by default, like the border new photos get; up to a bold 10.
const DEFAULT_WIDTH=1.5,MAX_WIDTH=10;
// Corner radius as a share of the shortest side, like imageEdges itself.
const cornerPresets=[['sharp','Sharp',0],['curved','Curved',7],['round','Round',20]];
// One corner drawn as a single line: square, gently curved, deeply curved.
const cornerIcons={sharp:'M6 19V6h13',curved:'M6 19v-7a6 6 0 0 1 6-6h7',round:'M6 19A13 13 0 0 1 19 6'};
const plain=[['white','White'],['black','Black'],['glass','Glass'],['aurora','Aurora'],['gold','Gold'],['neon','Neon']];

function Swatch({style}){
  return <span className={'border-face is-'+style} style={{'--border':borderSwatches[style]}}><i/></span>;
}

export default function BorderInspector({settings,source,disabled,onChoose,onDone,update}){
  const current=borderChoice(disabled?null:settings),isPlain=['cream','line',...plain.map(([key])=>key)].includes(current);
  const [width,setWidth]=useState(settings.borderWidth??DEFAULT_WIDTH);
  useEffect(()=>{setWidth(settings.borderWidth??DEFAULT_WIDTH);},[settings.borderWidth,settings.selectedLayerId]);
  // The decorative styles need some width to show; from a slim border they start at 4.
  const fancy=['glass','aurora','gold','neon'];
  const choose=key=>{if(key===current)return;hapticSelection();let next=width;if(fancy.includes(key)&&width<3){next=4;setWidth(4);}onChoose(key,isPlain||plain.some(([k])=>k===key)?next:undefined);};
  const option=(key,label,face)=><button key={key} type="button" className="polished-option border-option" role="radio" aria-checked={current===key} aria-pressed={current===key} onClick={()=>choose(key)}>{face}<small>{t(label)}</small></button>;
  // Phone mockups keep their own screen corners; the corner controls stay in place, disabled.
  const flat=settings.device==='flat',cornersOff=disabled||!flat,edges=Number.isFinite(settings.imageEdges)?settings.imageEdges:4;
  const preset=cornerPresets.find(([, ,value])=>Math.abs(edges-value)<.05)?.[0];
  // Border and Corners share one slot: a segmented control swaps them, so the panel stays short
  // and keeps the same height on either tab.
  const [tab,setTab]=useState('border');
  return <section className="border-panel" aria-label={t('Borders')}>
    <PanelHeader title="Borders" onBack={onDone} onDone={onDone}/>
    <div className="ios-segment border-tabs" role="tablist" aria-label={t('Borders')} style={{'--segment':tab==='corners'?1:0}}>
      {[['border','Border'],['corners','Corners']].map(([key,label])=><button key={key} type="button" role="tab" id={'border-tab-'+key} aria-controls={'border-pane-'+key} aria-selected={tab===key} aria-checked={tab===key} onClick={()=>{if(tab!==key){hapticSelection();setTab(key);}}}>{t(label)}</button>)}
    </div>
    <div className="border-panes">
    <div className="border-pane" id="border-pane-border" role="tabpanel" aria-labelledby="border-tab-border" data-off={tab!=='border'||undefined} inert={tab!=='border'?'':undefined} aria-hidden={tab!=='border'||undefined}>
    <fieldset className="border-choices" disabled={disabled} role="radiogroup" aria-label={t('Borders')}>
      {option('none','None',<span className="border-face is-none"><svg viewBox="0 0 24 24" aria-hidden="true">{glyph(Lucide.Ban)}</svg></span>)}
      {plain.map(([key,label])=>option(key,label,<Swatch style={key}/>))}
    </fieldset>
    {/* Thickness only means something for the plain borders; it stays in place, disabled, otherwise. */}
    <label className="tune-slider border-width" data-disabled={!isPlain||disabled||undefined} style={{'--from':'0%','--to':(width-.5)/(MAX_WIDTH-.5)*100+'%','--tint':'#f5f5f7'}}>
      <span className="tune-slider-label">{t('Thickness')}<output>{width}</output></span>
      <input className="ios-range" type="range" min=".5" max={MAX_WIDTH} step=".5" value={width} disabled={!isPlain||disabled} aria-label={t('Border thickness')}
        onChange={event=>{const value=Number(event.target.value);setWidth(value);onChoose(current,value);}}/>
    </label>
    </div>
    <div className="border-pane" id="border-pane-corners" role="tabpanel" aria-labelledby="border-tab-corners" data-off={tab!=='corners'||undefined} inert={tab!=='corners'?'':undefined} aria-hidden={tab!=='corners'||undefined}>
    <fieldset className="corner-presets" disabled={cornersOff} role="radiogroup" aria-label={t('Corner shape')}>
      {cornerPresets.map(([key,label,value])=><button key={key} type="button" role="radio" className="corner-preset" data-shape={key} aria-checked={!cornersOff&&preset===key} onClick={()=>{if(preset!==key){hapticSelection();update({imageEdges:value});}}}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={cornerIcons[key]}/></svg>{t(label)}</button>)}
    </fieldset>
    <fieldset className="corner-exact" disabled={cornersOff}><EdgesControls settings={settings} update={update} source={source} label="Radius"/></fieldset>
    </div>
    </div>
  </section>;
}
