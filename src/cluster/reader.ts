import {tr} from '../i18n';
import {icon} from '../icons';

/** Keep the same document, including its loaded content and scroll anchor. */
export function pageReader(reader:HTMLElement,veil:HTMLElement){
 let expanded=false;
 let control:HTMLButtonElement|undefined;
 let saved=0,expandedTop=0;
 const set=(on:boolean)=>{
   if(!control||expanded===on)return;
   const box=reader.querySelector<HTMLElement>('.scroll')!;
   const top=box.getBoundingClientRect().top;
   const anchor=Array.from(box.querySelectorAll<HTMLElement>('article>*,.list-head,.row'))
    .find(el=>el.getBoundingClientRect().bottom>top);
   const ratio=anchor?(top-anchor.getBoundingClientRect().top)/Math.max(1,anchor.offsetHeight):0;
   const before=box.scrollTop;
   if(on)saved=before;
   expanded=on;veil.hidden=!on;window.document.body.classList.toggle('expanded',on);
   const name=on?tr('Riduci pagina'):tr('Espandi pagina');
   control.title=name;control.setAttribute('aria-label',name);control.setAttribute('aria-expanded',String(on));
   control.replaceChildren(icon(on?'shrink':'expand'));
   if(!on&&Math.abs(expandedTop-before)<1)box.scrollTop=saved;
   else if(anchor&&before>0)box.scrollTop+=anchor.getBoundingClientRect().top-box.getBoundingClientRect().top+ratio*anchor.offsetHeight;
   else box.scrollTop=0;
   if(on)expandedTop=box.scrollTop;
   control.focus({preventScroll:true});
 };
 veil.onclick=()=>set(false);
 return {
   expanded:()=>expanded,shrink:()=>set(false),
   attach(button:HTMLButtonElement){
    control=button;button.id='expand';button.setAttribute('aria-expanded',String(expanded));
    if(expanded){
     const name=tr('Riduci pagina');
     button.title=name;button.setAttribute('aria-label',name);button.replaceChildren(icon('shrink'));
    }
    button.onclick=()=>set(!expanded);
   }
 };
}
