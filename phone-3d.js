// A procedural 3D phone in the shape of the iPhone 17 Pro: aluminium unibody with rounded
// edges, a full-width camera plateau with three lenses, flash and LiDAR, a glass panel below it,
// the Action button and volume keys on the left, the side button and Camera Control on the right.
// The front is the same device art the 2D renderer uses, so the screen, status bar and touches
// look identical; only the body around it is modelled. Loaded on demand by render.js for 3D effects.
import {
  CanvasTexture, Color, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, NoToneMapping,
  PerspectiveCamera, PMREMGenerator, Scene, Shape, ShapeGeometry, SRGBColorSpace, WebGLRenderer,
} from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {ART_HEIGHT,ART_WIDTH,BODY,BODY_HEIGHT,BODY_WIDTH,CAMERA_DISTANCE,FRONT_Z,VIEW_HEIGHT,VIEW_WIDTH} from './phone-depth.js';

// Body colours per finish: anodised metal, the frosted glass panel and the plateau trim.
const finishes={
  graphite:{metal:'#3b3c43',glass:'#26272c',lens:'#2a2b31'},
  silver:{metal:'#d4d5d8',glass:'#a8a9ac',lens:'#c3c5ca'},
  cobalt:{metal:'#8ea3bd',glass:'#8698ae',lens:'#7d91ab'},
  rose:{metal:'#6a3640',glass:'#4f2930',lens:'#5a2c35'},
};

// Smoother corners than quadratic curves: build the outline from many arc points.
function continuousShape(width,height,radius){
  const shape=new Shape(),r=Math.min(radius,width/2,height/2),steps=18,hw=width/2,hh=height/2;
  const corners=[[hw-r,hh-r,0],[-hw+r,hh-r,Math.PI/2],[-hw+r,-hh+r,Math.PI],[hw-r,-hh+r,Math.PI*1.5]];
  corners.forEach(([cx,cy,start],index)=>{for(let i=0;i<=steps;i++){const a=start+Math.PI/2*i/steps,x=cx+r*Math.cos(a),y=cy+r*Math.sin(a);index===0&&i===0?shape.moveTo(x,y):shape.lineTo(x,y);}});
  shape.closePath();return shape;
}

function build(){
  const canvas=document.createElement('canvas');
  const renderer=new WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true,premultipliedAlpha:true});
  renderer.setClearColor(0x000000,0);
  renderer.outputColorSpace=SRGBColorSpace;
  renderer.toneMapping=NoToneMapping;
  const scene=new Scene();
  const pmrem=new PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(new RoomEnvironment(),.04).texture;
  pmrem.dispose();
  const key=new DirectionalLight(0xffffff,.9);key.position.set(-1800,2600,3200);scene.add(key);
  const rim=new DirectionalLight(0xffffff,.8);rim.position.set(2600,-400,-2400);scene.add(rim);

  const camera=new PerspectiveCamera(2*Math.atan(VIEW_HEIGHT/2/(CAMERA_DISTANCE-FRONT_Z))*180/Math.PI,VIEW_WIDTH/VIEW_HEIGHT,100,CAMERA_DISTANCE*2);
  camera.position.set(0,0,CAMERA_DISTANCE);camera.lookAt(0,0,0);

  const phone=new Group();phone.rotation.order='XYZ';scene.add(phone);
  const metal=new MeshPhysicalMaterial({metalness:.86,roughness:.34,clearcoat:.3,clearcoatRoughness:.4,envMapIntensity:1.15});
  const glass=new MeshPhysicalMaterial({metalness:.1,roughness:.7,clearcoat:.35,clearcoatRoughness:.6,envMapIntensity:.6});
  const trim=new MeshPhysicalMaterial({metalness:.8,roughness:.3,envMapIntensity:1.1});
  const black=new MeshPhysicalMaterial({color:'#07080a',metalness:.2,roughness:.18,clearcoat:1,clearcoatRoughness:.06});
  const lensGlass=new MeshPhysicalMaterial({color:'#05060a',metalness:.4,roughness:.05,clearcoat:1,clearcoatRoughness:.02,iridescence:.6,iridescenceIOR:1.6});
  const ringMetal=new MeshPhysicalMaterial({metalness:1,roughness:.22});
  const sapphire=new MeshPhysicalMaterial({color:'#1a1c22',metalness:.3,roughness:.12,clearcoat:1});

  // Unibody with rounded side walls: the bevel forms the curved edge between the walls and faces.
  const bevel=16,core=BODY.depth-bevel*2;
  const body=new ExtrudeGeometry(continuousShape(BODY_WIDTH-bevel*2,BODY_HEIGHT-bevel*2,BODY.radius-bevel),{depth:core,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:6,curveSegments:24});
  body.translate(0,0,-core/2);
  phone.add(new Mesh(body,metal));

  // Front: the device art (screen, bezel and rim), lit by emission so colours stay exact while the
  // glass still catches reflections as it turns.
  const screen=new CanvasTexture(document.createElement('canvas'));screen.colorSpace=SRGBColorSpace;screen.minFilter=LinearMipmapLinearFilter;screen.magFilter=LinearFilter;screen.anisotropy=renderer.capabilities.getMaxAnisotropy();
  const frontGeometry=new ShapeGeometry(continuousShape(BODY_WIDTH+2,BODY_HEIGHT+2,BODY.radius+1),24);
  const uv=frontGeometry.attributes.uv,pos=frontGeometry.attributes.position;
  for(let i=0;i<uv.count;i++)uv.setXY(i,(pos.getX(i)+ART_WIDTH/2)/ART_WIDTH,(pos.getY(i)+ART_HEIGHT/2)/ART_HEIGHT);
  const front=new Mesh(frontGeometry,new MeshStandardMaterial({color:0x000000,emissive:0xffffff,emissiveMap:screen,roughness:.08,metalness:0,envMapIntensity:.35}));
  front.position.z=FRONT_Z;phone.add(front);

  const back=-BODY.depth/2,top=BODY_HEIGHT/2;
  // Glass panel below the plateau (the Ceramic Shield back with MagSafe).
  const plateauHeight=Math.round(BODY_HEIGHT*.265);
  const panelTop=top-plateauHeight-30,panelBottom=-top+70;
  const panel=new Mesh(new ShapeGeometry(continuousShape(BODY_WIDTH-120,panelTop-panelBottom,150),12),glass);
  panel.position.set(0,(panelTop+panelBottom)/2,back-.6);panel.rotation.y=Math.PI;phone.add(panel);

  // Full-width camera plateau.
  const plateauDepth=34;
  const plateau=new ExtrudeGeometry(continuousShape(BODY_WIDTH-40,plateauHeight-20,BODY.radius-24),{depth:plateauDepth-16,bevelEnabled:true,bevelThickness:8,bevelSize:8,bevelSegments:4,curveSegments:20});
  const plateauMesh=new Mesh(plateau,trim);plateauMesh.rotation.y=Math.PI;
  plateauMesh.position.set(0,top-plateauHeight/2-4,back-8+.5);phone.add(plateauMesh);
  const plateauFace=back-plateauDepth;

  // Lenses sit on the plateau's left when seen from the back, which is +x in the phone's frame.
  const lens=(x,y)=>{
    const group=new Group();
    const ring=new Mesh(new CylinderGeometry(142,148,40,64),ringMetal);ring.rotation.x=Math.PI/2;group.add(ring);
    const bezel=new Mesh(new CylinderGeometry(124,124,44,64),black);bezel.rotation.x=Math.PI/2;group.add(bezel);
    const glassMesh=new Mesh(new CylinderGeometry(84,84,46,48),lensGlass);glassMesh.rotation.x=Math.PI/2;group.add(glassMesh);
    const pupil=new Mesh(new CylinderGeometry(34,34,47,32),new MeshPhysicalMaterial({color:'#0b1a3a',roughness:.05,clearcoat:1,metalness:.5}));pupil.rotation.x=Math.PI/2;group.add(pupil);
    group.position.set(x,y,plateauFace-20);phone.add(group);
  };
  const lensX=BODY_WIDTH/2-250;
  lens(lensX,top-235);lens(lensX,top-560);lens(lensX-292,top-398);
  const dot=(x,y,r,material,depth=6)=>{const m=new Mesh(new CylinderGeometry(r,r,depth,40),material);m.rotation.x=Math.PI/2;m.position.set(x,y,plateauFace-depth/2+1);phone.add(m);};
  dot(-(BODY_WIDTH/2-210),top-235,56,new MeshPhysicalMaterial({color:'#f3ead3',roughness:.25,clearcoat:1,emissive:'#3a3428'}));
  dot(-(BODY_WIDTH/2-210),top-560,58,black);
  dot(-(BODY_WIDTH/2-345),top-398,15,black,3);

  // Buttons: Action button and volume keys on the left (−x), side button and Camera Control on the right.
  const button=(side,center,length,material,protrude=14,thickness=74)=>{
    const m=new Mesh(new RoundedBoxGeometry(protrude*2,length,thickness,4,protrude*.9),material);
    m.position.set(side*(BODY_WIDTH/2+protrude*.35),top-center,0);phone.add(m);
  };
  button(-1,BODY_HEIGHT*.215,150,metal);
  button(-1,BODY_HEIGHT*.3,250,metal);
  button(-1,BODY_HEIGHT*.39,250,metal);
  button(1,BODY_HEIGHT*.33,380,metal);
  button(1,BODY_HEIGHT*.615,340,sapphire,7,64);

  // Antenna bands and the bottom speaker and port, as dark inlays.
  const inlay=new MeshStandardMaterial({color:'#1b1c20',roughness:.6});
  for(const y of [top-260,-top+260]){for(const side of [-1,1]){const band=new Mesh(new RoundedBoxGeometry(6,22,BODY.depth*.6,2,2),inlay);band.position.set(side*(BODY_WIDTH/2+1),y,0);phone.add(band);}}
  const port=new Mesh(new RoundedBoxGeometry(170,10,62,3,4),new MeshStandardMaterial({color:'#050506',roughness:.8}));port.position.set(0,-BODY_HEIGHT/2-2,0);phone.add(port);
  for(let i=0;i<6;i++){const hole=new Mesh(new CylinderGeometry(10,10,8,16),inlay);hole.position.set(-170-i*42,-BODY_HEIGHT/2-1.5,0);phone.add(hole);
    const mic=hole.clone();mic.position.x=170+i*42;phone.add(mic);}

  return {renderer,scene,camera,phone,screen,size:'',metal,glass,trim,lensMaterials:[ringMetal]};
}

let model,currentFinish;
// Renders the phone with the given front art (a canvas of the art at any scale) and pose. Returns
// a canvas of VIEW_WIDTH × VIEW_HEIGHT times the art's scale, ready for drawImage.
export function renderPhone3d(front,{yaw=0,pitch=0,finish='graphite'}={}){
  model??=build();
  const {renderer,scene,camera,phone,screen}=model;
  const scale=front.width/ART_WIDTH;
  // Upload the caller's canvas directly; a new size needs a fresh GPU texture.
  const size=front.width+'x'+front.height;
  if(screen.image!==front||model.size!==size){model.size=size;screen.dispose();screen.image=front;}
  screen.needsUpdate=true;
  if(currentFinish!==finish){
    const colors=finishes[finish]??finishes.graphite;
    model.metal.color=new Color(colors.metal);model.glass.color=new Color(colors.glass);model.trim.color=new Color(colors.metal);
    model.lensMaterials[0].color=new Color(colors.lens);currentFinish=finish;
  }
  const width=Math.max(1,Math.round(VIEW_WIDTH*scale)),height=Math.max(1,Math.round(VIEW_HEIGHT*scale));
  if(renderer.domElement.width!==width||renderer.domElement.height!==height)renderer.setSize(width,height,false);
  phone.rotation.set(pitch*Math.PI/180,yaw*Math.PI/180,0);
  renderer.render(scene,camera);
  return renderer.domElement;
}
