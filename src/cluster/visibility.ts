import type {VaultSnapshot} from '../types';

/** Store vault-relative folder paths only. Never normalize case or Unicode. */
export function parseHidden(value:unknown):string[]{
 if(!Array.isArray(value))return [];
 return [...new Set(value.filter((path):path is string=>
  typeof path==='string' && path.split('/').every(part=>part!==''&&part!=='.'&&part!=='..')
 ))];
}
export function renameHidden(paths:string[],from:string,to:string):string[]{
 return parseHidden(paths.map(path=>path===from||path.startsWith(from+'/')?to+path.slice(from.length):path));
}
export function parentOf(path:string):string {
 return path.slice(0,Math.max(0,path.lastIndexOf('/')));
}
export function hiddenBy(path:string,hidden:ReadonlySet<string>):boolean{
 for(let p=path;p;p=parentOf(p))if(hidden.has(p))return true;
 return false;
}
export function visibleSnapshot(snapshot:VaultSnapshot,paths:string[]):VaultSnapshot {
 if(!paths.length)return snapshot;
 const hidden=new Set(paths);
 const folders=snapshot.folders.filter(f=>!hiddenBy(f.path,hidden));
 const notes=snapshot.notes.filter(n=>!hiddenBy(parentOf(n.path),hidden));
 const visible=new Set(notes.map(n=>n.id));
 return {folders,notes:notes.map(n=>({...n,links:n.links.filter(id=>visible.has(id)),parents:n.parents.filter(id=>visible.has(id))}))};
}
