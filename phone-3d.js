// A procedural 3D phone built to Apple's published iPhone 17 Pro dimensional drawing
// (developer.apple.com/accessories, "iPhone 17 Pro Dimensional Drawings", 2025-09-09):
// 71.85 × 150.01 × 8.75 mm unibody with continuous-curvature corners, the asymmetric edge profile
// (tight at the front glass, softer at the back), the full-width camera plateau with its camera-glass
// island, three Ø16.20 mm lenses, flash, LiDAR and microphone, the Action button, volume keys, side
// button, Camera Control and SIM tray at their drawn positions, the USB-C port, speaker and
// microphone holes, and the antenna bands. No Apple logo is drawn.
// The front is the same device art the 2D renderer uses, so the screen, status bar and touches look
// identical; only the body around it is modelled. Loaded on demand by render.js for 3D effects.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide,
  ExtrudeGeometry, Group, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  NoToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator, RingGeometry, Scene, Shape, ShapeGeometry, SRGBColorSpace, WebGLRenderer,
} from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {ART_WIDTH,ART_HEIGHT,BODY_HEIGHT,BODY_WIDTH,CAMERA_DISTANCE,FRONT_Z,VIEW_HEIGHT,VIEW_WIDTH} from './phone-depth.js';

// Drawing millimetres to art pixels (the body art is 1306 px for 71.85 mm).
const PX=BODY_WIDTH/71.85,mm=value=>value*PX;
const W=BODY_WIDTH,H=BODY_HEIGHT;
// Corner (Detail A): tangent 19.43 mm from the corner and 3.80 mm in at 45°, a superellipse of
// power ≈ 3.18. The front device art follows the same curve.
const CORNER=mm(19.43),CORNER_POWER=3.18;
// Edge profile (Detail B), mm: side wall from z −2.86 to 2.99, then a 0.97 × 1.25 curve to the
// front glass and a softer 2.35 × 1.49 curve to the back plate.
const FRONT_EDGE={inset:.97,from:2.99,to:4.24},BACK_EDGE={inset:2.35,from:-2.86,to:-4.35};

// Body colours per finish: anodised aluminium, the satin glass back and the camera-glass island.
const finishes={
  graphite:{metal:'#36373d',glass:'#2b2c31',island:'#26272c'},
  silver:{metal:'#d3d4d7',glass:'#c3c4c6',island:'#b9babd'},
  cobalt:{metal:'#8a9fb9',glass:'#8195ad',island:'#7a8ea6'},
  rose:{metal:'#66343e',glass:'#5a2e37',island:'#532a33'},
};

// A rounded rectangle with superellipse corners, as an evenly spaced counter-clockwise outline with
// outward normals. `corners` are the corner extents [top-right, top-left, bottom-left, bottom-right].
function outline(width,height,corners,{power=CORNER_POWER,step=mm(.3),cx=0,cy=0}={}){
  const hw=width/2,hh=height/2,dense=[];
  [[1,1],[-1,1],[-1,-1],[1,-1]].forEach(([sx,sy],quadrant)=>{
    const l=Math.min(corners[quadrant],hw,hh),ox=sx*(hw-l),oy=sy*(hh-l);
    for(let i=0;i<=64;i++){
      const t=(quadrant%2?64-i:i)/64*Math.PI/2;
      dense.push([ox+sx*l*Math.cos(t)**(2/power),oy+sy*l*Math.sin(t)**(2/power)]);
    }
  });
  // Resample by arc length so straight edges and corners get even detail.
  const points=[];let carry=0;
  for(let i=0;i<dense.length;i++){
    const a=dense[i],b=dense[(i+1)%dense.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    let d=carry;while(d<length){const f=d/length;points.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]);d+=step;}
    carry=d-length;
  }
  return points.map((p,i)=>{
    const prev=points[(i-1+points.length)%points.length],next=points[(i+1)%points.length];
    const tx=next[0]-prev[0],ty=next[1]-prev[1],n=Math.hypot(tx,ty)||1;
    return {x:p[0]+cx,y:p[1]+cy,nx:ty/n,ny:-tx/n};
  });
}
const shapeOf=(points,inset=0)=>{const shape=new Shape();points.forEach((p,i)=>{const x=p.x-p.nx*inset,y=p.y-p.ny*inset;i?shape.lineTo(x,y):shape.moveTo(x,y);});shape.closePath();return shape;};
// A flat face from an outline, facing the back (−z).
// Turning a face round mirrors x, so the outline is mirrored first to keep off-centre faces in place.
const backFace=(points,inset=0)=>{const g=new ShapeGeometry(shapeOf(points.map(p=>({x:-p.x,y:p.y,nx:-p.nx,ny:p.ny})),inset),1);g.rotateY(Math.PI);return g;};

// Sweeps a profile ([inset, z] pairs, px) round a closed outline. `tint(point)` darkens vertices,
// which draws the antenna bands straight into the unibody.
function sweep(points,profile,tint){
  const columns=points.length,rows=profile.length,position=new Float32Array(columns*rows*3),color=new Float32Array(columns*rows*3),index=[];
  points.forEach((p,i)=>{const shade=tint?tint(p):1;profile.forEach(([inset,z],j)=>{const k=(i*rows+j)*3;
    position[k]=p.x-p.nx*inset;position[k+1]=p.y-p.ny*inset;position[k+2]=z;color[k]=color[k+1]=color[k+2]=shade;});});
  for(let i=0;i<columns;i++){const a=i*rows,b=((i+1)%columns)*rows;for(let j=0;j<rows-1;j++)index.push(a+j,b+j,a+j+1,b+j,b+j+1,a+j+1);}
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(position,3));geometry.setAttribute('color',new BufferAttribute(color,3));
  geometry.setIndex(index);geometry.computeVertexNormals();return geometry;
}
// Quarter ellipse from the side wall (inset 0, z = from) to the face (inset, z = to).
function edgeCurve({inset,from,to},steps=12){
  const out=[];for(let i=0;i<=steps;i++){const a=i/steps*Math.PI/2;out.push([mm(inset*(1-Math.cos(a))),mm(from+(to-from)*Math.sin(a))]);}
  return out;
}
const stadium=(length,height)=>{const r=height/2,s=new Shape();s.moveTo(-length/2+r,-r);s.lineTo(length/2-r,-r);s.absarc(length/2-r,0,r,-Math.PI/2,Math.PI/2);s.lineTo(-length/2+r,r);s.absarc(-length/2+r,0,r,Math.PI/2,Math.PI*1.5);return s;};

function build(){
  const canvas=document.createElement('canvas');
  const renderer=new WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true,premultipliedAlpha:true});
  renderer.setClearColor(0x000000,0);
  renderer.outputColorSpace=SRGBColorSpace;
  renderer.toneMapping=NoToneMapping;
  const scene=new Scene();
  const pmrem=new PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(new RoomEnvironment(),.035).texture;
  pmrem.dispose();
  const keyLight=new DirectionalLight(0xffffff,.85);keyLight.position.set(-1800,2600,3200);scene.add(keyLight);
  const rimLight=new DirectionalLight(0xffffff,.7);rimLight.position.set(2600,-400,-2400);scene.add(rimLight);

  const camera=new PerspectiveCamera(2*Math.atan(VIEW_HEIGHT/2/(CAMERA_DISTANCE-FRONT_Z))*180/Math.PI,VIEW_WIDTH/VIEW_HEIGHT,100,CAMERA_DISTANCE*2);
  camera.position.set(0,0,CAMERA_DISTANCE);camera.lookAt(0,0,0);
  const phone=new Group();phone.rotation.order='XYZ';scene.add(phone);
  const add=(geometry,material,x=0,y=0,z=0)=>{const mesh=new Mesh(geometry,material);mesh.position.set(x,y,z);phone.add(mesh);return mesh;};

  // Materials. Bead-blasted anodised aluminium is a coloured metal with a soft sheen.
  const metalLook={metalness:.88,roughness:.36,clearcoat:.25,clearcoatRoughness:.45,envMapIntensity:1.1,side:DoubleSide};
  const metal=new MeshPhysicalMaterial({...metalLook,vertexColors:true});
  const metalPlain=new MeshPhysicalMaterial(metalLook);
  const glass=new MeshPhysicalMaterial({metalness:.05,roughness:.5,clearcoat:.5,clearcoatRoughness:.35,envMapIntensity:.7});
  const island=new MeshPhysicalMaterial({metalness:.15,roughness:.22,clearcoat:1,clearcoatRoughness:.08,envMapIntensity:.9});
  const band=new MeshStandardMaterial({roughness:.55,metalness:.1,side:DoubleSide});
  const groove=new MeshStandardMaterial({color:'#0b0b0d',roughness:.7});
  const polished=new MeshPhysicalMaterial({color:'#9a9ca3',metalness:1,roughness:.14,side:DoubleSide});
  const bezel=new MeshPhysicalMaterial({color:'#0c0d10',metalness:.5,roughness:.3,clearcoat:1,clearcoatRoughness:.1});
  const lensGlass=new MeshPhysicalMaterial({color:'#020306',metalness:.2,roughness:.03,clearcoat:1,clearcoatRoughness:.01,iridescence:.3,iridescenceIOR:1.5,iridescenceThicknessRange:[300,420],side:DoubleSide});
  // Lens rings are anodised to match the body, a little brighter where they are diamond-cut.
  const lensRing=new MeshPhysicalMaterial({metalness:1,roughness:.2,clearcoat:.6,clearcoatRoughness:.15,side:DoubleSide});
  const element=new MeshPhysicalMaterial({color:'#0d1530',metalness:.7,roughness:.08,clearcoat:1,iridescence:.4,iridescenceThicknessRange:[380,520],side:DoubleSide});
  const elementDeep=new MeshPhysicalMaterial({color:'#05070d',metalness:.4,roughness:.04,clearcoat:1,side:DoubleSide});
  const sapphire=new MeshPhysicalMaterial({color:'#15161b',metalness:.25,roughness:.08,clearcoat:1,clearcoatRoughness:.04,side:DoubleSide});
  const hole=new MeshStandardMaterial({color:'#060607',roughness:.9,side:DoubleSide});
  const simLine=new MeshStandardMaterial({roughness:.6,side:DoubleSide});

  // Unibody: side wall plus both edge curves, with the antenna bands as darker strips — two across
  // each side, two across the top and bottom edges.
  const body=outline(W,H,[CORNER,CORNER,CORNER,CORNER]);
  const sideBands=[17,137.4].map(y=>H/2-mm(y)),edgeBands=[19.8,52.05].map(x=>-W/2+mm(x));
  const inBand=p=>(Math.abs(p.nx)>.7&&sideBands.some(y=>Math.abs(p.y-y)<mm(.55)))||(Math.abs(p.ny)>.7&&edgeBands.some(x=>Math.abs(p.x-x)<mm(.55)));
  add(sweep(body,[...edgeCurve(FRONT_EDGE).reverse(),...edgeCurve(BACK_EDGE)],p=>inBand(p)?.42:1),metal);
  const backZ=mm(BACK_EDGE.to),top=H/2;
  add(backFace(body,mm(BACK_EDGE.inset)),metalPlain,0,0,backZ);

  // Front: the device art (screen, bezel and rim) on the glass, inside the front edge curve; lit by
  // emission so colours stay exact while the glass still catches reflections as it turns.
  const screen=new CanvasTexture(document.createElement('canvas'));screen.colorSpace=SRGBColorSpace;screen.minFilter=LinearMipmapLinearFilter;screen.magFilter=LinearFilter;screen.anisotropy=renderer.capabilities.getMaxAnisotropy();
  const glassFront=new ShapeGeometry(shapeOf(body,mm(FRONT_EDGE.inset)*.85),1);
  const uv=glassFront.attributes.uv,pos=glassFront.attributes.position;
  for(let i=0;i<uv.count;i++)uv.setXY(i,(pos.getX(i)+ART_WIDTH/2)/ART_WIDTH,(pos.getY(i)+ART_HEIGHT/2)/ART_HEIGHT);
  add(glassFront,new MeshStandardMaterial({color:0x000000,emissive:0xffffff,emissiveMap:screen,roughness:.06,metalness:0,envMapIntensity:.3}),0,0,FRONT_Z);

  // Back glass below the plateau (the Ceramic Shield panel), 4 mm in from the sides, set in a groove.
  const panel=outline(W-mm(8.1),mm(146.8-49.2),[mm(5.5),mm(5.5),mm(15.5),mm(15.5)],{cy:top-mm((49.2+146.8)/2)});
  add(backFace(panel,-mm(.28)),groove,0,0,backZ-.4);
  add(backFace(panel),glass,0,0,backZ-.8);

  // Camera plateau: the full width, 47 mm tall, rising 2.2 mm from the back plate with a rounded edge.
  const rise=mm(2.2),plateauHeight=mm(46.4),plateauFace=backZ-rise;
  const plateau=outline(W-mm(1.2),plateauHeight,[CORNER-mm(.6),CORNER-mm(.6),mm(9),mm(9)],{cy:top-mm(.6)-plateauHeight/2});
  const fillet=Array.from({length:8},(_,i)=>{const a=(i+1)/8*Math.PI/2;return [mm(1)*(1-Math.cos(a)),plateauFace+mm(1)-mm(1)*Math.sin(a)];});
  add(sweep(plateau,[[0,backZ+mm(.8)],[0,plateauFace+mm(1)],...fillet],p=>Math.abs(p.ny)>.7&&edgeBands.some(x=>Math.abs(p.x-x)<mm(.55))?.42:1),metal);
  add(backFace(plateau,mm(1)),metalPlain,0,0,plateauFace);
  // Antenna bands crossing the plateau above and below the island (Detail D).
  for(const x of edgeBands)for(const [from,to] of [[1.5,4.9],[43.4,46]]){
    const strip=new PlaneGeometry(mm(1.1),mm(to-from));strip.rotateY(Math.PI);add(strip,band,x,top-mm((from+to)/2),plateauFace-.5);
  }

  // Camera-glass island: x 4.9–66.2 mm, y 4.9–43.4 mm from the top-left of the back (Detail D).
  const islandOutline=outline(mm(61.3),mm(38.5),[mm(9),mm(9),mm(9),mm(9)],{cx:W/2-mm((4.9+66.2)/2),cy:top-mm((4.9+43.4)/2)});
  add(backFace(islandOutline,-mm(.35)),groove,0,0,plateauFace-.4);
  add(backFace(islandOutline),island,0,0,plateauFace-.9);
  const islandFace=plateauFace-1;

  // Back-view coordinates (mm from the top-left corner seen from behind) to the phone's frame.
  const backX=xb=>W/2-mm(xb),backY=yb=>top-mm(yb);
  const disc=(radius,material,x,y,z,segments=64)=>{const g=new CircleGeometry(radius,segments);g.rotateY(Math.PI);return add(g,material,x,y,z);};
  const ring=(inner,outer,material,x,y,z)=>{const g=new RingGeometry(inner,outer,72);g.rotateY(Math.PI);return add(g,material,x,y,z);};
  // Open tube from z (on the island) outward by `length`, narrowing to `outer` at its outer end.
  const tube=(radius,length,material,x,y,z,outer=radius)=>{const g=new CylinderGeometry(radius,outer,length,72,1,true);g.rotateX(Math.PI/2);return add(g,material,x,y,z-length/2);};
  // Lens: Ø16.20 polished ring standing 1.6 mm proud, a black bezel, the cover glass and the
  // coated elements behind it.
  const lens=(xb,yb)=>{
    const x=backX(xb),y=backY(yb),r=mm(8.1),h=mm(1.6),z=islandFace;
    tube(r,h,lensRing,x,y,z,r-mm(.18));
    ring(r-mm(.9),r-mm(.15),lensRing,x,y,z-h);
    tube(r-mm(.9),mm(.25),lensRing,x,y,z-h+mm(.25));
    ring(r-mm(2.2),r-mm(.9),bezel,x,y,z-h+mm(.25));
    // Cover glass, with the coated elements seen through it.
    disc(r-mm(2.2),lensGlass,x,y,z-h+mm(.45));
    ring(mm(3.1),mm(4.2),element,x,y,z-h+mm(.44));
    ring(mm(1.7),mm(2.4),elementDeep,x,y,z-h+mm(.43));
    disc(mm(1.1),element,x,y,z-h+mm(.42),48);
  };
  lens(14.37,14.37);lens(14.37,33.61);lens(32.36,23.99);
  // Flash Ø6.80, LiDAR Ø6.65 and the rear microphone Ø1.05, on the right of the island.
  tube(mm(3.4),mm(.25),polished,backX(58.03),backY(13.82),islandFace);
  disc(mm(3.25),new MeshPhysicalMaterial({color:'#d9cfb4',roughness:.45,clearcoat:1,clearcoatRoughness:.1,emissive:'#100d06'}),backX(58.03),backY(13.82),islandFace-mm(.25));
  // Fresnel rings of the flash diffuser.
  for(const r of [2.6,1.9])ring(mm(r-.08),mm(r),new MeshStandardMaterial({color:'#b8ac8c',roughness:.5,side:DoubleSide}),backX(58.03),backY(13.82),islandFace-mm(.26));
  ring(mm(1.2),mm(1.35),new MeshStandardMaterial({color:'#cbbd98',roughness:.4,side:DoubleSide}),backX(58.03),backY(13.82),islandFace-mm(.26));
  tube(mm(3.33),mm(.25),polished,backX(58.03),backY(34.16),islandFace);
  disc(mm(3.18),bezel,backX(58.03),backY(34.16),islandFace-mm(.25));
  disc(mm(1.3),new MeshPhysicalMaterial({color:'#1a0f16',roughness:.1,clearcoat:1}),backX(58.03),backY(34.16),islandFace-mm(.27),32);
  disc(mm(.53),hole,backX(58.03),backY(23.99),islandFace-.3,24);

  // Keys: stadiums standing 0.45 mm proud of the side wall, centred in the thickness.
  const key=(side,centre,length,height,proud,material)=>{
    const b=Math.min(mm(.22),proud*.45),g=new ExtrudeGeometry(stadium(mm(length)-b*2,mm(height)-b*2),{depth:Math.max(.5,proud-b),bevelEnabled:true,bevelThickness:b,bevelSize:b,bevelSegments:4,curveSegments:24});
    // Shape x → phone y, shape y → phone z, extrusion → outward along x.
    g.applyMatrix4(new Matrix4().set(0,0,side,0, 1,0,0,0, 0,1,0,0, 0,0,0,1));
    return add(g,material,side*(W/2-mm(.3)),top-mm(centre),0);
  };
  key(-1,34.28,6.9,2.66,mm(.75),metalPlain);   // Action button
  key(-1,48.43,11.2,2.66,mm(.75),metalPlain);  // volume up
  key(-1,62.63,11.2,2.66,mm(.75),metalPlain);  // volume down
  key(1,55.53,17.7,2.66,mm(.75),metalPlain);   // side button
  // Camera Control: flush sapphire in a fine polished surround.
  key(1,98.40,17.6,3.53,mm(.32),polished);
  key(1,98.40,17.1,3.03,mm(.36),sapphire);
  // SIM tray outline (centre 114.19 mm, 16.1 × 2.56) and its eject hole.
  const sim=new ShapeGeometry(stadium(mm(16.1),mm(2.56)),24);sim.applyMatrix4(new Matrix4().set(0,0,-1,0, 1,0,0,0, 0,1,0,0, 0,0,0,1));
  add(sim,simLine,-W/2-.6,top-mm(114.19),0);
  const pin=new CircleGeometry(mm(.45),20);pin.rotateY(-Math.PI/2);add(pin,hole,-W/2-1.2,top-mm(114.19-6.2),0);

  // Bottom edge (mm from the left seen from the front): USB-C port, two screws, speaker and
  // microphone holes, all centred in the thickness.
  const bottomY=-H/2-.8,fromLeft=xf=>-W/2+mm(xf);
  const facingDown=geometry=>{geometry.rotateX(Math.PI/2);return geometry;};
  add(facingDown(new ShapeGeometry(stadium(mm(9),mm(3.14)),24)),new MeshStandardMaterial({color:'#18191c',roughness:.4,metalness:.6,side:DoubleSide}),fromLeft(35.92),bottomY,0);
  add(facingDown(new ShapeGeometry(stadium(mm(7.6),mm(1.9)),24)),hole,fromLeft(35.92),bottomY-.3,0);
  const screw=new MeshStandardMaterial({color:'#5d5f66',metalness:.9,roughness:.35,side:DoubleSide});
  for(const xf of [29,42.85])add(facingDown(new CircleGeometry(mm(.75),24)),screw,fromLeft(xf),bottomY,0);
  for(const xf of [15.4,17.65,19.91,22.16,24.42,47.43,49.69,51.94,54.2,56.45])add(facingDown(new CircleGeometry(mm(.53),20)),hole,fromLeft(xf),bottomY,0);

  return {renderer,scene,camera,phone,screen,size:'',keyLight,rimLight,lensRing,metal,metalPlain,glass,island,band,simLine};
}

// Lighting presets: key light (front, top left), rim light (behind, right) and how strongly the
// studio environment reflects. Auto takes its rim colour from the page background, so the phone
// picks up the scene around it.
const lights={
  auto:{key:['#ffffff',.85],rim:[null,1.1],environment:1},
  studio:{key:['#ffffff',1.05],rim:['#ffffff',.6],environment:1.15},
  warm:{key:['#ffd2a1',1.05],rim:['#ff8f5a',.95],environment:.85},
  dark:{key:['#cfd8ff',.42],rim:['#7fa2ff',1.35],environment:.32},
};
export const lightIds=Object.keys(lights);
let model,currentFinish,currentLight;
// Renders the phone with the given front art (a canvas of the art at any scale) and pose. Returns
// a canvas of VIEW_WIDTH × VIEW_HEIGHT times the art's scale, ready for drawImage.
export function renderPhone3d(front,{yaw=0,pitch=0,finish='graphite',light='auto',tint='#8fa0ff'}={}){
  model??=build();
  const {renderer,scene,camera,phone,screen}=model;
  const scale=front.width/ART_WIDTH;
  // Upload the caller's canvas directly; a new size needs a fresh GPU texture.
  const size=front.width+'x'+front.height;
  if(screen.image!==front||model.size!==size){model.size=size;screen.dispose();screen.image=front;}
  screen.needsUpdate=true;
  if(currentFinish!==finish){
    const colors=finishes[finish]??finishes.graphite,metal=new Color(colors.metal);
    model.metal.color=metal;model.metalPlain.color=metal;model.glass.color=new Color(colors.glass);model.island.color=new Color(colors.island);
    model.lensRing.color=metal.clone().lerp(new Color('#c9cbd1'),.35);
    model.band.color=metal.clone().multiplyScalar(.45);model.simLine.color=metal.clone().multiplyScalar(.55);
    currentFinish=finish;
  }
  const lightKey=(lights[light]?light:'auto')+tint;
  if(currentLight!==lightKey){
    const preset=lights[light]??lights.auto;
    model.keyLight.color=new Color(preset.key[0]);model.keyLight.intensity=preset.key[1];
    // Auto: the background colour, lifted so dark backgrounds still give a visible edge.
    const rim=new Color(preset.rim[0]??(/^#[0-9a-f]{6}$/i.test(tint)?tint:'#8fa0ff'));if(!preset.rim[0])rim.lerp(new Color('#ffffff'),.35);
    model.rimLight.color=rim;model.rimLight.intensity=preset.rim[1];
    scene.environmentIntensity=preset.environment;currentLight=lightKey;
  }
  const width=Math.max(1,Math.round(VIEW_WIDTH*scale)),height=Math.max(1,Math.round(VIEW_HEIGHT*scale));
  if(renderer.domElement.width!==width||renderer.domElement.height!==height)renderer.setSize(width,height,false);
  phone.rotation.set(pitch*Math.PI/180,yaw*Math.PI/180,0);
  renderer.render(scene,camera);
  return renderer.domElement;
}
