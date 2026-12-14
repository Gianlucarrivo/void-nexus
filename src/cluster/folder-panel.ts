import {makeElement} from '../dom';
import {tr,language} from '../i18n';
import {icon} from '../icons';
import {source} from './source';
import {hiddenBy,parentOf} from './visibility';

function control(text:string,act:()=>void){
 const button=makeElement('button');
 button.type='button';button.textContent=text;button.onclick=act;
 return button;
}

export function folderControl(open:()=>void){
 const button=control(tr('Cartelle visibili'),open);
 button.id='manage-folders';
 const summary=makeElement('span');
 const mask=new Set(source.hiddenFolders);
 const hidden=source.snapshot.folders.filter(folder=>hiddenBy(folder.path,mask)).length;
 summary.textContent=hidden?tr('Nascoste · {0}',hidden):tr('Tutte visibili');
 button.prepend(icon('folder'));button.append(summary,icon('chevron'));
 return button;
}

/** Stage all changes. The host rebuilds the graph only once, on Apply. */
export function folderPanel(dialog:HTMLElement,close:()=>void){
 const initial=new Set(source.hiddenFolders);
 const draft=new Set(initial);
 const folders=new Set(source.snapshot.folders.map(f=>f.path));
 const collator=new Intl.Collator(language,{numeric:true});
 const paths=[...new Set([...folders,...initial])].sort((a,b)=>{
   const left=a.split('/'),right=b.split('/');
   for(let i=0;i<Math.min(left.length,right.length);i++){
     const cmp=collator.compare(left[i],right[i]);
     if(cmp)return cmp;
   }
   return left.length-right.length;
 });
 const heading=makeElement('div');heading.className='heading';
 const title=makeElement('b');title.textContent=tr('Cartelle visibili');
 const exit=control('',close);exit.setAttribute('aria-label',tr('Chiudi'));exit.append(icon('close'));
 heading.append(icon('folder'),title,exit);
 const hint=makeElement('p');hint.className='notice';hint.textContent=tr('Le cartelle nascoste e le loro sottocartelle sono escluse dalla mappa e dalla ricerca.');
 const search=makeElement('div');search.className='search';
 const input=makeElement('input');input.type='search';input.placeholder=tr('Cerca cartella');
 input.setAttribute('aria-label',input.placeholder);input.autocomplete='off';search.append(icon('search'),input);
 const list=makeElement('div');list.className='scroll folder-rows';
 const footer=makeElement('div');footer.className='folder-footer';
 const all=control(tr('Mostra tutte'),()=>{draft.clear();input.value='';render()});
 const cancel=control(tr('Annulla'),close);
 const apply=control(tr('Applica'),()=>{
   try{source.saveHiddenFolders([...draft])}
   catch{hint.setAttribute('role','alert');hint.textContent=tr('Impossibile salvare la visibilità delle cartelle.')}
 });
 apply.id='apply-folders';all.id='show-folders';
 footer.append(all,cancel,apply);
 const render=()=>{
   const q=input.value.trim().toLocaleLowerCase(language);
   list.replaceChildren();
   const sync:Array<()=>void>=[];
   const refresh=()=>{
     all.disabled=!draft.size;
     apply.disabled=initial.size===draft.size&&[...draft].every(path=>initial.has(path));
     for(const update of sync)update();
   };
   for(const path of paths){
     if(q&&!path.toLocaleLowerCase(language).includes(q))continue;
     const parent=parentOf(path);
     const row=control('',()=>{
       if(draft.has(path))draft.delete(path);else draft.add(path);
       refresh();
     });
     row.className='folder-choice';row.dataset.path=path;
     const words=makeElement('span');
     words.textContent=path.slice(path.lastIndexOf('/')+1);
     if(parent||!folders.has(path)){
       const context=makeElement('small');context.textContent=folders.has(path)?parent:path+' · '+tr('Cartella non disponibile');
       words.append(context);
     }
     const state=makeElement('span');state.className='folder-state';
     row.append(icon('folder'),words,state);
     sync.push(()=>{
       const inherited=hiddenBy(parent,draft);
       const visible=!inherited&&!draft.has(path);
       row.disabled=inherited;
       row.setAttribute('aria-pressed',String(visible));
       row.title=inherited?tr('Nascosta dalla cartella superiore'):visible?tr('Nascondi {0}',path):tr('Mostra {0}',path);
       row.setAttribute('aria-label',inherited?path+' · '+row.title:row.title);
       state.replaceChildren(icon(visible?'eye':'eyeoff'));
     });
     list.append(row);
   }
   if(!list.childElementCount){
     const empty=makeElement('p');empty.className='notice';empty.textContent=q?tr('Nessuna cartella trovata.'):tr('Nessuna cartella nel vault.');
     list.append(empty);
   }
   refresh();
 };
 dialog.classList.add('folder-picker');
 dialog.setAttribute('aria-label',tr('Cartelle visibili'));
 dialog.replaceChildren(heading,hint,search,list,footer);
 input.oninput=render;render();exit.focus({preventScroll:true});
}
