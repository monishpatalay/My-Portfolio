'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import dynamic from 'next/dynamic';
import gsap from 'gsap';
import {useMotionMode} from '@/lib/motion/governor';
import {dur} from '@/lib/motion/tokens';
import type {Clip} from './CharacterStage';
import styles from './HeroCharacter.module.css';
const CharacterStage=dynamic(()=>import('./CharacterStage'),{ssr:false});

// On load: "Hi" with a wave, then it talks the visitor down the page, then idles.
const GREET_MS=1800,TALK_MS=3600,HOLD_MS=1600;
// On click: a body block, then a short flurry of punches.
const PUNCH_AFTER_MS=1000,PUNCHES=3;
// Left alone and idle for 3–5 s, it walks a lap of a small circle.
const BORED_MIN_MS=3000,BORED_MAX_MS=5000;
const LINES={hi:'Hi! 😊',scroll:'Scroll down to know more about me.'};
const IDLE={name:'idle',times:Infinity};
// While the chat is open it ducks below its floor line. The clip rises as fast as the body sinks, so the
// line stays put; the other sides are loose to spare the bubble. No scale: the canvas would resize to it.
const SINK=45,floor=(sunk:number)=>`inset(-20% -20% ${sunk}% -20%)`;

export default function HeroCharacter(){
 const still=useMotionMode().mode==='calm';
 const box=useRef<HTMLDivElement>(null),seq=useRef(0),current=useRef('idle');
 // Clip timers are cancelled by a hover or click; the speech bubble keeps its own schedule.
 const clipTimers=useRef<number[]>([]),lineTimers=useRef<number[]>([]);
 const [visible,setVisible]=useState(false),[ready,setReady]=useState(false),[away,setAway]=useState(false);
 const [clip,setClipState]=useState<Clip>({...IDLE,id:0}),[line,setLine]=useState<keyof typeof LINES|null>(null),[greeting,setGreeting]=useState(false);
 const setClip=useCallback((next:Omit<Clip,'id'>)=>{current.current=next.name;setClipState({...next,id:++seq.current});},[]);
 useEffect(()=>{const el=box.current,clips=clipTimers.current,lines=lineTimers.current;if(!el)return;// Visible means on screen and not fully covered by the next stacked panel (StackPanels sets data-covered).
 let onScreen=false;const panel=el.closest('[data-stack]');const sync=()=>setVisible(onScreen&&!panel?.hasAttribute('data-covered'));const io=new IntersectionObserver(([entry])=>{onScreen=entry.isIntersecting;sync();});io.observe(el);const mo=new MutationObserver(sync);if(panel)mo.observe(panel,{attributes:true,attributeFilter:['data-covered']});return()=>{io.disconnect();mo.disconnect();[...clips.splice(0),...lines.splice(0)].forEach(clearTimeout);};},[]);
 // Chat flags itself open on <html>.
 useEffect(()=>{
  const el=box.current,root=document.documentElement;if(!el)return;
  const sync=(instant=false)=>{
   const open=root.hasAttribute('data-chat-open');
   if(!open)setAway(false);
   const body=still?{}:{yPercent:open?SINK:0,clipPath:floor(open?SINK:0)};
   if(!still&&!el.style.clipPath)gsap.set(el,{clipPath:floor(0)});
   gsap.to(el,{...body,autoAlpha:open?0:1,duration:instant?0:still?dur.fast:open?dur.mid:dur.slow,delay:open||instant?0:dur.micro,ease:open?'power2.in':'back.out(1.2)',overwrite:true,
    onComplete:()=>{if(open)setAway(true);else gsap.set(el,{clearProps:'all'});}});
  };
  if(root.hasAttribute('data-chat-open'))sync(true);
  const mo=new MutationObserver(()=>sync());mo.observe(root,{attributes:true,attributeFilter:['data-chat-open']});
  return()=>{mo.disconnect();gsap.killTweensOf(el);gsap.set(el,{clearProps:'all'});};
 },[still]);
 useEffect(()=>{
  if(still||!ready||clip.name!=='idle')return;
  const id=window.setTimeout(()=>setClip({name:'walk',times:Infinity,path:'circle'}),BORED_MIN_MS+Math.random()*(BORED_MAX_MS-BORED_MIN_MS));
  return()=>clearTimeout(id);
 },[clip,ready,still,setClip]);
 const later=(timers:number[],ms:number,run:()=>void)=>timers.push(window.setTimeout(run,ms));
 const greet=useCallback((names:string[])=>{
  if(seq.current)return;// once per page view (effects run twice in dev)
  const wave=names.includes('wave');
  setReady(true);setLine('hi');setGreeting(true);setClip(wave?{name:'wave',times:1}:IDLE);
  later(clipTimers.current,GREET_MS,()=>{setGreeting(false);setClip({name:'talk',times:Infinity});});
  later(clipTimers.current,GREET_MS+TALK_MS,()=>setClip(IDLE));
  later(lineTimers.current,GREET_MS,()=>setLine('scroll'));
  later(lineTimers.current,GREET_MS+TALK_MS+HOLD_MS,()=>setLine(null));
 },[setClip]);
 // Nobody would see the greeting behind the loader, so it waits for that to finish (Preloader).
 const onLoad=useCallback((names:string[])=>{
  if(document.querySelector('[data-preloader]')&&document.documentElement.dataset.intro!=='seen')addEventListener('intro-done',()=>greet(names),{once:true});
  else greet(names);
 },[greet]);
 // After stepping back from the cursor it walks home to its spot; anything else settles into idle.
 const onFinished=useCallback((id:number)=>{if(id===seq.current)setClip(current.current==='back'?{name:'walk',times:Infinity,path:'home'}:IDLE);},[setClip]);
 const interrupt=()=>{clipTimers.current.splice(0).forEach(clearTimeout);setGreeting(false);};
 const stepBack=()=>{
  if(still||!ready||current.current!=='idle'&&current.current!=='talk'&&current.current!=='walk')return;// not mid-block, -punch or -retreat
  if(current.current==='walk'&&clip.path==='home')return;
  interrupt();setClip({name:'back',times:1,path:'back'});
 };
 const fight=()=>{
  if(still)return;
  interrupt();setClip({name:'block',times:1});
  later(clipTimers.current,PUNCH_AFTER_MS,()=>setClip({name:'punch',times:PUNCHES}));
 };
 return <div ref={box} className={styles.character} data-ready={ready?'':undefined}>
  <div className={styles.stage} role={still?undefined:'button'} tabIndex={still?undefined:0} aria-label={still?undefined:'Make the character block and punch'}
   onPointerEnter={event=>{if(event.pointerType==='mouse')stepBack();}} onClick={fight}
   onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();fight();}}}>
   <CharacterStage clip={clip} greeting={greeting} active={visible&&!away} still={still} onLoad={onLoad} onFinished={onFinished}/>
  </div>
  {line&&<p className={styles.bubble} key={line}>{LINES[line]}</p>}
 </div>;
}
