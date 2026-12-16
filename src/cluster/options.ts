import {folderControl} from './folder-panel';
import {tr} from '../i18n';
import {makeElement,makeSvg} from '../dom';
import {source} from './source';
import {qualityProfiles} from './render-profile';
import {drawParts,icon} from '../icons';
import {aspects,tones,palette,graphiteTone} from './colors';
const delays=[0,1,3,5,10,15,30];
const returnTimes=[0,3,5,10,15,30,60];
const defaults={returnDelay:5,mode:0,quality:1,idle:3,theme:0,tone:graphiteTone,brightness:100,clouds:100,outerStars:1,meteors:32,rocketSpeed:25,density:100,stars:100,swarm:100,bend:100,radius:100,tilt:9,velocity:40,scale:185,dim:13,lines:20,pageLines:100};
const limits=[
 ['density',tr('Dispersione delle note'),40,160,'%'],['scale',tr('Zoom alla selezione'),120,260,'%'],['dim',tr('Luce degli altri cluster'),0,50,'%'],
 ['velocity',tr('Velocità orbitale'),0,250,'%'],['lines',tr('Luminosità dei collegamenti'),0,180,'%'],
 ['pageLines',tr('Link della pagina selezionata'),0,180,'%'],
 ['meteors',tr('Quantità'),0,32,''],['rocketSpeed',tr('Velocità'),5,60,'%'],
 ['radius',tr('Dimensione'),55,165,'%'],['tilt',tr('Inclinazione del disco'),-80,80,'°'],['bend',tr('Distorsione'),0,180,'%'],['swarm',tr('Stelle intorno al nucleo'),0,170,'%'],
 ['brightness',tr('Luminosità'),0,200,'%'],['clouds',tr('Nuvole'),0,200,'%'],['stars',tr('Stelle'),0,180,'%']
] as const;
export const options={...defaults};
try{
 const saved:unknown=source?.loadVisuals();
 if(saved&&typeof saved==='object'&&!Array.isArray(saved)){
  for(const [name,value] of Object.entries(saved)){
   if(typeof value!=='number'||!Number.isFinite(value))continue;
   if(name==='outerStars'&&(value===0||value===1))options.outerStars=value;
   if(name==='mode'&&[0,1,2].includes(value))options.mode=value;
   if(name==='quality'&&Number.isInteger(value)&&qualityProfiles[value])options.quality=value;
   if(name==='returnDelay'&&returnTimes.includes(value))options.returnDelay=value;
   if(name==='idle'&&delays.includes(value))options.idle=value;
   if(name==='theme'&&Number.isInteger(value)&&aspects[value])options.theme=value;
   if(name==='tone'&&Number.isInteger(value)&&tones[value])options.tone=value;
   // Older versions saved the entire panel, even when only the theme changed.
   if(name==='rocketSpeed'&&value===70)continue;
   for(const [key,,min,max] of limits)if(name===key)options[key]=Math.min(max,Math.max(min,value));
  }
 }
}catch{
 // Storage can be unavailable in standalone previews. Keep in-memory defaults.
}
export const quality=()=>qualityProfiles[options.quality];
export const color=()=>palette(options.theme,options.tone);
export function prefsUI(redraw:()=>void,fly:()=>void,available:()=>boolean,actions:HTMLElement,camera:HTMLElement,manageFolders:()=>void){
 const prefs=window.document.getElementById('prefs')!,trigger=window.document.getElementById('tune')!;
 trigger.append(icon('settings'));
 const set=(on:boolean)=>{
   prefs.hidden=!on;trigger.setAttribute('aria-expanded',String(on));
   if(on){syncFlight();body.scrollTop=0;prefs.querySelector('button')?.focus({preventScroll:true})}else trigger.focus({preventScroll:true});
 };
 let hideTimer=0;
 const conceal=()=>{window.clearTimeout(hideTimer);trigger.classList.remove('revealed')};
 trigger.onclick=e=>{
   // Keyboard and assistive activation can open the control directly.
   if(prefs.hidden&&e.detail!==0&&!trigger.classList.contains('revealed')){
     trigger.classList.add('revealed');hideTimer=window.setTimeout(conceal,4000);return;
   }
   conceal();set(prefs.hidden);
 };
 window.document.addEventListener('pointerdown',e=>{if(!trigger.contains(e.target as Node))conceal()},{capture:true});
 window.document.addEventListener('keydown',conceal);
 window.addEventListener('blur',conceal);
 const heading=makeElement('div');heading.className='heading';
 const label=makeElement('b');label.textContent=tr('Impostazioni');heading.append(label);
 const close=makeElement('button');close.append(icon('close'));close.setAttribute('aria-label',tr('Chiudi impostazioni'));close.onclick=()=>set(false);
 heading.prepend(icon('settings'));heading.append(close);
 const body=makeElement('div');body.className='scroll';
 const section=(name:string)=>{const h=makeElement('div');h.className='eyebrow';h.textContent=name;body.append(h);return h};
 section(tr('Navigazione'));body.append(actions,camera);
 const returnRow=makeElement('label');returnRow.className='return-view';
 returnRow.append(tr('Rientro dopo la rotazione'));
 const delay=makeElement('select');delay.id='return-delay';
 for(const n of returnTimes)delay.add(new Option(n?n+' s':tr('Disattivato'),String(n)));
 delay.onchange=()=>{options.returnDelay=Number(delay.value);update()};
 returnRow.append(delay);body.append(returnRow,folderControl(manageFolders));
 section(tr('Interfaccia'));
 const mode=makeElement('div');mode.id='mode';mode.setAttribute('role','group');mode.setAttribute('aria-label',tr('Interfaccia'));body.append(mode);
 const media=matchMedia('(prefers-color-scheme: dark)');
 const host=window.nexusSource?window.parent.document.body:null;
 const applyMode=()=>{
   const dark=host?.classList.contains('theme-dark')||(!host?.classList.contains('theme-light')&&media.matches);
   window.document.documentElement.dataset.mode=options.mode===0?(dark?'dark':'light'):options.mode===1?'light':'dark';
 };
 media.addEventListener('change',applyMode);
 if(host){
   const observer=new MutationObserver(applyMode);
   observer.observe(host,{attributes:true,attributeFilter:['class']});
   window.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
 }
 section(tr('Qualità grafica'));
 const qualityBar=makeElement('div');qualityBar.id='quality';
 qualityBar.setAttribute('role','group');qualityBar.setAttribute('aria-label',tr('Qualità grafica'));
 body.append(qualityBar);
 section(tr('Aspetto della galassia'));
 const themes=makeElement('div');themes.className='themes';body.append(themes);
 const controls:Array<()=>void>=[];
 controls.push(()=>{delay.value=String(options.returnDelay)});
 const update=(store=true)=>{
   applyMode();
   window.document.documentElement.dataset.theme=String(options.theme);
   controls.forEach(f=>f());redraw();
   if(store)try{source.saveVisuals(options)}catch{message.textContent=tr('Preferenze disponibili solo in questa scheda.')}
 };
 ['Auto',tr('Chiara'),tr('Scura')].forEach((label,i)=>{
   const b=makeElement('button');b.textContent=label;
   b.onclick=()=>{options.mode=i;update()};
   controls.push(()=>b.setAttribute('aria-pressed',String(options.mode===i)));
   mode.append(b);
 });
 qualityProfiles.forEach((profile,i)=>{
   const b=makeElement('button');b.textContent=profile.name;
   b.onclick=()=>{options.quality=i;update()};
   controls.push(()=>b.setAttribute('aria-pressed',String(options.quality===i)));
   qualityBar.append(b);
 });
 aspects.forEach((v,i)=>{
  const b=makeElement('button');b.textContent=v.name;b.title=v.name;
  const glyphs:Parameters<typeof drawParts>[1][]= [
   [["g",{"stroke":"currentColor","fill":"none","stroke-width":"1.2"},[["ellipse",{"rx":"11","ry":"2.4","transform":"rotate(10)"}],["circle",{"r":"5.6"}]]]],
   [["g",{"stroke":"currentColor","fill":"none","stroke-width":"1.2"},[["path",{"d":"M-11 5 Q-6 -9 0 -2 T11 -5 M-11 9 Q-6 -5 0 2 T11 -1"}]]]],
   [["g",{"stroke":"currentColor","fill":"none","stroke-width":"1.2"},[["circle",{"r":"4.3"}],["path",{"d":"M-10 -5 10 5 M-5 10 5 -10"}]]]],
   [["g",{"stroke":"currentColor","fill":"none","stroke-width":"1.2"},[["circle",{"r":"5"}],["path",{"stroke-width":"2.6","d":"M-6 4 A7 7 0 1 1 7 1"}]]]],
   [["g",{"stroke":"currentColor","fill":"none","stroke-width":"1.2"},[["circle",{"r":"4"}],["circle",{"r":"7","stroke-dasharray":"2 2"}],["path",{"d":"M-11 0H11"}]]]]
  ];
  const svg=makeSvg('svg');
  svg.setAttribute('viewBox','-12 -10 24 20');svg.setAttribute('aria-hidden','true');
  drawParts(svg,glyphs[i]);b.prepend(svg);
  b.onclick=()=>{options.theme=i;update()};themes.append(b);
  controls.push(()=>b.setAttribute('aria-pressed',String(options.theme===i)));
 });
 const colorsTitle=section('Palette'),current=makeElement('span');colorsTitle.append(current);
 const swatches=makeElement('div');swatches.className='swatches';
 swatches.setAttribute('role','group');swatches.setAttribute('aria-label','Palette');body.append(swatches);
 tones.forEach((v,i)=>{
   const b=makeElement('button');b.title=i&&v.title!==v.name?v.title+' · '+v.name:v.title;b.setAttribute('aria-label',v.name);
   b.onclick=()=>{options.tone=i;update()};swatches.append(b);
   if(palette(0,i).graphite)b.classList.add('graphite');
   b.append(makeElement('i'),window.document.createTextNode(v.title));
   controls.push(()=>{
     b.setAttribute('aria-pressed',String(options.tone===i));
     const p=palette(options.theme,i);
     b.style.setProperty('--chip','linear-gradient(112deg,'+p.preview+' 0 34%,'+p.chip+' 35% 64%,'+(p.graphite?p.star:options.theme===2?p.jet:p.rim)+' 65%)');
   });
 });
 controls.push(()=>{current.textContent=options.tone?swatches.children[options.tone].getAttribute('title'):aspects[options.theme].name});
 section(tr('Sorvolo'));
 const flight=makeElement('div');flight.className='flight';
 const idle=makeElement('select');idle.id='idle';idle.setAttribute('aria-label',tr('Avvio dopo inattività'));
 for(const n of delays)idle.add(new Option(n?tr('Dopo ')+n+' min':tr('Solo manuale'),String(n)));
 idle.onchange=()=>{options.idle=Number(idle.value);update()};
 const launch=makeElement('button');launch.append(icon('play'),tr('Avvia ora'));launch.id='fly';
 launch.onclick=()=>{if(available()){set(false);fly()}};
 const hint=makeElement('small');hint.className='flight-hint';
 const syncFlight=()=>{
   launch.disabled=!available();
   hint.textContent=launch.disabled
    ?(matchMedia('(prefers-reduced-motion: reduce)').matches?tr('Sorvolo sospeso con movimento ridotto.'):tr('Riprendi il movimento su una mappa con note per avviare il sorvolo.'))
    :tr('Trascina per proseguire dalla vista attuale. Esc ripristina la vista precedente.');
 };
 flight.append(idle,launch);body.append(flight,hint);
 controls.push(()=>{idle.value=String(options.idle);syncFlight()});
 matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',syncFlight);

 for(const [name,title,min,max,suffix]of limits){
   if(name==='meteors')section(tr('Rocket'));
   if(name==='density')section('Cluster');
   if(name==='radius')section(tr('Buco nero'));
   if(name==='brightness')section(tr('Sfondo'));
   const row=makeElement('label'),bar=makeElement('input'),out=makeElement('output');
   row.textContent=title;bar.id='opt-'+name;bar.type='range';bar.min=String(min);bar.max=String(max);bar.setAttribute('aria-label',name==='meteors'?tr('Quantità Rocket'):name==='rocketSpeed'?tr('Velocità Rocket'):title);
   if(name==='rocketSpeed')bar.step='1';
   bar.oninput=()=>{options[name]=bar.valueAsNumber;update()};row.append(out,bar);body.append(row);
   controls.push(()=>{bar.value=String(options[name]);out.textContent=name==='meteors'&&options.meteors===0?'Off':bar.value+suffix});
 }
 const outerRow=makeElement('label'),outer=makeElement('input');
 outerRow.className='orbit-switch';
 outer.id='opt-outer-stars';outer.type='checkbox';outer.setAttribute('role','switch');
 outer.onchange=()=>{options.outerStars=Number(outer.checked);update()};
 controls.push(()=>{outer.checked=!!options.outerStars});
 outerRow.append(tr('Stelle e code dell’orbita esterna'),outer);body.append(outerRow);
 const reset=makeElement('button');reset.className='reset';reset.textContent=tr('Ripristina valori iniziali');
 reset.onclick=()=>{Object.assign(options,defaults);update()};
 const message=makeElement('p');message.className='notice';message.textContent=tr('Trascina per ruotare. Per spostare la vista, trascina tenendo premuto Maiusc o il tasto destro. Su touch, un dito ruota e due dita regolano lo zoom.');
 body.append(reset,message);prefs.append(heading,body);update(false);return syncFlight;
}
