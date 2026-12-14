import {webkit} from 'playwright';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
const js=(await build({entryPoints:['src/obsidian/safe-area.ts'],bundle:true,format:'iife',globalName:'area',write:false})).outputFiles[0].text;
const b=await webkit.launch();
try{
 const p=await b.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
 await p.setContent('<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>body{margin:0;--safe-area-inset-top:59px;--safe-area-inset-bottom:34px}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style><iframe srcdoc="<body></body>"></iframe>');
 await p.addStyleTag({path:'styles.css'});
 await p.evaluate(()=>{window.createEl=tag=>document.createElement(tag)});
 await p.addScriptTag({content:js});
 const insets=()=>p.evaluate(()=>['top','right','bottom','left'].map(k=>document.querySelector('iframe').contentDocument.documentElement.style.getPropertyValue('--safe-'+k)));
 await p.evaluate(()=>{window.stopArea=area.watchSafeArea(document.querySelector('iframe'))});
 assert.deepEqual(await insets(),['59px','0px','34px','0px']);
 await p.evaluate(()=>{document.querySelector('iframe').style.cssText="top:61px;height:calc(100% - 100px)";window.dispatchEvent(new Event('resize'))});
 assert.deepEqual(await insets(),['0px','0px','0px','0px']);
 await p.setViewportSize({width:852,height:393});
 await p.evaluate(()=>{document.body.style.cssText='--safe-area-inset-left:59px;--safe-area-inset-right:59px;--safe-area-inset-top:0px;--safe-area-inset-bottom:21px';document.querySelector('iframe').style.cssText='';window.dispatchEvent(new Event('resize'))});
 assert.deepEqual(await insets(),['0px','59px','21px','59px']);
 await p.evaluate(()=>window.stopArea());assert.equal(await p.locator('body>div').count(),0);
 console.log('WebKit iframe · 59/34 px, pannello già protetto 0/0 px, orizzontale 59/59/21 px e rilascio OK');
}finally{await b.close()}
