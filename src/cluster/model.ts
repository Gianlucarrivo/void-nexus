import {language} from '../i18n';
import {buildGraph,calibrateThresholds,ROOT_ID} from '../core/graph';
import type {CelestialNode} from '../types';
import {planOrbits,type Sector} from './orbits';

import {visibleSnapshot} from './visibility';
import {source} from './source';
function makeModel(previous?:Map<string,Sector>){
 const {notes,folders}=visibleSnapshot(source.snapshot,source.hiddenFolders);
 const graph=buildGraph({notes,folders},{thresholds:calibrateThresholds(notes),parentOverrides:{},bodyScale:1,systemSpacing:1});
 const get=(id:string)=>graph.byId.get(id)!;
 const roots=[...graph.rootFolderIds,ROOT_ID].map(get).filter(Boolean).sort((a,b)=>b.totalNotes-a.totalNotes);
 const pages=graph.nodes.filter(n=>n.kind==='note');
 const small=pages.length<=50||!roots.some(n=>n.totalNotes>2);
 const groups=roots.filter(n=>n.totalNotes>(small?0:2));
 const relations=graph.edges.filter(e=>e.type==='link'&&e.source!==e.target&&get(e.target)?.kind==='note');
 const links=new Map<string,Set<string>>(pages.map(v=>[v.id,new Set<string>()]));
 for(const e of relations){links.get(e.source)?.add(e.target);links.get(e.target)?.add(e.source)}
 const ranked=pages.slice().sort((a,b)=>links.get(b.id)!.size-links.get(a.id)!.size);
 return {graph,roots,pages,groups,relations,links,ranked,...planOrbits(roots,graph.children,graph.byId,previous,links)};
}
export let {graph,roots,pages,groups,relations,links,ranked,stars,sectors}=makeModel();
export function reloadModel(){
 ({graph,roots,pages,groups,relations,links,ranked,stars,sectors}=makeModel(sectors));
}
export const get=(id:string)=>graph.byId.get(id)!;
export const children=(id:string)=>(graph.children.get(id)||[]).map(get).sort((a,b)=>Number(b.kind==='folder')-Number(a.kind==='folder')||b.totalNotes-a.totalNotes||b.mtime-a.mtime||a.title.localeCompare(b.title,language));
export const parent=(v:CelestialNode)=>v.parentFolderId||(v.kind==='note'?ROOT_ID:'');
export function branch(id:string){
 const path:CelestialNode[]=[];
 while(id){const n=get(id);path.unshift(n);id=parent(n)}
 return path;
}
