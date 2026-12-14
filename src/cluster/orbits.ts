import {stableHash} from '../core/graph';
import type {CelestialNode} from '../types';
import {seed,tau} from './sky';

export type Star={v:CelestialNode;root:string;ancestry:string[];offset:number;radial:number;z:number;phase:number;lum:number};
export type Sector={angle:number;arc:number};

// Allocate azimuth by population. Sublinear weights reserve enough room for
// tiny folders. Keep the ordering stable when a folder overtakes its neighbour.
export function planOrbits(roots:CelestialNode[],children:Map<string,string[]>,byId:Map<string,CelestialNode>,previous?:Map<string,Sector>){
 const stars:Star[]=[],sectors=new Map<string,Sector>();
 const active=roots.filter(n=>n.totalNotes);
 const order=new Map(Array.from(previous?.keys()??[],(id,i)=>[id,i]));
 // Interleave large and small clusters to leave space for short arcs' labels.
 const ring=active.map((_,i)=>active[i%2?active.length-1-Math.floor(i/2):i/2]);
 ring.sort((a,b)=>(order.get(a.id)??order.size)-(order.get(b.id)??order.size));
 const weights=ring.map(n=>n.totalNotes**.83);
 const total=weights.reduce((a,b)=>a+b,0);
 let start=0;
 for(const [i,n] of ring.entries()){
  const arc=tau*weights[i]/total;
  if(!i)start=-.2-arc*.5;
  sectors.set(n.id,{angle:start+arc*.5,arc});
  start+=arc;
  let j=0;
  // Walk the folder tree in stable order. Adjacent slots stay in the same
  // branch, while a golden-ratio stride fills the radial gaps between them.
  function visit(parent:string,path:string[]){
   const members=(children.get(parent)??[]).map(id=>byId.get(id)!);
   members.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
   for(const v of members){
    const id=v.id;
    if(v.kind==='folder'){visit(id,[...path,id]);continue}
    if(v.kind!=='note')continue;
    const random=seed(stableHash(v.path));
    const offset=((j+.5+(random()-.5)*.64)/n.totalNotes-.5)*arc;
    const radial=(.31+j*.61803398875+i*.38196601125)%1;
    stars.push({v,root:n.id,ancestry:[...path,id],offset,radial,z:(random()-.5)*.49,phase:random()*tau,lum:random()**2});
    j++;
   }
  }
  visit(n.id,[n.id]);
 }
 return {stars,sectors};
}
