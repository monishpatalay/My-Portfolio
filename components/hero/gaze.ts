import * as THREE from 'three';
import type {createEyes} from './eyes';
// Where the character looks. As with people, the eyes get there first and the head follows part of the way, more
// slowly, while the eyes turn back against it to stay on the spot. Blinks and tiny shifts keep a still gaze alive.
const EYES_AT=new THREE.Vector3(0,78.4,9);// between the eyes, on the model as authored
const GLASS=2.2;// the cursor is taken to be on a pane this far in front of the character, in world units
const VIEWER=new THREE.Vector3(0,.35,4.6);
const TRACK=13,SHARE=10;// how sharply the eyes move to a new spot, and how the gaze as a whole comes and goes
const HEAD_YAW=.42,HEAD_PITCH=.32,HEAD_YAW_MAX=.42,HEAD_PITCH_MAX=.2,HEAD_SPEED=6.5;// the head's part of the turn
const BEHIND=[1.15,1.75];// radians: it gives up on a spot this far round from where the face points
const DRIFT=.035,DRIFT_S=[.7,2.4];
const BLINK_S=[2.2,5.8],SHUT_S=.07,HOLD_S=.035,OPEN_S=.14,TWICE=.15,JUMP=.8;
const {damp,clamp,smoothstep,randFloat,randFloatSpread}=THREE.MathUtils;

type Eyes=ReturnType<typeof createEyes>;
// cursor: on the canvas, from -1 to 1 (beyond that when it is outside), or null when there is none to follow.
export type Look={move:string;cursor:THREE.Vector2|null;camera:THREE.Camera;delta:number};

export function createGaze(root:THREE.Object3D,eyes:Eyes){
 let skeleton:THREE.Skeleton|undefined;root.traverse(object=>{skeleton??=(object as THREE.SkinnedMesh).skeleton;});
 const index=skeleton!.bones.findIndex(bone=>bone.name==='mixamorigHead'),head=skeleton!.bones[index],toHead=skeleton!.boneInverses[index];
 const wrist=root.getObjectByName('mixamorigLeftHand')!;
 const origin=EYES_AT.clone().applyMatrix4(toHead);
 const [right,up,ahead]=[[1,0,0],[0,1,0],[0,0,1]].map(axis=>new THREE.Vector3(...axis as [number,number,number]).transformDirection(toHead));
 const spot=VIEWER.clone(),aim=new THREE.Vector3(),from=new THREE.Vector3(),to=new THREE.Vector3(),drift=new THREE.Vector3(),drifting=new THREE.Vector3();
 const angle={yaw:0,pitch:0},turn={yaw:0,pitch:0},speed={yaw:0,pitch:0};
 let share=0,nextDrift=1,nextBlink=2,blink=-1,sinceBlink=0,delta=0;
 // The angles from where the face points to the spot.
 const measure=()=>{
  head.updateWorldMatrix(true,false);
  from.copy(origin).applyMatrix4(head.matrixWorld);to.subVectors(spot,from);
  const along=(axis:THREE.Vector3)=>aim.copy(axis).transformDirection(head.matrixWorld).dot(to);
  const x=along(right),y=along(up),z=along(ahead);
  angle.yaw=Math.atan2(x,z);angle.pitch=Math.atan2(y,Math.hypot(x,z));
  return 1-smoothstep(Math.abs(angle.yaw),BEHIND[0],BEHIND[1]);
 };
 // A critically damped spring: the head eases into a turn as well as out of it.
 const swing=(key:'yaw'|'pitch',goal:number)=>{
  speed[key]+=(HEAD_SPEED**2*(goal-turn[key])-2*HEAD_SPEED*speed[key])*delta;turn[key]+=speed[key]*delta;
 };
 return {
  turn,
  // Before the body is posed: picks the spot and turns the head towards it.
  look({move,cursor,camera,delta:seconds}:Look){
   delta=seconds;
   if(move==='watch')wrist.getWorldPosition(to);
   else if(cursor&&move!=='circle'){
    // Through the cursor, out to the pane.
    to.set(cursor.x,cursor.y,.5).unproject(camera).sub(camera.position);
    to.multiplyScalar((GLASS-camera.position.z)/to.z).add(camera.position);
   }else to.copy(VIEWER);
   if((nextDrift-=delta)<0){nextDrift=randFloat(DRIFT_S[0],DRIFT_S[1]);drifting.set(randFloatSpread(2),randFloatSpread(1.4),0).multiplyScalar(DRIFT);}
   drift.lerp(drifting,1-Math.exp(-30*delta));
   to.add(drift);
   if(to.distanceTo(spot)>JUMP&&sinceBlink>1.4&&blink<0&&Math.random()<.1)nextBlink=0;// people often blink on a big shift
   spot.lerp(to,1-Math.exp(-TRACK*delta));
   const reach=measure();
   share=damp(share,move==='circle'?0:reach,SHARE,delta);
   const follow=move==='idle'||move==='talk'||move==='home'?share:0;
   swing('yaw',clamp(angle.yaw*HEAD_YAW,-HEAD_YAW_MAX,HEAD_YAW_MAX)*follow);
   swing('pitch',clamp(angle.pitch*HEAD_PITCH,-HEAD_PITCH_MAX,HEAD_PITCH_MAX)*follow);
  },
  // After the body is posed: whatever the head has not covered is left to the eyes. hit: 0 to 1, just punched.
  settle(hit:number){
   measure();
   const pitch=angle.pitch*share;
   sinceBlink+=delta;
   if(blink<0&&(nextBlink-=delta)<=0)blink=0;
   let shut=0;
   if(blink>=0){
    blink+=delta;
    shut=blink<SHUT_S?smoothstep(blink,0,SHUT_S):1-smoothstep(blink,SHUT_S+HOLD_S,SHUT_S+HOLD_S+OPEN_S);
    if(blink>SHUT_S+HOLD_S+OPEN_S){blink=-1;sinceBlink=0;nextBlink=Math.random()<TWICE?.12:randFloat(BLINK_S[0],BLINK_S[1]);}
   }
   eyes.set(angle.yaw*share,pitch,Math.max(shut,hit*.92,clamp(-pitch*.5,0,.2)));
  },
 };
}
