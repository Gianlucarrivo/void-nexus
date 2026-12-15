import {chromium,webkit} from 'playwright';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const js=(await build({stdin:{contents:"import {scene} from './src/cluster/scene';Object.assign(window,{scene})",resolveDir:process.cwd()},bundle:true,format:'iife',write:false})).outputFiles[0].text;
for(const engine of [chromium,webkit]){
 const b=await engine.launch();
 try{
 const page=await b.newPage({viewport:{width:1114,height:720}});
 page.on('pageerror',err=>console.error(err));
 await page.setContent((await readFile('src/cluster/index.html','utf8')).replace('/*css*/',await readFile('src/cluster/style.css','utf8')));
 await page.evaluate(()=>{
  window.createEl=tag=>document.createElement(tag);
  const folders=['A','B','C','D','A/a','A/b'].map(id=>({id,path:id,name:id,parentId:id.includes('/')?'A':null}));
  const notes=folders.flatMap(({id})=>Array.from({length:15},(_,i)=>({id:id+i,title:'Title '+i,path:id+'/'+i+'.md',parentFolderId:id,bytes:4096,mtime:i,area:'',areas:[],type:'',tags:[],aliases:[],summary:'',links:[id+((i+1)%15)],parents:[],unresolved:[],isAttachment:false,extension:'md'})));
  window.nexusSource={snapshot:{notes,folders},hiddenFolders:[],vaultName:'Test',loadVisuals:()=>({velocity:0,stars:0,meteors:0})};
  window.requestAnimationFrame=f=>{window.nextFrame=f;return 0};
 });
 await page.addScriptTag({content:js});
 const report=await page.evaluate(()=>{
   scene.start(id=>window.lastClick=id,()=>{},()=>{},()=>{});
   let clock=performance.now();Object.defineProperty(performance,'now',{value:()=>clock});
   window.tick=(n)=>{for(let i=0;i<n;i++)nextFrame(clock+=50);return scene.inspect()};
   window.over=(id)=>document.querySelector('[data-id="'+id+'"]').dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}));
   function lightRead(){
    const sceneState=scene.inspect(), canvas=document.querySelector('canvas'),g=canvas.getContext('2d'),d=sceneState.dpr;
    return sceneState.points.map(([x,y,,id])=>{
      const data=g.getImageData(Math.round(x*d)-7,Math.round(y*d)-7,15,15).data;
      let total=0,peak=0,n=0;for(let i=1;i<data.length;i+=4){total+=Math.max(0,data[i]-50);peak=Math.max(peak,data[i]);if(data[i]>100)n++}
      return {id,total,peak,n};
    });
   }
   const initial=tick(2),lightBefore=lightRead();over('A');
   const start=tick(2),mid=tick(4),peak=tick(10),index=initial.points.findIndex(p=>p[3]==='A');
   const lightAfter=lightRead();
   const metrics=['A','B'].map(group=>{const median=field=>{
     const items=lightBefore.map((p,i)=>p.id===group&&p[field]>0?lightAfter[i][field]/p[field]:-1).filter(x=>x>=0).sort((a,b)=>a-b);
     return items[Math.floor(items.length/2)];
   };return [group,median('total'),median('peak'),median('n')]});
   const factors=peak.radii.map((r,i)=>initial.points[i][3]==='A'?r[1]/initial.radii[i][1]:0).filter(Boolean);
   const factor=Math.max(...factors),beacons=factors.filter(k=>k>1.5).length/factors.length;
   over('B');const swap=tick(3);over('C');const end=tick(17);
   over('D');const interruption=tick(2);over('C');const steady=tick(17);
   window.dispatchEvent(new Event('blur'));const exit=tick(11);
   return {metrics,beacons,lights:[start,mid,peak,swap,end,interruption,steady,exit].map(p=>p.light),factor,zoom:[peak.zoom,swap.zoom,end.zoom]};
 });
 console.log(engine.name(),report);
 assert(report.lights[0].A<1.10,'entry should start with the outward fade');
 assert(report.lights[1].B>.30 && report.lights[1].B<.43);
 assert(report.lights[1].A>1 && report.lights[1].A<1.5);
 assert(report.beacons>.075 && report.beacons<.30,'Only the brightest notes become beacons');
 assert(report.factor>1.5 && report.factor<2.1);
 assert.deepEqual(report.zoom,[1,1,1]);
 assert(report.lights[6].C>1.65 && report.lights[6].A<.5);
 assert.deepEqual(report.lights[7],{A:1,B:1,C:1,D:1});
 const nested=await page.evaluate(()=>{
   scene.set('A',false);tick(28);
   const coords=()=>Array.from(document.querySelectorAll('.tag:not([hidden])')).map(el=>[el.dataset.id,el.style.transform]);
   const before=coords();
   over('A/a');
   const a=tick(18),active=coords();
   over('A/b');
   const b=tick(18);
   window.dispatchEvent(new Event('blur'));const exit=tick(10);
   return {before,active,a:a.branchLight,b:b.branchLight,exit:exit.branchLight,focus:exit.focus};
 });
 console.log('nested',nested);
 assert.deepEqual(nested.a,{'A/a':1.42,'A/b':.68});
 assert.deepEqual(nested.b,{'A/a':.68,'A/b':1.42});
 assert.deepEqual(nested.exit,{});
 assert.deepEqual(nested.before,nested.active,'The expanded constellation must not move its labels under a resting pointer');
 const stable=await page.evaluate(()=>{
   scene.set('',false);tick(12);
   const base=scene.inspect();
   const i=base.points.findIndex(([x,y,,id])=>id==='A' && x>100 && y>100);
   const [x,y]=base.points[i];
   const canvas=document.querySelector('canvas');
   const event=type=>canvas.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'mouse',clientX:x,clientY:y,pointerId:1}));
   event('pointermove');
   const settled=tick(22),again=tick(10);
   canvas.setPointerCapture=()=>{};
   event('pointerdown');event('pointerup');
   return {initial:base.points[i],settled:settled.points[i],again:again.points[i],click:window.lastClick,expected:base.ids[i]};
 });
 console.log('stable',stable);
 assert.deepEqual(stable.initial,stable.settled);
 assert.deepEqual(stable.initial,stable.again);
 assert.equal(stable.click,stable.expected);
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.waitForFunction(()=>matchMedia('(prefers-reduced-motion: reduce)').matches,undefined,{polling:30,timeout:1500});
 const reduced=await page.evaluate(()=>{
   window.dispatchEvent(new Event('blur'));const base=tick(1);over('A');
   const active=tick(1);
   window.dispatchEvent(new Event('blur'));const exit=tick(1);
   return {light:active.light,reset:exit.light,static:JSON.stringify(active.points)===JSON.stringify(base.points)};
 });
 console.log('reduced',reduced);
 assert(reduced.static);
 assert.equal(reduced.light.A,1.72);
 assert.equal(reduced.reset.A,1);
 const touch=await page.evaluate(()=>{
   const tag=document.querySelector('[data-id="A"]');
   tag.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'touch'}));
   const idle=tick(2),canvas=document.querySelector('canvas'),i=idle.points.findIndex(([x,y,,id])=>id==='C' && x>100 && y>100);
   const [x,y]=idle.points[i];window.lastClick='';
   for(const type of ['pointermove','pointerdown','pointerup'])canvas.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'touch',pointerId:6,clientX:x,clientY:y}));
   const end=tick(1);return {lights:end.light,click:window.lastClick,expected:idle.ids[i]};
 });
 assert.deepEqual(touch.lights,{A:1,B:1,C:1,D:1});
 assert.equal(touch.click,touch.expected);
 const rows=await page.evaluate(()=>{
   scene.set('A',false);tick(2);
   const list=document.getElementById('matches');
   list.hidden=false;list.parentElement.style.display='block';list.style.display='block';
   for(const id of ['A/a','A/b']){
    const row=document.createElement('button');row.className='row folder';row.dataset.id=id;row.textContent=id;list.append(row);
   }
   list.firstChild.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}));
   const active=tick(1),opacity=list.lastChild.style.opacity;
   list.firstChild.remove();const exit=tick(1);
   return {active:active.branchLight,opacity,exit:exit.branchLight,rest:list.lastChild.style.opacity};
 });
 console.log('touch, rows',touch,rows);
 assert.equal(rows.opacity,'0.68');assert.deepEqual(rows.exit,{});assert.equal(rows.rest,'');
 }finally{await b.close()}
}
