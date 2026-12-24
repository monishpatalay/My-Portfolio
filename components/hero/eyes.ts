import * as THREE from 'three';
// The model's eyes are painted on its face texture, so they are redrawn here in the shader: a clean eyeball
// inside the painted lids, an iris that can move behind them, and a lid that can close. Everything is measured
// on the model as authored (arms out, facing +z, 98 units tall), where the face is seen square on. The two eyes
// mirror each other, so one outline serves both, in (distance from the middle of the face, height).
const UPPER=[[2.62,78.3],[2.7,78.95],[2.95,79.42],[3.4,79.84],[3.8,80.1],[4.2,80.3],[4.6,80.41],[5,80.45],[5.4,80.44],[5.8,80.36],[6.2,80.15],[6.6,79.8],[7,79.15],[7.2,78.4]];
const LOWER=[[7.13,77.8],[6.88,77.25],[6.5,76.9],[6,76.65],[5.4,76.48],[5,76.43],[4.6,76.42],[4.2,76.47],[3.8,76.6],[3.4,76.8],[3.05,77.1],[2.8,77.5],[2.66,77.9]];
const BOX={x:2,y:75.8,size:5.8},CELLS=128;// the square of face the outline is baked over
const FRONT=6;// nothing further back than this is eye (the back of the head lines up with it too)
const IRIS={x:4.2,y:78.3,radius:1.62},BALL=3.4;// where the irises are painted, and the eyeball's radius
// How far each iris may travel, in the same units: away from the nose, towards it, up and down.
const LIMIT={out:1.45,in:.8,up:.72,down:.6};

// One texel per spot: distance inside the outline, then the heights of the upper and lower lid above and below it.
function bakeOutline(){
 const curve=(points:number[][],closed:boolean)=>new THREE.CatmullRomCurve3(points.map(([x,y])=>new THREE.Vector3(x,y,0)),closed,'centripetal').getPoints(160);
 const ring=curve([...UPPER,...LOWER],true),upper=curve(UPPER,false),lower=curve(LOWER,false).reverse();
 const heightAt=(line:THREE.Vector3[],x:number)=>{
  if(x<=line[0].x)return line[0].y;
  for(let i=1;i<line.length;i++)if(x<=line[i].x){const p=line[i-1],n=line[i];return p.y+(n.y-p.y)*(x-p.x)/Math.max(1e-6,n.x-p.x);}
  return line[line.length-1].y;
 };
 const data=new Float32Array(CELLS*CELLS*4);
 for(let row=0;row<CELLS;row++)for(let col=0;col<CELLS;col++){
  const x=BOX.x+(col+.5)/CELLS*BOX.size,y=BOX.y+(row+.5)/CELLS*BOX.size;
  let nearest=Infinity,inside=false;
  for(let i=0;i<ring.length-1;i++){
   const p=ring[i],n=ring[i+1],dx=n.x-p.x,dy=n.y-p.y;
   const t=THREE.MathUtils.clamp(((x-p.x)*dx+(y-p.y)*dy)/Math.max(1e-9,dx*dx+dy*dy),0,1);
   nearest=Math.min(nearest,Math.hypot(x-p.x-t*dx,y-p.y-t*dy));
   if(p.y>y!==n.y>y&&x<p.x+(y-p.y)/dy*dx)inside=!inside;
  }
  data.set([inside?nearest:-nearest,heightAt(upper,x),heightAt(lower,x),1],(row*CELLS+col)*4);
 }
 const texture=new THREE.DataTexture(data,CELLS,CELLS,THREE.RGBAFormat,THREE.FloatType);
 texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;
 return texture;
}

const DECLARE=`
varying vec3 vFace;
uniform sampler2D eyeOutline;uniform vec4 eyeGaze;uniform float eyeLid;
uniform vec3 eyeWhite,eyeDark,eyeBrown,eyeSkin,eyeLash;
float eyeLidMask=0.,eyeBallMask=0.;
`;
// eyeGaze: iris offset for the eye on the model's right (xy, the viewer's left) and on its left (zw).
const DRAW=`
float soft=max(fwidth(vFace.y),.05);// outside the branch: derivatives are undefined along its edge
if(vFace.z>${FRONT.toFixed(1)}){
 vec2 spot=vec2(abs(vFace.x),vFace.y),cell=(spot-vec2(${BOX.x.toFixed(2)},${BOX.y.toFixed(2)}))/${BOX.size.toFixed(2)};
 if(cell.x>0.&&cell.x<1.&&cell.y>0.&&cell.y<1.){
  vec4 outline=texture2D(eyeOutline,cell);
  float side=sign(vFace.x);
  // Eyeball: a little darker towards the corners and in the shade of the upper lid.
  float edge=outline.x,shade=mix(.62,1.,smoothstep(0.,.75,outline.y-spot.y))*mix(.82,1.,smoothstep(0.,.55,edge));
  vec3 eye=eyeWhite*shade;
  // Iris: turned with the ball, so it narrows as it moves off centre.
  vec2 gaze=side<0.?eyeGaze.xy:eyeGaze.zw;
  vec2 from=vec2(vFace.x-side*${IRIS.x.toFixed(2)},vFace.y-${IRIS.y.toFixed(2)})-gaze;
  vec2 turned=from/sqrt(max(vec2(.3),1.-gaze*gaze/${(BALL*BALL).toFixed(2)}));
  float r=length(turned)/${IRIS.radius.toFixed(2)};
  float fringe=soft/${IRIS.radius.toFixed(2)}+.045;
  vec3 iris=mix(eyeDark,eyeBrown,smoothstep(.75,-.95,turned.y/${IRIS.radius.toFixed(2)})*smoothstep(1.02,.8,r));
  iris=mix(vec3(.0006),iris,smoothstep(.56,.72,r));
  eye=mix(iris*mix(.7,1.,shade),eye,smoothstep(1.-fringe,1.+fringe,r));
  // The catchlight belongs to the lamp, not the iris: it lags behind as the eye turns.
  float glint=length((from+gaze*.55-vec2(.74,.82))/vec2(.3,.34));
  eye+=vec3(.34,.29,.27)*exp(-glint*glint*1.6)*smoothstep(1.05,.9,r);
  float open=smoothstep(-soft*.5-.05,soft*.5+.03,edge);
  diffuseColor.rgb=mix(diffuseColor.rgb,eye,open);eyeBallMask=open;
  // Lid: skin slides down from the upper lid to the lower one with the lashes on its edge.
  if(eyeLid>.001){
   float rim=mix(outline.y,outline.z+.12,eyeLid),above=spot.y-rim;
   float lash=mix(.07,.3,smoothstep(2.9,5.2,spot.x));
   float covered=smoothstep(-soft,soft,above)*smoothstep(-.52,-.3,edge)*smoothstep(0.,.12,eyeLid)*smoothstep(2.62,2.85,spot.x)*smoothstep(7.3,7.1,spot.x);
   vec3 lid=mix(eyeLash,eyeSkin*mix(.86,1.,smoothstep(0.,1.6,above)),smoothstep(lash-.06,lash+.08,above));
   diffuseColor.rgb=mix(diffuseColor.rgb,lid,covered);eyeLidMask=covered;
  }
 }
}
`;

// Shared, like the model and its material, which outlive the component: a material already compiled keeps the
// uniforms it was compiled with.
const uniforms={
 eyeOutline:{value:null as THREE.Texture|null},eyeGaze:{value:new THREE.Vector4()},eyeLid:{value:0},
 eyeWhite:{value:new THREE.Color('#cbc7c3')},eyeDark:{value:new THREE.Color('#1c0d07')},eyeBrown:{value:new THREE.Color('#5a3216')},
 eyeSkin:{value:new THREE.Color('#cd9675')},eyeLash:{value:new THREE.Color('#160806')},
};
const travel=(amount:number,low:number,high:number)=>amount<0?-low*Math.tanh(-amount/low):high*Math.tanh(amount/high);

export function createEyes(root:THREE.Object3D){
 uniforms.eyeOutline.value??=bakeOutline();
 root.traverse(object=>{
  const mesh=object as THREE.SkinnedMesh;if(!mesh.isSkinnedMesh)return;
  const material=mesh.material as THREE.MeshStandardMaterial;
  material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,uniforms);
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vFace;').replace('#include <begin_vertex>','#include <begin_vertex>\nvFace=position;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>${DECLARE}`).replace('#include <map_fragment>',`#include <map_fragment>${DRAW}`).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.62,eyeLidMask);')
    // The face's normal map has a texture seam across each eye, which would show as a cracked reflection.
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,eyeBallMask));');
  };
  material.customProgramCacheKey=()=>'hero-eyes';material.needsUpdate=true;
 });
 return {
  // yaw: towards the viewer's right; pitch: up; both in radians from looking straight ahead. lid: 0 open, 1 shut.
  set(yaw:number,pitch:number,lid:number){
   const x=BALL*Math.sin(yaw),y=travel(BALL*Math.sin(pitch),LIMIT.down,LIMIT.up);
   uniforms.eyeGaze.value.set(travel(x,LIMIT.out,LIMIT.in),y,travel(x,LIMIT.in,LIMIT.out),y);
   uniforms.eyeLid.value=lid;
  },
 };
}
