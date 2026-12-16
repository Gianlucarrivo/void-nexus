import {build} from 'esbuild';
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const code=(await build({stdin:{contents:`
import {horizon,gpu} from './src/cluster/horizon';
import {options} from './src/cluster/options';
import {diskPose} from './src/cluster/disk-pose';
const canvas=document.querySelector('canvas'),g=canvas.getContext('2d');
window.draw=({quality})=>{
 const theme=0,tone=10,bend=100,tilt=9,time=0;
 Object.assign(options,{theme,tone,bend,quality});
 g.fillStyle='#070707';g.fillRect(0,0,546,272);
 const pose=diskPose(theme,tilt,0,0,0);
 horizon(g,270,122,59.5,time,pose);
 const data=g.getImageData(0,0,546,272).data;
function patch(x,y,r=2){
 let sum=0,n=0;
 for(let u=x-r;u<=x+r;u++)for(let v=y-r;v<=y+r;v++){
  const i=4*(Math.floor(270+u*Math.cos(pose.angle)-v*Math.sin(pose.angle))+546*Math.floor(122+v*Math.cos(pose.angle)+u*Math.sin(pose.angle)));
  sum+=.299*data[i]+.587*data[i+1]+.114*data[i+2];n++;
 }
 return Math.round(sum/n);
}
function reach(y){
 let x=0;
 for(let i=72;i<148;i++)if(patch(i,y)>70)x=i;
 return x;
}
// Average short vertical cuts through the tilted lower arc to
// distinguish persistent filaments from individual bright grains.
const curve=[];
for(let r=73;r<=126;r++){
 let sum=0;
 for(let x=-7;x<=7;x++)sum+=patch(x,Math.sqrt(r*r-x*x),0);
 curve.push(sum/15);
}
let peaks=0,trough=255,crest=0;
for(const l of curve){
 if(l>trough+7){crest=l;trough=255}
 if(crest>0&&l>crest)crest=l;
 if(crest>0&&l<crest-7){peaks++;crest=0;trough=l}
 if(!crest)trough=Math.min(trough,l);
}
let dust=0,light=0,count=0;
for(let y=-85;y<=85;y+=2)for(let x=130;x<=196;x+=2){
 if(Math.abs(y)<43)continue;
 const l=patch(x,y,0);
 dust+=l>35?1:0;light+=l;count++;
}
return {peaks,mean:Math.round(curve.reduce((a,b)=>a+b)/curve.length),dust,diffuse:light/count,
gpu:gpu(),crown:patch(80,-45),gap:patch(0,-66,1),rim:patch(0,-76,1),
 top:reach(-45),bottom:reach(60),bend:reach(40),upper:patch(0,-18),lower:patch(0,12),
 left:patch(-48,-24),dark:patch(0,37),spine:patch(0,-6,1)};
};
`,resolveDir:process.cwd()},write:false,bundle:true,format:'iife'})).outputFiles[0].text;
for(const engine of [chromium,webkit]){
 const b=await engine.launch();
 try{
 const p=await b.newPage({viewport:{width:546,height:272}});
 p.on('console',s=>{if(s.type()==='warning'||s.type()==='error')console.warn(s.text().slice(0,500))});
 await p.setContent('<style>body{margin:0}</style><canvas width=546 height=272></canvas>');
 await p.evaluate(webkit=>{window.createEl=t=>document.createElement(t);window.nexusSource={loadVisuals:()=>({}),webkit,language:'it'}},engine.name()==='webkit');
 await p.addScriptTag({content:code});
 const draw=opts=>p.evaluate(opts=>window.draw(opts),opts);

 for(const quality of [1,2,0]){
  const m=await draw({quality});console.log(engine.name(),quality,JSON.stringify(m));
  assert(m.gpu);
  assert(m.peaks>=(quality===0?6:8)&&m.mean>=155,'thin resolved bands and brighter gas');
  assert(m.dust>155&&m.diffuse<33,'visible particles against a dark background');
  assert(m.upper>150&&m.lower>86&&m.dark<20,'bright return light without filling the shadow');
  // Positions relative to the 59.5 px shadow in the supplied crop.
  assert(m.bottom>=114&&m.bottom>m.top+12&&m.bend>=128,'spread of the lower image');
  assert(m.rim>173&&m.gap<105&&m.crown>155,'resolved upper image');
  assert(m.upper>108&&m.lower>53&&m.left>100&&m.dark<27&&m.spine>216,'warm reflections on a dark core');
 }
 }finally{await b.close()}
}
