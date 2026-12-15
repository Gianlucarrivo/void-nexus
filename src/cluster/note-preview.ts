import {Marked, type Token, type Tokens, type MarkedToken} from 'marked';
import {makeElement} from '../dom';

const parser=new Marked({gfm:true,breaks:true,extensions:[
 {name:'wiki',level:'inline',start:s=>s.search(/!?\[\[/),
  tokenizer(s){
   const m=/^!?\[\[([^\[\]\n]+)\]\]/.exec(s);
   if(m)return {type:'wiki',raw:m[0],text:m[1]};
  }},
 {name:'highlight',level:'inline',start:s=>s.indexOf('=='),
  tokenizer(s){
   const m=/^==([^=\n]+)==/.exec(s);
   if(m)return {type:'highlight',raw:m[0],tokens:this.lexer.inlineTokens(m[1])};
  }}
]});
const formatting={b:'strong',strong:'strong',i:'em',em:'em',u:'u',s:'del',del:'del',mark:'mark',sub:'sub',sup:'sup',code:'code'} as const;

// Only build known elements. Never attach note HTML, URLs or event attributes.
export function previewNote(article:HTMLElement,body:string,title:string,resolve:(path:string)=>string|undefined,open:(id:string)=>void){
 function add<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement,tag:K){
  const child=makeElement(tag);parent.append(child);return child;
 }
 function link(parent:HTMLElement,dest:string,label:string,children?:Token[]){
  let path=dest.split('#')[0].trim();
  try{path=decodeURIComponent(path)}catch{/* Keep literal percent signs. */}
  const id=path&&!/^[a-z][a-z0-9+.-]*:|^\/\//i.test(path)?resolve(path):undefined;
  if(id&&!parent.closest('button')){
   const button=add(parent,'button');
   button.type='button';button.className='note-link';button.dataset.id=id;
   button.onclick=()=>open(id);
   parent=button;
  }
  if(children?.length)draw(parent,children);
  else parent.append(label);
 }
 function draw(root:HTMLElement,tokens:Token[]){
  let parent=root;
  for(const token of tokens){
   const t=token as MarkedToken | {type:'wiki',text:string} | {type:'highlight',tokens:Token[]};
   switch(t.type){
    case 'space':case 'checkbox':break;
    case 'heading':draw(add(parent,('h'+t.depth) as 'h1'),t.tokens);break;
    case 'paragraph':draw(add(parent,'p'),t.tokens);break;
    case 'strong':case 'em':case 'del':case 'blockquote':
     draw(add(parent,t.type),t.tokens);break;
    case 'highlight':draw(add(parent,'mark'),t.tokens);break;
    case 'code':add(add(parent,'pre'),'code').textContent=t.text;break;
    case 'codespan':add(parent,'code').textContent=t.text;break;
    case 'hr':case 'br':add(parent,t.type);break;
    case 'list':{
     const list=t.ordered?add(parent,'ol'):add(parent,'ul');
     if(t.ordered&&typeof t.start==='number')list.setAttribute('start',String(t.start));
     for(const item of t.items){
      const li=add(list,'li');
      if(item.task){li.className='task';li.append(item.checked?'☑ ':'☐ ')}
      draw(li,item.tokens);
     }
     break;
    }
    case 'table':{
     const wrap=add(parent,'div');wrap.className='note-table';wrap.tabIndex=0;
     const table=add(wrap,'table');
     function row(section:HTMLElement,cells:Tokens.TableCell[]){
      const tr=add(section,'tr');
      for(const cell of cells){
       const el=add(tr,cell.header?'th':'td');
       if(cell.header)el.setAttribute('scope','col');
       if(cell.align)el.className='align-'+cell.align;
       draw(el,cell.tokens);
      }
     }
     row(add(table,'thead'),t.header);
     const tbody=add(table,'tbody');
     for(const cells of t.rows)row(tbody,cells);
     break;
    }
    case 'wiki':{
     const [dest,alias]=t.text.split('|',2);
     const [path,heading]=dest.split('#',2);
     link(parent,dest,alias?.trim()||path.split('/').pop()?.replace(/\.md$/i,'')||heading||dest);
     break;
    }
    case 'link':link(parent,t.href,t.text,t.tokens);break;
    case 'image':parent.append(t.text);break;
    case 'html':{
     if(/^<br\s*\/?>$/i.test(t.raw)){add(parent,'br');break}
     const match=/^<(\/?)(b|strong|i|em|u|s|del|mark|sub|sup|code)>$/i.exec(t.raw);
     if(!match){parent.append(t.raw);break}
     const tag=formatting[match[2].toLowerCase() as keyof typeof formatting];
     if(!match[1])parent=add(parent,tag);
     else if(parent!==root&&parent.localName===tag)parent=parent.parentElement!;
     break;
    }
    case 'text':if(t.tokens)draw(parent,t.tokens);else parent.append(t.text);break;
    case 'escape':parent.append(t.text);break;
    case 'def':break;
    default:parent.append(token.raw);
   }
  }
 }
 const tokens=parser.lexer(body);
 const first=tokens[0];
 if(first?.type==='heading'&&first.depth===1&&first.text.trim()===title.trim())tokens.shift();
 draw(article,tokens);
}
