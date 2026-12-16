import {loadMedia} from './media.js';
// Categories follow Keynote's shape library: pick a group at the top, then tap or drag a tile.
// Mockups dress the selected photo (or add an empty frame to fill); the rest are stickers.
export const assetGroups=[['mockups','Mockups'],['arrows','Marks'],['camera','Camera'],['callouts','Callouts']];
export const assetLibrary=[
  {id:'phone',group:'mockups',name:'iPhone',frame:true,width:1206,height:2622},
  // Empty photo spot in a Look: takes the saved photo's proportions, shows a placeholder until filled.
  {id:'photo',group:'hidden',name:'Photo',frame:true,width:1000,height:1000},
  // A plain border around a photo (Borders tool): colour and thickness live on the pose.
  {id:'border',group:'hidden',name:'Border',frame:true,width:1000,height:1000},
  // Generic tablet and laptop: drawn as vectors, the screen takes the photo's own proportions.
  {id:'tablet',group:'mockups',name:'Tablet',frame:true,width:1000,height:1300},
  {id:'laptop',group:'mockups',name:'Laptop',frame:true,width:1400,height:900},
  {id:'browser',group:'mockups',name:'Browser',frame:true,width:1200,height:860},
  {id:'glass',group:'mockups',name:'Glass card',frame:true,width:900,height:650},
  {id:'box',group:'mockups',name:'Rounded box',frame:true,width:800,height:800},
  {id:'polaroid',group:'mockups',name:'Instant photo',frame:true,width:880,height:1060},
  {id:'film',group:'mockups',name:'Film strip',frame:true,width:1200,height:820},
  // Camera overlays: transparent stickers that sit over a screenshot or photo.
  {id:'recording',group:'camera',name:'Recording',width:900,height:1600,view:'0 0 90 160'},
  {id:'viewfinder',group:'camera',name:'Corners',width:1000,height:1000},
  {id:'rec',group:'camera',name:'REC badge',width:720,height:240,view:'0 0 90 30'},
  {id:'live',group:'camera',name:'LIVE badge',width:720,height:280,view:'0 0 72 28'},
  {id:'focus',group:'camera',name:'Focus box',width:700,height:700},
  {id:'player',group:'camera',name:'Video bar',width:1400,height:240,view:'0 0 210 36'},
  {id:'play',group:'camera',name:'Play button',width:600,height:600},
  {id:'tap',group:'camera',name:'Tap',width:600,height:600},
  {id:'swipe',group:'camera',name:'Swipe',width:1000,height:400,view:'0 0 150 60'},
  {id:'arrow',group:'arrows',name:'Arrow',width:900,height:320},
  {id:'curve',group:'arrows',name:'Curved arrow',width:700,height:600},
  {id:'loop',group:'arrows',name:'Loop arrow',width:840,height:720,view:'0 0 140 120'},
  {id:'bend',group:'arrows',name:'Bent arrow',width:720,height:600,view:'0 0 120 100'},
  {id:'double',group:'arrows',name:'Double arrow',width:900,height:320,view:'0 0 180 64'},
  {id:'circle',group:'arrows',name:'Circle outline',width:700,height:700},
  {id:'scribble',group:'arrows',name:'Scribble',width:900,height:600,view:'0 0 150 100'},
  {id:'underline',group:'arrows',name:'Underline',width:900,height:200,view:'0 0 180 40'},
  {id:'highlight',group:'arrows',name:'Highlighter',width:900,height:240,view:'0 0 180 48'},
  {id:'sparkle',group:'arrows',name:'Sparkle',width:600,height:600},
  {id:'burst',group:'arrows',name:'Starburst',width:700,height:700},
  {id:'bubble',group:'callouts',name:'Speech bubble',width:910,height:700,view:'0 0 130 100'},
  {id:'notification',group:'callouts',name:'Notification',width:1000,height:300,view:'0 0 200 60'},
  {id:'rating',group:'callouts',name:'Five stars',width:1000,height:200,view:'0 0 250 50'},
  {id:'check',group:'callouts',name:'Checkmark',width:600,height:600},
  {id:'heart',group:'callouts',name:'Heart',width:600,height:600},
  {id:'cursor',group:'callouts',name:'Cursor',width:500,height:600,view:'0 0 100 120'},
  {id:'newbadge',group:'callouts',name:'New badge',width:640,height:280,view:'0 0 64 28'},
  {id:'likes',group:'callouts',name:'Likes',width:720,height:400,view:'0 0 90 50'},
  {id:'swirl',group:'arrows',name:'Swirl arrow',width:900,height:600,view:'0 0 150 100'},
  {id:'brackets',group:'arrows',name:'Focus brackets',width:900,height:500,view:'0 0 180 100'},
  {id:'cross',group:'arrows',name:'Cross',width:600,height:600},
  {id:'toast',group:'callouts',name:'Toast',width:1000,height:240,view:'0 0 200 48'},
  {id:'message',group:'callouts',name:'Message',width:1000,height:360,view:'0 0 200 72'},
  {id:'tag',group:'callouts',name:'Tag',width:800,height:320,view:'0 0 100 40'},
  {id:'verified',group:'callouts',name:'Verified',width:600,height:600},
  {id:'download',group:'callouts',name:'Download button',width:1000,height:280,view:'0 0 180 50'},
  {id:'finger',group:'callouts',name:'Finger tap',width:600,height:720,view:'0 0 100 120'},
  {id:'timer',group:'camera',name:'Timer',width:720,height:280,view:'0 0 90 35'},
];
const star=(cx,cy,r)=>Array.from({length:10},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5,d=i%2?r*.45:r;return (cx+Math.cos(a)*d).toFixed(2)+','+(cy+Math.sin(a)*d).toFixed(2);}).join(' ');
const burst=Array.from({length:32},(_,i)=>{const a=-Math.PI/2+i*Math.PI/16,d=i%2?38:47;return (50+Math.cos(a)*d).toFixed(2)+','+(50+Math.sin(a)*d).toFixed(2);}).join(' ');
const line='fill="none" stroke="#f7f7fa" stroke-linecap="round" stroke-linejoin="round"';
export const assetFor=kind=>assetLibrary.find(asset=>asset.id===kind);
export const isAssetFrame=pose=>!!assetFor(pose?.assetKind)?.frame;
export const assetShape=(pose,media)=>{const asset=assetFor(pose.assetKind);if(asset?.frame&&pose.frameAspect>0)return {width:Math.round(1000*pose.frameAspect),height:1000};return asset?.frame?{width:asset.width,height:asset.height}:media;};
export function assetSVG(kind,preview=false){
  const asset=assetFor(kind);if(!asset)throw Error('Unknown asset');
  const shapes={
    phone:preview?'<rect x="20" y="5" width="60" height="90" rx="13" fill="#151518" stroke="#c5c8cc" stroke-width="2"/><rect x="24" y="10" width="52" height="80" rx="10" fill="url(#screen)"/><rect x="40" y="13" width="20" height="5" rx="2.5" fill="#050506"/>':'<rect width="100" height="100" fill="url(#screen)"/><path d="M40 48h20m-10-4v8" stroke="#ffffff99" stroke-width="1"/>',
    glass:'<rect x="7" y="18" width="86" height="64" rx="12" fill="url(#glass)" stroke="#cfe3f4" stroke-opacity=".7" stroke-width="1.3"/><path d="m20 69 22-24 17 17 11-12 14 18" fill="none" stroke="#dae6f0" stroke-width="2" opacity=".7"/><circle cx="66" cy="35" r="5" fill="#dae6f0" opacity=".7"/>',
    box:'<rect x="13" y="13" width="74" height="74" rx="15" fill="#30343c" stroke="#b5bdc9" stroke-width="2"/><path d="m25 69 18-20 15 16 11-10 9 14" fill="none" stroke="#b5bdc9" stroke-width="2"/><circle cx="64" cy="35" r="5" fill="#b5bdc9"/>',
    arrow:'<path d="M10 50h77m-22-22 22 22-22 22" fill="none" stroke="#f7f7fa" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
    curve:'<path d="M17 83c-8-39 24-61 65-48M64 15l20 21-22 15" fill="none" stroke="#f7f7fa" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
    circle:'<circle cx="50" cy="50" r="37" fill="none" stroke="#f7f7fa" stroke-width="5"/>',
    browser:'<rect x="6" y="14" width="88" height="72" rx="8" fill="#1f2024" stroke="#5b5d64" stroke-width="1.2"/><path d="M6 27h88" stroke="#3a3b40" stroke-width="1"/><circle cx="14" cy="20.5" r="2.2" fill="#ff5f57"/><circle cx="21" cy="20.5" r="2.2" fill="#febc2e"/><circle cx="28" cy="20.5" r="2.2" fill="#28c840"/><rect x="36" y="17.5" width="46" height="6" rx="3" fill="#33343a"/><rect x="10" y="31" width="80" height="51" rx="3" fill="url(#screen)"/>',
    tablet:'<rect x="18" y="6" width="64" height="88" rx="8" fill="#141416" stroke="#5b5d64" stroke-width="1.4"/><rect x="22" y="10" width="56" height="80" rx="4" fill="url(#screen)"/><circle cx="50" cy="8" r=".9" fill="#3a3b40"/>',
    laptop:'<path d="M14 22a4 4 0 0 1 4-4h64a4 4 0 0 1 4 4v50H14Z" fill="#141416" stroke="#5b5d64" stroke-width="1.2"/><rect x="17" y="21" width="66" height="48" rx="1.5" fill="url(#screen)"/><path d="M4 72h92l-3 6a4 4 0 0 1-3.5 2h-79A4 4 0 0 1 7 78Z" fill="#b9bbc1"/><path d="M42 72h16l-1 2h-14Z" fill="#8e9096"/>',
    loop:`<path d="M12 98C26 66 62 44 80 62c14 15-6 34-20 22-14-13 8-50 58-52" ${line} stroke-width="7"/><path d="m104 18 16 14-16 15" ${line} stroke-width="7"/>`,
    bend:`<path d="M18 14v44a16 16 0 0 0 16 16h66" ${line} stroke-width="7"/><path d="m86 56 18 18-18 18" ${line} stroke-width="7"/>`,
    double:`<path d="M14 32h152M38 10 14 32l24 22M142 10l24 22-24 22" ${line} stroke-width="7"/>`,
    scribble:`<path d="M126 30C110 9 40 7 18 35 2 57 29 89 81 88c49-1 69-29 47-53C116 21 89 14 60 18" ${line} stroke-width="4.5"/>`,
    underline:`<path d="M8 24c44-11 104-12 164-3" ${line} stroke-width="8"/><path d="M34 33c40-6 88-6 124-2" ${line} stroke-width="3.5" opacity=".75"/>`,
    highlight:'<path d="M6 14Q90 4 174 11l-2 27Q90 46 8 37Z" fill="#ffd60a" fill-opacity=".55"/>',
    sparkle:'<path d="M46 10c4 30 14 40 44 44-30 4-40 14-44 44-4-30-14-40-44-44 30-4 40-14 44-44Z" fill="#f7f7fa"/><path d="M82 8c1.6 7.5 3.8 9.7 11 11-7.2 1.3-9.4 3.5-11 11-1.6-7.5-3.8-9.7-11-11 7.2-1.3 9.4-3.5 11-11Z" fill="#f7f7fa" opacity=".8"/>',
    burst:`<polygon points="${burst}" fill="#ffcc00"/><circle cx="50" cy="50" r="29" fill="none" stroke="#fff6c7" stroke-width="2" opacity=".8"/>`,
    bubble:'<path d="M20 8h90a14 14 0 0 1 14 14v40a14 14 0 0 1-14 14H54L31 94l4-18H20A14 14 0 0 1 6 62V22A14 14 0 0 1 20 8Z" fill="#f7f7fa"/>',
    notification:'<rect x="3" y="3" width="194" height="54" rx="15" fill="#f2f2f5" fill-opacity=".92"/><rect x="12" y="13" width="34" height="34" rx="8" fill="url(#app)"/><rect x="56" y="17" width="72" height="8" rx="4" fill="#1c1c1e"/><rect x="56" y="33" width="118" height="7" rx="3.5" fill="#8e8e93"/><rect x="160" y="16" width="26" height="6" rx="3" fill="#aeaeb2"/>',
    rating:[0,1,2,3,4].map(i=>`<polygon points="${star(25+i*50,26,22)}" fill="#ffcc00"/>`).join(''),
    check:'<circle cx="50" cy="50" r="44" fill="#30d158"/><path d="m29 51 14 14 29-31" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="9"/>',
    heart:'<path d="M50 86C20 64 8 46 14 30c6-16 28-18 36-2 8-16 30-14 36 2 6 16-6 34-36 56Z" fill="#ff375f"/>',
    photo:'<rect x="8" y="8" width="84" height="84" rx="14" fill="#ffffff22" stroke="#ffffff88" stroke-width="2" stroke-dasharray="6 5"/><path d="M50 36v28M36 50h28" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
    polaroid:'<rect x="12" y="6" width="76" height="88" rx="3" fill="#f6f4ef"/><rect x="18" y="12" width="64" height="62" fill="#c9cdd4"/><path d="m24 66 16-18 12 12 9-8 15 14" fill="none" stroke="#8d939c" stroke-width="2"/><circle cx="66" cy="27" r="5" fill="#8d939c"/>',
    film:'<rect x="4" y="18" width="92" height="64" rx="3" fill="#121214"/>'+[0,1,2,3,4,5,6,7].map(i=>`<rect x="${8+i*11.2}" y="21.5" width="6" height="4.5" rx="1" fill="#f2f2f2" opacity=".85"/><rect x="${8+i*11.2}" y="74" width="6" height="4.5" rx="1" fill="#f2f2f2" opacity=".85"/>`).join('')+'<rect x="10" y="30" width="80" height="40" rx="1.5" fill="#3a3f48"/><path d="m18 64 16-16 11 11 8-7 13 12" fill="none" stroke="#9aa3ae" stroke-width="2"/>',
    recording:`<path d="M5 19V8a3 3 0 0 1 3-3h11M71 5h11a3 3 0 0 1 3 3v11M85 141v11a3 3 0 0 1-3 3H71M19 155H8a3 3 0 0 1-3-3v-11" ${line} stroke-width="1.6"/><circle cx="14" cy="15" r="2.6" fill="#ff3b30"/><text x="19.5" y="17.9" fill="#f7f7fa" font-size="8" font-weight="700" letter-spacing=".4" font-family="-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif">REC</text><text x="76" y="17.9" text-anchor="end" fill="#f7f7fa" font-size="7.5" font-weight="600" font-family="-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif">00:12</text><path d="M45 75v10M40 80h10" ${line} stroke-width="1.2" opacity=".85"/><text x="14" y="148" fill="#f7f7fa" font-size="6.8" font-weight="600" opacity=".9" font-family="-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif">4K · 60</text><rect x="62" y="141.5" width="14" height="7.5" rx="2" fill="none" stroke="#f7f7fa" stroke-width="1"/><rect x="63.8" y="143.3" width="8.6" height="3.9" rx="1" fill="#f7f7fa"/><rect x="76.4" y="143.8" width="1.3" height="2.9" rx=".6" fill="#f7f7fa"/>`,
    viewfinder:`<path d="M8 28V14a6 6 0 0 1 6-6h14M72 8h14a6 6 0 0 1 6 6v14M92 72v14a6 6 0 0 1-6 6H72M28 92H14a6 6 0 0 1-6-6V72" ${line} stroke-width="3.5"/>`,
    rec:`<rect x="1" y="1" width="88" height="28" rx="14" fill="#000" fill-opacity=".55"/><circle cx="16" cy="15" r="5.5" fill="#ff3b30"/><text x="27" y="19.6" fill="#fff" font-size="13" font-weight="700" letter-spacing=".8" font-family="-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif">REC</text><text x="80" y="19.6" text-anchor="end" fill="#fff" fill-opacity=".8" font-size="10" font-weight="600" font-family="-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif">0:12</text>`,
    live:`<rect x="1" y="1" width="70" height="26" rx="7" fill="#ff3b30"/><circle cx="14" cy="14" r="3.6" fill="#fff"/><text x="22" y="18.6" fill="#fff" font-size="13" font-weight="800" letter-spacing=".9" font-family="-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif">LIVE</text>`,
    focus:'<path d="M14 14h72v72H14Z" fill="none" stroke="#ffd60a" stroke-width="2.5"/><path d="M50 14v7M50 79v7M14 50h7M79 50h7" stroke="#ffd60a" stroke-width="2.5" stroke-linecap="round"/>',
    player:`<rect x="1" y="1" width="208" height="34" rx="17" fill="#000" fill-opacity=".5"/><path d="M14 11v14l11-7Z" fill="#fff"/><rect x="34" y="16.5" width="128" height="3" rx="1.5" fill="#fff" fill-opacity=".35"/><rect x="34" y="16.5" width="52" height="3" rx="1.5" fill="#fff"/><circle cx="86" cy="18" r="5" fill="#fff"/><text x="198" y="21.6" text-anchor="end" fill="#fff" font-size="10" font-weight="600" font-family="-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif">0:24</text>`,
    play:'<circle cx="50" cy="50" r="40" fill="#000" fill-opacity=".4" stroke="#fff" stroke-opacity=".85" stroke-width="2.5"/><path d="M41 32v36l29-18Z" fill="#fff"/>',
    tap:'<circle cx="50" cy="50" r="42" fill="#fff" fill-opacity=".1" stroke="#fff" stroke-opacity=".35" stroke-width="2"/><circle cx="50" cy="50" r="28" fill="#fff" fill-opacity=".18" stroke="#fff" stroke-opacity=".6" stroke-width="2"/><circle cx="50" cy="50" r="15" fill="#fff" fill-opacity=".9"/>',
    swipe:'<defs><linearGradient id="trail" x2="1"><stop stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".75"/></linearGradient></defs><rect x="8" y="22" width="112" height="16" rx="8" fill="url(#trail)"/><circle cx="118" cy="30" r="14" fill="#fff" fill-opacity=".92"/><circle cx="118" cy="30" r="21" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="2"/>',
    newbadge:`<rect x="1" y="1" width="62" height="26" rx="13" fill="#0a84ff"/><text x="32" y="18.6" text-anchor="middle" fill="#fff" font-size="13" font-weight="800" letter-spacing=".8" font-family="-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif">NEW</text>`,
    likes:`<path d="M10 2h70a8 8 0 0 1 8 8v22a8 8 0 0 1-8 8H50l-5 7-5-7H10a8 8 0 0 1-8-8V10a8 8 0 0 1 8-8Z" fill="#ff375f"/><path d="M27 33c-8-6-11-10-9.5-14 1.5-3.6 6.5-4 9.5-.6 3-3.4 8-3 9.5.6 1.5 4-1.5 8-9.5 14Z" fill="#fff"/><text x="44" y="27.2" fill="#fff" font-size="15" font-weight="700" font-family="-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif">128</text>`,
    cursor:'<path d="M20 8v86l22-20 16 36 14-6-16-35h30Z" fill="#111" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>',
    swirl:`<path d="M10 86C30 40 70 20 96 38c18 12 6 34-12 26-16-7-6-36 24-42 14-3 22 1 30 6" ${line} stroke-width="6"/><path d="m124 10 16 18-22 8" ${line} stroke-width="6"/>`,
    brackets:`<path d="M24 8H10v84h14M156 8h14v84h-14" ${line} stroke-width="7"/>`,
    cross:'<path d="M20 20 80 80M80 20 20 80" fill="none" stroke="#ff3b30" stroke-width="12" stroke-linecap="round"/>',
    toast:`<rect x="1" y="1" width="198" height="46" rx="23" fill="#1c1c1e" fill-opacity=".92"/><circle cx="24" cy="24" r="11" fill="#30d158"/><path d="m18.5 24.5 3.8 3.8 7.2-8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><text x="44" y="29.5" fill="#fff" font-size="15" font-weight="600" font-family="-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif">Saved to Photos</text>`,
    message:`<path d="M16 6h168a12 12 0 0 1 12 12v30a12 12 0 0 1-12 12H40L26 70l2-10H16A12 12 0 0 1 4 48V18A12 12 0 0 1 16 6Z" fill="#2b5278"/><text x="18" y="30" fill="#fff" font-size="13.5" font-weight="500" font-family="-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif">This looks amazing! 🔥</text><text x="150" y="51" fill="#ffffffa0" font-size="9" font-family="-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif">12:30 ✓✓</text>`,
    tag:`<path d="M4 6h66l26 14-26 14H4a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Z" fill="#ffcc00"/><circle cx="78" cy="20" r="3.5" fill="#1c1c1e"/><text x="36" y="26" text-anchor="middle" fill="#1c1c1e" font-size="16" font-weight="800" letter-spacing=".5" font-family="-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif">SALE</text>`,
    verified:'<path d="M50 6l11 8 13-2 5 12 12 5-2 13 8 11-8 11 2 13-12 5-5 12-13-2-11 8-11-8-13 2-5-12-12-5 2-13-8-11 8-11-2-13 12-5 5-12 13 2Z" fill="#2aa4f4"/><path d="m33 51 11 11 23-25" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
    download:`<rect x="1" y="1" width="178" height="48" rx="24" fill="#0a84ff"/><path d="M34 14v16m0 0-7-7m7 7 7-7M25 36h18" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><text x="104" y="31.5" text-anchor="middle" fill="#fff" font-size="17" font-weight="700" font-family="-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif">Download</text>`,
    finger:'<circle cx="46" cy="22" r="17" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3"/><path d="M40 22a6 6 0 0 1 12 0v34l14-4a8 8 0 0 1 10 6l2 22c1 14-8 30-26 30H44c-10 0-16-6-20-14L14 76a7 7 0 0 1 11-8l15 14Z" fill="#fff" stroke="#1c1c1e" stroke-width="4" stroke-linejoin="round"/>',
    timer:`<rect x="1" y="1" width="88" height="33" rx="16.5" fill="#000" fill-opacity=".55"/><circle cx="18" cy="17.5" r="8" fill="none" stroke="#ffcc00" stroke-width="2.4"/><path d="M18 13v5l3 2" fill="none" stroke="#ffcc00" stroke-width="2.2" stroke-linecap="round"/><text x="34" y="22.5" fill="#fff" font-size="14" font-weight="700" font-family="-apple-system,'SF Pro Text','Helvetica Neue',Arial,sans-serif">00:05</text>`,
  };
  const view=asset.view??'0 0 100 100';
  // Shapes with their own viewBox keep their proportions; the legacy 100×100 ones stretch to fit.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${preview?100:asset.width}" height="${preview?100:asset.height}" viewBox="${view}" preserveAspectRatio="${asset.view&&preview?'xMidYMid meet':'none'}"><defs><linearGradient id="app" x2="1" y2="1"><stop stop-color="#5ac8fa"/><stop offset="1" stop-color="#0a84ff"/></linearGradient><linearGradient id="screen" x2="1" y2="1"><stop stop-color="#7e91c8"/><stop offset="1" stop-color="#b6abd0"/></linearGradient><linearGradient id="glass" x2="1" y2="1"><stop stop-color="#cde6ff" stop-opacity=".3"/><stop offset="1" stop-color="#7c93bd" stop-opacity=".08"/></linearGradient></defs>${shapes[kind]}</svg>`;
}
export const assetPreview=kind=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(assetSVG(kind,true));
export function loadAsset(kind){return loadMedia({kind:'image',name:assetFor(kind).name+'.svg',blob:new Blob([assetSVG(kind)],{type:'image/svg+xml'})});}

// These shapes stay vector paths at every preview/export size. Image content is
// clipped into a fixed frame, so fitting never changes the object's geometry.
export function drawAssetFrame(ctx,pose,media,width,height){
  if(pose.assetKind==='browser')return drawBrowserFrame(ctx,pose,media,width,height);
  if(pose.assetKind==='tablet')return drawTabletFrame(ctx,pose,media,width,height);
  if(pose.assetKind==='laptop')return drawLaptopFrame(ctx,pose,media,width,height);
  if(pose.assetKind==='photo')return drawPhotoSpot(ctx,pose,media,width,height);
  if(pose.assetKind==='border')return drawBorder(ctx,pose,media,width,height);
  if(pose.assetKind==='polaroid')return drawInstantFrame(ctx,pose,media,width,height);
  if(pose.assetKind==='film')return drawFilmFrame(ctx,pose,media,width,height);
  const glass=pose.assetKind==='glass',pad=glass?width*.035:width*.025,radius=Math.min(width,height)*(glass?.075:.1);
  ctx.save();ctx.beginPath();ctx.roundRect(0,0,width,height,radius);ctx.clip();
  const fill=ctx.createLinearGradient(0,0,width,height);fill.addColorStop(0,glass?'rgba(212,233,255,.28)':'#434750');fill.addColorStop(1,glass?'rgba(92,116,157,.1)':'#181b21');ctx.fillStyle=fill;ctx.fillRect(0,0,width,height);
  ctx.save();ctx.beginPath();ctx.roundRect(pad,pad,width-pad*2,height-pad*2,Math.max(0,radius-pad));ctx.clip();
  if(!pose.assetEmpty&&media?.element)coverPhoto(ctx,pose,media,pad,pad,width-pad*2,height-pad*2);
  else {ctx.strokeStyle=glass?'#d5e2ef99':'#c1c8d080';ctx.lineWidth=width*.007;ctx.lineCap='round';ctx.lineJoin='round';const x=width*.35,y=height*.32,w=width*.3,h=height*.36;ctx.beginPath();ctx.roundRect(x,y,w,h,width*.025);ctx.stroke();ctx.beginPath();ctx.moveTo(x,y+h*.8);ctx.lineTo(x+w*.38,y+h*.4);ctx.lineTo(x+w*.65,y+h*.7);ctx.lineTo(x+w*.8,y+h*.55);ctx.lineTo(x+w,y+h*.78);ctx.stroke();}
  ctx.restore();ctx.beginPath();ctx.roundRect(width*.0015,height*.0015,width*.997,height*.997,radius);ctx.strokeStyle=glass?'#e9f5ff80':'#c4ccd040';ctx.lineWidth=Math.max(1,width*.003);ctx.stroke();ctx.restore();
}

// A neutral desktop window: title bar with traffic lights and an address pill, content below.
function drawBrowserFrame(ctx,pose,media,width,height){
  const radius=Math.min(width,height)*.045,bar=Math.max(height*.085,width*.05),dot=bar*.16;
  ctx.save();ctx.beginPath();ctx.roundRect(0,0,width,height,radius);ctx.clip();
  ctx.fillStyle='#1f2024';ctx.fillRect(0,0,width,height);
  ctx.fillStyle='#2a2b30';ctx.fillRect(0,0,width,bar);
  ['#ff5f57','#febc2e','#28c840'].forEach((colour,i)=>{ctx.fillStyle=colour;ctx.beginPath();ctx.arc(bar*.55+i*dot*3.1,bar/2,dot,0,Math.PI*2);ctx.fill();});
  ctx.fillStyle='#3a3b41';ctx.beginPath();ctx.roundRect(width*.3,bar*.27,width*.4,bar*.46,bar*.23);ctx.fill();
  const top=bar,inner=height-bar;
  ctx.save();ctx.beginPath();ctx.rect(0,top,width,inner);ctx.clip();
  if(!pose.assetEmpty&&media?.element){const scale=Math.max(width/media.width,inner/media.height),w=media.width*scale,h=media.height*scale;ctx.drawImage(media.element,(width-w)/2,top+(inner-h)/2,w,h);}
  else {const fill=ctx.createLinearGradient(0,top,width,height);fill.addColorStop(0,'#2b2e36');fill.addColorStop(1,'#1a1c22');ctx.fillStyle=fill;ctx.fillRect(0,top,width,inner);
    ctx.strokeStyle='#c1c8d080';ctx.lineWidth=width*.006;ctx.lineCap='round';ctx.lineJoin='round';const x=width*.4,y=top+inner*.33,w=width*.2,h=inner*.34;ctx.beginPath();ctx.roundRect(x,y,w,h,width*.02);ctx.moveTo(x+w*.12,y+h*.82);ctx.lineTo(x+w*.42,y+h*.45);ctx.lineTo(x+w*.62,y+h*.68);ctx.lineTo(x+w*.75,y+h*.55);ctx.lineTo(x+w*.9,y+h*.82);ctx.stroke();}
  ctx.restore();
  ctx.beginPath();ctx.roundRect(width*.0015,height*.0015,width*.997,height*.997,radius);ctx.strokeStyle='#ffffff26';ctx.lineWidth=Math.max(1,width*.003);ctx.stroke();ctx.restore();
}

// A Look's photo spot: the photo fills it edge to edge once added; until then a soft dashed card.
function drawPhotoSpot(ctx,pose,media,width,height){
  const radius=Math.min(width,height)*Math.max(0,Math.min(50,pose.imageEdges??4))/100;
  ctx.save();ctx.beginPath();ctx.roundRect(0,0,width,height,radius);ctx.clip();
  if(!pose.assetEmpty&&media?.element){const scale=Math.max(width/media.width,height/media.height),w=media.width*scale,h=media.height*scale;ctx.drawImage(media.element,(width-w)/2,(height-h)/2,w,h);ctx.restore();return;}
  ctx.fillStyle='rgba(255,255,255,.14)';ctx.fillRect(0,0,width,height);ctx.restore();
  ctx.save();ctx.setLineDash([width*.02,width*.016]);ctx.lineWidth=Math.max(2,width*.006);ctx.strokeStyle='rgba(255,255,255,.6)';ctx.beginPath();ctx.roundRect(ctx.lineWidth,ctx.lineWidth,width-ctx.lineWidth*2,height-ctx.lineWidth*2,radius);ctx.stroke();ctx.restore();
}


// Shared: cover `media` into a rectangle, or draw a quiet image placeholder there.
function fillSpot(ctx,pose,media,x,y,w,h,{empty='#2b2e36',ink='#c1c8d080'}={}){
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  if(!pose.assetEmpty&&media?.element){const scale=Math.max(w/media.width,h/media.height),dw=media.width*scale,dh=media.height*scale;ctx.drawImage(media.element,x+(w-dw)/2,y+(h-dh)/2,dw,dh);}
  else {ctx.fillStyle=empty;ctx.fillRect(x,y,w,h);ctx.strokeStyle=ink;ctx.lineWidth=Math.max(2,w*.008);ctx.lineCap='round';ctx.lineJoin='round';const iw=w*.3,ih=h*.3,ix=x+(w-iw)/2,iy=y+(h-ih)/2;ctx.beginPath();ctx.roundRect(ix,iy,iw,ih,iw*.08);ctx.moveTo(ix+iw*.12,iy+ih*.82);ctx.lineTo(ix+iw*.42,iy+ih*.45);ctx.lineTo(ix+iw*.62,iy+ih*.68);ctx.lineTo(ix+iw*.75,iy+ih*.55);ctx.lineTo(ix+iw*.9,iy+ih*.82);ctx.stroke();}
  ctx.restore();
}

// An instant photo: warm white card, even borders and a deeper bottom edge.
function drawInstantFrame(ctx,pose,media,width,height){
  const side=width*.06,bottom=Math.max(side*2.6,height*.17),radius=width*.012;
  ctx.save();ctx.beginPath();ctx.roundRect(0,0,width,height,radius);ctx.clip();
  const paper=ctx.createLinearGradient(0,0,0,height);paper.addColorStop(0,'#fbfaf6');paper.addColorStop(1,'#efece5');ctx.fillStyle=paper;ctx.fillRect(0,0,width,height);
  fillSpot(ctx,pose,media,side,side,width-side*2,height-side-bottom,{empty:'#cfd3d9',ink:'#8d939cb0'});
  ctx.strokeStyle='#00000014';ctx.lineWidth=Math.max(1,width*.002);ctx.strokeRect(side,side,width-side*2,height-side-bottom);
  ctx.restore();
}

// A strip of 35mm film: black base with sprocket holes along both edges.
function drawFilmFrame(ctx,pose,media,width,height){
  const band=height*.14,radius=Math.min(width,height)*.02;
  ctx.save();ctx.beginPath();ctx.roundRect(0,0,width,height,radius);ctx.clip();
  ctx.fillStyle='#111113';ctx.fillRect(0,0,width,height);
  const holeW=band*.42,holeH=band*.36,gap=holeW*1.25,count=Math.floor((width-gap)/(holeW+gap)),start=(width-(count*(holeW+gap)-gap))/2;
  ctx.fillStyle='#ecebe6';
  for(let i=0;i<count;i++){const x=start+i*(holeW+gap);ctx.beginPath();ctx.roundRect(x,(band-holeH)/2,holeW,holeH,holeW*.18);ctx.roundRect(x,height-band+(band-holeH)/2,holeW,holeH,holeW*.18);ctx.fill();}
  const inset=width*.03;fillSpot(ctx,pose,media,inset,band,width-inset*2,height-band*2);
  ctx.restore();
}

// Borders tool: plain colours and frames, sized so the photo inside keeps its proportions.
export const borderColours={white:'#ffffff',black:'#0b0b0c',cream:'#f3ead7'};
// How each border style looks on its round swatch in the Borders panel.
export const borderSwatches={white:'#ffffff',black:'#0b0b0c',glass:'linear-gradient(135deg,#ffffff8c,#ffffff26 55%,#ffffff5c)',aurora:'linear-gradient(135deg,#ff7ac6,#a77bff 35%,#5cc8ff 70%,#7cf5d1)',gold:'linear-gradient(135deg,#9a6614,#f7d98a 25%,#c38d2c 48%,#fff0c2 65%,#b07a22 85%,#e9c46a)',neon:'#0c0b14'};
export const frameKinds=['tablet','laptop','browser','polaroid','film','glass','box'];
// The photo's area inside a frame of width × height (mirrors the drawing code below).
export function innerBox(kind,pose,width,height){
  if(kind==='border'&&pose.borderStyle!=='line'){const p=Math.max(0,pose.borderWidth??1.5)/100,pad=p*Math.min(width,height)/(1+2*p);return {x:pad,y:pad,width:width-pad*2,height:height-pad*2};}
  if(kind==='glass'||kind==='box'){const pad=width*(kind==='glass'?.035:.025);return {x:pad,y:pad,width:width-pad*2,height:height-pad*2};}
  if(kind==='tablet'){const b=Math.min(width,height)*.045;return {x:b,y:b,width:width-b*2,height:height-b*2};}
  if(kind==='laptop'){const l=laptopParts(width,height);return l.screen;}
  if(kind==='browser'){const bar=Math.max(height*.085,width*.05);return {x:0,y:bar,width,height:height-bar};}
  if(kind==='polaroid'){const side=width*.06,bottom=Math.max(side*2.6,height*.17);return {x:side,y:side,width:width-side*2,height:height-side-bottom};}
  if(kind==='film'){const band=height*.14,inset=width*.03;return {x:inset,y:band,width:width-inset*2,height:height-band*2};}
  return {x:0,y:0,width,height};
}
// The frame proportions whose inner area matches a photo of aspect `aspect`.
export function frameAspectFor(kind,aspect,pose={}){
  let low=.15,high=8;
  for(let i=0;i<40;i++){const mid=(low+high)/2,box=innerBox(kind,pose,mid*1000,1000);if(box.width/box.height<aspect)low=mid;else high=mid;}
  return (low+high)/2;
}
// A plain border: solid colour around the photo, or a thin line drawn just inside its edge.
function drawBorder(ctx,pose,media,width,height){
  const outer=Math.min(width,height)*Math.max(0,Math.min(50,pose.imageEdges??4))/100;
  if(pose.borderStyle==='line'){
    fillRound(ctx,pose,media,0,0,width,height,outer);
    const line=Math.max(2,Math.min(width,height)*Math.max(.3,(pose.borderWidth??1.5)/4)/100),inset=Math.min(width,height)*.035+line/2;
    ctx.save();ctx.strokeStyle='#ffffffe6';ctx.lineWidth=line;ctx.beginPath();ctx.roundRect(inset,inset,width-inset*2,height-inset*2,Math.max(0,outer-inset));ctx.stroke();ctx.restore();return;
  }
  const style=pose.borderStyle,box=innerBox('border',pose,width,height),pad=box.x,inner=Math.max(0,outer-pad*.6);
  paintBorderFill(ctx,style,width,height,outer,pad);
  fillRound(ctx,pose,media,box.x,box.y,box.width,box.height,inner);
  paintBorderFinish(ctx,style,box,inner,width,height,outer,pad);
}
// The band around the photo. Glass lets the backdrop show through, with a light edge; Aurora
// and Gold are gradients; Neon is a dark band whose glowing line is added after the photo.
function paintBorderFill(ctx,style,width,height,outer,pad){
  ctx.save();
  if(style==='glass'){
    ctx.fillStyle='rgba(255,255,255,.2)';ctx.fillRect(0,0,width,height);
    const sheen=ctx.createLinearGradient(0,0,width,height);sheen.addColorStop(0,'rgba(255,255,255,.34)');sheen.addColorStop(.45,'rgba(255,255,255,.06)');sheen.addColorStop(1,'rgba(255,255,255,.16)');
    ctx.fillStyle=sheen;ctx.fillRect(0,0,width,height);
    const line=Math.max(1,Math.min(width,height)*.004);ctx.strokeStyle='rgba(255,255,255,.6)';ctx.lineWidth=line;
    ctx.beginPath();ctx.roundRect(line/2,line/2,width-line,height-line,Math.max(0,outer-line/2));ctx.stroke();
  }else if(style==='aurora'){
    const g=ctx.createLinearGradient(0,0,width,height);[['#ff7ac6',0],['#a77bff',.35],['#5cc8ff',.7],['#7cf5d1',1]].forEach(([c,o])=>g.addColorStop(o,c));
    ctx.fillStyle=g;ctx.fillRect(0,0,width,height);
  }else if(style==='gold'){
    const g=ctx.createLinearGradient(0,0,width,height);[['#9a6614',0],['#f7d98a',.22],['#c38d2c',.45],['#fff0c2',.62],['#b07a22',.82],['#e9c46a',1]].forEach(([c,o])=>g.addColorStop(o,c));
    ctx.fillStyle=g;ctx.fillRect(0,0,width,height);
  }else if(style==='neon'){
    ctx.fillStyle='#0c0b14';ctx.fillRect(0,0,width,height);
  }else{ctx.fillStyle=borderColours[style]??borderColours.white;ctx.fillRect(0,0,width,height);}
  ctx.restore();
}
function paintBorderFinish(ctx,style,box,radius,width,height,outer,pad){
  if(style==='glass'){
    ctx.save();const line=Math.max(1,Math.min(width,height)*.003);ctx.strokeStyle='rgba(255,255,255,.45)';ctx.lineWidth=line;
    ctx.beginPath();ctx.roundRect(box.x-line/2,box.y-line/2,box.width+line,box.height+line,radius+line/2);ctx.stroke();ctx.restore();
  }else if(style==='neon'){
    ctx.save();const line=Math.max(1.5,pad*.16),g=ctx.createLinearGradient(0,0,width,height);g.addColorStop(0,'#38f3ff');g.addColorStop(1,'#d14dff');
    ctx.strokeStyle=g;ctx.lineWidth=line;ctx.shadowColor='#7a6bff';ctx.shadowBlur=pad*.8;
    const at=pad*.45;ctx.beginPath();ctx.roundRect(at,at,width-at*2,height-at*2,Math.max(0,outer-at));ctx.stroke();ctx.stroke();ctx.restore();
  }
}
// The photo covers the box, using only its cropped part when it was cropped before the frame.
function coverPhoto(ctx,pose,media,x,y,w,h){
  const crop=pose.photoCrop??{},part=key=>Math.max(0,Math.min(.9,Number(crop[key])||0)),left=part('left'),top=part('top');
  const c={x:media.width*left,y:media.height*top,width:media.width*(1-left-Math.min(.95-left,part('right'))),height:media.height*(1-top-Math.min(.95-top,part('bottom')))};
  // Videos can decode at another size than they report; scale the source rect to the real frame.
  const el=media.element,sx=(el.videoWidth||el.naturalWidth||el.width||media.width)/media.width,sy=(el.videoHeight||el.naturalHeight||el.height||media.height)/media.height;
  const scale=Math.max(w/c.width,h/c.height),dw=c.width*scale,dh=c.height*scale;
  ctx.drawImage(el,c.x*sx,c.y*sy,c.width*sx,c.height*sy,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
}
function fillRound(ctx,pose,media,x,y,w,h,radius){
  ctx.save();ctx.beginPath();ctx.roundRect(x,y,w,h,radius);ctx.clip();
  if(!pose.assetEmpty&&media?.element)coverPhoto(ctx,pose,media,x,y,w,h);
  else {ctx.fillStyle='#2b2e36';ctx.fillRect(x,y,w,h);}
  ctx.restore();
}

// Tablet: an even dark bezel with soft corners and a small front camera on the short edge.
function drawTabletFrame(ctx,pose,media,width,height){
  const unit=Math.min(width,height),outer=unit*.075,box=innerBox('tablet',pose,width,height);
  ctx.save();ctx.beginPath();ctx.roundRect(0,0,width,height,outer);ctx.fillStyle='#141416';ctx.fill();
  ctx.lineWidth=Math.max(1,unit*.006);ctx.strokeStyle='#5b5d64';ctx.beginPath();ctx.roundRect(ctx.lineWidth/2,ctx.lineWidth/2,width-ctx.lineWidth,height-ctx.lineWidth,outer);ctx.stroke();
  fillRound(ctx,pose,media,box.x,box.y,box.width,box.height,unit*.028);
  ctx.fillStyle='#2c2d32';ctx.beginPath();if(width<=height)ctx.arc(width/2,box.y/2,box.x*.16,0,Math.PI*2);else ctx.arc(box.x/2,height/2,box.x*.16,0,Math.PI*2);ctx.fill();
  ctx.restore();
}
// Laptop: the lid with a thin bezel and camera, over a wider aluminium base with a thumb notch.
function laptopParts(width,height){
  const base=height*.06,lid={x:width*.075,y:0,width:width*.85,height:height-base},b=lid.width*.022;
  return {base,lid,b,screen:{x:lid.x+b,y:b*1.4,width:lid.width-b*2,height:lid.height-b*1.4-b*1.1}};
}
function drawLaptopFrame(ctx,pose,media,width,height){
  const {base,lid,b,screen}=laptopParts(width,height),r=lid.width*.03;
  ctx.save();
  ctx.beginPath();ctx.roundRect(lid.x,lid.y,lid.width,lid.height+r,[r,r,0,0]);ctx.fillStyle='#141416';ctx.fill();
  ctx.lineWidth=Math.max(1,width*.002);ctx.strokeStyle='#5b5d64';ctx.stroke();
  fillRound(ctx,pose,media,screen.x,screen.y,screen.width,screen.height,b*.35);
  ctx.fillStyle='#2c2d32';ctx.beginPath();ctx.arc(width/2,b*.7,b*.18,0,Math.PI*2);ctx.fill();
  const top=height-base,metal=ctx.createLinearGradient(0,top,0,height);metal.addColorStop(0,'#d4d6db');metal.addColorStop(.55,'#b3b5bb');metal.addColorStop(1,'#7e8086');
  ctx.fillStyle=metal;ctx.beginPath();ctx.moveTo(0,top);ctx.lineTo(width,top);ctx.lineTo(width-width*.012,height-base*.3);ctx.quadraticCurveTo(width-width*.02,height,width-width*.04,height);ctx.lineTo(width*.04,height);ctx.quadraticCurveTo(width*.02,height,width*.012,height-base*.3);ctx.closePath();ctx.fill();
  ctx.fillStyle='#8e9096';ctx.beginPath();ctx.roundRect(width*.43,top,width*.14,base*.32,[0,0,base*.2,base*.2]);ctx.fill();
  ctx.restore();
}
