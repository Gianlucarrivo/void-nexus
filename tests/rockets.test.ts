import test from 'node:test';
import assert from 'node:assert/strict';
import {rockets} from '../src/cluster/rockets';

function measure(distance:number,mobile=false) {
  const point=(id:string,x:number)=>({x,y:20,v:{id},root:'a',ancestry:['a']});
  const result=rockets(Array.from({length:6},(_,i)=>({a:point('start'+i,0),b:point('end'+i,distance)})));
  const tails:number[]=[];
  const context={
    createLinearGradient:(x:number,y:number,u:number,v:number)=>{
      tails.push(Math.hypot(u-x,v-y));return {addColorStop(){}};
    },
    beginPath(){},moveTo(){},lineTo(){},stroke(){},drawImage(){},arc(){},fill(){}
  } as unknown as CanvasRenderingContext2D;
  function sample(t:number){
    result.draw(context,t,'','',6,'#aabbcc',{} as HTMLCanvasElement,mobile);
    return result.flights.map(f=>f.t);
  }
  const first=sample(0),second=sample(.01);
  return {length:Math.max(...tails),durations:first.map((t,i)=>.01/((second[i]-t+1)%1))};
}
test('Rocket · traversata quattro volte più rapida su ciascuna corsia',()=>{
  const {durations}=measure(300);
  for(const [i,t] of durations.entries())assert(Math.abs(t-(1.28+.18*i)/4)<1e-6,'Durata in secondi '+t);
});
test('Rocket · la coda disegnata è limitata a 32 px su desktop, 22 px su mobile e al 28% del tratto',()=>{
  assert.equal(measure(500).length,32);assert.equal(measure(500,true).length,22);
  assert.equal(measure(36).length.toFixed(1),'10.1');
});
