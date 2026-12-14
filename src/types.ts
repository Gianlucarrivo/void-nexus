export type BodyClass = 'sun' | 'planet' | 'satellite' | 'attachment';
export type EntityKind = 'folder' | 'note' | 'attachment' | 'root';
export type ThemeName = 'void' | 'eclipse' | 'aurora' | 'paper';
export type Quality = 'auto' | 'high' | 'balanced' | 'economy';
export type Vec3 = [number, number, number];
export interface NoteRecord {
  id: string; path: string; title: string; bytes: number; mtime: number;
  area: string; areas: string[]; type: string; typeLabel?: string; tags: string[]; aliases: string[];
  summary: string; status?: string; links: string[]; parents: string[];
  unresolved: string[]; isAttachment: boolean; extension: string;
  parentFolderId?: string | null;
}
export interface FolderRecord { id: string; path: string; name: string; parentId: string | null; }
export interface VaultSnapshot { notes: NoteRecord[]; folders: FolderRecord[]; }
export interface Thresholds { planet: number; sun: number; mode: 'auto' | 'fallback' | 'manual'; corpusSize: number; }
/** parentId is the geometric centre, distinct from physical containment. */
export interface Orbit { parentId: string | null; radius: number; phase: number; inclination: number; speed: number; offsetY: number; reason: string; }
export interface CelestialNode extends NoteRecord {
  kind: EntityKind; parentFolderId: string | null; ringId: string | null;
  bodyClass: BodyClass; radius: number; orbit: Orbit; envelope: number; depth: number;
  directNotes: number; totalNotes: number; folderCount: number;
}
export interface RingPreference { color?: string; visible?: boolean; collapsed?: boolean; spacing?: number; speed?: number; }
export interface RootRing { id: string; folderId: string; name: string; radius: number; inclination: number; speed: number; order: number; }
export interface GraphEdge { source: string; target: string; type: 'link' | 'hierarchy'; }
export interface GraphModel {
  nodes: CelestialNode[]; edges: GraphEdge[]; byId: Map<string, CelestialNode>;
  /** Physical folder containment, never inferred from links or byte size. */
  children: Map<string, string[]>; thresholds: Thresholds;
  notes: NoteRecord[]; folders: FolderRecord[]; rings: RootRing[]; rootFolderIds: string[]; layoutVersion: 2;
}
export interface GraphOptions {
  thresholds: Thresholds; parentOverrides: Record<string, string>; bodyScale: number; systemSpacing: number;
  ringOrder?: string[]; ringPreferences?: Record<string, RingPreference>;
}
export interface Filters { areas: string[]; folder: string; tag: string; type: string; classes: BodyClass[]; minBytes: number; maxBytes: number | null; isolated: boolean; attachments: boolean; }
export interface Palette { background: string; surface: string; text: string; muted: string; accent: string; border: string; orbit: string; link: string; blackHole: string; disk: string; }
export interface Appearance {
  theme: ThemeName; followObsidian: boolean; paletteOverrides: Partial<Palette>; areaColors: Record<string, string>;
  glow: number; stars: number; dust: number; starBrightness: number; ringBrightness: number; tilt: number;
  bodyScale: number; systemSpacing: number; labels: 'auto' | 'all' | 'selection' | 'none';
  quality: Quality; reducedMotion: boolean; orbitSpeed: number; paused: boolean; localDepth: number; relationType: 'all' | 'outgoing' | 'incoming' | 'hierarchy';
}
export interface CameraState { position: Vec3; target: Vec3; }
export interface SavedView { selectedId: string | null; contextFolderId?: string | null; camera?: CameraState; filters: Filters; orbitTime?: number; }
export interface LayoutMemory {
  schema: 2; bodyScale: number; systemSpacing: number; thresholds: Thresholds; rings: RootRing[];
  nodes: Record<string, Pick<CelestialNode,'orbit'|'radius'|'envelope'|'bodyClass'>>;
}
export interface NexusSettings {
  schema: 2; appearance: Appearance; thresholds: Thresholds | null;
  identities: Record<string, string>; folderIdentities: Record<string, string>;
  parentOverrides: Record<string, string>; legacyParentOverrides?: Record<string, string>;
  ringOrder: string[]; ringPreferences: Record<string, RingPreference>;
  presets: Record<string, Appearance>; view?: SavedView; layout?: LayoutMemory;
}
export interface Adapter {
  mode: 'demo' | 'obsidian'; name: string;
  load(): Promise<VaultSnapshot>;
  readNote(id: string): Promise<string>;
  openNote(id: string): Promise<void>;
  renderMarkdown?(source: string, container: HTMLElement, path: string): Promise<() => void>;
  subscribe(listener: (snapshot: VaultSnapshot) => void): () => void;
  loadSettings(): Promise<Partial<NexusSettings> | null>;
  saveSettings(settings: NexusSettings): Promise<void>;
  searchContent?(query: string): Promise<string[]>;
  dispose(): void;
}
export interface RendererStats { drawn: number; indexed: number; edges: number; frameMs: number; fps: number; quality: string; }
export interface RendererCallbacks { onExitZen?: () => void; onSelect: (id: string | null, candidates?: string[]) => void; onExplore?: (id: string) => void; onInteraction: (active: boolean) => void; onStats?: (stats: RendererStats) => void; onError?: (message: string) => void; }
