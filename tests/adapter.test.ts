import assert from 'node:assert/strict';
import test from 'node:test';
import { assignIdentities, explicitLinks, explicitParents, linkTarget, metadataAreas, renameIdentities } from '../src/obsidian/metadata';

test('frontmatter hierarchy is explicit, never based on area or folder', () => {
  assert.deepEqual(explicitParents({ area: 'Lavoro', folder: 'Sistema', links: ['A'], padre: '[[Parent#Section|Alias]]', relazioni: { genitori: ['Other'] } }), ['Parent', 'Other']);
  assert.deepEqual(explicitParents({ area: 'Lavoro', folder: 'Sistema' }), []);
});

test('area aliases and unknown area names remain usable', () => {
  assert.deepEqual(metadataAreas({ aree: ['[[Conoscenza/Macroaree/Lavoro|Lavoro]]', 'Nuova area', 'Lavoro'] }), ['Lavoro', 'Nuova area']);
  assert.equal(linkTarget('![[Assets/Diagramma.png|100]]'), 'Assets/Diagramma.png');
});

test('declared affinities remain links, distinct from hierarchy', () => {
  const fm = { collegamenti: ['uuid-target', '[[Other]]'], parent: '[[Parent]]' };
  assert.deepEqual(explicitLinks(fm), ['uuid-target', 'Other']);
  assert.deepEqual(explicitParents(fm), ['Parent']);
});

test('unique metadata ID is used, duplicate metadata IDs are disambiguated', () => {
  let sequence = 0;
  const ids = assignIdentities([{ path: 'a.md', metadataId: '123' }, { path: 'b.md', metadataId: 'dup' }, { path: 'c.md', metadataId: 'dup' }], {}, () => `private:${++sequence}`);
  assert.equal(ids['a.md'], 'meta:123');
  assert.notEqual(ids['b.md'], ids['c.md']);
  assert.ok(ids['b.md'].startsWith('private:'));
});

test('file and folder renames preserve identities and stable positions can follow them', () => {
  const ids = { 'Old/A.md': 'one', 'Old/B.md': 'two', 'Other.md': 'three' };
  renameIdentities(ids, 'Old', 'New');
  assert.deepEqual(ids, { 'New/A.md': 'one', 'New/B.md': 'two', 'Other.md': 'three' });
  const next = assignIdentities([{ path: 'New/A.md', metadataId: 'different' }, { path: 'New/B.md', metadataId: null }, { path: 'Other.md', metadataId: null }], ids, () => 'fallback');
  assert.equal(next['New/A.md'], 'one');
  assert.equal(next['New/B.md'], 'two');
});

test('a newly duplicated source ID cannot steal an established private identity', () => {
  const ids = assignIdentities([{ path: 'new.md', metadataId: 'id' }, { path: 'old.md', metadataId: 'id' }], { 'old.md': 'meta:id' }, () => 'fallback');
  assert.equal(ids['old.md'], 'meta:id');
  assert.notEqual(ids['new.md'], ids['old.md']);
});

test('corrupt duplicated persisted IDs are repaired without duplicate nodes', () => {
  const ids = assignIdentities([{ path: 'a.md', metadataId: null }, { path: 'b.md', metadataId: null }], { 'a.md': 'same', 'b.md': 'same' }, () => 'same');
  assert.equal(new Set(Object.values(ids)).size, 2);
});
