import type {VaultSnapshot} from '../types';
export type ViewAction='home'|'search'|'zen'|'folders';
export interface Source {
 language?:string;
 pageOrder?:unknown;
 savePageOrder?:(value:string)=>void;
 loadVisuals:()=>unknown;
 saveVisuals:(options:Record<string,number>)=>void;
 webkit:boolean;
 vaultName:string;
 snapshot:VaultSnapshot;
 resolveLink?:(path:string,from:string)=>string|undefined;
 read:(id:string)=>Promise<string>;
 selected?:string;
 hiddenFolders:string[];
 saveHiddenFolders:(paths:string[])=>void;
 update?:()=>void;
 navigate?:(action:ViewAction)=>void;
}
declare global { interface Window { nexusSource?:Source } }
export const live=true;
export const source=window.nexusSource!;
