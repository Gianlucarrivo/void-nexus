import {tr} from './i18n';
import type { Appearance, RootRing, Thresholds, Vec3, NexusSettings, Palette, RingPreference, ThemeName } from './types';

export const PALETTES:Record<ThemeName,Palette>={
  void:{background:'#05070B',surface:'#10151D',text:'#E8E5DC',muted:'#AAB3BD',accent:'#CBB179',border:'#626F7F',orbit:'#7A8797',link:'#C9B587',blackHole:'#010204',disk:'#D5BE8C'},
  eclipse:{background:'#07090D',surface:'#11151C',text:'#EFF0F2',muted:'#ADB5C1',accent:'#D2D8E0',border:'#68768A',orbit:'#8E9BB0',link:'#C1CDDE',blackHole:'#000103',disk:'#CCD7E6'},
  aurora:{background:'#050C12',surface:'#101D25',text:'#E4F0EC',muted:'#A5BFBD',accent:'#89C6BE',border:'#617C89',orbit:'#719C9F',link:'#99CCD0',blackHole:'#010307',disk:'#9DCFC4'},
  paper:{background:'#E9E8E2',surface:'#FAF9F5',text:'#24272C',muted:'#565D67',accent:'#735821',border:'#777E85',orbit:'#7B8088',link:'#655486',blackHole:'#13161D',disk:'#947134'},
};
// A reusable colour scale, not a catalog of areas: any folder name is supported.
const colors=['#D2BE93','#BCC8D9','#C4B5CB','#B3C9C0','#D3B6A2','#BAC3A9','#A6C1D0','#D4C8AB'];
export const AREA_COLORS:Record<string,string>={};
export const DEFAULT_APPEARANCE:Appearance={theme:'void',followObsidian:false,paletteOverrides:{},areaColors:{},glow:.7,stars:.8,dust:.65,starBrightness:.8,ringBrightness:.55,tilt:28,bodyScale:1,systemSpacing:1,labels:'auto',quality:'auto',reducedMotion:false,orbitSpeed:.65,paused:false,localDepth:1,relationType:'all'};
export function newSettings():NexusSettings{return{schema:2,appearance:structuredClone(DEFAULT_APPEARANCE),thresholds:null,identities:{},folderIdentities:{},parentOverrides:{},ringOrder:[],ringPreferences:{},presets:{}};}
const hex=/^#[0-9a-f]{6}$/i;
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const validKey=(k:string)=>k.length>0&&k.length<2048&&!['__proto__','constructor','prototype'].includes(k);
const finite=(v:unknown,min:number,max:number,fallback:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
const numeric=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const coordinate=(v:unknown):v is number=>numeric(v)&&Math.abs(v)<1e10;
const vector=(v:unknown):v is Vec3=>Array.isArray(v)&&v.length===3&&v.every(coordinate);
function thresholds(value:unknown):Thresholds|null{
  const {planet,sun,mode,corpusSize}=record(value);
  if(!numeric(planet)||planet<0||!numeric(sun)||sun<=planet)return null;
  return {planet,sun,mode:mode==='auto'||mode==='fallback'?mode:'manual',corpusSize:numeric(corpusSize)?Math.max(0,corpusSize):0};
}
function validRing(v:unknown):v is RootRing{
 const r=record(v);
 return typeof r.id==='string'&&typeof r.folderId==='string'&&typeof r.name==='string'&&
   [r.radius,r.inclination,r.speed,r.order].every(coordinate);
}
const stringMap=(v:unknown)=>Object.fromEntries(Object.entries(record(v)).filter((entry):entry is [string,string]=>validKey(entry[0])&&typeof entry[1]==='string'&&entry[1].length<2048));
export function sanitizeAppearance(value:unknown):Appearance{
  const obj=record(value),a=structuredClone(DEFAULT_APPEARANCE);
  if(typeof obj.theme==='string'&&Object.hasOwn(PALETTES,obj.theme))a.theme=obj.theme as ThemeName;
  for(const key of ['followObsidian','reducedMotion','paused'] as const)if(typeof obj[key]==='boolean')a[key]=obj[key];
  for(const [key,min,max]of [['glow',0,1.5],['stars',0,1],['dust',0,1],['starBrightness',0,1.5],['ringBrightness',.1,1.5],['tilt',0,60],['bodyScale',.5,1.7],['systemSpacing',.8,2],['orbitSpeed',.1,3],['localDepth',1,3]] as const)a[key]=finite(obj[key],min,max,a[key]);
  a.localDepth=Math.round(a.localDepth);
  if(obj.labels==='auto'||obj.labels==='all'||obj.labels==='selection'||obj.labels==='none')a.labels=obj.labels;
  if(obj.quality==='auto'||obj.quality==='high'||obj.quality==='balanced'||obj.quality==='economy')a.quality=obj.quality;
  if(obj.relationType==='all'||obj.relationType==='outgoing'||obj.relationType==='incoming'||obj.relationType==='hierarchy')a.relationType=obj.relationType;
  for(const[key,color]of Object.entries(record(obj.paletteOverrides)))if(Object.hasOwn(PALETTES.void,key)&&typeof color==='string'&&hex.test(color))(a.paletteOverrides as Record<string,string>)[key]=color;
  for(const[key,color]of Object.entries(record(obj.areaColors)))if(validKey(key)&&typeof color==='string'&&hex.test(color))a.areaColors[key]=color;
  return a;
}
export function sanitizeRingPreference(value:unknown):RingPreference{
  const v=record(value),p:RingPreference={};
  if(typeof v.color==='string'&&hex.test(v.color))p.color=v.color;
  for(const k of ['visible','collapsed'] as const)if(typeof v[k]==='boolean')p[k]=v[k];
  if(v.spacing!==undefined)p.spacing=finite(v.spacing,.7,1.7,1);
  if(v.speed!==undefined)p.speed=finite(v.speed,0,2,1);
  return p;
}
export function mergeSettings(value:unknown):NexusSettings{
  const s=newSettings(),v=record(value);if(!value)return s;
  s.appearance=sanitizeAppearance(v.appearance);
  s.thresholds=thresholds(v.thresholds);
  s.identities=stringMap(v.identities);s.folderIdentities=stringMap(v.folderIdentities);
  s.legacyParentOverrides=stringMap(v.legacyParentOverrides??v.parentOverrides);
  s.parentOverrides={};
  if(Array.isArray(v.ringOrder))s.ringOrder=[...new Set(v.ringOrder.filter((x:unknown):x is string=>typeof x==='string'&&validKey(x)))];
  for(const[k,p]of Object.entries(record(v.ringPreferences)))if(validKey(k))s.ringPreferences[k]=sanitizeRingPreference(p);
  for(const[k,a]of Object.entries(record(v.presets)))if(validKey(k)&&k.length<100)s.presets[k]=sanitizeAppearance(a);
  const view=record(v.view),f=record(view.filters);
  if(Object.keys(f).length){
    const filters={areas:[],folder:typeof f.folder==='string'?f.folder:'',tag:typeof f.tag==='string'?f.tag:'',type:typeof f.type==='string'?f.type:'',classes:[],minBytes:finite(f.minBytes,0,1e15,0),maxBytes:f.maxBytes==null?null:finite(f.maxBytes,0,1e15,1e15),isolated:f.isolated===true,attachments:f.attachments===true};
    s.view={selectedId:typeof view.selectedId==='string'?view.selectedId:null,filters,contextFolderId:v.schema===2&&typeof view.contextFolderId==='string'?view.contextFolderId:null};
    if(v.schema===2){
      const c=record(view.camera);
      if(vector(c.position)&&vector(c.target))s.view.camera={position:c.position,target:c.target};
      if(numeric(view.orbitTime)&&view.orbitTime>=0)s.view.orbitTime=view.orbitTime;
    }
  }
  const layout=record(v.layout),limits=thresholds(layout.thresholds);
  if(v.schema===2&&layout.schema===2&&Array.isArray(layout.rings)&&layout.nodes&&limits){
    const nodes:NonNullable<NexusSettings['layout']>['nodes']={};
    for(const [id,value] of Object.entries(record(layout.nodes))){
      const {radius,envelope,bodyClass,orbit}=record(value);
      const {parentId,reason,radius:distance,phase,inclination,speed,offsetY}=record(orbit);
      if(!validKey(id)||(parentId!==null&&typeof parentId!=='string')||typeof reason!=='string')continue;
      if(bodyClass!=='sun'&&bodyClass!=='planet'&&bodyClass!=='satellite'&&bodyClass!=='attachment')continue;
      if(!coordinate(radius)||!coordinate(envelope)||!coordinate(distance)||!coordinate(phase)||
         !coordinate(inclination)||!coordinate(speed)||!coordinate(offsetY))continue;
      if(radius<=0||envelope<radius||distance<0)continue;
      nodes[id]={radius,envelope,bodyClass,orbit:{parentId,reason,radius:distance,phase,inclination,speed,offsetY}};
    }
    const rings=layout.rings.filter(validRing);
    s.layout={schema:2,bodyScale:finite(layout.bodyScale,.5,1.7,1),systemSpacing:finite(layout.systemSpacing,.8,2,1),thresholds:limits,rings,nodes};
  }
  return s;
}
export function paletteFor(a:Appearance,obsidianLight=false):Palette{return{...PALETTES[a.followObsidian?(obsidianLight?'paper':'void'):a.theme],...a.paletteOverrides};}
export function areaColor(area:string,a:Appearance):string{
  if(a.areaColors[area])return a.areaColors[area];if(a.theme==='eclipse')return'#C4CCD8';
  let h=2166136261;for(let i=0;i<area.length;i++){h^=area.charCodeAt(i);h=Math.imul(h,16777619);}const color=colors[(h>>>0)%colors.length];
  if(a.theme==='paper')return['#806521','#4C6C8C','#806080','#4F776A','#93614A','#60723E','#3E788A','#796A3F'][(h>>>0)%colors.length];return color;
}
export function contrast(a:string,b:string):number{const l=(s:string)=>{const c=[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};const x=l(a),y=l(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
export function validatePreset(value:unknown):Appearance{
  const p=record(value);if((p.schema!==1&&p.schema!==2)||p.product!=='void-nexus'||!p.appearance||typeof p.appearance!=='object')throw new Error(tr('Preset non compatibile. Usa un file VOID Nexus con schema 1 o 2.'));
  const a=record(p.appearance);if(typeof a.theme!=='string'||!Object.hasOwn(PALETTES,a.theme))throw new Error(tr('Il tema del preset non è riconosciuto.'));
  for(const group of ['paletteOverrides','areaColors']){const g=a[group];if(g!=null&&(typeof g!=='object'||Array.isArray(g)))throw new Error(tr('Le mappe dei colori non sono valide.'));for(const c of Object.values(g??{}))if(typeof c!=='string'||!hex.test(c))throw new Error(tr('I colori devono avere formato #RRGGBB.'));}
  for(const key of ['glow','stars','dust','starBrightness','ringBrightness','tilt','bodyScale','systemSpacing','orbitSpeed','localDepth'])if(key in a&&(typeof a[key]!=='number'||!Number.isFinite(a[key])))throw new Error(tr('Il preset contiene un valore numerico non valido.'));
  return sanitizeAppearance(a);
}
