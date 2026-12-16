import test from 'node:test';
import assert from 'node:assert/strict';
import {palette,tones,aspects} from '../src/cluster/colors';
import {diskPose} from '../src/cluster/disk-pose';
test('il disco di riferimento resta vicino a 7.5 gradi durante la rivoluzione',()=>{
 for(let i=0;i<120;i++)assert(Math.abs(diskPose(0,9,0,0,i*Math.PI/60).angle-.131)<.013);
});
test('le 55 varianti mantengono le luci leggibili sullo stesso cielo neutro',()=>{
 for(let style=0;style<aspects.length;style++)for(let tone=0;tone<tones.length;tone++){
  const p=palette(style,tone);
  assert(Math.min(...p.disk)>=.22 && Math.max(...p.disk)>=.85);
  assert(Math.min(...p.beam)>.48);
  assert.equal(p.sky,'#202021');
  assert.equal(p.star,'#eaeaea');
  assert(p.outer.every(v=>Number.isFinite(v)&&v>0&&v<=1));
 }
});
import {lensFrame} from '../src/cluster/disk-pose';
test('la lente ruota nello spazio conservando distanze e continuità',()=>{
 const a=lensFrame(0,0,0),b=lensFrame(0,0,4);
 assert(Math.abs(a[2]-b[2])+Math.abs(a[6]-b[6])>.12);
 for(const t of [-1.4,-.23,0,.7,1.45]){
  const m=lensFrame(.72,t,73),wrapped=lensFrame(.72+Math.PI*2,t,73);
  for(let i=0;i<9;i++)assert(Math.abs(m[i]-wrapped[i])<1e-6);
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)
   assert(Math.abs(m[3*i]*m[3*j]+m[3*i+1]*m[3*j+1]+m[3*i+2]*m[3*j+2]-Number(i===j))<1e-6);
 }
});

import {projectedSlope} from '../src/cluster/disk-pose';
test('la proiezione conserva il segno e apre gli anelli senza inversioni',()=>{
 let last=-2;
 for(let i=-900;i<=900;i++){
  const a=i*Math.PI/1800,d=projectedSlope(a);
  assert(d>last&&Math.abs(d+projectedSlope(-a))<1e-10);
  if(i>-900)assert(d-last<.0026);
  last=d;
 }
 assert.equal(projectedSlope(0),0);
 assert(Math.abs(projectedSlope(Math.PI/2)-1)<.002);
});
test('un punto del disco rimane solidale alla stessa rotazione tridimensionale delle stelle',()=>{
 for(let style=0;style<5;style++)for(const degrees of [-80,-9,0,9,80]){
  const bank=diskPose(style,degrees,0,0,0).angle;
  for(let i=0;i<240;i++){
   const yaw=i*Math.PI/60,tilt=1.45*Math.sin(i*.076);
   const p=diskPose(style,degrees,yaw,tilt,0);
   const u=Math.cos(p.phase),v=-Math.sin(p.phase);
   const x=u*Math.cos(p.angle)-v*Math.sin(p.inc)*Math.sin(p.angle);
   const y=u*Math.sin(p.angle)+v*Math.sin(p.inc)*Math.cos(p.angle);
   const z=v*Math.cos(p.inc);
   const X=Math.cos(bank)*Math.cos(yaw),Y=Math.sin(bank),Z=Math.cos(bank)*Math.sin(yaw);
   assert(Math.hypot(x-X,y-(Y*Math.cos(tilt)-Z*Math.sin(tilt)),z-(Y*Math.sin(tilt)+Z*Math.cos(tilt)))<1e-8);
  }
 }
});
