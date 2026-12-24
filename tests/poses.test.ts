import {expect,test} from 'vitest';
import {Object3D} from 'three';
import {createPoses} from '../components/hero/poses';

// A bare rig: each bone hangs off its parent, one unit away.
const rig=()=>{
 const root=new Object3D();
 const add=(parent:Object3D,names:string[],[x,y,z]:number[])=>names.reduce((at,name)=>{const bone=new Object3D();bone.name=`mixamorig${name}`;bone.position.set(x,y,z);at.add(bone);return bone;},parent);
 const hips=add(root,['Hips'],[0,3,0]),chest=add(hips,['Spine','Spine1'],[0,1,0]);
 add(chest,['Neck','Head'],[0,1,0]);
 for(const [side,x] of [['Left',1],['Right',-1]] as const){
  add(chest,['Arm','ForeArm','Hand'].map(part=>side+part),[x,0,0]);
  const thigh=add(hips,[`${side}UpLeg`],[x/2,0,0]),shin=add(thigh,[`${side}Leg`],[0,-1,.1]);add(shin,[`${side}Foot`],[0,-1,-.1]);
 }
 return root;
};

test('a head tilt held for many frames does not pile up when no clip resets the bone',()=>{
 const root=rig(),poses=createPoses(root),head=root.getObjectByName('mixamorigHead')!,start=head.quaternion.clone();
 for(let frame=0;frame<120;frame++){
  poses.restore();
  expect(head.quaternion.angleTo(start)).toBeCloseTo(0);
  poses.apply('idle',0,2,{yaw:0,pitch:0},.2,1/60);
  expect(head.quaternion.angleTo(start)).toBeCloseTo(.2);
 }
});
