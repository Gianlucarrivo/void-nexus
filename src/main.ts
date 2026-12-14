import './obsidian/locale-init';
import {tr} from './i18n';
import {Notice,Plugin,PluginSettingTab,Setting,TFolder,type WorkspaceLeaf} from 'obsidian';
import {ClusterView,CLUSTER_VIEW,LEGACY_VIEW,HIDDEN_FOLDERS} from './obsidian/cluster-view';
import {parseHidden,renameHidden} from './cluster/visibility';
import type {ViewAction} from './cluster/source';

class NexusSettingTab extends PluginSettingTab {
  constructor(private readonly nexusPlugin:VoidNexusPlugin){super(nexusPlugin.app,nexusPlugin)}

  getSettingDefinitions(){
    return [{
      name:'VOID Nexus',
      desc:tr('Esplora la mappa delle note e gestisci le cartelle visibili nelle impostazioni di Cluster.'),
      render:(setting:Setting)=>{
        setting.addButton(button=>button.setButtonText(tr('Apri VOID Nexus')).setCta().onClick(()=>{
          void this.nexusPlugin.activateView();
        }));
      }
    }];
  }

  // Older hosts use display() instead of the searchable setting definitions.
  display():void{
    this.containerEl.empty();
    for(const entry of this.getSettingDefinitions()){
      entry.render(new Setting(this.containerEl).setName(entry.name).setDesc(entry.desc));
    }
  }
}

export default class VoidNexusPlugin extends Plugin {
  private opening?:Promise<WorkspaceLeaf>;
  private leaves(){
    return [CLUSTER_VIEW,LEGACY_VIEW].flatMap(type=>this.app.workspace.getLeavesOfType(type));
  }
  onload():void {
    // Restore legacy workspace tabs directly in Cluster, without mounting Orbits.
    for(const type of [CLUSTER_VIEW,LEGACY_VIEW]){
      this.registerView(type,leaf=>new ClusterView(leaf,this,type,paths=>this.applyVisibility(paths)));
    }
    const open=()=>this.activateView();
    this.addRibbonIcon('orbit',tr('Apri VOID Nexus'),()=>{void open()});
    this.addCommand({id:'clusters',name:tr('Apri VOID Nexus'),callback:open});
    this.addCommand({id:'search',name:tr('Cerca cartelle e note'),callback:()=>this.activateView('search')});
    this.addCommand({id:'home',name:tr('Torna al centro'),callback:()=>this.activateView('home')});
    this.addCommand({id:'zen',name:tr('Attiva o disattiva la modalità Zen'),callback:()=>this.activateView('zen')});
    this.addCommand({id:'folders',name:tr('Cartelle visibili'),callback:()=>this.activateView('folders')});
    this.addSettingTab(new NexusSettingTab(this));
    this.registerEvent(this.app.vault.on('rename',(file,oldPath)=>{
      if(!(file instanceof TFolder))return;
      const paths=parseHidden(this.app.loadLocalStorage(HIDDEN_FOLDERS));
      const moved=renameHidden(paths,oldPath,file.path);
      if(moved.some((path,i)=>path!==paths[i])||moved.length!==paths.length){
        this.app.saveLocalStorage(HIDDEN_FOLDERS,moved);
        for(const leaf of this.leaves())if(leaf.view instanceof ClusterView)leaf.view.refreshAfterRename();
      }
    }));
  }

  private applyVisibility(paths:string[]){
    this.app.saveLocalStorage(HIDDEN_FOLDERS,parseHidden(paths));
    for(const leaf of this.leaves())if(leaf.view instanceof ClusterView)leaf.view.rebuild();
  }
  private async openLeaf():Promise<WorkspaceLeaf>{
    const existing=this.leaves()[0];
    if(existing)return existing;
    const leaf=this.app.workspace.getLeaf('tab');
    await leaf.setViewState({type:CLUSTER_VIEW,active:true});
    return leaf;
  }
  async activateView(action?:ViewAction):Promise<void>{
    try{
      const leaf=await (this.opening??=this.openLeaf());
      await this.app.workspace.revealLeaf(leaf);
      if(leaf.view instanceof ClusterView){
        leaf.view.contentEl.ownerDocument.defaultView?.focus();
        if(action)leaf.view.navigate(action);
      }
    }catch{new Notice(tr('Impossibile aprire Cluster.'))}
    finally{this.opening=undefined}
  }
  onunload():void{
    for(const leaf of this.leaves())if(leaf.view instanceof ClusterView)leaf.view.disposeView();
  }
}
