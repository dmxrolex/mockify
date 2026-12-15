// Geometry shared by the 3D phone model (phone-3d.js, loaded on demand) and the 2D renderer, so
// touches, blur regions and selection follow the screen exactly while the model turns.
// Units are pixels of the front device art (1350 × 2760). Proportions follow the 6.3-inch
// iPhone 17 Pro: 71.9 × 150.0 × 8.75 mm.
export const ART_WIDTH=1350,ART_HEIGHT=2760;
export const BODY={inset:22,radius:250,depth:159};
export const BODY_WIDTH=ART_WIDTH-BODY.inset*2,BODY_HEIGHT=ART_HEIGHT-BODY.inset*2;
// The front art sits just above the body's front face.
export const FRONT_Z=BODY.depth/2+.6;
// Camera distance: a long lens (about 85 mm equivalent) keeps the phone undistorted while the
// near edge still reads as closer.
export const CAMERA_DISTANCE=ART_HEIGHT*4;
// The rendered view is larger than the art so the turning phone and its perspective never clip.
export const VIEW_WIDTH=Math.round(ART_WIDTH*1.16),VIEW_HEIGHT=Math.round(ART_HEIGHT*1.09);

export const hasDepth=(yaw,pitch)=>Math.abs(yaw%360)>.01||Math.abs(pitch)>.01;

// Rotation matches three.js Euler order 'XYZ' with x = pitch and y = yaw (yaw about the phone's own
// long axis first, then the lean toward the camera).
export function rotatePoint(x,y,z,yaw,pitch){
  const a=yaw*Math.PI/180,b=pitch*Math.PI/180;
  const x1=x*Math.cos(a)+z*Math.sin(a),z1=-x*Math.sin(a)+z*Math.cos(a);
  return {x:x1,y:y*Math.cos(b)-z1*Math.sin(b),z:y*Math.sin(b)+z1*Math.cos(b)};
}
// Perspective scale relative to the front face of an upright phone (that plane maps 1:1).
export const perspective=z=>(CAMERA_DISTANCE-FRONT_Z)/(CAMERA_DISTANCE-z);

// A point of the front art (art pixels, origin top-left) to the rendered view (view pixels).
export function projectArtPoint(ax,ay,yaw,pitch){
  const p=rotatePoint(ax-ART_WIDTH/2,ART_HEIGHT/2-ay,FRONT_Z,yaw,pitch),s=perspective(p.z);
  return {x:VIEW_WIDTH/2+p.x*s,y:VIEW_HEIGHT/2-p.y*s,front:p.z>0};
}
// Inverse: a view pixel back onto the front plane, by intersecting the camera ray with it.
export function unprojectViewPoint(vx,vy,yaw,pitch){
  const d=CAMERA_DISTANCE,k=d-FRONT_Z;
  // Ray from the camera (0,0,d) through the view point on the z=FRONT_Z image plane.
  const dir={x:vx-VIEW_WIDTH/2,y:VIEW_HEIGHT/2-vy,z:-k};
  // Into the phone's own frame: undo pitch, then yaw.
  const undo=(v)=>{const b=-pitch*Math.PI/180,a=-yaw*Math.PI/180;
    const y1=v.y*Math.cos(b)-v.z*Math.sin(b),z1=v.y*Math.sin(b)+v.z*Math.cos(b);
    return {x:v.x*Math.cos(a)+z1*Math.sin(a),y:y1,z:-v.x*Math.sin(a)+z1*Math.cos(a)};};
  const o=undo({x:0,y:0,z:d}),r=undo(dir);
  if(Math.abs(r.z)<1e-6)return {x:ART_WIDTH/2,y:ART_HEIGHT/2};
  const t=(FRONT_Z-o.z)/r.z;
  return {x:o.x+r.x*t+ART_WIDTH/2,y:ART_HEIGHT/2-(o.y+r.y*t)};
}

// The turned phone's outline in view pixels, from the corners of its body (camera bump included),
// so selection handles and reflections hug what is actually drawn.
export function projectedBounds(yaw,pitch){
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  const hw=(ART_WIDTH-BODY.inset*2)/2,hh=(ART_HEIGHT-BODY.inset*2)/2,front=FRONT_Z,back=-BODY.depth/2-74;
  for(const x of [-hw,hw])for(const y of [-hh,hh])for(const z of [front,back]){
    // Round corners sit inside the box: pull the corner in along both edges by the curve's 45° inset.
    const p=rotatePoint(x*.985,y*.993,z,yaw,pitch),s=perspective(p.z),vx=VIEW_WIDTH/2+p.x*s,vy=VIEW_HEIGHT/2-p.y*s;
    left=Math.min(left,vx);right=Math.max(right,vx);top=Math.min(top,vy);bottom=Math.max(bottom,vy);
  }
  return {left,top,right,bottom,width:right-left,height:bottom-top};
}
