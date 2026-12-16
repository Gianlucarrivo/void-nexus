import {tr} from '../i18n';

// The two sky pigments belong to the gas, independently of the light
// emitted by the disk. In Original each style has its own pair.
export const aspects=[
 {name:tr('Orizzonte'),accent:'#ffdfb4',edge:'#c48760',cloud:'#9da5d0',haze:'#c08c80'},
 {name:tr('Boreale'),accent:'#f2d9e7',edge:'#9f879e',cloud:'#b6a2d0',haze:'#cb9f87'},
 {name:'Quasar',accent:'#ded6f1',edge:'#9188ae',cloud:'#a1c8cc',haze:'#ae7e91'},
 {name:tr('Eclissi'),accent:'#f7c7a8',edge:'#b67860',cloud:'#c78d87',haze:'#857ea9'},
 {name:tr('Platino'),accent:'#e3ecf7',edge:'#889caf',cloud:'#d4b69c',haze:'#788baa'}
];
function swatch(name:string,title:string,chip:string,rim:string,jet:string,cloud:string,haze:string){
 return {name,title,chip,rim,jet,cloud,haze};
}
// Preserve palette indices in saved views. Reserve the bright, nearly
// white shades for the hottest gas and keep the cooler edges subdued.
export const graphiteTone=10;
export const tones=[
 swatch(tr('Originale'),tr('Originale'),'#ffffff','#ffffff','#e6def4','#ffffff','#ffffff'),
 swatch(tr('Bianco'),tr('Perla'),'#fff9ef','#acb4c3','#f0f3ff','#a5b4ce','#ba899a'),
 swatch(tr('Oro'),tr('Elio'),'#ffe3af','#bc9063','#fff0d4','#a99acb','#c09871'),
 swatch(tr('Ambra'),tr('Vespro'),'#ffcea8','#b47960','#ffe2ce','#8ea8c7','#c18b88'),
 swatch(tr('Rosso'),'Antares','#f8b8a8','#ac615a','#ffded2','#d3ac83','#916f92'),
 swatch(tr('Rosa'),tr('Peonia'),'#f7c9d1','#ab7985','#ffe6ea','#98abc7','#c4977b'),
 swatch(tr('Viola'),tr('Iride'),'#dccaf3','#8e7baa','#ebe2ff','#c0929f','#829eb7'),
 swatch(tr('Azzurro'),tr('Sirio'),'#bcd9f5','#738fac','#deeeff','#c6a69e','#788cb6'),
 swatch(tr('Turchese'),tr('Laguna'),'#b6dfdd','#6b9396','#dff3ed','#b3a5cc','#b78873'),
 swatch(tr('Smeraldo'),tr('Selva'),'#bfdcc5','#748f80','#e5f1df','#c8ac83','#7b8fa0'),
 swatch(tr('Grafite'),tr('Grafite'),'#ffe9c9','#cf9565','#fff2da','#dbdbdb','#b5b5b5')
];
const channels=(hex:string)=>hex.match(/[0-9a-f]{2}/gi)!.map(x=>parseInt(x,16));
const rgb=(hex:string)=>channels(hex).map(x=>x/255);
function mix(a:string,b:string,f:number){
 const other=channels(b);
 return '#'+channels(a).map((v,i)=>Math.round(v+(other[i]-v)*f).toString(16).padStart(2,'0')).join('');
}
const themes=aspects.map((a,i)=>tones.map((v,j)=>{
 const sky='#202021',star='#eaeaea',line='#a3a3a3',graphite=j===graphiteTone;
 const chip=j?v.chip:a.accent,rim=j?v.rim:a.edge,jet=v.jet;
 const accent=graphite?'#fffdf8':mix(chip,'#ffffff',.54);
 const bright=rgb(chip),peak=Math.max(...bright);
 const disk=graphite?[[1,.79,.555],[1,.81,.62],[1,.74,.52],[1,.69,.45],[1,.86,.72]][i]
   :bright.map(c=>Math.pow(c/peak,1.82));
 const outer=graphite?[.86,.50,.29]:rgb(rim).map(c=>c**1.58);
 const atmosphere=j?v:a;
 const curtain=graphite?[.86,.86,.86]:rgb(atmosphere.cloud);
 const veil=graphite?[.71,.71,.71]:rgb(atmosphere.haze);
 const preview=graphite?sky:mix(sky,atmosphere.cloud,.49);
 return {sky,star,line,chip,rim,jet,accent,graphite,disk,outer,curtain,veil,preview,
  mist:rgb(sky),beam:rgb(jet),halo:rgb(rim)};
}));
export const palette=(aspect:number,tone:number)=>themes[aspect][tone];
