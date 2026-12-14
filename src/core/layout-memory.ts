import type { GraphModel, GraphOptions, LayoutMemory, NoteRecord, VaultSnapshot } from '../types';
import { buildGraph } from './graph';

/** Geometry only. Paths, Markdown, titles and camera state are not copied into this cache. */
export function saveLayout(graph:GraphModel,options:GraphOptions):LayoutMemory{
  const nodes:LayoutMemory['nodes']=Object.create(null) as LayoutMemory['nodes'];
  for(const n of graph.nodes)nodes[n.id]={orbit:{...n.orbit,reason:''},radius:n.radius,envelope:n.envelope,bodyClass:n.bodyClass};
  return {schema:2,bodyScale:options.bodyScale,systemSpacing:options.systemSpacing,thresholds:{...options.thresholds},rings:graph.rings.map(r=>({...r,name:''})),nodes};
}

/** Return a partial prior graph for buildGraph; schema-1 geometry is intentionally discarded. */
export function restoreLayout(input:VaultSnapshot|NoteRecord[],options:GraphOptions,memory?:LayoutMemory):GraphModel|undefined{
  if(!memory||memory.schema!==2||memory.bodyScale!==options.bodyScale||memory.systemSpacing!==options.systemSpacing||!memory.thresholds||
    memory.thresholds.planet!==options.thresholds.planet||memory.thresholds.sun!==options.thresholds.sun||!Array.isArray(memory.rings)||!memory.nodes)return undefined;
  const graph=buildGraph(input,options);
  const retained=new Set<string>();
  for(const node of graph.nodes){
    if(!Object.prototype.hasOwnProperty.call(memory.nodes,node.id))continue;
    const saved=memory.nodes[node.id];
    if(!saved||!saved.orbit||saved.orbit.parentId!==node.orbit.parentId||
      ![saved.radius,saved.envelope,saved.orbit.radius,saved.orbit.phase,saved.orbit.inclination,saved.orbit.speed,saved.orbit.offsetY].every(Number.isFinite)||
      saved.radius<0||saved.envelope<0||saved.orbit.radius<0)continue;
    node.orbit={...node.orbit,...saved.orbit,reason:node.orbit.reason};
    node.radius=saved.radius;node.envelope=saved.envelope;
    retained.add(node.id);
  }
  graph.nodes=graph.nodes.filter(n=>retained.has(n.id));
  graph.byId=new Map(graph.nodes.map(n=>[n.id,n]));
  graph.children=new Map([...graph.children.entries()].filter(([id])=>retained.has(id)).map(([id,children])=>[id,children.filter(child=>retained.has(child))]));
  graph.rings=memory.rings.filter(r=>retained.has(r.folderId)&&graph.byId.get(r.folderId)?.kind==='folder'&&graph.byId.get(r.folderId)?.parentFolderId===null&&
    [r.radius,r.inclination,r.speed,r.order].every(Number.isFinite)&&r.radius>0).map(r=>({...r,name:graph.byId.get(r.folderId)!.title}));
  graph.rootFolderIds=graph.rings.slice().sort((a,b)=>a.order-b.order).map(r=>r.folderId);
  return graph;
}

