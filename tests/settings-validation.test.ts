import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mergeSettings} from '../src/themes';
const thresholds={planet:5,sun:10,mode:'manual',corpusSize:180};
const ring={id:'a',folderId:'f',name:'A',radius:2,inclination:1,speed:1,order:1};
const node={radius:1,envelope:2,bodyClass:'sun',orbit:{parentId:null,reason:'folder',radius:0,phase:1,inclination:1,speed:1,offsetY:0}};
test('Restore only validated orbital data and do not retain invalid parent references',()=>{
 const layout={schema:2,thresholds,rings:[ring,{...ring,radius:'invalid'}],nodes:{a:node,b:{...node,orbit:{...node.orbit,parentId:42}}}};
 const restored=mergeSettings({schema:2,layout}).layout;
 assert.deepEqual(restored?.nodes,{a:node});
 assert.deepEqual(restored?.rings,[ring]);
 assert.equal(mergeSettings({schema:2,layout:{...layout,thresholds:{planet:'a'}}}).layout,undefined);
});
test('Reject malformed values without losing valid display preferences',()=>{
 const p=mergeSettings({schema:2,thresholds:{...thresholds,corpusSize:Infinity},appearance:{quality:'high',labels:12},view:{camera:{position:[1,2,null],target:[0,0,0]},filters:{folder:'f'}}});
 assert.equal(p.thresholds?.corpusSize,0);
 assert.equal(p.appearance.quality,'high');
 assert.equal(p.appearance.labels,'auto');
 assert.equal(p.view?.camera,undefined);
});
