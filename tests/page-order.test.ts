import test from 'node:test';
import assert from 'node:assert/strict';
import {orderedPages,parseOrder} from '../src/cluster/page-order';
const data=[
 {id:'z',title:'Mappa 10',path:'Mappa 10.md',mtime:100},
 {id:'a',title:'Mappa 2',path:'Mappa 2.md',mtime:200},
 {id:'b',title:'Mappa 2',path:'Altro/Mappa 2.md',mtime:0},
 {id:'c',title:'Àlbum',path:'Àlbum.md',mtime:100}
];
const degree=(id:string)=>id==='a'?5:0;
test('Natural titles, stable path ties and missing dates last, without changing map data',()=>{
 const ids=(order:Parameters<typeof orderedPages>[1])=>orderedPages(data,order,degree,'it').map(n=>n.id).join('');
 assert.equal(ids('az'),'cbaz');
 assert.equal(ids('za'),'zbac');
 assert.equal(ids('recent'),'aczb');
 assert.equal(ids('oldest'),'czab');
 assert.equal(ids('links'),'acbz');
 assert.equal(data.map(n=>n.id).join(''),'zabc');
});
test('Unknown saved sort settings fall back to last modified first',()=>{
 for(const bad of [undefined,null,6,'foo','constructor',{}])assert.equal(parseOrder(bad),'recent');
 assert.equal(parseOrder('za'),'za');
});
