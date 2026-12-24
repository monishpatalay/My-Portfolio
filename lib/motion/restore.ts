import {getLenis} from './loop';
// The browser's own scroll restoration loses to the reset on route changes (MotionRoot), so Back and
// Forward put the reader back themselves.
// The pinned rail, images and fonts can still move the page for a moment, so the position is held this long.
const HOLD_MS=900;
const TAKEOVER=['wheel','touchstart','pointerdown','keydown'];
// ponytail: kept per path, in memory; key by history entry if one page ever needs two positions.
const left=new Map<string,number>();
let back:{path:string;top:number}|null=null,holding=false;
export function trackScroll():()=>void {
 const save=()=>{if(!back&&!holding)left.set(location.pathname,scrollY);};
 // The address changes before the page does, so nothing is saved from here until the new page is in place.
 const pop=()=>{const top=left.get(location.pathname);back=top===undefined?null:{path:location.pathname,top};};
 addEventListener('scroll',save,{passive:true});addEventListener('popstate',pop);
 return()=>{removeEventListener('scroll',save);removeEventListener('popstate',pop);};
}
// Returns a cancel function if this page was reached with Back or Forward, or null for a normal visit.
export function restoreScroll(path:string):(()=>void)|null {
 const target=back;back=null;
 if(target?.path!==path)return null;
 const until=performance.now()+HOLD_MS;let frame=0;holding=true;
 const stop=()=>{cancelAnimationFrame(frame);holding=false;for(const type of TAKEOVER)removeEventListener(type,stop,true);};
 const hold=()=>{
  if(Math.abs(scrollY-target.top)>1){scrollTo(0,target.top);getLenis()?.scrollTo(target.top,{immediate:true,force:true});}
  if(performance.now()<until)frame=requestAnimationFrame(hold);else stop();
 };
 for(const type of TAKEOVER)addEventListener(type,stop,{capture:true,passive:true});
 hold();
 return stop;
}
