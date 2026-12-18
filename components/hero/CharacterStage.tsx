/* eslint-disable react-hooks/immutability -- three.js objects (actions, bones, refs) are mutated per frame by design. */
'use client';
import {Component,Suspense,useEffect,useMemo,useRef,type ReactNode} from 'react';
import {Canvas,useFrame,useThree} from '@react-three/fiber';
import {useAnimations,useGLTF} from '@react-three/drei';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';

// Built by scripts/build-character.mjs from the Mixamo files in "3d char/".
const MODEL='/models/character.glb';
const HEIGHT=2,FADE=.35;
// The greeting is a cheerful head tilt and a couple of small hops, layered on top of whichever clip plays.
const GREET_S=1.8,TILT=.22,HOP=.05;
// Clips that travel (walk, walk back) are played in place and the body is moved by code instead, at the
// clip's own speed so the feet don't slide. The bored lap is a small circle at a slightly slow pace.
const WALK_RADIUS=.45,WALK_PACE=.8,TURN=6,TAU=Math.PI*2;
const inPlace=new WeakSet<THREE.AnimationClip>();

// times: how many plays before 'finished' fires (Infinity loops).
// path: how the body travels: a lap of the circle, straight back from the visitor, or home to its spot.
export type Clip={name:string;times:number;id:number;path?:'circle'|'back'|'home'};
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

function Model({clip,greeting,still,onLoad,onFinished}:Omit<Props,'active'>){
 const {scene,animations}=useGLTF(MODEL,false,false);
 const group=useRef<THREE.Group>(null);
 const {actions,mixer}=useAnimations(animations,group);
 const invalidate=useThree(state=>state.invalidate);
 // Stand the model on y=-1 at HEIGHT units tall, whatever units the source rig used.
 const fit=useMemo(()=>{scene.traverse(o=>{if((o as THREE.Mesh).isMesh)o.frustumCulled=false;});const box=new THREE.Box3().setFromObject(scene);const s=HEIGHT/(box.max.y-box.min.y);return{s,y:-HEIGHT/2-box.min.y*s};},[scene]);
 const head=useMemo(()=>scene.getObjectByName('mixamorigHead')??null,[scene]);
 const speed=useMemo(()=>({walk:travelSpeed(animations.find(a=>a.name==='walk'))*fit.s,back:travelSpeed(animations.find(a=>a.name==='back'))*fit.s}),[animations,fit.s]);
 const lap=useRef({angle:0,done:false});
 useEffect(()=>{onLoad(Object.keys(actions));},[actions,onLoad]);
 useEffect(()=>{
  const action=actions[clip.name]??actions.idle;if(!action)return;
  action.reset().setLoop(THREE.LoopRepeat,clip.times).fadeIn(FADE).play();
  action.clampWhenFinished=clip.times!==Infinity;
  action.timeScale=clip.name==='walk'?WALK_PACE:1;
  lap.current={angle:0,done:false};
  if(still){mixer.update(10);invalidate();}// calm mode: settle into the pose and draw it once
  const done=(event:{action:THREE.AnimationAction})=>{if(event.action===action)onFinished(clip.id);};
  mixer.addEventListener('finished',done);
  return()=>{mixer.removeEventListener('finished',done);action.fadeOut(FADE);};
 },[clip,actions,mixer,still,invalidate,onFinished]);
 const greetAt=useRef(-1);
 useEffect(()=>{greetAt.current=greeting&&!still?performance.now():-1;},[greeting,still]);
 const path=still?undefined:clip.path;
 // Runs after useAnimations' own frame callback, so the tilt is added to the clip's pose, not replaced by it.
 useFrame((_,frameDelta)=>{
  if(!group.current)return;
  const g=group.current,delta=Math.min(frameDelta,.1),L=lap.current,pos=g.position;
  const arrive=()=>{if(!L.done){L.done=true;onFinished(clip.id);}};
  if(path==='circle'){
   // Starts where it stands and heads right, around a circle whose centre is behind it, back to the start.
   L.angle=Math.min(TAU,L.angle+delta*speed.walk*WALK_PACE/WALK_RADIUS);
   pos.x=WALK_RADIUS*Math.sin(L.angle);pos.z=WALK_RADIUS*(Math.cos(L.angle)-1);
   g.rotation.y=Math.atan2(Math.cos(L.angle),-Math.sin(L.angle));
   if(L.angle===TAU)arrive();
  }else if(path==='back'){
   // Faces the visitor and steps back while the clip runs; the clip's own 'finished' ends it.
   if(actions.back?.isRunning())pos.z-=delta*speed.back;
   g.rotation.y=THREE.MathUtils.damp(g.rotation.y,0,TURN,delta);
  }else if(path==='home'){
   const dx=-pos.x,dz=-pos.z,left=Math.hypot(dx,dz),step=delta*speed.walk*WALK_PACE;
   if(left<=step){pos.x=0;pos.z=0;arrive();}else{pos.x+=dx/left*step;pos.z+=dz/left*step;g.rotation.y=Math.atan2(dx,dz);}
  }else{
   // Ease back to the spot, facing the visitor (e.g. a click mid-lap).
   pos.x=THREE.MathUtils.damp(pos.x,0,TURN,delta);pos.z=THREE.MathUtils.damp(pos.z,0,TURN,delta);
   g.rotation.y=THREE.MathUtils.damp(g.rotation.y,0,TURN,delta);
  }
  const t=greetAt.current<0?-1:(performance.now()-greetAt.current)/1000;
  const k=t>=0&&t<GREET_S?Math.sin(Math.PI*t/GREET_S):0;
  pos.y=fit.y+Math.abs(Math.sin(t*Math.PI*2/GREET_S*2))*HOP*k;
  if(head)head.rotation.z+=TILT*k;
 });
 return <group ref={group} position={[0,fit.y,0]} scale={fit.s}><primitive object={scene}/></group>;
}

class Boundary extends Component<{children:ReactNode},{failed:boolean}>{state={failed:false};static getDerivedStateFromError(){return{failed:true};}render(){return this.state.failed?null:this.props.children;}}

export default function CharacterStage({active,still,...props}:Props){
 return <Boundary><Canvas frameloop={!active?'never':still?'demand':'always'} camera={{position:[0,.1,4.6],fov:30}} dpr={[1,1.75]} gl={{alpha:true,antialias:true,powerPreference:'low-power'}}>
  <hemisphereLight args={['#ffffff','#5a5068',1.1]}/><directionalLight position={[2,4,3]} intensity={1.6}/><Environment/>
  <Suspense fallback={null}><Model still={still} {...props}/></Suspense>
 </Canvas></Boundary>;
}
