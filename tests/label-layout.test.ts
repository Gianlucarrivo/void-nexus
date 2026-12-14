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
  const obstacles=i===2?[[0,0,400,900]]:i<25?[[270,265,375,318]]:[];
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
