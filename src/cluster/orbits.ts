import {stableHash} from '../core/graph';
import type {CelestialNode} from '../types';
import {seed,tau} from './sky';

export type System={folder:string;root:string;angle:number;radius:number;z:number;size:number};
export type Star={system:System;u:number;vLocal:number;v:CelestialNode;root:string;ancestry:string[];offset:number;radial:number;z:number;phase:number;lum:number};
export type Sector={angle:number;arc:number};

// A sparse spatial hash keeps placement local, even across sector boundaries.
// This is built only when the vault changes, never during animation.
function spacingMap(gap:number){
 const cells=new Map<number,{x:number;y:number}[]>();
 const stride=2*Math.ceil(2/gap)+3;
 function score(x:number,y:number,insert=false){
  const key=Math.floor(x/gap)*stride+Math.floor(y/gap);
  if(insert){
   const cell=cells.get(key)??[];
   cell.push({x,y});cells.set(key,cell);
   return 0;
  }
  let best=gap*gap;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const cell=cells.get(key+i*stride+j);
   if(cell)for(const p of cell)best=Math.min(best,(x-p.x)**2+(y-p.y)**2);
  }
  return best;
 }
 return score;
}

// Allocate azimuth by population. Sublinear weights reserve enough room for
// tiny folders. Keep the ordering stable when a folder overtakes its neighbour.
export function planOrbits(roots:CelestialNode[],children:Map<string,string[]>,byId:Map<string,CelestialNode>,previous?:Map<string,Sector>,links?:Map<string,Set<string>>){
 const stars:Star[]=[],sectors=new Map<string,Sector>();
 const active=roots.filter(n=>n.totalNotes);
 const order=new Map(Array.from(previous?.keys()??[],(id,i)=>[id,i]));
 // Interleave large and small clusters to leave space for short arcs' labels.
 const ring=[...active];
 // Balance the two largest sectors across the centre, then insert
 // smaller groups on alternating sides of that axis.
 const left:CelestialNode[]=[],right:CelestialNode[]=[];
 for(let i=2;i<active.length;i++)(i%2?right:left).push(active[i]);
 if(active.length>2)ring.splice(1,active.length-1,...left,active[1],...right.reverse());
 ring.sort((a,b)=>(order.get(a.id)??order.size)-(order.get(b.id)??order.size));
 const weights=ring.map(n=>n.totalNotes**.83);
 // A tiny sector between two populous neighbours should be able to
 // hold a folder and its title on the same orbit. Share only the excess
 // arc by population, rather than pushing the small group outwards.
 const minimum=Math.min(.39,tau*.72/ring.length);
 let available=tau,total=weights.reduce((a,b)=>a+b,0);
 for(const w of [...weights].sort((a,b)=>a-b)){
   if(w*available>=minimum*total)break;
   available-=minimum;total-=w;
 }
 const count=ring.reduce((sum,n)=>sum+n.totalNotes,0);
 const gap=Math.min(.55,8/Math.sqrt(Math.max(1,count)));
 const spacing=spacingMap(gap);
 let start=0;
 for(const [i,n] of ring.entries()){
  const arc=Math.max(minimum,available*weights[i]/total);
  if(!i)start=.17-arc*.5;
  sectors.set(n.id,{angle:start+arc*.5,arc});
  start+=arc;
  let j=0;
  // Population per radian accounts for space already assigned to this folder.
  // Saturate outward growth so dense vaults stay navigable on narrow screens.
  const load=n.totalNotes*tau/arc;
  const outer=1.12+.48*load/(load+360);
  // Sample broad, staggered lanes with gaps between local systems.
  function place(batch:CelestialNode[],path:string[],folder:string){
   const key=folder?byId.get(folder)!.path:batch[0].path;
   const rand=seed(stableHash(key+'|centre'));
   const middle=(j+batch.length/2)/n.totalNotes-.5;
   const wedge=arc*.94;
   const jitter=Math.min(.40,wedge*.36,wedge*batch.length/n.totalNotes*2.7);
   const size=Math.min(.218,(.06+.039*Math.sqrt(batch.length))*Math.min(1,Math.sqrt(450/count)));
   // Probe the shared orbit first. Only move to another belt if
   // nearby angular slots are already occupied by another system.
   const far=outer-size*.65;
   const inner=.64+.078*Math.sin(sectors.get(n.id)!.angle*3+middle*wedge*3);
   const preferInner=rand()<.52;
   const belts=preferInner?[.93,inner,far]:[.93,far,inner];
   let angle=0,radius=0,x=0,y=0,best=-1;
   for(let k=0;k<24;k++){
    const a=middle*wedge+(rand()-.5)*jitter;
    const theta=sectors.get(n.id)!.angle+a;
    const r=Math.min(outer-size*.36,Math.max(.54,belts[Math.floor(k/8)]+(rand()-.5)*(k<8?.14:.24)));
    const px=r*Math.cos(theta),py=r*Math.sin(theta);
    const score=spacing(px,py);
    if(score>best){best=score;angle=a;radius=r;x=px;y=py}
    if(best>=gap*gap*.86)break;
   }
   spacing(x,y,true);
   const system:System={root:n.id,folder,angle,radius,size,z:(rand()-.5)*.36};
   // When there is no folder star the most linked real page is the centre.
   // No synthetic page or relationship is inserted into the graph.
   const centre=folder?undefined:batch.reduce((a,b)=>
    (links?.get(b.id)?.size??0)>(links?.get(a.id)?.size??0)?b:a);
   const localGap=size*1.03/Math.sqrt(batch.length);
   const local=spacingMap(localGap);
   local(0,0,true);
   const aspect=.47+.52*rand(),turn=rand()*tau;
   for(const v of batch){
    const random=seed(stableHash(v.path+'|satellite'));
    const phase=random()*tau,lum=random()**2;
    let u=0,vLocal=0,score=-1;
    if(v!==centre){
     for(let k=0;k<14;k++){
      const a=random()*tau,d=size*(.21+.79*random()**.76);
      const dx=d*Math.cos(a),dy=d*Math.sin(a)*aspect;
      const sx=dx*Math.cos(turn)-dy*Math.sin(turn),sy=dx*Math.sin(turn)+dy*Math.cos(turn);
      const q=local(sx,sy);
      if(q>score){score=q;u=sx;vLocal=sy}
      if(q>=localGap*localGap)break;
     }
     local(u,vLocal,true);
    }
    const radial=Math.hypot(radius+u,vLocal);
    const offset=angle+Math.atan2(vLocal,radius+u);
    stars.push({v,root:n.id,ancestry:[...path,v.id],system,u,vLocal,radial,offset,
     z:(random()-.5)*size*.62,phase,lum});
   }
   j+=batch.length;
  }
  function visit(parent:string,path:string[]){
   const members=(children.get(parent)??[]).map(id=>byId.get(id)!);
   members.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
   const direct=members.filter(v=>v.kind==='note');
   // Split large flat folders into small neighbourhoods. Give each physical
   // subfolder just one selectable sun, even when it spans several groups.
   const batches=Math.ceil(direct.length/(path.length>1?20:14));
   for(let b=0;b<batches;b++){
    const from=Math.floor(b*direct.length/batches),to=Math.floor((b+1)*direct.length/batches);
    const folder=path.length>1&&b===Math.floor(batches/2)?parent:'';
    place(direct.slice(from,to),path,folder);
   }
   for(const v of members)if(v.kind==='folder')visit(v.id,[...path,v.id]);
  }
  visit(n.id,[n.id]);
 }
 return {stars,sectors};
}
