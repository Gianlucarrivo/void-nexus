import {build} from 'esbuild';
import {chromium,webkit} from 'playwright';
import {readFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
await mkdir('prove3',{recursive:true});
const pluginCode=await readFile('dist/void-nexus/main.js','utf8');
assert.doesNotMatch(pluginCode,/createElement\s*\(\s*['"]script['"]/i,'Cluster must be compiled directly into the plugin');
for(const engine of [webkit,chromium]){
const b=await engine.launch();
try{
 const p=await b.newPage({viewport:{width:1200,height:800},reducedMotion:'reduce'});
 p.setDefaultTimeout(9000);
 const errors=[],requests=[];
 p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 const mock=(await build({entryPoints:['tests/obsidian-mock.ts'],bundle:true,format:'iife',globalName:'mock',write:false})).outputFiles[0].text;
 await p.goto(pathToFileURL('src/cluster/index.html').href);
 await p.evaluate(()=>{document.body.replaceChildren();document.head.replaceChildren()});
 await p.addStyleTag({path:'styles.css'});
 await p.addScriptTag({content:mock});
 await p.evaluate(isSafari=>{
   class ItemView{constructor(leaf){this.leaf=leaf;this.app=leaf.app;this.contentEl=document.createElement('main');this.contentEl.style='width:1100px;height:720px';document.body.append(this.contentEl)}}
   const host=mock.createHost([new mock.TFile('Ricerca/Uno.md','Contenuto reale simulato <img src="https://invalid.local/x">'),new mock.TFile('Ricerca/Due.md','Due'),new mock.TFile('Ricerca/Tre.md','Tre'),new mock.TFile('foto.png','xx')]);
   host.cache.resolvedLinks['Ricerca/Uno.md']={'Ricerca/Due.md':1,'foto.png':1};
   window.host=host;
   window.require=()=>({...mock,Platform:{isIosApp:false,isSafari},ItemView,PluginSettingTab:class{},Setting:class{}});
   window.module={exports:{}};
   HTMLElement.prototype.empty=function(){this.replaceChildren()};
   HTMLElement.prototype.addClass=function(s){this.classList.add(s)};HTMLElement.prototype.removeClass=function(s){this.classList.remove(s)};
 },engine===webkit);
 await p.addScriptTag({content:pluginCode});
 const start=async()=>{
 const commands=await p.evaluate(async()=>{
   host.vault.getName=()=>'Quaderno <Nord>';
   document.body.classList.add('theme-dark');
   const plug=new module.exports.default(),commands={},views={},leaves=[];
   Object.assign(plug,host.plugin,{app:host.app,registerView:(type,f)=>views[type]=f,addCommand:c=>commands[c.id]=c,addRibbonIcon(){},addSettingTab(){}});
   Object.assign(host.app.workspace,{getLeavesOfType:t=>leaves.filter(l=>l.type===t),getLeaf:()=>({app:host.app,async setViewState({type}){this.type=type;this.view=views[type](this);leaves.push(this);await this.view.onOpen()}}),revealLeaf:async()=>{}});
   await plug.onload();window.plug=plug;window.commands=commands;return Object.keys(commands);
 });
 assert(commands.includes('open')&&commands.includes('clusters'),'Serve un comando Cluster separato');
 await p.evaluate(()=>commands.clusters.callback());
 };
 await start();
 const frame=p.frameLocator('iframe');await frame.locator('#info strong').first().waitFor({state:'attached',timeout:8000});
 assert.deepEqual(await frame.locator('#info strong').allTextContents(),['1','3','1']);
 assert.equal(await frame.locator('.demo').count(),0);
 assert.equal(await frame.locator('script').count(),0);
 assert.equal(await frame.locator('canvas').evaluate(c=>c.width),1100);
 await p.locator('main').evaluate(el=>el.style.width='760px');
 await frame.locator('canvas[width="760"]').waitFor({state:'attached'});
 await p.locator('main').evaluate(el=>el.style.width='1100px');
 await frame.locator('canvas[width="1100"]').waitFor({state:'attached'});
 await frame.locator('#tune').click();
 await frame.locator('#tune').click();
 assert(await frame.locator('#prefs').isVisible());
 await frame.locator('#return-delay').selectOption('15');
 assert.equal(await p.evaluate(()=>host.app.loadLocalStorage('void-nexus-cluster3-visual').returnDelay),15);
 await p.keyboard.press('Escape');
 assert(await frame.locator('#prefs').isHidden());
 console.log(engine.name(),'· codice statico, ridimensionamento del riquadro, tastiera e impostazioni OK');
 assert.equal(await frame.locator('#vault-name').textContent(),'Quaderno <Nord>');
 assert.equal(await frame.locator('html').getAttribute('data-mode'),'dark');
 await p.evaluate(()=>document.body.classList.replace('theme-dark','theme-light'));
 await frame.locator('html[data-mode=light]').waitFor({state:'attached',timeout:3000});
 console.log('Nome vault e cambio tema host OK');
 assert.equal(await p.evaluate(()=>host.reads()),0);
 await frame.locator('#find').click();await frame.locator('input[type=search]').fill('Uno');await frame.locator('input[type=search]').press('Enter');
 await frame.locator('article').getByText(/Contenuto reale simulato/).waitFor({timeout:4000});
 assert.equal(await frame.locator('article img').count(),0);
 assert.equal(await p.evaluate(()=>host.reads()),1);
 assert.equal(await frame.locator('#reader .row.note').count(),1);
 await p.screenshot({path:'prove3/simulated-host.png'});
 await p.evaluate(()=>{const f=host.store.get('Ricerca/Uno.md');f.text='Modificato';f.stat.mtime++;host.vault.trigger('modify',f)});
 await frame.getByText('Aggiorna mappa',{exact:true}).click({timeout:5500});
 await frame.locator('article').getByText('Modificato').waitFor({timeout:5000});
 assert.equal(await frame.locator('#return-delay').inputValue(),'15');
 await p.evaluate(()=>plug.onunload());
 assert.deepEqual(await p.evaluate(()=>[host.savedSnapshots.length,host.vault.count(),host.cache.count(),document.querySelectorAll('iframe').length]),[0,0,0,0]);
 await p.evaluate(()=>{
  const files=Array.from({length:180},(_,i)=>new mock.TFile(['Studio','Appunti','Viaggi','Letture','Progetti','Ricerca'][i%6]+'/Pagina '+i+'.md','Contenuto '+i));
  window.host=mock.createHost(files);
  for(let i=0;i<45;i++)host.cache.resolvedLinks[files[i].path]={[files[i+6].path]:1};
 });
 await start();
 await frame.locator('#info strong').first().waitFor({state:'attached',timeout:8000});
 assert.deepEqual(await frame.locator('#info strong').allTextContents(),['6','180','45']);
 await p.locator('iframe').screenshot({path:'prove3/sparse.png'});
 await p.evaluate(()=>plug.onunload());
 assert.deepEqual(await p.evaluate(()=>[host.reads(),host.savedSnapshots.length,host.vault.count(),host.cache.count()]),[0,0,0,0]);
 console.log('Host simulato · 6 cartelle, 180 note, 45 collegamenti. Nessuna lettura del corpo alla partenza.');
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log('Bundle plugin · host simulato OK · Orbite e Cluster, 3 note, 1 allegato escluso, 1 link, lettura su selezione, testo inerte, aggiornamento, rilascio, zero scritture e richieste HTTP');
}finally{await b.close()}
}
