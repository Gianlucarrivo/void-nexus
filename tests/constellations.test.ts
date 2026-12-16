import test from 'node:test';
import assert from 'node:assert/strict';
import {planOrbits} from '../src/cluster/orbits';
import type {CelestialNode} from '../src/types';

function sample(size:number,reverse=false){
 const roots=['A','B','C','D'].map(id=>({id,path:id,kind:'folder',totalNotes:size} as CelestialNode));
 const byId=new Map<string,CelestialNode>(),children=new Map<string,string[]>();
 for(const root of roots){
  const ids=Array.from({length:size},(_,i)=>root.id+'/'+String(i).padStart(4,'0'));
  children.set(root.id,reverse?ids.reverse():ids);
  for(const id of ids)byId.set(id,{id,path:id+'.md',kind:'note'} as CelestialNode);
 }
 return planOrbits(roots,children,byId);
}
test('densely populated sectors gain outer space while retaining inner stars',()=>{
 const radii=(size:number)=>sample(size).stars.map(p=>p.radial).sort((a,b)=>a-b);
 const small=radii(20),large=radii(200);
 assert.ok(large[Math.floor(large.length*.9)]>small[Math.floor(small.length*.9)]+.13);
 assert.ok(large.filter(r=>r<.67).length>large.length*.1);
});
test('equal folders do not repeat a radial pattern or a fixed radial stride',()=>{
 const {stars}=sample(90);
 const steps=new Set(stars.slice(1,90).map((s,i)=>Math.round((s.radial-stars[i].radial)*100)));
 assert.ok(steps.size>35);
 assert.deepEqual(stars,sample(90,true).stars);
});
test('small sibling folders stay in distinct local neighbourhoods',()=>{
 const root={id:'root',path:'Projects',totalNotes:120,kind:'folder'} as CelestialNode;
 const children=new Map<string,string[]>(),byId=new Map<string,CelestialNode>();
 const folders=Array.from({length:10},(_,i)=>'section'+i);
 children.set(root.id,folders);
 for(const id of folders){
  byId.set(id,{id,path:id,kind:'folder',totalNotes:12} as CelestialNode);
  const notes=Array.from({length:12},(_,i)=>id+'/'+i);
  children.set(id,notes);
  for(const name of notes)byId.set(name,{id:name,path:name,kind:'note'} as CelestialNode);
 }
 const {stars}=planOrbits([root],children,byId);
 assert.equal(new Set(stars.map(p=>p.system?.folder)).size,folders.length);
 assert.equal(new Set(stars.map(p=>p.v.id)).size,120);
 for(const id of folders){
  const group=stars.filter(s=>s.ancestry.includes(id));
  assert.equal(group.length,12);
  assert.ok(group.every(p=>p.system.folder===id&&p.system===group[0].system));
  assert.ok(group.every(p=>Math.hypot(p.u,p.vLocal)>.02));
  const r=group.map(s=>s.radial);
  assert.ok(Math.max(...r)-Math.min(...r)<.74);
  const a=group.map(s=>s.offset);
  assert.ok(Math.max(...a)-Math.min(...a)<.88);
 }
});

test('neighbourhoods leave open space between systems',()=>{
 const {stars}=sample(120);
 const systems=new Set(stars.map(p=>p.system));
 assert.ok(systems.size>12);

 assert.ok(stars.every(p=>!p.system.folder));
 // Nearby lanes can overlap in radius. Measure the actual projected
 // gaps between systems, not a mandatory empty circle around the core.
 const sector=stars.filter(p=>p.root==='A');
 let empty=0,total=0;
 for(let a=-.75;a<.75;a+=.04)for(let r=.52;r<1.38;r+=.04){
  total++;
  if(!sector.some(p=>Math.hypot(p.radial*Math.cos(p.offset)-r*Math.cos(a),
   p.radial*Math.sin(p.offset)-r*Math.sin(a))<.055))empty++;
 }
 assert.ok(empty/total>.5);
});

import {systemPose,orbitalRate,peripheralOrbits,scintillation} from '../src/cluster/local-orbit';
test('notes retain both angle and distance relative to the revolving sector',()=>{
 const p=sample(60).stars.find(s=>s.u!==0)!;
 const local=(t:number)=>{
  const a=t*orbitalRate;
  const {cos,sin}=systemPose(p.system,a,1);
  const x=cos*p.u-sin*p.vLocal,y=sin*p.u+cos*p.vLocal;
  return [x*Math.cos(a)+y*Math.sin(a),y*Math.cos(a)-x*Math.sin(a)];
 };
 for(const t of [5,60,3600])assert.ok(local(t).every((v,i)=>Math.abs(v-local(0)[i])<1e-10));
 assert.ok(Math.abs(Math.hypot(...local(0))-Math.hypot(...local(5)))<1e-10);
});
test('a large branch keeps one distinct folder star and all direct pages',()=>{
 const root={id:'a',path:'Root',kind:'folder',totalNotes:165} as CelestialNode;
 const folder={id:'b',path:'Root/Branch',kind:'folder',totalNotes:165} as CelestialNode;
 const ids=Array.from({length:165},(_,i)=>'n'+i);
 const children=new Map([['a',['b']],['b',ids]]);
 const byId=new Map<string,CelestialNode>([['a',root],['b',folder]]);
 for(const id of ids)byId.set(id,{id,path:folder.path+'/'+id,kind:'note'} as CelestialNode);
 const {stars}=planOrbits([root],children,byId);
 const suns=[...new Set(stars.map(p=>p.system))].filter(s=>s.folder);
 assert.deepEqual(suns.map(s=>s.folder),['b']);
 assert.equal(stars.length,165);
 assert.ok(stars.every(p=>p.ancestry.join('/')==='a/b/'+p.v.id));
});

test('outer lights counter-rotate, with a trail behind the head at the measured speeds',()=>{
 assert.ok(peripheralOrbits.some(p=>p.rate<0)&&peripheralOrbits.some(p=>p.rate>0));
 for(const p of peripheralOrbits){
  assert.ok(p.arc*p.rate>0);
  assert.ok(Math.abs(p.rate*.4)>=.08&&Math.abs(p.rate*.4)<.16);
  assert.ok(Math.abs(p.ux*p.vx+p.uy*p.vy)<1e-9);
  assert.ok(Math.abs(Math.hypot(p.ux,p.uy)-Math.hypot(p.vx,p.vy,p.vz))<1e-9);
 }
});
test('scintillation is smooth, bounded and not synchronised',()=>{
 const curve=(n:number)=>Array.from({length:600},(_,i)=>scintillation(n,.35,i/60));
 const a=curve(1),b=curve(4);
 assert.ok(a.every((v,i)=>v>.34&&v<1.4&&(!i||Math.abs(v-a[i-1])<.13)));
 assert.notDeepEqual(a,b);
});

test('peripheral lights cross the graph at different inclinations and distances',()=>{
 const lengths=peripheralOrbits.map(p=>Math.hypot(p.ux,p.uy));
 assert.ok(lengths.filter(r=>r<1.1).length>=2);
 assert.ok(peripheralOrbits.filter((p,i)=>Math.abs(p.vz)/lengths[i]>.7).length>=3);
});
test('isolated small folders use the common orbit before remote lanes',()=>{
 for(const s of sample(4).stars)assert.ok(Math.abs(s.system.radius-.93)<.13);
});

test('Linked sets interleaved by name form compact systems centred on their actual hubs',()=>{
 const root={id:'a',path:'Root',kind:'folder',totalNotes:48} as CelestialNode;
 const ids=Array.from({length:48},(_,i)=>'n'+String(i).padStart(2,'0'));
 const byId=new Map(ids.map(id=>[id,{id,path:id+'.md',kind:'note'} as CelestialNode]));
 const links=new Map(ids.map(id=>[id,new Set<string>()]));
 for(let i=6;i<48;i++){
  links.get(ids[i])!.add(ids[i%6]);links.get(ids[i%6])!.add(ids[i]);
 }
 const plan=(list:string[])=>planOrbits([root],new Map([['a',list]]),byId,undefined,links).stars;
 const stars=plan(ids);
 assert.deepEqual(stars,plan([...ids].reverse()));
 for(const id of ids.slice(0,6)){
  const hub=stars.find(s=>s.v.id===id)!;
  assert.equal(hub.u,0);assert.equal(hub.vLocal,0);
  assert(stars.filter(s=>links.get(id)!.has(s.v.id)).every(s=>s.system===hub.system));
 }
 assert.equal(new Set(stars.map(s=>s.v.id)).size,48);
});
