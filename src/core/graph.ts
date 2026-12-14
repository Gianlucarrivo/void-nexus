import {tr} from '../i18n';
import type { BodyClass, CelestialNode, Filters, FolderRecord, GraphModel, GraphOptions, NoteRecord, RootRing, Thresholds, VaultSnapshot, Vec3 } from '../types';

const TAU = Math.PI * 2;
const FALLBACK_PLANET = 4 * 1024;
const FALLBACK_SUN = 16 * 1024;
export const ROOT_ID = 'virtual:root';
const searchCache = new WeakMap<GraphModel, Map<string, { title: string; aliases: string[]; haystack: string }>>();
const degreeCache = new WeakMap<GraphModel, Set<string>>();
const preferenceCache = new WeakMap<GraphModel, GraphOptions>();
const clamp = (n: number, min: number, max: number): number => Math.max(min, Math.min(max, n));
const finiteBytes = (n: number): number => Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
const normalized = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('it').trim();
const compareId = (a: {id:string}, b: {id:string}): number => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const dirOf = (path: string): string => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
const depthOf = (path: string): number => path ? path.split('/').length - 1 : 0;
const localScale = (depth: number): number => Math.max(0.08, Math.pow(1.55, -Math.max(0, depth - 1)));

/** Stable hash is used for positions, never as the persistent identity of real folders. */
export function stableHash(value: string): number {
  let hash = 2166136261;
  for (let i=0;i<value.length;i++) { hash ^= value.charCodeAt(i); hash=Math.imul(hash,16777619); }
  return hash >>> 0;
}
const unitHash = (s:string):number => stableHash(s)/4294967296;

function cleanPath(path: string): string {
  const clean=path.replace(/\\/g,'/').replace(/^\/+|\/+$/g,'').replace(/\/+/g,'/');
  if(clean.split('/').some(part=>part==='.'||part==='..')) throw new Error(tr('Percorso del vault non valido: ')+path);
  return clean;
}
function validThresholds(t: Thresholds): Thresholds {
  const planet=Math.floor(t.planet), sun=Math.floor(t.sun);
  if(!Number.isFinite(planet)||!Number.isFinite(sun)||planet<0||sun<=planet) throw new Error(tr('Soglie non valide: la soglia maggiore deve superare quella intermedia.'));
  return {...t,planet,sun};
}

export function calibrateThresholds(notes: NoteRecord[]): Thresholds {
  const sizes=notes.filter(n=>!n.isAttachment).map(n=>finiteBytes(n.bytes)).sort((a,b)=>a-b);
  const fallback:Thresholds={planet:FALLBACK_PLANET,sun:FALLBACK_SUN,mode:'fallback',corpusSize:sizes.length};
  if(sizes.length<20) return fallback;
  const planet=sizes[Math.max(0,Math.ceil(sizes.length*.5)-1)],sun=sizes[Math.max(0,Math.ceil(sizes.length*.9)-1)];
  return planet===sun?fallback:{planet,sun,mode:'auto',corpusSize:sizes.length};
}
/** Kept for legacy size calibration; R2 never uses this result as a parent decision. */
export function classify(bytes:number, thresholds:Thresholds, attachment=false):BodyClass {
  if(attachment)return 'attachment';
  return finiteBytes(bytes)<thresholds.planet?'satellite':finiteBytes(bytes)<thresholds.sun?'planet':'sun';
}
/** Legacy public radius utility. Actual R2 note glyphs use a compact continuous log scale. */
export function radiusFor(bytes:number, kind:BodyClass, thresholds:Thresholds):number {
  const size=finiteBytes(bytes);
  if(kind==='attachment')return .8+.6*clamp(Math.log1p(size)/Math.log1p(64*1024*1024),0,1);
  if(kind==='satellite')return .7+.65*clamp(Math.log1p(size)/Math.log1p(Math.max(1,thresholds.planet)),0,1);
  if(kind==='planet')return 1.8+1.4*clamp(Math.log1p(Math.max(0,size-thresholds.planet))/Math.log1p(Math.max(1,thresholds.sun-thresholds.planet)),0,1);
  return 4.2+2.3*clamp(Math.log1p(Math.max(0,size-thresholds.sun))/Math.log1p(Math.max(1,thresholds.sun*64)),0,1);
}

/** Fill missing ancestors for legacy arrays while preserving explicit folder identities. */
export function normalizeSnapshot(input: VaultSnapshot | NoteRecord[]): VaultSnapshot {
  const supplied=Array.isArray(input)?{notes:input,folders:[]}:input;
  const folderByPath=new Map<string,FolderRecord>();
  const identityPaths=new Map<string,string>();
  for(const entry of supplied.folders??[]){
    const path=cleanPath(entry.path); if(!path)continue;
    const atPath=folderByPath.get(path);
    if(atPath&&atPath.id!==entry.id) throw new Error(tr('Identità ambigua per la cartella: ')+path);
    const atId=identityPaths.get(entry.id);
    if(atId!==undefined&&atId!==path) throw new Error(tr('Identità duplicata per due cartelle: ')+entry.id);
    identityPaths.set(entry.id,path);
    folderByPath.set(path,{...entry,path,name:path.slice(path.lastIndexOf('/')+1),parentId:null});
  }
  const noteByPath=new Map<string,NoteRecord>();
  for(const source of supplied.notes){
    const path=cleanPath(source.path);
    if(!path)throw new Error(tr('Un file deve avere un percorso nel vault.'));
    if(noteByPath.has(path))continue;
    const atId=identityPaths.get(source.id);
    if(atId!==undefined)throw new Error(tr('Identità duplicata per due entità: ')+source.id);
    identityPaths.set(source.id,path);
    noteByPath.set(path,{...source,path,bytes:finiteBytes(source.bytes),areas:[...source.areas],tags:[...source.tags],aliases:[...source.aliases],links:[...new Set(source.links)],parents:[...new Set(source.parents)],unresolved:[...source.unresolved]});
  }
  const ensure=(path:string):void=>{
    const segments=path.split('/').filter(Boolean);let prefix='';
    for(const segment of segments){
      prefix=prefix?prefix+'/'+segment:segment;
      if(folderByPath.has(prefix))continue;
      let id='folder:'+prefix;
      if(identityPaths.has(id))id='folder-path:'+prefix;
      if(identityPaths.has(id))throw new Error(tr('Identità cartella inferita ambigua: ')+prefix);
      identityPaths.set(id,prefix);folderByPath.set(prefix,{id,path:prefix,name:segment,parentId:null});
    }
  };
  for(const f of [...folderByPath.values()])ensure(dirOf(f.path));
  for(const n of noteByPath.values())ensure(dirOf(n.path));
  const folders=[...folderByPath.values()].sort(compareId);
  for(const f of folders)f.parentId=folderByPath.get(dirOf(f.path))?.id??null;
  const notes=[...noteByPath.values()].sort(compareId);
  for(const n of notes)n.parentFolderId=folderByPath.get(dirOf(n.path))?.id??null;
  return {notes,folders};
}

const orbit=(parentId:string|null, reason:string)=>({parentId,radius:0,phase:0,inclination:0,speed:0,offsetY:0,reason});

/** Physical folder tree, semantic relation graph and geometric orbits remain separate. */
export function buildGraph(input: VaultSnapshot | NoteRecord[], options:GraphOptions, previous?:GraphModel):GraphModel {
  const snapshot=normalizeSnapshot(input),thresholds=validThresholds(options.thresholds);
  const bodyScale=clamp(Number.isFinite(options.bodyScale)?options.bodyScale:1,.3,3);
  const spacing=clamp(Number.isFinite(options.systemSpacing)?options.systemSpacing:1,.5,3);
  const foldersById=new Map(snapshot.folders.map(f=>[f.id,f]));
  const folderByPath=new Map(snapshot.folders.map(f=>[f.path,f]));
  const byId=new Map<string,CelestialNode>(),children=new Map<string,string[]>();
  const rootFor=(path:string):FolderRecord|undefined=>folderByPath.get(path.split('/')[0]);
  const addChild=(parentId:string|null,id:string)=>{if(!parentId)return;const list=children.get(parentId)??[];list.push(id);children.set(parentId,list);};

  for(const f of snapshot.folders){
    const root=rootFor(f.path)!;
    const depth=depthOf(f.path);
    const node:CelestialNode={
      id:f.id,path:f.path,title:f.name,bytes:0,mtime:0,area:root.name,areas:[root.name],type:tr('Cartella'),tags:[],aliases:[],summary:tr('Cartella del vault'),links:[],parents:[],unresolved:[],isAttachment:false,extension:'',
      kind:'folder',parentFolderId:f.parentId,ringId:root.id,bodyClass:'sun',radius:1.05*bodyScale*localScale(depth),envelope:1.05*bodyScale*localScale(depth),depth,directNotes:0,totalNotes:0,folderCount:0,
      orbit:orbit(depth<=1?null:f.parentId,tr('Contenimento fisico: ')+(f.parentId?foldersById.get(f.parentId)!.path:tr('cartella principale del vault'))),
    };
    byId.set(node.id,node);addChild(f.parentId,node.id);
  }
  const hasRootNotes=snapshot.notes.some(n=>!n.parentFolderId);
  if(hasRootNotes){
    if(byId.has(ROOT_ID)||snapshot.notes.some(n=>n.id===ROOT_ID))throw new Error(tr('Identità riservata al gruppo virtuale Radice.'));
    byId.set(ROOT_ID,{
      id:ROOT_ID,path:'',title:tr('Radice'),bytes:0,mtime:0,area:tr('Radice'),areas:[],type:tr('Radice'),tags:[],aliases:[],summary:tr('File direttamente nella radice; questo gruppo è virtuale.'),links:[],parents:[],unresolved:[],isAttachment:false,extension:'',
      kind:'root',parentFolderId:null,ringId:null,bodyClass:'sun',radius:.8*bodyScale,envelope:1,depth:0,directNotes:0,totalNotes:0,folderCount:0,
      orbit:{...orbit(null,tr('Gruppo virtuale dei file nella radice; non è una cartella.')),radius:16*spacing,phase:2.1,speed:TAU/1100},
    });
  }
  for(const n of snapshot.notes){
    const parentId=n.parentFolderId??ROOT_ID;
    const parent=byId.get(parentId)!;
    const scale=localScale(parent.depth);
    const bodyClass=n.isAttachment?'attachment':n.bytes<thresholds.planet?'satellite':'planet';
    const radius=(n.isAttachment?.28+.12*clamp(Math.log1p(n.bytes)/Math.log1p(64*1024*1024),0,1):.24+.51*clamp(Math.log1p(n.bytes)/Math.log1p(1024*1024),0,1))*bodyScale*scale;
    const node:CelestialNode={
      ...n,kind:n.isAttachment?'attachment':'note',parentFolderId:n.parentFolderId??null,ringId:parent.ringId,area:parent.area,
      bodyClass,radius,envelope:radius,depth:parent.depth+1,directNotes:0,totalNotes:n.isAttachment?0:1,folderCount:0,
      orbit:orbit(parentId,n.parentFolderId?tr('Pagina contenuta in ')+parent.path:tr('File nella radice del vault')),
    };
    byId.set(node.id,node);addChild(parentId,node.id);
    if(!n.isAttachment)parent.directNotes++;
  }
  for(const ids of children.values())ids.sort();
  const containers=[...byId.values()].filter(n=>n.kind==='folder'||n.kind==='root');
  for(const node of [...containers].sort((a,b)=>b.depth-a.depth||compareId(a,b))){
    node.totalNotes=node.directNotes;
    node.folderCount=0;
    for(const childId of children.get(node.id)??[]){
      const child=byId.get(childId)!;
      if(child.kind==='folder'){node.totalNotes+=child.totalNotes;node.folderCount+=1+child.folderCount;}
    }
    node.radius=(node.kind==='root'?.8:node.depth===0?1.15:1.0)*bodyScale*localScale(node.depth);
    node.envelope=node.radius;
    node.summary=node.kind==='root'?tr('File nella radice, senza cartella aggiunta al vault.'):node.directNotes+tr(' pagine dirette · ')+node.totalNotes+tr(' pagine totali · ')+node.folderCount+tr(' sottocartelle');
  }

  const rootFolders=snapshot.folders.filter(f=>!f.parentId);
  const oldOrder=previous?.rootFolderIds??[];
  const wanted=[...(options.ringOrder??[]),...oldOrder,...rootFolders.slice().sort((a,b)=>a.path.localeCompare(b.path,'it')||compareId(a,b)).map(f=>f.id)];
  const roots=new Set(rootFolders.map(f=>f.id));
  const rootFolderIds=[...new Set(wanted)].filter(id=>roots.has(id));
  const oldPreferences=previous?preferenceCache.get(previous)?.ringPreferences:undefined;
  const allGeometricGroups=new Map<string,CelestialNode[]>();
  for(const n of byId.values())if(n.orbit.parentId){const group=allGeometricGroups.get(n.orbit.parentId)??[];group.push(n);allGeometricGroups.set(n.orbit.parentId,group);}
  for(const parent of containers){
    const local=allGeometricGroups.get(parent.id)??[];
    const pref=parent.ringId?options.ringPreferences?.[parent.ringId]:undefined;
    const oldPref=parent.ringId?oldPreferences?.[parent.ringId]:undefined;
    const localSpacing=spacing*clamp(pref?.spacing??1,.5,2);
    const speedFactor=clamp(pref?.speed??1,0,3);
    const oldSpacing=spacing*clamp(oldPref?.spacing??pref?.spacing??1,.5,2);
    placeLocal(local,parent,localSpacing,speedFactor,previous,localSpacing/oldSpacing);
  }

  const oldRings=new Map((previous?.rings??[]).map(r=>[r.folderId,r]));
  const rings:RootRing[]=[];
  let outer=22*spacing;
  const requested=(options.ringOrder??[]).filter(id=>roots.has(id));
  const previousRequested=oldOrder.filter(id=>roots.has(id));
  const requestedExisting=requested.filter(id=>previousRequested.includes(id));
  const previousExisting=previousRequested.filter(id=>requestedExisting.includes(id));
  const explicitReorder=requestedExisting.some((id,i)=>previousExisting[i]!==id);
  let nextOrder=Math.max(-1,...(previous?.rings??[]).map(r=>r.order))+1;
  for(let i=0;i<rootFolderIds.length;i++){
    const id=rootFolderIds[i],folder=foldersById.get(id)!;
    const centres=[byId.get(id)!,...(children.get(id)??[]).map(cid=>byId.get(cid)!).filter(n=>n.kind==='folder')];
    const maxExtent=Math.min(15,Math.max(...centres.map(n=>n.envelope)));
    const slots=Math.max(8,Math.ceil((centres.length+2)/4)*4);
    const preferredRadius=Math.max(34*spacing,(maxExtent+2*spacing)/Math.sin(Math.PI/slots));
    const old=oldRings.get(id);
    const radius=old&&!explicitReorder?old.radius:Math.max(preferredRadius,outer+Math.max(26*spacing,maxExtent+12*spacing));
    const order=old&&!explicitReorder?old.order:previous&&!explicitReorder?nextOrder++:i;
    const speed=TAU/(900+order*110)*clamp(options.ringPreferences?.[id]?.speed??1,0,3);
    const ring:RootRing={id,folderId:id,name:folder.name,radius,inclination:0,speed,order};
    rings.push(ring);
    placeMain(centres,ring,previous);
    outer=Math.max(outer,radius);
  }
  // Existing inner root group remains stable while folders are added elsewhere.
  if(hasRootNotes&&previous?.byId.get(ROOT_ID)){
    const old=previous.byId.get(ROOT_ID)!;
    Object.assign(byId.get(ROOT_ID)!.orbit,{radius:old.orbit.radius,phase:old.orbit.phase});
  }

  const edges:GraphModel['edges']=[],edgeKeys=new Set<string>(),linked=new Set<string>();
  for(const n of snapshot.notes)for(const [targets,type]of [[n.links,'link'],[n.parents,'hierarchy']]as const)for(const target of targets){
    if(!byId.has(target)||target===ROOT_ID)continue;
    const key=n.id+'\0'+target+'\0'+type;if(edgeKeys.has(key))continue;
    edgeKeys.add(key);edges.push({source:n.id,target,type});linked.add(n.id);linked.add(target);
  }
  const nodes=[...byId.values()].sort(compareId);
  const model:GraphModel={nodes,edges,byId,children,thresholds,notes:snapshot.notes,folders:snapshot.folders,rings,rootFolderIds,layoutVersion:2};
  degreeCache.set(model,linked);
  preferenceCache.set(model,{...options,ringOrder:[...(options.ringOrder??[])],ringPreferences:Object.fromEntries(Object.entries(options.ringPreferences??{}).map(([k,v])=>[k,{...v}]))});
  return model;
}

/** Reserved slots within a layer make growth stable without assigning a new orbit per edit. */
function placeLocal(nodes:CelestialNode[], parent:CelestialNode, spacing:number, speedFactor:number, previous:GraphModel|undefined, spacingRatio:number):void {
  const scale=localScale(parent.depth),unit=scale*spacing;
  const base=(3.1+parent.radius/Math.max(.01,unit))*unit,step=2.3*unit;
  const layers=new Map<number,{radius:number;capacity:number;phase:number;speed:number;used:Set<number>}>();
  const layerAt=(index:number)=>{
    let layer=layers.get(index);if(layer)return layer;
    const radius=base+index*step;
    const capacity=Math.max(8,Math.floor(TAU*radius/(1.9*scale+0.65*unit)));
    layer={radius,capacity,phase:unitHash(parent.id+':local:'+index)*TAU,speed:TAU/(420+index*80)*speedFactor,used:new Set()};
    layers.set(index,layer);return layer;
  };
  const pending:CelestialNode[]=[];
  for(const node of nodes.sort(compareId)){
    const old=previous?.byId.get(node.id);
    if(!old||old.orbit.parentId!==parent.id){pending.push(node);continue;}
    const scaledRadius=old.orbit.radius*spacingRatio;
    const layerIndex=Math.max(0,Math.round((scaledRadius-base)/step));
    const layer=layerAt(layerIndex);
    const raw=(old.orbit.phase-layer.phase)/TAU*layer.capacity;
    const slot=((Math.round(raw)%layer.capacity)+layer.capacity)%layer.capacity;
    // A changed global scale/parent envelope gets a new local assignment; unchanged geometry stays exact.
    if(Math.abs(scaledRadius-layer.radius)>Math.max(.01,step*.15)||layer.used.has(slot)){pending.push(node);continue;}
    layer.used.add(slot);
    Object.assign(node.orbit,{radius:spacingRatio===1?old.orbit.radius:scaledRadius,phase:old.orbit.phase,inclination:old.orbit.inclination,offsetY:0,speed:layer.speed});
  }
  for(const node of pending){
    let index=0,layer=layerAt(0);
    while(layer.used.size>=layer.capacity)layer=layerAt(++index);
    let slot=stableHash(node.id+':slot')%layer.capacity;
    while(layer.used.has(slot))slot=(slot+1)%layer.capacity;
    layer.used.add(slot);
    Object.assign(node.orbit,{radius:layer.radius,phase:layer.phase+TAU*slot/layer.capacity,inclination:(unitHash(parent.id+':tilt:'+index)-.5)*.09,speed:layer.speed,offsetY:0});
  }
  // Local envelope only: descendants do not recursively inflate the complete vault.
  parent.envelope=Math.max(parent.radius,...nodes.map(n=>n.orbit.radius+n.radius));
}
function placeMain(nodes:CelestialNode[],ring:RootRing,previous?:GraphModel):void {
  const fixed:CelestialNode[]=[],pending:CelestialNode[]=[];
  for(const node of nodes.sort(compareId)){
    const old=previous?.byId.get(node.id);
    if(old&&old.orbit.parentId===null&&old.ringId===ring.folderId){
      Object.assign(node.orbit,{radius:ring.radius,phase:old.orbit.phase,inclination:0,speed:ring.speed,offsetY:0});fixed.push(node);
    }else pending.push(node);
  }
  const phaseOrigin=unitHash(ring.folderId+':main')*TAU;
  if(!fixed.length){
    const capacity=Math.max(8,Math.ceil((nodes.length+2)/4)*4),used=new Set<number>();
    for(const node of pending){let slot=stableHash(node.id+':sector')%capacity;while(used.has(slot))slot=(slot+1)%capacity;used.add(slot);Object.assign(node.orbit,{radius:ring.radius,phase:phaseOrigin+TAU*slot/capacity,inclination:0,speed:ring.speed,offsetY:0});}
    return;
  }
  for(const node of pending){
    const angles=fixed.map(n=>((n.orbit.phase%TAU)+TAU)%TAU).sort((a,b)=>a-b);
    let gap=-1,start=phaseOrigin;
    for(let i=0;i<angles.length;i++){const next=i+1<angles.length?angles[i+1]:angles[0]+TAU;const candidate=next-angles[i];if(candidate>gap){gap=candidate;start=angles[i];}}
    Object.assign(node.orbit,{radius:ring.radius,phase:start+gap/2,inclination:0,speed:ring.speed,offsetY:0});fixed.push(node);
  }
}

/** Iterative evaluation supports deep trees without recursion or a frame-dependent clock. */
export function positionsAt(graph:GraphModel,timeSeconds:number):Map<string,Vec3>{
  const result=new Map<string,Vec3>(),time=Number.isFinite(timeSeconds)?timeSeconds:0;
  for(const node of graph.nodes){
    if(result.has(node.id))continue;
    const stack:CelestialNode[]=[],seen=new Set<string>();let current:CelestialNode|undefined=node;
    while(current&&!result.has(current.id)){
      if(seen.has(current.id))throw new Error(tr('Ciclo nella geometria orbitale.'));
      seen.add(current.id);stack.push(current);current=current.orbit.parentId?graph.byId.get(current.orbit.parentId):undefined;
    }
    while(stack.length){
      const next=stack.pop()!,parent=next.orbit.parentId?result.get(next.orbit.parentId)??[0,0,0]:[0,0,0];
      const angle=next.orbit.phase+next.orbit.speed*time,sin=Math.sin(angle);
      result.set(next.id,[parent[0]+next.orbit.radius*Math.cos(angle),parent[1]+next.orbit.radius*sin*Math.sin(next.orbit.inclination)+next.orbit.offsetY,parent[2]+next.orbit.radius*sin*Math.cos(next.orbit.inclination)]);
    }
  }
  return result;
}
export function defaultFilters():Filters{return {areas:[],folder:'',tag:'',type:'',classes:[],minBytes:0,maxBytes:null,isolated:false,attachments:false};}
function indexFor(graph:GraphModel){
  let index=searchCache.get(graph);if(index)return index;
  index=new Map(graph.nodes.map(n=>[n.id,{title:normalized(n.title),aliases:n.aliases.map(normalized),haystack:normalized([n.title,n.path,n.area,...n.areas,n.type,...n.aliases,...n.tags,n.summary,n.status??''].join(' '))}]));
  searchCache.set(graph,index);return index;
}
export function searchNodes(graph:GraphModel,query:string):CelestialNode[]{
  const q=normalized(query);if(!q)return graph.nodes;
  const words=q.split(/\s+/),index=indexFor(graph);
  return graph.nodes.filter(n=>words.every(w=>index.get(n.id)!.haystack.includes(w))).map(node=>{
    const item=index.get(node.id)!;const score=(item.title===q?100:item.title.startsWith(q)?80:item.title.includes(q)?60:item.aliases.some(a=>a.includes(q))?40:10)+(node.kind==='folder'?1:0);
    return {node,score};
  }).sort((a,b)=>b.score-a.score||compareId(a.node,b.node)).map(x=>x.node);
}
/** Ancestors are retained as navigation context, not counted as matching pages. */
export function filterNodes(graph:GraphModel,filters:Filters,query=''):CelestialNode[]{
  const candidates=query.trim()?searchNodes(graph,query):graph.nodes,selected=new Set<string>();
  const folderFilter=filters.folder.replace(/\\/g,'/'),rootOnly=/^\/+$/u.test(folderFilter);
  const folder=folderFilter.replace(/^\/+|\/+$/g,''),tag=normalized(filters.tag).replace(/^#/,''),type=normalized(filters.type);
  let linked=degreeCache.get(graph);if(!linked){linked=new Set(graph.edges.flatMap(e=>[e.source,e.target]));degreeCache.set(graph,linked);}
  for(const n of candidates){
    if(n.isAttachment&&!filters.attachments)continue;
    if(filters.areas.length&&!filters.areas.includes(n.area))continue;
    if(rootOnly&&n.kind!=='root'&&(n.kind==='folder'||n.parentFolderId!==null))continue;
    if(folder&&n.path!==folder&&!n.path.startsWith(folder+'/'))continue;
    if(tag&&!n.tags.some(t=>normalized(t).replace(/^#/,'')===tag))continue;
    if(type&&normalized(n.type)!==type)continue;
    if(filters.classes.length&&!filters.classes.includes(n.bodyClass))continue;
    if(n.bytes<Math.max(0,filters.minBytes||0))continue;
    if(filters.maxBytes!==null&&n.bytes>filters.maxBytes)continue;
    if(filters.isolated&&(n.kind==='folder'||n.kind==='root'||linked.has(n.id)))continue;
    selected.add(n.id);
    let parentId=n.kind==='note'||n.kind==='attachment'?n.orbit.parentId:n.parentFolderId;
    while(parentId){
      selected.add(parentId);
      parentId=graph.byId.get(parentId)?.parentFolderId??null;
    }
  }
  return graph.nodes.filter(n=>selected.has(n.id));
}

