# VOID Nexus

**Explore your Obsidian vault as a 3D galaxy.** Folders form clusters, stars open notes, and moving trails trace the links between them. The map updates as you write and works offline.

![Six folders orbiting the black hole in the Atlas sample vault with Horizon and Graphite](./images/cluster.png)

## From a photo to a star chart

Select **Photography** to bring all 30 notes into view, including the ones in subfolders. The cluster slows down so you can pick a star. Open **Milky Way**, then follow **Star charts** to a note in **Astronomy**.

![Photography in focus with its folder path, two subfolders and a list of notes](./images/photography.png)

| Browse a folder | Read and follow links | Search across folders |
|---|---|---|
| ![Open folder on mobile](./images/mobile-folder.png) | ![Milky Way note on mobile](./images/mobile-note.png) | ![Mobile search results for Milky Way](./images/mobile-search.png) |

*Screenshots from 0.9.11 with 180 sample notes and 585 links. The silent tour shows 0.8.9 with Italian controls and English captions.*

**[Watch the 28-second tour](https://cdn.jsdelivr.net/gh/Gianlucarrivo/void-nexus@9f08dc829d7a28002cb9e884100aac0760e038a5/images/void-nexus-tour.mp4)** · [Download MP4](https://raw.githubusercontent.com/Gianlucarrivo/void-nexus/9f08dc829d7a28002cb9e884100aac0760e038a5/images/void-nexus-tour.mp4) · [Guida in italiano](https://github.com/Gianlucarrivo/void-nexus/blob/main/README.it.md)

## Language

VOID Nexus follows the language you choose in **Obsidian → Settings → General**. If you choose Italian, the map and command palette use Italian. All other languages use English. The plugin leaves your note text, titles, folder names and metadata as written.

## Find your way around

Choose **Open Void Nexus** in the plugin settings or command palette. The ribbon icon opens the same map. Your top-level folders appear as clusters. Each star represents a Markdown note, and its size reflects the file size. Trails travel along links between notes.

- **Explore** by dragging to rotate and scrolling or pinching to zoom. Select a folder to bring it closer while the others fade.
- **Read** by selecting a star. Expand the page for more room or choose a linked note to move to its cluster.
- Hover over a star or label to see its location and the number of notes or links.
- **Search** with `/` or the field at the top. Type part of a title, alias, or path and choose **All**, **Notes**, or **Folders**. Use the arrow keys and Enter to open the highlighted result. The × clears the field. Escape closes search.
- Next to **Notes** or **Links**, lists with at least two pages can be sorted by modification date, title in either direction, or **Most linked**. Both lists share the order saved locally for this vault. Search keeps its relevance ranking. Collapse **Subfolders** to make room for notes. **Back** restores your place in the list or page.
- **Return** by selecting the black hole. From the overview, select it again for note counts and the most connected pages.

Selecting a cluster slows its rotation. Subfolders move more slowly still. On mobile, every folder opens with its contents visible, starting with the first cluster you tap. Tap the folder title to collapse or reopen the list. The camera centers the selected folder in the visible area and adapts the zoom to fit all its notes, including those in subfolders. Background stars fade during selection. Use the clickable path in the panel header to move up the folder tree.

Within large folders, Nexus groups linked notes into small constellations. Hover over a star or cluster name to watch light travel to nearby stars. With reduced motion, the highlight appears immediately. In the overview, leading stars stand out even for notes of similar length. A white centre and fine rays mark the note under the pointer. Its title and folder path appear above the star. Hovering over a subfolder lights its notes and dims its sibling folders. Pointing at a star holds the notes in place until the pointer moves away. Inside a folder, hovering over a subfolder changes the light without expanding the group. Opening it centers the view at the current zoom, zooming out only when needed to fit its contents.

Folder and note labels follow their stars as you rotate the map. When two names get close, they move apart gradually. Star sizes make differences in note length easier to see. To hide the decorative stars and their curved trails, turn off **Outer orbit stars and trails** in **Settings → Background**. Rockets between linked notes have their own controls.

Both the side panel and the expanded reader display Markdown headings, tables, lists, task checkboxes, quotes, code and highlights. Task checkboxes are read-only. Follow a link such as `[[Project plan|Plan]]` by selecting **Plan**.

While reading, follow internal links in the preview or choose a note from **Links**. The map shows only the selected note’s incoming and outgoing links. Opening a page keeps the current zoom or zooms out to fit linked notes across folders. You can still zoom manually. Stars keep their relative positions and rockets pause. Under **Settings → Cluster**, **Selected page links** adjusts these rays even when **Link brightness** is zero or the general network is hidden. Set **Selected page links** to zero to hide the rays too.

## Choose visible folders

Open **Settings → Visible folders** on the map or run **VOID Nexus → Visible folders** from the command palette. Search by folder name or path, toggle the eye for each folder and select **Apply**. Hiding a folder also hides its subfolders, notes and links from the graph, search and statistics. **Show all → Apply** restores every folder.

These preferences are local to the vault on this device. They change what you see in Nexus. They do not restrict access to files or alter the vault. As of 0.9.0, Cluster replaces the old Orbits view, including in restored tabs.

## Make the map yours

Click or tap the top-right corner once to reveal **Settings**, then again to open it. Combine five black hole styles with eleven color palettes. New installations start with **Horizon** and **Graphite**, a warm-white disk with amber edges against a charcoal sky. Updates keep your saved choices. Adjust star density, cloud cover, orbital speed and the number and speed of the moving trails. You can hide the link lines and keep the trails. Under **Rockets**, set the speed from 5% to 60%. The default is 25%.

![Quasar with the purple palette and appearance controls](./images/quasar-settings.png)

**Zen** hides the controls. **Flyover** starts a slow camera flyover after an idle period. Drag to take over at the current angle and zoom, or press `Esc` to exit. After a manual rotation the camera normally returns to the standard view after five seconds. Change the delay or turn it off under **Navigation**.

## Local data and compatibility

VOID Nexus runs offline. It has no telemetry, ads, or external account requirement. To draw the whole vault, Nexus traverses the local folder tree, including empty folders. Cluster indexes Markdown paths and resolved links. It skips attachments. Routine edits update the affected entries in memory. A folder change or rename can rebuild the tree. It reads a note’s text when you select it and shows a basic Markdown preview. The map updates automatically when notes, folders, or links change.

Your notes stay unchanged. Nexus stores hidden folder paths locally. Settings from previous versions are left in place. Since 0.8.8, Cluster saves visual preferences separately for each vault on the device. Earlier shared preferences remain untouched and are not imported automatically.

Requires Obsidian 1.8.0 or later. Cluster uses WebGL 2 for the full lens effect and falls back to a simpler Canvas view. The walkthrough and screenshots were captured with simulated Obsidian APIs using sample data. Mobile screenshots use a phone-sized viewport.

## Install and build

Open [VOID Nexus in the community directory](https://community.obsidian.md/plugins/void-nexus). For manual installation, copy `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/Gianlucarrivo/void-nexus/releases/latest) into `.obsidian/plugins/void-nexus/` in your vault. Adjust the path if you use a custom configuration folder. Restart Obsidian and enable VOID Nexus in Community plugins.

To build from source, use Node.js 22 or later from the repository root.

```sh
npm ci
npm run typecheck
npm test
npm run build
```

The plugin files are in `dist/void-nexus/`. To test the Quasar jets, run `npx playwright install chromium webkit` and then `npm run test:jet`.

## Verify a release

Starting with 0.8.11, maintainers can run the manual workflow on a published tag with `gh workflow run attest.yml --ref 0.9.11`. It rebuilds the tagged code, runs the tests and compares all three files with the release before requesting GitHub attestations. It cannot publish a release or replace its files.

To verify a downloaded file, run `gh attestation verify main.js --repo Gianlucarrivo/void-nexus`. Repeat for `styles.css` and `manifest.json`.

## License

Copyright © 2026 Gianluca Arrivo. VOID Nexus is licensed under [GPL-3.0-only](./LICENSE). The legacy Three.js and OrbitControls source dependencies are covered by the MIT license. See [third-party notices](./THIRD_PARTY_NOTICES.md).
