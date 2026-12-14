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
test('Le palette assegnano accenti indipendenti e reagiscono all’aspetto',()=>{
 assert.equal(tones.length,10);
 for(let i=1;i<tones.length;i++){
  const variants=aspects.map((_,j)=>palette(j,i));
  assert.equal(new Set(variants.map(x=>x.sky)).size,5);
  for(const p of variants)assert(new Set([p.sky,p.rim,p.jet,p.star,p.chip]).size>=4);
 }
});

test('Ogni sorvolo parte al centro e segue una sequenza indipendente',()=>{
 const a=flightPath(()=>.27),b=flightPath(()=>.72);
 assert.equal(a(0).scale,1);assert.equal(b(0).scale,1);
 assert(a(8).yaw<0&&b(8).yaw>0);
 assert.notEqual(a(8).scale,b(8).scale);
});
