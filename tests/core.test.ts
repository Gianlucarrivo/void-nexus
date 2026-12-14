import assert from 'node:assert/strict';
import test from 'node:test';
import { buildGraph, calibrateThresholds, classify, defaultFilters, filterNodes, positionsAt, radiusFor, ROOT_ID, searchNodes } from '../src/core/graph';
import type { BodyClass, FolderRecord, GraphOptions, NoteRecord, Thresholds, VaultSnapshot } from '../src/types';

const thresholds:Thresholds={planet:4096,sun:16384,mode:'manual',corpusSize:0};
const options:GraphOptions={thresholds,parentOverrides:{},bodyScale:1,systemSpacing:1};
function note(id:string,path=id+'.md',patch:Partial<NoteRecord>={}):NoteRecord{
  return {id,title:id,path,bytes:500,mtime:0,area:'Metadato indipendente',areas:['Metadato indipendente'],type:'Nota',tags:[],aliases:[],summary:'',links:[],parents:[],unresolved:[],isAttachment:false,extension:'md',...patch};
}
const folder=(id:string,path:string,parentId:string|null=null):FolderRecord=>({id,path,name:path.split('/').at(-1)!,parentId});
const sample=():VaultSnapshot=>({
  folders:[folder('fa','A'),folder('fb','B'),folder('fp','A/Progetto','fa'),folder('fd','A/Progetto/Dettagli','fp'),folder('fe','A/Vuota','fa')],
  notes:[note('a','A/a.md'),note('p','A/Progetto/p.md'),note('d','A/Progetto/Dettagli/d.md'),note('b','B/b.md')],
});
const distance=(a:number[],b:number[])=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const positions=(snapshot:VaultSnapshot,previous?:ReturnType<typeof buildGraph>)=>positionsAt(buildGraph(snapshot,options,previous),37);

test('size calibration stays compatible, excludes attachments and discloses fallback',()=>{
  const notes=Array.from({length:100},(_,i)=>note('n'+i,undefined,{bytes:Math.floor(i/5)*1000}));
  notes.push(note('video','video.mp4',{bytes:2**40,isAttachment:true,extension:'mp4'}));
  const t=calibrateThresholds(notes);
  assert.deepEqual(t,{planet:9000,sun:17000,mode:'auto',corpusSize:100});
  assert.equal(classify(8999,t),'satellite');assert.equal(classify(9000,t),'planet');assert.equal(classify(17000,t),'sun');
  assert.equal(classify(2**40,t,true),'attachment');
  assert.deepEqual(calibrateThresholds([]),{planet:4096,sun:16384,mode:'fallback',corpusSize:0});
  assert.equal(calibrateThresholds(Array.from({length:50},(_,i)=>note('u'+i,undefined,{bytes:8000}))).mode,'fallback');
});

test('legacy radius utility is monotone and bounded; R2 notes never become suns',()=>{
  const bands:Record<BodyClass,[number,number]>={satellite:[.7,1.35],planet:[1.8,3.2],sun:[4.2,6.5],attachment:[.8,1.4]};
  for(const kind of Object.keys(bands)as BodyClass[]){
    let last=-Infinity;
    for(const bytes of [0,1,100,4096,16384,1e6,Number.MAX_SAFE_INTEGER]){
      const r=radiusFor(bytes,kind,thresholds);assert.ok(r>=last);last=r;assert.ok(r>=bands[kind][0]&&r<=bands[kind][1]+1e-10);
    }
  }
  const graph=buildGraph([note('small','A/s.md',{bytes:0}),note('huge','A/h.md',{bytes:Number.MAX_SAFE_INTEGER})],options);
  assert.equal(graph.byId.get('huge')!.bodyClass,'planet');
  assert.equal(graph.byId.get('huge')!.kind,'note');
  assert.ok(graph.byId.get('huge')!.radius>graph.byId.get('small')!.radius);
  assert.ok(graph.byId.get('huge')!.radius<=.75);
});

test('each real top folder owns exactly one ring, including empty folders',()=>{
  const graph=buildGraph(sample(),options);
  assert.equal(graph.rings.length,2);
  assert.deepEqual(new Set(graph.rootFolderIds),new Set(['fa','fb']));
  assert.equal(graph.byId.get('fe')!.kind,'folder');
  assert.equal(graph.byId.get('fe')!.totalNotes,0);
  assert.equal(graph.byId.get('fe')!.ringId,'fa');
  assert.equal(graph.nodes.filter(n=>n.kind==='note').length,4);
  assert.equal(graph.folders.length,5);
});

test('physical containment wins over byte size, links, area and parent overrides',()=>{
  const input=sample();
  input.notes[1]={...input.notes[1],bytes:1e12,parents:['b'],links:['b'],parentFolderId:'fb',area:'B'};
  const graph=buildGraph(input,{...options,parentOverrides:{p:'b'}});
  const page=graph.byId.get('p')!;
  assert.equal(page.parentFolderId,'fp');assert.equal(page.orbit.parentId,'fp');assert.equal(page.ringId,'fa');assert.equal(page.area,'A');
  assert.ok(graph.edges.some(e=>e.source==='p'&&e.target==='b'&&e.type==='link'));
  assert.ok(graph.edges.some(e=>e.source==='p'&&e.target==='b'&&e.type==='hierarchy'));
  assert.equal(graph.notes.find(n=>n.id==='p')!.area,'B','source metadata is preserved');
});

test('physical children differ from geometric parents for systems on the same main ring',()=>{
  const graph=buildGraph(sample(),options);
  assert.ok(graph.children.get('fa')!.includes('fp'));
  assert.equal(graph.byId.get('fp')!.parentFolderId,'fa');
  assert.equal(graph.byId.get('fp')!.orbit.parentId,null);
  assert.equal(graph.byId.get('fa')!.orbit.radius,graph.byId.get('fp')!.orbit.radius);
  assert.equal(graph.byId.get('fd')!.orbit.parentId,'fp');
  assert.equal(graph.byId.get('d')!.orbit.parentId,'fd');
  assert.equal(graph.byId.get('a')!.orbit.parentId,'fa');
});

test('root notes use a virtual group without adding a real folder',()=>{
  const input={folders:[],notes:[note('home','Home.md'),note('index','Index.md')]};
  const before=JSON.stringify(input);const graph=buildGraph(input,options);
  assert.equal(graph.rings.length,0);assert.equal(graph.folders.length,0);
  assert.equal(graph.byId.get(ROOT_ID)!.kind,'root');assert.equal(graph.byId.get(ROOT_ID)!.directNotes,2);
  assert.equal(graph.byId.get('home')!.parentFolderId,null);assert.equal(graph.byId.get('home')!.orbit.parentId,ROOT_ID);
  assert.equal(JSON.stringify(input),before,'snapshot is not mutated');
  assert.equal(buildGraph({notes:[],folders:[]},options).nodes.length,0);
});

test('folder counts distinguish direct Markdown pages, recursive pages, descendants and attachments',()=>{
  const input=sample();input.notes.push(note('pdf','A/Progetto/ref.pdf',{extension:'pdf',isAttachment:true,bytes:400000}));
  const graph=buildGraph(input,options);
  assert.equal(graph.byId.get('fa')!.directNotes,1);assert.equal(graph.byId.get('fa')!.totalNotes,3);assert.equal(graph.byId.get('fa')!.folderCount,3);
  assert.equal(graph.byId.get('fp')!.directNotes,1);assert.equal(graph.byId.get('fp')!.totalNotes,2);assert.equal(graph.byId.get('fp')!.folderCount,1);
  assert.equal(graph.byId.get('pdf')!.kind,'attachment');assert.equal(graph.byId.get('pdf')!.orbit.parentId,'fp');
  assert.equal(graph.notes.length,5);
});

test('same-named folder pages and folders in different branches remain separate entities',()=>{
  const input:VaultSnapshot={folders:[folder('a','A'),folder('b','B'),folder('ax','A/Progetto'),folder('bx','B/Progetto')],notes:[note('page','A/Progetto/Progetto.md',{title:'Progetto'})]};
  const graph=buildGraph(input,options);
  assert.equal(graph.nodes.filter(n=>n.title==='Progetto').length,3);
  assert.equal(graph.byId.get('page')!.parentFolderId,'ax');
  assert.equal(searchNodes(graph,'Progetto').filter(n=>n.title==='Progetto').length,3);
});

test('legacy note arrays infer missing ancestors; empty real folders require an explicit snapshot',()=>{
  const graph=buildGraph([note('x','A/B/C/x.md')],options);
  assert.equal(graph.folders.length,3);assert.equal(graph.rings.length,1);
  assert.equal(graph.byId.get('x')!.parentFolderId,'folder:A/B/C');
  assert.equal(graph.byId.get('folder:A/B/C')!.parentFolderId,'folder:A/B');
});

test('deep containment remains acyclic and produces bounded finite geometry',()=>{
  const folders:FolderRecord[]=[];let path='';
  for(let i=0;i<200;i++){path+=(path?'/':'')+'Level'+i;folders.push(folder('f'+i,path));}
  const graph=buildGraph({folders,notes:[note('leaf',path+'/leaf.md')]},options);
  assert.equal(graph.byId.get('leaf')!.depth,200);assert.equal(graph.folders.length,200);
  assert.equal(graph.byId.get('f0')!.folderCount,199);
  for(const time of [0,600,1e6]){
    const p=positionsAt(graph,time);assert.equal(p.size,201);
    for(const value of p.values())assert.ok(value.every(Number.isFinite));
    assert.ok(Math.max(...[...p.values()].map(v=>Math.hypot(...v)))<250);
  }
  assert.ok(Math.max(...graph.nodes.filter(n=>n.kind==='folder').map(n=>n.envelope))<20);
});

test('cyclic semantic links never introduce orbital cycles or missing-note bodies',()=>{
  const input=sample();input.notes[0].links=['p','missing'];input.notes[1].links=['a'];input.notes[1].parents=['d'];input.notes[2].parents=['p'];
  const graph=buildGraph(input,options);
  assert.equal(graph.byId.has('missing'),false);assert.equal(graph.edges.length,4);
  for(const node of graph.nodes){
    const seen=new Set<string>();let current=node;
    while(current.orbit.parentId){assert.equal(seen.has(current.id),false);seen.add(current.id);current=graph.byId.get(current.orbit.parentId)!;}
  }
  assert.equal(graph.nodes.filter(n=>n.kind==='note').length,input.notes.length);
});

test('folder and alias search is accent-insensitive and includes full paths',()=>{
  const input=sample();input.folders[2]={...input.folders[2],path:'A/Creatività'};
  input.notes[1]={...input.notes[1],path:'A/Creatività/p.md',aliases:['Idee nuove']};
  const graph=buildGraph(input,options);
  assert.equal(searchNodes(graph,'creativita')[0].kind,'folder');
  assert.equal(searchNodes(graph,'idee nuove')[0].id,'p');
  assert.ok(searchNodes(graph,'A/Creatività').some(n=>n.id==='p'));
});

test('filters retain folder ancestry but never change graph geometry or include disabled attachments',()=>{
  const input=sample();input.notes[1]={...input.notes[1],tags:['#arte'],type:'Progetto',bytes:9000};
  input.notes.push(note('pdf','A/Progetto/Ref.pdf',{isAttachment:true,extension:'pdf'}));input.notes[3].links=['a'];
  const graph=buildGraph(input,options),before=positionsAt(graph,10);
  const hits=filterNodes(graph,{...defaultFilters(),folder:'A',tag:'arte',type:'Progetto',minBytes:8000,maxBytes:10000});
  assert.deepEqual(hits.filter(n=>n.kind==='note').map(n=>n.id),['p']);
  assert.ok(hits.some(n=>n.id==='fa'));assert.ok(hits.some(n=>n.id==='fp'));
  assert.equal(filterNodes(graph,defaultFilters()).some(n=>n.isAttachment),false);
  assert.equal(filterNodes(graph,{...defaultFilters(),attachments:true}).filter(n=>n.isAttachment).length,1);
  assert.deepEqual(filterNodes(graph,{...defaultFilters(),isolated:true}).filter(n=>n.kind==='note').map(n=>n.id),['d','p']);
  assert.deepEqual(positionsAt(graph,10),before);
});

test('slash folder filter selects only root files and their virtual context',()=>{
  const input=sample();
  input.notes.push(note('root-page','Home.md'),note('root-pdf','Ref.pdf',{isAttachment:true,extension:'pdf'}));
  const graph=buildGraph(input,options);
  const rootFilters={...defaultFilters(),folder:'/'};
  assert.deepEqual(filterNodes(graph,rootFilters).map(n=>n.id).sort(),[ROOT_ID,'root-page'].sort());
  assert.deepEqual(filterNodes(graph,{...rootFilters,attachments:true}).map(n=>n.id).sort(),[ROOT_ID,'root-page','root-pdf'].sort());
  assert.equal(filterNodes(graph,defaultFilters()).filter(n=>n.kind==='note').length,5);
  assert.deepEqual(filterNodes(graph,rootFilters,'Home').map(n=>n.id).sort(),[ROOT_ID,'root-page'].sort());
  assert.deepEqual(filterNodes(buildGraph(sample(),options),rootFilters),[]);
});

test('duplicate path snapshots collapse once; ambiguous IDs and malformed paths fail clearly',()=>{
  assert.equal(buildGraph([note('x'),note('x')],options).notes.length,1);
  assert.throws(()=>buildGraph([note('x'),note('x','another.md')],options),/Identità duplicata/);
  assert.throws(()=>buildGraph({notes:[],folders:[folder('x','A'),folder('x','B')]},options),/Identità duplicata/);
  assert.throws(()=>buildGraph({notes:[],folders:[folder('a','A'),folder('b','A')]},options),/Identità ambigua/);
  assert.throws(()=>buildGraph([note('x','A/../x.md')],options),/Percorso/);
  assert.throws(()=>buildGraph([],{...options,thresholds:{...thresholds,sun:4096}}),/Soglie non valide/);
});

test('input enumeration does not change identities, geometry or rings',()=>{
  const input=sample();const forward=buildGraph(input,options);
  const reverse=buildGraph({folders:[...input.folders].reverse(),notes:[...input.notes].reverse()},options);
  assert.deepEqual(positionsAt(forward,123),positionsAt(reverse,123));
  assert.deepEqual(forward.rings,reverse.rings);
});

test('a same-folder rename preserves identity and orbital positions',()=>{
  const input=sample(),before=buildGraph(input,options);
  const changed={...input,notes:input.notes.map(n=>n.id==='p'?{...n,path:'A/Progetto/nuovo.md',title:'Nuovo titolo'}:n)};
  const after=buildGraph(changed,options,before);
  assert.deepEqual(positionsAt(after,91),positionsAt(before,91));
  assert.equal(after.byId.get('p')!.title,'Nuovo titolo');
});

test('folder rename with preserved IDs keeps its ring, centres, descendants and speeds',()=>{
  const input=sample(),before=buildGraph(input,options);
  const changed:VaultSnapshot={folders:input.folders.map(f=>({...f,path:f.path==='A'?'Rinominata':f.path.replace(/^A\//,'Rinominata/')})),notes:input.notes.map(n=>({...n,path:n.path.replace(/^A\//,'Rinominata/')}))};
  const after=buildGraph(changed,options,before);
  assert.deepEqual(positionsAt(after,91),positionsAt(before,91));
  assert.equal(after.rings.find(r=>r.folderId==='fa')!.name,'Rinominata');
  assert.equal(after.byId.get('p')!.ringId,'fa');
});

test('byte and link changes cannot move the note to a different centre',()=>{
  const input=sample(),before=buildGraph(input,options);
  const changed={...input,notes:input.notes.map(n=>n.id==='p'?{...n,bytes:1e10,links:['b'],parents:['b']}:n)};
  const after=buildGraph(changed,options,before);
  assert.equal(after.byId.get('p')!.orbit.parentId,'fp');assert.equal(after.byId.get('p')!.bodyClass,'planet');
  assert.deepEqual(positionsAt(after,37),positionsAt(before,37));
});

test('adding or removing a top folder preserves all surviving old positions at elapsed time',()=>{
  const input=sample(),before=buildGraph(input,options);
  const added:VaultSnapshot={folders:[...input.folders,folder('fc','C')],notes:[...input.notes,note('c','C/c.md')]};
  const after=buildGraph(added,options,before);
  for(const [id,p]of positionsAt(before,900))assert.deepEqual(positionsAt(after,900).get(id),p);
  const removed={folders:added.folders.filter(f=>!f.path.startsWith('A')),notes:added.notes.filter(n=>!n.path.startsWith('A/'))};
  const last=buildGraph(removed,options,after);
  for(const [id,p]of positionsAt(after,900))if(last.byId.has(id))assert.deepEqual(positionsAt(last,900).get(id),p);
});

test('adding a main-ring centre retains existing phases and every centre shares velocity',()=>{
  const input=sample(),before=buildGraph(input,options);
  const after=buildGraph({folders:[...input.folders,folder('fnew','A/Nuovo')],notes:input.notes},options,before);
  for(const [id,p]of positionsAt(before,300))assert.deepEqual(positionsAt(after,300).get(id),p);
  const centres=after.nodes.filter(n=>n.ringId==='fa'&&n.orbit.parentId===null);
  for(const n of centres){assert.equal(n.orbit.speed,centres[0].orbit.speed);assert.equal(n.orbit.radius,centres[0].orbit.radius);}
  const initial=positionsAt(after,0),later=positionsAt(after,1500);
  for(let i=0;i<centres.length;i++)for(let j=i+1;j<centres.length;j++)assert.ok(Math.abs(distance(initial.get(centres[i].id)!,initial.get(centres[j].id)!)-distance(later.get(centres[i].id)!,later.get(centres[j].id)!))<1e-8);
});

test('adding local notes fills unused slots without moving pre-existing notes',()=>{
  const input=sample(),before=buildGraph(input,options);
  const extra=Array.from({length:35},(_,i)=>note('extra'+i,'A/Progetto/extra'+i+'.md'));
  const after=buildGraph({folders:input.folders,notes:[...input.notes,...extra]},options,before);
  for(const [id,p]of positionsAt(before,91))assert.deepEqual(positionsAt(after,91).get(id),p);
  const removed=buildGraph({folders:input.folders,notes:[...input.notes,...extra.filter((_,i)=>i%2)]},options,after);
  for(const [id,p]of positionsAt(after,91))if(removed.byId.has(id))assert.deepEqual(positionsAt(removed,91).get(id),p);
});

test('moving a subtree changes its ring but leaves unrelated systems and semantic links intact',()=>{
  const input=sample(),before=buildGraph(input,options);
  const changed:VaultSnapshot={folders:input.folders.map(f=>({...f,path:f.path.replace(/^A\/Progetto/,'B/Progetto')})),notes:input.notes.map(n=>({...n,path:n.path.replace(/^A\/Progetto/,'B/Progetto')}))};
  const after=buildGraph(changed,options,before);
  assert.equal(after.byId.get('fp')!.parentFolderId,'fb');assert.equal(after.byId.get('d')!.ringId,'fb');
  const moved=new Set(['fp','fd','p','d']);
  for(const [id,p]of positionsAt(before,37))if(!moved.has(id))assert.deepEqual(positionsAt(after,37).get(id),p);
});

test('per-ring spacing and speed changes leave other rings untouched',()=>{
  const input=sample(),before=buildGraph(input,options);
  const after=buildGraph(input,{...options,ringPreferences:{fa:{spacing:1.6,speed:2}}},before);
  assert.equal(after.byId.get('b')!.orbit.radius,before.byId.get('b')!.orbit.radius);
  assert.deepEqual(positionsAt(after,140).get('b'),positionsAt(before,140).get('b'));
  assert.equal(after.byId.get('fa')!.orbit.radius,before.byId.get('fa')!.orbit.radius);
  assert.equal(after.byId.get('fa')!.orbit.speed,before.byId.get('fa')!.orbit.speed*2);
  assert.ok(after.byId.get('p')!.orbit.radius>before.byId.get('p')!.orbit.radius);
});

test('explicit ring order is respected without modifying the physical folder tree',()=>{
  const graph=buildGraph(sample(),{...options,ringOrder:['fb','fa']});
  assert.deepEqual(graph.rootFolderIds,['fb','fa']);
  assert.ok(graph.rings[0].radius<graph.rings[1].radius);
  assert.equal(graph.byId.get('p')!.parentFolderId,'fp');
  assert.equal(graph.byId.get('fp')!.ringId,'fa');
});

test('root-only attachments remain separate from page counters and honour filters',()=>{
  const graph=buildGraph([note('a','x.pdf',{isAttachment:true,extension:'pdf'})],options);
  assert.equal(graph.byId.get(ROOT_ID)!.totalNotes,0);
  assert.equal(graph.folders.length,0);
  assert.equal(graph.nodes.filter(n=>n.kind==='attachment').length,1);
  assert.equal(filterNodes(graph,defaultFilters()).filter(n=>n.kind==='attachment').length,0);
});

