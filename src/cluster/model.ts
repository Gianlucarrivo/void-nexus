import {language} from '../i18n';
import {buildGraph,calibrateThresholds,ROOT_ID,stableHash} from '../core/graph';
import type {CelestialNode,Vec3} from '../types';
import {seed,tau} from './sky';

import {visibleSnapshot} from './visibility';
import {source} from './source';
const {notes,folders}=visibleSnapshot(source.snapshot,source.hiddenFolders);
export const graph=buildGraph({notes,folders},{thresholds:calibrateThresholds(notes),parentOverrides:{},bodyScale:1,systemSpacing:1});
export const get=(id:string)=>graph.byId.get(id)!;
export const roots=[...graph.rootFolderIds,ROOT_ID].map(get).filter(Boolean).sort((a,b)=>b.totalNotes-a.totalNotes);
export const children=(id:string)=>(graph.children.get(id)||[]).map(get).sort((a,b)=>Number(b.kind==='folder')-Number(a.kind==='folder')||b.totalNotes-a.totalNotes||b.mtime-a.mtime||a.title.localeCompare(b.title,language));
export const pages=graph.nodes.filter(n=>n.kind==='note');
const small=pages.length<=50||!roots.some(n=>n.totalNotes>2);
export const groups=roots.filter(n=>n.totalNotes>(small?0:2));
export const relations=graph.edges.filter(e=>e.type==='link'&&e.source!==e.target&&get(e.target)?.kind==='note');
export const links=new Map<string,Set<string>>(pages.map(v=>[v.id,new Set<string>()]));
for(const e of relations){links.get(e.source)?.add(e.target);links.get(e.target)?.add(e.source)}
export const ranked=pages.slice().sort((a,b)=>links.get(b.id)!.size-links.get(a.id)!.size);
export const parent=(v:CelestialNode)=>v.parentFolderId||(v.kind==='note'?ROOT_ID:'');
export function branch(id:string){
 const path:CelestialNode[]=[];
 while(id){const n=get(id);path.unshift(n);id=parent(n)}
 return path;
}
export type Star={v:CelestialNode,root:string,ancestry:string[],pos:Vec3,local:Vec3,phase:number,lum:number};
export const stars:Star[]=[];
const r=seed(22801);
function scatter(folder:CelestialNode,center:Vec3,rad:number){
 const content=children(folder.id),sub=content.filter(n=>n.kind==='folder'),direct=content.filter(n=>n.kind==='note');
 const phi=stableHash(folder.id)%731;
 sub.forEach((v,i)=>{
  const a=tau*i/sub.length+phi;
  scatter(v,[center[0]+Math.cos(a)*rad*.54,center[1]+Math.sin(a)*rad*.54,center[2]+rad*(r()-.5)*.8],rad*.6)
 });
 let x=0,y=0,z=0;
 for(const [i,v]of direct.entries()){
   const a=r()*tau,d=rad*(.18+r()**1.18*1.26),h=2*r()-1,f=Math.sqrt(1-h*h);
   const p=i%5===0?0:.50;
   x=p*x+f*Math.cos(a)*d*(1-.46*p);y=p*y+f*Math.sin(a)*d*(1-.46*p);z=p*z+h*d*(1-.46*p);
   stars.push({v,root:v.ringId||ROOT_ID,ancestry:branch(v.id).map(a=>a.id),local:[x/rad,y/rad,z/rad],pos:[center[0]+x,center[1]+y,center[2]+z],phase:r()*tau,lum:r()**2});
 }
}
for(const v of roots)scatter(v,[0,0,0],1);
