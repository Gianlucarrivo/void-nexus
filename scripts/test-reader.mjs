import {build} from 'esbuild';
import {JSDOM} from 'jsdom';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const js=(await build({entryPoints:['src/cluster/note-preview.ts'],bundle:true,format:'iife',globalName:'Reader',write:false})).outputFiles[0].text;
const fixture=process.argv[2]? (await readFile(process.argv[2],'utf8')).replace(/^---[\s\S]*?\n---\s*/,''):'';
const {window}=new JSDOM('<article></article>',{runScripts:'outside-only'});
window.eval('window.createEl=t=>document.createElement(t);'+js);
const {document,Reader}=window;
 const a=document.querySelector('article');

 const render=(s,title='Title')=>{a.replaceChildren();Reader.previewNote(a,s,title,p=>p==='Note'?'ok':undefined,id=>window.clicked=id)};
 render('# Title\n\n<b>Bold</b> **md** *em* ~~del~~ ==mark==\n\n| Foo | Bar |\n| --- | --- |\n| [[Note\\|Alias]] | **value** |\n\n> quote\n\n1. ordered\n2. next\n\n- [x] task\n\n---\n\n`<b>raw</b>`\n\n<img src=x onerror=alert()>');
 a.querySelector('td button')?.click();
 const checks=[a.querySelector('.task')?.textContent==='☑ task',!a.querySelector('h1,img,script'),a.querySelectorAll('strong').length===3,!!a.querySelector('em'),!!a.querySelector('del'),!!a.querySelector('mark'),!!a.querySelector('blockquote'),!!a.querySelector('ol'),!!a.querySelector('hr'),a.querySelector('code')?.textContent==='<b>raw</b>',window.clicked==='ok',a.querySelector('td button')?.textContent==='Alias'];
 if(fixture){
 render(fixture,fixture.split('\n')[0].slice(2));
 checks.push(a.querySelectorAll('table').length>=2,a.querySelector('tbody')?.rows.length===8,!!a.querySelector('strong')?.textContent.includes('Fase corrente'));
 }
 console.log(checks);assert.ok(checks.every(Boolean));
