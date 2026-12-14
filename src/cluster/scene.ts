import {tr} from '../i18n';
import {makeElement,isTarget} from '../dom';
import {returnView} from './return-view';
import {noteRadius,pageWeight} from './render-profile';
import {source} from './source';
import {flightPath} from './flight';
import {rockets} from './rockets';
import {dust,emission} from './atmosphere';
import {stars,roots,groups,children,get,relations,parent,graph} from './model';
import {tau,clamp,glow,firmament,distant,halo} from './sky';
import type {CelestialNode,Vec3} from '../types';
import {options as o,color,quality} from './options';
import {horizon,gpu} from './horizon';
const canvas=window.document.querySelector('canvas')!,g=canvas.getContext('2d',{alpha:false})!;
// Keep the full-resolution sky independent of live graph, jets and lens updates.
const skyLayer=makeElement('canvas'),skyContext=skyLayer.getContext('2d',{alpha:false})!;
let skyTime=-Infinity,skyX=0,skyY=0,skyZoom=0,skyYaw=0,skyTilt=0,skyProgress=0;
// Distant stars share the same camera translation. Keep a small margin
// for dragging and refresh only on depth parallax or a twinkle change.
const farLayer=makeElement('canvas'),far=farLayer.getContext('2d')!;
let farTime=-Infinity,farX=0,farY=0,farYaw=0,farTilt=0;
const vaultName=window.document.getElementById('vault-name')!;
vaultName.textContent=source.vaultName;
const layer=window.document.getElementById('labels')!,tip=window.document.getElementById('tip')!;
const ray=glow("231,240,255",true);
let white=glow('193,219,255'),fire=glow('255,209,149');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let W=0,H=0,dpr=1,mobile=false,span=1,time=0,zoom=1,goal=1,yaw=0,tilt=0,still=false,zen=false,focus='',chosen='',hot='',panel=false,showLinks=true;
let hitCore=[0,0,20],pointer=[-100,-100],last=0;
const points=stars.map(s=>({...s,weight:pageWeight(s.v.bytes),x:0,y:0,k:0,depth:0,show:1,branchGain:1,nx:0,ny:0}));
const index=new Map(points.map(p=>[p.v.id,p]));
const edges=relations.map(e=>({a:index.get(e.source)!,b:index.get(e.target)!})).filter(e=>e.a&&e.b);
const routes=rockets(edges);
const sparse=clamp((590-points.length)/470);
const population=Math.max(1,...roots.map(n=>n.totalNotes));
const hubs=new Map<string,{x:number,y:number,z:number,r:number,a:number,light:number}>();
let centerX=0,centerY=0,holeX=0,holeY=0,blackR=0,progress=0,started=false;
const names=new Map<string,HTMLButtonElement>();
let act:(id:string)=>void=()=>{},home:()=>void=()=>{},toggle:()=>void=()=>{},summary:()=>void=()=>{};
const compact=matchMedia('(max-width:759px), (pointer:coarse) and (max-width:1024px)');
const reader=window.document.getElementById('reader')!;
const path=window.document.getElementById('path')!;
let topEdge=0,bottomEdge=0,sideInset=0;
function measurePanel(){
 if(!mobile||!panel||zen)return;
 // Read only on layout changes. offsetTop ignores the reader's entrance animation.
 topEdge=path.offsetTop+path.offsetHeight;
 bottomEdge=reader.offsetTop;
 sideInset=Math.max(reader.offsetLeft,W-reader.offsetLeft-reader.offsetWidth,0);
}
function resize(){
 W=innerWidth;H=innerHeight;mobile=compact.matches;dpr=Math.min(devicePixelRatio||1,quality().resolution);
 skyTime=farTime=-Infinity;labelSizes.clear();
 orient();canvas.width=W*dpr;canvas.height=H*dpr;g.setTransform(dpr,0,0,dpr,0,0);
 skyLayer.width=canvas.width;skyLayer.height=canvas.height;skyContext.setTransform(dpr,0,0,dpr,0,0);
}
function label(n:CelestialNode){
 const e=makeElement('button');e.className='tag '+n.kind;e.dataset.id=n.id;
 const title=makeElement('strong');title.textContent=n.title;e.title=n.title;
 const suffix=n.title.lastIndexOf(' · ');
 if(n.kind==='note'&&suffix>0){const name=n.title.slice(0,suffix),num=n.title.slice(suffix+3);title.textContent='';const cut=makeElement('span');cut.textContent=name;title.append(cut,' · '+num)}
 const sub=makeElement('span');sub.textContent=n.kind==='note'?'':n.totalNotes+' '+(n.totalNotes===1?tr('nota'):tr('note'));
 e.append(title,sub);e.setAttribute('aria-label',n.title+(sub.textContent?', '+sub.textContent:''));
 e.onclick=()=>{if(n.id!==focus||chosen)act(n.id)};
 layer.append(e);names.set(n.id,e);
}
function labels(){
 labelSizes.clear();names.clear();layer.replaceChildren();hot='';tip.hidden=true;
 if(chosen){
   label(get(chosen));
 }else if(focus){
   const list=children(focus);
   if(visibleByGroup.get(focus)?.length)label(get(focus));
   for(const v of list.filter(v=>v.kind==='folder'&&v.totalNotes))label(v);
   for(const v of list.filter(v=>v.kind==='note'&&v.title!==get(focus).title).slice(0,names.size>1?1:6))label(v);
 }else groups.forEach(label);
}
function spot(tex:HTMLCanvasElement,x:number,y:number,s:number,a:number){
 g.globalAlpha=clamp(a);g.drawImage(tex,x-s,y-s,2*s,2*s);
}
function project(x:number,y:number,z:number,ax:number,ay:number):Vec3{
 const xx=x*Math.cos(ax)-z*Math.sin(ax),zz=x*Math.sin(ax)+z*Math.cos(ax);
 const yy=y*Math.cos(ay)-zz*Math.sin(ay);
 return [xx,yy,zz*Math.cos(ay)+y*Math.sin(ay)];
}
const baseAngles=[-.16,3.43,1.49,4.42,2.44,.68,5.29];

let zoomBase=1;
type Flight={path:ReturnType<typeof flightPath>,clock:number,yaw:number,tilt:number,zoom:number,x:number,y:number,focus:string,chosen:string,zen:boolean};
let flight:Flight|undefined;

function flightPose(f:Flight,dt:number){
 f.clock+=dt;
 const path=f.path(f.clock);
 const u=clamp(f.clock/8),blend=u*u*(3-2*u);
 yaw=f.yaw+path.yaw;
 tilt=f.tilt*(1-blend)+path.tilt*blend;
 return {...path,blend};
}
let panX=0,panY=0,anchorX=0,anchorY=0,leftPanel=false;
let extent=1;
const visibleByGroup=new Map<string,typeof points>();
for(const p of points)for(const id of p.ancestry){
 const bucket=visibleByGroup.get(id)??[];bucket.push(p);visibleByGroup.set(id,bucket)
}
function mean(bucket:typeof points,raw=false){
 let x=0,y=0;
 for(const p of bucket){x+=raw?p.nx:p.x;y+=raw?p.ny:p.y}
 return {x:x/(bucket.length||1),y:y/(bucket.length||1)};
}
function marker(id:string){
 const list=visibleByGroup.get(id);
 if(list?.length)return mean(list);
 return {x:W*.5,y:H*.5}
}
function orient(){
 leftPanel=panel&&!mobile&&anchorX>.5;
 window.document.body.classList.toggle('west-panel',leftPanel);
 measurePanel();
}
// One continuous world. Containment never changes the coordinates during selection.
let hovered:HTMLElement|null=null;
function clusterOf(id:string){
 return index.get(id)?.root||visibleByGroup.get(id)?.[0]?.root||id;
}
// Use the same preview for labels, reader rows and inline search results.
// A replaced row can disappear without ever receiving pointerout.
window.document.addEventListener('pointerover',e=>{
 if(e.pointerType==='touch'||!(isTarget(e.target,window.Element)))return;
 hovered=e.target.closest<HTMLElement>('.tag[data-id],.row[data-id],.note-link[data-id]');wake();
});
window.document.addEventListener('pointerout',e=>{
 if(hovered&&(!(isTarget(e.relatedTarget,window.Node))||!hovered.contains(e.relatedTarget))){hovered=null;wake()}
});
window.addEventListener('blur',()=>{hovered=null;hot='';wake()});
// Only sibling folders share this fade. The selected folder's own notes
// and the dimming applied by the camera are independent of the preview.
const branchLight=new Map<string,number>();
let branchTarget='',peers=new Set<string>();
function previewBranch(id:string,rate:number){
 const node=id?get(id):undefined;
 let folder=node?.kind==='folder'?node:undefined;
 if(node?.kind==='note'&&focus){
   const path=index.get(id)!.ancestry;
   const at=path.indexOf(focus);
   if(at>=0&&at<path.length-2)folder=get(path[at+1]);
 }
 const next=folder?.parentFolderId?folder.id:'';
 if(next!==branchTarget){
   branchTarget=next;
   peers=new Set(next?(graph.children.get(parent(get(next)))??[]).filter(k=>get(k).kind==='folder'):[]);
   for(const k of peers)if(!branchLight.has(k))branchLight.set(k,1);
 }
 if(!branchLight.size)return next;
 for(const [k,v] of branchLight){
   const target=k===next ? 1.42 : peers.has(k) ? .68 : 1;
   const gain=v+(target-v)*rate;
   if(target===1&&Math.abs(gain-1)<.001)branchLight.delete(k);
   else branchLight.set(k,gain);
 }
 for(const row of window.document.querySelectorAll<HTMLElement>('#reader .row.folder,#matches .row.folder')){
   const gain=branchLight.get(row.dataset.id!)??1;
   row.style.opacity=gain<1?String(gain):'';
 }
 return next;
}
function branchGain(path:string[]){
 if(!branchLight.size)return 1;
 // A new level takes priority over an ancestor still fading out.
 let fading=1;
 for(const id of path){
   const gain=branchLight.get(id);
   if(gain===undefined)continue;
   if(peers.has(id))return gain;
   fading=gain;
 }
 return fading;
}
let previewChanging=false;
function rootPositions(rate:number){
 previewChanging=false;
 if(hovered&&(!hovered.isConnected||!hovered.getClientRects().length))hovered=null;
 const id=zen?'':hovered?.dataset.id||(hot!=='core'&&(focus||index.has(hot))?hot:'');
 const local=previewBranch(id,rate);
 const preview=id&&!local?clusterOf(id):'';

 for(let i=0;i<roots.length;i++){
  const n=roots[i],a=time*.034+(groups.length===7&&i<7?baseAngles[i]:-.17+i*tau/Math.max(groups.length,2));
  const rad=(i<groups.length?1:.64)+.068*Math.sin(i*12.23+1);
  const [x,y,z]=project(Math.cos(a)*rad,Math.sin(a)*rad,.23*Math.sin(a*2+1)+.14*Math.sin(i*9.15),yaw,tilt);
  const k=3.9/(3.9-z),density=o.density*.01;
  const radius=.71*(1-.065*sparse)*(groups.length===1?.43:1);
  const before=hubs.get(n.id)?.light??1;
  const target=preview?(preview===n.id?1.72:.16):1;
  const light=before+(target-before)*rate;
  if(Math.abs(target-before)>.001)previewChanging=true;
  hubs.set(n.id,{light,x:x*k*extent*(mobile?.94:1.13)*radius,y:y*k*extent*(mobile?1.46:.93)*radius,z,r:extent*(.045+.36*density+Math.sqrt(n.totalNotes/population)*.25+.055*sparse+(groups.length<=2?.29:0))*k,a});
 }
}
// Smoothly move stars around the horizon in projected world coordinates.
 // At twice the guard radius this joins the original projection at unit slope.
function clearCore(x:number,y:number,guard:number,phase:number){
 const r=Math.hypot(x,y);
 if(r>=guard*2)return [x,y];
 if(!r)return [guard*Math.cos(phase),guard*Math.sin(phase)];
 const k=guard/r+r/(4*guard);
 return [x*k,y*k];
}
function deflection(r:number,z:number){
 if(r>=4.45||r<.00001)return 1;
 const fade=clamp((4.45-r)/1.8);
 return 1+o.bend*.01*fade*fade*(3-2*fade)*(.58-.23*clamp(z,-1,1))/(r*r+.51);
}
function trails(cx:number,cy:number,R:number,opacity:number){
 g.save();g.translate(cx,cy);g.rotate(-.27+tilt*.3);
 for(let i=0;i<10;i++){
   const a=i*2.445+effectsTime*(.112+(i%5)*.021),rx=R*(1.54+i%3*.13),ry=R*(1.27+(i%4)*.085);
   const length=.28+(i%5)*.11;
   g.lineWidth=.68;g.strokeStyle=o.tone?(i%4?color().star:color().accent):i%4?'#deedff':'#ffe6c3';
   for(let j=0;j<20;j++){
    g.globalAlpha=opacity*(1-j/20)**1.56*.67;g.beginPath();g.ellipse(0,0,rx,ry,0,a-length*(j+1)/20,a-length*j/20+.0002);g.stroke();
   }
   const x=rx*Math.cos(a),y=ry*Math.sin(a);
   spot(i%4?white:fire,x,y,10,opacity*.62);
   g.fillStyle='white';g.globalAlpha=opacity*.92;g.beginPath();g.arc(x,y,1.12,0,tau);g.fill();
 }
 g.restore();
}
// Apply only the remaining fraction of a smoothstep so the destination can
// follow the orbit. A second tap starts from the actual displayed pose.
const travelDuration=.5;
let travel=travelDuration,lensTarget=0,anchored=false;
function remaining(t:number){
 const u=t/travelDuration;
 return (1-u)*(1-u)*(1+2*u);
}
function startTravel(){
 travel=reduced.matches?travelDuration:0;
 wake();
}
function update(dt:number){
 const rate=reduced.matches||!started?1:1-Math.exp(-dt*6.6),lerp=(a:number,b:number)=>a+(b-a)*rate;
 extent=Math.min(mobile?W*.347:W*.25,H*(mobile?.25:.35));
 const visit=flight&&flightPose(flight,reduced.matches?0:dt);
 rootPositions(reduced.matches?1:1-Math.exp(-dt*9));
 const R=Math.max(9,extent*(mobile?.146:.131))*o.radius*.01;
 progress=lerp(progress,focus?1:0);
 const selected=index.get(chosen);
 const reading=!!chosen&&!zen&&window.document.body.classList.contains('expanded');
 const candidates=focus?visibleByGroup.get(focus)??[]:points;
 for(const p of points){
   const h=hubs.get(p.root)!;
   const [x,y,z]=project(...p.pos,yaw+time*.094+h.a*.7,tilt+.35*Math.sin(h.a+time*.072));
   const k=3.4/(3.4-z*.57-h.z);
   const ax=h.x+x*h.r*k,ay=h.y+y*h.r*k*(mobile?1.22:1);
   const d=deflection(Math.hypot(ax,ay)/R,z*.62+h.z);
   p.depth=k;p.branchGain=branchGain(p.ancestry);
   [p.nx,p.ny]=clearCore(ax*d,ay*d,R*1.45+6,p.phase);
   const active=p.ancestry.includes(focus);
   p.show=lerp(p.show,reading?.90:!focus||p===selected?1:active?(chosen?.30:1):o.dim*.01);
 }
 const target=selected?{x:selected.nx,y:selected.ny}:mean(candidates,true);
 const pin=focus&&candidates.length>0;
 const magnification=pin?o.scale*.01*(selected?1.25:1+Math.min(.9,get(focus).depth*.44)):1;
 let scale=pin?Math.max(zoomBase,magnification):1;
 const framed=mobile&&pin;
 const sheet=framed&&panel&&!zen&&!reading;
 const raised=sheet&&(selected||reader.classList.contains('list-open'));
 const px=framed?W*.5:pin?anchorX*W:W*.5;
 const py=raised?(topEdge+bottomEdge)*.5:framed?H*.5:pin?anchorY*H:H*.5;
 if(framed&&!selected){
   // Fit the projected points around their true centre. Keep manual pinch independent.
   const halfWidth=Math.max(1,W*.5-(sheet?sideInset:0)-12);
   const above=Math.max(1,py-(sheet?topEdge:0)-14);
   const below=Math.max(1,(sheet?bottomEdge:H)-py-14);
   let ratio=0;
   for(const p of candidates){
    const dy=p.ny-target.y;
    ratio=Math.max(ratio,Math.abs(p.nx-target.x)/halfWidth,dy/(dy<0?-above:below));
   }
   if(ratio>0)scale=Math.min(scale,1/ratio);
 }
 const nextZoom=goal*scale;
 const startZoom=zoom;
 const moving=travel<travelDuration&&!visit&&!reduced.matches;
 let step=rate;
 if(moving){
  const left=remaining(travel);
  travel=Math.min(travelDuration,travel+dt);
  step=1-remaining(travel)/left;
 }else travel=travelDuration;
 const glide=(a:number,b:number)=>a+(b-a)*step;
 lensTarget=travel<travelDuration?R*nextZoom:0;
 zoom=glide(zoom,nextZoom);
 span=extent*zoom;
 // Track the moving barycentre while scaling all positions around it.
 const tx=px+panX-(pin?target.x*zoom:0),ty=py+panY-(pin?target.y*zoom:0);
 if(visit&&flight){
  zoom=Math.exp(Math.log(flight.zoom)*(1-visit.blend)+Math.log(visit.scale));
  span=extent*zoom;
  holeX=W*.5;holeY=H*.5;
 }else if(pin){
  const wasX=holeX+target.x*startZoom,wasY=holeY+target.y*startZoom;
  holeX=glide(wasX,px+panX)-target.x*zoom;holeY=glide(wasY,py+panY)-target.y*zoom;
  if((!selected&&!framed&&(!moving||anchored))||(!moving&&Math.hypot(wasX-px-panX,wasY-py-panY)<.1)||reduced.matches){holeX=tx;holeY=ty}
 }else{holeX=glide(holeX,tx);holeY=glide(holeY,ty)}
 centerX=holeX;centerY=holeY;blackR=R*zoom;hitCore=[holeX,holeY,blackR];
 for(const p of points){
   p.x=holeX+p.nx*zoom;p.y=holeY+p.ny*zoom;
   p.k=noteRadius(p.weight,zoom,mobile);
 }
 started=true;
 return candidates;
}
// Every orbit is a linear combination of two fixed world-space vectors.
// Only the phase and the camera basis need to change between frames.
const orbits=halo.map(p=>{
 const ca=Math.cos(p.axis),sa=Math.sin(p.axis),si=Math.sin(p.inc);
 return {...p,rate:.94/Math.pow(p.r,1.5),ax:p.r*ca,ay:p.r*sa,
   bx:-p.r*sa*si,by:p.r*ca*si,bz:p.r*Math.cos(p.inc),
   brightness:(.28+.65*p.lum)*(1-p.r*.082),size:.42+1.06*p.s};
});
function cosmos(g:CanvasRenderingContext2D){
 const bw=Math.max(W*1.12,H*1.76),bh=bw/1.62;
 const offX=holeX-W/2,offY=holeY-H/2;
 g.drawImage(firmament(o.theme,o.tone,o.brightness,o.clouds),(W-bw)*.5+clamp(offX*.05,-W*.047,W*.047),(H-bh)*.5+clamp(offY*.05,-H*.04,H*.04),bw,bh);
 const gpuOn=gpu(),{accent,star:cool}=color();
 let warmPaint=false;
 g.fillStyle=cool;
 function star(x:number,y:number,alpha:number,s:number,warm:boolean,g:CanvasRenderingContext2D,pad=6){
   if(!gpuOn){
    const d=deflection(Math.hypot(x-holeX,y-holeY)/blackR,-1);
    x=holeX+(x-holeX)*d;y=holeY+(y-holeY)*d;
   }
   if(x< -pad||x>W+pad||y< -pad||y>H+pad)return;
   g.globalAlpha=clamp(alpha);
   if(warm!==warmPaint){warmPaint=warm;g.fillStyle=warm?accent:cool}
   g.fillRect(x-s/2,y-s/2,s,s);
   if(s>1.47){
    const radius=4.4*s;g.globalAlpha=clamp(alpha*.50);
    g.drawImage(warm?fire:white,x-radius,y-radius,2*radius,2*radius);
   }
 }
 const N=Math.min(distant.length,Math.round((mobile?700:2480)*o.stars/100*quality().particles));
 const cached=gpuOn&&!mobile&&N>950&&canvas.width*canvas.height<5600000;
 const shiftX=(farYaw-yaw)*32,shiftY=(farTilt-tilt)*24;
 const refresh=!cached||effectsTime-farTime>.09||Math.abs(shiftX)>12||Math.abs(shiftY)>12||
   Math.abs(farX-offX)+Math.abs(farY-offY)>3;
 if(refresh){
  const ctx=cached?far:g;
  if(cached){
   const w=Math.ceil((W+40)*dpr),h=Math.ceil((H+40)*dpr);
   if(w!==farLayer.width||h!==farLayer.height){farLayer.width=w;farLayer.height=h}
   far.setTransform(dpr,0,0,dpr,20*dpr,20*dpr);
   far.clearRect(-20,-20,W+40,H+40);
   far.fillStyle=cool;farTime=effectsTime;farX=offX;farY=offY;farYaw=yaw;farTilt=tilt;
  }
  for(let i=0;i<N;i++){
    const p=distant[i],k=.035+.15*p.z;
    const x=((p.u*(W+40)+offX*k-yaw*32+p.z*8)%(W+40)+W+40)%(W+40)-20;
    const y=((p.v*(H+40)+offY*k-tilt*24)%(H+40)+H+40)%(H+40)-20;
    star(x,y,o.brightness*.01*(.22+.56*p.s)*(.84+.16*Math.cos(p.a+effectsTime*.83)),.51+1.23*p.s,p.z<.15,ctx,20);
  }
 }
 if(cached){
  g.globalAlpha=1;warmPaint=false;
  g.drawImage(farLayer,(refresh?0:shiftX)-20,(refresh?0:shiftY)-20,farLayer.width/dpr,farLayer.height/dpr);
 }
 const size=extent*.14*zoom;
 const cy=Math.cos(yaw),sy=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt);
 const scale=clamp(Math.sqrt(zoom),.8,1.6);
 const count=Math.min(orbits.length,Math.round(orbits.length*o.swarm/170*quality().particles));
 for(let i=0;i<count;i++){
   const p=orbits[i],a=p.a+effectsTime*p.rate;
   const u=Math.cos(a),v=Math.sin(a);
   const px=u*p.ax+v*p.bx,py=u*p.ay+v*p.by,pz=v*p.bz;
   const x=px*cy-pz*sy,zz=px*sy+pz*cy,y=py*ct-zz*st;
   const k=1/(1-(zz*ct+py*st)*.043);
   star(holeX+x*size*k,holeY+y*size*k,p.brightness*(.87+.13*Math.cos(p.phase+effectsTime)),p.size*k*scale,p.lum>.4,g);
 }
}
function draw(){
 g.globalAlpha=1;g.globalCompositeOperation='source-over';
 // Refresh earlier when a camera move would displace a decorative star.
 if(effectsTime-skyTime>=.015||Math.abs(centerX-skyX)+Math.abs(centerY-skyY)>.85||
    Math.abs(zoom-skyZoom)*extent>.7||(Math.abs(yaw-skyYaw)+Math.abs(tilt-skyTilt))*span>.8||
    Math.abs(progress-skyProgress)>.015||previewChanging){
  skyTime=effectsTime;skyX=centerX;skyY=centerY;skyZoom=zoom;skyYaw=yaw;skyTilt=tilt;skyProgress=progress;
  skyContext.globalAlpha=1;cosmos(skyContext);skyContext.globalAlpha=1;
  dust(skyContext,hubs,centerX,centerY,zoom,effectsTime,sparse,progress,focus,white);
 }
 g.drawImage(skyLayer,0,0,skyLayer.width/dpr,skyLayer.height/dpr);
 emission(g,centerX,centerY,blackR,effectsTime,tilt+(holeY/H-.5)*.24,yaw+(holeX/W-.5)*.56);
 trails(centerX,centerY,span,1-progress*.88);
 g.globalCompositeOperation='lighter';
 if(!focus)for(const v of groups){
   const p=hubs.get(v.id)!;spot(white,centerX+p.x*zoom,centerY+p.y*zoom,p.r*zoom*1.36,.041*p.light);
 }
 g.globalCompositeOperation='source-over';g.globalAlpha=1;
 horizon(g,holeX,holeY,blackR,effectsTime,tilt+(holeY/H-.5)*.24,yaw+(holeX/W-.5)*.56,0,lensTarget);
 g.globalCompositeOperation='lighter';
 const target=chosen&&!zen&&window.document.body.classList.contains('expanded')?'':chosen;
 function segment(a:typeof points[number],b:typeof points[number]){
  g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);
 }
 routes.flights.length=0;
 const drawLines=showLinks&&o.lines>0;
 // In reading mode, relationships live exclusively in the page panel.
 if(!chosen&&(drawLines||o.meteors>0)){
   // Connections follow the projected stars, not a second warped copy of them.
   g.save();g.beginPath();g.rect(0,0,W,H);g.moveTo(holeX+blackR,holeY);
   g.arc(holeX,holeY,blackR,0,tau);g.clip('evenodd');
   const muted=Math.min(1,...Array.from(hubs.values(),h=>h.light));
   // Batch local edges by the interpolated light of the dimmer endpoint.
   if(drawLines){
    // Classify each link once, including while folder highlight fades.
    const paths=Array.from({length:4},()=>new Map<number,Path2D>());
    const near=(span*.17)**2,mid=(span*.39)**2;
    for(const {a,b}of edges){
     if(a.show<.27||b.show<.27)continue;
     const dist=(a.x-b.x)**2+(a.y-b.y)**2;
     const level=a.root!==b.root?0:dist<near?3:dist<mid?2:1;
     const gain=Math.min(a.branchGain,b.branchGain);
     const layers=paths[level];
     let path=layers.get(gain);
     if(!path){path=new Path2D();layers.set(gain,path)}
     path.moveTo(a.x,a.y);path.lineTo(b.x,b.y);
    }
    for(let j=0;j<paths.length;j++){
     g.strokeStyle=color().line;g.lineWidth=.6+sparse*.18;
     const alpha=clamp([.028,.051,.098,.153][j]*(1+sparse*1.02)*(mobile?.74:1)*muted*o.lines*.01);
     for(const [gain,path] of paths[j]){g.globalAlpha=clamp(alpha*gain);g.stroke(path)}
    }
   }
   if(drawLines&&muted<.999){
     // During a preview keep only the local mesh bright. Batch by root.
     for(const [id,h] of hubs)if(h.light>1.001){
       g.beginPath();
       for(const {a,b}of edges)if(a.root===id&&b.root===id)segment(a,b);
       g.strokeStyle=color().line;g.globalAlpha=clamp((h.light-1)*.25*o.lines*.01);
       g.lineWidth=.83;g.stroke();
     }
   }
   routes.draw(g,rocketTime,focus,chosen,o.meteors,o.tone?color().jet:color().star,white,mobile);
   g.restore();
 }
 for(const p of points){
   if(p.x<-14||p.y<-14||p.x>W+14||p.y>H+14||Math.hypot(p.x-holeX,p.y-holeY)<blackR*.98)continue;
   const light=p.v.id===target,gain=p.branchGain===1?hubs.get(p.root)!.light:p.branchGain,boost=Math.max(0,gain-1);
   const base=p.show*(light?1:target?.45:1);
   const a=(base*Math.min(1,gain)+boost*(1.9-base))*(.78+.18*Math.sin(p.phase+effectsTime*1.87));
   const s=p.k, gold=light||p.phase<.64;
   spot(gold?fire:white,p.x,p.y,s*(light?8:6.25)*(1+.55*boost),clamp(a*(.52+.14*p.depth)));
   if((p.weight>.82-sparse*.09||light)&&s>1)spot(ray,p.x,p.y,s*(5.25+sparse*2.7),clamp(a*.67));
   g.globalAlpha=clamp(a*(1.1+p.lum*.46));g.fillStyle=gold?color().accent:o.tone?color().star:'#ecf6ff';
   g.beginPath();g.arc(p.x,p.y,s,0,tau);g.fill();
   if(p.v.id===chosen||p.v.id===hot){g.strokeStyle=color().accent;g.lineWidth=1;g.beginPath();g.arc(p.x,p.y,9,0,tau);g.stroke()}
 }
 g.globalAlpha=1;g.globalCompositeOperation='source-over';
}
const labelSizes=new Map<HTMLElement,[number,number]>();
function placeNames(){
 if(zen)return;
 // Group layout reads before writes. Do not unhide collision-rejected tags to measure them every frame.
 if(!labelSizes.has(vaultName)){
  labelSizes.set(vaultName,[vaultName.offsetWidth,15]);
  for(const e of names.values())e.hidden=false;
  for(const e of names.values())labelSizes.set(e,[e.offsetWidth,e.offsetHeight]);
 }
 const vw=labelSizes.get(vaultName)![0],vy=holeY+blackR*1.52+7;
 vaultName.style.transform='translate3d('+holeX+'px,'+vy+'px,0) translateX(-50%)';
 const avoid:number[][]=[[holeX-vw/2,vy,holeX+vw/2,vy+15]],margin=mobile?8:18;
 for(const [id,e] of names){
   const p=index.get(id);
   const gain=hubs.get(clusterOf(id))?.light??1;
   const local=p?.branchGain??branchLight.get(id)??1;
   const opacity=local===1?clamp(.38+.62*gain):Math.min(1,local);
   e.style.opacity=String(opacity);
   let x=p?.x??0,y=p?.y??0;
   if(!p){const m=marker(id);x=m.x;y=m.y}
   const sheet=mobile&&panel;
   const startX=sheet?sideInset:leftPanel?Math.min(W*.35,342)+6:0;
   const endX=sheet?W-sideInset:panel&&!leftPanel?W-Math.min(W*.35,342):W;
   const startY=sheet?topEdge+6:panel?92:58;
   const endY=sheet?bottomEdge-6:H-16;
   if(x<startX-10||x>endX+10||y<startY-16||y>endY+10){e.hidden=true;continue}
   const [w,ht]=labelSizes.get(e)!;
   const dir=x-w-8<startX+margin?1:x+w+8>endX-margin?-1:x<centerX?-1:1;
   const gap=mobile?14:8;
   let dx=clamp(x+(dir<0?-w-gap:gap),startX+margin,endX-w-margin);
   let dy=clamp(y-ht*.5-5,startY,endY-ht-5);
   // A wrapped label may be wider than half the available map. Keep
   // the selected star and its hit target clear even on a narrow phone.
   const beside=!mobile||x<dx-12||x>dx+w+12;
   if(!beside)dx=clamp(x-w*.5,startX+margin,endX-w-margin);
   const fits=(pY:number)=>(beside||y<pY-12||y>pY+ht+12)&&pY>=startY&&pY+ht<endY&&Math.hypot(clamp(holeX,dx,dx+w)-holeX,clamp(holeY,pY,pY+ht)-holeY)>blackR*1.32&&avoid.every(([l,t,r,b])=>dx>r+6||dx+w<l-6||pY>b+3||pY+ht<t-3);
   if(!fits(dy)){
    const test=[y-ht-14,y+14,dy-ht-8,dy+ht+8,dy-ht*2-12,dy+ht*2+12].find(fits);
    if(test===undefined){e.hidden=true;continue}dy=test;
   }
   if(e.hidden)e.hidden=false;
   avoid.push([dx,dy,dx+w,dy+ht]);e.style.transform='translate3d('+dx.toFixed(1)+'px,'+dy.toFixed(1)+'px,0)';
   e.classList.toggle('picked',id===chosen||id===focus);e.classList.toggle('west',dir<0);
   if(!p&&(x<dx||x>dx+w||y<dy||y>dy+ht)){g.globalAlpha=opacity;g.fillStyle=color().accent;g.beginPath();g.arc(x,y,2,0,tau);g.fill();g.strokeStyle=color().accent;g.lineWidth=.8;g.beginPath();g.arc(x,y,5,0,tau);g.stroke();g.globalAlpha=1}
 }
}
function nearest(x:number,y:number){
 if(Math.hypot(x-hitCore[0],y-hitCore[1])<hitCore[2]*1.18)return 'core';
 let id='',best=mobile?12:7;
 for(const [id,e] of names){if(!e.hidden&&!index.has(id)&&id!==focus){const p=marker(id);if(Math.hypot(p.x-x,p.y-y)<(mobile?14:9))return id}}
 for(const p of points){if(p.show<.18||focus&&!p.ancestry.includes(focus))continue;const d=Math.hypot(x-p.x,y-p.y);if(d<best){best=d;id=p.v.id}}
 if(!focus&&!id)for(const [key,h]of hubs){const m=marker(key);if(Math.hypot(m.x-x,m.y-y)<Math.max(12,h.r*.42*zoom)&&get(key).totalNotes>0)return key;}
 return id;
}
// Let any camera easing settle, then skip the expensive pass for a static scene.
const restore=returnView();
for(const name of ['pointerdown','pointermove','pointerup','pointercancel','wheel','keydown','input','change','click','scroll','resize'])
 window.addEventListener(name,()=>restore.activity(performance.now()),{passive:true,capture:true});
window.document.addEventListener('visibilitychange',()=>restore.activity(performance.now()));
let dirtyUntil=0,rocketTime=0,effectsTime=0,orbitFactor=1;
const wake=()=>{dirtyUntil=performance.now()+1650};
for(const name of ['keydown','pointermove','pointerleave','pointerup','click','resize','wheel'])window.addEventListener(name,wake,{passive:true,capture:true});
reduced.addEventListener('change',wake);
function frame(now:number){
 if(!canvas.isConnected)return;
 if(window.document.hidden||!W||!H){last=now;window.requestAnimationFrame(frame);return}
 const pose=restore.sample(now,o.returnDelay,!!flight||!!pointers.size||window.document.hidden||still,
   reduced.matches,yaw,tilt,panX,panY,goal);
 if(pose){
   ({yaw,tilt,panX,panY,zoom:goal}=pose);wake();
   if(!focus)zoom=goal;
 }
 if(started&&(still||reduced.matches)&&now>dirtyUntil){last=now;window.requestAnimationFrame(frame);return}
 const dt=clamp((now-last)/1000,0,.09);last=now;
 if(!still&&!reduced.matches){
   // Slow all selected clusters, with a second step for nested folders.
   const speed=focus?(get(focus).parentFolderId ? .02 : .08):1;
   orbitFactor+=(speed-orbitFactor)*(1-Math.exp(-dt*(speed<orbitFactor?18:9)));
   const advance=dt*o.velocity*.01;
   effectsTime+=advance;
   time+=advance*orbitFactor;
   // Integrate speed changes without advancing the orbital clock or jumping between notes.
   rocketTime+=dt*o.rocketSpeed*.01;
 }
 update(dt);
 draw();placeNames();
 window.requestAnimationFrame(frame);
}
const pointers=new Map<number,[number,number]>();
let pan=false,twist=0,drag=false,px=0,py=0,bx=0,by=0,dist=0;
const pinch=()=>{const [a,b]=Array.from(pointers.values());return Math.hypot(a[0]-b[0],a[1]-b[1])};
// A tap is fully handled in pointerup. Suppress the subsequent simulated
// click, which iOS/Chromium may otherwise send to the newly opened panel.
canvas.addEventListener('touchend',e=>e.preventDefault(),{passive:false});
canvas.onpointerdown=e=>{
 pointers.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId);tip.hidden=true;
 if(pointers.size>1){drag=true;dist=pinch();const [a,b]=[...pointers.values()];twist=Math.atan2(a[1]-b[1],a[0]-b[0]);return}
 pan=e.shiftKey||e.button===2;
 drag=false;px=bx=e.clientX;py=by=e.clientY;
};
canvas.onpointermove=e=>{
 const x=e.clientX,y=e.clientY;
 if(pointers.has(e.pointerId)){
   const prev=pointers.get(e.pointerId)!;pointers.set(e.pointerId,[x,y]);
   if(pointers.size===2){const next=pinch();scene.zoom(next/Math.max(1,dist));dist=next;
    const [a,b]=[...pointers.values()],theta=Math.atan2(a[1]-b[1],a[0]-b[0]);if(theta!==twist||y!==prev[1])restore.arm(performance.now());yaw+=theta-twist;twist=theta;
    tilt=clamp(tilt+(y-prev[1])*.004,-1.45,1.45);return}
   if(Math.hypot(x-bx,y-by)>5)drag=true;
   if(drag){
    if(!pan){restore.arm(performance.now());yaw+=(x-px)*.006;tilt=clamp(tilt+(y-py)*.006,-1.45,1.45)}
    else{panX+=x-px;panY+=y-py;holeX+=x-px;holeY+=y-py}
    hot=''
   }
   px=x;py=y;return;
 }
 if(zen||e.pointerType==='touch')return;
 pointer=[x,y];hot=nearest(x,y);canvas.style.cursor=hot?'pointer':'grab';
 tip.hidden=!hot;if(hot){tip.textContent=hot==='core'?(focus?tr('Torna al centro'):tr('Riepilogo')):get(hot).title;tip.style.left=clamp(x+14,6,W-tip.offsetWidth-6)+'px';tip.style.top=Math.min(y+13,H-38)+'px'}
};
canvas.onpointerleave=()=>{hot='';tip.hidden=true};
canvas.onpointercancel=e=>{pointers.delete(e.pointerId);drag=true};
canvas.onpointerup=e=>{
 if(!pointers.delete(e.pointerId))return;
 if(pointers.size){[px,py]=[...pointers.values()][0];return}
 if(drag||e.button===2)return;
 if(zen){toggle();return}
 const id=e.pointerType==='mouse'&&hot&&Math.hypot(e.clientX-pointer[0],e.clientY-pointer[1])<4?hot:nearest(e.clientX,e.clientY);hot='';tip.hidden=true;
 if(id==='core'){if(focus)home();else summary()}else if(id)act(id);else home();
};
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onwheel=e=>{e.preventDefault();scene.zoom(Math.exp(-clamp(e.deltaY,-150,150)*.0027))};
function layout(){measurePanel();wake()}
export const scene={
 layout(){layout();startTravel()},
 start(select:typeof act,reset:typeof home,zenToggle:typeof toggle,stats:typeof summary){
  if(location.search.includes('inspect=1'))Object.assign(window,{clusterProbe:()=>scene.inspect()});
  const observer=new ResizeObserver(layout);
  observer.observe(path);observer.observe(reader);
  act=select;home=reset;toggle=zenToggle;summary=stats;resize();window.addEventListener('resize',resize);labels();frame(performance.now());
 },
 set(id:string,withPanel:boolean){
  goal=1;panX=panY=0;
  const mark=id?marker(id):{x:W*.5,y:H*.5};
  const page=id&&get(id).kind==='note';
  const deeper=id&&focus&&id!==focus&&get(id).depth>get(focus).depth&&!chosen;
  zoomBase=deeper?Math.min(zoom*1.16,4.6):(!focus&&id&&zoom>1.2?Math.min(zoom*1.33,5.4):1);
  const visible=mark.x>6&&mark.x<W-6&&mark.y>58&&mark.y<H-58;
  anchored=visible&&!page&&!mobile;
  anchorX=page?(mobile?.5:.38):visible?mark.x/W:.5;
  anchorY=page?(mobile?.31:.5):visible?mark.y/H:.42;
  chosen=id&&get(id).kind==='note'?id:'';focus=chosen?parent(get(id)):id;panel=withPanel;
  if(!id){restore.cancel();yaw=0;tilt=0}orient();labels();startTravel();
 },
 refresh(){
    skyTime=farTime=-Infinity;
    if(started&&dpr!==Math.min(devicePixelRatio||1,quality().resolution))resize();
    white=glow(color().cloud);const rgb=color().accent.match(/[0-9a-f]{2}/gi)!.map(s=>parseInt(s,16)).join(',');
    fire=glow(rgb);wake()
 },
 inspect(){
  const m=focus?marker(focus):null;
  return {branchLight:Object.fromEntries(branchLight),light:Object.fromEntries([...hubs].map(([id,h])=>[id,h.light])),quality:quality().name,dpr,radii:points.map(p=>[p.v.bytes,p.k]),tour:flight?.clock??null,flights:routes.flights,ids:points.map(p=>p.v.id),links:relations.map(e=>[e.source,e.target]),gpu:gpu(),zoom,time,focus,chosen,panX,panY,tilt,yaw,holeX,holeY,blackR,anchorX:anchorX*W,anchorY:anchorY*H,m,extent,
   groups:groups.map(v=>({id:v.id,...marker(v.id)})),points:points.map(p=>[p.x,p.y,p.show,p.root])}
 },
 canFly(){return !!groups.length&&!still&&!reduced.matches&&!pointers.size},
 beginFlight(){
   if(flight||!scene.canFly())return false;
   flight={path:flightPath(),clock:0,yaw,tilt,zoom,x:holeX/W,y:holeY/H,focus,chosen,zen};
   hovered=null;zen=true;focus=chosen=hot='';tip.hidden=true;wake();return true;
 },
 takeOver(e:PointerEvent){
   if(!flight)return;
   // Continue from the exact rendered frame. The old selection and its
   // magnification would otherwise pull the camera back on the next frame.
   restore.arm(performance.now());flight=undefined;goal=zoom;zoomBase=1;panX=panY=progress=0;
   panel=zen=false;orient();labels();wake();
   if(e.type==='pointermove'){
     pointers.set(e.pointerId,[e.clientX,e.clientY]);
     drag=true;pan=e.shiftKey;px=bx=e.clientX;py=by=e.clientY;
   }
 },
 endFlight(){
   if(!flight)return;
   ({yaw,tilt,zoom,focus,chosen,zen}=flight);
   holeX=flight.x*W;holeY=flight.y*H;flight=undefined;
   progress=focus?1:0;
   for(const p of points)p.show=!focus||p.ancestry.includes(focus)?1:o.dim*.01;
   wake();
 },
 zoom(f:number){travel=travelDuration;goal=clamp(goal*f,.55,Math.max(goal,4))},
 pause(){still=!still;return still},
 links(){showLinks=!showLinks;return showLinks},
 zen(v:boolean){zen=v;hot='';tip.hidden=true;labels();layout()},
};
