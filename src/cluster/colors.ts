import {tr} from '../i18n';
// Display accents remain legible on dark surfaces. Disk values are linear emission
// weights, independent of the neutral starlight and Graphite sky.
export const aspects=[
 {name:tr('Orizzonte'),accent:'#ffdfb4',edge:'#c48760'},
 {name:tr('Boreale'),accent:'#ffdaed',edge:'#a286bf'},
 {name:'Quasar',accent:'#d6c6ff',edge:'#8974cb'},
 {name:tr('Eclissi'),accent:'#ffc4a5',edge:'#bd6458'},
 {name:tr('Platino'),accent:'#e3ecff',edge:'#879db7'}
];
function swatch(name:string,title:string,chip:string,rim:string,jet:string){
 return {name,title,chip,rim,jet};
}
// Keep the stored IDs stable. Warm cores and cooler fringes share a charcoal sky.
export const graphiteTone=10;
export const tones=[
 swatch(tr('Originale'),tr('Originale'),'#ffffff','#ffffff','#dcdcff'),
 swatch(tr('Bianco'),tr('Perla'),'#fff9ef','#aab8ca','#e8f4ff'),
 swatch(tr('Oro'),tr('Elio'),'#ffdb91','#c0874d','#ffedc5'),
 swatch(tr('Ambra'),tr('Vespro'),'#ffb784','#b36154','#ffddd0'),
 swatch(tr('Rosso'),'Antares','#ff968a','#ad4654','#ffcbaf'),
 swatch(tr('Rosa'),tr('Peonia'),'#ffafcc','#af678b','#ffdae3'),
 swatch(tr('Viola'),tr('Iride'),'#d2afff','#8067b1','#dbceff'),
 swatch(tr('Azzurro'),tr('Sirio'),'#9ecfff','#547fb7','#c7edff'),
 swatch(tr('Turchese'),tr('Laguna'),'#8ce9e5','#4a8899','#b2f6ec'),
 swatch(tr('Smeraldo'),tr('Selva'),'#95efbf','#51887a','#cef5d9'),
 swatch(tr('Grafite'),tr('Grafite'),'#ffe9c9','#cf9565','#fff2da')
];
const channels=(hex:string)=>hex.match(/[0-9a-f]{2}/gi)!.map(x=>parseInt(x,16));
const rgb=(hex:string)=>channels(hex).map(x=>x/255);
function mix(a:string,b:string,f:number){
 const other=channels(b);
 return '#'+channels(a).map((v,i)=>Math.round(v+(other[i]-v)*f).toString(16).padStart(2,'0')).join('');
}
const themes=aspects.map((a,i)=>tones.map((v,j)=>{
 const sky='#202021',star='#eaeaea',line='#a3a3a3',graphite=j===graphiteTone;
 const chip=j?v.chip:a.accent,rim=j?v.rim:a.edge,jet=j?v.jet:'#d3c6ff';
 const accent=graphite?'#fffdf8':mix(chip,'#ffffff',.54);
 const bright=rgb(chip),peak=Math.max(...bright);
 const disk=graphite?[[1,.79,.555],[1,.81,.62],[1,.74,.52],[1,.69,.45],[1,.86,.72]][i]
   :bright.map(c=>Math.pow(c/peak,1.82));
 const outer=graphite?[.86,.50,.29]:rgb(rim).map(c=>c**1.58);
 // Boreal uses the same inner/outer pigments as the disk. In Graphite
 // the sky stays achromatic behind its warm core.
 const curtain=graphite?[.86,.86,.86]:disk.map(v=>v**.86);
 const veil=graphite?[.71,.71,.71]:outer.map(v=>v**.76);
 return {sky,star,line,chip,rim,jet,accent,graphite,disk,outer,curtain,veil,
  mist:rgb(sky),beam:rgb(jet),halo:rgb(rim)};
}));
export const palette=(aspect:number,tone:number)=>themes[aspect][tone];
