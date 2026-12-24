/* eslint-disable react-hooks/immutability -- three.js objects (actions, bones, refs) are mutated per frame by design. */
'use client';
import {Component,Suspense,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {Canvas,createPortal,useFrame,useThree} from '@react-three/fiber';
import {useAnimations,useGLTF} from '@react-three/drei';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import '@/lib/three-log';
import {createEyes} from './eyes';
import {createGaze} from './gaze';
import {createPoses,WRIST_BACK} from './poses';

// Built by scripts/build-character.mjs from the Mixamo files in "3d char/".
const MODEL='/models/character.glb';
const HEIGHT=2,FADE=.35;
// The greeting is a cheerful head tilt and a couple of small hops, layered on top of whichever clip plays.
const GREET_S=1.8,TILT=.22,HOP=.05;
// The walk clip travels, so it is played in place and the body is moved by code instead, at the
// clip's own speed so the feet don't slide. Bored, it paces a small circle at a slightly slow pace; caught, it hurries home.
const WALK_RADIUS=.45,WALK_ROOM=.46,WALK_PACE=.8,HOME_PACE=1.3,TURN=6;
// Moves that are not clips of their own, and the clip each is built on. The dodge and the hit stand in the block
// clip's opening guard, held still (poses.ts moves the body from there).
const BASE:Record<string,string>={dodge:'block',hit:'block',watch:'idle',circle:'walk',home:'walk'};
// Punches turn towards the cursor, by AIM radians at the stage's edge. The clip itself swings off to one side;
// SQUARE turns it to land straight ahead.
const SQUARE=.4,AIM=.75;
// A tap has no cursor to follow afterwards, so the eyes stay on it for this long and then return to the visitor.
const TAP_MS=1600;
const inPlace=new WeakSet<THREE.AnimationClip>();

// times: how many plays before 'finished' fires (Infinity loops).
// Of the moves, 'circle' walks round and round, 'home' walks back and finishes there; the rest keep to the spot.
export type Clip={name:string;times:number;id:number};
type Props={clip:Clip;greeting:boolean;active:boolean;still:boolean;onLoad:(clips:string[])=>void;onFinished:(id:number)=>void};

// Removes a clip's hip drift (so it plays in place) and returns that drift's speed in source units per second.
function travelSpeed(clip:THREE.AnimationClip|undefined){
 const track=clip?.tracks.find(t=>t.name==='mixamorigHips.position');
 if(!clip||!track)return 0;
 const {times,values}=track,n=times.length,last=(n-1)*3,span=times[n-1]-times[0];
 const dx=values[last]-values[0],dz=values[last+2]-values[2];
 if(!inPlace.has(clip)){for(let i=0;i<n;i++){const f=(times[i]-times[0])/span;values[i*3]-=dx*f;values[i*3+2]-=dz*f;}inPlace.add(clip);}
 return Math.hypot(dx,dz)/span;
}

function Environment(){const {gl,scene}=useThree();useEffect(()=>{const pmrem=new THREE.PMREMGenerator(gl);const env=pmrem.fromScene(new RoomEnvironment(),.04).texture;scene.environment=env;return()=>{scene.environment=null;env.dispose();pmrem.dispose();};},[gl,scene]);return null;}

// Sits on the left jacket cuff, which stands in for the strap. In the rig's own units (it is 98 tall).
const WATCH_TURN=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),WRIST_BACK);
function Watch(){return <group position={[WRIST_BACK.x*3,10.3,WRIST_BACK.z*3]} quaternion={WATCH_TURN}>
 <mesh><cylinderGeometry args={[1.9,2.05,.9,28]}/><meshStandardMaterial color="#d9d9e0" metalness={.9} roughness={.25}/></mesh>
 <mesh position={[0,.47,0]}><cylinderGeometry args={[1.55,1.55,.06,28]}/><meshStandardMaterial color="#17131f" emissive="#c2a4ff" emissiveIntensity={.55} roughness={.3}/></mesh>
</group>;}

function Model({clip,greeting,still,onLoad,onFinished}:Omit<Props,'active'>){
 const {scene,animations}=useGLTF(MODEL,false,false);
 const group=useRef<THREE.Group>(null);
 const {actions,mixer}=useAnimations(animations,group);
 const invalidate=useThree(state=>state.invalidate);
 // Stand the model on y=-1 at HEIGHT units tall, whatever units the source rig used.
 const fit=useMemo(()=>{scene.traverse(o=>{if((o as THREE.Mesh).isMesh)o.frustumCulled=false;});const box=new THREE.Box3().setFromObject(scene);const s=HEIGHT/(box.max.y-box.min.y);return{s,y:-HEIGHT/2-box.min.y*s};},[scene]);
 const walkSpeed=useMemo(()=>travelSpeed(animations.find(a=>a.name==='walk'))*fit.s,[animations,fit.s]);
 const poses=useMemo(()=>createPoses(scene),[scene]);
 const gaze=useMemo(()=>createGaze(scene,createEyes(scene)),[scene]);
 // The cursor anywhere in the window, in page pixels; null once it leaves.
 const seen=useRef<{x:number;y:number;until:number}|null>(null),cursor=useMemo(()=>new THREE.Vector2(),[]);
 useEffect(()=>{
  const see=(event:PointerEvent)=>{seen.current={x:event.clientX,y:event.clientY,until:event.pointerType==='mouse'?Infinity:performance.now()+TAP_MS};};
  const lose=(event:PointerEvent)=>{if(!event.relatedTarget&&event.pointerType==='mouse')seen.current=null;};
  addEventListener('pointermove',see,{passive:true});addEventListener('pointerdown',see,{passive:true});document.addEventListener('pointerout',lose);
  return()=>{removeEventListener('pointermove',see);removeEventListener('pointerdown',see);document.removeEventListener('pointerout',lose);};
 },[]);
 const forearm=useMemo(()=>scene.getObjectByName('mixamorigLeftForeArm')??null,[scene]);
 const lap=useRef({angle:0,done:false}),playing=useRef<THREE.AnimationAction|null>(null);
 useEffect(()=>{onLoad(Object.keys(actions));},[actions,onLoad]);
 useEffect(()=>{
  const base=BASE[clip.name]??clip.name,action=actions[base]??actions.idle;if(!action)return;
  // A clip still playing, even one fading out, carries on (a dodge into a hit). With nothing playing the first clip
  // starts at full strength, since blending in from nothing would show the rig's T-pose. The rest is up to blend().
  const live=playing.current?.isScheduled();
  if(!action.isScheduled()||clip.times!==Infinity)action.reset().setLoop(THREE.LoopRepeat,clip.times).setEffectiveWeight(live?0:1).play();
  playing.current=action;
  action.clampWhenFinished=clip.times!==Infinity;
  action.timeScale=clip.name==='home'?HOME_PACE:base==='walk'?WALK_PACE:base==='block'?0:1;
  lap.current={angle:0,done:false};
  if(still){mixer.update(10);invalidate();}// calm mode: settle into the pose and draw it once
  const done=(event:{action:THREE.AnimationAction})=>{if(event.action===action)onFinished(clip.id);};
  mixer.addEventListener('finished',done);
  return()=>{mixer.removeEventListener('finished',done);};
 },[clip,actions,mixer,still,invalidate,onFinished]);
 const greetAt=useRef(-1);
 useEffect(()=>{greetAt.current=greeting&&!still?performance.now():-1;},[greeting,still]);
 const move=still?'':clip.name;
 // Raises the current clip and lowers the others by the same share, from wherever they are, so the total is always 1.
 // three's own fades start from 0 and 1, which jumps when a change comes during a change.
 const blend=(delta:number)=>{
  const main=playing.current;if(!main)return;
  const from=main.getEffectiveWeight(),to=still?1:Math.min(1,from+delta/FADE);
  for(const action of Object.values(actions)){
   if(!action||action===main||!action.isScheduled())continue;
   if(to===1)action.stop();else action.setEffectiveWeight(action.getEffectiveWeight()*(1-to)/(1-from));
  }
  main.setEffectiveWeight(to);
 };
 useFrame((_,delta)=>{poses.restore();blend(Math.min(delta,.1));},-1);
 // Runs after useAnimations' own frame callback, so the pose is added to the clip's, not replaced by it.
 useFrame(({pointer,viewport,camera,size},frameDelta)=>{
  if(!group.current)return;
  const g=group.current,delta=Math.min(frameDelta,.1),L=lap.current,pos=g.position;
  g.visible=!!playing.current;// hidden until a clip has started: before that it stands in the rig's T-pose
  // Turns the short way round, however many laps it has walked.
  const face=(angle:number)=>{const off=angle-g.rotation.y;g.rotation.y+=Math.atan2(Math.sin(off),Math.cos(off))*(1-Math.exp(-TURN*delta));};
  if(move==='circle'){
   // Starts where it stands and heads right, around a circle whose centre is behind it, squashed to an oval
   // where the view is too narrow for the whole of it.
   const wide=THREE.MathUtils.clamp(viewport.width/2-WALK_ROOM,.05,WALK_RADIUS),dx=wide*Math.cos(L.angle),dz=-WALK_RADIUS*Math.sin(L.angle);
   L.angle+=delta*walkSpeed*WALK_PACE/Math.hypot(dx,dz);
   pos.x=wide*Math.sin(L.angle);pos.z=WALK_RADIUS*(Math.cos(L.angle)-1);
   face(Math.atan2(dx,dz));
  }else if(move==='home'){
   const left=Math.hypot(pos.x,pos.z),step=delta*walkSpeed*HOME_PACE;
   if(left>step){face(Math.atan2(-pos.x,-pos.z));pos.x-=pos.x/left*step;pos.z-=pos.z/left*step;}
   else{pos.x=pos.z=0;if(!L.done){L.done=true;onFinished(clip.id);}}
  }else{
   // Ease back to the spot (e.g. a click mid-lap), facing the visitor, or the cursor when punching.
   pos.x=THREE.MathUtils.damp(pos.x,0,TURN,delta);pos.z=THREE.MathUtils.damp(pos.z,0,TURN,delta);
   face(move==='punch'?SQUARE+pointer.x*AIM:0);
  }
  const t=greetAt.current<0?-1:(performance.now()-greetAt.current)/1000;
  const k=t>=0&&t<GREET_S?Math.sin(Math.PI*t/GREET_S):0;
  pos.y=fit.y+Math.abs(Math.sin(t*Math.PI*2/GREET_S*2))*HOP*k;
  if(still)return;// drawn once, looking straight out
  const at=seen.current&&performance.now()<seen.current.until?seen.current:null;
  if(at)cursor.set((at.x-size.left)/size.width*2-1,1-(at.y-size.top)/size.height*2);
  gaze.look({move,cursor:at&&cursor,camera,delta});
  gaze.settle(poses.apply(move,pointer.x,viewport.width,gaze.turn,TILT*k,delta));
 });
 return <group ref={group} visible={false} position={[0,fit.y,0]} scale={fit.s}><primitive object={scene}/>{forearm&&createPortal(<Watch/>,forearm)}</group>;
}

class Boundary extends Component<{children:ReactNode;onFail:()=>void},{failed:boolean}>{state={failed:false};static getDerivedStateFromError(){return{failed:true};}componentDidCatch(){this.props.onFail();}render(){return this.state.failed?null:this.props.children;}}

// Reports a browser that drops its 3D graphics while the character is up.
function LossWatch({onLost}:{onLost:()=>void}){
 const canvas=useThree(state=>state.gl.domElement);
 useEffect(()=>{canvas.addEventListener('webglcontextlost',onLost);return()=>canvas.removeEventListener('webglcontextlost',onLost);},[canvas,onLost]);
 return null;
}

const has3D=()=>{const gl=document.createElement('canvas').getContext('webgl2');gl?.getExtension('WEBGL_lose_context')?.loseContext();return!!gl;};

export default function CharacterStage({active,still,onLost,...props}:Props&{onLost:()=>void}){
 const [supported]=useState(has3D);
 useEffect(()=>{if(!supported)onLost();},[supported,onLost]);
 if(!supported)return null;
 return <Boundary onFail={onLost}><Canvas frameloop={!active?'never':still?'demand':'always'} camera={{position:[0,.1,4.6],fov:30}} dpr={[1,1.75]} gl={{alpha:true,antialias:true,powerPreference:'low-power'}}>
  <hemisphereLight args={['#ffffff','#5a5068',1.1]}/><directionalLight position={[2,4,3]} intensity={1.6}/><Environment/>
  <LossWatch onLost={onLost}/>
  <Suspense fallback={null}><Model still={still} {...props}/></Suspense>
 </Canvas></Boundary>;
}
