import * as THREE from 'three';
// The hover dodge (a boxer's bob and weave), the reaction to being punched and the look at the watch, posed in
// code on top of a clip because no Mixamo clip is included for them. The hips and spine move and the legs bend to follow, so the feet stay planted.
const BEAT_S=.36,SNAP=13;// seconds between moves, and how sharply each one is taken
const SHIFT=.2,DIP=.06,CROUCH=.3;// hip travel in world units (the body is 2 tall)
const LEAN=.24,CURL=.2,LEVEL=.3;// radians: spine sideways (per bone), spine forwards (per bone), head back upright
// The hit: a sharp jolt, held for JOLT_S, then a slower recovery. Hips and spine go back, the head snaps further,
// the guard is knocked open, and all of it tips away from the side the punch came from.
const JOLT_S=.3,JOLT=24,RECOVER=7,KNOCK=.26,ARCH=.36,WHIP=.35,TIP=.16,OPEN=1,DROP=.5;
// The watch: where the wrist goes from the shoulder, which way the elbow points, and how the head turns to it.
const WRIST=new THREE.Vector3(-.17,-.1,.3),ELBOW=new THREE.Vector3(1,-1,0),RAISE=7,NOD=.38,GLANCE=.18,TIPPED=.55;
// The back of the left wrist, in the forearm's own space (the watch faces this way).
export const WRIST_BACK=new THREE.Vector3(0,0,-1);
const REACH=.35;// how far it still leans towards a cursor that is off to that side
// Half the view's width that the upright body needs, and what a full lean adds to it, in world units.
const BODY=.45,SWAY=.6;
const NEAR=.15,X=new THREE.Vector3(1,0,0),Y=new THREE.Vector3(0,1,0),Z=new THREE.Vector3(0,0,1);
const q=new THREE.Quaternion(),pq=new THREE.Quaternion(),turn=new THREE.Quaternion();
const vec=()=>new THREE.Vector3();const a=vec(),b=vec(),c=vec(),d=vec(),e=vec(),axis=vec();

// Turns a bone by a rotation given in world space.
function rotateWorld(bone:THREE.Object3D,by:THREE.Quaternion){
 bone.parent!.getWorldQuaternion(pq);
 bone.quaternion.premultiply(pq).premultiply(by).premultiply(pq.invert());
 bone.updateMatrixWorld(true);
}
// Bends hip and knee so the foot returns to where it stood, at the angle it had.
function plant([thigh,shin,foot]:THREE.Object3D[],spot:THREE.Vector3,angle:THREE.Quaternion){
 thigh.getWorldPosition(a);shin.getWorldPosition(b);foot.getWorldPosition(c);
 const upper=a.distanceTo(b),lower=b.distanceTo(c),reach=Math.min(a.distanceTo(spot),(upper+lower)*.999);
 const knee=Math.acos(THREE.MathUtils.clamp((upper**2+lower**2-reach**2)/(2*upper*lower),-1,1));
 d.subVectors(a,b);e.subVectors(c,b);axis.crossVectors(d,e).normalize();
 rotateWorld(shin,turn.setFromAxisAngle(axis,knee-d.angleTo(e)));
 foot.getWorldPosition(c);
 rotateWorld(thigh,turn.setFromUnitVectors(d.subVectors(c,a).normalize(),e.subVectors(spot,a).normalize()));
 foot.parent!.getWorldQuaternion(pq);foot.quaternion.copy(pq.invert().multiply(angle));
}

// Points a bone at a spot, given the joint at its far end.
function aim(bone:THREE.Object3D,end:THREE.Object3D,spot:THREE.Vector3){
 bone.getWorldPosition(a);end.getWorldPosition(b);
 rotateWorld(bone,turn.setFromUnitVectors(b.sub(a).normalize(),e.subVectors(spot,a).normalize()));
}

export function createPoses(root:THREE.Object3D){
 const get=(name:string)=>root.getObjectByName(`mixamorig${name}`)!;
 const hips=get('Hips'),spine=[get('Spine'),get('Spine1')],neck=get('Neck'),head=get('Head'),arms=[get('LeftArm'),get('RightArm')],forearm=get('LeftForeArm'),hand=get('LeftHand');
 const legs=['Left','Right'].map(side=>({bones:['UpLeg','Leg','Foot'].map(part=>get(side+part)),spot:vec(),angle:new THREE.Quaternion()}));
 const posed=[hips,...spine,neck,head,...arms,forearm,...legs.flatMap(leg=>leg.bones)].map(bone=>({bone,rest:new THREE.Quaternion()}));
 const hipsRest=vec(),wrist=vec(),elbow=vec(),low=[new THREE.Quaternion(),new THREE.Quaternion()];
 // Brings the watch up in front of the chest, its face turned to the eyes.
 const raise=(k:number)=>{
  low[0].copy(arms[0].quaternion);low[1].copy(forearm.quaternion);
  arms[0].getWorldPosition(a);forearm.getWorldPosition(b);hand.getWorldPosition(c);
  const upper=a.distanceTo(b),lower=b.distanceTo(c);
  wrist.copy(a).add(WRIST);d.copy(WRIST).normalize();
  const span=Math.min(WRIST.length(),(upper+lower)*.999),along=(upper**2-lower**2+span**2)/(2*span);
  elbow.copy(ELBOW).addScaledVector(d,-ELBOW.dot(d)).setLength(Math.sqrt(Math.max(0,upper**2-along**2))).add(a).addScaledVector(d,along);
  aim(arms[0],forearm,elbow);aim(forearm,hand,wrist);
  // Roll the forearm about its own length until the watch faces the head, tipped so the visitor sees it too.
  forearm.getWorldPosition(a);hand.getWorldPosition(b);axis.subVectors(b,a).normalize();
  d.copy(WRIST_BACK).applyQuaternion(forearm.getWorldQuaternion(q)).projectOnPlane(axis);
  head.getWorldPosition(c);e.subVectors(c,b);e.z+=TIPPED;e.projectOnPlane(axis);
  rotateWorld(forearm,turn.setFromAxisAngle(axis,d.angleTo(e)*Math.sign(c.crossVectors(d,e).dot(axis))));
  arms[0].quaternion.slerp(low[0],1-k);forearm.quaternion.slerp(low[1],1-k);arms[0].updateMatrixWorld(true);
 };
 let lean=0,duck=0,hit=0,look=0,toLean=0,toDuck=0,beat=0,clock=0,reeling=0,side=1,from=0,dirty=false;
 return {
  // Before the clips play: the mixer only writes what changed, so last frame's pose must be taken off first.
  restore(){if(!dirty)return;dirty=false;for(const {bone,rest} of posed)bone.quaternion.copy(rest);hips.position.copy(hipsRest);},
  // After the clips play. cursor: -1 (left edge of the stage) to 1 (right). width: the view's, in world units;
  // it leans only as far as fits, since the canvas would crop the rest.
  // turned: how far the head turns to look at something (gaze.ts). tilt: the head's, sideways, in a greeting. Returns how hard it is reeling, 0 to 1.
  apply(move:string,cursor:number,width:number,turned:{yaw:number;pitch:number},tilt:number,delta:number){
   if(move!=='hit')reeling=0;
   else{if(!reeling)from=cursor;reeling+=delta;}
   const jolted=reeling>0&&reeling<JOLT_S;
   if(move!=='dodge'){toLean=toDuck=0;beat=clock=0;}
   else if((clock-=delta)<=0){
    // Slip away from the cursor, duck under, slip the other way, duck under…
    if(!beat)side=cursor>0?-1:1;
    toDuck=beat%2;toLean=beat%2?0:beat%4?-side:side;
    if(Math.abs(cursor)>NEAR&&toLean*cursor>0)toLean*=REACH;
    toLean*=THREE.MathUtils.clamp((width/2-BODY)/SWAY,.15,1);
    beat++;clock=BEAT_S;
   }
   lean=THREE.MathUtils.damp(lean,toLean,SNAP,delta);duck=THREE.MathUtils.damp(duck,toDuck,SNAP,delta);hit=THREE.MathUtils.damp(hit,jolted?1:0,jolted?JOLT:RECOVER,delta);look=THREE.MathUtils.damp(look,move==='watch'?1:0,RAISE,delta);
   if(Math.abs(lean)<.002&&duck<.002&&hit<.002&&look<.002&&Math.abs(turned.yaw)+Math.abs(turned.pitch)+Math.abs(tilt)<.001)return hit;
   for(const {bone,rest} of posed)rest.copy(bone.quaternion);
   hipsRest.copy(hips.position);dirty=true;
   root.updateWorldMatrix(true,true);
   for(const {bones,spot,angle} of legs){bones[2].getWorldPosition(spot);bones[2].getWorldQuaternion(angle);}
   hips.getWorldPosition(a);a.x+=lean*SHIFT;a.y-=Math.abs(lean)*DIP+duck*CROUCH+hit*DIP;a.z-=hit*KNOCK;
   hips.position.copy(hips.parent!.worldToLocal(a));hips.updateMatrixWorld(true);
   const tip=from*hit*TIP;
   for(const bone of spine)rotateWorld(bone,q.setFromAxisAngle(Z,tip-lean*LEAN).multiply(turn.setFromAxisAngle(X,duck*CURL-hit*ARCH)));
   rotateWorld(head,q.setFromAxisAngle(Z,tip+lean*LEVEL+tilt).multiply(turn.setFromAxisAngle(X,-duck*CURL*1.5-hit*WHIP)));
   for(const [bone,part] of [[neck,.4],[head,.6]] as const)rotateWorld(bone,q.setFromAxisAngle(Y,turned.yaw*part).multiply(turn.setFromAxisAngle(X,-turned.pitch*part)));
   arms.forEach((arm,i)=>rotateWorld(arm,q.setFromAxisAngle(Y,(i?-1:1)*hit*OPEN).multiply(turn.setFromAxisAngle(X,hit*DROP))));
   if(look>.002){raise(look);rotateWorld(head,q.setFromAxisAngle(Y,look*GLANCE).multiply(turn.setFromAxisAngle(X,look*NOD)));}
   for(const {bones,spot,angle} of legs)plant(bones,spot,angle);
   return hit;
  },
 };
}
