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
      message.textContent = error instanceof Error ? error.message : 'Non riesco ad aprire VOID Nexus.';
      const button = this.contentEl.createEl('button', { text: 'Riprova' });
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
  display(): void {
    this.containerEl.empty();
    new Setting(this.containerEl).setName('VOID Nexus').setHeading();
    this.containerEl.createEl('p', { text: 'Anelli, aspetto, universo, movimento e accessibilità si regolano nella vista Nexus, con anteprima immediata.' });
    new Setting(this.containerEl).setName('Personalizza l’universo').setDesc('Ordine e colori degli anelli, stelle, orbite e qualità grafica.').addButton(button => button.setButtonText('Apri impostazioni').onClick(async () => {
      const view = await this.nexusPlugin.activateView();
      // The same settings surface serves desktop, mobile and this native entry point.
      view?.nexus?.openSettings();
    }));
    this.containerEl.createEl('p', { text: 'Nexus legge i file locali e salva soltanto le proprie preferenze. La compatibilità su dispositivo fisico va verificata per questa versione.' });
  }
}

export default class VoidNexusPlugin extends Plugin {
  async onload(): Promise<void> {
    this.registerView(NEXUS_VIEW, leaf => new NexusView(leaf, this));
    this.registerView(CLUSTER_VIEW,leaf=>new ClusterView(leaf,this));
    this.addCommand({id:'clusters',name:'Apri Cluster',callback:async()=>{
      try{
        let leaf=this.app.workspace.getLeavesOfType(CLUSTER_VIEW)[0];
        if(!leaf){leaf=this.app.workspace.getLeaf('tab');await leaf.setViewState({type:CLUSTER_VIEW,active:true})}
        await this.app.workspace.revealLeaf(leaf);
      }catch{new Notice('Impossibile aprire Cluster.')}
    }});
    this.addRibbonIcon('orbit', 'Apri VOID Nexus', () => { void this.activateView(); });
    this.addCommand({ id: 'open', name: 'Apri universo', callback: () => { void this.activateView(); } });
    this.addCommand({ id: 'search', name: 'Cerca cartelle e pagine', callback: async () => { (await this.activateView())?.nexus?.focusSearch(); } });
    this.addCommand({ id: 'home', name: 'Torna a VOID', callback: async () => { (await this.activateView())?.nexus?.goHome(); } });
    this.addCommand({ id: 'zen', name: 'Attiva o disattiva la modalità Zen', callback: async () => { (await this.activateView())?.nexus?.toggleZen(); } });
    this.addCommand({ id: 'immersion', name: 'Attiva o disattiva immersione', callback: async () => { (await this.activateView())?.nexus?.toggleImmersion(); } });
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
      new Notice(error instanceof Error ? error.message : 'Non riesco ad aprire VOID Nexus. Riprova dalla palette comandi.');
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
