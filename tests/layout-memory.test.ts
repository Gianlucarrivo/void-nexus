import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGraph, positionsAt } from '../src/core/graph';
import { restoreLayout, saveLayout } from '../src/core/layout-memory';
import type { GraphOptions, NoteRecord, VaultSnapshot } from '../src/types';
const options:GraphOptions={thresholds:{planet:4096,sun:16384,mode:'fallback',corpusSize:0},parentOverrides:{},bodyScale:1,systemSpacing:1};
const n=(id:string,path:string):NoteRecord=>({id,path,title:id,bytes:1000,mtime:0,area:'A',areas:['A'],type:'Nota',tags:[],aliases:[],summary:'',links:[],parents:[],unresolved:[],isAttachment:false,extension:'md'});
const input=():VaultSnapshot=>({folders:[{id:'a',path:'A',name:'A',parentId:null},{id:'b',path:'B',name:'B',parentId:null},{id:'p',path:'A/P',name:'P',parentId:'a'}],notes:[n('one','A/P/one.md'),n('two','B/two.md')]});

test('schema-2 geometry survives serialization and reopening after incremental additions',()=>{
  const snapshot=input(),initial=buildGraph(snapshot,options);
  snapshot.folders.push({id:'c',path:'C',name:'C',parentId:null});
  snapshot.notes.push(n('new','C/new.md'),n('more','A/P/more.md'));
  const next=buildGraph(snapshot,options,initial);
  const memory=JSON.parse(JSON.stringify(saveLayout(next,options)));
  const restored=buildGraph(snapshot,options,restoreLayout(snapshot,options,memory));
  assert.deepEqual(positionsAt(restored,120),positionsAt(next,120));
  assert.deepEqual(restored.rings,next.rings);
  assert.equal(memory.schema,2);assert.equal(JSON.stringify(memory).includes('one.md'),false);
});

test('schema-1 geometry and incompatible size parameters are rejected',()=>{
  const snapshot=input(),graph=buildGraph(snapshot,options),memory=saveLayout(graph,options);
  assert.equal(restoreLayout(snapshot,options,{...memory,schema:1} as never),undefined);
  assert.equal(restoreLayout(snapshot,{...options,bodyScale:1.5},memory),undefined);
  assert.equal(restoreLayout(snapshot,{...options,systemSpacing:2},memory),undefined);
  assert.equal(restoreLayout(snapshot,{...options,thresholds:{...options.thresholds,sun:99999}},memory),undefined);
});

test('new entities after the saved snapshot do not masquerade as previously positioned nodes',()=>{
  const snapshot=input(),graph=buildGraph(snapshot,options),memory=saveLayout(graph,options);
  snapshot.folders.push({id:'z',path:'A/Z',name:'Z',parentId:'a'});
  snapshot.notes.push(n('new','A/Z/new.md'));
  const restored=restoreLayout(snapshot,options,memory)!;
  assert.equal(restored.byId.has('z'),false);assert.equal(restored.byId.has('new'),false);
  const after=buildGraph(snapshot,options,restored);
  for(const [id,p]of positionsAt(graph,300))assert.deepEqual(positionsAt(after,300).get(id),p);
  assert.equal(after.byId.get('new')!.parentFolderId,'z');
});

test('malformed cached geometry is ignored and cannot introduce orbital cycles',()=>{
  const snapshot=input(),graph=buildGraph(snapshot,options),memory=saveLayout(graph,options);
  memory.nodes.one.orbit.parentId='one';
  memory.nodes.two.orbit.radius=NaN;
  const restored=restoreLayout(snapshot,options,memory)!;
  assert.equal(restored.byId.has('one'),false);assert.equal(restored.byId.has('two'),false);
  const after=buildGraph(snapshot,options,restored);
  assert.ok([...positionsAt(after,12).values()].every(p=>p.every(Number.isFinite)));
});

test('saveLayout clones geometry and contains no note content or private paths',()=>{
  const snapshot=input();
  snapshot.folders[0]={...snapshot.folders[0],path:'Progetto riservato',name:'Progetto riservato'};
  snapshot.folders[2]={...snapshot.folders[2],path:'Progetto riservato/Documenti interni',name:'Documenti interni'};
  snapshot.notes[0]={...snapshot.notes[0],path:'Progetto riservato/Documenti interni/one.md',summary:'Contenuto privato della nota'};
  const graph=buildGraph(snapshot,options),memory=saveLayout(graph,options);
  const old=graph.byId.get('one')!.orbit.phase;
  memory.nodes.one.orbit.phase=999;
  assert.equal(graph.byId.get('one')!.orbit.phase,old);
  assert.equal(Object.keys(memory.nodes.one).includes('path'),false);
  assert.equal(Object.keys(memory.nodes.one).includes('summary'),false);
  const serialized=JSON.stringify(memory);
  for(const privateText of ['Progetto riservato','Documenti interni','one.md','Contenuto privato della nota'])assert.equal(serialized.includes(privateText),false);
  assert.ok(Object.values(memory.nodes).every(node=>node.orbit.reason===''));
  const restored=restoreLayout(snapshot,options,memory)!;
  assert.equal(restored.byId.get('one')!.orbit.reason,graph.byId.get('one')!.orbit.reason);
});

