import {seed,clamp,tau} from './sky';

interface Point { branchGain?:number;x:number;y:number;root:string;ancestry:string[];v:{id:string} }
interface Edge { a:Point;b:Point }
type Flight={from:string;to:string;rootA:string;rootB:string;t:number;x:number;y:number};
export function rockets(edges:Edge[]){
 // Partition shuffled links into lanes. A lane changes destination only on arrival.
 const rand=seed(30113),all=edges.slice();
 for(let i=all.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[all[i],all[j]]=[all[j],all[i]]}
 let active=all,lastFolder='',lastNote='';
 const flights:Flight[]=[];
 function draw(g:CanvasRenderingContext2D,clock:number,folder:string,note:string,quantity:number,ink:string,halo:HTMLCanvasElement,mobile:boolean){
   flights.length=0;
   if(!quantity)return;
   if(folder!==lastFolder||note!==lastNote){
    lastFolder=folder;lastNote=note;
    active=note?all.filter(({a,b})=>a.v.id===note||b.v.id===note)
      :folder?all.filter(({a,b})=>a.ancestry.includes(folder)&&b.ancestry.includes(folder)):all;
   }
   const n=Math.min(quantity,active.length);
   for(let i=0;i<n;i++){
     const phase=(.37+i*.618033989)%1,cycle=clock/(.32+.045*(i%6))+phase;
     const t=cycle%1,slots=1+Math.floor((active.length-1-i)/n);
     const {a,b}=active[i+n*(Math.floor(cycle)%slots)];
     const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
     // A straight chord between current projections. No orbital curve or synthetic endpoints.
     const x=a.x+dx*t,y=a.y+dy*t;
     flights.push({from:a.v.id,to:b.v.id,rootA:a.root,rootB:b.root,t,x,y});
     if(d<1)continue;
     const len=Math.min(t,.28,(mobile?22:32)/d),energy=clamp(Math.min(t,1-t)*9)*clamp(d/24)*Math.min(1,a.branchGain??1,b.branchGain??1);
     const tail=g.createLinearGradient(x-dx*len,y-dy*len,x,y);
     tail.addColorStop(0,ink+'00');tail.addColorStop(.43,ink+'3d');tail.addColorStop(.82,ink+'8f');tail.addColorStop(1,ink+'eb');
     g.strokeStyle=tail;g.lineWidth=mobile?.73:.88;g.globalAlpha=energy*.78;
     g.beginPath();g.moveTo(x-dx*len,y-dy*len);g.lineTo(x,y);g.stroke();
     g.globalAlpha=energy*.48;g.drawImage(halo,x-6,y-6,12,12);
     g.globalAlpha=energy*.78;g.fillStyle='#f6fbff';g.beginPath();g.arc(x,y,mobile?.69:.89,0,tau);g.fill();
   }
 }
 return {draw,flights};
}
