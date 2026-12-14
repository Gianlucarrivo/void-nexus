/** Test double for the public Obsidian APIs used by the adapter. Never bundled in the plugin. */
// Provide browser timers to the adapter when the test runner is Node.
if(typeof window==='undefined')Object.defineProperty(globalThis,'window',{value:globalThis,configurable:true});
export class Events {
  private listeners = new Map<string, Set<(...args: any[]) => void>>();
  on(name: string, callback: (...args: any[]) => void): { name: string; callback: (...args: any[]) => void } {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name)!.add(callback);
    return { name, callback };
  }
  offref(ref: { name: string; callback: (...args: any[]) => void }): void { this.listeners.get(ref.name)?.delete(ref.callback); }
  trigger(name: string, ...args: any[]): void { for (const callback of this.listeners.get(name) ?? []) callback(...args); }
  count(): number { return [...this.listeners.values()].reduce((sum, listeners) => sum + listeners.size, 0); }
}
export class TFile {
  stat: { size: number; mtime: number; ctime: number };
  constructor(public path: string, public text = '') { this.stat = { size: new TextEncoder().encode(text).length, mtime: 1, ctime: 1 }; }
  get name(): string { return this.path.split('/').pop()!; }
  get basename(): string { return this.name.replace(/\.[^.]+$/, ''); }
  get extension(): string { return this.path.split('.').pop()!; }
}
export class TFolder {
  children: Array<TFile | TFolder> = [];
  constructor(public path: string) {}
  get name(): string { return this.path.split('/').pop()!; }
}
export class Component {
  static active = 0;
  private loaded = false;
  load(): void { if (!this.loaded) { Component.active++; this.loaded = true; } }
  unload(): void { if (this.loaded) { Component.active--; this.loaded = false; } }
}
export class Notice {
  static messages: string[] = [];
  constructor(message: string) { Notice.messages.push(message); }
}
export class MarkdownRenderer {
  static async render(_app: unknown, source: string, el: { textContent: string }, _path: string, _component: Component): Promise<void> { el.textContent = source; }
}
export class App {}
export class Plugin {}

const parent = (path: string): string => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';

export function createHost(files: TFile[], metadata: Record<string, Record<string, unknown>> = {}, emptyFolders: string[] = []) {
  let contentReads = 0;
  let saved: unknown = null;
  const savedSnapshots: any[] = [];
  const opened: string[] = [];
  const store = new Map(files.map(file => [file.path, file]));
  const folders = new Map<string, TFolder>();
  const root = new TFolder('');
  const frontmatter = new Map(files.map(file => [file, metadata[file.path] ?? {}]));
  function ensureFolder(path: string): TFolder {
    if (!path) return root;
    if (!folders.has(path)) { ensureFolder(parent(path)); folders.set(path, new TFolder(path)); }
    return folders.get(path)!;
  }
  for (const path of emptyFolders) ensureFolder(path);
  function syncTree(): TFolder {
    for (const file of store.values()) ensureFolder(parent(file.path));
    root.children = [];
    for (const folder of folders.values()) folder.children = [];
    for (const folder of folders.values()) (folders.get(parent(folder.path)) ?? root).children.push(folder);
    for (const file of store.values()) (folders.get(parent(file.path)) ?? root).children.push(file);
    return root;
  }
  const vault = Object.assign(new Events(), {
    getName: () => 'Vault di prova',
    getRoot: () => syncTree(),
    getFiles: () => [...store.values()],
    getMarkdownFiles: () => [...store.values()].filter(file => file.extension === 'md'),
    getAbstractFileByPath: (path: string) => store.get(path) ?? folders.get(path) ?? (path === '' || path === '/' ? root : null),
    cachedRead: async (file: TFile) => { contentReads++; return file.text; },
    modify: () => { throw new Error('Forbidden Markdown write'); },
    create: () => { throw new Error('Forbidden Markdown write'); },
    delete: () => { throw new Error('Forbidden Markdown write'); },
  });
  const cache = Object.assign(new Events(), {
    resolvedLinks: {} as Record<string, Record<string, number>>,
    unresolvedLinks: {} as Record<string, Record<string, number>>,
    getFileCache: (file: TFile) => ({ frontmatter: frontmatter.get(file) ?? {}, tags: [] }),
    getFirstLinkpathDest: (path: string) => store.get(path) ?? store.get(`${path}.md`) ?? [...store.values()].find(file => file.basename === path) ?? null,
  });
  function addFolder(path: string): TFolder { const folder = ensureFolder(path); syncTree(); vault.trigger('create', folder); return folder; }
  function renameFolder(oldPath: string, newPath: string): TFolder {
    const folder = folders.get(oldPath);
    if (!folder) throw new Error('Folder does not exist');
    if (folders.has(newPath) || newPath.startsWith(`${oldPath}/`)) throw new Error('Invalid folder destination');
    ensureFolder(parent(newPath));
    for (const [path, entry] of [...folders]) if (path === oldPath || path.startsWith(`${oldPath}/`)) {
      folders.delete(path); entry.path = newPath + path.slice(oldPath.length); folders.set(entry.path, entry);
    }
    for (const [path, file] of [...store]) if (path.startsWith(`${oldPath}/`)) {
      store.delete(path); file.path = newPath + path.slice(oldPath.length); store.set(file.path, file);
    }
    syncTree(); vault.trigger('rename', folder, oldPath); return folder;
  }
  function deleteFolder(path: string): void {
    const folder = folders.get(path);
    if (!folder) return;
    for (const key of [...folders.keys()]) if (key === path || key.startsWith(`${path}/`)) folders.delete(key);
    for (const key of [...store.keys()]) if (key.startsWith(`${path}/`)) store.delete(key);
    syncTree(); vault.trigger('delete', folder);
  }
  const preferences=new Map<string,unknown>();
  const app = {
    loadLocalStorage:(key:string)=>preferences.get(key)??null,
    saveLocalStorage:(key:string,data:unknown)=>preferences.set(key,structuredClone(data)),
    vault, metadataCache: cache, workspace: { getLeaf: () => ({ openFile: async (file: TFile) => { opened.push(file.path); } }) } };
  const plugin = { loadData: async () => saved, saveData: async (data: unknown) => { saved = JSON.parse(JSON.stringify(data)); savedSnapshots.push(saved); } };
  return { app, plugin, vault, cache, store, folders, frontmatter, opened, savedSnapshots, addFolder, renameFolder, deleteFolder,
    setSaved: (value: unknown) => { saved = value; }, reads: () => contentReads };
}
