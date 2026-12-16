import {chromium,webkit} from 'playwright';
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const js=(await build({entryPoints:['src/cluster/main.ts'],format:'iife',bundle:true,write:false})).outputFiles[0].text;
const css=await readFile('src/cluster/style.css','utf8');
for(const engine of [chromium,webkit]){
 const browser=await engine.launch();
 try {
  for(const [width,height,touch] of [[1180,740,false],[390,844,true]]){
   const page=await browser.newPage({viewport:{width,height},hasTouch:touch,reducedMotion:'reduce'});
   page.setDefaultTimeout(5000);
   const errors=[];page.on('pageerror',err=>errors.push(err.message));
   await page.goto(pathToFileURL('src/cluster/index.html')+'?inspect=1');
   await page.addStyleTag({content:css});
   await page.evaluate(()=>{
    window.createEl=t=>document.createElement(t);
    window.createSvg=t=>document.createElementNS('http://www.w3.org/2000/svg',t);
    const folders=['A','B','C','D'].map(id=>({id,name:id,path:id,parentId:null}));
    const notes=folders.flatMap(({id})=>Array.from({length:8},(_,i)=>({
     id:id+i,title:'Pagina '+id+i,path:id+'/'+i+'.md',parentFolderId:id,bytes:1024,mtime:100+i,
     links:id==='A'&&i===0?['A1','B2','C3','B2']:i===1?[id+'0']:[],type:'',area:'',areas:[],tags:[],aliases:[],summary:'',parents:[],unresolved:[],extension:'md',isAttachment:false
    })));
    notes.find(n=>n.id==='D5').links=['A0'];
    window.nexusSource={snapshot:{notes,folders},language:'it',vaultName:'Test',hiddenFolders:[],read:async id=>'Test '+id,
      loadVisuals:()=>({velocity:0,meteors:0,lines:0,dim:0,scale:260}),saveVisuals:()=>{}};
    const ctx=document.querySelector('canvas').getContext('2d',{alpha:false});
    window.finishedLines=[];
    const line=ctx.lineTo;
    ctx.lineTo=function(x,y){finishedLines.push([x,y]);return line.call(this,x,y)};
   });
   await page.addScriptTag({content:js});
   const waitFrames=n=>page.evaluate(n=>new Promise(resolve=>{
    const frame=()=>--n?requestAnimationFrame(frame):resolve();requestAnimationFrame(frame);
   }),n);
   await waitFrames(8);
   const point=async id=>page.evaluate(id=>{
    const s=clusterProbe(),[x,y]=s.points[s.ids.indexOf(id)];
    return {x,y,zoom:s.zoom,top:document.elementFromPoint(x,y)?.tagName};
   },id);
   const click=async id=>{
    const {x,y,top}=await point(id);
    assert.equal(top,'CANVAS','Target must be reachable on the map: '+id);
    if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
    await page.waitForFunction(id=>clusterProbe().chosen===id,id);
    await waitFrames(12);
   };
   // The map rotates. Choose a view where the folder label leaves the target exposed.
   for(let i=0;i<18&&(await point('A0')).top!=='CANVAS';i++){
    await page.mouse.move(20,height-20);await page.mouse.down();
    await page.mouse.move(86,height-20,{steps:2});await page.mouse.up();await waitFrames(3);
   }
   const before=await point('A0');
   await click('A0');
   const result=await page.evaluate(()=>{
    const s=clusterProbe(),reader=document.querySelector('#reader').getBoundingClientRect();
    const ids=Array.from(document.querySelectorAll('#reader .page-list .row'),b=>b.dataset.id).sort();
    const inBounds=ids.every(id=>{
     const [x,y]=s.points[s.ids.indexOf(id)];
     return x>0&&y>0&&x<innerWidth&&y<innerHeight&&(x<reader.left||x>reader.right||y<reader.top||y>reader.bottom);
    });
    const lit=ids.filter(id=>{
     const [x,y]=s.points[s.ids.indexOf(id)];
     return finishedLines.some(([a,b])=>Math.abs(a-x)<.01&&Math.abs(b-y)<.01);
    });
    return {ids,lit,inBounds,zoom:s.zoom};
   });
   console.log(engine.name(),width,before.zoom,result);
   assert.deepEqual(result.ids,['A1','B2','C3','D5']);
   assert.deepEqual(result.lit,result.ids);
   assert(result.inBounds&&result.zoom<=before.zoom+.001);
   await page.locator('.page-sort').selectOption('za');
   await click('C3');
   assert((await point('C3')).zoom<=result.zoom+.001,'Following an edge must not zoom into a single page');
   await page.locator('#find').fill('Pagina A7');
   await page.locator('#find').press('Enter');
   await waitFrames(10);
   assert.equal(await page.evaluate(()=>clusterProbe().chosen),'A7');
   assert((await point('A7')).zoom<=result.zoom+.001,'No automatic zoom on an isolated page');
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{await browser.close()}
}
