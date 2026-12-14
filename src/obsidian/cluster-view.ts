import {tr,language} from '../i18n';
import {makeElement} from '../dom';
import {mountCluster} from './mount-cluster';
import {watchSafeArea} from './safe-area';
import {ItemView, Platform, type Plugin, type WorkspaceLeaf} from 'obsidian';
import {ObsidianAdapter} from './adapter';
import type {VaultSnapshot} from '../types';
import {parseHidden} from '../cluster/visibility';
import type {Source,ViewAction} from '../cluster/source';

declare const __CLUSTER_HTML__:string;
export const LEGACY_VIEW='void-nexus-view';
export const HIDDEN_FOLDERS='void-nexus-cluster-hidden-folders';
export const CLUSTER_VIEW='void-nexus-cluster';

/** This view has its own canvas, styles, input and frame lifetime. No file data is
 * interpolated in the HTML or script. Only the selected Markdown is read. */
export class ClusterView extends ItemView {
 private adapter?:ObsidianAdapter;
 private frame?:HTMLIFrameElement;
 private stopInsets?:()=>void;
 private latest?:VaultSnapshot;
 private unsubscribe?:()=>void;
 private current?:VaultSnapshot;
 private activeSource?:Source;
 private pending?:ViewAction;
 private renamed=false;
 constructor(leaf:WorkspaceLeaf,private plugin:Plugin,private typeId:string,private saveHidden:(paths:string[])=>void){super(leaf)}
 getViewType(){return this.typeId}
 navigate(action:ViewAction){
   if(this.activeSource?.navigate)this.activeSource.navigate(action);
   else this.pending=action;
 }
 refreshAfterRename(){this.renamed=true}
 rebuild(){
   const snapshot=this.latest??this.current;
   if(snapshot&&this.adapter)this.mount(snapshot,this.adapter,this.activeSource?.selected);
 }
 getDisplayText(){return 'VOID Nexus · Cluster'}
 getIcon(){return 'orbit'}
 async onOpen(){
   this.disposeView();
   const adapter=this.adapter=new ObsidianAdapter(this.app,this.plugin,true);
   this.contentEl.addClass('vn-cluster-host');
   try{
    const snapshot=await adapter.load();
    if(this.adapter!==adapter)return;
    this.unsubscribe=adapter.subscribe(next=>{
      this.latest=next;
      if(this.renamed){this.renamed=false;this.rebuild();return}
      const button=this.frame?.contentDocument?.querySelector<HTMLButtonElement>('#refresh-map');
      if(button)button.hidden=false;
    });
    this.mount(snapshot,adapter);
   }catch{
    if(this.adapter!==adapter)return;
    this.disposeView();
    this.contentEl.textContent=tr('Impossibile leggere la mappa. Riapri la vista Cluster.');
   }
 }
 private mount(snapshot:VaultSnapshot,adapter:ObsidianAdapter,selected?:string){
   this.latest=undefined;
   this.current=snapshot;
   const source:Source={
     hiddenFolders:parseHidden(this.app.loadLocalStorage(HIDDEN_FOLDERS)),
     saveHiddenFolders:this.saveHidden,
     language,
     loadVisuals:():unknown=>this.app.loadLocalStorage('void-nexus-cluster3-visual'),
     saveVisuals:value=>this.app.saveLocalStorage('void-nexus-cluster3-visual',{...value}),
     webkit:Platform.isIosApp||Platform.isSafari,
     vaultName:this.app.vault.getName(),
     snapshot:{notes:snapshot.notes.filter(n=>!n.isAttachment),folders:snapshot.folders},
     resolveLink:(path,from)=>this.app.metadataCache.getFirstLinkpathDest(path,from)?.path,
     read:id=>adapter.readNote(id),selected
   };
   this.activeSource=source;
   const frame=this.frame=makeElement('iframe',this.contentEl.ownerDocument);
   frame.title='VOID Nexus · Cluster';
   frame.classList.add('vn-cluster-frame');
   frame.onload=()=>{
     if(this.frame!==frame||this.adapter!==adapter||!frame.contentWindow||!frame.contentDocument)return;
     const doc=frame.contentDocument;
     this.stopInsets?.();this.stopInsets=watchSafeArea(frame);
     frame.contentWindow.nexusSource=source;
     mountCluster(frame.contentWindow);
     if(this.pending){const action=this.pending;this.pending=undefined;source.navigate?.(action)}
     const refresh=makeElement('button',doc);refresh.id='refresh-map';refresh.textContent=tr('Aggiorna mappa');
     refresh.hidden=!this.latest;
     refresh.onclick=()=>{if(this.latest&&this.adapter===adapter)this.mount(this.latest,adapter,source.selected)};
     doc.body.append(refresh);
   };
   frame.srcdoc=__CLUSTER_HTML__;
   this.contentEl.replaceChildren(frame);
 }
 disposeView(){
   this.unsubscribe?.();this.unsubscribe=undefined;
   this.stopInsets?.();this.stopInsets=undefined;
   this.adapter?.dispose();this.adapter=undefined;
   this.latest=undefined;this.current=undefined;this.activeSource=undefined;this.pending=undefined;this.renamed=false;
   if(this.frame)this.frame.onload=null;
   this.frame=undefined;this.contentEl.replaceChildren();this.contentEl.removeClass('vn-cluster-host');
 }
 async onClose(){this.disposeView()}
}
