import type {VaultSnapshot} from '../types';
export interface Source {webkit:boolean;vaultName:string;snapshot:VaultSnapshot;read:(id:string)=>Promise<string>;selected?:string}
declare global { interface Window { nexusSource?:Source } }
export const live=true;
export const source=window.nexusSource!;
