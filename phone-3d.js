// Photorealistic 3D iPhone Pro powered by a Blender 5.2 PBR GLB model (assets/iphone17-pro.glb):
// bead-blasted forged aluminium unibody, unified sculpted camera plateau, Ceramic Shield rear
// inlay with tonal Apple logo, multi-element lenses with 6-blade iris & 3D Fresnel flash.
import {
  AgXToneMapping, BackSide, BoxGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide,
  Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene,
  SRGBColorSpace, WebGLRenderer,
} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {ART_WIDTH,BODY_WIDTH,CAMERA_DISTANCE,FRONT_Z,VIEW_HEIGHT,VIEW_WIDTH} from './phone-depth.js';
import {lowPower,isAndroid} from './perf-mode.js';

const MODEL_URL=new URL('./assets/iphone17-pro.glb',import.meta.url).href;
// Model is authored in real meters (0.07185 m wide); scale to Mockify art pixels (BODY_WIDTH = 1306 px).
const METERS_TO_ART=BODY_WIDTH/0.07185;

// Calibrated physical finishes matching forged anodised aluminium, Ceramic Shield back inlay,
// tonal Apple logo, anodized lens collars, and outer-rail antenna bands.
const finishes={
  graphite:{metal:'#272930',glass:'#2b2d35',logo:'#3e414d',ring:'#383b45',antenna:'#14151a',collar:'#33363f'},
  silver:{metal:'#cfd3da',glass:'#dfe2e7',logo:'#acb1bb',ring:'#d6dae1',antenna:'#9498a2',collar:'#b7bbc4'},
  cobalt:{metal:'#324a6e',glass:'#3b557c',logo:'#5272a0',ring:'#415f8a',antenna:'#1b2b42',collar:'#3d5880'},
  rose:{metal:'#5e303c',glass:'#693845',logo:'#8a5060',ring:'#73404e',antenna:'#2e151c',collar:'#693946'},
};

// Deterministic tileable fine bead-blasted aluminium micro-grain bump texture (zero network bytes).
function createMicroGrainTexture(){
  const size=256,c=document.createElement('canvas');c.width=c.height=size;
  const ctx=c.getContext('2d'),img=ctx.createImageData(size,size),d=img.data;
  let s=133791;
  const rand=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};
  for(let i=0;i<d.length;i+=4){
    const v=Math.round(112+rand()*32);
    d[i]=d[i+1]=d[i+2]=v;d[i+3]=255;
  }
  ctx.putImageData(img,0,0);
  const tex=new CanvasTexture(c);
  tex.wrapS=tex.wrapT=RepeatWrapping;
  tex.repeat.set(6,6);
  tex.anisotropy=4;
  return tex;
}

// Broad, diffused Apple-style studio softbox enclosure for PMREMGenerator: sculpts matte forged
// aluminium, plateau curves and thick lens collars with silky gradients (no harsh chrome stripes).
function buildStudioEnv(renderer){
  const env=new Scene();
  const room=new Mesh(new BoxGeometry(26,26,26),new MeshBasicMaterial({color:new Color(0.08,0.085,0.10),side:BackSide}));
  env.add(room);
  const panel=(w,h,pos,rgb)=>{
    const m=new Mesh(new PlaneGeometry(w,h),new MeshBasicMaterial({color:new Color(...rgb),side:DoubleSide}));
    m.position.set(...pos);m.lookAt(0,0,0);env.add(m);
  };
  // Wide soft overhead canopy
  panel(14,7,[0,10.5,1.5],[1.85,1.90,2.0]);
  // Soft left & right broad wrap panels (gentle matte-metal sheen, never harsh white mirror lines)
  panel(6,16,[-10.5,1.5,3.5],[1.55,1.58,1.65]);
  panel(5,16,[10.5,0.5,-3.0],[1.25,1.35,1.55]);
  // Broad rear-top softbox for plateau curves & convex optical lens bulb catchlights
  panel(10,6,[-5.0,6.0,-9.5],[2.1,2.15,2.25]);
  panel(7,5,[6.0,3.5,-9.0],[1.15,1.22,1.38]);
  // Subtle lower studio fill
  panel(12,6,[2,-9.0,-5.0],[0.60,0.58,0.58]);
  // Front fill card
  panel(9,5,[-3.5,4.5,10.0],[1.5,1.55,1.62]);
  const pmrem=new PMREMGenerator(renderer);
  const texture=pmrem.fromScene(env,0.068).texture;
  pmrem.dispose();
  env.traverse(obj=>{if(obj.isMesh){obj.geometry.dispose();obj.material.dispose();}});
  return texture;
}

let loadedGltf=null,loadingGltf=null;
export function preloadPhone3d(){
  loadingGltf??=new Promise((resolve,reject)=>{
    new GLTFLoader().load(MODEL_URL,gltf=>{loadedGltf=gltf;resolve(gltf);},undefined,error=>{loadingGltf=null;reject(error);});
  });
  return loadingGltf;
}

function build(){
  if(!loadedGltf)return null;
  const canvas=document.createElement('canvas');
  const outCanvas=document.createElement('canvas');
  const outCtx=outCanvas.getContext('2d');
  const renderer=new WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true,premultipliedAlpha:true});
  renderer.setClearColor(0x000000,0);
  renderer.outputColorSpace=SRGBColorSpace;
  renderer.toneMapping=AgXToneMapping;
  renderer.toneMappingExposure=1.15;

  const scene=new Scene();
  scene.environment=buildStudioEnv(renderer);

  // Soft studio key, rear plateau key, and tint-reactive rim light.
  const keyLight=new DirectionalLight(0xffffff,1.1);keyLight.position.set(-1800,2600,3200);scene.add(keyLight);
  const backKeyLight=new DirectionalLight(0xffffff,1.25);backKeyLight.position.set(-2200,2400,-3400);scene.add(backKeyLight);
  const rimLight=new DirectionalLight(0xffffff,0.95);rimLight.position.set(2800,-400,-2400);scene.add(rimLight);

  const camera=new PerspectiveCamera(2*Math.atan(VIEW_HEIGHT/2/(CAMERA_DISTANCE-FRONT_Z))*180/Math.PI,VIEW_WIDTH/VIEW_HEIGHT,100,CAMERA_DISTANCE*2);
  camera.position.set(0,0,CAMERA_DISTANCE);camera.lookAt(0,0,0);

  const phone=new Group();phone.rotation.order='XYZ';scene.add(phone);

  const grain=createMicroGrainTexture();

  // Live front screen CanvasTexture (glTF V=0 is top, so flipY must be false!).
  const screen=new CanvasTexture(document.createElement('canvas'));
  screen.colorSpace=SRGBColorSpace;
  screen.flipY=false;
  screen.minFilter=LinearMipmapLinearFilter;
  screen.magFilter=LinearFilter;
  screen.anisotropy=renderer.capabilities.getMaxAnisotropy();

  // Authentic forged-aluminium + Ceramic Shield + proud sapphire optics PBR materials.
  const mats={
    body_metal:new MeshPhysicalMaterial({metalness:.78,roughness:.38,clearcoat:.12,clearcoatRoughness:.32,bumpMap:grain,bumpScale:.38,envMapIntensity:1.05}),
    back_glass:new MeshPhysicalMaterial({metalness:.05,roughness:.44,clearcoat:.28,clearcoatRoughness:.26,ior:1.52,envMapIntensity:.85}),
    apple_logo:new MeshPhysicalMaterial({metalness:.55,roughness:.16,clearcoat:.85,clearcoatRoughness:.06,envMapIntensity:1.15}),
    antenna_band:new MeshStandardMaterial({metalness:.08,roughness:.55,envMapIntensity:.5}),
    lens_ring:new MeshPhysicalMaterial({metalness:.86,roughness:.24,clearcoat:.30,clearcoatRoughness:.15,bumpMap:grain,bumpScale:.14,envMapIntensity:1.2}),
    // Proud glossy jet-black sapphire/ceramic camera module rising above the anodized collar.
    lens_mask:new MeshPhysicalMaterial({color:'#050609',metalness:.05,roughness:.06,clearcoat:.55,clearcoatRoughness:.04,ior:1.45,envMapIntensity:.52}),
    lens_barrel:new MeshStandardMaterial({color:'#040507',metalness:.16,roughness:.44,envMapIntensity:.4}),
    lens_iris:new MeshPhysicalMaterial({color:'#232732',metalness:.72,roughness:.24,envMapIntensity:1.05}),
    // Deeply curved convex glossy optical lens dome (crisp circular studio catchlight + AR tint).
    lens_optics:new MeshPhysicalMaterial({color:'#071022',metalness:.24,roughness:.025,clearcoat:1,clearcoatRoughness:.015,ior:1.68,iridescence:.55,iridescenceIOR:1.5,iridescenceThicknessRange:[300,480],envMapIntensity:1.75}),
    lens_core:new MeshPhysicalMaterial({color:'#040914',metalness:.58,roughness:.025,clearcoat:1,clearcoatRoughness:.01,iridescence:.42,envMapIntensity:1.65}),
    // Anti-reflective sapphire optical cover over the lenses and flash.
    lens_glass:new MeshPhysicalMaterial({color:'#040812',transparent:true,opacity:.07,depthWrite:false,metalness:.02,roughness:.02,clearcoat:.45,clearcoatRoughness:.02,ior:1.36,iridescence:.35,iridescenceIOR:1.5,iridescenceThicknessRange:[280,460],envMapIntensity:.55}),
    // Flush ring-free 3D Fresnel True Tone flash diffuser & warm-white LED emitter.
    flash_diffuser:new MeshPhysicalMaterial({color:'#d6d2c8',metalness:.02,roughness:.28,clearcoat:.75,clearcoatRoughness:.08,ior:1.50,envMapIntensity:.95}),
    flash_led:new MeshPhysicalMaterial({color:'#f6efe0',metalness:0,roughness:.22,clearcoat:.8,clearcoatRoughness:.06,emissive:'#282216',emissiveIntensity:.35}),
    // Flush ring-free pitch-black glossy LiDAR optical window.
    lidar_glass:new MeshPhysicalMaterial({color:'#040507',metalness:.04,roughness:.05,clearcoat:.45,clearcoatRoughness:.03,ior:1.42,envMapIntensity:.40}),
    button_collar:new MeshPhysicalMaterial({metalness:.82,roughness:.28,envMapIntensity:1.05}),
    camera_control_sapphire:new MeshPhysicalMaterial({color:'#161820',metalness:.18,roughness:.08,clearcoat:.9,clearcoatRoughness:.04,ior:1.77,envMapIntensity:1.2}),
    dark_recess:new MeshStandardMaterial({color:'#060608',metalness:.10,roughness:.90}),
    usbc_tongue:new MeshStandardMaterial({color:'#5a5e68',metalness:.80,roughness:.30}),
    front_bezel:new MeshPhysicalMaterial({color:'#06070a',metalness:.04,roughness:.06,clearcoat:.95,clearcoatRoughness:.02,envMapIntensity:.9}),
    // Front display: toneMapped:false keeps the user's screenshot colours 100% faithful to 2D.
    screen_front:new MeshStandardMaterial({color:0x000000,emissive:0xffffff,emissiveMap:screen,roughness:.06,metalness:0,envMapIntensity:.18,toneMapped:false}),
  };

  const asset=loadedGltf.scene.clone(true);
  asset.scale.setScalar(METERS_TO_ART);
  asset.traverse(node=>{
    if(!node.isMesh)return;
    const swap=mat=>mats[mat?.name]??mat;
    node.material=Array.isArray(node.material)?node.material.map(swap):swap(node.material);
    if(node.material===mats.lens_glass)node.renderOrder=4;
  });
  phone.add(asset);

  return {renderer,outCanvas,outCtx,scene,camera,phone,screen,size:'',keyLight,backKeyLight,rimLight,mats};
}

// Lighting presets: key light (front), back key (plateau & lenses), rim light (behind, right)
// and studio environment reflection intensity.
const lights={
  auto:{key:['#ffffff',1.1],back:['#ffffff',1.25],rim:[null,1.0],environment:1.05,exposure:1.15},
  studio:{key:['#ffffff',1.28],back:['#ffffff',1.42],rim:['#e8efff',0.85],environment:1.2,exposure:1.18},
  warm:{key:['#ffd8ad',1.25],back:['#ffdcb5',1.35],rim:['#ff945e',1.0],environment:0.95,exposure:1.14},
  dark:{key:['#cfd8ff',0.55],back:['#c8d6ff',0.72],rim:['#7fa2ff',1.35],environment:0.48,exposure:1.05},
};
export const lightIds=Object.keys(lights);
let model,currentFinish,currentLight;

// Renders the phone with the given front art (a canvas of the art at any scale) and pose. Returns
// a canvas of VIEW_WIDTH × VIEW_HEIGHT times the art's scale, ready for drawImage.
export function renderPhone3d(front,{yaw=0,pitch=0,finish='graphite',light='auto',tint='#8fa0ff'}={}){
  model??=build();
  if(!model)return front;
  const {renderer,scene,camera,phone,screen,mats}=model;
  const scale=front.width/ART_WIDTH;
  // Upload the caller's canvas directly; a new size needs a fresh GPU texture.
  const size=front.width+'x'+front.height;
  if(screen.image!==front||model.size!==size){model.size=size;screen.dispose();screen.image=front;}
  screen.needsUpdate=true;
  if(currentFinish!==finish){
    const colors=finishes[finish]??finishes.graphite;
    mats.body_metal.color.set(colors.metal);
    mats.back_glass.color.set(colors.glass);
    mats.apple_logo.color.set(colors.logo);
    mats.lens_ring.color.set(colors.ring);
    mats.antenna_band.color.set(colors.antenna);
    mats.button_collar.color.set(colors.collar);
    currentFinish=finish;
  }
  const lightKey=(lights[light]?light:'auto')+tint;
  if(currentLight!==lightKey){
    const preset=lights[light]??lights.auto;
    model.keyLight.color.set(preset.key[0]);model.keyLight.intensity=preset.key[1];
    model.backKeyLight.color.set(preset.back[0]);model.backKeyLight.intensity=preset.back[1];
    // Auto: the background colour, lifted so dark backgrounds still give a visible edge.
    const rim=new Color(preset.rim[0]??(/^#[0-9a-f]{6}$/i.test(tint)?tint:'#8fa0ff'));
    if(!preset.rim[0])rim.lerp(new Color('#ffffff'),.35);
    model.rimLight.color.copy(rim);model.rimLight.intensity=preset.rim[1];
    scene.environmentIntensity=preset.environment;
    renderer.toneMappingExposure=preset.exposure;
    currentLight=lightKey;
  }
  const width=Math.max(1,Math.round(VIEW_WIDTH*scale)),height=Math.max(1,Math.round(VIEW_HEIGHT*scale));
  // Render WebGL supersampled and downsample with high-quality filtering for silky edges.
  const targetSsaa=lowPower?1:isAndroid?1.25:1.6;
  const ssaa=Math.min(targetSsaa,2048/Math.max(width,height,1));
  const rw=Math.max(width,Math.round(width*ssaa)),rh=Math.max(height,Math.round(height*ssaa));
  if(renderer.domElement.width!==rw||renderer.domElement.height!==rh)renderer.setSize(rw,rh,false);
  phone.rotation.set(pitch*Math.PI/180,yaw*Math.PI/180,0);
  renderer.render(scene,camera);
  if(rw===width&&rh===height)return renderer.domElement;
  if(model.outCanvas.width!==width||model.outCanvas.height!==height){model.outCanvas.width=width;model.outCanvas.height=height;}
  model.outCtx.clearRect(0,0,width,height);
  model.outCtx.imageSmoothingEnabled=true;
  model.outCtx.imageSmoothingQuality='high';
  model.outCtx.drawImage(renderer.domElement,0,0,width,height);
  return model.outCanvas;
}
