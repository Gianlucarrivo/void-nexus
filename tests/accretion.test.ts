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
