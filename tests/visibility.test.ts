import test from 'node:test';
import assert from 'node:assert/strict';
import {visibleSnapshot, hiddenBy, parseHidden, renameHidden} from '../src/cluster/visibility';
import type {VaultSnapshot,NoteRecord} from '../src/types';
const makeNote=(id:string,path:string,links:string[]=[]):NoteRecord=>({
 id,path,title:id,bytes:15,mtime:0,links,parents:[...links],tags:[],areas:[],area:'',type:'',aliases:[],summary:'',unresolved:[],extension:'md',isAttachment:false
});
const snapshot:VaultSnapshot={
 folders:['A','A/B','A/B/Deep','AB','A/C','a'].map(path=>({id:path,name:path,path,parentId:null})),
 notes:[makeNote('root','Home.md',['inside','near']),makeNote('inside','A/B/Deep/Note.md',['root']),makeNote('near','AB/Note.md'),makeNote('direct','A/File.md'),makeNote('lower','a/File.md')]
};
test('Hiding a folder prunes all descendants and incident links without changing the vault',()=>{
 const view=visibleSnapshot(snapshot,['A']);
 assert.deepEqual(view.folders.map(f=>f.path),['AB','a']);
 assert.deepEqual(view.notes.map(n=>n.id),['root','near','lower']);
 assert.deepEqual(view.notes[0].links,['near']);
 assert.deepEqual(view.notes[0].parents,['near']);
 assert.deepEqual(snapshot.notes[0].links,['inside','near']);
 assert.equal(visibleSnapshot(snapshot,[]).notes.length,5);
});
test('Subfolder masks survive restoring a hidden ancestor, paths are exact',()=>{
 const paths=parseHidden(['A/B','A/B','',null,'/','../test','A']);
 assert.deepEqual(paths,['A/B','A']);
 assert.equal(hiddenBy('A/B/Deep',new Set(['A/B'])),true);
 assert.equal(hiddenBy('A/B2',new Set(['A/B'])),false);
 assert.deepEqual(visibleSnapshot(snapshot,['A/B']).folders.map(f=>f.path),['A','AB','A/C','a']);
 assert.deepEqual(renameHidden(['A','A/B','AB'],'A','Moved/A'),['Moved/A','Moved/A/B','AB']);
 assert.deepEqual(parseHidden({}),[]);
});
test('A fully hidden vault has an empty, reversible graph',()=>{
 const one={notes:[snapshot.notes[1]],folders:snapshot.folders.slice(0,3)};
 assert.deepEqual(visibleSnapshot(one,['A']),{notes:[],folders:[]});
 assert.deepEqual(visibleSnapshot(one,[]),one);
});
