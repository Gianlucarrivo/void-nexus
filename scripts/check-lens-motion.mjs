import {build} from 'esbuild';
import {chromium,webkit} from 'playwright';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
await mkdir('prove3',{recursive:true});
const js=(await build({stdin:{contents:`
import {firmament} from './src/cluster/sky';
import {diskPose} from './src/cluster/disk-pose';
import {horizon,gpu} from './src/cluster/horizon';
import {options} from './src/cluster/options';
const g=document.querySelector('canvas').getContext('2d',{willReadFrequently:true});
window.sky=(theme,clouds,tone)=>{
 g.drawImage(firmament(100,clouds,theme,tone),0,0,500,500);
 const a=g.getImageData(0,0,500,500).data;
 let curtain=0,sea=0;
 const sums=[0,0,0];
 for(let i=0;i<a.length;i+=4){
  const peak=Math.max(a[i],a[i+1],a[i+2]);
  if(i<500000&&peak>20)curtain++;
  if(i>500000&&peak>13)sea++;
  for(let j=0;j<3;j++)sums[j]+=a[i+j];
 }
 return [curtain,sea,...sums.map(v=>Math.round(v/2500))];
};
window.check=(quality,theme,grid)=>{
 Object.assign(options,{theme,quality,swarm:100,tone:10});
 function render(yaw=0,tilt=0,t=0,bend=100){
  options.bend=bend;
  g.fillStyle='#070707';g.fillRect(0,0,500,500);
  if(grid){g.fillStyle='#bbb';for(let i=0;i<500;i+=11){g.fillRect(i,0,1,500);g.fillRect(0,i,500,1)}}
  // Isolate the lens from the rotating disk and polar jets.
  const pose=diskPose(theme,9,0,0,0);
  horizon(g,250,250,37,t,{...pose,yaw,pitch:tilt});
  return g.getImageData(0,0,500,500).data;
 }
 const diff=(a,b)=>{
  let sum=0,n=0;
  for(let y=70;y<430;y++)for(let x=70;x<430;x++){
   const r=(x-249.5)**2+(y-249.5)**2;
   if(r<115**2||r>153**2||Math.abs(y-250)<40)continue;
   const i=(500*y+x)*4;
   n++;sum+=Math.abs(a[i]-b[i]);
  }
  return sum/n;
 };
 const base=render();
 return {gpu:gpu(),yaw:diff(base,render(.83)),tilt:diff(base,render(0,.64)),moving:diff(base,render(0,0,1.2)),
  frame:diff(base,render(0,0,.4/60)),paused:diff(base,render()),loop:diff(base,render(2*Math.PI)),
  off:diff(render(0,0,0,0),render(.8,.4,0,0))};
};`,resolveDir:process.cwd()},bundle:true,format:'iife',write:false})).outputFiles[0].text;
const failures=[];
for(const engine of [chromium,webkit]){
 const b=await engine.launch();
 try{
  const p=await b.newPage({viewport:{width:500,height:500}});
  await p.setContent('<style>body{margin:0}</style><canvas width=500 height=500></canvas>');
  await p.evaluate(webkit=>{window.createEl=t=>document.createElement(t);window.nexusSource={loadVisuals:()=>({}),webkit,language:'it'}},engine===webkit);
  await p.evaluate(()=>{
   const get=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(type,...args){
    const c=get.call(this,type,...args);
    if(type==='webgl2')window.testGL=c;
    return c;
   };
  });
  await p.addScriptTag({content:js});
  const sky=await p.evaluate(()=>Array.from({length:11},(_,i)=>window.sky(1,100,i)));
  const reset=await p.evaluate(()=>window.sky(1,100,0));
  const fields=await p.evaluate(()=>Array.from({length:5},(_,t)=>
    Array.from({length:11},(_,i)=>window.sky(t,100,i))));
  console.log(engine.name(),sky);
  assert.deepEqual(reset,sky[0]);
  for(const [curtain,sea] of sky)assert(curtain>14000&&sea>8000);
  // A palette switch must update the cached field even with the same
  // brightness, geometry and coverage. Only Graphite is monochrome.
  for(const row of fields){
   assert.equal(new Set(row.map(s=>s.join())).size,11,'Every palette should tint its clouds');
   for(const [tone,s] of row.entries()){
    const spread=Math.max(...s.slice(2))-Math.min(...s.slice(2));
    if(tone===10)assert.equal(spread,0);
    else assert(spread>4,'missing cloud pigment '+tone);
   }
  }
  assert.equal(new Set(fields.map(row=>row[0].join())).size,5,'Original follows each style');
  for(const theme of [0,1]){
   const [clear,off,restore]=await p.evaluate(t=>[window.sky(t,0,4),window.sky(t,0,9),window.sky(t,100,10)],theme);
   assert.deepEqual(clear.slice(0,2),[0,0]);
   assert.deepEqual(clear,off);
   assert.deepEqual(restore,fields[theme][10]);
  }
  for(const [quality,theme,grid] of [[1,0,false],[2,0,true],[0,0,true],[1,1,true],[1,2,true],[1,3,true],[1,4,true]]){
   const m=await p.evaluate(args=>window.check(...args),[quality,theme,grid]);
   console.log(engine.name(),quality,theme,grid,JSON.stringify(m));
   if(!m.gpu||Math.min(m.yaw,m.tilt)<(grid?7:2)||m.moving<(grid?3:1.5)||m.frame>m.moving*.36||m.paused>.1||m.loop>.1||m.off>1.3)failures.push([engine.name(),quality,theme,grid]);
  }
  const recovered=await p.evaluate(async()=>{
   const gl=window.testGL;
   const ext=gl.getExtension('WEBGL_lose_context');
   if(!ext)return 'unsupported';
   const lost=new Promise(resolve=>gl.canvas.addEventListener('webglcontextlost',()=>resolve(true),{once:true}));
   ext.loseContext();await lost;
   return window.check(1,0,false).gpu;
  });
  console.log(engine.name(),'GPU active after context loss',recovered);
  if(recovered===true)failures.push('lost context still active');
 }finally{await b.close()}
}
assert.deepEqual(failures,[]);
