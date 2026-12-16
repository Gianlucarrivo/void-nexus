# VOID Nexus

**Esplora il tuo vault di Obsidian come una galassia 3D.** Ogni cartella forma un gruppo di stelle. Ogni stella apre una nota. Le scie luminose seguono i collegamenti da una pagina all’altra.

![Le sei cartelle del vault Atlas attorno al buco nero, con Orizzonte e Grafite](./images/cluster.png)

## Dalla cartella alla nota

Seleziona **Photography** per avvicinarti alle sue 30 note. La mappa rallenta e inquadra anche le stelle delle sottocartelle. Apri **Milky Way** e segui il collegamento a **Star charts** per passare ad **Astronomy**.

![La cartella Photography con elenco, percorso e stelle](./images/photography.png)

| Esplora una cartella | Leggi e segui i link | Cerca in tutto il vault |
|---|---|---|
| ![Cartella aperta](./images/mobile-folder.png) | ![Nota sulla Via Lattea](./images/mobile-note.png) | ![Ricerca di Milky Way](./images/mobile-search.png) |

*Schermate della 0.9.11 con 180 note e 585 collegamenti di esempio. Il tour mostra la 0.8.9, con interfaccia italiana e sottotitoli inglesi.*

[Guarda il tour di 28 secondi](https://cdn.jsdelivr.net/gh/Gianlucarrivo/void-nexus@9f08dc829d7a28002cb9e884100aac0760e038a5/images/void-nexus-tour.mp4)

## Lingua

VOID Nexus segue la lingua scelta in **Obsidian → Impostazioni → Generale**. Con Obsidian in italiano, la mappa e i comandi restano in italiano. Per tutte le altre lingue si usa l’inglese. I testi delle note, i titoli, i nomi delle cartelle e i metadati restano nella lingua originale.

## Inizia da Cluster

Scegli **Apri VOID Nexus** nelle impostazioni del plugin o nella palette dei comandi. Anche l’icona laterale apre Cluster. Trascina per ruotare la galassia. Usa la rotella o due dita per lo zoom. Seleziona una cartella per inquadrarla e vederne il contenuto. Scegli una nota per leggerla, poi usa il pulsante di espansione per avere più spazio.

- Passa il puntatore su una stella o un’etichetta per vedere il percorso e il numero di note o collegamenti.
- **Cerca** trova titoli, alias e percorsi. Premi `/`, scrivi e scegli **Tutti**, **Note** o **Cartelle**. Usa le frecce e Invio per aprire il risultato evidenziato. La × svuota il campo, Esc chiude la ricerca.
- Accanto a **Note** o **Collegamenti**, se ci sono almeno due pagine, scegli la data di modifica (più o meno recenti), il titolo (A–Z o Z–A) oppure **Più collegate**. Il criterio vale per entrambi gli elenchi e viene ricordato su questo dispositivo per il vault. La ricerca mantiene l’ordine di pertinenza. Puoi richiudere **Sottocartelle** per dare spazio alle note. Con **Indietro** ritrovi il punto dell’elenco o della pagina.
- Seleziona il buco nero dalla vista generale per vedere le statistiche. Da un dettaglio, selezionalo per tornare al centro.
- Tocca o fai clic in alto a destra per rivelare **Impostazioni** e premi di nuovo per aprire il pannello. Con la tastiera puoi usare Tab e Invio.
- Dopo una rotazione la camera torna alla vista standard dopo 5 secondi di inattività. Puoi cambiare il tempo o disattivare il rientro in **Navigazione**.
- In **Impostazioni** scegli il profilo grafico, l’aspetto del nucleo e i colori. Al primo avvio trovi **Orizzonte** e **Grafite**. Gli aggiornamenti conservano le scelte salvate. La palette **Grafite** abbina il cielo nero carbone e le stelle neutre a un disco bianco caldo con bordi ambrati in tutti e cinque gli aspetti. Puoi regolare la luminosità dei collegamenti e la velocità dei rocket separatamente. La velocità va dal 5% al 60% e il valore iniziale è 25%.
- **Zen** nasconde i comandi. **Sorvolo** muove la camera dopo un periodo di inattività. Trascina per riprendere il controllo oppure premi `Esc` per uscire.

![Quasar e palette viola nelle impostazioni](./images/quasar-settings.png)

La rotazione rallenta quando selezioni una cartella e rallenta ancora nelle sottocartelle. Su mobile tutte le cartelle si aprono con l’elenco visibile, fin dal primo tocco su un cluster. Tocca il titolo in basso per aprire o richiudere l’elenco. La mappa centra la cartella nello spazio libero e regola lo zoom per includere le note delle sottocartelle. Le stelle dello sfondo si attenuano durante la selezione. Tocca il percorso nella testata del pannello per risalire alle cartelle superiori.

Nelle cartelle grandi, Nexus raduna le note collegate in piccole costellazioni. Passa il puntatore su una stella o sul nome del cluster per vedere la luce propagarsi alle stelle vicine. Con il movimento ridotto l’evidenziazione è immediata. In panoramica, le stelle principali risaltano anche tra note di lunghezza simile. La nota puntata si distingue per il centro bianco e i raggi sottili. Sopra la stella compaiono il titolo e il percorso della cartella. Passando su una sottocartella si illuminano le sue note e si attenuano quelle delle cartelle dello stesso livello. Quando punti una stella, l’orbita delle note si ferma per facilitare il clic. Riparte appena sposti il puntatore fuori dalle stelle. Dentro una cartella, le sottocartelle si illuminano senza espandersi. Aprendole, la mappa le centra allo zoom corrente e si allontana solo se serve per includerle interamente.

I nomi delle cartelle e delle note seguono le stelle durante la rotazione e si spostano gradualmente quando si avvicinano tra loro. Le dimensioni delle stelle rendono più visibili le differenze di lunghezza tra le note. Per nascondere le stelle decorative e le relative code curve, disattiva **Stelle e code dell’orbita esterna** in **Impostazioni → Sfondo**. I rocket tra note collegate hanno comandi separati.

Nel pannello laterale e nella vista espansa puoi leggere titoli, tabelle, elenchi, attività, citazioni, codice ed evidenziazioni in Markdown. Le caselle delle attività sono in sola lettura. Per seguire un collegamento come `[[Piano del progetto|Piano]]` seleziona **Piano**.

Quando leggi una nota, puoi seguire i rimandi nel testo o scegliere una voce in **Collegamenti**. Sulla mappa restano visibili solo i collegamenti in entrata e in uscita della nota selezionata. Aprendo una pagina, la mappa mantiene lo zoom corrente o si allontana per mostrare anche le note collegate in altre cartelle. Puoi regolare lo zoom manualmente. Le stelle mantengono la loro posizione relativa e i rocket si fermano. In **Impostazioni → Cluster**, **Link della pagina selezionata** regola questi raggi anche quando **Luminosità dei collegamenti** è a zero o la rete generale è nascosta. Porta il primo cursore a zero per nascondere anche i raggi della pagina.

## Cartelle visibili

Nella mappa apri **Impostazioni → Cartelle visibili** oppure cerca **VOID Nexus → Cartelle visibili** nella palette dei comandi. Cerca il nome o il percorso di una cartella, usa l’occhio e premi **Applica**. Le sottocartelle, le note e i collegamenti del ramo nascosto vengono esclusi dalla mappa, dalla ricerca e dalle statistiche. Per ripristinare tutto scegli **Mostra tutte → Applica**.

Le preferenze restano sul dispositivo per il singolo vault. Nascondere una cartella nella mappa non limita l’accesso ai suoi file. Dalla 0.9.0 Cluster sostituisce la vecchia vista Orbite anche nelle schede ripristinate.

## Installazione

La [scheda della community](https://community.obsidian.md/plugins/void-nexus) contiene la versione pubblica e il rapporto dei controlli automatici.

### Installazione manuale

Richiede Obsidian 1.8.0 o successivo. Scarica `main.js`, `manifest.json` e `styles.css` dalla [release](https://github.com/Gianlucarrivo/void-nexus/releases/latest). Copia i tre file in `.obsidian/plugins/void-nexus/` nel vault, adattando il percorso se hai personalizzato la cartella di configurazione. Riapri Obsidian e abilita VOID Nexus nei plugin della community.

## Dati e compatibilità

Per costruire la mappa del vault, Nexus percorre la struttura locale delle cartelle, incluse quelle vuote. Cluster indicizza i percorsi Markdown e i collegamenti ed esclude gli allegati. Le modifiche ordinarie aggiornano le voci interessate in memoria. Una rinomina o una modifica alle cartelle può ricostruire l’indice. Cluster legge il testo della nota selezionata e lo mostra con formattazione essenziale. La mappa segue automaticamente le modifiche a note, cartelle e collegamenti. Le anteprime non eseguono HTML o estensioni Markdown di altri plugin.

Le note restano in sola lettura. I dati del plugin possono contenere preferenze, identificativi, percorsi e informazioni di visualizzazione. Dalla 0.8.8 Cluster salva le impostazioni grafiche sul dispositivo tramite le API di Obsidian, separatamente per ogni vault. Al primo avvio le preferenze condivise delle versioni precedenti non vengono importate e restano intatte. Per condividere una segnalazione usa dati di esempio ed escludi i file di configurazione personali.

Il plugin funziona offline, senza account aggiuntivi, telemetria, pubblicità o servizi remoti. La lente completa richiede WebGL 2. In sua assenza Cluster usa una proiezione Canvas semplificata. La versione 0.8.9 è stata verificata in browser e con API Obsidian simulate. Le prestazioni su dispositivi mobili fisici e il comportamento nell’app nativa restano da verificare.

## Sviluppo

Con Node.js 22 o successivo esegui i comandi seguenti dalla radice del repository.

```sh
npm ci
npm run typecheck
npm test
npm run build
```

I file da installare si trovano in `dist/void-nexus/`. Per controllare la stabilità dei getti di Quasar, installa i browser con `npx playwright install chromium webkit` ed esegui `npm run test:jet`.

## Licenza

Copyright © 2026 Gianluca Arrivo. VOID Nexus è distribuito con [GNU GPL versione 3](./LICENSE) (GPL-3.0-only). Le dipendenze storiche Three.js e OrbitControls sono distribuite con licenza MIT. Vedi gli [avvisi di terze parti](./THIRD_PARTY_NOTICES.md).
