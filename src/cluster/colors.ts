import {tr} from '../i18n';
// Display accents remain legible on dark surfaces. Disk values are linear emission
// weights, separate from the cooler star light and the two nebular components.
export const aspects=[
 {name:tr('Orizzonte'),accent:'#ffd99f',star:'#bedaff',disk:[1,.62,.31],cloud:'193,219,255'},
 {name:tr('Boreale'),accent:'#88f4eb',star:'#a2dae9',disk:[.22,1,.86],cloud:'103,236,231'},
 {name:'Quasar',accent:'#dab8ff',star:'#c4b8ff',disk:[.74,.34,1],cloud:'201,167,255'},
 {name:tr('Eclissi'),accent:'#ffab86',star:'#ffd4bd',disk:[1,.24,.093],cloud:'255,161,119'},
 {name:tr('Platino'),accent:'#e9f2ff',star:'#e9eef8',disk:[.71,.85,1],cloud:'221,231,255'}
];
// Each column is a different material. The last five entries are the sky
// of Orizzonte, Boreale, Quasar, Eclissi and Platino, respectively.
function swatch(name:string,title:string,chip:string,star:string,rim:string,jet:string,skies:string[]){
 return {name,title,chip,star,rim,jet,skies};
}
// Numeric tone IDs are persisted in the vault’s local preferences.
export const graphiteTone=10;
export const tones=[
 swatch(tr('Originale'),tr('Originale'),'#fff','#fff','#fff','#fff',[]),
 swatch(tr('Bianco'),tr('Perla'),'#fffaf0','#c8ebff','#ffba78','#70ddff',['355784','245d6a','554393','72304b','355866']),
 swatch(tr('Oro'),tr('Elio'),'#ffcf54','#c5ecff','#ff925b','#59e9ff',['2a63ae','186d79','4240a7','823451','275470']),
 swatch(tr('Ambra'),tr('Vespro'),'#ff8838','#ffebce','#ff5078','#a6cfff',['5552b5','278896','6645ad','912745','385380']),
 swatch(tr('Rosso'),'Antares','#ff383c','#c3e3ff','#ffaf52','#54cfff',['274f85','1c7990','343894','533573','224d66']),
 swatch(tr('Rosa'),tr('Peonia'),'#ff71b1','#dbf9ff','#ffc482','#6bffde',['465497','277c81','5147c6','913e75','4a607c']),
 swatch(tr('Viola'),tr('Iride'),'#bb79ff','#b3f6f4','#ff7b99','#84fff1',['405999','1b886f','393697','883550','3a557d']),
 swatch(tr('Azzurro'),tr('Sirio'),'#5badff','#dce9ff','#83fff3','#ffbd6d',['624590','267978','704498','94395a','36557c']),
 swatch(tr('Turchese'),tr('Laguna'),'#39e7dc','#fff1d2','#799bff','#ff9690',['2c488a','195579','573ab1','963d61','313e64']),
 swatch(tr('Smeraldo'),tr('Selva'),'#58eb94','#d5edff','#bfff67','#ffb868',['294f9b','165e71','5337a6','823959','344b76']),
 swatch(tr('Grafite'),tr('Grafite'),'#ffe9c9','#eaeaea','#f8b773','#fff2da',['202021','272728','212123','1d1d1d','242425'])
];
const channels=(hex:string)=>hex.match(/[0-9a-f]{2}/gi)!.map(x=>parseInt(x,16));
const rgb=(hex:string)=>channels(hex).map(x=>x/255);
function mix(a:string,b:string,f:number){
 const other=channels(b);
 return '#'+channels(a).map((v,i)=>Math.round(v+(other[i]-v)*f).toString(16).padStart(2,'0')).join('');
}
const themes=aspects.map((a,i)=>tones.map((v,j)=>{
 const sky=j?'#'+v.skies[i]:['#5784cc','#329dba','#7643c7','#c15538','#788ba7'][i];
 // Charcoal clouds keep each aspect's field. Reserve the warm highlights for
 // the accretion disk and its polar jets, including the Canvas fallback.
 if(j===graphiteTone){
  const disk=[[1,.755,.535],[1,.80,.62],[1,.72,.49],[1,.68,.44],[1,.84,.69]][i];
  return {sky,chip:v.chip,rim:v.rim,jet:v.jet,star:v.star,accent:'#fffdf8',disk,
   mist:rgb(sky),haze:[.48,.47,.46],cloud:'219,219,218',outer:[.90,.47,.21],
   beam:rgb(v.jet),halo:rgb(v.rim),line:'#a3a3a3',graphite:true};
 }
 const chip=j?v.chip:a.accent;
 const rim=j?mix(v.rim,a.accent,[.09,.24,.05,.18,.33][i]):a.accent;
 const jet=j?v.jet:'#7ddcff';
 const star=j?mix(v.star,a.star,.2):a.star;
 const accent=j?mix(chip,'#ffffff',.40):a.accent;
 const disk=j?rgb(chip).map(x=>Math.pow(x,1.95)):a.disk;
 const mist=rgb(sky),haze=rgb(j?mix(chip,rim,.3):a.star);
 return {sky,chip,rim,jet,star,accent,disk,mist,haze,graphite:false,cloud:j?channels(star).join(','):a.cloud,
  outer:j?rgb(rim).map(x=>x*x):disk,beam:rgb(jet),halo:rgb(rim),line:j?mix(star,sky,.26):a.star};
}));
export const palette=(aspect:number,tone:number)=>themes[aspect][tone];
