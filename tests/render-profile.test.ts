import test from 'node:test';
import assert from 'node:assert/strict';
import {qualityProfiles,pageWeight,noteRadius} from '../src/cluster/render-profile';
import {leg} from '../src/cluster/flight';
test('Stelle ordinate per dimensione del file e limitate anche a zoom estremi',()=>{
 const bytes=[0,128,1024,4096,16000,64000];
 const r=bytes.map(v=>noteRadius(pageWeight(v),1,false));
 assert(r.every((v,i)=>!i||v>r[i-1]));
 assert.equal(pageWeight(-1),0);assert.equal(pageWeight(NaN),0);
 assert.equal(pageWeight(1e9),1);
 for(const small of [true,false])for(const zoom of [.01,1,7,30])for(const n of [0,500,13000,1e9]){
  const radius=noteRadius(pageWeight(n),zoom,small);
  assert(radius>=.8&&radius<=4.2);
 }
});
test('Qualità crescente con tre livelli distinti',()=>{
 assert.deepEqual(qualityProfiles.map(p=>p.name),['Low','Balanced','High']);
 for(const k of ['resolution','lens','dust','particles'] as const){
  const [a,b,c]=qualityProfiles.map(p=>p[k]);assert(a<b&&b<c);
 }
});
test('Sorvolo privilegia lo zoom e limita rotazione e inclinazione',()=>{
 const samples=Array.from({length:1200},(_,i)=>leg(i*.1));
 const scale=samples.map(p=>p.scale);
 assert(Math.min(...scale)<=1&&Math.max(...scale)>2.35);
 assert(samples.every(p=>Math.abs(p.tilt)<.17));
 const speed=samples.slice(1).map((p,i)=>Math.abs(p.yaw-samples[i].yaw)*10);
 assert(Math.max(...speed)<.03&&Math.min(...speed)>.003);
});
