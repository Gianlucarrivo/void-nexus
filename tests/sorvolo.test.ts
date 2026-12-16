import test from 'node:test';
import assert from 'node:assert/strict';
import {flightPath,mayFly} from '../src/cluster/flight';
import {palette,tones,aspects} from '../src/cluster/colors';

test('Sorvolo parte solo su una mappa disponibile e dopo il ritardo',()=>{
 assert(!mayFly(3,179999,false));assert(mayFly(3,180000,false));
 assert(!mayFly(0,999999,false));assert(!mayFly(1,60001,true));
});
test('Sorvolo mantiene la continuità del movimento su più cicli',()=>{
 let state=42;const leg=flightPath(()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296));
 for(let i=0;i<2000;i++){
   const a=leg(i/10),b=leg((i+1)/10);
   assert(Math.abs(Math.log(b.scale/a.scale))<.010);
   assert(Math.abs(b.tilt-a.tilt)<.0039);
   assert(Math.abs(b.yaw-a.yaw)<.0076);
   assert(a.scale>=.95&&a.scale<=1.05);
 }
});
test('Gli aspetti condividono una base neutra sotto le nuvole',()=>{
 assert.equal(tones.length,11);
 for(let i=0;i<tones.length;i++){
  const variants=aspects.map((_,j)=>palette(j,i));
  for(const p of variants)assert.equal(p.sky,'#202021');
  for(const p of variants)assert(new Set([p.sky,p.rim,p.jet,p.star,p.chip]).size>=4);
 }
});

test('Ogni sorvolo parte al centro e segue una sequenza indipendente',()=>{
 const a=flightPath(()=>.27),b=flightPath(()=>.72);
 assert.equal(a(0).scale,1);assert.equal(b(0).scale,1);
 assert(a(8).yaw<0&&b(8).yaw>0);
 assert.notEqual(a(8).scale,b(8).scale);
});

test('Grafite tiene il fuoco nel disco, le note e il cielo neutri in ogni aspetto',()=>{
 const i=tones.findIndex(t=>t.title==='Grafite'||t.title==='Graphite');
 assert.equal(i,10);
 for(let j=0;j<aspects.length;j++){
  const p=palette(j,i);
  for(const hex of [p.star,p.line,p.accent,p.sky]){
   const c=hex.slice(1).match(/../g)!.map(x=>parseInt(x,16));
   assert(Math.max(...c)-Math.min(...c)<=10);
  }
  assert(p.disk[0]>p.disk[1]&&p.disk[1]>p.disk[2]);
  assert(p.disk[1]>=.65&&p.disk[2]>=.4);
  assert(p.outer[2]<p.disk[2]&&p.outer[1]<p.disk[1]);
  assert(Math.max(...p.mist)<.25);
 }
});

import {diskPose} from '../src/cluster/disk-pose';
test('Il disco cambia apertura con il trascinamento e ritorna dopo 360 gradi',()=>{
 const tau=2*Math.PI;
 for(let i=0;i<aspects.length;i++){
  const pose=(yaw:number,tilt=0)=>diskPose(i,9,yaw,tilt,0);
  const a=pose(0),b=pose(Math.PI),c=pose(tau);
  assert(Math.abs(a.inc+b.inc)<1e-8&&Math.abs(a.inc-b.inc)>.3);
  assert(Math.abs(pose(1.2).phase)>.8);
  assert(Math.abs(pose(0,.5).inc-a.inc)>.32);
  for(const key of ['inc','angle','phase'] as const)assert(Math.abs(a[key]-c[key])<1e-8);
  for(const degrees of [-80,0,80])for(let n=0;n<60;n++){
   const p=diskPose(i,degrees,tau*n/60,1.45*Math.sin(n),n);
   assert(Object.values(p).every(Number.isFinite));
  }
 }
});

test('Nuvole e disco hanno pigmenti indipendenti e saturazione contenuta',()=>{
 for(let j=0;j<aspects.length;j++)for(let i=0;i<tones.length;i++){
  const p=palette(j,i);
  if(p.graphite){
   assert.deepEqual(p.curtain,[.86,.86,.86]);
   assert.deepEqual(p.veil,[.71,.71,.71]);
   continue;
  }
  const normalized=(c:number[])=>c.map(x=>x/Math.max(...c));
  const distance=(a:number[],b:number[])=>Math.max(...normalized(a).map((x,k)=>Math.abs(x-normalized(b)[k])));
  assert(distance(p.curtain,p.veil)>.14);
  assert(distance(p.disk,p.curtain)>.1);
  assert(Math.min(...p.disk)>.42);
  for(const c of [p.curtain,p.veil])assert(Math.min(...normalized(c))>.5);
 }
});
