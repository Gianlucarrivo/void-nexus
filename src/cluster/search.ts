import {tr} from '../i18n';
import {makeElement,isTarget} from '../dom';
import {searchNodes} from '../core/graph';
import {graph,pages} from './model';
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
 let items:CelestialNode[]=[],active=-1;
 const visible=()=>!list.hidden;
 function close(){
   if(!visible())return;
   field.value='';field.placeholder=tr('Cerca note e cartelle');field.setAttribute('aria-expanded','false');
   field.removeAttribute('aria-activedescendant');header.classList.remove('searching');
   list.hidden=true;list.replaceChildren();items=[];status.textContent='';field.blur();
 }
 function more(){
   const start=list.childElementCount;
   for(const node of items.slice(start,start+40)){
    const b=row(node,true);b.tabIndex=-1;b.id='match-'+list.childElementCount;
    b.setAttribute('role','option');b.setAttribute('aria-selected','false');
    b.setAttribute('aria-label',node.path||node.title);
    b.onpointerdown=e=>{if(e.pointerType==='mouse')e.preventDefault()};
    list.append(b);
   }
 }
 function update(){
   active=-1;field.removeAttribute('aria-activedescendant');
   const q=field.value.trim();
   items=q?searchNodes(graph,q):pages.slice().sort((a,b)=>b.mtime-a.mtime).slice(0,8);
   status.textContent=q?(items.length===1?tr('1 risultato'):items.length+tr(' risultati')):tr('Note recenti');
   list.replaceChildren();list.scrollTop=0;more();
   if(!items.length){
    const empty=makeElement('p');empty.className='notice';
    empty.textContent=tr('Nessun risultato. Prova un altro termine.');list.append(empty);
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
   field.setAttribute('aria-activedescendant',item.id);item.scrollIntoView({block:'nearest'});
 }
 field.onfocus=open;field.oninput=update;dismiss.onclick=close;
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
