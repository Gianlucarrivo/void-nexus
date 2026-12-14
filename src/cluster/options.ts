import {qualityProfiles} from './render-profile';
import {drawParts,icon} from '../icons';
import {aspects,tones,palette} from './colors';
const delays=[0,1,3,5,10,15,30];
const returnTimes=[0,3,5,10,15,30,60];
const defaults={returnDelay:5,mode:0,quality:1,idle:3,theme:0,tone:0,brightness:100,clouds:100,meteors:32,rocketSpeed:70,density:100,stars:100,swarm:100,bend:100,radius:100,tilt:9,velocity:40,scale:185,dim:13,lines:20};
const limits=[
 ['density','Dispersione delle note',40,160,'%'],['scale','Zoom alla selezione',120,260,'%'],['dim','Luce degli altri cluster',0,50,'%'],
 ['velocity','Velocità orbitale',0,250,'%'],['lines','Luminosità dei collegamenti',0,180,'%'],
 ['meteors','Quantità',0,32,''],['rocketSpeed','Velocità',10,250,'%'],
 ['radius','Dimensione',55,165,'%'],['tilt','Inclinazione del disco',-80,80,'°'],['bend','Distorsione',0,180,'%'],['swarm','Stelle intorno al nucleo',0,170,'%'],
 ['brightness','Luminosità',0,200,'%'],['clouds','Nuvole',0,200,'%'],['stars','Stelle',0,180,'%']
] as const;
const key='void-nexus-cluster3-visual';
export const options={...defaults};
try{
 const saved=JSON.parse(localStorage.getItem(key)||'{}');
 if([0,1,2].includes(saved.mode))options.mode=saved.mode;
 if(Number.isInteger(saved.quality)&&qualityProfiles[saved.quality])options.quality=saved.quality;
 if(returnTimes.includes(saved.returnDelay))options.returnDelay=saved.returnDelay;
 if(delays.includes(saved.idle))options.idle=saved.idle;
 if(Number.isInteger(saved.theme)&&aspects[saved.theme])options.theme=saved.theme;
 if(Number.isInteger(saved.tone)&&tones[saved.tone])options.tone=saved.tone;
 for(const [name,,min,max] of limits)if(Number.isFinite(saved[name]))options[name]=Math.min(max,Math.max(min,saved[name]));
}catch{}
export const quality=()=>qualityProfiles[options.quality];
export const color=()=>palette(options.theme,options.tone);
export function prefsUI(redraw:()=>void,fly:()=>void,available:()=>boolean,actions:HTMLElement,camera:HTMLElement){
 const prefs=document.getElementById('prefs')!,trigger=document.getElementById('tune')!;
 trigger.append(icon('settings'));
 const set=(on:boolean)=>{
   prefs.hidden=!on;trigger.setAttribute('aria-expanded',String(on));
   if(on){syncFlight();body.scrollTop=0;prefs.querySelector('button')?.focus({preventScroll:true})}else trigger.focus({preventScroll:true});
 };
 let hideTimer=0;
 const conceal=()=>{clearTimeout(hideTimer);trigger.classList.remove('revealed')};
 trigger.onclick=e=>{
   // Keyboard and assistive activation can open the control directly.
   if(prefs.hidden&&e.detail!==0&&!trigger.classList.contains('revealed')){
     trigger.classList.add('revealed');hideTimer=window.setTimeout(conceal,4000);return;
   }
   conceal();set(prefs.hidden);
 };
 document.addEventListener('pointerdown',e=>{if(!trigger.contains(e.target as Node))conceal()},{capture:true});
 document.addEventListener('keydown',conceal);
 window.addEventListener('blur',conceal);
 const heading=document.createElement('div');heading.className='heading';
 const label=document.createElement('b');label.textContent='Impostazioni';heading.append(label);
 const close=document.createElement('button');close.append(icon('close'));close.setAttribute('aria-label','Chiudi impostazioni');close.onclick=()=>set(false);
 heading.prepend(icon('settings'));heading.append(close);
 const body=document.createElement('div');body.className='scroll';
 const section=(name:string)=>{const h=document.createElement('div');h.className='eyebrow';h.textContent=name;body.append(h);return h};
 section('Navigazione');body.append(actions,camera);
 const returnRow=document.createElement('label');returnRow.className='return-view';
 returnRow.append('Rientro dopo la rotazione');
 const delay=document.createElement('select');delay.id='return-delay';
 for(const n of returnTimes)delay.add(new Option(n?n+' s':'Disattivato',String(n)));
 delay.onchange=()=>{options.returnDelay=Number(delay.value);update()};
 returnRow.append(delay);body.append(returnRow);
 section('Interfaccia');
 const mode=document.createElement('div');mode.id='mode';mode.setAttribute('role','group');mode.setAttribute('aria-label','Interfaccia');body.append(mode);
 const media=matchMedia('(prefers-color-scheme: dark)');
 const host=window.nexusSource?window.parent.document.body:null;
 const applyMode=()=>{
   const dark=host?.classList.contains('theme-dark')||(!host?.classList.contains('theme-light')&&media.matches);
   document.documentElement.dataset.mode=options.mode===0?(dark?'dark':'light'):options.mode===1?'light':'dark';
 };
 media.addEventListener('change',applyMode);
 if(host){
   const observer=new MutationObserver(applyMode);
   observer.observe(host,{attributes:true,attributeFilter:['class']});
   window.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
 }
 section('Qualità grafica');
 const qualityBar=document.createElement('div');qualityBar.id='quality';
 qualityBar.setAttribute('role','group');qualityBar.setAttribute('aria-label','Qualità grafica');
 body.append(qualityBar);
 section('Aspetto della galassia');
 const themes=document.createElement('div');themes.className='themes';body.append(themes);
 const controls:Array<()=>void>=[];
 controls.push(()=>{delay.value=String(options.returnDelay)});
 const update=(store=true)=>{
   applyMode();
   document.documentElement.dataset.theme=String(options.theme);
   controls.forEach(f=>f());redraw();
   if(store)try{localStorage.setItem(key,JSON.stringify(options))}catch{message.textContent='Preferenze disponibili solo in questa scheda.'}
 };
 ['Auto','Chiara','Scura'].forEach((label,i)=>{
   const b=document.createElement('button');b.textContent=label;
   b.onclick=()=>{options.mode=i;update()};
   controls.push(()=>b.setAttribute('aria-pressed',String(options.mode===i)));
   mode.append(b);
 });
 qualityProfiles.forEach((profile,i)=>{
   const b=document.createElement('button');b.textContent=profile.name;
   b.onclick=()=>{options.quality=i;update()};
   controls.push(()=>b.setAttribute('aria-pressed',String(options.quality===i)));
   qualityBar.append(b);
 });
 aspects.forEach((v,i)=>{
  const b=document.createElement('button');b.textContent=v.name;b.title=v.name;
  const glyphs:Parameters<typeof drawParts>[1][]= [
   [["g",{"stroke":"currentColor","fill":"none","stroke-width":"1.2"},[["ellipse",{"rx":"11","ry":"2.4","transform":"rotate(10)"}],["circle",{"r":"5.6"}]]]],
   [["g",{"stroke":"currentColor","fill":"none","stroke-width":"1.2"},[["path",{"d":"M-11 5 Q-6 -9 0 -2 T11 -5 M-11 9 Q-6 -5 0 2 T11 -1"}]]]],
   [["g",{"stroke":"currentColor","fill":"none","stroke-width":"1.2"},[["circle",{"r":"4.3"}],["path",{"d":"M-10 -5 10 5 M-5 10 5 -10"}]]]],
   [["g",{"stroke":"currentColor","fill":"none","stroke-width":"1.2"},[["circle",{"r":"5"}],["path",{"stroke-width":"2.6","d":"M-6 4 A7 7 0 1 1 7 1"}]]]],
   [["g",{"stroke":"currentColor","fill":"none","stroke-width":"1.2"},[["circle",{"r":"4"}],["circle",{"r":"7","stroke-dasharray":"2 2"}],["path",{"d":"M-11 0H11"}]]]]
  ];
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','-12 -10 24 20');svg.setAttribute('aria-hidden','true');
  drawParts(svg,glyphs[i]);b.prepend(svg);
  b.onclick=()=>{options.theme=i;update()};themes.append(b);
  controls.push(()=>b.setAttribute('aria-pressed',String(options.theme===i)));
 });
 const colorsTitle=section('Palette'),current=document.createElement('span');colorsTitle.append(current);
 const swatches=document.createElement('div');swatches.className='swatches';
 swatches.setAttribute('role','group');swatches.setAttribute('aria-label','Palette');body.append(swatches);
 tones.forEach((v,i)=>{
   const b=document.createElement('button');b.title=i?v.title+' · '+v.name:v.title;b.setAttribute('aria-label',v.name);
   b.onclick=()=>{options.tone=i;update()};swatches.append(b);
   b.append(document.createElement('i'),document.createTextNode(v.title));
   controls.push(()=>{
     b.setAttribute('aria-pressed',String(options.tone===i));
     const p=palette(options.theme,i);
     b.style.setProperty('--chip','linear-gradient(112deg,'+p.sky+' 0 34%,'+p.chip+' 35% 64%,'+(options.theme===2?p.jet:p.rim)+' 65%)');
   });
 });
 controls.push(()=>{current.textContent=options.tone?tones[options.tone].title+' · '+tones[options.tone].name:aspects[options.theme].name});
 section('Sorvolo');
 const flight=document.createElement('div');flight.className='flight';
 const idle=document.createElement('select');idle.id='idle';idle.setAttribute('aria-label','Avvio dopo inattività');
 for(const n of delays)idle.add(new Option(n?'Dopo '+n+' min':'Solo manuale',String(n)));
 idle.onchange=()=>{options.idle=Number(idle.value);update()};
 const launch=document.createElement('button');launch.append(icon('play'),'Avvia ora');launch.id='fly';
 launch.onclick=()=>{if(available()){set(false);fly()}};
 const hint=document.createElement('small');hint.className='flight-hint';
 const syncFlight=()=>{
   launch.disabled=!available();
   hint.textContent=launch.disabled
    ?(matchMedia('(prefers-reduced-motion: reduce)').matches?'Sorvolo sospeso con movimento ridotto.':'Riprendi il movimento su una mappa con note per avviare il sorvolo.')
    :'Trascina per proseguire dalla vista attuale. Esc ripristina la vista precedente.';
 };
 flight.append(idle,launch);body.append(flight,hint);
 controls.push(()=>{idle.value=String(options.idle);syncFlight()});
 matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',syncFlight);

 for(const [name,title,min,max,suffix]of limits){
   if(name==='meteors')section('Rocket');
   if(name==='density')section('Cluster');
   if(name==='radius')section('Buco nero');
   if(name==='brightness')section('Sfondo');
   const row=document.createElement('label'),bar=document.createElement('input'),out=document.createElement('output');
   row.textContent=title;bar.id='opt-'+name;bar.type='range';bar.min=String(min);bar.max=String(max);bar.setAttribute('aria-label',title+(['meteors','rocketSpeed'].includes(name)?' Rocket':''));
   if(name==='rocketSpeed')bar.step='5';
   bar.oninput=()=>{options[name]=bar.valueAsNumber;update()};row.append(out,bar);body.append(row);
   controls.push(()=>{bar.value=String(options[name]);out.textContent=name==='meteors'&&options.meteors===0?'Off':bar.value+suffix});
 }
 const reset=document.createElement('button');reset.className='reset';reset.textContent='Ripristina valori iniziali';
 reset.onclick=()=>{Object.assign(options,defaults);update()};
 const message=document.createElement('p');message.className='notice';message.textContent='Trascina per ruotare. Per spostare la vista, trascina tenendo premuto Maiusc o il tasto destro. Su touch, un dito ruota e due dita regolano lo zoom.';
 body.append(reset,message);prefs.append(heading,body);update(false);return syncFlight;
}
