import {tr} from '../i18n';
import { App, Component, MarkdownRenderer, Notice, Plugin, TFile, TFolder, type EventRef, type Events, type TAbstractFile } from 'obsidian';
import type { Adapter, FolderRecord, NexusSettings, NoteRecord, VaultSnapshot } from '../types';
import { assignIdentities, explicitLinks, explicitParents, firstText, linkTarget, listValue, metadataAreas, reliableMetadataId, renameIdentities } from './metadata';

const yieldToUi = () => new Promise<void>(resolve => window.setTimeout(resolve, 0));
const makeId = (): string => `nexus:${window.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;
const makeFolderId = (): string => `folder:${window.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;
const parentPath = (path: string): string => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';

/** Local, read-only view over Vault/MetadataCache. Only Plugin.saveData writes. */
export class ObsidianAdapter implements Adapter {
  readonly mode = 'obsidian' as const;
  readonly name: string;
  private settings: Partial<NexusSettings> = {};
  private settingsReady?: Promise<void>;
  private identities: Record<string, string> = Object.create(null) as Record<string,string>;
  private folderIdentities: Record<string, string> = Object.create(null) as Record<string,string>;
  private folders = new Map<string, FolderRecord>();
  private records = new Map<string, NoteRecord>();
  private fileById = new Map<string, string>();
  private metadataIds = new Map<string, string>();
  private explicitReferences = new Map<string, string[]>();
  private listeners = new Set<(snapshot: VaultSnapshot) => void>();
  private subscriptions: [Events, EventRef][] = [];
  private markdownComponents = new Set<Component>();
  private dirty = new Set<string>();
  private timer?: number;
  private loaded = false;
  private disposed = false;
  private flushing = false;
  private content = new Map<string, { mtime: number; bytes: number; text: string }>();
  private contentBytes = 0;
  private readonly contentLimit = 12 * 1024 * 1024;
  private saveQueue: Promise<void> = Promise.resolve();
  private saveError: Error | null = null;
  private identitiesDirty = false;
  private structureDirty = false;
  private searchGeneration = 0;
  private contentGeneration = 0;
  private previousSearch?: { query: string; paths: string[]; ids: string[]; contentGeneration: number };

  constructor(private readonly app: App, private readonly plugin: Plugin, private readonly readOnly = false) {
    this.name = app.vault.getName();
    const vault = app.vault;
    const metadata = app.metadataCache;
    this.subscriptions.push(
      [vault, vault.on('create', file => this.onFile(file))],
      [vault, vault.on('modify', file => this.onFile(file))],
      [vault, vault.on('delete', file => this.onDelete(file))],
      [vault, vault.on('rename', (file, previous) => this.onRename(file, previous))],
      [metadata, metadata.on('changed', file => this.onFile(file))],
      [metadata, metadata.on('resolve', file => this.queue(file.path))],
      [metadata, metadata.on('resolved', () => this.schedule())],
    );
  }

  private async ensureSettings(): Promise<void> {
    if (!this.settingsReady) this.settingsReady = (async () => {
      const saved: unknown = await this.plugin.loadData();
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
        this.settings = saved;
        const values = this.settings.identities;
        if (values && typeof values === 'object') {
          for (const [path, id] of Object.entries(values)) {
            if (typeof id === 'string' && id.length > 0) this.identities[path] = id;
          }
        }
        const folderValues = this.settings.folderIdentities;
        if (folderValues && typeof folderValues === 'object') {
          for (const [path, id] of Object.entries(folderValues)) {
            if (path && typeof id === 'string' && id.length > 0) this.folderIdentities[path] = id;
          }
        }
      }
    })();
    await this.settingsReady;
  }

  async loadSettings(): Promise<Partial<NexusSettings> | null> {
    await this.ensureSettings();
    return { ...this.settings, identities: { ...this.identities }, folderIdentities: { ...this.folderIdentities } };
  }

  async saveSettings(settings: NexusSettings): Promise<void> {
    await this.ensureSettings();
    this.settings = { ...settings, identities: { ...this.identities }, folderIdentities: { ...this.folderIdentities } };
    await this.persist();
  }

  private persist(): Promise<void> {
    if(this.readOnly)return Promise.resolve();
    const snapshot = structuredClone({ ...this.settings, identities: this.identities, folderIdentities: this.folderIdentities });
    this.saveQueue = this.saveQueue.catch(() => undefined).then(async () => {
      await this.plugin.saveData(snapshot);
      this.saveError = null;
    });
    return this.saveQueue;
  }

  // One pass over the public folder tree supplies both empty folders and map entries.
  // Keep the index in this view only. File bodies are not part of this index.
  private readonly index = new Map<string,{path:string;file:TFile;metadataId:unknown}>();

  private accepts(file:TAbstractFile | null):file is TFile {
    return file instanceof TFile && (!this.readOnly || file.extension.toLowerCase()==='md');
  }

  private indexEntry(file:TFile) {
    const metadataId:unknown=file.extension.toLowerCase()==='md'
      ? this.app.metadataCache.getFileCache(file)?.frontmatter?.id : null;
    return {path:file.path,file,metadataId};
  }

  private readTree():TFolder[] {
    const folders:TFolder[]=[];
    const pending=[this.app.vault.getRoot()];
    this.index.clear();
    while(pending.length){
      const directory=pending.pop()!;
      for(const entry of directory.children){
        if(entry instanceof TFolder){
          folders.push(entry);
          pending.push(entry);
        } else if(this.accepts(entry))this.index.set(entry.path,this.indexEntry(entry));
      }
    }
    return folders;
  }

  private updateEntries(paths:Set<string>):boolean {
    let changed=false;
    for(const path of paths){
      const file=this.app.vault.getAbstractFileByPath(path);
      if(!this.accepts(file)){
        if(this.index.delete(path))changed=true;
        continue;
      }
      const previous=this.index.get(path);
      const next=this.indexEntry(file);
      if(!previous||previous.metadataId!==next.metadataId)changed=true;
      this.index.set(path,next);
    }
    return changed;
  }

  async load(): Promise<VaultSnapshot> {
    await this.ensureSettings();
    if (this.disposed) return { notes: [], folders: [] };
    this.invalidateSearchResults();
    const folders = this.readTree();
    const files = Array.from(this.index.values(), entry=>entry.file);
    this.refreshIdentities();
    this.refreshFolders(folders);
    this.records.clear();
    for (let i = 0; i < files.length; i++) {
      if (this.disposed) return { notes: [], folders: [] };
      this.records.set(files[i].path, this.record(files[i]));
      if (i > 0 && i % 200 === 0) await yieldToUi();
    }
    this.loaded = true;
    await this.persist();
    this.schedule();
    return this.snapshot();
  }

  private refreshFolders(entries:TFolder[]): boolean {
    const before = JSON.stringify(this.folderIdentities);
    const noteIds = new Set(Object.values(this.identities));
    const saved: Record<string, string> = Object.create(null) as Record<string,string>;
    for (const [path, id] of Object.entries(this.folderIdentities)) if (!noteIds.has(id)) saved[path] = id;
    this.folderIdentities = assignIdentities(entries.map(folder => ({ path: folder.path, metadataId: null })), saved, makeFolderId);
    const next = new Map<string, FolderRecord>();
    for (const folder of entries.sort((a, b) => a.path.localeCompare(b.path, 'it'))) {
      const record: FolderRecord = { id: this.folderIdentities[folder.path], path: folder.path,
        name: folder.name, parentId: this.folderIdentities[parentPath(folder.path)] ?? null };
      const old = this.folders.get(folder.path);
      next.set(folder.path, old && old.id === record.id && old.name === record.name && old.parentId === record.parentId ? old : record);
    }
    this.folders = next;
    return before !== JSON.stringify(this.folderIdentities);
  }

  private refreshIdentities(): Set<string> {
    const previousMetadataIds = new Map(this.metadataIds);
    const candidates = [...this.index.values()];
    this.identities = assignIdentities(candidates, this.identities, makeId);
    this.fileById.clear();
    this.metadataIds.clear();
    const duplicates = new Set<string>();
    for (const file of candidates) {
      this.fileById.set(this.identities[file.path], file.path);
      const raw = reliableMetadataId(file.metadataId);
      if (!raw) continue;
      if (this.metadataIds.has(raw)) duplicates.add(raw);
      else this.metadataIds.set(raw, this.identities[file.path]);
    }
    for (const id of duplicates) this.metadataIds.delete(id);
    const changed = new Set<string>();
    for (const [id, value] of previousMetadataIds) if (this.metadataIds.get(id) !== value) changed.add(id);
    for (const [id, value] of this.metadataIds) if (previousMetadataIds.get(id) !== value) changed.add(id);
    return changed;
  }

  private record(file: TFile): NoteRecord {
    const isAttachment = file.extension.toLowerCase() !== 'md';
    const cache = isAttachment ? null : this.app.metadataCache.getFileCache(file);
    const fm: Record<string, unknown> = cache?.frontmatter ?? {};
    const areas = metadataAreas(fm);
    const explicitType = firstText(fm.tipo, fm.type);
    const links = Object.keys(this.app.metadataCache.resolvedLinks[file.path] ?? {})
      .map(path => this.identities[path]).filter((id): id is string => !!id);
    // Include metadata hierarchy only when the target exists. No fabricated file nodes.
    const parents: string[] = [];
    this.explicitReferences.set(file.path, [...explicitLinks(fm), ...explicitParents(fm)]);
    const unresolved = new Set(Object.keys(this.app.metadataCache.unresolvedLinks[file.path] ?? {}));
    for (const ref of explicitLinks(fm)) {
      const directId = this.metadataIds.get(ref) ?? (this.fileById.has(ref) ? ref : null);
      const target = directId ? null : this.app.metadataCache.getFirstLinkpathDest(linkTarget(ref), file.path);
      const id = directId ?? (target ? this.identities[target.path] : null);
      if (id) links.push(id);
      else unresolved.add(ref);
    }
    for (const ref of explicitParents(fm)) {
      const directId = this.metadataIds.get(ref) ?? (this.fileById.has(ref) ? ref : null);
      const target = directId ? null : this.app.metadataCache.getFirstLinkpathDest(linkTarget(ref), file.path);
      const id = directId ?? (target ? this.identities[target.path] : null);
      if (id && id !== this.identities[file.path]) parents.push(id);
      else if (!id) unresolved.add(ref);
    }
    const tags = [...new Set([
      ...listValue(fm.tags ?? fm.tag).flatMap(tag => tag.split(/[ ,]+/)),
      ...(cache?.tags ?? []).map(tag => tag.tag),
    ].map(tag => tag.replace(/^#/, '')).filter(Boolean))];
    return {
      id: this.identities[file.path], path: file.path,
      title: firstText(fm.title, fm.titolo, fm.nome, fm.name, file.basename),
      bytes: Math.max(0, file.stat.size), mtime: file.stat.mtime,
      area: areas[0] ?? tr('Da classificare'), areas: areas.length ? areas : [tr('Da classificare')],
      // The original defaults are also saved filter keys. Translate only their labels.
      type: explicitType || (isAttachment ? 'Allegato' : 'Nota'),
      typeLabel: explicitType ? undefined : isAttachment ? tr('Allegato') : tr('Nota'),
      tags, aliases: listValue(fm.aliases ?? fm.alias),
      summary: firstText(fm.sintesi, fm.descrizione, fm.summary, fm.description),
      status: firstText(fm.stato, fm.status) || undefined,
      links: [...new Set(links)], parents: [...new Set(parents)], unresolved: [...unresolved],
      isAttachment, extension: file.extension.toLowerCase(),
      parentFolderId: this.folderIdentities[parentPath(file.path)] ?? null,
    };
  }

  private onFile(file: TAbstractFile): void {
    if (file instanceof TFile) {
      if(!this.accepts(file))return;
      this.invalidateSearchResults();
      this.invalidateContent(file.path);
      this.queue(file.path);
      if (parentPath(file.path) && !this.folderIdentities[parentPath(file.path)]) this.structureDirty = true;
    } else if (file instanceof TFolder) {
      this.structureDirty = true;
      this.schedule();
    }
  }

  private queue(path: string): void {
    if (this.disposed) return;
    this.dirty.add(path);
    this.schedule();
  }

  private schedule(): void {
    if (!this.loaded || this.disposed || (!this.dirty.size && !this.structureDirty)) return;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => { void this.flush().catch(error => {
      if (!this.saveError) new Notice(tr('VOID Nexus: preferenze o identità non salvate. Riapri la vista e riprova.'));
      this.saveError = error instanceof Error ? error : new Error(String(error));
      console.error(tr('VOID Nexus: aggiornamento locale non riuscito'), error);
    }); }, 140);
  }

  private async flush(): Promise<void> {
    if (this.disposed || this.flushing) return;
    this.flushing = true;
    try {
      const pendingPaths = new Set(this.dirty);
      this.dirty.clear();
      const updateStructure = this.structureDirty;
      this.structureDirty = false;
      // Revisit the tree only for structural changes. A normal edit touches just its own entry.
      const folders = updateStructure ? this.readTree() : undefined;
      const reconcile = updateStructure || this.updateEntries(pendingPaths);
      const previousIdentities = reconcile ? JSON.stringify(this.identities) : '';
      const changedMetadataIds = reconcile ? this.refreshIdentities() : new Set<string>();
      const identitiesChanged = reconcile && previousIdentities !== JSON.stringify(this.identities);
      const foldersChanged = folders ? this.refreshFolders(folders) : false;
      if (updateStructure) {
        for(const path of this.index.keys())if(!this.records.has(path))pendingPaths.add(path);
        for(const path of this.records.keys())if(!this.index.has(path))pendingPaths.add(path);
        for (const record of this.records.values()) {
          if (record.parentFolderId !== (this.folderIdentities[parentPath(record.path)] ?? null)) pendingPaths.add(record.path);
        }
      }
      if (identitiesChanged) this.invalidateSearchResults();
      // UUID/string frontmatter references are outside Obsidian's wikilink cache.
      // Reconcile just their owners if an ID becomes duplicate, missing or newly resolvable.
      if (changedMetadataIds.size) {
        for (const [path, refs] of this.explicitReferences) {
          if (refs.some(ref => changedMetadataIds.has(ref))) pendingPaths.add(path);
        }
      }
      const paths = [...pendingPaths];
      for (let i = 0; i < paths.length; i++) {
        const file = this.index.get(paths[i])?.file;
        if (file && file.path===paths[i]) this.records.set(file.path, this.record(file));
        else {
          this.records.delete(paths[i]);
          this.explicitReferences.delete(paths[i]);
        }
        if (i > 0 && i % 200 === 0) await yieldToUi();
      }
      if (this.disposed) return;
      const snapshot = this.snapshot();
      for (const listener of this.listeners) listener(snapshot);
      if (this.identitiesDirty || identitiesChanged || foldersChanged) {
        this.identitiesDirty = false;
        try { await this.persist(); } catch (error) { this.identitiesDirty = true; throw error; }
      }
    } finally {
      this.flushing = false;
      this.schedule();
    }
  }

  private onRename(file: TAbstractFile, oldPath: string): void {
    this.invalidateSearchResults();
    renameIdentities(this.identities, oldPath, file.path);
    renameIdentities(this.folderIdentities, oldPath, file.path);
    this.structureDirty = true;
    this.identitiesDirty = true;
    const affected: string[] = [];
    for (const [path, note] of this.records) {
      if (path === oldPath || path.startsWith(`${oldPath}/`)) {
        const newPath = file.path + path.slice(oldPath.length);
        this.records.delete(path);
        this.records.set(newPath, { ...note, path: newPath });
        this.fileById.set(note.id, newPath);
        this.explicitReferences.delete(path);
        this.invalidateContent(path);
        affected.push(newPath);
      }
    }
    if (!affected.length && file instanceof TFile) affected.push(file.path);
    for (const path of affected) this.queue(path);
    this.schedule();
    // Referential edges use IDs, so unaffected systems do not acquire a new identity.
  }

  private onDelete(file: TAbstractFile): void {
    this.invalidateSearchResults();
    const removed = new Set<string>();
    if (file instanceof TFolder) {
      for (const path of Object.keys(this.folderIdentities)) {
        if (path === file.path || path.startsWith(`${file.path}/`)) {
          delete this.folderIdentities[path]; this.folders.delete(path); this.identitiesDirty = true;
        }
      }
      this.structureDirty = true;
    }
    for (const [path, record] of this.records) {
      if (path === file.path || path.startsWith(`${file.path}/`)) {
        removed.add(record.id);
        this.records.delete(path);
        this.fileById.delete(record.id);
        this.explicitReferences.delete(path);
        delete this.identities[path];
        this.invalidateContent(path);
        this.dirty.add(path);
      }
    }
    for (const record of this.records.values()) {
      if (record.links.some(id => removed.has(id)) || record.parents.some(id => removed.has(id))) this.dirty.add(record.path);
    }
    if (removed.size) this.identitiesDirty = true;
    this.schedule();
  }

  private snapshot(): VaultSnapshot {
    return { notes: [...this.records.values()], folders: [...this.folders.values()] };
  }

  subscribe(listener: (snapshot: VaultSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private resolveFile(id: string): TFile {
    const path = this.fileById.get(id);
    const file = path ? this.app.vault.getAbstractFileByPath(path) : null;
    if (!(file instanceof TFile)) throw new Error(tr('Il file non è più disponibile. Torna all’elenco per aggiornare la selezione.'));
    return file;
  }

  async readNote(id: string): Promise<string> {
    const file = this.resolveFile(id);
    if (file.extension.toLowerCase() !== 'md') throw new Error(tr('Questo è un allegato. Usa Apri allegato per visualizzarlo in Obsidian.'));
    try {
      return await this.cachedContent(file);
    } catch (error) {
      throw new Error(tr("Non riesco a leggere “{0}”. Riapri la nota in Obsidian e riprova.", file.basename), { cause: error });
    }
  }

  async openNote(id: string): Promise<void> {
    const file = this.resolveFile(id);
    // New native tab preserves Nexus and its camera in the original leaf, also on mobile.
    await this.app.workspace.getLeaf('tab').openFile(file, { active: true });
  }

  async renderMarkdown(source: string, container: HTMLElement, path: string): Promise<() => void> {
    const component = new Component();
    this.markdownComponents.add(component);
    component.load();
    container.classList.add('markdown-rendered');
    try {
      await MarkdownRenderer.render(this.app, source, container, path, component);
      if (this.disposed) component.unload();
    } catch (error) {
      component.unload();
      this.markdownComponents.delete(component);
      throw error;
    }
    return () => {
      component.unload();
      this.markdownComponents.delete(component);
    };
  }

  private invalidateContent(path: string): void {
    const cached = this.content.get(path);
    if (cached) this.contentBytes -= cached.bytes;
    this.content.delete(path);
  }

  private invalidateSearchResults(): void {
    this.contentGeneration++;
    this.searchGeneration++;
    this.previousSearch = undefined;
  }

  private async cachedContent(file: TFile): Promise<string> {
    const cached = this.content.get(file.path);
    if (cached && cached.mtime === file.stat.mtime && cached.bytes === file.stat.size) return cached.text;
    this.invalidateContent(file.path);
    const text = await this.app.vault.cachedRead(file);
    if (file.stat.size <= this.contentLimit / 4) {
      while (this.contentBytes + file.stat.size > this.contentLimit && this.content.size) {
        const key = this.content.keys().next().value as string;
        this.invalidateContent(key);
      }
      this.content.set(file.path, { mtime: file.stat.mtime, bytes: file.stat.size, text });
      this.contentBytes += file.stat.size;
    }
    return text;
  }

  async searchContent(query: string): Promise<string[]> {
    const generation = ++this.searchGeneration;
    const contentGeneration = this.contentGeneration;
    const normalized = query.trim().toLocaleLowerCase('it');
    if (!normalized || this.disposed) return [];
    const previous = this.previousSearch?.contentGeneration === contentGeneration ? this.previousSearch : undefined;
    if (previous?.query === normalized) return [...previous.ids];
    const narrowsPrevious = !!previous && normalized.length > previous.query.length && normalized.includes(previous.query);
    // A longer substring can only match files that matched the earlier substring.
    // This small cache remains useful even when body-cache eviction would cause a full rescan.
    const files:TFile[]=[];
    for(const path of narrowsPrevious ? previous.paths : this.index.keys()){
      const file=this.index.get(path)?.file;
      if(file && file.path===path && this.records.has(path) && file.extension.toLowerCase()==='md')files.push(file);
    }
    const result: string[] = [];
    const matchingPaths: string[] = [];
    const failures: string[] = [];
    for (let i = 0; i < files.length; i++) {
      if (this.disposed || generation !== this.searchGeneration) return [];
      const file = files[i];
      try {
        const content = await this.cachedContent(file);
        if (content.toLocaleLowerCase('it').includes(normalized) && this.identities[file.path]) {
          result.push(this.identities[file.path]);
          matchingPaths.push(file.path);
        }
      } catch {
        failures.push(file.path);
      }
      if (i % 20 === 0) await yieldToUi();
    }
    if (this.disposed || generation !== this.searchGeneration || contentGeneration !== this.contentGeneration) return [];
    if (failures.length) throw new Error(tr("Ricerca incompleta: {0} file non leggibili. Riprova dopo la sincronizzazione.", failures.length));
    this.previousSearch = { query: normalized, paths: matchingPaths, ids: result.slice(), contentGeneration };
    return result;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.invalidateSearchResults();
    window.clearTimeout(this.timer);
    for (const [events, ref] of this.subscriptions) events.offref(ref);
    this.subscriptions = [];
    for (const component of this.markdownComponents) component.unload();
    this.markdownComponents.clear();
    this.listeners.clear();
    this.content.clear();
    this.records.clear();
    this.index.clear();
    this.folders.clear();
    this.fileById.clear();
    this.explicitReferences.clear();
    this.dirty.clear();
    this.contentBytes = 0;
  }
}
