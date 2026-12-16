import './locale-init';
import {previewNote} from './note-preview';
import {folderPanel} from './folder-panel';
import {tr,language} from '../i18n';
import {makeElement,isTarget} from '../dom';
import {sorvolo} from './sorvolo';
import {parentPath,noteCount,linkCount,modified} from './descriptions';
import {orders,orderedPages,parseOrder} from './page-order';
import {pageReader} from './reader';
import {headerSearch} from './search';
import {prefsUI} from './options';
import {scene} from './scene';
import {graph,pages,get,groups,children,branch,links,relations,ranked,reloadModel} from './model';
import {searchNodes} from '../core/graph';
import {icon} from '../icons';
import {source,live} from './source';
import type {CelestialNode} from '../types';
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text='',cls='')=>{
 const v=makeElement(tag);if(text)v.textContent=text;if(cls)v.className=cls;return v
};
const by=(id:string)=>window.document.getElementById(id)!;
window.document.querySelector('canvas')!.setAttribute('aria-label',tr('Mappa tridimensionale. Usa Cerca per navigare, Invio per il riepilogo.'));
window.document.querySelector('#find')!.setAttribute('placeholder',tr('Cerca note e cartelle'));
window.document.querySelector('#find')!.setAttribute('aria-label',tr('Cerca per titolo, alias o percorso'));
window.document.querySelector('#dismiss')!.setAttribute('aria-label',tr('Chiudi ricerca'));
window.document.querySelector('#matches')!.setAttribute('aria-label',tr('Risultati'));
window.document.querySelector('#tune')!.setAttribute('aria-label',tr('Impostazioni'));
window.document.querySelector('#reader')!.setAttribute('aria-label',tr('Lettura'));
window.document.querySelector('#dialog')!.setAttribute('aria-label',tr('Esplora'));
const path=el('nav'),reader=by('reader'),dialog=by('dialog'),shade=by('shade');
path.id='path';path.setAttribute('aria-label',tr('Percorso della cartella'));
const reading=pageReader(reader,by('veil'));
type Visit={id:string,scroll:number,row:string,collapsed:boolean};
let current='',zen=false,history:Visit[]=[],backButton:HTMLButtonElement,previous:HTMLElement|null=null;
const button=(name:string,ic:string,fn:()=>void,txt='')=>{
 const b=el('button');b.title=name;b.setAttribute('aria-label',name);
 if(ic)b.append(icon(ic));if(txt)b.append(el('span',txt));b.onclick=fn;return b
};
function closeModal(){if(!shade.hidden){refreshSummary=undefined;shade.hidden=true;dialog.replaceChildren();dialog.classList.remove('folder-picker');dialog.setAttribute('aria-label',tr('Esplora'));if(previous?.isConnected)previous.focus({preventScroll:true})}}
function home(){closeModal();history=[];select('',false)}
function back(){
 if(!shade.hidden){closeModal();return}
 const entry=history.pop();
 select(entry?.id||'',false,entry);
 if(entry?.id&&get(entry.id).kind!=='note'){
  const list=by('folder-items');
  const row=Array.from(list.querySelectorAll<HTMLButtonElement>('.row')).find(b=>b.dataset.id===entry.row);
  if(row&&row.getClientRects().length){
   const bounds=list.getBoundingClientRect(),item=row.getBoundingClientRect();
   if(item.bottom>bounds.top&&item.top<bounds.bottom)row.focus({preventScroll:true});
  }
 }
}
function toggle(){lookup.close();by('prefs').hidden=true;by('tune').setAttribute('aria-expanded','false');zen=!zen;closeModal();window.document.body.classList.toggle('zen',zen);scene.zen(zen)}
function row(n:CelestialNode,where=false,qty?:string){
 const folder=n.kind!=='note';
 const b=button(n.title,folder?'folder':'planet',()=>select(n.id),n.title);b.className='row '+n.kind;b.dataset.id=n.id;b.title=n.path||tr('Radice');
 if(where&&n.kind!=='root')b.querySelector('span')!.append(el('small',parentPath(n)));
 if(folder||qty)b.append(el('em',qty??String(n.totalNotes)));
 if(folder&&!where&&!qty)b.append(icon('chevron'));
 return b;
}
function heading(name:string,ic:string,close:()=>void){
 const h=el('div','','heading'),title=el('b',name);title.title=name;h.append(icon(ic),title,button(tr('Chiudi'),'close',close));return h;
}
let order=parseOrder(source.pageOrder);
const orderLabels={recent:tr('Più recenti'),oldest:tr('Meno recenti'),az:tr('Titolo A–Z'),za:tr('Titolo Z–A'),links:tr('Più collegate')};
function pageList(view:HTMLElement,items:CelestialNode[],related=false){
 if(!items.length)return;
 const head=el('div','','list-head');
 head.append(el('span',(related?tr('Collegamenti'):tr('Note'))+' · '+items.length));
 const list=el('div','','page-list');
 const count=(id:string)=>links.get(id)?.size??0;
 function render(){
  const nodes=orderedPages(items,order,count,language).map(n=>{
   const b=row(n,related);
   if(!related){
    const value=order==='links'?linkCount(count(n.id)):order==='recent'||order==='oldest'?modified(n.mtime):'';
    if(value){
     const meta=el('em',value);
     const label=order==='links'?value:tr('Modificata il {0}',value);
     meta.title=label;b.append(meta);b.setAttribute('aria-label',n.title+', '+label);
    }
   }else b.setAttribute('aria-label',n.title+', '+parentPath(n));
   return b;
  });
  list.replaceChildren(...nodes);
 }
 const message=el('div','','notice');message.hidden=true;message.setAttribute('role','status');
 if(items.length>1){
  const sort=el('select','','page-sort');sort.setAttribute('aria-label',tr('Ordina note'));
  for(const key of orders)sort.add(new Option(orderLabels[key],key));
  sort.value=order;
  sort.onchange=()=>{
   order=parseOrder(sort.value);render();
   message.hidden=true;
   try{source.savePageOrder?.(order)}catch{
    message.hidden=false;message.textContent=tr('Preferenze disponibili solo in questa scheda.');
   }
  };
  head.append(sort);
 }
 view.append(head,message,list);render();
}
const pagesByPath=new Map(pages.map(n=>[n.path,n.id]));
function read(n:CelestialNode,updating=false,visit?:Visit){
 const scroll=updating?reader.querySelector('.scroll')?.scrollTop??0:visit?.scroll??0;
 const collapsed=updating?reader.querySelector<HTMLElement>('#subfolders')?.hidden:visit?.collapsed;
 const listOpen=n.kind!=='note'&&(!updating||reader.classList.contains('list-open'));
 const view=el('div','','scroll');view.tabIndex=0;
 reader.classList.toggle('folder-sheet',n.kind!=='note');
 reader.classList.toggle('list-open',listOpen);
 const head=el('div','','heading'),titles=el('div','','reader-titles'),title=el('b',n.title);
 title.title=n.title;
 const close=button(tr('Chiudi'),'close',home);
 titles.append(path,title);head.append(backButton,titles,close);
 reader.replaceChildren(head,view);
 if(n.kind==='note'){
  const expand=button(tr('Espandi pagina'),'expand',()=>{});
  reading.attach(expand);
  close.before(expand);
  const article=el('article');
  const showText=(text:string)=>{
  if(!article.isConnected)return;
  article.replaceChildren();
  const raw=live?text.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/,'').trim():text.replace(/^---[\s\S]*?\n---\s*\n# [^\n]*\n/,'').split(tr('## Collegamenti di esempio'))[0].trim();
  previewNote(article,raw,n.title,path=>{
    const dest=source.resolveLink?.(path,n.path);
    return dest?pagesByPath.get(dest):undefined;
  },id=>select(id));
  if(!raw)article.append(el('p',tr('Nota vuota.')));
  if(updating||visit)view.scrollTop=scroll;
  };
  view.append(article);
  const load=()=>{
   article.textContent=tr('Caricamento…');
   source.read(n.id).then(showText,()=>{
    if(article.isConnected)article.replaceChildren(el('p',tr('Impossibile leggere la nota.')),button(tr('Riprova'),'',load,tr('Riprova')));
   });
  };
  load();
  pageList(view,Array.from(links.get(n.id)!,get),true);
 }else{
  const c=children(n.id);
  const toggleList=button(tr('Contenuto della cartella')+' · '+n.title,'chevrondown',()=>{
   const open=reader.classList.toggle('list-open');
   toggleList.setAttribute('aria-expanded',String(open));
   scene.layout();
  },n.title);
  view.id='folder-items';toggleList.id='folder-toggle';
  toggleList.setAttribute('aria-controls',view.id);
  toggleList.setAttribute('aria-expanded',String(listOpen));
  title.after(toggleList);
  const folders=c.filter(v=>v.kind==='folder');
  if(folders.length){
   const label=tr('Sottocartelle')+' · '+folders.length;
   const group=el('div');group.id='subfolders';
   if(folders.length<c.length){
    group.hidden=!!collapsed;
    const toggle=button(label,'chevrondown',()=>{
     group.hidden=!group.hidden;
     toggle.setAttribute('aria-expanded',String(!group.hidden));
    },label);
    toggle.className='subfolder-toggle';toggle.setAttribute('aria-controls',group.id);
    toggle.setAttribute('aria-expanded',String(!group.hidden));view.append(toggle);
   }else view.append(el('div',label,'list-head'));
   for(const v of folders){
    const b=row(v);b.setAttribute('aria-label',v.title+', '+noteCount(v.totalNotes));group.append(b);
   }
   view.append(group);
  }
  pageList(view,c.filter(v=>v.kind==='note'));
  if(!c.length)view.append(el('p',tr('Questa cartella è vuota.'),'notice'));
 }
 if(!updating&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
  reader.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:180,easing:'ease-out'});
 view.scrollTop=scroll;
}
function select(id:string,remember=true,visit?:Visit){
 reading.shrink();
 lookup.close();closeModal();by('prefs').hidden=true;by('tune').setAttribute('aria-expanded','false');
 if(remember&&current!==id){
  const list=reader.querySelector('.scroll');
  history.push({id:current,scroll:list?.scrollTop??0,row:id,collapsed:!!reader.querySelector<HTMLElement>('#subfolders')?.hidden});
 }
 current=id;
 showSelection(id,false,visit);
 scene.set(id,!!id);
}
function showSelection(id:string,updating:boolean,visit?:Visit){
 path.replaceChildren();reader.hidden=!id;window.document.body.classList.toggle('reading',!!id);
 backButton.hidden=!id;
 if(id){
  const n=get(id);
  const ancestors=branch(id).slice(0,-1);
  path.append(button('VOID Nexus',ancestors.length?'home':'',home,'VOID Nexus'));
  for(const v of ancestors){
    path.append(icon('chevron'),button(v.title,'',()=>select(v.id),v.title));
  }
  read(n,updating,visit);path.scrollLeft=path.scrollWidth;
  if(!updating&&window.document.activeElement===window.document.body)
   reader.querySelector<HTMLElement>('.scroll')?.focus({preventScroll:true});
 }
}
function dataBlock(){
 const box=el('div'),summary=el('div','','summary');
 for(const [text,num]of [[tr('Note'),pages.length],[tr('Cartelle'),graph.folders.length],[tr('Collegamenti'),relations.length]] as const){
  const v=el('div');v.append(el('b',num.toLocaleString(language)),el('span',text));summary.append(v)
 }
 const columns=el('div','','columns');
 for(const [title,list]of [[tr('Note per cluster'),groups],[tr('Note più connesse'),ranked.slice(0,7)]] as const){
  const col=el('div','',list===groups?'left':'right');col.append(el('div',title,'eyebrow'));
  const count=(n:CelestialNode)=>n.kind==='note'?links.get(n.id)!.size:n.totalNotes;
  for(const n of list){
   const bar=el('div','','bar'),val=el('div');val.style.width=(100*count(n)/Math.max(1,count(list[0])))+'%';bar.append(val);bar.onclick=()=>select(n.id);
   col.append(row(n,false,String(count(n))),bar);
  }
  columns.append(col)
 }
 box.append(summary,columns,el('p',(live?'':tr('Dati dimostrativi · '))+tr('Le barre aprono le cartelle e le note corrispondenti.'),'notice'));
 return box;
}
const lookup=headerSearch(row);
let refreshSummary:(()=>void)|undefined;
function manageFolders(){
 lookup.close();reading.shrink();closeModal();
 by('prefs').hidden=true;by('tune').setAttribute('aria-expanded','false');
 previous=by('tune');shade.hidden=false;
 folderPanel(dialog,closeModal);
}
function open(){
 lookup.close();
 by('prefs').hidden=true;by('tune').setAttribute('aria-expanded','false');previous=window.document.activeElement as HTMLElement;shade.hidden=false;

 const search=el('div','','search'),field=el('input');field.type='search';field.placeholder=tr('Cerca per titolo, alias o percorso');field.setAttribute('aria-label',field.placeholder);
 search.append(icon('search'),field);
 const results=el('div','','scroll');
 dialog.replaceChildren(heading(tr('Riepilogo'),'network',closeModal),search,results);
 const refresh=()=>{
   results.replaceChildren();results.scrollTop=0;const q=field.value.trim();
   if(!q){results.append(dataBlock());return}
   const list=searchNodes(graph,q);
   results.append(el('div',list.length===1?tr('1 risultato'):list.length+tr(' risultati'),'eyebrow'));
   let count=0;
   function more(){
    for(const n of list.slice(count,count+45))results.append(row(n,true));
    count+=45;
    if(count<list.length){const next=button(tr('Mostra altri risultati'),'plus',()=>{next.remove();more()},tr('Mostra altri risultati'));results.append(next)}
   }
   more();
   if(!list.length)results.append(el('p',tr('Nessun risultato. Prova con un altro titolo.'),'notice'))
 };
 refreshSummary=refresh;
 field.oninput=refresh;field.onkeydown=e=>{
  if(e.key==='Enter'||e.key==='ArrowDown'){
    const first=results.querySelector<HTMLButtonElement>('.row');e.preventDefault();
    if(e.key==='Enter')first?.click();else first?.focus()
  }
 };
 refresh();dialog.querySelector('button')?.focus()
}
function counts(){
 by('info').replaceChildren();
 window.document.body.classList.toggle('empty',!pages.length);
 if(!pages.length){
   by('info').textContent=source.hiddenFolders.length?tr('Nessuna nota visibile'):tr('Nessuna nota Markdown');
   if(source.hiddenFolders.length)by('info').append(button(tr('Cartelle visibili'),'folder',manageFolders,tr('Cartelle visibili')));
 }
 const info=by('info');
 if(pages.length)for(const [num,title]of [[groups.length,groups.length===1?'cluster':tr('cluster')],[pages.length,pages.length===1?tr('nota'):tr('note')],[relations.length,relations.length===1?'link':tr('link')]] as const){
  const item=el('span');item.append(el('strong',num.toLocaleString(language)),' '+title);info.append(item)
 }
}
// Keep the canvas, search input, camera and the user's open panels mounted.
function updateMap(){
 const previous=get(current);
 const oldGraph=graph,oldLinks=links.get(current);
 const oldDegrees=new Map(Array.from(oldLinks??[],id=>[id,links.get(id)?.size]));
 const sameLinks=(id:string)=>{
  const next=links.get(id);
  return !!next&&oldLinks?.size===next.size&&[...next].every(key=>oldLinks.has(key)&&oldGraph.byId.get(key)?.path===get(key).path&&oldGraph.byId.get(key)?.title===get(key).title);
 };
 reloadModel();
 pagesByPath.clear();
 for(const n of pages)pagesByPath.set(n.path,n.id);
 history=history.filter(({id})=>!id||graph.byId.has(id));
 counts();
 if(current){
  const n=get(current);
  if(!n){reading.shrink();current='';history=[];showSelection('',true);reader.replaceChildren()}
  else if(n.kind!=='note'||!previous||n.path!==previous.path||n.title!==previous.title||n.mtime!==previous.mtime||n.bytes!==previous.bytes||
    !sameLinks(n.id)||Array.from(links.get(n.id)??[]).some(id=>
     oldGraph.byId.get(id)?.mtime!==get(id).mtime||order==='links'&&oldDegrees.get(id)!==links.get(id)?.size))showSelection(current,true);
 }
 scene.reload(current);
 lookup.refresh();
 refreshSummary?.();
}
function mount(){
 counts();
 window.document.querySelector('canvas')!.onkeydown=e=>{if(e.key==='Enter'&&!zen){
   // WebKit can forward the default click to the newly focused close button.
   e.preventDefault();open();
  }};

 shade.onclick=e=>{if(e.target===shade)closeModal()};
 const pause=button(tr('Pausa'),'pause',()=>{
  const stopped=scene.pause();syncFlight();pause.title=stopped?tr('Riprendi'):tr('Pausa');pause.replaceChildren(icon(stopped?'play':'pause'),el('span',pause.title));pause.setAttribute('aria-label',pause.title);pause.setAttribute('aria-pressed',String(stopped));
 },tr('Pausa'));
 const edges=button(tr('Mostra collegamenti'),'network',()=>edges.setAttribute('aria-pressed',String(scene.links())),tr('Link'));edges.id='edges';edges.setAttribute('aria-pressed','true');
 const z=button('Zen (Z)','zen',toggle,'Zen');z.id='zen';
 backButton=button(tr('Indietro'),'back',back);backButton.hidden=true;
 const actions=el('div','','actions');
 actions.append(z,pause,edges);
 const camera=el('div','','camera');
 camera.append(button(tr('Allontana'),'minus',()=>scene.zoom(.8)),button(tr('Torna al centro'),'home',home,tr('Centra')),button(tr('Avvicina'),'plus',()=>scene.zoom(1.25)));
 window.document.addEventListener('keydown',e=>{
   if(e.altKey||e.ctrlKey||e.metaKey)return;
   if(e.key==='Escape'&&!e.isComposing){e.preventDefault();if(lookup.visible())lookup.close();else if(zen)toggle();else if(reading.expanded())reading.shrink();else if(!shade.hidden)closeModal();else if(!by('prefs').hidden)by('tune').click();else home();return}
   if(!shade.hidden&&dialog.classList.contains('folder-picker')&&e.key!=='Tab')return;
   if(reading.expanded()&&!zen){
    if(e.key.toLowerCase()==='z'&&!e.repeat)toggle();
    return;
   }
   if(!shade.hidden){
    if(e.key==='Tab'){
     const list=Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled),input'));
     if(!e.shiftKey&&window.document.activeElement===list.at(-1)){e.preventDefault();list[0].focus()}
     else if(e.shiftKey&&window.document.activeElement===list[0]){e.preventDefault();list.at(-1)?.focus()}
    }return
   }
   if(isTarget(e.target,window.HTMLSelectElement))return;
   if(isTarget(e.target,window.HTMLInputElement) && (e.target.type==='search'||e.key.toLowerCase()!=='z'))return;
   if(e.key.toLowerCase()==='z'&&!e.repeat)toggle();
   else if(e.key===' '&&!(isTarget(e.target,window.HTMLButtonElement))){e.preventDefault();pause.click()}
   else if(e.key==='+')scene.zoom(1.25);else if(e.key==='-')scene.zoom(.8);
   else if(!zen){if(e.key==='/'){e.preventDefault();lookup.focus()}if(e.key==='Backspace')back();if(e.key==='Home')home()}
 });
 const fly=sorvolo(()=>!shade.hidden||!by('prefs').hidden||lookup.visible()||!!current&&get(current).kind==='note',()=>{
   current='';history=[];zen=false;
   reader.hidden=backButton.hidden=true;path.replaceChildren();
   window.document.body.classList.remove('reading','zen');
 });
 const syncFlight=prefsUI(()=>scene.refresh(),fly,()=>scene.canFly(),actions,camera,manageFolders);
 scene.start(id=>select(id),home,toggle,open);
 if(source.selected&&graph.byId.has(source.selected))select(source.selected,false);
 source.navigate=action=>{
   if(window.document.body.classList.contains('flying'))window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
   if(action==='zen'){toggle();return}
   if(zen)toggle();
   if(action==='home'){home();return}
   if(action==='folders'){manageFolders();return}
   closeModal();reading.shrink();lookup.focus();
 };
 if(live)source.update=updateMap;
 if(live)Object.defineProperty(source,'selected',{get:()=>current,configurable:true});
}
mount();
