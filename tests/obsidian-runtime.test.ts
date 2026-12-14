import assert from 'node:assert/strict';
import test from 'node:test';
import type { App, Plugin } from 'obsidian';
import { ObsidianAdapter } from '../src/obsidian/adapter';
import { Component, createHost, TFile } from './obsidian-mock';

const settle = () => new Promise(resolve => setTimeout(resolve, 220));
const createAdapter = (host: ReturnType<typeof createHost>) => new ObsidianAdapter(host.app as unknown as App, host.plugin as unknown as Plugin);

test('real UTF-8 bytes, existing metadata, resolved links and attachment scale input', async () => {
  const a = new TFile('Area/Grande.md', '---\ntitolo: Grande\n---\n# È una nota\n[[Piccola]]');
  const b = new TFile('Area/Piccola.md', 'Caffè e tè.');
  const image = new TFile('image.png', 'synthetic image bytes');
  const host = createHost([a, b, image], { [a.path]: { id: 'one', titolo: 'Titolo esatto', aree: ['Studio', 'Altra'], sintesi: 'Sintesi', stato: 'Corrente' }, [b.path]: { id: 'two', padre: 'one' } });
  host.cache.resolvedLinks[a.path] = { [b.path]: 1 };
  host.cache.unresolvedLinks[a.path] = { 'Mancante': 1 };
  const adapter = createAdapter(host);
  const { notes } = await adapter.load();
  const first = notes.find(note => note.path === a.path)!;
  const second = notes.find(note => note.path === b.path)!;
  assert.equal(first.bytes, new TextEncoder().encode(a.text).length);
  assert.notEqual(first.bytes, a.text.length);
  assert.equal(first.title, 'Titolo esatto');
  assert.equal(first.area, 'Studio');
  assert.deepEqual(first.links, [second.id]);
  assert.deepEqual(second.parents, [first.id]);
  assert.deepEqual(first.unresolved, ['Mancante']);
  assert.ok(notes.find(note => note.path === image.path)?.isAttachment);
  assert.equal(host.reads(), 0, 'Initial index uses stat and metadata, not file bodies');
  assert.equal(notes.length, 3, 'Unresolved links are not synthesized as files');
  adapter.dispose();
});

test('rename persists exact identity, new file appears and deletion removes it', async () => {
  const file = new TFile('Old.md', '# Test');
  const host = createHost([file]);
  const adapter = createAdapter(host);
  let { notes } = await adapter.load();
  const originalId = notes[0].id;
  adapter.subscribe(updated => { notes = updated.notes; });
  host.store.delete('Old.md');
  file.path = 'Renamed.md';
  host.store.set(file.path, file);
  host.vault.trigger('rename', file, 'Old.md');
  await settle();
  assert.equal(notes[0].id, originalId);
  assert.equal(notes[0].path, 'Renamed.md');
  assert.equal(host.savedSnapshots.at(-1).identities['Renamed.md'], originalId);
  assert.equal(host.savedSnapshots.at(-1).identities['Old.md'], undefined);
  await adapter.openNote(originalId);
  assert.deepEqual(host.opened, ['Renamed.md']);
  const added = new TFile('New.md', 'A new file');
  host.store.set(added.path, added);
  host.vault.trigger('create', added);
  await settle();
  assert.equal(notes.length, 2);
  const addedId = notes.find(note => note.path === 'New.md')!.id;
  host.store.delete('New.md');
  host.vault.trigger('delete', added);
  await settle();
  assert.equal(notes.length, 1);
  await assert.rejects(() => adapter.openNote(addedId), /non è più disponibile/);
  assert.equal(file.text, '# Test');
  adapter.dispose();
});

test('content search reuses cache, invalidates a changed file and leaves Markdown untouched', async () => {
  const a = new TFile('A.md', 'La luna è vicina.');
  const b = new TFile('B.md', 'Una stella.');
  const host = createHost([a, b]);
  const adapter = createAdapter(host);
  const { notes } = await adapter.load();
  const id = notes.find(note => note.path === a.path)!.id;
  assert.deepEqual(await adapter.searchContent('luna'), [id]);
  const reads = host.reads();
  assert.deepEqual(await adapter.searchContent('luna'), [id]);
  assert.equal(host.reads(), reads);
  assert.equal(await adapter.readNote(id), a.text);
  a.text = 'Il mare.';
  a.stat.mtime++;
  a.stat.size = new TextEncoder().encode(a.text).length;
  host.vault.trigger('modify', a);
  await settle();
  assert.deepEqual(await adapter.searchContent('luna'), []);
  assert.equal(host.reads(), reads + 1);
  assert.equal(a.text, 'Il mare.');
  assert.equal(b.text, 'Una stella.');
  adapter.dispose();
});

test('closing and reopening does not multiply metadata listeners or Markdown components', async () => {
  const host = createHost([new TFile('A.md', 'Test')]);
  for (let i = 0; i < 3; i++) {
    const adapter = createAdapter(host);
    await adapter.load();
    assert.equal(host.vault.count() + host.cache.count(), 7);
    const container = { textContent: '', classList: { add() {} } } as unknown as HTMLElement;
    const cleanup = await adapter.renderMarkdown('Test', container, 'A.md');
    assert.equal(Component.active, 1);
    cleanup();
    adapter.dispose();
    assert.equal(host.vault.count() + host.cache.count(), 0);
    assert.equal(Component.active, 0);
  }
});

test('metadata ID duplicates reconcile existing explicit references without inventing hierarchy', async () => {
  const source = new TFile('Source.md', 'Source');
  const target = new TFile('Target.md', 'Target');
  const host = createHost([source, target], { 'Source.md': { parent: 'target-id', collegamenti: ['target-id'] }, 'Target.md': { id: 'target-id' } });
  const adapter = createAdapter(host);
  let { notes } = await adapter.load();
  adapter.subscribe(updated => { notes = updated.notes; });
  const targetId = notes.find(note => note.path === target.path)!.id;
  assert.deepEqual(notes.find(note => note.path === source.path)!.parents, [targetId]);
  const duplicate = new TFile('Duplicate.md', 'Duplicate');
  host.store.set(duplicate.path, duplicate);
  host.frontmatter.set(duplicate, { id: 'target-id' });
  host.vault.trigger('create', duplicate);
  await settle();
  assert.equal(new Set(notes.map(note => note.id)).size, 3);
  const changedSource = notes.find(note => note.path === source.path)!;
  assert.deepEqual(changedSource.parents, []);
  assert.deepEqual(changedSource.links, []);
  assert.ok(changedSource.unresolved.includes('target-id'));
  assert.equal(notes.find(note => note.path === target.path)!.id, targetId);
  host.store.delete(duplicate.path);
  host.vault.trigger('delete', duplicate);
  await settle();
  assert.deepEqual(notes.find(note => note.path === source.path)!.parents, [targetId]);
  adapter.dispose();
});

test('metadata update changes just its record and keeps unrelated record object stable', async () => {
  const a = new TFile('A.md', 'A');
  const b = new TFile('B.md', 'B');
  const host = createHost([a, b]);
  const adapter = createAdapter(host);
  let { notes } = await adapter.load();
  adapter.subscribe(updated => { notes = updated.notes; });
  const previousB = notes.find(note => note.path === b.path)!;
  host.frontmatter.set(a, { titolo: 'Titolo nuovo', aree: ['Nuova macroarea'], status: 'In corso', unknown: { anything: true } });
  host.cache.trigger('changed', a);
  await settle();
  assert.equal(notes.find(note => note.path === a.path)!.title, 'Titolo nuovo');
  assert.equal(notes.find(note => note.path === a.path)!.area, 'Nuova macroarea');
  assert.equal(notes.find(note => note.path === b.path), previousB);
  assert.equal(host.reads(), 0);
  adapter.dispose();
});

test('query extension scans only prior matches after the content cache has evicted them', async () => {
  const files = [new TFile('A.md', 'luna piena'.padEnd(32, '.')), new TFile('B.md', 'luce solare'.padEnd(32, '.')),
    ...Array.from({ length: 6 }, (_, index) => new TFile(`Other-${index}.md`, 'stelle lontane'.padEnd(32, '.')))];
  const host = createHost(files);
  const adapter = createAdapter(host);
  // Force the 256-byte corpus beyond the body cache without allocating 12 MiB in a unit test.
  Object.defineProperty(adapter, 'contentLimit', { value: 128 });
  const { notes } = await adapter.load();
  const aId = notes.find(note => note.path === 'A.md')!.id;
  const bId = notes.find(note => note.path === 'B.md')!.id;
  assert.deepEqual(await adapter.searchContent('lu'), [aId, bId]);
  const afterFullScan = host.reads();
  assert.equal(afterFullScan, files.length);
  const repeated = await adapter.searchContent(' LU ');
  assert.deepEqual(repeated, [aId, bId]);
  repeated.length = 0;
  assert.deepEqual(await adapter.searchContent('lu'), [aId, bId], 'Returned arrays cannot mutate the result cache');
  assert.equal(host.reads(), afterFullScan, 'Identical normalized query reuses completed results');
  assert.deepEqual(await adapter.searchContent('luna'), [aId]);
  assert.equal(host.reads(), afterFullScan + 2, 'Only the two earlier matches are read again; six nonmatches are skipped');
  adapter.dispose();
});

test('content changes invalidate narrowing so a previous nonmatch can become a result', async () => {
  const a = new TFile('A.md', 'luna piena');
  const b = new TFile('B.md', 'stella');
  const host = createHost([a, b]);
  const adapter = createAdapter(host);
  const { notes } = await adapter.load();
  const aId = notes.find(note => note.path === 'A.md')!.id;
  const bId = notes.find(note => note.path === 'B.md')!.id;
  assert.deepEqual(await adapter.searchContent('lu'), [aId]);
  b.text = 'luna nuova'; b.stat.mtime++; b.stat.size = new TextEncoder().encode(b.text).length;
  host.vault.trigger('modify', b);
  assert.deepEqual(await adapter.searchContent('luna'), [aId, bId]);
  adapter.dispose();
});

test('failed searches never cache partial matches for a later narrowing query', async () => {
  const a = new TFile('A.md', 'luna piena');
  const b = new TFile('B.md', 'luna nuova');
  const host = createHost([a, b]);
  const read = host.vault.cachedRead;
  let fails = true;
  host.vault.cachedRead = async file => { if (file === b && fails) throw new Error('Temporary read failure'); return read(file); };
  const adapter = createAdapter(host);
  const { notes } = await adapter.load();
  await assert.rejects(() => adapter.searchContent('lu'), /Ricerca incompleta/);
  fails = false;
  assert.deepEqual(await adapter.searchContent('luna'), notes.map(note => note.id));
  adapter.dispose();
});

test('newly indexed files invalidate a search completed before the batched create update', async () => {
  const first = new TFile('A.md', 'luna piena');
  const host = createHost([first]);
  const adapter = createAdapter(host);
  await adapter.load();
  await adapter.searchContent('lu');
  const added = new TFile('B.md', 'luna nuova');
  host.store.set(added.path, added);
  host.vault.trigger('create', added);
  await adapter.searchContent('lu');
  await settle();
  assert.equal((await adapter.searchContent('luna')).length, 2);
  adapter.dispose();
});

test('R2 indexes empty folders and physical containment separately from semantic metadata', async () => {
  const page = new TFile('Area/Project/Page.md', '## Page');
  const rootPage = new TFile('Home.md', 'Root page');
  const host = createHost([page, rootPage], { [page.path]: { aree: ['Elsewhere'], parent: 'Home' } }, ['Area/Project/Empty', 'Other']);
  const adapter = createAdapter(host);
  const snapshot = await adapter.load();
  assert.deepEqual(snapshot.folders.map(folder => folder.path).sort(), ['Area', 'Area/Project', 'Area/Project/Empty', 'Other']);
  const area = snapshot.folders.find(folder => folder.path === 'Area')!;
  const project = snapshot.folders.find(folder => folder.path === 'Area/Project')!;
  assert.equal(area.parentId, null);
  assert.equal(project.parentId, area.id);
  assert.equal(snapshot.folders.find(folder => folder.path.endsWith('/Empty'))!.parentId, project.id);
  assert.equal(snapshot.notes.find(note => note.path === page.path)!.parentFolderId, project.id);
  assert.equal(snapshot.notes.find(note => note.path === page.path)!.area, 'Elsewhere');
  assert.equal(snapshot.notes.find(note => note.path === rootPage.path)!.parentFolderId, null);
  assert.equal(host.reads(), 0);
  adapter.dispose();
});

test('R2 empty folder create, rename and delete emit snapshots with no file events', async () => {
  const host = createHost([]);
  const adapter = createAdapter(host);
  let snapshot = await adapter.load();
  let notifications = 0;
  adapter.subscribe(updated => { snapshot = updated; notifications++; });
  host.addFolder('Empty');
  await settle();
  assert.equal(snapshot.notes.length, 0);
  assert.equal(snapshot.folders.length, 1);
  const id = snapshot.folders[0].id;
  host.renameFolder('Empty', 'Renamed');
  await settle();
  assert.equal(snapshot.folders[0].path, 'Renamed');
  assert.equal(snapshot.folders[0].id, id);
  host.deleteFolder('Renamed');
  await settle();
  assert.equal(snapshot.folders.length, 0);
  assert.equal(notifications, 3);
  assert.deepEqual(host.savedSnapshots.at(-1).folderIdentities, {});
  adapter.dispose();
});

test('R2 subtree rename and move preserve folder and file identities across reopening', async () => {
  const page = new TFile('Area/Project/Inner/Page.md', 'Stable content');
  const other = new TFile('Other/Keep.md', 'Other content');
  const host = createHost([page, other], {}, ['Area/Project/Empty']);
  const adapter = createAdapter(host);
  let snapshot = await adapter.load();
  adapter.subscribe(updated => { snapshot = updated; });
  const oldFolders = new Map(snapshot.folders.map(folder => [folder.path, folder.id]));
  const pageId = snapshot.notes.find(note => note.path === page.path)!.id;
  const otherRecord = snapshot.notes.find(note => note.path === other.path)!;
  host.renameFolder('Area', 'Renamed');
  await settle();
  assert.equal(snapshot.folders.find(folder => folder.path === 'Renamed/Project/Inner')!.id, oldFolders.get('Area/Project/Inner'));
  assert.equal(snapshot.notes.find(note => note.id === pageId)!.path, 'Renamed/Project/Inner/Page.md');
  host.renameFolder('Renamed/Project', 'Other/Project');
  await settle();
  const project = snapshot.folders.find(folder => folder.path === 'Other/Project')!;
  assert.equal(project.id, oldFolders.get('Area/Project'));
  assert.equal(project.parentId, oldFolders.get('Other'));
  assert.equal(snapshot.folders.find(folder => folder.path === 'Other/Project/Empty')!.id, oldFolders.get('Area/Project/Empty'));
  assert.equal(snapshot.notes.find(note => note.id === pageId)!.parentFolderId, oldFolders.get('Area/Project/Inner'));
  assert.equal(snapshot.notes.find(note => note.id === otherRecord.id), otherRecord);
  await adapter.openNote(pageId);
  assert.deepEqual(host.opened, ['Other/Project/Inner/Page.md']);
  assert.equal(page.text, 'Stable content');
  adapter.dispose();
  const reopened = createAdapter(host);
  const loaded = await reopened.load();
  assert.equal(loaded.folders.find(folder => folder.path === 'Other/Project')!.id, project.id);
  assert.equal(loaded.notes.find(note => note.path === page.path)!.id, pageId);
  assert.equal(host.reads(), 0);
  reopened.dispose();
});

test('R2 deleting a folder removes its subtree while retaining unrelated folders and notes', async () => {
  const removed = new TFile('Area/Project/Deep/Page.md', 'Removed');
  const keep = new TFile('Other/Keep.md', 'Keep');
  const host = createHost([removed, keep], {}, ['Area/Project/Empty', 'Other/Empty']);
  host.cache.resolvedLinks[keep.path] = { [removed.path]: 1 };
  const adapter = createAdapter(host);
  let snapshot = await adapter.load();
  adapter.subscribe(updated => { snapshot = updated; });
  const removedId = snapshot.notes.find(note => note.path === removed.path)!.id;
  host.deleteFolder('Area/Project');
  await settle();
  assert.ok(snapshot.folders.some(folder => folder.path === 'Area'));
  assert.ok(snapshot.folders.some(folder => folder.path === 'Other/Empty'));
  assert.ok(snapshot.folders.every(folder => !folder.path.startsWith('Area/Project')));
  assert.equal(snapshot.notes.length, 1);
  assert.deepEqual(snapshot.notes[0].links, []);
  await assert.rejects(() => adapter.openNote(removedId), /non è più disponibile/);
  adapter.dispose();
});

test('R2 adapter-owned folder identities survive a settings save from a stale UI copy', async () => {
  const host = createHost([new TFile('Area/Page.md', 'Page')]);
  const adapter = createAdapter(host);
  const initial = await adapter.load();
  const stale = JSON.parse(JSON.stringify(host.savedSnapshots.at(-1)));
  host.addFolder('New/Empty');
  await settle();
  const latest = host.savedSnapshots.at(-1).folderIdentities['New/Empty'];
  await adapter.saveSettings({ ...stale, folderIdentities: {} });
  assert.equal(host.savedSnapshots.at(-1).folderIdentities['New/Empty'], latest);
  assert.equal(host.savedSnapshots.at(-1).folderIdentities.Area, initial.folders.find(folder => folder.path === 'Area')!.id);
  adapter.dispose();
});

test('R2 corrupt folder identities are repaired without colliding with file identities', async () => {
  const host = createHost([new TFile('A/Page.md', 'Page')], {}, ['B', 'C']);
  host.setSaved({ identities: { 'A/Page.md': 'same-id' }, folderIdentities: { A: 'same-id', B: 'folder:existing', C: 'folder:existing' } });
  const adapter = createAdapter(host);
  const snapshot = await adapter.load();
  const allIds = [...snapshot.notes.map(note => note.id), ...snapshot.folders.map(folder => folder.id)];
  assert.equal(new Set(allIds).size, allIds.length);
  assert.equal(snapshot.notes[0].id, 'same-id');
  assert.equal(snapshot.folders.find(folder => folder.path === 'B')!.id, 'folder:existing');
  assert.notEqual(snapshot.folders.find(folder => folder.path === 'C')!.id, 'folder:existing');
  adapter.dispose();
});

test('R2 preserves exact case, accents and same-name folders in different parents', async () => {
  const host = createHost([new TFile('Creatività/Note/A.md', 'A'), new TFile('Studio/Note/B.md', 'B'), new TFile('studio/Note/C.md', 'C')]);
  const adapter = createAdapter(host);
  const snapshot = await adapter.load();
  const copies = snapshot.folders.filter(folder => folder.name === 'Note');
  assert.equal(copies.length, 3);
  assert.equal(new Set(copies.map(folder => folder.id)).size, 3);
  assert.ok(snapshot.folders.some(folder => folder.path === 'Creatività'));
  assert.ok(snapshot.folders.some(folder => folder.path === 'Studio'));
  assert.ok(snapshot.folders.some(folder => folder.path === 'studio'));
  adapter.dispose();
});

test('Cluster uses the Markdown index and never loads attachment records on refresh', async () => {
  const page = new TFile('Area/Page.md','Page');
  const image = new TFile('Area/Image.png','image');
  const host = createHost([page,image]);
  host.vault.getFiles = () => { throw new Error('Cluster must not enumerate all file types'); };
  const adapter = new ObsidianAdapter(host.app as unknown as App,host.plugin as unknown as Plugin,true);
  try {
    let snapshot = await adapter.load();
    adapter.subscribe(next => {snapshot=next;});
    host.vault.trigger('modify',image);
    host.vault.trigger('modify',page);
    await settle();
    assert.deepEqual(snapshot.notes.map(n=>n.path),[page.path]);
    assert.equal(host.reads(),0);
    assert.equal(host.savedSnapshots.length,0);
  } finally {adapter.dispose();}
});

test('Reuse the folder index for content search and update only changed metadata', async()=>{
  const first=new TFile('Area/First.md','A comet');
  const second=new TFile('Area/Sub/Second.md','The moon');
  const image=new TFile('Area/Photo.jpg','A comet');
  const host=createHost([first,second,image],{},['Empty']);
  const root=host.vault.getRoot, cache=host.cache.getFileCache;
  let traversals=0,secondReads=0;
  host.vault.getRoot=()=>{traversals++;return root()};
  host.cache.getFileCache=file=>{if(file===second)secondReads++;return cache(file)};
  host.vault.getMarkdownFiles=host.vault.getFiles=()=>{throw new Error('Unnecessary second vault listing')};
  const adapter=createAdapter(host);
  try{
    let snapshot=await adapter.load();
    adapter.subscribe(next=>{snapshot=next});
    assert.equal(traversals,1);
    assert(snapshot.folders.some(f=>f.path==='Empty'));
    assert.equal(snapshot.notes.length,3);
    assert.equal(host.reads(),0);
    const original=snapshot.notes.find(n=>n.path===first.path)!;
    assert.deepEqual(await adapter.searchContent('comet'),[original.id]);
    assert.equal(host.reads(),2);
    secondReads=0;
    first.text='Now a planet';first.stat.mtime++;host.vault.trigger('modify',first);
    await settle();
    assert.equal(secondReads,0);
    assert.deepEqual(await adapter.searchContent('planet'),[original.id]);
    const added=new TFile('Area/New.md','planet');
    host.store.set(added.path,added);host.vault.trigger('create',added);
    await settle();
    assert.equal((await adapter.searchContent('planet')).length,2);
    host.store.delete(added.path);host.vault.trigger('delete',added);
    await settle();
    assert.deepEqual(await adapter.searchContent('planet'),[original.id]);
    assert.equal(traversals,1);
  }finally{adapter.dispose()}
});
