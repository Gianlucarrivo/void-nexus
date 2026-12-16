import {icon} from '../icons';
import {parentPath,linkCount,noteCount} from './descriptions';
import {systemPose,orbitalRate,peripheralOrbits,scintillation} from './local-orbit';
import {labelPose,reserveAnchor,type LabelPose} from './label-layout';
import {tr} from '../i18n';
import {makeElement,isTarget} from '../dom';
import {returnView} from './return-view';
import {hoverLights,hoverSpread,hoverBeacon,stellarRise,waveLight} from './hover';
import {noteRadius,pageWeight} from './render-profile';
import {source} from './source';
import {flightPath} from './flight';
import {rockets} from './rockets';
import {dust} from './atmosphere';
import {stars,sectors,roots,groups,children,get,relations,parent,graph,links} from './model';
import {tau,clamp,glow,stellarLight,pointerLight,prepareSky,firmament,distant,halo} from './sky';
import type {CelestialNode,Vec3} from '../types';
import {options as o,color,quality} from './options';
import {diskPose,lensFrame} from './disk-pose';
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
function noteLights(){
 const {accent,star:cool}=color();
 return [cool,accent].map(hex=>[stellarLight(hex,false),...Array.from({length:4},(_,i)=>stellarLight(hex,true,i*.83))]);
}
let lights=noteLights(),lightPalette=color();
const pointerFlare=pointerLight();
const white=glow('219,219,218'),fire=glow('255,253,248');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let W=0,H=0,dpr=1,mobile=false,span=1,time=0,zoom=1,goal=1,yaw=0,tilt=0,still=false,zen=false,focus='',chosen='',hot='',nearby='',panel=false,showLinks=true;
let hitCore=[0,0,20],last=0,pressed='',hoverX=0,hoverY=0;
function prepareScene(){
 const points=stars.map(s=>{
   const centre=s.u===0&&s.vLocal===0,beacon=hoverBeacon(centre,s.lum);
   // Stable magnitude from the existing seeded light. File weight still
   // distinguishes long notes, even in a vault full of similar titles.
   const magnitude=.66+.62*s.lum+(beacon?.44:0)+(centre?.16:0);
   return {...s,beacon,magnitude,spread:0,wave:0,from:0,delay:0,lit:false,weight:pageWeight(s.v.bytes),
    x:0,y:0,k:0,depth:0,show:1,branchGain:1,gain:1,nx:0,ny:0};
 });
 const index=new Map(points.map(p=>[p.v.id,p]));
 const edges=relations.map(e=>({a:index.get(e.source)!,b:index.get(e.target)!})).filter(e=>e.a&&e.b);
 const routes=rockets(edges);
 const sparse=clamp((590-points.length)/470);
 const reach=points.reduce((max,p)=>Math.max(max,p.system.radius+p.system.size),1);
 const suns=points.filter((p,i)=>p.system.folder&&points[i-1]?.system!==p.system)
   .map(p=>({p,id:p.system.folder,spread:0,x:0,y:0,nx:0,ny:0}));
 const bySun=new Map(suns.map(s=>[s.id,s]));
 const population=Math.max(1,...roots.map(n=>n.totalNotes));
 const visibleByGroup=new Map<string,typeof points>();
 for(const p of points)for(const id of p.ancestry){
  const bucket=visibleByGroup.get(id)??[];bucket.push(p);visibleByGroup.set(id,bucket)
 }
 return {points,index,edges,routes,sparse,population,reach,suns,bySun,visibleByGroup};
}
let {points,index,edges,routes,sparse,population,reach,suns,bySun,visibleByGroup}=prepareScene();
const hubs=new Map<string,{x:number,y:number,z:number,r:number,a:number,light:number}>();
let centerX=0,centerY=0,holeX=0,holeY=0,blackR=0,progress=0,started=false;
const names=new Map<string,HTMLButtonElement>();
let act:(id:string)=>void=()=>{},home:()=>void=()=>{},toggle:()=>void=()=>{},summary:()=>void=()=>{};
const compact=matchMedia('(max-width:759px), (pointer:coarse) and (max-width:1024px)');
const reader=window.document.getElementById('reader')!;
const toolbar=window.document.querySelector('header')!;
let topEdge=0,bottomEdge=0,leftEdge=0,rightEdge=0;
function measurePanel(){
 // Measure the actual unoccluded rectangle, including the safe insets.
 // Offsets ignore the panel entrance animation. No per-frame reads.
 leftEdge=topEdge=0;rightEdge=W;bottomEdge=H;
 if(!panel||zen||reader.hidden)return;
 topEdge=toolbar.offsetTop+toolbar.offsetHeight;
 if(mobile){
   leftEdge=reader.offsetLeft;rightEdge=leftEdge+reader.offsetWidth;
   bottomEdge=reader.offsetTop;
 }else if(leftPanel)leftEdge=reader.offsetLeft+reader.offsetWidth;
 else rightEdge=reader.offsetLeft;
}
function resize(){
 W=innerWidth;H=innerHeight;mobile=compact.matches;dpr=Math.min(devicePixelRatio||1,quality().resolution);
 skyTime=farTime=-Infinity;labelSizes.clear();labelPoses.clear();planAnchors();
 orient();canvas.width=W*dpr;canvas.height=H*dpr;g.setTransform(dpr,0,0,dpr,0,0);
 skyLayer.width=canvas.width;skyLayer.height=canvas.height;skyContext.setTransform(dpr,0,0,dpr,0,0);
}
function label(n:CelestialNode){
 const e=makeElement('button');e.hidden=true;e.className='tag '+n.kind;e.dataset.id=n.id;
 const title=makeElement('strong');title.textContent=n.title;
 e.onpointerenter=event=>{
  if(event.pointerType!=='touch')queueTip(n.id,event.clientX,event.clientY,e);
 };
 e.onpointerleave=hideTip;
 e.onfocus=()=>{
  if(e.matches(':focus-visible')){
   const rect=e.getBoundingClientRect();queueTip(n.id,rect.left+rect.width/2,rect.bottom,e);
  }
 };
 e.onblur=hideTip;
 const suffix=n.title.lastIndexOf(' · ');
 if(n.kind==='note'&&suffix>0){const name=n.title.slice(0,suffix),num=n.title.slice(suffix+3);title.textContent='';const cut=makeElement('span');cut.textContent=name;title.append(cut,' · '+num)}
 const sub=makeElement('span');sub.textContent=n.kind==='note'?'':n.totalNotes+' '+(n.totalNotes===1?tr('nota'):tr('note'));
 e.append(title,sub);e.setAttribute('aria-label',n.title+(sub.textContent?', '+sub.textContent:''));
 e.onclick=()=>{if(n.id!==focus||chosen)act(n.id)};
 layer.append(e);names.set(n.id,e);
}
function labels(){
 labelSizes.clear();names.clear();layer.replaceChildren();hot=nearby='';hideTip();
 if(chosen){
   label(get(chosen));
 }else if(focus){
   const list=children(focus);
   if(visibleByGroup.get(focus)?.length)label(get(focus));
   for(const v of list.filter(v=>v.kind==='folder'&&v.totalNotes))label(v);
   for(const v of list.filter(v=>v.kind==='note'&&v.title!==get(focus).title).slice(0,names.size>1?1:6))label(v);
 }else groups.forEach(label);
 for(const id of labelPoses.keys())if(!names.has(id))labelPoses.delete(id);
}
function spot(tex:HTMLCanvasElement,x:number,y:number,s:number,a:number){
 g.globalAlpha=clamp(a);g.drawImage(tex,x-s,y-s,2*s,2*s);
}
// Rotate the same world as the central swarm. Keep the camera unrestricted
// in yaw and limit only the distribution of stars along the orbital normal.
let cy=1,sy=0,ct=1,st=0,orbitScale=1;
function project(x:number,y:number,z:number):Vec3{
 const xx=x*cy-z*sy,zz=x*sy+z*cy;
 const yy=y*ct-zz*st,depth=zz*ct+y*st;
 const k=1/(1-depth*.19);
 return [orbitScale*xx*k,orbitScale*yy*k,depth];
}
let zoomBase=1,pageScale=1,folderScale:number|undefined;
let savedFolder='',savedScale=1;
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
let panX=0,panY=0,preferLeft=false,leftPanel=false;
let extent=1;
function mean(bucket:typeof points,raw=false){
 let x=0,y=0;
 for(const p of bucket){x+=raw?p.nx:p.x;y+=raw?p.ny:p.y}
 return {x:x/(bucket.length||1),y:y/(bucket.length||1)};
}
const anchors=new Map<string,{x:number,y:number}>();
function planAnchors(){
 anchors.clear();
 const reserved:Array<{x:number,y:number}>=[];
 for(const n of groups){
   const members=visibleByGroup.get(n.id),sector=sectors.get(n.id);
   if(!members?.length||!sector)continue;
   let x=0,y=0;
   for(const p of members){
     x+=p.radial*Math.cos(sector.angle+p.offset);
     y+=p.radial*Math.sin(sector.angle+p.offset);
   }
   const anchor=reserveAnchor(x/members.length,y/members.length,reserved,mobile?.69:.56);
   anchors.set(n.id,anchor);reserved.push(anchor);
 }
}
function marker(id:string){
 const anchor=!focus&&anchors.get(id);
 if(anchor){
   const a=time*orbitalRate,c=Math.cos(a),s=Math.sin(a);
   const [x,y]=project(anchor.x*c-anchor.y*s,anchor.x*s+anchor.y*c,hubs.get(id)?.z??0);
   return {x:holeX+x*zoom,y:holeY+y*zoom};
 }
 // Label hit boxes follow the orbit before preview expansion. Otherwise a
 // stationary pointer near the edge can alternate between enter and leave.
 const sun=bySun.get(id);
 if(sun)return {x:holeX+sun.nx*zoom,y:holeY+sun.ny*zoom};
 const list=visibleByGroup.get(id);
 if(list?.length){
  const m=mean(list,true);
  return {x:holeX+m.x*zoom,y:holeY+m.y*zoom};
 }
 return {x:W*.5,y:H*.5}
}
function orient(){
 leftPanel=panel&&!mobile&&preferLeft;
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
window.addEventListener('blur',()=>{hovered=null;hot=nearby='';hideTip();canvas.classList.remove('over-target');wake()});
// Only sibling folders share this fade. The selected folder's own notes
// and the dimming applied by the camera are independent of the preview.
const branchLight=new Map<string,number>();
let branchTarget='',peers=new Set<string>();
let previewLight=hoverLights();
function previewBranch(id:string,dt:number){
 const node=id?get(id):undefined;
 let folder=node?.kind==='folder'?node:undefined;
 if(node?.kind==='note'&&focus){
   const path=index.get(id)!.ancestry;
   const at=path.indexOf(focus);
   if(at>=0&&at<path.length-2)folder=get(path[at+1]);
 }
 const next=focus&&folder?.parentFolderId?folder.id:'';
 if(next!==branchTarget){
   branchTarget=next;
   peers=new Set(next?(graph.children.get(parent(get(next)))??[]).filter(k=>get(k).kind==='folder'):[]);
   for(const k of peers)if(!branchLight.has(k))branchLight.set(k,1);
 }
 if(!branchLight.size)return next;
 for(const [k,v] of branchLight){
   const target=k===next ? 1.42 : peers.has(k) ? .68 : 1;
   const gain=previewLight(k,v,target,dt,reduced.matches);
   if(target===1&&gain===1)branchLight.delete(k);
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
// Freeze the entry point in projected space. Rotation and pointer movement
// within the same cluster must not chase or restart the advancing front.
let waveGroup='',waveTime=0;
function advanceWave(group:string,id:string,dt:number){
 if(group!==waveGroup){
  waveGroup=group;waveTime=0;
  for(const p of points){p.from=p.wave;p.lit=false}
  const bucket=visibleByGroup.get(group);
  if(bucket?.length){
   const start=index.get(id)??bySun.get(id)??marker(group);
   let farthest=1;
   for(const p of bucket){
    p.lit=true;
    p.delay=Math.hypot(p.x-start.x,p.y-start.y);
    farthest=Math.max(farthest,p.delay);
   }
   for(const p of bucket)p.delay/=farthest;
  }
 }
 if(waveTime>=1.05)return;
 waveTime=reduced.matches?1.05:waveTime+dt;
 for(const p of points)if(p.lit||p.wave>0)
  p.wave=waveLight(p.from,p.lit,waveTime,p.delay,reduced.matches);
}
let previewChanging=false;
function rootPositions(dt:number){
 previewChanging=false;
 if(hovered&&(!hovered.isConnected||!hovered.getClientRects().length))hovered=null;
 const id=zen||chosen?'':hovered?.dataset.id||(hot!=='core'?hot||nearby:'');
 const local=previewBranch(id,dt);
 const preview=id&&!local&&!focus?clusterOf(id):'';
 advanceWave(local||preview,id,dt);

 for(const n of roots){
  const sector=sectors.get(n.id);
  if(!sector)continue;
  const a=sector.angle+time*orbitalRate;
  const z=.075*Math.sin(sector.angle*2+1);
  const [x,y]=project(Math.cos(a)*.74,Math.sin(a)*.74,z);
  const density=o.density*.01;
  const before=hubs.get(n.id)?.light??1;
  const target=preview?(preview===n.id?1.72:.38):1;
  const light=previewLight(n.id,before,target,dt,reduced.matches);
  if(Math.abs(target-before)>.001)previewChanging=true;
  hubs.set(n.id,{light,x,y,z,r:extent*(.14+.24*density+Math.sqrt(n.totalNotes/population)*.25),a});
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
function trails(cx:number,centerY:number,R:number,opacity:number){
 g.save();g.translate(cx,centerY);
 for(const p of peripheralOrbits){
   const a=p.initial+effectsTime*p.rate;
   const xx=p.ux*cy,xy=p.uy*ct-p.ux*sy*st;
   const yx=p.vx*cy-p.vz*sy,yy=p.vy*ct-(p.vx*sy+p.vz*cy)*st;
   const x=(xx*Math.cos(a)+yx*Math.sin(a))*R,y=(xy*Math.cos(a)+yy*Math.sin(a))*R;
   if(Math.abs(x+cx-W*.5)>W*.5+R*1.6||Math.abs(y+centerY-H*.5)>H*.5+R*1.6)continue;
   const b=a-p.arc;
   const tx=(xx*Math.cos(b)+yx*Math.sin(b))*R,ty=(xy*Math.cos(b)+yy*Math.sin(b))*R;
   // A cubic tangent to both ends of a short circular arc remains smooth
   // under projection. Use one stroke to avoid seams between segments.
   const k=4/3*Math.tan(p.arc/4)*R;
   const tail=g.createLinearGradient(tx,ty,x,y),ink=color().star;
   tail.addColorStop(0,ink+'00');tail.addColorStop(.28,ink+'19');
   tail.addColorStop(.78,ink+'82');tail.addColorStop(1,ink+'f7');
   g.lineWidth=mobile?.66:.83;g.strokeStyle=tail;g.globalAlpha=opacity*.92;
   g.beginPath();g.moveTo(tx,ty);
   g.bezierCurveTo(tx+k*(yx*Math.cos(b)-xx*Math.sin(b)),ty+k*(yy*Math.cos(b)-xy*Math.sin(b)),
    x-k*(yx*Math.cos(a)-xx*Math.sin(a)),y-k*(yy*Math.cos(a)-xy*Math.sin(a)),x,y);
   g.stroke();
   const pulse=.94+.09*Math.sin(4.1*effectsTime+p.initial*15);
   spot(white,x,y,10*pulse,opacity*.72);
   spot(lights[0][0],x,y,(mobile?9:13)*pulse,opacity);
 }
 g.restore();
}
// Apply only the remaining fraction of a smoothstep so the destination can
// follow the orbit. A second tap starts from the actual displayed pose.
const travelDuration=.5;
let travel=travelDuration,lensTarget=0;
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
 cy=Math.cos(yaw);sy=Math.sin(yaw);ct=Math.cos(tilt);st=Math.sin(tilt);
 // One scale for both axes. Only the 3D camera foreshortens the circle.
 orbitScale=Math.min(extent*1.04,Math.min(W,H)*(mobile?.402:.437)/Math.max(1.2,reach+.04));
 rootPositions(dt);
 const R=Math.max(9,extent*(mobile?.126:.102))*o.radius*.01;
 progress=lerp(progress,focus?1:0);
 const selected=index.get(chosen);
 const reading=!!chosen&&!zen&&window.document.body.classList.contains('expanded');
 const candidates=focus?visibleByGroup.get(focus)??[]:points;
 const spread=o.density*.01;
 // The planner stores each neighbourhood consecutively. Its centre and
 // orientation only need to be evaluated once for all of its satellites.
 let lastSystem:typeof stars[number]['system']|undefined,pose:ReturnType<typeof systemPose>|undefined;
 for(const p of points){
   const h=hubs.get(p.root)!;
   const system=p.system,plane=h.z+system.z;
   if(lastSystem!==system||!pose){
    pose=systemPose(system,h.a,spread);
    lastSystem=system;
    const sun=bySun.get(system.folder);
    if(sun){
     const [sx,sy,sz]=project(pose.x,pose.y,plane);
     const bend=deflection(Math.hypot(sx,sy)/R,sz);
     [sun.nx,sun.ny]=clearCore(sx*bend,sy*bend,R*1.45+6,p.phase);
    }
   }
   const [ax,ay,z]=project(pose.x+p.u*pose.cos-p.vLocal*pose.sin,
                           pose.y+p.u*pose.sin+p.vLocal*pose.cos,plane+p.z);
   const d=deflection(Math.hypot(ax,ay)/R,z);
   p.depth=1/(1-z*.19);p.branchGain=branchGain(p.ancestry);
   const groupGain=p.branchGain===1?h.light:p.branchGain;
   // Sibling labels remain legible while the stars behind them recede.
   const ambient=Math.min(1,groupGain);
   p.gain=ambient*(p.branchGain<1?ambient:1)+p.wave*.72;
   [p.nx,p.ny]=clearCore(ax*d,ay*d,R*1.45+6,p.phase);
   const active=selected?p.root===selected.root:p.ancestry.includes(focus);
   p.show=lerp(p.show,reading?.90:!focus||p===selected?1:active?(chosen?.46:1):o.dim*.01);
 }
 const target=selected?{x:selected.nx,y:selected.ny}:mean(candidates,true);
 const pin=focus&&candidates.length>0;
 // Selecting a note can only widen the view to fit its real neighbours.
 // Keep the user's manual wheel/pinch multiplier separate from this ceiling.
 const magnification=pin?o.scale*.01*(1+Math.min(.9,get(focus).depth*.44)):1;
 let scale=selected?pageScale:pin?folderScale??Math.max(zoomBase,magnification):1;
 const framed=pin&&panel&&!zen&&!reading;
 const px=framed?(leftEdge+rightEdge)*.5:W*.5;
 const py=framed?(topEdge+bottomEdge)*.5:H*.5;
 if(pin){
   // Fit every projected descendant, including asymmetric groups, before
   // applying the user's wheel or pinch. Leave room for the star and hit area.
   const margin=mobile?16:26;
   const halfWidth=Math.max(1,(framed?(rightEdge-leftEdge):W)*.5-margin);
   const halfHeight=Math.max(1,(framed?(bottomEdge-topEdge):H)*.5-margin);
   let dx=0,dy=0;
   if(selected){
    // Fit real neighbours when a page opens. Keep manual zoom independent
    // of brightness so the map cannot jump as the link slider reaches zero.
    if(links.get(chosen)?.size){
     // Keep the central shadow in view as a reference during the flight.
     dx=Math.abs(target.x)+R*1.6;
     dy=Math.abs(target.y)+R*1.6;
    }
    for(const id of links.get(chosen)??[]){
     const p=index.get(id);
     if(!p)continue;
     dx=Math.max(dx,Math.abs(p.nx-target.x));
     dy=Math.max(dy,Math.abs(p.ny-target.y));
    }
   }else{
    for(const sun of suns)if(sun.p.ancestry.includes(focus)){
     dx=Math.max(dx,Math.abs(sun.nx-target.x));
     dy=Math.max(dy,Math.abs(sun.ny-target.y));
    }
    for(const p of candidates){
     dx=Math.max(dx,Math.abs(p.nx-target.x));
     dy=Math.max(dy,Math.abs(p.ny-target.y));
    }
   }
   if(dx>0)scale=Math.min(scale,halfWidth/dx);
   if(dy>0)scale=Math.min(scale,halfHeight/dy);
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
  if(travel===travelDuration){holeX=tx;holeY=ty}
 }else{holeX=glide(holeX,tx);holeY=glide(holeY,ty)}
 centerX=holeX;centerY=holeY;blackR=R*zoom;hitCore=[holeX,holeY,blackR];
 for(const p of points){
   p.x=holeX+p.nx*zoom;p.y=holeY+p.ny*zoom;
   const rise=focus?0:p.wave>0&&p.wave<1?stellarRise(p.wave,p.phase):p.wave;
   const normal=noteRadius(p.weight,zoom,mobile);
   const overview=normal*p.magnitude*(1+rise*(p.beacon?.93:.07+.18*p.lum));
   p.k=normal+(overview-normal)*(1-progress);
   if(focus||zen||reduced.matches||hubs.get(p.root)!.light<=1.001)p.spread=0;
 }
 for(const sun of suns){
   sun.x=holeX+sun.nx*zoom;sun.y=holeY+sun.ny*zoom;
   if(focus||zen||reduced.matches||hubs.get(sun.p.root)!.light<=1.001)sun.spread=0;
 }
 // Move the projected members together, including hit targets, link
 // endpoints and folder stars. Never feed this back into camera framing.
 if(!focus&&!zen&&!reduced.matches){
  for(const [id,h] of hubs)if(h.light>1.001)lift(id,clamp((h.light-1)/.72),dt);
 }
 started=true;
 return candidates;
}
function lift(id:string,t:number,dt:number){
 const group=visibleByGroup.get(id);
 if(!group?.length)return;
 const {x,y}=mean(group);
 function expand(p:{x:number,y:number,spread:number},key:string){
  // Never recompute displacement from a moving cursor. A star already
  // expanded stays exactly where it was acquired, even halfway through.
  if(key!==hot){
   const target=hoverSpread(t);
   p.spread+=clamp(target-p.spread,-dt*.32,dt*.32);
  }
  if(!p.spread)return;
  const u=p.x+(p.x-x)*p.spread,v=p.y+(p.y-y)*p.spread;
  const r=Math.hypot(u-holeX,v-holeY);
  const k=Math.max(1,blackR*1.45/Math.max(.001,r));
  p.x=holeX+(u-holeX)*k;p.y=holeY+(v-holeY)*k;
 }
 for(const p of group)expand(p,p.v.id);
 for(const sun of suns)if(sun.p.root===id)expand(sun,sun.id);
}
// Every orbit is a linear combination of two fixed world-space vectors.
// Only the phase and the camera basis need to change between frames.
const orbits=halo.map(p=>{
 const ca=Math.cos(p.axis),sa=Math.sin(p.axis),si=Math.sin(p.inc);
 return {...p,rate:.94/Math.pow(p.r,1.5),ax:p.r*ca,ay:p.r*sa,
   bx:-p.r*sa*si,by:p.r*ca*si,bz:p.r*Math.cos(p.inc),
   brightness:(.28+.65*p.lum)*(1-p.r*.082),size:.42+1.06*p.s};
});
function backgroundGain(){return 1-.91*progress}
function cosmos(g:CanvasRenderingContext2D){
 const bw=Math.max(W*1.12,H*1.76),bh=bw/1.62;
 const offX=holeX-W/2,offY=holeY-H/2;
 // Let the curtains drift behind the fixed controls using the same clock
 // as the orbits. This also freezes them on pause and reduced motion.
 const drift=o.theme===1?Math.sin(.115*effectsTime+.45*Math.sin(yaw))*.011*W:0;
 g.drawImage(firmament(o.brightness,o.clouds,o.theme,o.tone),(W-bw)*.5+drift+clamp(offX*.05,-W*.047,W*.047),(H-bh)*.5+clamp(offY*.05,-H*.04,H*.04),bw,bh);
 const gpuOn=gpu(),accent='#fffdf8',cool='#eaeaea';
 const frame=gpuOn?null:lensFrame(yaw+(holeX/W-.5)*.56,tilt+(holeY/H-.5)*.24,effectsTime);
 let warmPaint=false;
 g.fillStyle=cool;
 function star(x:number,y:number,alpha:number,s:number,warm:boolean,g:CanvasRenderingContext2D,pad=6){
   if(frame&&o.bend){
    const u=x-holeX,v=y-holeY,l=Math.hypot(u,v),r=l/blackR;
    if(r>0&&r<4.96){
     const a=(frame[0]*u+frame[3]*v)/l,b=(frame[1]*u+frame[4]*v)/l;
     const fade=clamp((4.96-r)/1.84),power=o.bend*.01*fade*fade*(3-2*fade);
     const turn=power*(3.36+1.12*a+.69*b)/(2+r*r);
     const c=Math.cos(turn),s=Math.sin(turn),d=deflection(r,-1);
     x=holeX+(u*c-v*s)*d;y=holeY+(v*c+u*s)*d;
    }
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
 // Keep the cached starfield at full strength and fade it once on composition.
 const starGain=backgroundGain();
 const distantGain=cached?1:starGain;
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
    star(x,y,distantGain*o.brightness*.0034*(.22+.56*p.s)*(.84+.16*Math.cos(p.a+effectsTime*.83)),.51+1.23*p.s,p.z<.15,ctx,20);
  }
 }
 if(cached){
  g.globalAlpha=starGain;warmPaint=false;
  g.drawImage(farLayer,(refresh?0:shiftX)-20,(refresh?0:shiftY)-20,farLayer.width/dpr,farLayer.height/dpr);
 }
 const size=blackR*1.04;
 const scale=clamp(Math.sqrt(zoom),.8,1.6);
 const count=Math.min(orbits.length,Math.round(orbits.length*o.swarm/170*quality().particles));
 for(let i=0;i<count;i++){
   const p=orbits[i],a=p.a+effectsTime*p.rate;
   const u=Math.cos(a),v=Math.sin(a);
   const px=u*p.ax+v*p.bx,py=u*p.ay+v*p.by,pz=v*p.bz;
   const x=px*cy-pz*sy,zz=px*sy+pz*cy,y=py*ct-zz*st;
   const k=1/(1-(zz*ct+py*st)*.043);
   star(holeX+x*size*k,holeY+y*size*k,starGain*.32*p.brightness*(.87+.13*Math.cos(p.phase+effectsTime)),p.size*k*scale*.76,p.lum>.4,g);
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
  dust(skyContext,hubs,centerX,centerY,zoom,effectsTime,sparse,backgroundGain());
 }
 g.drawImage(skyLayer,0,0,skyLayer.width/dpr,skyLayer.height/dpr);
 const pose=diskPose(o.theme,o.tilt,yaw+(holeX/W-.5)*.56,tilt+(holeY/H-.5)*.24,time*orbitalRate);
 if(o.outerStars)trails(centerX,centerY,span,1-progress*.88);
 g.globalCompositeOperation='source-over';g.globalAlpha=1;
 horizon(g,holeX,holeY,blackR,effectsTime,pose,lensTarget);
 g.globalCompositeOperation='lighter';
 const target=chosen&&!zen&&window.document.body.classList.contains('expanded')?'':chosen;
 function clipCore(){
  g.save();g.beginPath();g.rect(0,0,W,H);g.moveTo(holeX+blackR,holeY);
  g.arc(holeX,holeY,blackR,0,tau);g.clip('evenodd');
 }
 function segment(a:typeof points[number],b:typeof points[number]){
  g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);
 }
 routes.flights.length=0;
 const drawLines=showLinks&&o.lines>0;
 const pointed=!chosen&&!zen?index.get(hovered?.dataset.id||hot):undefined;
 const sourcePoint=target?index.get(target):undefined;
 const neighbours=sourcePoint&&o.pageLines>0?links.get(target):undefined;
 if(sourcePoint&&neighbours?.size){
   // The reader and the canvas share one deduplicated inbound/outbound set.
   // Preserve the actual projected positions, even across folder boundaries.
   clipCore();
   g.beginPath();
   for(const id of neighbours){
    const end=index.get(id);
    if(end)segment(sourcePoint,end);
   }
   g.strokeStyle=color().star;g.lineWidth=.82;
   g.globalAlpha=clamp(o.pageLines*.0058*Math.min(1,Math.sqrt(16/neighbours.size)));
   g.stroke();g.restore();
 }else if(!chosen&&(drawLines||o.meteors>0)){
   // Connections follow the projected stars, not a second warped copy of them.
   clipCore();
   // Batch local edges by the interpolated light of the dimmer endpoint.
   if(drawLines){
    // Classify each link once, including while folder highlight fades.
    const paths=Array.from({length:4},()=>new Map<number,Path2D>());
    const near=(span*.17)**2,mid=(span*.39)**2;
    for(const {a,b}of edges){
     if(a.show<.27||b.show<.27)continue;
     const dist=(a.x-b.x)**2+(a.y-b.y)**2;
     const level=a.root!==b.root?0:dist<near?3:dist<mid?2:1;
     const gain=Math.round(Math.min(a.gain,b.gain)*16)/16;
     const layers=paths[level];
     let path=layers.get(gain);
     if(!path){path=new Path2D();layers.set(gain,path)}
     path.moveTo(a.x,a.y);path.lineTo(b.x,b.y);
    }
    for(let j=0;j<paths.length;j++){
     g.strokeStyle=color().line;g.lineWidth=.63+sparse*.13;
     const alpha=clamp([.025,.068,.20,.47][j]*(1+sparse*1.02)*(mobile?.74:1)*o.lines*.01);
     for(const [gain,path] of paths[j]){g.globalAlpha=clamp(alpha*gain);g.stroke(path)}
    }
   }
   if(drawLines&&pointed&&pointed.show>=.27){
     // Trace each real neighbour once, even for reciprocal links.
     const neighbours=links.get(pointed.v.id);
     if(neighbours?.size){
      g.beginPath();
      for(const key of neighbours){
       const end=index.get(key);
       if(end&&end.show>=.27)segment(pointed,end);
      }
      g.strokeStyle=color().line;
      g.globalAlpha=clamp(o.lines*.023*Math.min(1,Math.sqrt(12/neighbours.size)));
      g.lineWidth=.74;g.stroke();
     }
   }
   routes.draw(g,rocketTime,focus,chosen,o.meteors,o.tone&&!color().graphite?color().jet:color().star,white,mobile);
   g.restore();
 }
 for(const p of points){
   if(p.x<-14||p.y<-14||p.x>W+14||p.y>H+14||Math.hypot(p.x-holeX,p.y-holeY)<blackR*.98)continue;
   const light=p.v.id===target,gain=p.gain,boost=Math.max(0,gain-1);
   const endpoint=neighbours?.has(p.v.id);
   const base=light?1:target?p.show*.54:p.show;
   const a=p.depth*(base+boost*.65*(1.9-base))*scintillation(p.phase,p.lum,effectsTime*2.5);
   const radius=.20+.82*p.k+progress*(.12-.11*p.k);
   const size=Math.min(mobile?13:15.5,radius*(.65+.26*progress)*8);
   const sprite=lights[p.phase<.64?1:0];
   const flare=sprite[1+Math.floor(p.phase*4/tau)];
   // Let the inner dust resolve through dense graphs. Keep every live
   // target at full strength on hover, selection and drill-down.
   const distance=(Math.hypot(p.x-holeX,p.y-holeY)/blackR-3.36)/2.38;
   const fade=clamp(Math.max(distance,progress,boost/.42));
   const alpha=clamp(a*(.88+p.lum*.51)*(p.beacon?1.2:.88+p.wave*.06))*Math.min(1,gain)*(.47+.53*fade*fade*(3-2*fade));
   // Cross-fade the diffraction spikes instead of switching sprites mid-ramp.
   const idleRays=focus ? .09 : .24;
   const rays=p.beacon?idleRays+(1-idleRays)*stellarRise(p.wave,p.phase):0;
   if(p===pointed){
    spot(pointerFlare,p.x,p.y,mobile?24:32,1);
    spot(lights[0][0],p.x,p.y,9,1);
   }else if(light){
    spot(lights[0][1],p.x,p.y,mobile?17:22,1);
    spot(lights[0][0],p.x,p.y,8,1);
   }else{
    if(rays<1)spot(sprite[0],p.x,p.y,size,alpha*(1-rays));
    if(rays>0){
     // Light the same compact centres at every level, without scaling the
     // constellation or its hit targets as the wave reaches a subfolder.
     const reach=focus?size+(15-size)*p.wave:size*(1.31-.23*p.wave);
     spot(flare,p.x,p.y,reach,alpha*rays);
    }
    if(focus&&p.wave>0&&!p.beacon)spot(sprite[0],p.x,p.y,8,alpha*p.wave*.32);
    if(endpoint)spot(lights[0][0],p.x,p.y,8,clamp(o.pageLines*.008));
   }
 }
 // Folder stars are real navigation targets, separate from the note graph.
 for(const sun of suns){
   const {p,id,x,y}=sun;
   if(x<0||x>W||y<0||y>H||Math.hypot(x-holeX,y-holeY)<blackR*1.2)continue;
   const gain=p.gain;
   const alpha=p.show*gain*(target ? .21 : id===hot ? 1.45 : 1);
   const size=(mobile?.91:1.06)+Math.min(.96,Math.sqrt(get(id).totalNotes)*.15);
   const glow=clamp(alpha*(.62+.17*p.lum+.15*progress)*(.72+.46*scintillation(p.phase,.6,effectsTime*2.5)));
   spot(lights[0][0],x,y,size*5.7,glow);
   if(p.wave>0)spot(lights[0][1],x,y,size*(focus?5.7:8.6),p.wave*glow);
 }
 g.globalAlpha=1;g.globalCompositeOperation='source-over';
}
const labelSizes=new Map<HTMLElement,[number,number]>();
const labelPoses=new Map<string,LabelPose>();
function placeNames(dt:number){
 if(zen||window.document.body.classList.contains('expanded'))return;
 // Group layout reads before writes. Do not unhide collision-rejected tags to measure them every frame.
 if(!labelSizes.has(vaultName)){
  labelSizes.set(vaultName,[vaultName.offsetWidth,15]);
  for(const e of names.values())e.hidden=false;
  for(const e of names.values()){
    const {width,height}=e.getBoundingClientRect();
    labelSizes.set(e,[width,height]);
  }
 }
 const vw=labelSizes.get(vaultName)![0],vy=holeY+blackR*2.27+5;
 vaultName.style.transform='translate3d('+holeX+'px,'+vy+'px,0) translateX(-50%)';
 const avoid:number[][]=[[holeX-vw/2,vy,holeX+vw/2,vy+15]],margin=mobile?8:18;
 const titleVisible=!tip.hidden&&tip.classList.contains('note-tip');
 const bounds={left:leftEdge+margin,right:rightEdge-margin,top:panel?topEdge+6:58,
  bottom:panel&&mobile?bottomEdge-6:H-16,mobile,hx:holeX,hy:holeY,radius:blackR*1.55};
 for(const [id,e] of names){
   const p=index.get(id);
   const gain=hubs.get(clusterOf(id))?.light??1;
   const local=p?.branchGain??branchLight.get(id)??1;
   const light=local===1?clamp(.38+.62*gain):Math.min(1,local);
   let x=p?holeX+p.nx*zoom:0,y=p?holeY+p.ny*zoom:0;
   const [w,ht]=labelSizes.get(e)!;
   if(!p){const m=marker(id);x=m.x;y=m.y+(bySun.has(id)?ht/2+8:0)}
   const pose=labelPose(x,y,w,ht,bounds,avoid,labelPoses.get(id),dt,reduced.matches,!p);
   labelPoses.set(id,pose);
   const opacity=light*pose.alpha;
   if(e.hidden!==(pose.alpha===0))e.hidden=pose.alpha===0;
   if(!pose.alpha)continue;
   const dx=x+pose.dx,dy=y+pose.dy;
   const underTip=titleVisible&&(id===hot||(
    dx<tipBox.right&&dx+w>tipBox.left&&dy<tipBox.bottom&&dy+ht>tipBox.top));
   e.style.opacity=String(underTip?0:opacity);
   const inert=underTip||pose.alpha<.35;
   if(e.inert!==inert)e.inert=inert;
   // Do not treat the transparent touch padding as visible text.
   const inset=mobile?3:0;
   if(pose.alpha>.35)avoid.push([dx+inset,dy+inset,dx+w-inset,dy+ht-inset]);
   e.style.transform='translate3d('+dx+'px,'+dy+'px,0)';
   e.classList.toggle('picked',id===chosen||id===focus);e.classList.toggle('west',pose.west);

 }
}
// Measure only on a new note. Keep the two lines attached to the star,
// including while the camera finishes a move under a stationary mouse.
const tipBox={left:0,top:0,right:0,bottom:0,width:0,height:0};
function positionNoteTip(p:typeof points[number]){
 const x=clamp(p.x-tipBox.width/2,leftEdge+6,rightEdge-tipBox.width-6);
 const above=p.y-16-tipBox.height;
 const y=above>=Math.max(54,topEdge+6)?above:Math.max(6,Math.min(p.y+16,bottomEdge-tipBox.height-6));
 if(x!==tipBox.left||y!==tipBox.top){
  tip.style.left=x+'px';tip.style.top=y+'px';
  tipBox.left=x;tipBox.top=y;
 }
 tipBox.right=x+tipBox.width;tipBox.bottom=y+tipBox.height;
}
// Delay the preview only. Aiming, lighting and click capture stay immediate.
tip.setAttribute('role','tooltip');
let pendingTip:{id:string,x:number,y:number,at:number,label?:HTMLElement}|undefined;
function hideTip(){
 pendingTip=undefined;tip.hidden=true;
}
for(const event of ['pointerdown','keydown','wheel','resize','blur'])window.addEventListener(event,hideTip,true);
function queueTip(id:string,x:number,y:number,label?:HTMLElement){
 hideTip();
 if(!id||zen||toolbar.classList.contains('searching'))return;
 pendingTip={id,x,y,label,at:performance.now()+150};wake();
}
function renderTip(now:number){
 if(!pendingTip||now<pendingTip.at)return;
 const {id,x,y,label}=pendingTip;pendingTip=undefined;
 if(zen||toolbar.classList.contains('searching')||(label?!label.isConnected||label.hidden:hot!==id))return;
 const node=id==='core'?undefined:get(id);
 if(!node&&id!=='core')return;
 const title=makeElement('strong'),text=makeElement('div');text.append(title);
 if(node){
  title.textContent=node.title;
  const sub=makeElement('small');
  const count=node.kind==='note'?linkCount(links.get(id)?.size??0):noteCount(node.totalNotes);
  sub.textContent=node.kind==='root'?count:parentPath(node)+' · '+count;
  text.append(sub);
 }else title.textContent=focus?tr('Torna al centro'):tr('Riepilogo');
 const glyph=node?(node.kind==='note'?'planet':'folder'):(focus?'home':'network');
 tip.replaceChildren(icon(glyph),text);
 // Only a canvas hit may suppress colliding map labels. A label must stay clickable.
 const p=label?undefined:index.get(id);
 tip.classList.toggle('note-tip',!!p);
 tip.style.maxWidth=Math.min(300,Math.max(1,rightEdge-leftEdge-12))+'px';
 tip.hidden=false;
 tipBox.left=NaN;tipBox.width=tip.offsetWidth;tipBox.height=tip.offsetHeight;
 if(p)positionNoteTip(p);
 else{
  const w=tipBox.width,h=tipBox.height;
  tip.style.left=clamp(x+w+16<=rightEdge?x+16:x-w-16,leftEdge+6,rightEdge-w-6)+'px';
  tip.style.top=clamp(y+h+16<=bottomEdge?y+16:y-h-16,6,bottomEdge-h-6)+'px';
 }
}
function hitRadius(){return mobile?12:10}
function nearest(x:number,y:number){
 if(Math.hypot(x-hitCore[0],y-hitCore[1])<hitCore[2]*1.18)return 'core';
 let id='',best=hitRadius();
 // A lit endpoint is navigable even outside the open branch or at zero
 // ambient light. Prefer it to a dim, overlapping folder behind the ray.
 if(chosen&&o.pageLines>0){
  for(const key of links.get(chosen)??[]){
   const p=index.get(key);
   if(!p)continue;
   const d=Math.hypot(x-p.x,y-p.y);
   if(d<best){best=d;id=key}
  }
  const centre=index.get(chosen);
  if(id&&centre&&best<Math.hypot(x-centre.x,y-centre.y))return id;
  id='';best=hitRadius();
 }
 for(const sun of suns){
   if(sun.p.show<.25||sun.id===focus||focus&&!sun.p.ancestry.includes(focus))continue;
   const d=Math.hypot(sun.x-x,sun.y-y);
   if(d<best){best=d;id=sun.id}
 }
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
 // Hold only the note orbit while aiming. Background, rays and light waves
 // continue on their own clocks. Drag and touch retain the normal controls.
 const aimed=hot?(index.get(hot)??bySun.get(hot)):undefined;
 const aiming=!!aimed;
 const pose=restore.sample(now,o.returnDelay,!!flight||!!pointers.size||window.document.hidden||still||aiming,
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
   if(!aiming)time+=advance*orbitFactor;
   // Integrate speed changes without advancing the orbital clock or jumping between notes.
   rocketTime+=dt*o.rocketSpeed*.01;
 }
 update(dt);
 // The camera can move without pointer events (wheel, resize or framing).
 // Release a stale target without cancelling a press already in progress.
 if(aimed&&Math.hypot(aimed.x-hoverX,aimed.y-hoverY)>hitRadius()){
   hot=nearby='';hideTip();canvas.classList.remove('over-target');
 }
 renderTip(now);
 if(!tip.hidden&&tip.classList.contains('note-tip')&&aimed&&'v' in aimed)positionNoteTip(aimed);
 draw();placeNames(dt);
 window.requestAnimationFrame(frame);
}
const pointers=new Map<number,[number,number]>();
let pan=false,twist=0,drag=false,px=0,py=0,bx=0,by=0,dist=0;
const pinch=()=>{const [a,b]=Array.from(pointers.values());return Math.hypot(a[0]-b[0],a[1]-b[1])};
// A tap is fully handled in pointerup. Suppress the subsequent simulated
// click, which iOS/Chromium may otherwise send to the newly opened panel.
canvas.addEventListener('touchend',e=>e.preventDefault(),{passive:false});
canvas.onpointerdown=e=>{
 pointers.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId);hideTip();
 if(pointers.size>1){drag=true;dist=pinch();const [a,b]=[...pointers.values()];twist=Math.atan2(a[1]-b[1],a[0]-b[0]);return}
 // Preserve what the tooltip identified, including in overlapping groups.
 const pointed=index.get(hot)??bySun.get(hot);
 const same=pointed&&Math.hypot(e.clientX-hoverX,e.clientY-hoverY)<2
   &&Math.hypot(e.clientX-pointed.x,e.clientY-pointed.y)<=hitRadius();
 pressed=e.pointerType==='mouse'?(same?hot:nearest(e.clientX,e.clientY)):'';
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
    hot=nearby=''
   }
   px=x;py=y;return;
 }
 if(zen||e.pointerType==='touch')return;
 if(toolbar.classList.contains('searching')){hot=nearby='';hideTip();canvas.classList.remove('over-target');return}
 const previous=hot;
 hoverX=x;hoverY=y;hot=nearest(x,y);nearby='';
 // Bridge small gaps without extending the clickable footprint of a note.
 if(!hot&&!chosen){
   let best=21;
   for(const p of points){
    if(focus&&!p.ancestry.includes(focus))continue;
    const d=Math.hypot(x-p.x,y-p.y);
    if(d<best){best=d;nearby=p.v.id}
   }
 }
 canvas.classList.toggle('over-target',!!hot);
 if(previous!==hot||hot&&tip.hidden&&!pendingTip)queueTip(hot,x,y);
 else if(pendingTip&&!pendingTip.label){pendingTip.x=x;pendingTip.y=y}
};
canvas.onpointerleave=()=>{hot=nearby='';canvas.classList.remove('over-target');hideTip()};
canvas.onpointercancel=e=>{pointers.delete(e.pointerId);pressed=hot=nearby='';canvas.classList.remove('over-target');hideTip();drag=true};
canvas.onpointerup=e=>{
 if(!pointers.delete(e.pointerId))return;
 if(pointers.size){[px,py]=[...pointers.values()][0];return}
 if(drag||e.button===2)return;
 if(zen){toggle();return}
 const id=e.pointerType==='mouse'?pressed:nearest(e.clientX,e.clientY);
 pressed=hot=nearby='';hideTip();
 if(id&&id!=='core'&&!graph.byId.has(id))return;
 if(id==='core'){if(focus)home();else summary()}else if(id)act(id);else home();
};
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onwheel=e=>{e.preventDefault();scene.zoom(Math.exp(-clamp(e.deltaY,-150,150)*.0027))};
function layout(){measurePanel();wake()}
export const scene={
 layout(){layout();startTravel()},
 reload(id:string){
  const old=index;
  ({points,index,edges,routes,sparse,population,reach,suns,bySun,visibleByGroup}=prepareScene());
  for(const p of points)p.show=old.get(p.v.id)?.show??1;
  waveGroup='';waveTime=0;planAnchors();hubs.clear();previewLight=hoverLights();branchLight.clear();peers.clear();branchTarget='';hovered=null;
  const page=id&&get(id).kind==='note'?id:'';
  const folder=page?parent(get(page)):id;
  panel=!!id;
  if(flight){flight.focus=folder;flight.chosen=page}
  else{
   if(!id||page||folder!==focus)folderScale=undefined;
   if(!id&&(focus||chosen)){goal=zoomBase=1;panX=panY=0;startTravel()}
   chosen=page;focus=folder;
  }
  skyTime=-Infinity;orient();labels();wake();
 },
 start(select:typeof act,reset:typeof home,zenToggle:typeof toggle,stats:typeof summary){
  if(location.search.includes('inspect=1'))Object.assign(window,{clusterProbe:()=>scene.inspect()});
  const observer=new ResizeObserver(layout);
  observer.observe(toolbar);observer.observe(reader);
  act=select;home=reset;toggle=zenToggle;summary=stats;resize();window.addEventListener('resize',resize);labels();frame(performance.now());prepareSky(o.theme,canvas);
 },
 set(id:string,withPanel:boolean){
  goal=1;panX=panY=0;
  const mark=id?marker(id):{x:W*.5,y:H*.5};
  const page=id&&get(id).kind==='note';
  if(page)pageScale=zoom;
  // Going down the tree re-centres the next folder at the current scale.
  // The fit pass may zoom out to prevent clipping. It never zooms in again.
  if(focus&&!chosen){savedFolder=focus;savedScale=zoom}
  if(!id)savedFolder='';
  const nested=id&&!page&&get(id).parentFolderId;
  folderScale=nested&&focus
   ? (chosen&&savedFolder===id?savedScale:zoom)
   : undefined;
  zoomBase=!focus&&id&&zoom>1.2?Math.min(zoom*1.33,5.4):1;
  preferLeft=!!id&&!page&&mark.x>W*.5;
  chosen=id&&get(id).kind==='note'?id:'';focus=chosen?parent(get(id)):id;panel=withPanel;
  if(!id){restore.cancel();yaw=0;tilt=0}orient();labels();startTravel();
 },
 refresh(){
    skyTime=farTime=-Infinity;
    if(started&&dpr!==Math.min(devicePixelRatio||1,quality().resolution))resize();
    if(lightPalette!==color()){lightPalette=color();lights=noteLights()}
    wake()
 },
 inspect(){
  const m=focus?marker(focus):null;
  return {branchLight:Object.fromEntries(branchLight),light:Object.fromEntries([...hubs].map(([id,h])=>[id,h.light])),quality:quality().name,dpr,radii:points.map(p=>[p.v.bytes,p.k]),tour:flight?.clock??null,flights:routes.flights,ids:points.map(p=>p.v.id),links:relations.map(e=>[e.source,e.target]),gpu:gpu(),zoom,time,focus,chosen,panX,panY,tilt,yaw,holeX,holeY,blackR,anchorX:(leftEdge+rightEdge)*.5,anchorY:(topEdge+bottomEdge)*.5,m,extent,
   suns:suns.map(s=>[s.id,s.x,s.y]),groups:groups.map(v=>({id:v.id,...marker(v.id)})),points:points.map(p=>[p.x,p.y,p.show,p.root])}
 },
 canFly(){return !!groups.length&&!still&&!reduced.matches&&!pointers.size},
 beginFlight(){
   if(flight||!scene.canFly())return false;
   flight={path:flightPath(),clock:0,yaw,tilt,zoom,x:holeX/W,y:holeY/H,focus,chosen,zen};
   hovered=null;zen=true;focus=chosen=hot=nearby='';hideTip();wake();return true;
 },
 takeOver(e:PointerEvent){
   if(!flight)return;
   // Continue from the exact rendered frame. The old selection and its
   // magnification would otherwise pull the camera back on the next frame.
   restore.arm(performance.now());flight=undefined;goal=zoom;zoomBase=1;folderScale=undefined;panX=panY=progress=0;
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
 zen(v:boolean){zen=v;hot=nearby='';hideTip();labels();layout()},
};
