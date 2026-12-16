import test from 'node:test';
import assert from 'node:assert/strict';
import {hoverLights,hoverSpread,hoverBeacon} from '../src/cluster/hover';

test('Surrounding clusters fade before the local stars finish growing',()=>{
 const sample=hoverLights();
 let active=1,other=1;
 for(let i=1;i<=16;i++){
  active=sample('active',active,1.72,.05,false);
  other=sample('other',other,.38,.05,false);
  if(i===2){assert(active<1.10);assert(other<.95)}
  if(i===6){assert(active>1&&active<1.40);assert.equal(other,.38)}
 }
 assert.equal(active,1.72);
 assert.equal(other,.38);
});

test('Rapid switches and reversals start from the displayed level, even for nested folders',()=>{
 const sample=hoverLights();
 let gain=sample('folder',.68,1.42,.09,false);
 assert(gain>.68&&gain<1);
 for(const target of [.68,1,1.42,.68,1.42]){
  assert.equal(sample('folder',gain,target,0,false),gain);
  const next=sample('folder',gain,target,.07,false);
  assert(next>=Math.min(gain,target)&&next<=Math.max(gain,target));
  gain=next;
 }
 assert.equal(sample('folder',gain,1.42,.85,false),1.42);
 assert.equal(sample('folder',1.42,1,.50,false),1);
});

test('Frame rate does not change the preview and reduced motion settles immediately',()=>{
 const byRate=(fps:number)=>{
  const sample=hoverLights();
  let gain=1;
  for(let i=0;i<fps*.5;i++)gain=sample('root',gain,1.72,1/fps,false);
  return gain;
 };
 assert(Math.abs(byRate(30)-byRate(120))<1e-10);
 const sample=hoverLights();
 const halfway=sample('root',1,1.72,.37,false);
 assert.equal(sample('root',halfway,1.72,0,true),1.72);
 assert.equal(sample('root',1.72,1,0,true),1);
 assert.equal(sample('root',1,1.72,0,false),1);
});

test('Overview expansion remains bounded and depends only on the cluster animation',()=>{
 assert.equal(hoverSpread(0),0);
 assert(hoverSpread(1)>.05&&hoverSpread(1)<.08);
 assert(hoverSpread(.5)>0&&hoverSpread(.5)<hoverSpread(1));
});

test('Most notes keep a compact nucleus while brighter stars and system centres carry the rays',()=>{
 const batch=Array.from({length:140},(_,i)=>hoverBeacon(i%14===0,((i+.5)/140)**2));
 const bright=batch.filter(Boolean).length;
 assert(bright>=18&&bright<=28);
 assert(hoverBeacon(true,.4));
 assert(!hoverBeacon(false,.4));
 assert(hoverBeacon(false,.9));
});

test('A direct switch does not stop at neutral luminance or wait for the spotlight',()=>{
 const sample=hoverLights();
 let gain=.38;
 const series:number[]=[];
 for(let i=0;i<36;i++){gain=sample('root',gain,1.72,.02,false);series.push(gain)}
 assert(series[7]-series[6]>.013&&series[8]-series[7]>.013);
 assert(series.every((v,i)=>!i||v>series[i-1]));
});

import {stellarRise} from '../src/cluster/hover';
test('The stagger preserves intensity at both ends and cannot reverse a rising star',()=>{
 const phases=Array.from({length:48},(_,i)=>i*Math.PI/24);
 for(const p of phases){
  assert.equal(stellarRise(0,p),0);assert.equal(stellarRise(1,p),1);
  for(let i=1;i<=30;i++)assert(stellarRise(i/30,p)>stellarRise((i-1)/30,p));
 }
 assert.notEqual(stellarRise(.5,0),stellarRise(.5,1));
});

import {waveLight} from '../src/cluster/hover';
test('The light front reaches nearby stars first, reverses continuously and settles under reduced motion',()=>{
 assert.equal(typeof waveLight,'function');
 assert(waveLight(0,true,.33,0,false)>.85);
 assert.equal(waveLight(0,true,.33,1,false),0);
 assert.equal(waveLight(0,true,1.1,1,false),1);
 assert.equal(waveLight(.58,false,0,.4,false),.58);
 assert.equal(waveLight(.58,true,0,.4,false),.58);
 assert.equal(waveLight(.58,false,.38,.4,false),0);
 assert.equal(waveLight(0,true,0,1,true),1);
 assert.equal(waveLight(.7,false,0,0,true),0);
});
