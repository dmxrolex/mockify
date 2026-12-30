import React from 'react';
import {glyph} from './icons.js';
import * as Lucide from 'lucide';
// One outlined family on a 24px grid: 1.8 strokes, round caps, currentColor only.
// Gesture glyphs share the touch disc so Tap, Hold and Swipe read as one family.
const diamond='M10.6 3.4a2 2 0 0 1 2.8 0l7.2 7.2a2 2 0 0 1 0 2.8l-7.2 7.2a2 2 0 0 1-2.8 0l-7.2-7.2a2 2 0 0 1 0-2.8Z';
const disc=(cx=12,cy=12,r=3.2)=><circle cx={cx} cy={cy} r={r} fill="currentColor" stroke="none"/>;
export function VideoIcon({name}){
  const paths={
    play:glyph(Lucide.Play),
    close:glyph(Lucide.X),
    instant:glyph(Lucide.Zap),
    pause:glyph(Lucide.Pause),
    split:glyph(Lucide.Scissors),
    keyframe:glyph(Lucide.Diamond),
    'add-keyframe':<><path d={diamond}/><path d="M12 9v6m-3-3h6"/></>,
    'remove-keyframe':<><path d={diamond}/><path d="M9 12h6"/></>,
    video:glyph(Lucide.Video),
    overlay:glyph(Lucide.PictureInPicture2),
    image:glyph(Lucide.Image),
    text:glyph(Lucide.Type),
    plus:glyph(Lucide.Plus),
    more:glyph(Lucide.Ellipsis),
    volume:glyph(Lucide.Volume2),
    mute:glyph(Lucide.VolumeX),
    check:glyph(Lucide.Check),
    trash:glyph(Lucide.Trash2),
    left:glyph(Lucide.ChevronLeft),
    'zoom-in':<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.4 15.4 4.6 4.6M10.5 7.8v5.4m-2.7-2.7h5.4"/></>,
    'zoom-out':<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.4 15.4 4.6 4.6M7.8 10.5h5.4"/></>,
    tap:glyph(Lucide.Pointer),
    hold:glyph(Lucide.HandGrab),
    swipe:glyph(Lucide.MoveHorizontal),
    zoom:glyph(Lucide.ZoomIn),
    gestures:glyph(Lucide.Hand),
    music:glyph(Lucide.Music),
    copy:glyph(Lucide.Copy),
    captions:glyph(Lucide.Captions),
    edit:glyph(Lucide.Pencil),
    swap:glyph(Lucide.ArrowLeftRight),
    replace:glyph(Lucide.Replace),
    sparkles:glyph(Lucide.Sparkles),
    'caption-add':glyph(Lucide.MessageSquareText),
  };
  if(name==='previous')name='left';if(name==='next')name='right';
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]??paths.keyframe}</svg>;
}
