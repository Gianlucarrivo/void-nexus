import {seed,clamp,tau} from './sky';

interface Point { branchGain?:number;x:number;y:number;root:string;ancestry:string[];v:{id:string} }
interface Edge { a:Point;b:Point }
type Flight={from:string;to:string;rootA:string;rootB:string;t:number;x:number;y:number};
export function rockets(edges:Edge[]){
 // Partition shuffled links into lanes. A lane changes destination only on arrival.
 const rand=seed(30113),all=edges.slice();
 for(let i=all.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[all[i],all[j]]=[all[j],all[i]]}
 let lastFolder='',lastNote='',limit=Infinity;
 function visible({a,b}:Edge){
   if(lastNote)return a.v.id===lastNote||b.v.id===lastNote;
   return !lastFolder||(a.ancestry.includes(lastFolder)&&b.ancestry.includes(lastFolder));
 }
 const flights:Flight[]=[];
 const lanes:{index:number;start:number;duration:number}[]=[];
 // Freeze the duration at launch. A camera move must never rewind a packet.
 function duration(edge:Edge,lane:number){
   const distance=Math.hypot(edge.b.x-edge.a.x,edge.b.y-edge.a.y);
   return (.32+.045*(lane%6))*clamp(Math.sqrt(distance/300),.29,1.35);
 }
 function draw(g:CanvasRenderingContext2D,clock:number,folder:string,note:string,quantity:number,ink:string,halo:HTMLCanvasElement,mobile:boolean){
   flights.length=0;
   if(!quantity){lanes.length=0;return}
   if(folder!==lastFolder||note!==lastNote){
    // Selection only masks the global schedule. Even hidden lanes keep
    // advancing, so returning to the map does not relaunch the fleet.
    lastFolder=folder;lastNote=note;
    const count=folder||note?all.reduce((n,e)=>n+Number(visible(e)),0):0;
    limit=folder||note?Math.min(mobile?5:8,Math.ceil(Math.sqrt(count))):Infinity;
   }
   const n=Math.min(quantity,all.length);
   if(lanes.length!==n)lanes.length=0;
   for(let i=0;i<n;i++){
     let lane=lanes[i];
     if(!lane||clock<lane.start){
       const length=duration(all[i],i);
       lane=lanes[i]={index:i,start:clock-((.37+i*.618033989)%1)*length,duration:length};
     }
     if(clock-lane.start>=lane.duration){
       lane.start+=lane.duration;
       lane.index=lane.index+n<all.length?lane.index+n:i;
       lane.duration=duration(all[lane.index],i);
       // A hidden map may resume after many cycles. Never replay a backlog.
       if(clock-lane.start>=lane.duration)lane.start=clock;
     }
     const t=(clock-lane.start)/lane.duration;
     if(flights.length>=limit||!visible(all[lane.index]))continue;
     const {a,b}=all[lane.index];
     const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
     // A straight chord between current projections. No orbital curve or synthetic endpoints.
     const x=a.x+dx*t,y=a.y+dy*t;
     flights.push({from:a.v.id,to:b.v.id,rootA:a.root,rootB:b.root,t,x,y});
     if(d<1)continue;
     // A short exposure catches only the last part of the path. On
     // arrival the wake contracts into the destination instead of blinking.
     const len=Math.min(t,.28,(mobile?22:32)/d,(1-t)*1.6);
     const fade=clamp(Math.min(t*12,(1-t)*16));
     const energy=fade*fade*(3-2*fade)*clamp(d/12)*Math.min(1,a.branchGain??1,b.branchGain??1);
     if(energy<=0)continue;
     const tx=x-dx*len,ty=y-dy*len;
     const tail=g.createLinearGradient(tx,ty,x,y);
     tail.addColorStop(0,ink+'00');tail.addColorStop(.54,ink+'10');
     tail.addColorStop(.84,ink+'48');tail.addColorStop(1,ink+'ed');
     g.strokeStyle=tail;g.lineWidth=mobile?.63:.74;g.globalAlpha=energy*.77;
     g.beginPath();g.moveTo(tx,ty);g.lineTo(x,y);g.stroke();
     const glow=mobile?3.2:4.2;
     g.globalAlpha=energy*.42;g.drawImage(halo,x-glow,y-glow,glow*2,glow*2);
     g.globalAlpha=energy*.94;g.fillStyle='#fffcf6';g.beginPath();g.arc(x,y,mobile?.56:.71,0,tau);g.fill();
   }
 }
 return {draw,flights};
}
