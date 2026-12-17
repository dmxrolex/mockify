// Liquid Glass press light. Apple's glass controls light up from within where they are touched;
// here one shared overlay copies the pressed control's box and corner radius and draws a soft
// specular glow at the finger, follows it while held, and fades on release. It adds no DOM to
// React-managed controls and never takes the pointer.
const CONTROLS=[
  '.round-action','.glass-pill','.history-pill button','.dock a','.create-dock button','.text-floating-toolbar button',
  '.magic-pill','.update-pill button','.more-grid button','.add-bubble','.toolstrip button','.sequence-strip button',
  '.tune-chip','.text-add-pill','.exit-actions button',
].join(',');
// Scrolling strips clip their buttons; the light is clipped to the same box.
const CLIPS='.toolstrip,.sequence-strip,.tune-chips';
let press=null;

function end(fade=true){
  const current=press;press=null;if(!current)return;
  removeEventListener('pointermove',move,true);removeEventListener('pointerup',up,true);removeEventListener('pointercancel',up,true);
  const {light}=current;
  if(!fade){light.remove();return;}
  light.classList.add('is-off');
  light.addEventListener('transitionend',()=>light.remove(),{once:true});
  setTimeout(()=>light.remove(),600);
}
function aim(x,y){
  const {light,rect}=press;
  light.style.setProperty('--x',(x-rect.left)+'px');light.style.setProperty('--y',(y-rect.top)+'px');
}
function move(event){
  if(!press||event.pointerId!==press.pointer)return;
  const {rect}=press,slack=18;
  // Sliding off the control cancels the press, as with iOS buttons.
  if(event.clientX<rect.left-slack||event.clientX>rect.right+slack||event.clientY<rect.top-slack||event.clientY>rect.bottom+slack){end();return;}
  aim(event.clientX,event.clientY);
}
function up(event){if(press&&event.pointerId===press.pointer)end();}

function down(event){
  if(event.button>0||!event.isPrimary)return;
  const control=event.target.closest?.(CONTROLS);
  if(!control||control.disabled||control.getAttribute('aria-disabled')==='true')return;
  const rect=control.getBoundingClientRect();if(rect.width<12||rect.height<12)return;
  end(false);
  const light=document.createElement('span');light.className='press-light';light.setAttribute('aria-hidden','true');
  // Modal dialogs and popovers paint in the top layer, above anything in <body>.
  (control.closest('dialog[open],[popover]')||document.body).append(light);
  const style=getComputedStyle(control);
  Object.assign(light.style,{inlineSize:rect.width+'px',blockSize:rect.height+'px',borderRadius:style.borderRadius});
  // A transformed or filtered ancestor becomes the containing block of a fixed element, so the
  // offset is measured instead of assumed.
  const origin=light.getBoundingClientRect();
  light.style.translate=`${rect.left-origin.left}px ${rect.top-origin.top}px`;
  const clip=control.parentElement?.closest(CLIPS)?.getBoundingClientRect();
  if(clip)light.style.clipPath=`inset(${Math.max(0,clip.top-rect.top)}px ${Math.max(0,rect.right-clip.right)}px ${Math.max(0,rect.bottom-clip.bottom)}px ${Math.max(0,clip.left-rect.left)}px)`;
  press={light,rect,pointer:event.pointerId};
  aim(event.clientX,event.clientY);
  addEventListener('pointermove',move,{capture:true,passive:true});
  addEventListener('pointerup',up,{capture:true,passive:true});addEventListener('pointercancel',up,{capture:true,passive:true});
}

export function installPressLight(){
  if(typeof document==='undefined'||installPressLight.done)return;installPressLight.done=true;
  document.addEventListener('pointerdown',down,{capture:true,passive:true});
  // A scroll moves the control away from its light.
  addEventListener('scroll',()=>end(),{capture:true,passive:true});
}
