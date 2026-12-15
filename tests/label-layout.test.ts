import test from 'node:test';
import assert from 'node:assert/strict';
import {labelPose,type LabelPose} from '../src/cluster/label-layout';

const bounds={left:8,right:385,top:55,bottom:730,mobile:true,hx:196,hy:400,radius:36};
test('Il nome segue la stella senza invertire lato o allineamento al centro',()=>{
 let pose:LabelPose|undefined;
 for(let i=0;i<130;i++){
  pose=labelPose(145+i*.75,200,95,38,bounds,[],pose,1/60,false);
  assert.equal(pose.west,true);
  assert.equal(pose.dx,-109);
  assert.equal(pose.dy,-24);
  assert.equal(pose.alpha,1);
 }
});
test('Una collisione breve non spegne il nome e le correzioni sono limitate',()=>{
 let pose=labelPose(280,300,90,38,bounds,[],undefined,1/60,false);
 for(let i=0;i<50;i++){
  const prev=pose;
  const obstacles=i===2?[[0,0,400,900]]:i<3?[[270,265,375,318]]:[];
  pose=labelPose(280,300,90,38,bounds,obstacles,prev,.04,false);
  assert(Math.hypot(pose.dx-prev.dx,pose.dy-prev.dy)<=8.00001);
  assert.equal(pose.alpha,1);
 }
 assert(Math.abs(pose.dy+24)<.1);
});
test('L’uscita e il rientro graduali non lasciano etichette invisibili permanenti',()=>{
 let pose=labelPose(130,300,85,36,bounds,[],undefined,.05,false);
 for(const x of [-55,180]){
  for(let i=0;i<10;i++){
   const prev=pose;
   pose=labelPose(x,300,85,36,bounds,[],pose,.05,false);
   assert(Math.abs(pose.alpha-prev.alpha)<=.25);
  }
  assert.equal(pose.alpha,x<0?0:1);
 }
});
test('folder names centre on the group without a marker gap',()=>{
 const pose=labelPose(145,200,94,38,bounds,[],undefined,0,true,true);
 assert.equal(pose.dx,-47);
 assert.equal(pose.dy,-19);
});

test('a passing neighbour never displaces a folder from its orbit',()=>{
 let pose=labelPose(145,200,94,38,bounds,[],undefined,0,false,true);
 for(let i=0;i<120;i++){
  const collision=i>10&&i<70?[[110,177,190,228]]:[];
  pose=labelPose(145+i*.25,200,94,38,bounds,collision,pose,1/60,false,true);
  assert.equal(pose.dx,-47);
  assert.equal(pose.dy,-19);
  if(i===65)assert.equal(pose.alpha,0);
 }
 assert.equal(pose.alpha,1);
});

test('a sustained occlusion of a page fades at the original bearing, then recovers',()=>{
 let p=labelPose(280,300,90,38,bounds,[],undefined,0,false);
 for(let i=0;i<50;i++){
  p=labelPose(280,300,90,38,bounds,i<25?[[270,265,375,318]]:[],p,.04,false);
  assert.equal(p.dx,14);
  assert.equal(p.dy,-24);
  if(i===24)assert.equal(p.alpha,0);
 }
 assert.equal(p.alpha,1);
});

import {reserveAnchor} from '../src/cluster/label-layout';
test('overlapping folder names get separate world anchors before the first frame',()=>{
 const first=reserveAnchor(.94,.1,[],.51);
 const second=reserveAnchor(.97,.09,[first],.51);
 assert.ok(Math.hypot(first.x-second.x,first.y-second.y)>=.51);
 assert.deepEqual(second,reserveAnchor(.97,.09,[first],.51));
});
