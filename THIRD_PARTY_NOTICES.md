# Componenti e licenze

## Codice distribuito nel plugin

**Three.js 0.180.0**, inclusi OrbitControls: licenza MIT. Copyright © 2010–2025 three.js authors. Testo integrale incluso come `THREE-LICENSE.txt` nel pacchetto del plugin e conservato nel bundle JavaScript tramite gli avvisi legali della build. Fonte della versione: https://github.com/mrdoob/three.js/tree/r180 .

Interfaccia, icone SVG, shader specifici, adattatori, classificazione e layout di VOID Nexus sono implementazioni originali prodotte per questo progetto. Non sono presenti font, immagini, texture fotografiche o servizi remoti di terzi.

## Dipendenze di sviluppo

| Pacchetto | Versione fissata | Uso | Licenza dichiarata |
| --- | --- | --- | --- |
| TypeScript | 5.9.2 | Verifica dei tipi | Apache-2.0 |
| esbuild | 0.25.10 | Bundle del plugin e dell’HTML | MIT |
| obsidian | 1.8.7 | Dichiarazioni delle API host, runtime escluso | MIT |
| @types/three | 0.180.0 | Tipi Three.js | MIT |
| @types/node | 22.18.6 | Script di build e test | MIT |
| Playwright | 1.62.1 | Test del browser | Apache-2.0 |

Il lockfile conserva le versioni transitive. Queste dipendenze di sviluppo non sono distribuite come runtime nel plugin. In Obsidian il modulo `obsidian` è fornito dall’app, non da una copia incorporata.
