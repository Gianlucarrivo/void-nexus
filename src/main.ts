import './obsidian/locale-init';
import {tr} from './i18n';
import { ItemView, Notice, Plugin, PluginSettingTab, Setting, type WorkspaceLeaf } from 'obsidian';
import { ClusterView, CLUSTER_VIEW } from './obsidian/cluster-view';
import { NexusApp } from './ui';
import { ObsidianAdapter } from './obsidian/adapter';

export const NEXUS_VIEW = 'void-nexus-view';

class NexusView extends ItemView {
  nexus?: NexusApp;
  private adapter?: ObsidianAdapter;

  constructor(leaf: WorkspaceLeaf, private readonly plugin: VoidNexusPlugin) { super(leaf); }
  getViewType(): string { return NEXUS_VIEW; }
  getDisplayText(): string { return 'VOID Nexus'; }
  getIcon(): string { return 'orbit'; }

  async onOpen(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.addClass('void-nexus-view');
    this.adapter = new ObsidianAdapter(this.app, this.plugin);
    this.nexus = new NexusApp(this.contentEl, this.adapter);
    try {
      await this.nexus.start();
    } catch (error) {
      this.nexus.dispose();
      this.nexus = undefined;
      this.adapter.dispose();
      this.adapter = undefined;
      this.contentEl.empty();
      const message = this.contentEl.createEl('p');
      message.textContent = error instanceof Error ? error.message : tr('Non riesco ad aprire VOID Nexus.');
      const button = this.contentEl.createEl('button', { text: tr('Riprova') });
      button.addEventListener('click', () => { void this.onOpen(); }, { once: true });
    }
  }

  async onClose(): Promise<void> {
    this.nexus?.dispose();
    this.adapter?.dispose();
    this.nexus = undefined;
    this.adapter = undefined;
    this.contentEl.empty();
    this.contentEl.removeClass('void-nexus-view');
  }
}

class NexusSettingTab extends PluginSettingTab {
  constructor(private readonly nexusPlugin: VoidNexusPlugin) { super(nexusPlugin.app, nexusPlugin); }
  // Indexed by Obsidian 1.13+. display() also supports older hosts.
  getSettingDefinitions() {
    return [{
      name:tr('Personalizza l’universo'),
      desc:tr('Ordine e colori degli anelli, stelle, orbite e qualità grafica.'),
      action:()=>{ void this.openPreferences(); }
    }];
  }
  private async openPreferences() {
    const view=await this.nexusPlugin.activateView();
    view?.nexus?.openSettings();
  }
  display(): void {
    const [entry]=this.getSettingDefinitions();
    this.containerEl.empty();
    this.containerEl.createEl('p', { text: tr('Anelli, aspetto, universo, movimento e accessibilità si regolano nella vista Nexus, con anteprima immediata.') });
    new Setting(this.containerEl).setName(entry.name).setDesc(entry.desc).addButton(button => button.setButtonText(tr('Apri impostazioni')).onClick(entry.action));
    this.containerEl.createEl('p', { text: tr('Nexus legge i file locali e salva soltanto le proprie preferenze. La compatibilità su dispositivo fisico va verificata per questa versione.') });
  }
}

export default class VoidNexusPlugin extends Plugin {
  async onload(): Promise<void> {
    this.registerView(NEXUS_VIEW, leaf => new NexusView(leaf, this));
    this.registerView(CLUSTER_VIEW,leaf=>new ClusterView(leaf,this));
    this.addCommand({id:'clusters',name:tr('Apri Cluster'),callback:async()=>{
      try{
        let leaf=this.app.workspace.getLeavesOfType(CLUSTER_VIEW)[0];
        if(!leaf){leaf=this.app.workspace.getLeaf('tab');await leaf.setViewState({type:CLUSTER_VIEW,active:true})}
        await this.app.workspace.revealLeaf(leaf);
      }catch{new Notice(tr('Impossibile aprire Cluster.'))}
    }});
    this.addRibbonIcon('orbit', tr('Apri VOID Nexus'), () => { void this.activateView(); });
    this.addCommand({ id: 'open', name: tr('Apri universo'), callback: () => { void this.activateView(); } });
    this.addCommand({ id: 'search', name: tr('Cerca cartelle e pagine'), callback: async () => { (await this.activateView())?.nexus?.focusSearch(); } });
    this.addCommand({ id: 'home', name: tr('Torna a VOID'), callback: async () => { (await this.activateView())?.nexus?.goHome(); } });
    this.addCommand({ id: 'zen', name: tr('Attiva o disattiva la modalità Zen'), callback: async () => { (await this.activateView())?.nexus?.toggleZen(); } });
    this.addCommand({ id: 'immersion', name: tr('Attiva o disattiva immersione'), callback: async () => { (await this.activateView())?.nexus?.toggleImmersion(); } });
    this.addSettingTab(new NexusSettingTab(this));
  }

  async activateView(): Promise<NexusView | null> {
    try {
      let leaf = this.app.workspace.getLeavesOfType(NEXUS_VIEW)[0];
      if (!leaf) {
        leaf = this.app.workspace.getLeaf('tab');
        await leaf.setViewState({ type: NEXUS_VIEW, active: true });
      }
      await this.app.workspace.revealLeaf(leaf);
      return leaf.view instanceof NexusView ? leaf.view : null;
    } catch (error) {
      new Notice(error instanceof Error ? error.message : tr('Non riesco ad aprire VOID Nexus. Riprova dalla palette comandi.'));
      return null;
    }
  }

  onunload(): void {
    for(const leaf of this.app.workspace.getLeavesOfType(CLUSTER_VIEW)){
      if(leaf.view instanceof ClusterView)leaf.view.disposeView();
    }
    // Dispose view-owned resources without destroying saved workspace leaves.
    for (const leaf of this.app.workspace.getLeavesOfType(NEXUS_VIEW)) {
      if (leaf.view instanceof NexusView) leaf.view.nexus?.dispose();
    }
  }
}
