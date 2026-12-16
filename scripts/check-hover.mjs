import {chromium,webkit} from 'playwright';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const js=(await build({stdin:{contents:"import {scene} from './src/cluster/scene';import {options} from './src/cluster/options';Object.assign(window,{scene,options})",resolveDir:process.cwd()},bundle:true,format:'iife',write:false})).outputFiles[0].text;
for(const engine of [chromium,webkit]){
 const b=await engine.launch();
 try{
 const page=await b.newPage({viewport:{width:1114,height:720}});
 page.on('pageerror',err=>console.error(err));
 await page.setContent((await readFile('src/cluster/index.html','utf8')).replace('/*css*/',await readFile('src/cluster/style.css','utf8')));
 await page.evaluate(()=>{
  window.createEl=tag=>document.createElement(tag);
  window.createSvg=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
  const folders=['A','B','C','D','A/a','A/b'].map(id=>({id,path:id,name:id,parentId:id.includes('/')?'A':null}));
  const notes=folders.flatMap(({id})=>Array.from({length:15},(_,i)=>({id:id+i,title:'Title '+i,path:id+'/'+i+'.md',parentFolderId:id,bytes:4096,mtime:i,area:'',areas:[],type:'',tags:[],aliases:[],summary:'',links:[id+((i+1)%15),...(id==='A'&&i===0?['A14','C3']:[])],parents:[],unresolved:[],isAttachment:false,extension:'md'})));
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
 const aim=await page.evaluate(()=>{
   const initial=tick(2),canvas=document.querySelector('canvas');
   const radii=initial.radii.map(([,r])=>r).sort((a,b)=>a-b);
   const contrast=radii[Math.floor(.90*radii.length)]/radii[Math.floor(.10*radii.length)];
   const event=(type,x,y)=>canvas.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'mouse',clientX:x,clientY:y,pointerId:6}));
   canvas.setPointerCapture=()=>{};
   over('A');const expanded=tick(24);
   const shift=(s,t,i)=>Math.hypot(s.points[i][0]-t.points[i][0],s.points[i][1]-t.points[i][1]);
   const i=expanded.points.map((_,i)=>i).sort((a,b)=>shift(initial,expanded,b)-shift(initial,expanded,a))[0];
   const [x,y]=expanded.points[i];
   document.querySelector('[data-id="A"]').dispatchEvent(new PointerEvent('pointerout',{bubbles:true}));
   event('pointermove',x,y);
   const locked=tick(9);
   const cursor=getComputedStyle(canvas).cursor;
   options.velocity=100;
   const moving=tick(15);
   event('pointerdown',x,y);tick(3);event('pointerup',x+4.5,y);
   const click=window.lastClick;
   event('pointerleave',0,0);const back=tick(15);options.velocity=0;
   return {cursor,afterLeave:getComputedStyle(canvas).cursor,contrast,shift:shift(expanded,locked,i),drift:shift(locked,moving,i),resumed:back.time>moving.time,click,expected:expanded.ids[i]};
 });
 console.log('overview',aim);
 const nestedScale=await page.evaluate(()=>{
   scene.set('A',false);const base=tick(32);
   over('A/a');const lit=tick(24);
   const shift=Math.max(...base.points.map(([x,y],i)=>Math.hypot(x-lit.points[i][0],y-lit.points[i][1])));
   const growth=Math.max(...base.radii.map(([,r],i)=>lit.radii[i][1]/r));
   window.dispatchEvent(new Event('blur'));tick(10);
   scene.set('A/a',false);
   const zooms=Array.from({length:18},()=>tick(1).zoom);
   scene.zoom(1.25);const manual=tick(16).zoom;
   scene.set('',false);tick(26);
   return {shift,growth,base:base.zoom,maximum:Math.max(...zooms),manual,child:zooms.at(-1)};
 });
 console.log('nestedScale',nestedScale);
 assert(aim.contrast>1.8,'Visible size hierarchy even with equal file weights');
 assert(aim.shift<.1&&aim.drift<.1&&aim.resumed,'A star under the pointer must stay put until release');
 assert.equal(aim.click,aim.expected);
 assert.equal(aim.cursor,'pointer');
 assert.equal(aim.afterLeave,'grab');
 assert(nestedScale.shift<.1&&nestedScale.growth<=1.001,'Only light changes within folders');
 assert(nestedScale.maximum<=nestedScale.base+.001 && nestedScale.manual>nestedScale.child,'No extra zoom on drill-down');
 const highlights=await page.evaluate(()=>{
   const canvas=document.querySelector('canvas'),g=canvas.getContext('2d'),tip=document.getElementById('tip');
   const move=(x,y)=>canvas.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:x,clientY:y}));
   function sample(folder){
    scene.set(folder,false);const base=tick(30);
    const i=base.ids.findIndex((key,i)=>{
     const [x,y]=base.points[i];
     return key.startsWith('A/a')&&x>135&&x<979&&y>125&&y<650&&base.points.every(([u,v],j)=>j===i||Math.hypot(u-x,v-y)>6);
    });
    if(i<0)throw Error('Missing isolated note in '+folder);
    const [x,y]=base.points[i],d=base.dpr;
    const pixels=()=>g.getImageData(Math.round(x*d)-26,Math.round(y*d)-26,53,53).data;
    options.lines=0;
    tick(1);const before=pixels();
    move(x,y);tick(1);const after=pixels();
    let rays=0;
    for(let k=1;k<after.length;k+=4){
     const n=(k-1)/4,r=Math.hypot(n%53-26,Math.floor(n/53)-26)/d;
     if(r>=13&&r<=24&&after[k]-before[k]>23)rays++;
    }
    if(!tip.hidden)throw Error('Brief pointer passes must not show a tooltip');
    tick(3);
    if(tip.hidden||!tip.querySelector('svg')||!tip.querySelector('small')?.textContent.includes('2 collegamenti'))throw Error('Missing detailed note preview: '+tip.outerHTML);
    const rect=tip.getBoundingClientRect();
    const label=tip.innerText;
    move(x+2,y+2);const moved=tip.getBoundingClientRect();
    window.dispatchEvent(new Event('blur'));tick(10);options.lines=20;
    return {folder,label,rays,center:Math.abs(rect.x+rect.width/2-x),gap:y-rect.bottom,
     drift:Math.hypot(rect.x-moved.x,rect.y-moved.y),hidden:tip.hidden};
   }
   return ['','A','A/a'].map(sample);
 });
 console.log('note highlights',highlights);
 for(const h of highlights){
  assert(h.center<1&&h.gap>=12&&h.gap<=23&&h.drift<.1,'The title must stay centred above the star');
  assert(h.label.startsWith('Title ')&&h.label.includes('A / a'),'Show the title and its folder');
  assert(h.rays>=6,'Fine rays must extend beyond the nucleus even with graph links off');
  assert(h.hidden,'Window blur clears the label');
 }
 const branchContrast=await page.evaluate(()=>{
   scene.set('A',false);const base=tick(30);
   const canvas=document.querySelector('canvas'),g=canvas.getContext('2d');
   function flux(){
    const snapshot=g.getImageData(0,0,canvas.width,canvas.height),values=[];
    for(const [i,[x,y]] of base.points.entries()){
     const u=Math.round(x*base.dpr),v=Math.round(y*base.dpr);
     if(u<6||u>=canvas.width-6||v<6||v>=canvas.height-6)continue;
     let light=0;
     for(let j=v-4;j<=v+4;j++)for(let k=u-4;k<=u+4;k++)
      light+=Math.max(0,snapshot.data[(j*canvas.width+k)*4+1]-28);
     values.push([base.ids[i],light]);
    }
    return values;
   }
   const before=flux();over('A/a');tick(24);const after=flux();
   const ratio=prefix=>{
    const sum=sample=>sample.filter(([id])=>id.startsWith(prefix)).reduce((acc,[,v])=>acc+v,0);
    return sum(after)/sum(before);
   };
   window.dispatchEvent(new Event('blur'));tick(10);
   return {local:ratio('A/a'),sibling:ratio('A/b')};
 });
 console.log('branch contrast',branchContrast);
 assert(branchContrast.local>1.3&&branchContrast.sibling<.58,'The hovered branch should light up clearly against sibling folders');
 const wheel=await page.evaluate(()=>{
   const canvas=document.querySelector('canvas'),s=tick(2),[x,y]=s.points[0];
   options.velocity=40;
   canvas.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:x,clientY:y}));
   const held=tick(2);scene.zoom(1.7);const after=tick(12);
   const released=after.time>held.time&&document.getElementById('tip').hidden;
   canvas.dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}));
   options.velocity=0;scene.set('',false);tick(30);
   return released;
 });
 assert(wheel,'Zooming the target away must release hover and restart the orbit');
 const gap=await page.evaluate(()=>{
   const state=tick(2),canvas=document.querySelector('canvas');
   const [x,y]=state.points.find(([x,y,,id])=>id==='A'&&x>100&&y>100);
   const move=x=>canvas.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:x,clientY:y}));
   move(x);tick(6);move(x+14);const end=tick(20);
   window.dispatchEvent(new Event('blur'));tick(10);
   return end.light.A;
 });
 assert.equal(gap,1.72,'Moving across a narrow gap must retain the cluster');
 const focusLinks=await page.evaluate(()=>{
   const canvas=document.querySelector('canvas'),g=canvas.getContext('2d');
   const original=g.lineTo,segments=[];
   g.lineTo=function(x,y){segments.push([x,y]);original.call(this,x,y)};
   function count(){
    segments.length=0;
    nextFrame(performance.now());
    const state=scene.inspect();
    const targets=state.links.filter(pair=>pair.includes(state.chosen)).map(pair=>state.points[state.ids.indexOf(pair.find(id=>id!==state.chosen))]);
    return segments.filter(([x,y])=>targets.some(p=>p[0]===x&&p[1]===y)).length;
   }
   scene.set('A0',false);tick(30);
   const state=tick(1),peer=state.points[state.ids.indexOf('C3')];
   const visible=peer[0]>=20&&peer[0]<1094&&peer[1]>=20&&peer[1]<700;
   const defaultValue=options.pageLines;
   options.lines=0;
   const dark=count();
   const pixels=()=>g.getImageData(0,0,canvas.width,canvas.height).data;
   const independent=pixels();
   options.lines=180;
   const bright=count();
   const same=pixels().every((v,i)=>v===independent[i]);
   scene.links();const disabled=count();scene.links();
   options.pageLines=0;const off=count();
   const changed=pixels().some((v,i)=>v!==independent[i]);
   options.pageLines=defaultValue;options.lines=20;
   options.dim=0;tick(25);
   canvas.setPointerCapture=()=>{};
   window.lastClick='';
   for(const type of ['pointermove','pointerdown','pointerup'])
    canvas.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'mouse',clientX:peer[0],clientY:peer[1],pointerId:5}));
   const click=window.lastClick;
   options.dim=13;
   scene.set('',false);tick(22);g.lineTo=original;
   return {defaultValue,dark,bright,disabled,off,visible,same,changed,click};
 });
 assert.deepEqual(focusLinks,{defaultValue:100,dark:3,bright:3,disabled:3,off:0,visible:true,same:true,changed:true,click:'C3'});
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
