import {build} from 'esbuild';
import {mkdir,readFile,copyFile} from 'node:fs/promises';
const out='dist/void-nexus';
await mkdir(out,{recursive:true});
const css=await readFile('src/cluster/style.css','utf8');
const shell=await readFile('src/cluster/index.html','utf8');
const viewHTML=shell.replace('/*css*/',()=>css).replace('<script>/*code*/</script>','');
const view=await build({entryPoints:['src/cluster/main.ts'],format:'iife',bundle:true,write:false,target:'es2022'});
const license=await readFile('node_modules/three/LICENSE','utf8');
const manifest=JSON.parse(await readFile('manifest.json','utf8'));
await build({
 entryPoints:['src/main.ts'],bundle:true,format:'cjs',platform:'browser',target:'es2022',
 external:['obsidian'],outfile:out+'/main.js',legalComments:'eof',
 banner:{js:`/*! VOID Nexus ${manifest.version} | GPL-3.0-only
Includes Three.js and OrbitControls, distributed under the following license.
${license}*/`},
 define:{__CLUSTER_HTML__:JSON.stringify(viewHTML),__CLUSTER_CODE__:JSON.stringify(view.outputFiles[0].text)}
});
for(const file of ['manifest.json','styles.css','LICENSE','THIRD_PARTY_NOTICES.md'])await copyFile(file,out+'/'+file);
await copyFile('node_modules/three/LICENSE',out+'/THREE-LICENSE.txt');
