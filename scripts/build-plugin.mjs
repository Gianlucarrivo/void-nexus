import {build} from 'esbuild';
import {mkdir,readFile,copyFile} from 'node:fs/promises';
const out='dist/void-nexus';
await mkdir(out,{recursive:true});
const css=await readFile('src/cluster/style.css','utf8');
const shell=await readFile('src/cluster/index.html','utf8');
const viewHTML=shell.replace('/*css*/',()=>css).replace('<!--demo-entry-->','');
// Compile a normal JS function at build time. Its locals belong to the pane,
// including all DOM constructors used for instanceof and every timer.
// Read viewport dimensions lazily so resizing does not require remounting.
const props=['document','innerWidth','innerHeight','devicePixelRatio','location',
 'performance','Node','Element','HTMLOptionElement',
 'HTMLInputElement','HTMLSelectElement','HTMLButtonElement','HTMLCanvasElement',
 'HTMLElement','PointerEvent','KeyboardEvent','MutationObserver','AbortController','Option','Path2D'];
const methods=['setInterval','clearInterval','setTimeout','clearTimeout','matchMedia','requestAnimationFrame'];
const view=await build({
 entryPoints:['src/cluster/main.ts'],format:'iife',bundle:true,write:false,target:'es2022',
 define:Object.fromEntries(props.map(name=>[name,'window.'+name])),
 banner:{js:'export function mountCluster(window) {\n'+methods.map(name=>'const '+name+' = window.'+name+'.bind(window);').join('\n')},
 footer:{js:'}'}
});
const clusterFactory={
 name:'cluster-factory',
 setup(builder){
  builder.onResolve({filter:/^\.\/mount-cluster$/},()=>({path:'mount-cluster',namespace:'cluster'}));
  builder.onLoad({filter:/.*/,namespace:'cluster'},()=>({contents:view.outputFiles[0].text,loader:'js'}));
 }
};
const license=await readFile('node_modules/three/LICENSE','utf8');
const markedLicense=await readFile('node_modules/marked/LICENSE.md','utf8');
const manifest=JSON.parse(await readFile('manifest.json','utf8'));
await build({
 entryPoints:['src/main.ts'],bundle:true,format:'cjs',platform:'browser',target:'es2022',
 external:['obsidian'],outfile:out+'/main.js',legalComments:'eof',
 banner:{js:`/*! VOID Nexus ${manifest.version} | GPL-3.0-only
Includes Three.js and OrbitControls, distributed under the following license.
${license}
Includes Marked.
${markedLicense}*/`},
 plugins:[clusterFactory],define:{__CLUSTER_HTML__:JSON.stringify(viewHTML)}
});
for(const file of ['manifest.json','styles.css','LICENSE','THIRD_PARTY_NOTICES.md'])await copyFile(file,out+'/'+file);
await copyFile('node_modules/three/LICENSE',out+'/THREE-LICENSE.txt');
