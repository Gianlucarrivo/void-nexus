import test from 'node:test';
import assert from 'node:assert/strict';
import {setLanguage,language,tr} from '../src/i18n';
import type {App,Plugin} from 'obsidian';
import {ObsidianAdapter} from '../src/obsidian/adapter';
import {createHost,TFile} from './obsidian-mock';

test('Recognize Italian regional variants and use English for other locales',()=>{
 for(const tag of ['it','it-IT','IT_ch',' it ']){
  setLanguage(tag);
  assert.equal(language,'it');
  assert.equal(tr('Cerca'),'Cerca');
 }
 for(const tag of ['en-US','de','fr-CA','itx','']){
  setLanguage(tag);
  assert.equal(language,'en');
  assert.equal(tr('Cerca'),'Search');
 }
});
test('Treat interpolated values as plain data in both languages',()=>{
 const title='Cartelle {0} $& <b>';
 setLanguage('en');
 assert.equal(tr('Non riesco a leggere “{0}”. Riapri la nota in Obsidian e riprova.',title),'Unable to read “'+title+'”. Reopen the note in Obsidian and try again.');
 setLanguage('it');
 assert.equal(tr('Non riesco a leggere “{0}”. Riapri la nota in Obsidian e riprova.',title),'Non riesco a leggere “'+title+'”. Riapri la nota in Obsidian e riprova.');
});


test('Stored type filters stay stable and user metadata is never translated',async()=>{
 const raw=new TFile('Cartelle/Nota.md','Testo della nota');
 const custom=new TFile('Cartelle/Altro.md','Pagina');
 const host=createHost([raw,custom],{[custom.path]:{titolo:'Cerca',tipo:'Nota',stato:'Attivo'}});
 for(const lang of ['en','it']){
  setLanguage(lang);
  const adapter=new ObsidianAdapter(host.app as unknown as App,host.plugin as unknown as Plugin);
  try{
   const {notes}=await adapter.load();
   const n=notes.find(row=>row.path===raw.path)!;
   assert.equal(n.title,'Nota');
   assert.equal(n.type,'Nota');
   assert.equal(n.typeLabel,lang==='en'?'Note':'Nota');
   const user=notes.find(row=>row.path===custom.path)!;
   assert.deepEqual([user.title,user.type,user.typeLabel,user.status],['Cerca','Nota',undefined,'Attivo']);
  }finally{adapter.dispose()}
 }
});
