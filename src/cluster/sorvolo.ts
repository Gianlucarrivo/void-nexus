import {mayFly} from './flight';
import {options} from './options';
import {scene} from './scene';

export function sorvolo(blocked:()=>boolean,onTakeOver:()=>void){
 let last=performance.now(),running=false,escaped=false;
 const held=new Set<number>();
 const canvas=window.document.querySelector('canvas')!;
 const lifetime=new AbortController(),{signal}=lifetime;
 let grab:{id:number,x:number,y:number,limit:number}|undefined;
 const start=()=>{
   if(running||window.document.hidden||!scene.beginFlight())return;
   running=true;window.document.body.classList.add('flying');
 };
 const finish=()=>{
   running=false;scene.endFlight();window.document.body.classList.remove('flying');
 };
 const activity=(e:Event)=>{
   last=performance.now();
   if(e instanceof PointerEvent){
     if(e.type==='pointerdown')held.add(e.pointerId);
     if(e.type==='pointerup'||e.type==='pointercancel')held.delete(e.pointerId);
   }
   if(e instanceof KeyboardEvent&&e.key==='Escape'){
     if(e.type==='keyup'){escaped=false;return}
     if(running||(escaped&&e.repeat)){
       e.preventDefault();e.stopImmediatePropagation();
       escaped=true;
       if(running)finish();
       return;
     }
   }
   if(!running&&!grab)return;
   // Capture until the threshold. Subsequent moves go straight to the canvas.
   e.stopImmediatePropagation();
   if(e.cancelable&&!(e instanceof KeyboardEvent&&(e.ctrlKey||e.metaKey)))e.preventDefault();
   if(!(e instanceof PointerEvent))return;
   if(e.type==='pointerdown'&&!grab&&e.button===0){
     grab={id:e.pointerId,x:e.clientX,y:e.clientY,limit:e.pointerType==='touch'?12:8};
     if(canvas.hasPointerCapture(e.pointerId)===false&&e.isTrusted)canvas.setPointerCapture(e.pointerId);
   }
   if(!grab||e.pointerId!==grab.id)return;
   if(running&&(e.type==='pointermove'||e.type==='pointerup')&&
      Math.hypot(e.clientX-grab.x,e.clientY-grab.y)>=grab.limit){
     running=false;grab=undefined;
     scene.takeOver(e);onTakeOver();window.document.body.classList.remove('flying');
   }
   if(e.type==='pointercancel'||e.type==='pointerup')grab=undefined;
 };
 for(const name of ['keydown','keyup','pointerdown','pointermove','pointerup','pointercancel','wheel','input'])
  window.addEventListener(name,activity,{capture:true,passive:false,signal});
 const suspend=()=>{held.clear();grab=undefined;escaped=false;last=performance.now()};
 window.addEventListener('blur',suspend,{signal});
 window.document.addEventListener('visibilitychange',suspend,{signal});
 matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',suspend,{signal});
 const timer=window.setInterval(()=>{
   if(!canvas.isConnected){window.clearInterval(timer);lifetime.abort();return}
   if(running)return;
   const now=performance.now();
   const busy=window.document.hidden||!innerWidth||!innerHeight||held.size>0||blocked()||!scene.canFly();
   if(mayFly(options.idle,now-last,busy))start();
   else if(busy)last=now;
 },500);
 return start;
}
