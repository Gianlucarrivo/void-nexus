import {language,tr} from '../i18n';
import type {CelestialNode} from '../types';
const date=new Intl.DateTimeFormat(language,{day:'numeric',month:'short',year:'numeric'});
export const modified=(time:number)=>time>0&&time<=8.64e15?date.format(time):'';
export const parentPath=(node:CelestialNode)=>node.path.split('/').slice(0,-1).join(' / ')||tr('Radice');
export const noteCount=(n:number)=>n===1?tr('1 nota'):tr('{0} note',n);
export const linkCount=(n:number)=>n===1?tr('1 collegamento'):tr('{0} collegamenti',n);
