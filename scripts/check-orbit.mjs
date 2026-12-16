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
window.draw=({theme=0,tone=10,time=0,bend=100,grid=false,tilt=9,quality=1,phase=0,yaw=0,pitch=0})=>{
 Object.assign(options,{theme,tone,bend,quality});
 g.fillStyle='#070707';g.fillRect(0,0,500,500);
 if(grid){g.fillStyle='#666';for(let i=0;i<500;i+=13){g.fillRect(i,0,1,500);g.fillRect(0,i,500,1)}}
 const pose=diskPose(theme,tilt,yaw,pitch,0);pose.phase+=phase;
 horizon(g,250,250,37,time,pose);
 const data=g.getImageData(0,0,500,500).data;

 // Measure the cross-section perpendicular to the line of nodes.
 const sample=(x,y)=>{
  const a=pose.angle;
  const i=4*(Math.floor(250+37*(x*Math.cos(a)-y*Math.sin(a)))+500*Math.floor(250+37*(x*Math.sin(a)+y*Math.cos(a))));
  return data[i];
 };
 const profile=x=>Array.from({length:321},(_,i)=>(sample(x-.03,(i-160)/37)+sample(x,(i-160)/37)+sample(x+.03,(i-160)/37))/3);
 const outer=profile(3.0),mid=profile(0);
 const core=mid.slice(128,193),peak=Math.max(...core);
 const altitude=(core.indexOf(peak)-32)/37;
 const wings=outer.map((v,i)=>v>50?Math.abs(i-160)/37:0);
 return {inclination:pose.inc,altitude,peak,centre:core[32],outer:outer[160],width:Math.max(...wings),max:Math.max(...outer)};
};

window.continuity=theme=>{
 const g=canvas.getContext('2d');
 function delta(yaw,pitch){
  const read=dy=>{
   window.draw({theme,tilt:35,pitch:pitch+dy,yaw,time:1.75,quality:2});
   return g.getImageData(75,75,350,350).data;
  };
  const a=read(-.0001),b=read(.0001);
  let total=0,n=0;
  for(let i=0;i<a.length;i+=4){total+=Math.abs(a[i]-b[i]);if(Math.abs(a[i]-b[i])>36)n++}
  return [total*4/a.length,n];
 }
 const {inc,angle}=diskPose(theme,35,0,0,0);
 const nx=Math.sin(angle)*Math.cos(inc),ny=-Math.cos(angle)*Math.cos(inc),nz=Math.sin(inc);
 const yaw=Math.atan2(nx,nz),pitch=Math.atan2(ny,Math.hypot(nx,nz));
 const edge=Math.atan(nz/(-ny));
 return [delta(yaw,pitch),delta(yaw+Math.PI,-pitch),delta(0,edge)];
};
`,resolveDir:process.cwd()},write:false,bundle:true,format:'iife'})).outputFiles[0].text;
const failures=[];
for(const engine of [chromium,webkit]){
 const b=await engine.launch();
 try{
 const p=await b.newPage({viewport:{width:500,height:500}});
 p.on('console',s=>{if(s.type()==='warning'||s.type()==='error')console.warn(s.text().slice(0,500))});
 await p.setContent('<style>body{margin:0}</style><canvas width=500 height=500></canvas>');
 await p.evaluate(webkit=>{window.createEl=t=>document.createElement(t);window.nexusSource={loadVisuals:()=>({}),webkit,language:'it'}},engine.name()==='webkit');
 await p.addScriptTag({content:code});
 const draw=opts=>p.evaluate(opts=>window.draw(opts),opts);

 const report=[];
 for(const a of [0,5,9,13,16,19,22,25,28,32,36,41,46,52,60,70,80,89]){
   const m=await draw({tilt:a,quality:2});
   report.push([a,...['altitude','peak','centre','outer','width','max'].map(k=>Number(m[k].toFixed(2)))]);
   if(process.argv[2])await p.screenshot({path:process.argv[2]+'/s'+String(a).padStart(2,'0')+'.png'});
 }
 console.log(engine.name(),'degrees, height, peak, centre, outer midline, extent, outer peak',JSON.stringify(report));
 for(const [a,alt,peak,centre,outer,width,max] of report){
   if(a>=22&&a<=32)assert(Math.abs(alt)>.22&&peak>centre+40,'The foreground should travel off the centre at '+a+'°');
   // The midline at x=3 always contains real emitting gas. Its intensity
   // cannot distinguish a stationary stripe from a projected annulus.
   // Track the outer boundary of the luminous chord instead.
   if(a>=22&&a<=36)assert(width>.6+(a-22)*.051,'The disk edge failed to follow the viewing angle at '+a+'°');
   if(a>=25&&a<=41)assert(peak>150&&centre<35,'Foreground lost before reaching the rim at '+a+'°');
 }
 // Drag vertically in both directions. The near band should cross the
 // shadow while the same outer chord widens, then retrace the same path.
 for(const sign of [-1,1]){
  const samples=[];
  for(const degrees of [0,10,20,30,40,50,60,70,80,70,60,50,40,30,20,10,0]){
   samples.push(await draw({pitch:sign*degrees*Math.PI/180,quality:2,tilt:0}));
  }
  for(let i=0;i<=8;i++)assert.deepEqual(samples[i],samples[16-i]);
  for(let i=2;i<=4;i++)assert(sign*samples[i].altitude<-.22&&samples[i].peak>145);
  for(let i=2;i<=7;i++)assert(samples[i].width>samples[i-1].width);
  assert(samples[3].centre<35&&samples[3].width>1);
 }
 // Test the production camera transform. The polar coordinate chart
 // flips here even though the same points must remain in view.
 for(const cpu of [false,true]){
   const page=cpu?await b.newPage({viewport:{width:500,height:500}}):p;
   if(cpu){
    await page.setContent('<canvas width=500 height=500></canvas>');
    await page.evaluate(()=>{
     window.createEl=t=>document.createElement(t);window.nexusSource={loadVisuals:()=>({}),webkit:false,language:'it'};
     const get=HTMLCanvasElement.prototype.getContext;
     HTMLCanvasElement.prototype.getContext=function(k,...a){return k==='webgl2'?null:get.call(this,k,...a)};
    });
    await page.addScriptTag({content:code});
   }
   for(let theme=0;theme<5;theme++){
    const deltas=await page.evaluate(t=>window.continuity(t),theme);
    console.log(engine.name(),cpu?'Canvas':'WebGL',theme,JSON.stringify(deltas));
    for(const [mean,count] of deltas)if(mean>.55||count>120)failures.push({theme,cpu,mean,count});
   }
 }
 }finally{await b.close()}
}
assert.deepEqual(failures,[]);
