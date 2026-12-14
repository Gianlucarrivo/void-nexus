import {mkdir} from 'node:fs/promises';
await mkdir('prove3',{recursive:true});
import {chromium,webkit} from 'playwright';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
const js=(await build({stdin:{contents:"import {options} from './src/cluster/options';import {quasar} from './src/cluster/quasar';Object.assign(window,{options,quasar})",resolveDir:process.cwd()},bundle:true,format:'iife',write:false})).outputFiles[0].text;
for(const engine of [chromium,webkit]){
 const b=await engine.launch();
 try{
 const page=await b.newPage({viewport:{width:720,height:760}});
 await page.setContent('<style>body{margin:0;background:#010206}</style><canvas width="720" height="760"></canvas>');
 await page.evaluate(()=>{window.createEl=tag=>document.createElement(tag)});
 await page.addScriptTag({content:js});
 for(const accelerate of [false,true]){
 const results=await page.evaluate(accelerate=>{
  let accelerated=false;
  const orig=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args){
   const ctx=orig.apply(this,args);if(args[0]==='webgl2'&&ctx)accelerated=true;return ctx;
  };
  const g=document.querySelector('canvas').getContext('2d',{willReadFrequently:true});
  options.theme=2;
  const report=[];
  for(const [radius,velocity,tone] of [[22,.4,0],[44,.4,4],[74,1,1],[44,2.5,0]]){
   options.tone=tone;
   let last,peak=0,total=0,lightJump=0,lastLight=0,low=1e9;
   for(let i=0;i<50;i++){
    g.fillStyle='black';g.fillRect(0,0,720,760);
    quasar(g,360,380,radius,(i/30)*velocity+.7,.35,.15,accelerate);
    const data=g.getImageData(140,32,440,696).data;
    let diff=0,light=0;
    for(let j=0;j<data.length;j+=4){
      const v=data[j+1]+data[j+2];light+=v;
      if(last)diff+=Math.abs(v-last[j+1]-last[j+2]);
    }
    if(i){
      peak=Math.max(peak,diff/light);total+=diff/light;
      lightJump=Math.max(lightJump,Math.abs(light/lastLight-1));
    }
    last=data;lastLight=light;low=Math.min(low,light);
   }
   report.push({radius,velocity,tone,peak,mean:total/49,lightJump,low});
  }
  HTMLCanvasElement.prototype.getContext=orig;
  if(accelerate&&!accelerated)throw Error("GPU non utilizzata");return report;
 },accelerate);
 console.log(engine.name(),accelerate?'gpu':'cpu',JSON.stringify(results));await page.screenshot({path:'prove3/jet-'+engine.name()+(accelerate?'-gpu':'')+'.png'});
 for(const v of results){assert(v.low>10000);assert(v.peak<.04*v.velocity && v.lightJump<.035*v.velocity,'Variazione eccessiva del getto '+v.velocity)}
 }
 }finally{await b.close()}
}
