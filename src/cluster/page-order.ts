import type {CelestialNode} from '../types';

export const orders=['recent','oldest','az','za','links'] as const;
export type PageOrder=typeof orders[number];
export function parseOrder(value:unknown):PageOrder {
 return orders.find(key=>key===value)??'recent';
}

// Sort only presentation copies. The graph's child order drives the map labels.
export function orderedPages<T extends Pick<CelestialNode,'id'|'title'|'path'|'mtime'>>(
 pages:readonly T[],order:PageOrder,degree:(id:string)=>number,locale:string
):T[]{
 const collator=new Intl.Collator(locale,{numeric:true,sensitivity:'base'});
 return [...pages].sort((a,b)=>{
  if(order==='recent'||order==='oldest'){
   const knownA=a.mtime>0,knownB=b.mtime>0;
   if(knownA!==knownB)return knownA?-1:1;
   if(knownA&&a.mtime!==b.mtime)return order==='recent'?b.mtime-a.mtime:a.mtime-b.mtime;
  }
  if(order==='links'){
   const delta=degree(b.id)-degree(a.id);
   if(delta)return delta;
  }
  return (order==='za'?-1:1)*collator.compare(a.title,b.title)
   ||collator.compare(a.path,b.path)||(a.path<b.path?-1:a.path>b.path?1:0);
 });
}
