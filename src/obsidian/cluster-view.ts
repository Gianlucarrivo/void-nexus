import {watchSafeArea} from './safe-area';
import {ItemView, type Plugin, type WorkspaceLeaf} from 'obsidian';
import {ObsidianAdapter} from './adapter';
import type {VaultSnapshot} from '../types';
import type {Source} from '../cluster/source';

declare const __CLUSTER_HTML__:string, __CLUSTER_CODE__:string;
export const CLUSTER_VIEW='void-nexus-cluster';

/** This view has its own canvas, styles, input and frame lifetime. No file data is
 * interpolated in the HTML or script. Only the selected Markdown is read. */
export class ClusterView extends ItemView {
 private adapter?:ObsidianAdapter;
 private frame?:HTMLIFrameElement;
 private stopInsets?:()=>void;
 private latest?:VaultSnapshot;
 private unsubscribe?:()=>void;
 constructor(leaf:WorkspaceLeaf,private plugin:Plugin){super(leaf)}
 getViewType(){return CLUSTER_VIEW}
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
      const button=this.frame?.contentDocument?.querySelector<HTMLButtonElement>('#refresh-map');
      if(button)button.hidden=false;
    });
    this.mount(snapshot,adapter);
   }catch{
    if(this.adapter!==adapter)return;
    this.disposeView();
    this.contentEl.textContent='Impossibile leggere la mappa. Riapri la vista Cluster.';
   }
 }
 private mount(snapshot:VaultSnapshot,adapter:ObsidianAdapter,selected?:string){
   this.latest=undefined;
   const source:Source={
     vaultName:this.app.vault.getName(),
     snapshot:{notes:snapshot.notes.filter(n=>!n.isAttachment),folders:snapshot.folders},
     read:id=>adapter.readNote(id),selected
   };
   const frame=this.frame=document.createElement('iframe');
   frame.title='VOID Nexus · Cluster';
   frame.style.cssText='display:block;width:100%;height:100%;border:0;background:#030406';
   frame.onload=()=>{
     if(this.frame!==frame||this.adapter!==adapter||!frame.contentWindow||!frame.contentDocument)return;
     const doc=frame.contentDocument;
     this.stopInsets?.();this.stopInsets=watchSafeArea(frame);
     frame.contentWindow.nexusSource=source;
     const script=doc.createElement('script');script.textContent=__CLUSTER_CODE__;doc.body.append(script);
     const refresh=doc.createElement('button');refresh.id='refresh-map';refresh.textContent='Aggiorna mappa';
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
   this.latest=undefined;
   if(this.frame)this.frame.onload=null;
   this.frame=undefined;this.contentEl.replaceChildren();this.contentEl.removeClass('vn-cluster-host');
 }
 async onClose(){this.disposeView()}
}
