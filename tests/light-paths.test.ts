import test from 'node:test';
import assert from 'node:assert/strict';
import {lightPaths,impactSteps,angleSteps,maxImpact} from '../src/cluster/light-paths';

const paths=lightPaths();
const impact=(i:number)=>1+(maxImpact-1)*(i/(impactSteps-1))**2;
const value=(i:number,j:number)=>paths[j*impactSteps+i];
test('i raggi critici si avvicinano alla sfera fotonica e i raggi lontani escono',()=>{
 assert.equal(paths.length,impactSteps*angleSteps);
 assert(paths.every(u=>Number.isFinite(u)&&u>=0));
 assert(Math.abs(value(0,angleSteps-1)-Math.sqrt(3))<.04);
 assert.equal(value(impactSteps-1,angleSteps-1),0);
 for(let i=0;i<impactSteps;i+=9){
  let escaped=false;
  for(let j=1;j<angleSteps;j++){
   if(!value(i,j))escaped=true;
   if(escaped)assert.equal(value(i,j),0);
  }
 }
});
test('le traiettorie rispettano la costante del moto di Schwarzschild',()=>{
 const h=2*Math.PI/(angleSteps-1);
 for(let i=0;i<impactSteps;i+=13)for(let j=1;j<angleSteps-1;j+=5){
  const u=value(i,j);
  if(!value(i,j+1))break;
  const du=(value(i,j+1)-value(i,j-1))/(2*h);
  const energy=du*du+u*u-2*u**3/(3*Math.sqrt(3));
  assert(Math.abs(energy-1/impact(i)**2)<.00025);
 }
});
test('il disco lontano viene deviato in archi distinti sui due lati dell’ombra',()=>{
 // Two rays leaving the same annulus, above and below the equator.
 const radius=2.3;
 function findImpact(angle:number){
  const j=Math.round(angle*(angleSteps-1)/(2*Math.PI));
  for(let i=0;i<impactSteps;i++)if(value(i,j)<1/radius)return impact(i);
  throw Error('missing image');
 }
 const top=findImpact(Math.PI+.16),bottom=findImpact(Math.PI-.16);
 assert(top>1&&top<1.6&&bottom>1.6&&bottom>top+.13);
});
