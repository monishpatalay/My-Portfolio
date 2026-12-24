'use client';
import {useCallback,useEffect,useRef,useState,type PointerEvent} from 'react';
import dynamic from 'next/dynamic';
import gsap from 'gsap';
import {useMotionMode} from '@/lib/motion/governor';
import {dur} from '@/lib/motion/tokens';
import type {Clip} from './CharacterStage';
import styles from './HeroCharacter.module.css';
const CharacterStage=dynamic(()=>import('./CharacterStage'),{ssr:false});

// On load: "Hi" with a wave, then it talks the visitor down the page, then idles.
// The talk clip runs 3.37s and jumps where it repeats, so it must have faded out by then.
const GREET_MS=1800,TALK_MS=3000,HOLD_MS=2200;
// On the first hover it dodges for this long, then not again until it is hit.
const DODGE_MS=1500;
// On click: it reels as if punched, then punches back at the cursor.
const HIT_MS=750;
// After BORED_MS idle with no scroll, pointer or key, it checks its watch, then paces in circles until something moves.
const BORED_MS=3000,WATCH_MS=2300;
const ACTIVITY=['pointermove','pointerdown','wheel','touchmove','scroll','keydown'];
const LINES={hi:'Hi! 😊',scroll:'Scroll down to know more about me.'};
const IDLE={name:'idle',times:Infinity},DODGE={name:'dodge',times:Infinity},PUNCH={name:'punch',times:1},HIT={name:'hit',times:Infinity};
const WATCH={name:'watch',times:Infinity},CIRCLE={name:'circle',times:Infinity},HOME={name:'home',times:Infinity};
// While the chat is open it ducks below its floor line. The clip rises as fast as the body sinks, so the
// line stays put; the other sides are loose to spare the bubble. No scale: the canvas would resize to it.
const SINK=45,floor=(sunk:number)=>`inset(-20% -20% ${sunk}% -20%)`;

export default function HeroCharacter(){
 // Without 3D graphics a picture stands in for it, so there is nothing to animate or punch.
 const [lost,setLost]=useState(false);const onLost=useCallback(()=>setLost(true),[]);
 const still=useMotionMode().mode==='calm'||lost;
 const box=useRef<HTMLDivElement>(null),seq=useRef(0),current=useRef('idle'),hovered=useRef(false),dodged=useRef(false),pointerAt=useRef('');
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
  const next=({idle:[WATCH,BORED_MS],watch:[CIRCLE,WATCH_MS],circle:null} as const)[clip.name as 'idle'|'watch'|'circle'];
  if(still||!ready||next===undefined)return;
  let id=0;
  const wait=()=>{clearTimeout(id);if(next)id=window.setTimeout(()=>hovered.current?wait():setClip(next[0]),next[1]);};// not bored while the cursor is on it
  const moved=(event:Event)=>{
   // Browsers repeat the last pointermove when the page shifts under a resting cursor.
   if(event.type==='pointermove'){const {clientX,clientY}=event as MouseEvent,at=`${clientX},${clientY}`;if(at===pointerAt.current)return;pointerAt.current=at;}
   if(current.current==='idle')wait();
   else if(current.current==='watch')setClip(IDLE);
   else if(current.current==='circle')setClip(HOME);
  };
  wait();for(const type of ACTIVITY)addEventListener(type,moved,{capture:true,passive:true});
  return()=>{clearTimeout(id);for(const type of ACTIVITY)removeEventListener(type,moved,{capture:true});};
 },[clip,ready,still,setClip]);
 useEffect(()=>{
  if(clip.name!=='dodge')return;
  dodged.current=true;
  const id=setTimeout(()=>setClip(IDLE),DODGE_MS);
  return()=>clearTimeout(id);
 },[clip,setClip]);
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
 // Everything settles into idle, or into dodging if the cursor is there and it has a dodge left.
 const onFinished=useCallback((id:number)=>{if(id===seq.current)setClip(hovered.current&&!dodged.current?DODGE:IDLE);},[setClip]);
 const interrupt=()=>{clipTimers.current.splice(0).forEach(clearTimeout);setGreeting(false);};
 const hover=(event:PointerEvent)=>{
  if(event.pointerType!=='mouse')return;
  hovered.current=true;
  if(still||!ready||dodged.current||!['idle','talk','watch'].includes(current.current))return;// already dodged, fighting or walking home
  interrupt();setClip(DODGE);
 };
 const leave=()=>{hovered.current=false;if(current.current==='dodge')setClip(IDLE);};
 const fight=()=>{
  if(still||!ready||current.current==='hit')return;// already reeling
  dodged.current=false;interrupt();setClip(HIT);
  later(clipTimers.current,HIT_MS,()=>setClip(PUNCH));
 };
 return <div ref={box} className={styles.character} data-ready={ready?'':undefined} data-lost={lost?'':undefined}>
  <div className={styles.stage} role={still?undefined:'button'} tabIndex={still?undefined:0} aria-label={still?undefined:'Punch the character'}
   onPointerEnter={hover} onPointerMove={hover} onPointerLeave={leave} onClick={fight}
   onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();fight();}}}>
   <CharacterStage clip={clip} greeting={greeting} active={visible&&!away&&!lost} still={still} onLost={onLost} onLoad={onLoad} onFinished={onFinished}/>
  </div>
  {line&&<p className={styles.bubble} key={line}>{LINES[line]}</p>}
 </div>;
}
