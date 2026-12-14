import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTES, contrast, DEFAULT_APPEARANCE, areaColor, mergeSettings, sanitizeAppearance, validatePreset } from '../src/themes';

test('all four presets have readable text and essential control contrast',()=>{for(const[name,p]of Object.entries(PALETTES)){for(const color of [p.text,p.muted])for(const bg of[p.background,p.surface])assert.ok(contrast(color,bg)>=4.5,`${name} ${color} against ${bg}`);assert.ok(contrast(p.accent,p.surface)>=3,name);assert.ok(contrast(p.border,p.surface)>=3,name);}});
test('explicit area overrides survive every theme',()=>{for(const theme of Object.keys(PALETTES)){const a=sanitizeAppearance({...DEFAULT_APPEARANCE,theme,areaColors:{Lavoro:'#123456'}});assert.equal(areaColor('Lavoro',a),'#123456');}});
test('invalid presets rejected instead of executing or accepting malformed colors',()=>{assert.throws(()=>validatePreset({schema:2,product:'void-nexus',appearance:{}}));assert.throws(()=>validatePreset({schema:1,product:'void-nexus',appearance:{theme:'void',areaColors:{Lavoro:'red'}}}));assert.throws(()=>validatePreset({schema:1,product:'void-nexus',appearance:{theme:'void',glow:'Infinity'}}));assert.equal(validatePreset({schema:1,product:'void-nexus',appearance:DEFAULT_APPEARANCE}).theme,'void');});
test('corrupt persisted bounds reset safely and thresholds require order',()=>{const s=mergeSettings({appearance:{...DEFAULT_APPEARANCE,stars:Infinity,bodyScale:100},thresholds:{planet:9,sun:8,mode:'manual',corpusSize:2}});assert.equal(s.appearance.stars,DEFAULT_APPEARANCE.stars);assert.equal(s.appearance.bodyScale,1.7);assert.equal(s.thresholds,null);});


test('schema 1 migration preserves identities and appearance, retires geometry and semantic parents',()=>{
  const s=mergeSettings({schema:1,appearance:{theme:'aurora',areaColors:{Lavoro:'#123456'}},identities:{'Lavoro/a.md':'a'},parentOverrides:{a:'b'},view:{selectedId:'a',camera:{position:[1,2,3],target:[0,0,0]},filters:{folder:'Lavoro'}},layout:{schema:1,nodes:{}}});
  assert.equal(s.schema,2);assert.equal(s.appearance.theme,'aurora');assert.equal(s.identities['Lavoro/a.md'],'a');assert.deepEqual(s.parentOverrides,{});assert.deepEqual(s.legacyParentOverrides,{a:'b'});assert.equal(s.layout,undefined);assert.equal(s.view?.camera,undefined);assert.equal(s.view?.selectedId,'a');
});
test('schema 2 preserves independent ring settings and clamps malformed data',()=>{
  const s=mergeSettings({schema:2,ringOrder:['one','two','one'],folderIdentities:{Work:'one'},ringPreferences:{one:{color:'#ABCDEF',visible:false,spacing:99,speed:NaN},two:{collapsed:true}},view:{contextFolderId:'one',filters:{},camera:{position:[1,2,3],target:[0,0,0]}}});
  assert.deepEqual(s.ringOrder,['one','two']);assert.equal(s.folderIdentities.Work,'one');assert.deepEqual(s.ringPreferences.one,{color:'#ABCDEF',visible:false,spacing:1.7,speed:1});assert.equal(s.ringPreferences.two.collapsed,true);
});
test('portable schema 2 visual preset accepts new sky fields without changing defaults',()=>{
  const a=validatePreset({schema:2,product:'void-nexus',appearance:{...DEFAULT_APPEARANCE,dust:.9,starBrightness:1.2,tilt:35}});assert.equal(a.dust,.9);assert.equal(a.starBrightness,1.2);assert.equal(a.tilt,35);assert.equal(DEFAULT_APPEARANCE.dust,.65);
});
