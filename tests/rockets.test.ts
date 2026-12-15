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

test('the head releases a shrinking wake at the destination instead of cutting the whole trail',()=>{
 const a={x:0,y:0,root:'a',ancestry:['a'],v:{id:'a'}},b={...a,x:200,v:{id:'b'}};
 const r=rockets([{a,b}]);
 const stroke:number[]=[];
 const g={createLinearGradient:(x:number,y:number,u:number)=>{stroke.push(u-x);return {addColorStop(){}}},beginPath(){},moveTo(){},lineTo(){},stroke(){},drawImage(){},arc(){},fill(){}} as unknown as CanvasRenderingContext2D;
 for(const t of [.37,.7,.99])r.draw(g,(t-.37)*.32*Math.sqrt(200/300),'','',1,'#ffffff',{} as HTMLCanvasElement,false);
 assert.ok(stroke.at(-1)!<stroke[0]*.3);
 assert.ok(stroke.at(-1)!>0);
});

test('short links complete a passage faster, without a change of destination on zoom',()=>{
 const short=measure(36),long=measure(300);
 assert.ok(short.durations.every((v,i)=>v<long.durations[i]*.55));
 const a={x:0,y:0,root:'a',ancestry:['a'],v:{id:'a'}},b={...a,x:30,v:{id:'b'}};
 const r=rockets([{a,b}]);
 const g={createLinearGradient:()=>({addColorStop(){}}),beginPath(){},moveTo(){},lineTo(){},stroke(){},drawImage(){},arc(){},fill(){}} as unknown as CanvasRenderingContext2D;
 const draw=(time:number)=>{r.draw(g,time,'','',1,'#ffffff',{} as HTMLCanvasElement,false);return r.flights[0]};
 const first=draw(0);
 b.x=350;
 const second=draw(.001);
 assert.ok(second.t>first.t&&second.t-first.t<.015);
 assert.equal(second.x,b.x*second.t);
});

test('focus filters live flights without restarting them or concentrating the global budget',()=>{
 const point=(i:number)=>({x:0,y:0,root:'a',ancestry:['a',i<40?'child':'other'],v:{id:String(i)}});
 const r=rockets(Array.from({length:200},(_,i)=>({a:point(i),b:{...point(i),v:{id:'to'+i}}})));
 const draw=(folder:string)=>{r.draw({} as CanvasRenderingContext2D,1,folder,'',32,'#ffffff',{} as HTMLCanvasElement,false);return [...r.flights]};
 const all=draw(''),local=draw('child');
 assert.ok(local.length>0&&local.length<=7);
 assert.deepEqual(local,all.filter(f=>Number(f.from)<40).slice(0,local.length));
 assert.deepEqual(draw(''),all);
});
