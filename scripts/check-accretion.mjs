import {build} from 'esbuild';
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
await mkdir('prove3',{recursive:true});
const code=(await build({stdin:{contents:`
import {horizon,gpu} from './src/cluster/horizon';
import {options} from './src/cluster/options';
import {diskPose} from './src/cluster/disk-pose';
const canvas=document.querySelector('canvas'),g=canvas.getContext('2d');
window.draw=({theme=0,tone=10,time=0,bend=100,grid=false,tilt=9,quality=1,phase=0})=>{
 Object.assign(options,{theme,tone,bend,quality});
 g.fillStyle='#070707';g.fillRect(0,0,500,500);
 if(grid){g.fillStyle='#666';for(let i=0;i<500;i+=13){g.fillRect(i,0,1,500);g.fillRect(0,i,500,1)}}
 const pose=diskPose(theme,tilt,0,0,0);pose.phase=phase;
 horizon(g,250,250,37,time,pose);
 const data=g.getImageData(0,0,500,500).data;
 function sample(u,v,d=.06){
  let l=0,n=0;
  for(let x=u-d;x<u+d;x+=.02)for(let y=v-d;y<v+d;y+=.02){
    const j=4*(Math.floor(250+37*(x*Math.cos(.131)-y*Math.sin(.131)))+500*Math.floor(250+37*(x*Math.sin(.131)+y*Math.cos(.131))));
    n++;l+=(data[j]+data[j+1]+data[j+2])/3;
  }
  return Math.round(l/n)
 }
 return {gpu:gpu(),left:sample(-4,0),right:sample(4,0),tip:sample(-4.65,-.08),peak:sample(-1.25,0),umbra:sample(0,.64),top:sample(0,-1.26),bottom:sample(0,1.31),skirt:sample(0,2.01),edge:sample(0,-2.14),stream:sample(0,-.08),upper:sample(0,-.24),lower:sample(0,.24),lens:sample(1.6,-2.55,.03),outer:sample(4.92,1.1,.03)};
};`,resolveDir:process.cwd()},write:false,bundle:true,format:'iife'})).outputFiles[0].text;
for(const engine of [chromium,webkit]){
 const b=await engine.launch();
 try{
 const p=await b.newPage({viewport:{width:500,height:500}});
 p.on('console',s=>{if(s.type()==='warning'||s.type()==='error')console.warn(s.text().slice(0,500))});
 await p.setContent('<style>body{margin:0}</style><canvas width=500 height=500></canvas>');
 await p.evaluate(webkit=>{window.createEl=t=>document.createElement(t);window.nexusSource={loadVisuals:()=>({}),webkit,language:'it'}},engine.name()==='webkit');
 await p.addScriptTag({content:code});
 const draw=opts=>p.evaluate(opts=>window.draw(opts),opts);
 const s=await draw({});console.log(engine.name(),s);
 await p.screenshot({path:'prove3/core-'+engine.name()+'.png'});
 assert(s.gpu);assert(s.left>104&&s.left<210&&s.right>57&&s.right<s.left,'asymmetric tapered wings');
 assert(s.peak>221&&s.umbra<35&&s.top>177&&s.bottom>175,'bright inner image, open shadow');
 assert(s.skirt>32&&s.edge<39,'lower arc deeper than upper');
 assert(s.stream>196&&s.upper>s.lower+38,'foreground crosses just above the centre');
 const a=await draw({bend:0,grid:true}),z=await draw({bend:180,grid:true});
 assert(a.outer===z.outer&&a.lens!==z.lens,'local sky distortion');
 for(let theme=0;theme<5;theme++)for(let tone=0;tone<=10;tone++){
  const m=await draw({theme,tone,time:45,quality:tone%3});
  assert(m.gpu&&m.umbra<95&&Math.max(m.top,m.bottom,m.peak,m.stream)>57,'unlit or occluded '+theme+'/'+tone);
 }
 console.log(engine.name(),'55 variants OK');
 // Exercise the non-WebGL route without disabling the machine's GPU.
 const cpu=await b.newPage({viewport:{width:500,height:500}});
 await cpu.setContent('<style>body{margin:0}</style><canvas width=500 height=500></canvas>');
 await cpu.evaluate(()=>{
  window.createEl=t=>document.createElement(t);window.nexusSource={loadVisuals:()=>({}),webkit:false,language:'it'};
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(k,...args){return k==='webgl2'?null:get.call(this,k,...args)};
 });
 await cpu.addScriptTag({content:code});
 for(let theme=0;theme<5;theme++){
  const m=await cpu.evaluate(theme=>window.draw({theme}),theme);
  assert(!m.gpu&&m.umbra<70);
  if(!theme)assert(m.left>60&&m.left>m.right&&m.right>25,'Canvas should preserve the stream');
  await cpu.screenshot({path:'prove3/fallback-'+theme+'.png'});
 }
 for(const page of [p,cpu])for(let theme=0;theme<5;theme++){
  const jump=await page.evaluate(theme=>{
   const g=document.querySelector('canvas').getContext('2d');
   const pixels=phase=>{window.draw({theme,phase,quality:2});return g.getImageData(110,110,280,280).data};
   const a=pixels(-Math.PI),b=pixels(Math.PI);
   let n=0;
   for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])>4)n++;
   return n;
  },theme);
  assert(jump<50,'phase wrap '+theme+' '+(page===cpu?'Canvas':'WebGL')+' '+jump);
 }
 for(const page of [p,cpu])for(let theme=0;theme<5;theme++)for(const tilt of [9,45]){
  const difference=await page.evaluate(({theme,tilt})=>{
   const g=document.querySelector('canvas').getContext('2d');
   const pixels=degrees=>{window.draw({theme,tilt:degrees});return g.getImageData(160,160,180,180).data};
   const a=pixels(-tilt),b=pixels(tilt);
   let n=0;
   for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])>4)n++;
   return n;
  },{theme,tilt});
  assert(difference>100,'signed tilt '+theme+' '+tilt+' '+(page===cpu?'Canvas':'WebGL')+' '+difference);
 }
 }finally{await b.close()}
}
