import {makeElement} from '../dom';

// A local, inert Markdown subset. Never interpret note text as HTML or fetch embeds.
export function previewNote(article:HTMLElement,body:string,title:string,resolve:(path:string)=>string|undefined,open:(id:string)=>void){
 const inline=(parent:HTMLElement,text:string,depth=0)=>{
  if(depth>3){parent.append(text);return}
  let pos=0;
  for(const match of text.matchAll(/\x60([^\x60]+)\x60|!?\[\[([^[\]]+)\]\]|\*\*([^*]+)\*\*|!?\[([^[\]]+)\]\(([^()]+)\)/g)){
   parent.append(text.slice(pos,match.index));pos=match.index+match[0].length;
   if(match[1]){const code=makeElement('code');code.textContent=match[1];parent.append(code);continue}
   if(match[3]){const strong=makeElement('strong');inline(strong,match[3],depth+1);parent.append(strong);continue}
   const [dest,alias]=(match[2]??match[5]).split('|',2);
   const [path,heading]=dest.split('#',2);
   const label=match[4]||alias?.trim()||path.split('/').pop()?.replace(/\.md$/i,'')||heading||dest;
   let id:string|undefined;
   if(path&&!/^[a-z][a-z0-9+.-]*:|^\/\//i.test(path)){
    let target=path.trim();
    if(match[5])try{target=decodeURIComponent(target)}catch{/* Keep the original text. */}
    id=resolve(target);
   }
   if(id){
    const link=makeElement('button');link.type='button';link.className='note-link';
    link.textContent=label;link.dataset.id=id;link.onclick=()=>open(id);parent.append(link);
   }else parent.append(label);
  }
  parent.append(text.slice(pos));
 };
 let code:HTMLElement|undefined,first=true;
 for(const line of body.split(/\r?\n/)){
  if(/^\s*```/.test(line)){if(code)code=undefined;else{code=makeElement('pre');article.append(code)}first=false;continue}
  if(code){code.append(line+'\n');continue}
  if(!line.trim())continue;
  const heading=line.match(/^(#{1,6})\s+(.+)/),item=line.match(/^\s*[-*+]\s+(.+)/);
  if(first&&heading?.[1]==='#'&&heading[2].trim()===title.trim()){first=false;continue}
  first=false;
  const block=makeElement(heading?'h3':item?'li':'p');
  inline(block,heading?.[2]??item?.[1]??line);
  article.append(block);
 }
}
