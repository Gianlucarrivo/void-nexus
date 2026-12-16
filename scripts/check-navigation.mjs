import {build} from 'esbuild';
import {chromium,webkit} from 'playwright';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const pluginCode=await readFile('dist/void-nexus/main.js','utf8');
const mockCode=(await build({entryPoints:['tests/obsidian-mock.ts'],bundle:true,format:'iife',globalName:'mock',write:false})).outputFiles[0].text;
for(const engine of [chromium,webkit]) {
 const browser=await engine.launch();
 try {
  const page=await browser.newPage({viewport:{width:320,height:800},hasTouch:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  await page.goto(pathToFileURL('src/cluster/index.html').href);
  await page.evaluate(()=>{document.body.replaceChildren();document.head.replaceChildren()});
  await page.addStyleTag({path:'styles.css'});
  await page.addScriptTag({content:mockCode});
  await page.evaluate(({isSafari})=>{
   class ItemView {constructor(leaf){this.leaf=leaf;this.app=leaf.app;this.contentEl=document.createElement('main');this.contentEl.style='width:320px;height:800px';document.body.append(this.contentEl)}}
   const files=Array.from({length:60},(_,i)=>new mock.TFile(`Ricerca/Nota ${i+1}.md`,`Contenuto ${i+1}`));
   files.push(new mock.TFile('Ricerca/Sottocartella/Interna.md','Interna'));
   window.host=mock.createHost(files);
   window.createEl=tag=>document.createElement(tag);window.createSvg=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
   window.require=()=>({...mock,getLanguage:()=> 'it',Platform:{isIosApp:false,isSafari},ItemView,PluginSettingTab:class{},Setting:class{}});
   window.module={exports:{}};
   HTMLElement.prototype.empty=function(){this.replaceChildren()};HTMLElement.prototype.addClass=function(s){this.classList.add(s)};HTMLElement.prototype.removeClass=function(s){this.classList.remove(s)};
 },{isSafari:engine===webkit});
  await page.addScriptTag({content:pluginCode});
  await page.evaluate(async()=>{
   host.vault.getName=()=> 'Test';
   const plug=new module.exports.default(),commands={},views={},leaves=[];
   Object.assign(plug,host.plugin,{app:host.app,registerView:(type,f)=>views[type]=f,addCommand:c=>commands[c.id]=c,registerEvent(){},addRibbonIcon(){},addSettingTab(){}});
   Object.assign(host.app.workspace,{getLeavesOfType:t=>leaves.filter(l=>l.type===t),getLeaf:()=>({app:host.app,async setViewState({type}){this.type=type;this.view=views[type](this);leaves.push(this);await this.view.onOpen()}}),revealLeaf:async()=>{}});
   await plug.onload();await commands.clusters.callback();
  });
  const f=page.frameLocator('iframe');
  await f.locator('#info strong').first().waitFor({state:'attached'});
  assert.equal(await page.evaluate(()=>host.reads()),0,'Nessuna lettura prima di aprire');
  await f.locator('#find').fill('Nota');
  for(let i=0;i<42;i++)await f.locator('#find').press('ArrowDown');
  assert.equal(await f.locator('#find').getAttribute('aria-activedescendant'),'match-42');
  await f.locator('#find').fill('Nota 2');
  const scope=f.locator('#search-scope button');
  assert.equal(await scope.count(),3);
  assert.deepEqual((await scope.allTextContents()).map(s=>s.trim()),['Tutti','Note','Cartelle']);
  assert.equal(await scope.first().getAttribute('aria-pressed'),'true');
  await scope.nth(1).click();assert.equal(await scope.nth(1).getAttribute('aria-pressed'),'true');
  await scope.nth(2).click();assert.equal(await scope.nth(2).getAttribute('aria-pressed'),'true');
  assert.equal(await f.locator('#matches .row').count(),0);
  assert(await f.locator('#matches .notice').isVisible());
  await scope.first().click();
  const first=f.locator('#matches .row').first();
  assert.equal(await first.getAttribute('aria-selected'),'true');
  await f.locator('#find').press('Enter');
  await f.locator('#reader article').waitFor();
  assert.equal(await page.evaluate(()=>host.reads()),1);
  await f.locator('#reader .heading > button').first().click();
  await f.locator('#find').fill('abc');
  await f.locator('#dismiss').tap();
  assert.equal(await f.locator('#find').inputValue(),'');
  await f.locator('#find').press('Escape');
  await f.locator('.tag.folder').filter({hasText:'Ricerca'}).first().click();
  const items=f.locator('#folder-items'),sort=items.locator('select.page-sort');
  assert.deepEqual(await sort.locator('option').evaluateAll(os=>os.map(o=>o.value)),['recent','oldest','az','za','links']);
  await sort.selectOption('az');
  const rows=items.locator('.row');
  const labels=await rows.allTextContents();
  const one=labels.findIndex(s=>/Nota 1\b/.test(s)),two=labels.findIndex(s=>/Nota 2\b/.test(s)),ten=labels.findIndex(s=>/Nota 10\b/.test(s));
  assert(one>=0&&two>one&&ten>two,'Ordinamento naturale');
  const foldersBefore=await items.locator('.row.folder').allTextContents();
  await sort.selectOption('za');assert.deepEqual(await items.locator('.row.folder').allTextContents(),foldersBefore);
  await sort.selectOption('az');
  await items.locator('.subfolder-toggle').tap();
  assert(await items.locator('#subfolders').isHidden());
  await items.evaluate(el=>el.scrollTop=el.scrollHeight);
  const scroll=await items.evaluate(el=>el.scrollTop);assert(scroll>0,'Lista scorrevole');
  await items.locator('.row.note').last().click();await f.locator('#reader article').waitFor();
  await f.locator('#reader .heading > button').first().click();
  assert(await items.locator('#subfolders').isHidden());
  assert.equal(await items.evaluate(el=>el.scrollTop),scroll,'Scroll conservato');
  await f.locator('#path button').first().click();
  await f.locator('.tag.folder').filter({hasText:'Ricerca'}).first().click();
  assert.equal(await sort.inputValue(),'az');
  assert.equal(await page.evaluate(()=>host.app.loadLocalStorage('void-nexus-page-sort')),'az');
  console.log(`${engine.name()}: navigazione OK a 320 px touch`);
  await page.close();
 } finally {await browser.close()}
}
