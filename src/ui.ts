import {tr,language} from './i18n';
import {makeElement} from './dom';
import type { Adapter, Appearance, CameraState, CelestialNode, Filters, GraphModel, NexusSettings, NoteRecord, Palette, RendererStats, ThemeName, VaultSnapshot, RingPreference } from './types';
import { buildGraph, calibrateThresholds, defaultFilters, filterNodes, searchNodes } from './core/graph';
import { restoreLayout, saveLayout } from './core/layout-memory';
import { UniverseRenderer, type OrbitAnchor } from './render/UniverseRenderer';
import { areaColor, contrast, DEFAULT_APPEARANCE, mergeSettings, paletteFor, PALETTES, sanitizeAppearance, validatePreset } from './themes';
import { icon, wordmark } from './icons';

const THEME_NAMES:Record<ThemeName,string>={void:'VOID',eclipse:'Eclipse',aurora:'Aurora',paper:'Paper'};
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,cls='',text?:string):HTMLElementTagNameMap[K]=>{const e=makeElement(tag);e.className=cls;if(text!==undefined)e.textContent=text;return e};
const text=(tag:keyof HTMLElementTagNameMap,value:string,cls='')=>el(tag,cls,value);
const fmtBytes=(n:number)=>n<1024?`${n} B`:`${(n/1024).toLocaleString(language,{maximumFractionDigits:1})} KiB`;
const plural=(n:number,one:string,many:string)=>`${n.toLocaleString(language)} ${n===1?one:many}`;
function button(label:string,ic:string,action:()=>void,cls='vn-icon-button',showText=false):HTMLButtonElement {
  const b=el('button',cls);b.type='button';b.title=label;b.setAttribute('aria-label',label);if(ic)b.append(icon(ic));if(showText)b.append(el('span','',label));b.addEventListener('click',action);return b;
}
function heading(value:string,level=2){return text(level===2?'h2':'h3',value) as HTMLHeadingElement;}
function field(label:string,control:HTMLElement,hint?:string){const e=el('label','vn-field');e.append(text('span',label),control);if(hint)e.append(text('small',hint));return e;}
function toggle(label:string,checked:boolean,onChange:(checked:boolean)=>void,hint?:string){const input=el('input');input.type='checkbox';input.checked=checked;input.addEventListener('change',()=>onChange(input.checked));const e=el('label','vn-toggle');const words=el('span');words.append(text('span',label));if(hint)words.append(text('small',hint));e.append(words,input);return e;}
function select(options:[string,string][],value:string,change:(v:string)=>void){const e=el('select');for(const [v,label]of options){const o=el('option','',label);o.value=v;e.append(o);}e.value=value;e.addEventListener('change',()=>change(e.value));return e;}

type HistoryEntry={id:string|null;context:string|null;camera?:CameraState;anchor?:OrbitAnchor;filters:Filters};
type Panel='none'|'folders'|'filters'|'list'|'settings'|'help';

export class NexusApp {
  readonly root:HTMLDivElement;
  private get pane(){return this.root.ownerDocument.defaultView??window}
  private scene:HTMLDivElement;
  private top:HTMLDivElement;
  private left:HTMLDivElement;
  private side:HTMLDivElement;
  private inspector:HTMLDivElement;
  private toolbar:HTMLDivElement;
  private status:HTMLDivElement;
  private crumbs:HTMLDivElement;
  private searchInput:HTMLInputElement;
  private searchResults:HTMLDivElement;
  private live:HTMLDivElement;
  private toast:HTMLDivElement;
  private renderer?:UniverseRenderer;
  private settings:NexusSettings=mergeSettings(null);
  private graph?:GraphModel;
  private notes:NoteRecord[]=[];
  private pendingNotes?:VaultSnapshot;
  private snapshot:VaultSnapshot={notes:[],folders:[]};
  private contextFolderId:string|null=null;
  private activeRingId:string|null=null;
  private treeExpanded=new Set<string>();
  private statusKey='';
  private selectedId:string|null=null;
  private filters:Filters=defaultFilters();
  private query='';
  private panel:Panel='none';
  private overview=false;
  private reading=false;
  private details=false;
  private zen=false;
  private zenOverlay=false;
  private zenFocus?:HTMLElement;
  private zenScroll: Array<[HTMLElement,number]>=[];
  private commands=el('div','vn-commands');
  private readerScroll=0;
  private expanded=false;
  private immersive=false;
  private interacting=false;
  private disposed=false;
  private isNarrow=false;
  private listPage=0;
  private history:HistoryEntry[]=[];
  private stats?:RendererStats;
  private appearanceTab=tr('Aspetto');
  private contentSearch=false;
  private contentMatches:string[]=[];
  private searchSeq=0;
  private markdownSeq=0;
  private saveTimer?:number;
  private searchTimer?:number;
  private toastTimer?:number;
  private cleanupMarkdown?:()=>void;
  private unsub?:()=>void;
  private resizeObserver?:ResizeObserver;
  private themeObserver?:MutationObserver;
  private eventController=new AbortController();
  private focusReturn?:HTMLElement;
  private focusReturnKey?:string;
  private reducedQuery=window.matchMedia('(prefers-reduced-motion: reduce)');
  private contrastWarning?:HTMLElement;
  private immersionBefore?:{parent:Node;next:Node|null};

  constructor(private container:HTMLElement,private adapter:Adapter){
    this.root=el('div','vn-root');this.root.lang=language;this.root.setAttribute('aria-label','VOID Nexus');this.root.tabIndex=-1;
    this.scene=el('div','vn-scene');this.scene.setAttribute('aria-label',tr('Mappa tridimensionale. Usa la ricerca o l’elenco per la navigazione da tastiera.'));this.scene.tabIndex=0;
    this.top=el('div','vn-top');this.left=el('div','vn-left');this.side=el('div','vn-side');this.inspector=el('div','vn-inspector');this.toolbar=el('div','vn-toolbar');this.status=el('div','vn-status');this.crumbs=el('div','vn-breadcrumb');
    this.searchInput=el('input','vn-search-input');this.searchInput.type='search';this.searchInput.placeholder=tr('Cerca');this.searchInput.setAttribute('aria-label',tr('Cerca cartelle e pagine'));this.searchInput.autocomplete='off';
    this.searchResults=el('div','vn-search-results');this.searchResults.hidden=true;this.searchResults.setAttribute('aria-label',tr('Risultati di ricerca'));
    this.live=el('div','vn-sr-only');this.live.setAttribute('aria-live','polite');
    this.toast=el('div','vn-toast');this.toast.hidden=true;this.toast.setAttribute('role','status');
    this.root.append(this.scene,this.top,this.left,this.side,this.inspector,this.toolbar,this.commands,this.status,this.live,this.toast);this.container.append(this.root);
    this.status.textContent=tr('Esplorazione del vault…');
  }

  async start(){
    this.commands.hidden=true;
    this.commands.setAttribute('role','group');this.commands.setAttribute('aria-label',tr('Comandi della vista'));
    this.buildTop();this.renderToolbar();this.applyTheme();
    const sig=this.eventController.signal;
    this.root.addEventListener('keydown',e=>this.onKey(e),{signal:sig});
    if(this.adapter.mode==='demo')this.root.ownerDocument.addEventListener('keydown',e=>{
      if(e.target===this.root.ownerDocument.body)this.onKey(e);
    },{signal:sig});
    this.root.addEventListener('pointerdown',e=>{
      const hit=e.target as HTMLElement;
      if(!this.commands.hidden&&!this.commands.contains(hit)&&!hit.closest('[data-action="more"]'))this.showCommands(false);
      if(!this.top.contains(e.target as Node)){this.searchResults.hidden=true;}},{signal:sig});
    this.reducedQuery.addEventListener('change',()=>this.updateMotion(),{signal:sig});
    this.root.ownerDocument.addEventListener('visibilitychange',()=>{if(this.root.ownerDocument.hidden)void this.persistNow();},{signal:sig});
    this.resizeObserver=new ResizeObserver(()=>this.onResize());this.resizeObserver.observe(this.root);
    this.themeObserver=new MutationObserver(()=>{if(this.settings.appearance.followObsidian)this.applyAppearance(false);});this.themeObserver.observe(this.root.ownerDocument.body,{attributes:true,attributeFilter:['class']});
    try{
      this.settings=mergeSettings(await this.adapter.loadSettings());
      this.filters={...defaultFilters(),...(this.settings.view?.filters??{})};
      this.snapshot=await this.adapter.load();this.notes=this.snapshot.notes;
      if(this.disposed)return;
      if(!this.settings.thresholds)this.settings.thresholds=calibrateThresholds(this.notes);
      this.rebuildGraph();
      this.connectRenderer();this.subscribeChanges();
      this.applyTheme();this.renderAreas();this.renderToolbar();this.renderSide();this.updateVisible();this.renderCrumbs();this.onResize();this.persistSoon();
      this.live.textContent=plural(this.notes.filter(n=>!n.isAttachment).length,tr('nota indicizzata'),tr('note indicizzate'));
    }catch(err){this.status.replaceChildren();const state=el('div','vn-error');state.append(heading(tr('Impossibile leggere il vault')),text('p',this.errorMessage(err)),button(tr('Riprova'),'refresh',()=>void this.reload(),'vn-button',true));this.status.append(state);}
  }

  private errorMessage(e:unknown){return e instanceof Error?e.message:String(e);}
  private connectRenderer(){
    if(this.renderer||!this.graph)return;
    try{
      this.renderer=new UniverseRenderer(this.scene,{
        onSelect:(id,candidates)=>candidates&&candidates.length>1?this.showCandidates(candidates):this.selectNote(id),
        onExitZen:()=>this.toggleZen(),
        onExplore:id=>this.exploreFolder(id),
        onInteraction:active=>{this.interacting=active;this.updateMotion();if(!active){this.persistSoon();if(!this.selectedId&&!this.query)this.applyPending();}},
        onStats:s=>{this.stats=s;this.renderStatus();},
        onError:message=>{this.showToast(message);if(this.panel!=='list')this.openPanel('list');},
      });
      this.renderer.setGraph(this.graph);this.applyAppearance(false);this.renderer.focus(null,false);
      const view=this.settings.view;
      const selection=view?.selectedId && this.graph.byId.has(view.selectedId) ? view.selectedId : null;
      // R2 could save a closed inspector with the old folder and its zoom still active.
      // Keep genuine manual camera views that have neither a context nor a selection.
      const orphaned=!selection && !!(view?.contextFolderId || view?.selectedId);
      this.contextFolderId=selection && view?.contextFolderId && this.graph.byId.has(view.contextFolderId)
        ? view.contextFolderId : null;
      this.renderer.setContext(this.contextFolderId);
      if(typeof view?.orbitTime==='number')this.renderer.setSimulationTime(view.orbitTime);
      if(view?.camera && !orphaned)this.renderer.setCamera(view.camera,false);
      if(selection){
        this.selectedId=selection;
        this.renderer.setSelected(selection);
        if(!view?.camera)this.renderer.focus(selection,false);
        this.renderInspector();
      }
      this.root.classList.remove('vn-no-webgl');
    }catch(err){this.renderer=undefined;this.showToast(tr("Il 3D non è disponibile. Puoi usare l’elenco. {0}", this.errorMessage(err)));this.panel='list';this.root.classList.add('vn-no-webgl');}
  }
  private subscribeChanges(){
    if(this.unsub)return;
    this.unsub=this.adapter.subscribe(snapshot=>{this.pendingNotes=snapshot;if(!this.interacting)this.applyPending();else this.renderStatus();});
  }
  private async reload(){try{this.snapshot=await this.adapter.load();this.notes=this.snapshot.notes;this.rebuildGraph();this.connectRenderer();this.subscribeChanges();this.updateVisible();this.renderAreas();this.renderSide();this.renderCrumbs();this.renderToolbar();this.onResize();}catch(e){this.showToast(this.errorMessage(e));}}
  private rebuildGraph(preserve=true){
    if(!this.settings.thresholds)this.settings.thresholds=calibrateThresholds(this.notes);
    const options={thresholds:this.settings.thresholds,parentOverrides:{},bodyScale:this.settings.appearance.bodyScale,systemSpacing:this.settings.appearance.systemSpacing,ringOrder:this.settings.ringOrder,ringPreferences:this.settings.ringPreferences};
    const previous=preserve?(this.graph??restoreLayout(this.snapshot,options,this.settings.layout)):undefined;
    this.graph=buildGraph(this.snapshot,options,previous);
    this.settings.ringOrder=this.graph.rings.map(r=>r.folderId);
    for(const ring of this.graph.rings)if(!this.settings.ringPreferences[ring.folderId]?.color&&this.settings.appearance.areaColors[ring.name]&&this.graph.rings.filter(r=>r.name===ring.name).length===1)this.settings.ringPreferences[ring.folderId]={...this.settings.ringPreferences[ring.folderId],color:this.settings.appearance.areaColors[ring.name]};
    this.settings.layout=saveLayout(this.graph,options);
    const lostSelection=!!this.selectedId&&!this.graph.byId.has(this.selectedId);
    if(lostSelection){this.selectedId=null;this.contextFolderId=null;this.reading=false;this.details=false;this.readerScroll=0;this.expanded=false;this.showToast(tr('L’elemento selezionato non è più nel vault.'));}
    if(this.contextFolderId&&!this.graph.byId.has(this.contextFolderId))this.contextFolderId=null;
    if(this.renderer){this.renderer.setGraph(this.graph);this.renderer.setRingPreferences(this.settings.ringPreferences);this.renderer.setContext(this.contextFolderId);this.renderer.setSelected(this.selectedId);this.updateVisible();if(lostSelection){this.renderer.focus(null,!this.reduceMotion);this.updateMotion();this.onResize();}}
  }
  private applyPending(){
    if(!this.pendingNotes||this.interacting)return;
    const scroll=this.inspector.querySelector('.vn-inspector-body')?.scrollTop??0;
    if(this.reading)this.readerScroll=scroll;
    this.snapshot=this.pendingNotes;this.notes=this.snapshot.notes;this.pendingNotes=undefined;this.rebuildGraph();
    this.renderAreas();this.renderInspector();this.renderSide();this.renderCrumbs();this.renderStatus();
    const body=this.inspector.querySelector('.vn-inspector-body');if(body)body.scrollTop=scroll;
    if(this.query)this.runSearch();this.persistSoon();
  }
  private buildTop(){
    const brand=button(tr('VOID Nexus · Torna al centro'),'brand',()=>this.goHome(),'vn-brand');
    brand.append(wordmark());
    const search=el('div','vn-search');search.append(icon('search'),this.searchInput);
    const shortcut=text('kbd','/');search.append(shortcut);
    this.searchInput.addEventListener('input',()=>{this.query=this.searchInput.value;this.listPage=0;this.runSearch();this.updateMotion();if(this.panel==='list')this.renderSide();});
    this.searchInput.addEventListener('focus',()=>{if(this.query)this.runSearch();});
    this.searchInput.addEventListener('keydown',e=>{
      if(e.key==='ArrowDown'){e.preventDefault();this.searchResults.querySelector<HTMLButtonElement>('button[data-note]')?.focus();}
      if(e.key==='Enter'){const id=this.searchResults.querySelector<HTMLButtonElement>('button[data-note]')?.dataset.note;if(id){e.preventDefault();this.chooseSearch(id);}}
      if(e.key==='Escape'){e.stopPropagation();this.searchResults.hidden=true;this.query=this.searchInput.value='';this.runSearch();this.updateMotion();this.searchInput.blur();this.scene.focus();}
    });
    this.searchResults.addEventListener('keydown',e=>{const buttons=[...this.searchResults.querySelectorAll<HTMLButtonElement>('button')];const i=buttons.indexOf(this.root.ownerDocument.activeElement as HTMLButtonElement);if(e.key==='ArrowDown'){e.preventDefault();buttons[Math.min(i+1,buttons.length-1)]?.focus();}if(e.key==='ArrowUp'){e.preventDefault();if(i===0)this.searchInput.focus();else buttons[i-1]?.focus();}},{signal:this.eventController.signal});
    const searchWrap=el('div','vn-search-wrap');searchWrap.append(search,this.searchResults);
    const mode=text('span',this.adapter.mode==='demo'?'Demo':tr('Locale'),'vn-mode');mode.title=this.adapter.mode==='demo'?tr('Dati simulati; nessun accesso al vault'):tr('Dati del vault locale');
    const menu=button(tr('Aiuto e comandi'),'help',()=>this.openPanel('help'),'vn-icon-button vn-top-help');
    const folders=button(tr('Cartelle'),'folder',()=>this.openPanel('folders'),'vn-open-folders',true);folders.dataset.action='folders';
    const brandGroup=el('div','vn-brand-group');brandGroup.append(brand,folders);
    const settings=button(tr('Personalizza'),'settings',()=>this.openSettings(),'vn-icon-button');
    settings.dataset.action='settings';menu.dataset.action='help';
    const right=el('div','vn-top-right');right.append(mode,settings,menu);
    this.top.replaceChildren(brandGroup,searchWrap,right,this.crumbs);
  }
  focusSearch(){if(this.zen)this.toggleZen();this.searchInput.focus();this.searchInput.select();}
  private renderCrumbs(){
    const home=button(tr('Universo'),'',()=>this.goHome(),'vn-crumb',true);this.crumbs.replaceChildren(home);
    const node=this.selectedId?this.graph?.byId.get(this.selectedId):this.contextFolderId?this.graph?.byId.get(this.contextFolderId):undefined;
    this.crumbs.classList.toggle('has-path',!!node);if(!node)return;
    const chain:CelestialNode[]=[];const seen=new Set<string>();let current:CelestialNode|undefined=node;
    while(current&&!seen.has(current.id)){seen.add(current.id);chain.unshift(current);current=current.parentFolderId?this.graph?.byId.get(current.parentFolderId):undefined;}
    const limit=this.root.clientWidth<460?3:5;
    if(chain.length>limit){chain.splice(1,chain.length-limit);this.crumbs.append(icon('chevron'),text('span','…','vn-crumb-ellipsis'));}
    for(const n of chain){this.crumbs.append(icon('chevron'));const item=n.kind==='folder'||n.kind==='root'?button(n.title,'',()=>this.exploreFolder(n.id),'vn-crumb',true):text('span',n.title,'vn-crumb-current');item.title=n.path||tr('Radice del vault');this.crumbs.append(item);}
  }
  private areaEntries():[string,number][]{return(this.graph?.rings??[]).map(r=>[r.name,this.graph!.byId.get(r.folderId)?.totalNotes??0]);}
  private renderAreas(){this.left.replaceChildren();this.left.hidden=true;}
  private visibleNodes(){return this.graph?filterNodes(this.graph,this.filters).filter(n=>!n.ringId||this.settings.ringPreferences[n.ringId]?.visible!==false):[];}
  private updateVisible(){
    if(!this.graph)return;const visible=this.visibleNodes();this.renderer?.setVisibility(new Set(visible.map(n=>n.id)));
    this.renderStatus();if(this.panel==='list')this.renderSide();this.live.textContent=plural(visible.filter(n=>n.kind==='note').length,tr('pagina visibile'),tr('pagine visibili'));
  }
  private showCommands(show:boolean){
    this.commands.hidden=!show;
    const toggle=this.toolbar.querySelector<HTMLButtonElement>('[data-action="more"]');
    toggle?.setAttribute('aria-expanded',String(show));
    if(show)this.commands.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus({preventScroll:true});
  }
  private renderToolbar(){
    const active=this.root.ownerDocument.activeElement instanceof this.pane.HTMLElement&&this.toolbar.contains(this.root.ownerDocument.activeElement)?this.root.ownerDocument.activeElement.dataset.action:undefined;
    this.toolbar.replaceChildren();this.commands.replaceChildren();this.commands.hidden=true;
    for(const key of ['settings','folders','help'])this.top.querySelector('[data-action="'+key+'"]')?.setAttribute('aria-pressed',String(this.panel===key));
    const action=(key:string,label:string,glyph:string,fn:()=>void,caption=false)=>{
      const b=button(label,glyph,fn,'vn-icon-button',caption);
      b.dataset.action=key;return b;
    };
    if(this.history.length)this.toolbar.append(action('back',tr('Indietro'),'back',()=>this.goBack()));
    const home=action('home',tr('Torna a VOID'),'home',()=>this.goHome());
    const paused=this.settings.appearance.paused;
    const pause=action('pause',paused?tr('Riprendi orbite'):tr('Metti in pausa le orbite'),paused?'play':'pause',()=>{
      this.settings.appearance.paused=!paused;this.updateMotion();this.renderToolbar();this.persistSoon();
    });
    pause.setAttribute('aria-pressed',String(paused));
    const zen=action('zen','Zen','zen',()=>this.toggleZen(),true);
    zen.title=tr('Modalità Zen (Z) · Esci con Esc o un tocco');zen.setAttribute('aria-label',tr('Modalità Zen'));zen.setAttribute('aria-keyshortcuts','Z');
    zen.disabled=!this.renderer;
    const more=action('more',tr('Altri comandi'),'more',()=>this.showCommands(this.commands.hidden));
    more.setAttribute('aria-expanded','false');
    this.toolbar.append(home,pause,el('span','vn-toolbar-sep'),zen,more);
    const extra=(key:string,label:string,glyph:string,fn:()=>void,hint='')=>{
      const b=action(key,label,glyph,()=>{this.showCommands(false);more.focus({preventScroll:true});fn();},true);
      if(hint)b.append(text('kbd',hint));this.commands.append(b);
    };
    extra('list',tr('Elenco pagine'),'list',()=>this.openPanel('list'));
    extra('filters',tr('Filtri'),'filter',()=>this.openPanel('filters'));
    extra('center',tr('Centra selezione'),'focus',()=>this.renderer?.focus(this.selectedId,!this.reduceMotion),'C');
    extra('in',tr('Aumenta zoom'),'plus',()=>this.zoom(.8),'+');
    extra('out',tr('Riduci zoom'),'minus',()=>this.zoom(1.25),'−');
    extra('immersion',this.immersive?tr('Esci dall’immersione'):tr('Immersione'),this.immersive?'shrink':'expand',()=>this.toggleImmersion());
    if(active)this.toolbar.querySelector<HTMLButtonElement>('[data-action="'+active+'"]')?.focus({preventScroll:true});
  }
  private zoom(factor:number){if(!this.renderer)return;const c=this.renderer.getCameraDestination();const position=c.position.map((v,i)=>c.target[i]+(v-c.target[i])*factor) as [number,number,number];this.renderer.setCamera({target:c.target,position},!this.reduceMotion);this.persistSoon();}
  private renderStatus(){
    if(!this.graph)return;
    const visible=this.visibleNodes(),noteCount=visible.filter(n=>n.kind==='note').length;
    const selected=this.selectedId?this.graph.byId.get(this.selectedId):undefined;
    const stopped=this.motionPaused;
    const key=[noteCount,this.notes.length,this.graph.rings.length,selected?.id,stopped,this.pendingNotes?'pending':'',this.snapshot.folders.length].join(':');
    if(this.statusKey===key)return;this.statusKey=key;this.status.replaceChildren();
    const line=el('div','vn-status-line');line.dataset.mode=this.adapter.mode==='demo'?'Demo':tr('Locale');
    line.append(text('span',plural(this.graph.rings.length,tr('anello'),tr('anelli'))),text('span',plural(noteCount,tr('pagina'),tr('pagine'))),text('span',stopped?tr('Orbite ferme'):tr('In orbita'),'vn-motion-state'));
    this.status.append(line);
    if(this.pendingNotes)this.status.append(button(tr('Applica aggiornamenti'),'refresh',()=>this.applyPending(),'vn-text-button',true));
    if(!this.notes.length&&!this.snapshot.folders.length){const empty=el('div','vn-empty-floating');empty.append(heading(tr('Il tuo universo è ancora vuoto')),text('p',tr('Cartelle e pagine del vault appariranno qui.')),button(tr('Aggiorna'),'refresh',()=>void this.reload(),'vn-button',true));this.status.append(empty);}
    else if(!visible.length){const empty=el('div','vn-empty-floating');empty.append(heading(tr('Nessun elemento visibile')),button(tr('Ripristina filtri'),'reset',()=>{for(const pref of Object.values(this.settings.ringPreferences))pref.visible=true;this.resetFilters();this.renderer?.setRingPreferences(this.settings.ringPreferences);},'vn-button',true));this.status.append(empty);}
  }
  private get reduceMotion(){return this.settings.appearance.reducedMotion||this.reducedQuery.matches;}
  private get motionPaused(){
    if(this.settings.appearance.paused || this.reduceMotion)return true;
    if(this.zen || this.selectedId)return false;
    const modalPanel=this.panel==='settings' || this.panel==='help';
    return modalPanel || !!this.query || this.overview || this.interacting;
  }
  private updateMotion(){
    this.renderer?.setReducedMotion(this.reduceMotion);
    this.renderer?.setPaused(this.motionPaused);
    this.renderStatus();
  }
  private capture():HistoryEntry{return{id:this.selectedId,context:this.contextFolderId,camera:this.renderer?.getCameraDestination(),anchor:this.renderer?.getOrbitAnchor(),filters:structuredClone(this.filters)}}
  private remember(){this.history.push(this.capture());if(this.history.length>32)this.history.shift();}
  selectNote(id:string|null,remember=true){
    if(id===null){this.closeInspector();return;}
    const node=this.graph?.byId.get(id);if(!node){this.showToast(tr('L’elemento non è più disponibile.'));return;}
    const active=this.root.ownerDocument.activeElement instanceof this.pane.HTMLElement?this.root.ownerDocument.activeElement:undefined;
    if(active&&this.searchResults.contains(active))this.rememberFocus(this.searchInput);
    else if(active?.classList.contains('vn-note-row'))this.rememberFocus(this.toolbar.querySelector<HTMLElement>('[data-action="more"]')??this.scene);
    else if(!active||!this.inspector.contains(active))this.rememberFocus(active??this.scene);
    if(remember&&id!==this.selectedId)this.remember();
    this.selectedId=id;this.overview=false;this.reading=false;this.details=false;this.readerScroll=0;this.expanded=false;
    this.contextFolderId=node.kind==='note'||node.kind==='attachment' ? node.parentFolderId??node.orbit.parentId : id;
    if(this.root.clientWidth<1024)this.panel='none';this.searchResults.hidden=true;
    this.renderer?.setContext(this.contextFolderId);this.renderer?.setSelected(id);
    this.renderInspector();this.renderCrumbs();this.renderSide();this.renderToolbar();this.updateMotion();this.onResize();this.renderer?.focus(id,!this.reduceMotion);this.persistSoon();
    this.live.textContent=tr('Selezionato ')+node.title;if(!this.zen)this.inspector.querySelector<HTMLElement>('.vn-inspector-body')?.focus({preventScroll:true});
  }
  exploreFolder(id:string,remember=true){
    const node=this.graph?.byId.get(id);if(!node||!['folder','root'].includes(node.kind))return;
    const active=this.root.ownerDocument.activeElement instanceof this.pane.HTMLElement?this.root.ownerDocument.activeElement:undefined;if(active&&this.searchResults.contains(active))this.rememberFocus(this.searchInput);else if(active&&this.side.contains(active))this.rememberFocus(this.root.querySelector<HTMLElement>('[data-action=folders]')??this.scene);else if(active&&!this.inspector.contains(active))this.rememberFocus(active);
    if(remember)this.remember();this.contextFolderId=id;this.selectedId=id;this.overview=false;this.reading=false;this.details=false;this.readerScroll=0;this.expanded=false;this.panel='none';
    this.revealNode(node);this.renderer?.setContext(id);this.renderer?.setSelected(id);
    this.renderSide();this.renderInspector();this.renderCrumbs();this.renderToolbar();this.updateMotion();this.onResize();this.renderer?.focus(id,!this.reduceMotion);this.persistSoon();
    if(!this.zen)this.inspector.querySelector<HTMLElement>('.vn-inspector-body')?.focus({preventScroll:true});
  }
  private revealNode(node:CelestialNode){
    let changed=false;
    if(node.ringId&&this.settings.ringPreferences[node.ringId]?.visible===false){this.settings.ringPreferences[node.ringId].visible=true;changed=true;}
    if(!filterNodes(this.graph!,this.filters).some(n=>n.id===node.id)){this.filters=defaultFilters();if(node.isAttachment)this.filters.attachments=true;changed=true;}
    if(node.ringId&&this.settings.ringPreferences[node.ringId]?.collapsed){this.settings.ringPreferences[node.ringId].collapsed=false;changed=true;}
    if(changed){this.renderer?.setRingPreferences(this.settings.ringPreferences);this.updateVisible();this.showToast(tr('Visibilità aggiornata per raggiungere il risultato.'));}
  }
  goHome(){
    if(this.selectedId||this.contextFolderId)this.remember();
    this.panel='none';
    this.returnToUniverse();
  }
  private returnToUniverse(){
    this.selectedId=null;
    this.contextFolderId=null;
    this.overview=this.reading=this.expanded=false;
    this.query=this.searchInput.value='';
    this.searchResults.hidden=true;
    this.searchSeq++;
    this.contentMatches=[];
    this.applyPending();
    this.renderer?.setContext(null);
    this.renderer?.setSelected(null);
    this.renderInspector();this.renderSide();this.renderCrumbs();this.renderToolbar();
    this.updateMotion();this.onResize();
    this.renderer?.focus(null,!this.reduceMotion);
    this.persistSoon();
  }
  private goBack(){
    const h=this.history.pop();if(!h)return;this.selectedId=h.id&&this.graph?.byId.has(h.id)?h.id:null;this.contextFolderId=h.context&&this.graph?.byId.has(h.context)?h.context:null;
    this.overview=false;this.details=false;this.readerScroll=0;this.expanded=false;this.filters=h.filters;this.panel='none';
    this.renderer?.setContext(this.contextFolderId);this.renderer?.setSelected(this.selectedId);if(h.camera)this.renderer?.restoreView(h.camera,h.anchor,!this.reduceMotion);
    this.updateVisible();this.renderInspector();this.renderSide();this.renderCrumbs();this.renderToolbar();this.updateMotion();this.onResize();this.persistSoon();
  }
  private closeInspector(){
    this.returnToUniverse();
    this.restoreFocus();
  }
  private nodeIcon(n:CelestialNode){return n.kind==='folder'?'folder':n.kind==='root'?'home':n.isAttachment?'attachment':'planet';}
  private nodeLabel(n:CelestialNode){return n.kind==='folder'?(n.depth===0?tr('Cartella principale'):tr('Cartella')):n.kind==='root'?tr('Radice'):n.isAttachment?tr('Allegato'):tr('Pagina');}
  private nodeSubtitle(n:CelestialNode){return n.kind==='folder'||n.kind==='root'?plural(n.totalNotes,tr('pagina'),tr('pagine'))+' · '+(n.path||tr('Radice del vault')):(n.path||n.title)+' · '+fmtBytes(n.bytes);}
  private folderColor(id:string){const n=this.graph?.byId.get(id);return this.settings.ringPreferences[n?.ringId??id]?.color??areaColor(n?.area??n?.title??id,this.effectiveAppearance);}

  private renderInspector(){
    const active=this.root.ownerDocument.activeElement instanceof this.pane.HTMLElement&&this.inspector.contains(this.root.ownerDocument.activeElement)?this.root.ownerDocument.activeElement.getAttribute('aria-label'):null;
    this.cleanupMarkdown?.();this.cleanupMarkdown=undefined;this.markdownSeq++;this.inspector.replaceChildren();this.inspector.hidden=!this.selectedId;
    const n=this.selectedId?this.graph?.byId.get(this.selectedId):undefined;if(!n)return;
    const folder=n.kind==='folder'||n.kind==='root',note=n.kind==='note';
    this.reading=note&&!this.details;
    this.inspector.classList.toggle('is-reading',this.reading);
    this.inspector.classList.toggle('is-expanded',this.expanded);
    this.inspector.classList.toggle('is-folder',folder);
    const header=el('div','vn-panel-heading vn-object-heading');
    const glyph=icon(this.nodeIcon(n));glyph.style.color=this.folderColor(n.id);
    const title=heading(n.title);title.title=n.path||n.title;header.append(glyph,title);
    const body=el('div','vn-inspector-body');body.tabIndex=0;
    body.setAttribute('role','region');body.setAttribute('aria-label',this.reading?tr('Testo della nota'):folder?tr('Contenuto della cartella'):tr('Dettagli'));
    const path=text('span',n.path||tr('Radice del vault'),'vn-path vn-sr-only');
    header.append(path);
    if(folder&&n.ringId)header.append(button(tr('Personalizza anello'),'orbit',()=>{this.activeRingId=n.ringId;this.appearanceTab=tr('Anelli');this.openSettings();}));
    if(note){
      const swap=button(this.details?tr('Torna al testo'):tr('Collegamenti e dettagli'),this.details?'book':'network',()=>{
        if(this.reading)this.readerScroll=body.scrollTop;
        this.details=!this.details;this.renderInspector();this.onResize();
        this.inspector.querySelector<HTMLElement>('.vn-details-toggle')?.focus({preventScroll:true});
      },'vn-icon-button vn-details-toggle');
      header.append(swap);
    }
    const expand=button(this.expanded?tr('Riduci scheda'):tr('Espandi scheda'),this.expanded?'shrink':'expand',()=>{
      this.expanded=!this.expanded;
      this.inspector.classList.toggle('is-expanded',this.expanded);
      const label=this.expanded?tr('Riduci scheda'):tr('Espandi scheda');
      expand.replaceChildren(icon(this.expanded?'shrink':'expand'));expand.title=label;expand.setAttribute('aria-label',label);
      this.onResize();body.dispatchEvent(new Event('scroll'));
    });
    header.append(expand,button(tr('Chiudi scheda'),'close',()=>this.closeInspector()));this.inspector.append(header);
    if(folder){
      const counts=el('div','vn-folder-counts');
      if(n.kind==='root')counts.append(text('span',tr('Gruppo virtuale')));
      counts.append(text('span',plural(n.totalNotes,tr('pagina'),tr('pagine')),'vn-body-size'));
      if(n.folderCount)counts.append(text('span',plural(n.folderCount,tr('sottocartella'),tr('sottocartelle'))));
      body.append(counts);
      const children=(this.graph!.children.get(n.id)??[]).map(id=>this.graph!.byId.get(id)!).filter(Boolean);

      const ordered=[...children].sort((a,b)=>Number(b.kind==='folder')-Number(a.kind==='folder')||a.title.localeCompare(b.title,language));
      if(!ordered.length)body.append(text('p',tr('Questa cartella è vuota.'),'vn-empty-message'));
      for(const child of ordered.slice(0,14)){const row=button(child.title,this.nodeIcon(child),()=>child.kind==='folder'?this.exploreFolder(child.id):this.selectNote(child.id),'vn-connection',true);if(child.kind==='folder')row.append(text('small',plural(child.totalNotes,tr('pagina'),tr('pagine'))));row.append(icon('chevron'));body.append(row);}
      if(ordered.length>14)body.append(button(tr('Mostra tutte le pagine'),'list',()=>{this.filters.folder=n.kind==='root'?'/':n.path;this.openPanel('list');this.updateVisible();},'vn-text-button',true));
      if(n.kind==='root')body.append(text('p',tr('Questo gruppo raccoglie i file senza cartella. Esiste soltanto nella mappa.'),'vn-muted'));
    }else{
      if(this.reading){
        const progress=el('div','vn-read-progress');header.append(progress);
        const update=()=>{const max=body.scrollHeight-body.clientHeight;progress.style.transform='scaleX('+(max>0?body.scrollTop/max:0)+')';};
        body.addEventListener('scroll',update,{passive:true});
        const md=el('div','vn-markdown');md.textContent=tr('Lettura…');body.append(md);
        void this.renderNoteMarkdown(n,md).then(()=>{if(body.isConnected){body.scrollTop=this.readerScroll;update();}});
      }else{
        body.append(text('p',n.path,'vn-full-path'));
        if(n.isAttachment)body.append(button(tr('Apri allegato'),'open',()=>void this.openSelected(),'vn-button',true));
        const parent=n.parentFolderId?this.graph!.byId.get(n.parentFolderId):n.orbit.parentId?this.graph!.byId.get(n.orbit.parentId):undefined;
        if(parent)body.append(button(parent.path||tr('Radice'),'folder',()=>this.exploreFolder(parent.id),'vn-text-button',true));
        const meta=el('dl','vn-metadata');for(const[label,value]of [[tr('Tipo'),n.typeLabel||n.type||tr('Pagina')],[tr('Dimensione'),n.bytes.toLocaleString(language)+(n.bytes===1?' byte':tr(' byte'))],[tr('Modificata'),new Date(n.mtime).toLocaleDateString(language,{day:'numeric',month:'short',year:'numeric'})],...(n.status?[[tr('Stato'),n.status]]:[])])meta.append(text('dt',label),text('dd',value));body.append(meta);
        const outgoing=this.graph!.edges.filter(e=>e.source===n.id),incoming=this.graph!.edges.filter(e=>e.target===n.id);
        for(const[label,edges,isOut]of [[tr('Collegamenti'),outgoing,true],[tr('Backlink'),incoming,false]] as const){
          const section=el('section','vn-detail-section');section.append(heading(label+' · '+edges.length,3));const seen=new Set<string>();
          for(const e of edges){const id=isOut?e.target:e.source;if(seen.has(id))continue;seen.add(id);const other=this.graph!.byId.get(id);if(other){const row=button(other.title,'link',()=>this.chooseSearch(id),'vn-connection',true);if(e.type==='hierarchy')row.append(text('small',tr('Relazione dichiarata')));section.append(row);}}
          if(!edges.length)section.append(text('p',tr('Nessuno'),'vn-muted'));body.append(section);
        }
        if(n.unresolved.length)body.append(heading(tr('Riferimenti mancanti'),3),text('p',n.unresolved.join(' · '),'vn-muted'));
        if(n.tags.length){const tags=el('div','vn-tags');for(const tag of n.tags)tags.append(text('span',tag.startsWith('#')?tag:'#'+tag));body.append(tags);}
      }
    }
    this.inspector.append(body);
    if(active)[...this.inspector.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.getAttribute('aria-label')===active)?.focus({preventScroll:true});
  }
  private async renderNoteMarkdown(n:CelestialNode,target:HTMLElement){
    const seq=++this.markdownSeq;try{const source=await this.adapter.readNote(n.id);if(this.disposed||seq!==this.markdownSeq)return;target.replaceChildren();
      if(this.adapter.renderMarkdown){const cleanup=await this.adapter.renderMarkdown(source,target,n.path);if(seq!==this.markdownSeq)cleanup();else this.cleanupMarkdown=cleanup;}
      else this.renderSafeMarkdown(source,target);
      const first=target.firstElementChild;
      if(first?.matches('h1,h3')&&first.textContent?.trim()===n.title&&(!this.adapter.renderMarkdown||first.matches('h1')))first.remove();
      if(!target.children.length&&!target.textContent?.trim())target.append(text('p',tr('Questa nota è vuota.'),'vn-muted'));
    }catch(e){if(seq===this.markdownSeq){target.replaceChildren(text('p',tr("Lettura non disponibile: {0}", this.errorMessage(e))));target.append(button(tr('Riprova'),'refresh',()=>void this.renderNoteMarkdown(n,target),'vn-button',true));}}
  }
  private renderSafeMarkdown(source:string,target:HTMLElement){
    const cleaned=source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/,'');
    for(const line of cleaned.split('\n')){
      if(!line.trim())continue;
      if(line.startsWith('> ')){target.append(text('blockquote',line.slice(2)));continue;}
      const match=line.match(/^(#{1,4})\s+(.+)$/);const p=match?el(match[1].length<3?'h3':'h4'):line.startsWith('- ')?el('p','vn-md-list'):el('p');const value=match?match[2]:line.replace(/^- /,'');
      const parts=value.split(/(\[\[[^\]]+\]\])/g);for(const part of parts){if(part.startsWith('[[')){const raw=part.slice(2,-2);const [link,label]=raw.split('|');const n=this.notes.find(n=>n.id===link||n.title===link||n.path.replace(/\.md$/,'')===link);if(n)p.append(button(label??n.title,'',()=>this.selectNote(n.id),'vn-inline-link',true));else p.append(this.root.ownerDocument.createTextNode(label??link));}else p.append(this.root.ownerDocument.createTextNode(part.replace(/\*\*/g,'')));}target.append(p);
    }
  }
  private async openSelected(){if(!this.selectedId)return;try{await this.adapter.openNote(this.selectedId);}catch(e){this.showToast(this.errorMessage(e));}}

  openSettings(){if(this.zen)this.toggleZen();this.openPanel('settings');}
  private rememberFocus(element?:HTMLElement){this.focusReturn=element;this.focusReturnKey=element?.dataset.action?`action:${element.dataset.action}`:element?.getAttribute('aria-label')?`label:${element.getAttribute('aria-label')}`:undefined;}
  private restoreFocus(){
    const visible=(e:HTMLElement|undefined|null)=>!!e?.isConnected&&e.getClientRects().length>0&&!e.closest('[hidden]');
    let target=this.focusReturn;
    if(!visible(target)&&this.focusReturnKey){const key=this.focusReturnKey;target=[...this.root.querySelectorAll<HTMLElement>('[data-action],[aria-label]')].find(e=>visible(e)&&(key.startsWith('action:')?e.dataset.action===key.slice(7):e.getAttribute('aria-label')===key.slice(6)));}
    (visible(target)?target!:this.scene).focus({preventScroll:true});
  }
  private openPanel(panel:Panel){this.rememberFocus(this.root.ownerDocument.activeElement instanceof this.pane.HTMLElement?this.root.ownerDocument.activeElement:undefined);this.panel=this.panel===panel?'none':panel;this.searchResults.hidden=true;if(this.isNarrow&&this.panel!=='none'){this.overview=false;this.inspector.hidden=true;}this.renderSide();this.renderToolbar();this.updateMotion();this.onResize();if(this.panel!=='none')this.side.querySelector<HTMLElement>('button, input, select')?.focus();else this.restoreFocus();}
  private closePanel(){this.panel='none';this.renderSide();this.renderToolbar();this.updateMotion();this.onResize();this.restoreFocus();}
  private renderSide(){
    const active=this.root.ownerDocument.activeElement instanceof this.pane.HTMLElement&&this.side.contains(this.root.ownerDocument.activeElement)?this.root.ownerDocument.activeElement.getAttribute('aria-label'):null;
    this.side.replaceChildren();this.side.hidden=this.panel==='none';this.side.dataset.panel=this.panel;
    if(this.panel==='none')return;
    const title={folders:tr('Cartelle'),filters:tr('Filtri'),list:tr('Pagine e cartelle'),settings:tr('Personalizza'),help:tr('Muoversi in VOID')}[this.panel];const header=el('div','vn-panel-heading');header.append(heading(title),button(tr('Chiudi pannello'),'close',()=>this.closePanel()));this.side.append(header);
    const body=el('div','vn-side-body');this.side.append(body);
    if(['folders','filters','list'].includes(this.panel)){
      const nav=el('div','vn-browser-tabs');
      for(const [key,label] of [['folders',tr('Cartelle')],['list',tr('Pagine')],['filters',tr('Filtri')]] as const){
        const tab=button(label,'',()=>{if(this.panel!==key){this.panel=key;this.renderSide();this.renderToolbar();}},'vn-tab',true);
        tab.setAttribute('aria-pressed',String(this.panel===key));tab.setAttribute('aria-label',tr('Mostra ')+label.toLowerCase());nav.append(tab);
      }
      body.before(nav);
    }
    if(this.panel==='folders')this.renderFolders(body);else if(this.panel==='filters')this.renderFilters(body);else if(this.panel==='list')this.renderList(body);else if(this.panel==='settings')this.renderSettings(body);else this.renderHelp(body);
    if(active)[...this.side.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.getAttribute('aria-label')===active)?.focus({preventScroll:true});
  }
  private renderFolders(body:HTMLElement){
    if(!this.graph)return;
    body.append(text('p',plural(this.graph.rings.length,tr('anello principale'),tr('anelli principali'))+' · '+plural(this.snapshot.folders.length,tr('cartella'),tr('cartelle')),'vn-muted'));
    body.append(button(tr('Tutto l’universo'),'home',()=>this.goHome(),'vn-text-button',true));
    const tree=el('div','vn-folder-tree');tree.setAttribute('aria-label',tr('Struttura delle cartelle'));let count=0;
    const add=(id:string,level:number)=>{
      if(++count>250)return;const n=this.graph!.byId.get(id);if(!n)return;
      const childFolders=(this.graph!.children.get(id)??[]).filter(cid=>this.graph!.byId.get(cid)?.kind==='folder');
      const wrap=el('div','vn-tree-line');wrap.style.setProperty('--vn-depth',String(Math.min(level,9)));
      const expand=button(this.treeExpanded.has(id)?tr('Comprimi ')+n.title:tr('Espandi ')+n.title,this.treeExpanded.has(id)?'chevrondown':'chevron',()=>{this.treeExpanded.has(id)?this.treeExpanded.delete(id):this.treeExpanded.add(id);this.renderSide();},'vn-tree-toggle');
      expand.disabled=!childFolders.length;expand.setAttribute('aria-expanded',String(this.treeExpanded.has(id)));
      const row=button(n.title,'folder',()=>this.exploreFolder(id),'vn-folder-row',true);row.dataset.folder=id;row.style.setProperty('--vn-folder-color',this.folderColor(id));row.append(text('span',String(n.totalNotes),'vn-count'));
      wrap.append(expand,row);tree.append(wrap);if(this.treeExpanded.has(id))for(const cid of childFolders)add(cid,level+1);
    };
    for(const ring of this.graph.rings)add(ring.folderId,0);
    const root=this.graph.nodes.find(n=>n.kind==='root');if(root)add(root.id,0);
    body.append(tree);
    if(count>250)body.append(text('p',tr('Usa la ricerca per raggiungere le altre cartelle.'),'vn-muted'));
    body.append(button(tr('Personalizza gli anelli'),'settings',()=>{this.appearanceTab=tr('Anelli');this.openSettings();},'vn-text-button',true));
  }
  private renderFilters(body:HTMLElement){
    if(!this.graph)return;
    const folders=this.snapshot.folders.map(f=>f.path).sort();
    body.append(field(tr('Cartella'),select([['',tr('Tutte le cartelle')],['/',tr('Solo radice')],...folders.map(v=>[v,v] as [string,string])],this.filters.folder,v=>{this.filters.folder=v;this.filterChanged(false);})));
    const types=new Map<string,string>();
    for(const n of this.notes)if(n.type&&(!types.has(n.type)||!n.typeLabel))types.set(n.type,n.typeLabel??n.type);
    body.append(field(tr('Tipo'),select([['',tr('Tutti i tipi')],...[...types].sort((a,b)=>a[1].localeCompare(b[1],language))],this.filters.type,v=>{this.filters.type=v;this.filterChanged(false);})));
    const tags=[...new Set(this.notes.flatMap(n=>n.tags))].sort();body.append(field('Tag',select([['',tr('Tutti i tag')],...tags.map(v=>[v,v] as [string,string])],this.filters.tag,v=>{this.filters.tag=v;this.filterChanged(false);})));
    const range=el('div','vn-two-columns');const min=el('input');min.type='number';min.min='0';min.step='1';min.value=String(this.filters.minBytes/1024);min.addEventListener('change',()=>{this.filters.minBytes=Math.max(0,Number(min.value)||0)*1024;this.filterChanged(false);});
    const max=el('input');max.type='number';max.min='0';max.step='1';max.value=this.filters.maxBytes==null?'':String(this.filters.maxBytes/1024);max.placeholder=tr('Nessun limite');max.addEventListener('change',()=>{this.filters.maxBytes=max.value===''?null:Math.max(0,Number(max.value)||0)*1024;this.filterChanged(false);});range.append(field(tr('Minimo · KiB'),min),field(tr('Massimo · KiB'),max));body.append(range);
    body.append(toggle(tr('Solo note isolate'),this.filters.isolated,v=>{this.filters.isolated=v;this.filterChanged(false);}),toggle(tr('Mostra allegati'),this.filters.attachments,v=>{this.filters.attachments=v;this.filterChanged(false);},tr('I file allegati restano distinti dalle pagine Markdown.')));
    const counter=text('p',plural(filterNodes(this.graph,this.filters).filter(n=>n.kind==='note').length,tr('pagina inclusa'),tr('pagine incluse')),'vn-filter-count');body.append(counter,button(tr('Ripristina filtri'),'reset',()=>this.resetFilters(),'vn-button',true));
  }
  private filterChanged(render=true){this.listPage=0;this.updateVisible();this.renderAreas();if(render)this.renderSide();else{const count=this.side.querySelector('.vn-filter-count');if(count&&this.graph)count.textContent=plural(filterNodes(this.graph,this.filters).filter(n=>n.kind==='note').length,tr('pagina inclusa'),tr('pagine incluse'));}this.persistSoon();}
  private resetFilters(){this.filters=defaultFilters();this.filterChanged();}
  private listNodes(){if(!this.graph)return[];return this.query?this.searchAll():filterNodes(this.graph,this.filters);}
  private renderList(body:HTMLElement){
    if(!this.graph)return;const matches=this.listNodes();body.append(text('p',this.query?matches.length+(matches.length===1?tr(' risultato per “'):tr(' risultati per “'))+this.query+'”':plural(matches.length,tr('elemento'),tr('elementi')),'vn-muted'));
    body.append(toggle(tr('Cerca anche nel contenuto'),this.contentSearch,v=>{this.contentSearch=v;this.runSearch();},tr('Disponibile per le pagine Markdown.')));
    const list=el('ul','vn-note-list');list.setAttribute('aria-label',tr('Elenco pagine e cartelle'));
    const page=matches.slice(this.listPage*40,(this.listPage+1)*40),visible=new Set(this.visibleNodes().map(n=>n.id));
    for(const n of page){const li=el('li'),row=button(n.title,this.nodeIcon(n),()=>this.chooseSearch(n.id),'vn-note-row');row.dataset.note=n.id;row.setAttribute('aria-pressed',String(this.selectedId===n.id));const copy=el('span');copy.append(text('strong',n.title),text('small',this.nodeSubtitle(n)+(visible.has(n.id)?'':tr(' · Fuori dai filtri'))));row.append(copy,icon('chevron'));li.append(row);list.append(li);}body.append(list);
    if(!matches.length)body.append(text('p',tr('Nessun risultato. Prova un altro titolo o ripristina i filtri.'),'vn-empty-message'),button(tr('Ripristina filtri'),'reset',()=>this.resetFilters(),'vn-button',true));
    if(matches.length>40){const pages=el('div','vn-pagination'),prev=button(tr('Pagina precedente'),'back',()=>{this.listPage--;this.renderSide();}),next=button(tr('Pagina successiva'),'arrow',()=>{this.listPage++;this.renderSide();});prev.disabled=this.listPage===0;next.disabled=(this.listPage+1)*40>=matches.length;pages.append(prev,text('span',(this.listPage+1)+' / '+Math.ceil(matches.length/40)),next);body.append(pages);}
  }
  private searchAll():CelestialNode[]{if(!this.graph)return[];const m=searchNodes(this.graph,this.query);const set=new Set(m.map(n=>n.id));for(const id of this.contentMatches){const n=this.graph.byId.get(id);if(n&&!set.has(id)){m.push(n);set.add(id);}}return m;}
  private runSearch(){
    if(this.searchTimer)window.clearTimeout(this.searchTimer);this.contentMatches=[];const seq=++this.searchSeq;this.renderSearch();if(this.contentSearch&&this.query.trim().length>1&&this.adapter.searchContent){const search=this.adapter.searchContent.bind(this.adapter);
      this.searchTimer=window.setTimeout(()=>{void search(this.query.trim()).then(ids=>{if(seq!==this.searchSeq||this.disposed)return;this.contentMatches=ids;this.renderSearch();if(this.panel==='list')this.renderSide();}).catch((e:unknown)=>{
        if(seq===this.searchSeq&&!this.disposed)this.showToast(this.errorMessage(e));
      });},250);}
  }
  private renderSearch(){
    this.searchResults.replaceChildren();this.searchResults.hidden=!this.query.trim()||!this.graph;if(this.searchResults.hidden)return;
    const matches=this.searchAll(),visible=new Set(this.visibleNodes().map(n=>n.id));this.searchResults.append(text('p',plural(matches.length,tr('risultato'),tr('risultati')),'vn-search-count'));
    for(const n of matches.slice(0,7)){const row=button(n.title,this.nodeIcon(n),()=>this.chooseSearch(n.id),'vn-search-result');row.dataset.note=n.id;const copy=el('span');copy.append(text('strong',n.title),text('small',this.nodeLabel(n)+' · '+(n.path||tr('Radice'))+(visible.has(n.id)?'':tr(' · Fuori dai filtri'))));row.append(copy,icon('arrow'));this.searchResults.append(row);}
    if(!matches.length)this.searchResults.append(text('p',tr('Prova un titolo, un alias o il nome di una cartella.'),'vn-empty-message'));
    this.searchResults.append(button(tr('Apri elenco risultati'),'list',()=>{this.panel='list';this.searchResults.hidden=true;this.renderSide();this.renderToolbar();this.updateMotion();this.onResize();},'vn-text-button',true));
  }
  private chooseSearch(id:string){
    const n=this.graph?.byId.get(id);if(!n)return;this.rememberFocus(this.searchInput);this.revealNode(n);
    this.query='';this.searchInput.value='';this.contentMatches=[];this.searchResults.hidden=true;this.panel='none';
    if(n.kind==='folder'||n.kind==='root')this.exploreFolder(id);else this.selectNote(id);
  }
  private showCandidates(ids:string[]){this.panel='list';this.renderSide();const body=this.side.querySelector('.vn-side-body');if(!body)return;body.replaceChildren(text('p',tr('Più corpi vicini al tocco. Scegli un elemento:'),'vn-muted'));for(const id of ids.slice(0,6)){const n=this.graph?.byId.get(id);if(n)body.append(button(n.title,this.nodeIcon(n),()=>{this.closePanel();this.selectNote(id);},'vn-note-row',true));}this.renderToolbar();this.updateMotion();this.onResize();}

  private renderSettings(body:HTMLElement){
    const tabs=el('div','vn-settings-tabs');
    for(const name of [tr('Anelli'),tr('Aspetto'),tr('Universo'),tr('Movimento'),tr('Accessibilità')]){const b=button(name,'',()=>{this.appearanceTab=name;this.renderSide();},'vn-setting-tab',true);b.setAttribute('aria-pressed',String(this.appearanceTab===name));tabs.append(b);}body.append(tabs);
    const a=this.settings.appearance;
    if(this.appearanceTab===tr('Anelli')){
      this.renderRingSettings(body);
    }else if(this.appearanceTab===tr('Aspetto')){
      body.append(heading(tr('Tema'),3));const themes=el('div','vn-theme-grid');
      for(const name of Object.keys(PALETTES) as ThemeName[]){const p=PALETTES[name];const b=button(THEME_NAMES[name],'',()=>{a.theme=name;a.followObsidian=false;this.applyAppearance();this.renderSide();},'vn-theme-choice');const swatch=el('span','vn-theme-preview');swatch.style.background=p.background;swatch.style.color=p.disk;swatch.append(icon('home'));b.append(swatch,text('span',THEME_NAMES[name]));b.setAttribute('aria-pressed',String(a.theme===name&&!a.followObsidian));themes.append(b);}body.append(themes,toggle(tr('Segui il tema Obsidian'),a.followObsidian,v=>{a.followObsidian=v;this.applyAppearance();}));
      body.append(heading(tr('Cielo'),3),this.range(tr('Densità delle stelle'),a.stars,0,1,.05,v=>{a.stars=v;this.applyAppearance();},'%'),this.range(tr('Luminosità delle stelle'),a.starBrightness,0,1.5,.05,v=>{a.starBrightness=v;this.applyAppearance();}),this.range(tr('Polvere galattica'),a.dust,0,1,.05,v=>{a.dust=v;this.applyAppearance();},'%'),this.range(tr('Aloni luminosi'),a.glow,0,1.5,.05,v=>{a.glow=v;this.applyAppearance();}));
      const details=el('details','vn-setting-details');details.append(text('summary',tr('Colori della scena e dei pannelli')));const palette=paletteFor(a,this.root.ownerDocument.body.classList.contains('theme-light'));const names:Record<keyof Palette,string>={background:tr('Sfondo'),surface:tr('Pannelli'),text:tr('Testo'),muted:tr('Testo secondario'),accent:tr('Selezione'),border:tr('Controlli'),orbit:tr('Orbite'),link:tr('Collegamenti'),blackHole:tr('Buco nero'),disk:tr('Disco')};for(const [key,name]of Object.entries(names))details.append(this.colorControl(name,palette[key as keyof Palette],color=>{a.paletteOverrides[key as keyof Palette]=color;this.applyAppearance();}));body.append(details);
      this.contrastWarning=el('p','vn-contrast-warning');body.append(this.contrastWarning);this.updateContrastWarning();
      body.append(heading(tr('Preset di aspetto'),3));const namesSaved=Object.keys(this.settings.presets);if(namesSaved.length)body.append(field(tr('Preset salvati'),select([['',tr('Scegli un preset')],...namesSaved.map(n=>[n,n] as [string,string])],'',name=>{if(name){this.settings.appearance=sanitizeAppearance(this.settings.presets[name]);this.applyAppearance(true);this.renderSide();}})));
      const nameInput=el('input');nameInput.type='text';nameInput.placeholder=tr('Nome del preset');nameInput.maxLength=80;body.append(field(tr('Salva le impostazioni attuali'),nameInput),button(tr('Salva preset'),'check',()=>{const name=nameInput.value.trim();if(!name||['__proto__','constructor','prototype'].includes(name)){nameInput.focus();this.showToast(tr('Scegli un nome per il preset.'));return;}this.settings.presets[name]=structuredClone(a);this.persistSoon();this.showToast('Preset “'+name+tr('” salvato.'));this.renderSide();},'vn-button',true));
      const io=el('div','vn-two-columns');io.append(button(tr('Esporta JSON'),'download',()=>this.exportPreset(),'vn-button',true));const input=el('input');input.type='file';input.accept='application/json,.json';input.hidden=true;input.addEventListener('change',()=>{const file=input.files?.[0];if(file)void this.importPreset(file);});io.append(button(tr('Importa JSON'),'upload',()=>input.click(),'vn-button',true),input);body.append(io,text('p',tr('I preset includono tema e scena. Le preferenze dei singoli anelli restano in questo vault.'),'vn-muted'));
    }else if(this.appearanceTab===tr('Universo')){
      body.append(this.range(tr('Dimensione delle pagine'),a.bodyScale,.5,1.7,.1,v=>{a.bodyScale=v;this.applyAppearance(true);}),this.range(tr('Spazio tra gli anelli'),a.systemSpacing,.8,2,.1,v=>{a.systemSpacing=v;this.applyAppearance(true);}),this.range(tr('Inclinazione della vista'),a.tilt,0,60,1,v=>{a.tilt=v;this.applyAppearance();},'°'),this.range(tr('Visibilità delle orbite'),a.ringBrightness,.1,1.5,.05,v=>{a.ringBrightness=v;this.applyAppearance();}),field(tr('Etichette'),select([['auto',tr('Automatiche')],['all',tr('Più etichette')],['selection',tr('Solo selezione')],['none',tr('Nascondi')]],a.labels,v=>{a.labels=v as Appearance['labels'];this.applyAppearance();})));
      body.append(field(tr('Profondità delle connessioni'),select([['1',tr('Un passaggio')],['2',tr('Due passaggi')],['3',tr('Tre passaggi')]],String(a.localDepth),v=>{a.localDepth=Number(v);this.applyAppearance();})),field(tr('Collegamenti mostrati'),select([['all',tr('Tutti i tipi')],['outgoing',tr('In uscita')],['incoming',tr('Backlink')],['hierarchy',tr('Relazioni esplicite')]],a.relationType,v=>{a.relationType=v as Appearance['relationType'];this.applyAppearance();})));
      body.append(text('p',tr('La dimensione di una pagina cresce con i byte del file su una scala logaritmica limitata. La cartella che la contiene determina sempre la sua orbita.'),'vn-muted'));
    }else if(this.appearanceTab===tr('Movimento')){
      body.append(toggle(tr('Pausa permanente'),a.paused,v=>{a.paused=v;this.updateMotion();this.renderToolbar();this.renderStatus();this.persistSoon();}),this.range(tr('Velocità delle orbite'),a.orbitSpeed,.1,3,.1,v=>{a.orbitSpeed=v;this.applyAppearance();}),text('p',tr('La camera segue la selezione in orbita, anche durante la lettura. Usa Pausa per fermare il movimento.'),'vn-muted'));
    }else{
      body.append(toggle(tr('Riduci movimento'),a.reducedMotion,v=>{a.reducedMotion=v;this.applyAppearance();},this.reducedQuery.matches?tr('Attivo anche nelle preferenze del sistema.'):tr('Disattiva orbite e transizioni della camera.')),field(tr('Qualità'),select([['auto',tr('Automatica')],['high',tr('Alta')],['balanced',tr('Bilanciata')],['economy',tr('Risparmio')]],a.quality,v=>{a.quality=v as Appearance['quality'];this.applyAppearance();})),button(tr('Apri elenco accessibile'),'list',()=>{this.panel='list';this.renderSide();this.renderToolbar();this.onResize();},'vn-button',true));
      if(this.stats)body.append(text('p',this.stats.indexed+tr(' elementi indicizzati · ')+this.stats.drawn+tr(' corpi disegnati · ')+this.stats.edges+tr(' collegamenti visibili. Frame recente: ')+this.stats.frameMs.toLocaleString(language,{maximumFractionDigits:1})+tr(' ms. La misura dipende dal dispositivo e dalla vista.'),'vn-muted'));
      body.append(text('p',tr('Ricerca, albero delle cartelle ed elenco sono disponibili anche senza il 3D. Il testo segue il font di interfaccia di Obsidian.'),'vn-muted'));
    }
    body.append(button(tr('Ripristina questa sezione'),'reset',()=>this.resetSection(),'vn-text-button',true));
  }
  private renderRingSettings(body:HTMLElement){
    const rings=this.graph?.rings??[];
    if(!rings.length){body.append(text('p',tr('Crea una cartella principale nel vault per avere il primo anello.'),'vn-muted'));return;}
    if(!rings.some(r=>r.folderId===this.activeRingId))this.activeRingId=this.selectedId?this.graph?.byId.get(this.selectedId)?.ringId??rings[0].folderId:rings[0].folderId;
    const id=this.activeRingId!,ring=rings.find(r=>r.folderId===id)??rings[0],node=this.graph!.byId.get(ring.folderId)!;this.activeRingId=ring.folderId;
    const p=this.settings.ringPreferences[ring.folderId]??{};
    body.append(field(tr('Anello'),select(rings.map(r=>[r.folderId,r.name]),ring.folderId,v=>{this.activeRingId=v;this.renderSide();})),text('p',plural(node.totalNotes,tr('pagina'),tr('pagine'))+' · '+plural(node.folderCount,tr('sottocartella'),tr('sottocartelle')),'vn-muted'));
    body.append(this.colorControl(tr('Colore'),this.folderColor(node.id),v=>this.updateRing(ring.folderId,{color:v})),toggle(tr('Visibile nella mappa'),p.visible!==false,v=>this.updateRing(ring.folderId,{visible:v})),toggle(tr('Comprimi il contenuto'),p.collapsed===true,v=>this.updateRing(ring.folderId,{collapsed:v}),tr('Mantieni l’anello e il suo centro, nascondi i corpi interni.')));
    body.append(this.range(tr('Spazio nel sistema'),p.spacing??1,.7,1.7,.05,v=>this.updateRing(ring.folderId,{spacing:v},true)),this.range(tr('Velocità dell’anello'),p.speed??1,0,2,.1,v=>this.updateRing(ring.folderId,{speed:v},true)));
    const order=rings.findIndex(r=>r.folderId===ring.folderId);body.append(heading(tr('Posizione'),3),text('p',tr('Anello ')+(order+1)+tr(' di ')+rings.length+tr(', dal centro verso l’esterno.'),'vn-muted'));
    const actions=el('div','vn-two-columns'),inner=button(tr('Verso il centro'),'back',()=>this.moveRing(ring.folderId,-1),'vn-button',true),outer=button(tr('Verso l’esterno'),'arrow',()=>this.moveRing(ring.folderId,1),'vn-button',true);inner.disabled=order===0;outer.disabled=order===rings.length-1;actions.append(inner,outer);body.append(actions,button(tr('Esplora questo anello'),'focus',()=>this.exploreFolder(ring.folderId),'vn-text-button',true));
  }
  private updateRing(id:string,patch:RingPreference,layout=false){
    this.settings.ringPreferences[id]={...this.settings.ringPreferences[id],...patch};
    const selected=this.selectedId?this.graph?.byId.get(this.selectedId):undefined;
    if((patch.visible===false||patch.collapsed===true)&&selected?.ringId===id&&(patch.visible===false||selected.id!==id)){this.returnToUniverse();}
    if(layout)this.rebuildGraph();else this.renderer?.setRingPreferences(this.settings.ringPreferences);
    this.updateVisible();this.updateMotion();this.onResize();this.persistSoon();
  }
  private moveRing(id:string,direction:number){
    const order=[...(this.graph?.rings.map(r=>r.folderId)??[])],index=order.indexOf(id),next=index+direction;
    if(index<0||next<0||next>=order.length)return;[order[index],order[next]]=[order[next],order[index]];this.settings.ringOrder=order;this.rebuildGraph(false);this.renderSide();this.persistSoon();this.showToast(tr('Ordine degli anelli aggiornato.'));
  }
  private colorControl(label:string,value:string,change:(s:string)=>void){const input=el('input','vn-color');input.type='color';input.value=value;input.addEventListener('input',()=>change(input.value));return field(label,input);}
  private range(label:string,value:number,min:number,max:number,step:number,change:(v:number)=>void,unit='×'){
    const input=el('input');input.type='range';input.min=String(min);input.max=String(max);input.step=String(step);input.value=String(value);
    const format=(v:number)=>(unit==='%'?Math.round(v*100):v).toLocaleString(language)+unit,valueText=text('output',format(value));
    input.addEventListener('input',()=>{valueText.textContent=format(Number(input.value));change(Number(input.value));});const f=field(label,input);f.append(valueText);return f;
  }
  private resetSection(){
    const d=structuredClone(DEFAULT_APPEARANCE),a=this.settings.appearance;
    if(this.appearanceTab===tr('Anelli')&&this.activeRingId){delete this.settings.ringPreferences[this.activeRingId];this.rebuildGraph();this.renderer?.setRingPreferences(this.settings.ringPreferences);this.updateVisible();this.persistSoon();this.renderSide();return;}
    if(this.appearanceTab===tr('Aspetto')){a.theme=d.theme;a.followObsidian=d.followObsidian;a.paletteOverrides={};a.areaColors={};a.glow=d.glow;a.stars=d.stars;a.dust=d.dust;a.starBrightness=d.starBrightness;}
    if(this.appearanceTab===tr('Universo')){a.bodyScale=d.bodyScale;a.systemSpacing=d.systemSpacing;a.labels=d.labels;a.localDepth=d.localDepth;a.relationType=d.relationType;a.tilt=d.tilt;a.ringBrightness=d.ringBrightness;}
    if(this.appearanceTab===tr('Movimento')){a.orbitSpeed=d.orbitSpeed;a.paused=d.paused;}
    if(this.appearanceTab===tr('Accessibilità')){a.reducedMotion=d.reducedMotion;a.quality=d.quality;}
    this.applyAppearance(true);this.renderSide();
  }
  private applyTheme(){const p=paletteFor(this.settings.appearance,this.root.ownerDocument.body.classList.contains('theme-light'));for(const [key,value]of Object.entries({...p}))this.root.style.setProperty(`--vn-${key.replace(/[A-Z]/g,m=>`-${m.toLowerCase()}`)}`,value);this.root.dataset.theme=this.settings.appearance.followObsidian?(this.root.ownerDocument.body.classList.contains('theme-light')?'paper':'void'):this.settings.appearance.theme;}
  private get effectiveAppearance():Appearance{const a=this.settings.appearance;return a.followObsidian?{...a,theme:this.root.ownerDocument.body.classList.contains('theme-light')?'paper':'void'}:a;}
  private applyAppearance(layout=false){this.applyTheme();const a=this.settings.appearance;this.renderer?.setAppearance(this.effectiveAppearance,paletteFor(a,this.root.ownerDocument.body.classList.contains('theme-light')));this.renderer?.setRingPreferences(this.settings.ringPreferences);if(layout&&this.graph)this.rebuildGraph(false);this.updateMotion();this.renderAreas();this.renderToolbar();this.updateContrastWarning();if(this.selectedId){const n=this.graph?.byId.get(this.selectedId);const tag=this.inspector.querySelector<SVGElement>('.vn-body-type>svg');if(n&&tag)tag.style.color=areaColor(n.area,this.effectiveAppearance);}this.persistSoon();}
  private updateContrastWarning(){if(!this.contrastWarning)return;const p=paletteFor(this.settings.appearance,this.root.ownerDocument.body.classList.contains('theme-light'));const values=[contrast(p.text,p.surface),contrast(p.muted,p.surface),contrast(p.text,p.background),contrast(p.muted,p.background)];const controls=contrast(p.accent,p.surface);const good=values.every(v=>v>=4.5)&&controls>=3;this.contrastWarning.textContent=good?tr('Contrasto del testo e dell’accento verificato per questa palette.'):tr("Questa combinazione riduce la leggibilità. Contrasto minimo del testo {0}:1; obiettivo 4,5:1.", Math.min(...values).toLocaleString(language,{maximumFractionDigits:1,minimumFractionDigits:1}));this.contrastWarning.classList.toggle('is-warning',!good);}
  private exportPreset(){const blob=new Blob([JSON.stringify({schema:2,product:'void-nexus',appearance:{...this.settings.appearance,areaColors:{}}},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=el('a');a.href=url;a.download='VOID_Nexus_Preset.json';a.click();window.setTimeout(()=>URL.revokeObjectURL(url),2000);}
  private async importPreset(file:File){try{if(file.size>100_000)throw new Error(tr('Il preset è troppo grande. Limite 100 KB.'));const payload:unknown=JSON.parse(await file.text());
    const appearance=validatePreset(payload);
    const legacy=payload!==null&&typeof payload==='object'&&'schema' in payload&&payload.schema===1;
    this.settings.appearance=appearance;this.applyAppearance(true);this.renderSide();this.showToast(legacy?tr('Preset precedente adattato: tema e scena importati. La struttura segue le cartelle.'):tr('Preset importato.'));}catch(e){this.showToast(tr("Preset non valido. {0}", this.errorMessage(e)));}}
  private renderHelp(body:HTMLElement){
    body.append(text('p',tr('Il buco nero è il centro del vault. Ogni cartella principale ha il proprio anello; le sottocartelle e le pagine formano i sistemi che lo abitano.'),'vn-summary'));
    const dl=el('dl','vn-help-list');
    for(const [a,b]of [[tr('Cartelle'),tr('Apri Cartelle, poi scegli un nome per esplorare il suo sistema. Il doppio clic su una cartella nella mappa fa lo stesso.')],[tr('Pagine'),tr('Seleziona una pagina per leggerla. Il simbolo a tre nodi mostra collegamenti e dettagli. Nel plugin, ⌘/Ctrl + Invio apre il file in Obsidian.')],['Zen',tr('Premi Z o scegli Zen. Esc, Z o un tocco sulla scena ripristinano i comandi.')],[tr('Ruota'),tr('Trascina sullo spazio con un dito o il tasto sinistro.')],[tr('Trasla'),tr('Due dita sul touch; tasto destro o Maiusc + trascina sul desktop.')],['Zoom',tr('Rotella, gesto con due dita o tasti + e −. I comandi aggiuntivi sono nel menu con i tre punti.')],[tr('Cerca'),tr('Premi / dalla mappa. Cerca titoli, alias e cartelle; Invio seleziona il primo risultato.')],[tr('Torna'),tr('Home torna all’universo. Indietro ripristina la vista precedente.')],[tr('Chiudi'),tr('Esc chiude prima il pannello attivo. Chiudendo la scheda torni al centro di VOID. Indietro recupera la vista precedente.')],[tr('Orbite'),tr('Seleziona un nome o un anello nella panoramica. Le linee tratteggiate mostrano i collegamenti. Per tornare al centro, tocca lo spazio vuoto.')],[tr('Radice'),tr('Le pagine fuori dalle cartelle sono raccolte nel centro virtuale Radice.')]])dl.append(text('dt',a),text('dd',b));
    body.append(dl,button(tr('Apri albero delle cartelle'),'folder',()=>this.openPanel('folders'),'vn-button',true));
    if(this.adapter.mode==='demo')body.append(text('p',tr('La demo usa dati simulati e non accede al vault.'),'vn-demo-notice'));
  }

  toggleZen(){
    if(!this.renderer)return;
    this.zen=!this.zen;
    if(this.zen){
      this.zenScroll=Array.from(this.root.querySelectorAll<HTMLElement>(".vn-inspector-body,.vn-side-body"),e=>[e,e.scrollTop]);
      this.zenFocus=this.root.ownerDocument.activeElement instanceof this.pane.HTMLElement?this.root.ownerDocument.activeElement:undefined;
      this.showCommands(false);this.searchResults.hidden=true;
      this.zenOverlay=!this.immersive;
      if(this.zenOverlay)this.enterOverlay();
    }else if(this.zenOverlay)this.restoreImmersion();
    this.root.classList.toggle('is-zen',this.zen);
    this.renderer.setZen(this.zen);this.updateMotion();this.onResize();
    if(!this.zen){
      for(const [element,scroll] of this.zenScroll)if(element.isConnected)element.scrollTop=scroll;
      this.zenScroll=[];
    }
    if(this.zen)this.scene.focus({preventScroll:true});
    else (this.zenFocus?.isConnected&&this.zenFocus.getClientRects().length?this.zenFocus:this.scene).focus({preventScroll:true});
    this.live.textContent=this.zen?tr('Modalità Zen. Premi Esc o tocca la scena per uscire.'):tr('Comandi ripristinati');
  }

  private enterOverlay(){
    this.immersionBefore={parent:this.root.parentNode!,next:this.root.nextSibling};
    this.root.ownerDocument.body.append(this.root);this.root.ownerDocument.body.classList.add('vn-overlay-open');this.root.classList.add('vn-overlay');
  }
  toggleImmersion(){
    if(this.zen)this.toggleZen();
    this.immersive=!this.immersive;this.root.classList.toggle('is-immersive',this.immersive);
    if(this.immersive){this.enterOverlay();this.panel='none';}
    else this.restoreImmersion();this.renderToolbar();this.renderSide();this.onResize();
  }
  private restoreImmersion(){const state=this.immersionBefore;if(state){state.parent.insertBefore(this.root,state.next&&state.next.parentNode===state.parent?state.next:null);this.root.ownerDocument.body.classList.remove('vn-overlay-open');this.immersionBefore=undefined;}this.root.classList.remove('vn-overlay','is-immersive');this.immersive=false;}
  private onResize(){
    if(this.disposed)return;const width=this.root.clientWidth;this.isNarrow=width<640;
    this.root.classList.toggle('vn-mobile',width<640);this.root.classList.toggle('vn-tablet',width>=640&&width<1024);this.root.classList.toggle('vn-desktop',width>=1024);
    const touch=this.root.ownerDocument.defaultView?.matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
    this.root.classList.toggle('vn-compact',!touch);
    if(this.root.classList.contains('vn-tight')!==(width<460)){this.root.classList.toggle('vn-tight',width<460);this.renderCrumbs();}
    this.searchInput.placeholder=width<640?tr('Cerca'):tr('Cerca cartelle e note');
    if(this.zen){this.renderer?.setInsets({left:0,right:0,top:0,bottom:0});this.renderer?.resize();return;}
    const sideVisible=this.panel!=='none',inspectorVisible=!!this.selectedId&&!(width<1024&&sideVisible);this.inspector.hidden=!inspectorVisible;this.left.hidden=true;
    let left=12,right=12,bottom=touch?68:56;
    if(width>=1024){left=sideVisible?this.side.offsetWidth+28:16;right=inspectorVisible?this.inspector.offsetWidth+28:16;}
    else if(width>=640){if(sideVisible)left=this.side.offsetWidth+20;else if(inspectorVisible)right=this.inspector.offsetWidth+20;}
    else bottom=inspectorVisible?Math.min(this.root.clientHeight-this.inspector.offsetTop,this.root.clientHeight*.72):sideVisible?this.root.clientHeight*.65:76;
    this.renderer?.setInsets({left,right,top:width<640?(touch?88:70):78,bottom});this.renderer?.resize();
  }
  private onKey(e:KeyboardEvent){
    const input=e.target instanceof this.pane.HTMLElement&&!!e.target.closest('input,textarea,select,[contenteditable=true]');
    if(this.zen){
      if(e.repeat&&e.key.toLowerCase()==='z')return;
      if(e.key==='Escape'||(!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.toLowerCase()==='z')){this.toggleZen();e.preventDefault();e.stopPropagation();}
      else if(e.key==='+'||e.key==='='||e.key==='-'){this.zoom(e.key==='-'?1.25:.8);e.preventDefault();}
      return;
    }
    if(!input&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.repeat&&e.key.toLowerCase()==='z'){this.toggleZen();e.preventDefault();return;}
    if(!input&&!e.ctrlKey&&!e.metaKey&&e.key.toLowerCase()==='c'){this.renderer?.focus(this.selectedId,!this.reduceMotion);e.preventDefault();return;}
    if(!input&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&this.selectedId&&this.graph?.byId.get(this.selectedId)?.kind==='note'&&this.adapter.mode!=='demo'){void this.openSelected();e.preventDefault();return;}
    if(e.key==='Escape'&&!this.commands.hidden){this.showCommands(false);this.toolbar.querySelector<HTMLElement>('[data-action=more]')?.focus();e.preventDefault();return;}
    if(e.key==='Escape'){if(this.searchResults.hidden===false){this.searchResults.hidden=true;this.searchInput.focus();}else if(this.panel!=='none')this.closePanel();else if(this.selectedId||this.overview)this.closeInspector();else if(this.immersive)this.toggleImmersion();e.preventDefault();return;}
    if(input)return;if(e.key==='/'){e.preventDefault();this.focusSearch();}else if(e.key==='Home'){e.preventDefault();this.goHome();}else if(e.key==='Backspace'){e.preventDefault();this.goBack();}else if(e.key==='+'||e.key==='='){e.preventDefault();this.zoom(.8);}else if(e.key==='-'){e.preventDefault();this.zoom(1.25);}else if(e.key===' '&&e.target===this.scene){e.preventDefault();this.settings.appearance.paused=!this.settings.appearance.paused;this.updateMotion();this.renderToolbar();this.persistSoon();}
  }
  private persistSoon(){if(this.saveTimer)window.clearTimeout(this.saveTimer);this.saveTimer=window.setTimeout(()=>void this.persistNow(),450);}
  private async persistNow(){if(this.saveTimer)window.clearTimeout(this.saveTimer);this.settings.view={selectedId:this.selectedId,contextFolderId:this.contextFolderId,camera:this.renderer?.getCameraDestination(),filters:structuredClone(this.filters),orbitTime:this.renderer?.getSimulationTime()};try{await this.adapter.saveSettings(this.settings);}catch(e){if(!this.disposed)this.showToast(tr("Impostazioni non salvate: {0}", this.errorMessage(e)));}}
  private showToast(message:string){this.toast.textContent=message;this.toast.hidden=false;this.live.textContent=message;if(this.toastTimer)window.clearTimeout(this.toastTimer);this.toastTimer=window.setTimeout(()=>{this.toast.hidden=true},6500);}
  dispose(){if(this.disposed)return;void this.persistNow();this.disposed=true;this.eventController.abort();this.unsub?.();this.resizeObserver?.disconnect();this.themeObserver?.disconnect();this.cleanupMarkdown?.();if(this.searchTimer)window.clearTimeout(this.searchTimer);if(this.toastTimer)window.clearTimeout(this.toastTimer);this.renderer?.dispose();this.restoreImmersion();this.adapter.dispose();this.root.remove();}
}
