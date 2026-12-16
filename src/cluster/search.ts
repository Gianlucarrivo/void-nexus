import {tr} from '../i18n';
import {makeElement,isTarget} from '../dom';
import {searchNodes} from '../core/graph';
import {graph,pages} from './model';
import {parentPath,noteCount} from './descriptions';
import {icon} from '../icons';
import type {CelestialNode} from '../types';

export function headerSearch(row:(node:CelestialNode,where:boolean)=>HTMLButtonElement){
 const box=window.document.querySelector<HTMLElement>('#lookup')!;
 const header=box.closest('header')!;
 const field=box.querySelector<HTMLInputElement>('#find')!;
 const list=box.querySelector<HTMLElement>('#matches')!;
 const dismiss=box.querySelector<HTMLButtonElement>('#dismiss')!;
 const status=box.querySelector<HTMLElement>('#match-count')!;
 box.querySelector('.entry')!.prepend(icon('search'));dismiss.append(icon('close'));
 const shortcut=makeElement('kbd');shortcut.textContent='/';shortcut.setAttribute('aria-hidden','true');
 field.after(shortcut);field.setAttribute('aria-keyshortcuts','/');
 const scope=makeElement('div');scope.id='search-scope';scope.setAttribute('role','group');scope.setAttribute('aria-label',tr('Filtra risultati'));
 const bar=makeElement('div');bar.className='search-bar';status.before(bar);bar.append(scope,status);
 let filter=0;
 const filters=[tr('Tutti'),tr('Note'),tr('Cartelle')].map((label,i)=>{
   const b=makeElement('button');b.textContent=label;
   b.onclick=()=>{filter=i;update();field.focus({preventScroll:true})};
   scope.append(b);return b;
 });
 let items:CelestialNode[]=[],active=-1;
 const visible=()=>!list.hidden;
 function close(){
   if(!visible())return;
   filter=0;dismiss.setAttribute('aria-label',tr('Chiudi ricerca'));
   field.value='';field.placeholder=tr('Cerca note e cartelle');field.setAttribute('aria-expanded','false');
   field.removeAttribute('aria-activedescendant');header.classList.remove('searching');
   list.hidden=true;list.replaceChildren();items=[];status.textContent='';field.blur();
 }
 function more(){
   const start=list.childElementCount;
   for(const node of items.slice(start,start+40)){
    const b=row(node,true);b.tabIndex=-1;b.id='match-'+list.childElementCount;
    b.setAttribute('role','option');b.setAttribute('aria-selected','false');
    b.setAttribute('aria-label',[node.kind==='note'?tr('Nota'):tr('Cartella'),node.title,
     node.kind==='root'?'':parentPath(node),node.kind==='note'?'':noteCount(node.totalNotes)].filter(Boolean).join(', '));
    b.onpointerdown=e=>{if(e.pointerType==='mouse')e.preventDefault()};
    list.append(b);
   }
 }
 function update(){
   active=-1;field.removeAttribute('aria-activedescendant');
   const q=field.value.trim();
   if(!q)filter=0;
   scope.hidden=!q;
   filters.forEach((b,i)=>b.setAttribute('aria-pressed',String(filter===i)));
   dismiss.setAttribute('aria-label',field.value?tr('Cancella testo'):tr('Chiudi ricerca'));
   items=q?searchNodes(graph,q).filter(n=>!filter||(filter===1?n.kind==='note':n.kind!=='note')):pages.slice().sort((a,b)=>b.mtime-a.mtime).slice(0,8);
   status.textContent=q?(items.length===1?tr('1 risultato'):items.length+tr(' risultati')):tr('Note recenti');
   list.replaceChildren();list.scrollTop=0;more();
   if(q&&items.length)highlight(0);
   if(!items.length){
    const empty=makeElement('p');empty.className='notice';
    empty.textContent=filter?tr('Nessun risultato. Prova un altro titolo o ripristina i filtri.'):
     q?tr('Nessun risultato. Prova un altro termine.'):tr('Nessuna nota visibile');
    list.append(empty);
   }
 }
 function open(){
   if(visible())return;
   window.document.getElementById('prefs')!.hidden=true;
   window.document.getElementById('tune')!.setAttribute('aria-expanded','false');
   header.classList.add('searching');field.setAttribute('aria-expanded','true');
   field.placeholder=tr('Titolo, alias o percorso');list.hidden=false;update();
 }
 function highlight(i:number){
   if(!items.length)return;
   list.children[active]?.setAttribute('aria-selected','false');
   active=Math.min(items.length-1,Math.max(0,i));
   if(active>=list.childElementCount)more();
   const item=list.children[active];item.setAttribute('aria-selected','true');
   field.setAttribute('aria-activedescendant',item.id);
   if(i>0||list.scrollTop)item.scrollIntoView({block:'nearest'});
 }
 field.onfocus=open;field.oninput=update;
 dismiss.onclick=()=>{
  if(!field.value){close();return}
  field.value='';update();field.focus({preventScroll:true});
 };
 field.onkeydown=e=>{
   if(e.isComposing)return;
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();highlight(active+(e.key==='ArrowDown'?1:-1));
   }else if(e.key==='Enter'){
    e.preventDefault();
    if(items.length)(list.children[Math.max(0,active)] as HTMLButtonElement).click();
   }
 };
 list.onscroll=()=>{if(list.scrollTop+list.clientHeight>=list.scrollHeight-60&&list.childElementCount<items.length)more()};
 window.document.addEventListener('pointerdown',e=>{
   if(!visible()||box.contains(e.target as Node))return;
   close();
   // Dismiss on empty space without also navigating away from a selected note.
   if(isTarget(e.target,window.HTMLCanvasElement))e.stopPropagation();
 },true);
 window.document.addEventListener('focusin',e=>{if(visible()&&!box.contains(e.target as Node))close()});
 return {focus:()=>field.focus({preventScroll:true}),close,visible,refresh(){if(visible())update()}};
}
