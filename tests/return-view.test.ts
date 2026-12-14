import test from 'node:test';
import assert from 'node:assert/strict';
import {returnView} from '../src/cluster/return-view';

test('Only a rotation arms a return. A gesture postpones it, even in mid-flight',()=>{
 const r=returnView();
 const tick=(ms:number,delay=5,busy=false)=>r.sample(ms,delay,busy,false,Math.PI*2+.8,-.3,34,10,2);
 r.activity(0);assert.equal(tick(7000),undefined);
 r.arm(10000);assert.equal(tick(14999),undefined);assert.equal(tick(15000,0),undefined);
 assert.equal(tick(15000,5,true),undefined);
 const a=tick(15000)!;assert(Math.abs(a.yaw-.8)<1e-8);
 assert.equal(tick(15525)?.zoom,1.5);
 r.activity(15600);assert.equal(tick(20599),undefined);
 assert(tick(20600));assert.deepEqual(tick(21650),{yaw:0,tilt:0,panX:0,panY:0,zoom:1});
 assert.equal(tick(30000),undefined);
});
test('Reduced motion settles immediately, explicit home cancels a pending return',()=>{
 const r=returnView();
 const tick=()=>r.sample(5000,5,false,true,1,.25,0,0,3);
 r.arm(0);assert.equal(tick()?.zoom,1);
 r.arm(0);r.cancel();assert.equal(tick(),undefined);
});
