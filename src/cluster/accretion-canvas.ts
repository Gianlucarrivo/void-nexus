import {color,options as o} from './options';
import {tau,seed} from './sky';
import {projectedSlope,type DiskPose} from './disk-pose';

// Canvas-only hosts still use a live disk. Build the emission out of paths
// in shadow radii, with the near stream drawn after the opaque silhouette.
export function canvasDisk(g:CanvasRenderingContext2D,x:number,y:number,r:number,t:number,pose:DiskPose){
 const {chip,rim,accent}=color(),rand=seed(910);
 const depth=-Math.sin(pose.inc),slope=projectedSlope(pose.inc),side=Math.cos(pose.inc);
 const clock=t*.58-pose.phase;
 const facing=depth/Math.sqrt(.0019+depth*depth);
 const grazing=side**4/(1+8*slope*slope);
 const front=facing*grazing*Math.min(1,Math.abs(facing)*3);
 // The line of nodes reverses at the poles. Track the projection of
 // a fixed point in the disk for the corona, glints and gradients.
 const ux=Math.cos(pose.phase),uy=-Math.sin(pose.phase)*slope;
 const azimuth=Math.atan2(uy,ux),visibility=Math.hypot(ux,uy);
 const radial=(radius:number)=>{
  const x=radius*(side+ux*(1-side)),y=radius*uy*(1-side);
  return g.createLinearGradient(-x,-y,x,y);
 };
 g.save();g.translate(x,y);g.rotate(pose.angle);g.scale(r,r);
 function glow(x:number,y:number,w:number,h:number,tone:string,a:number){
  g.save();g.translate(x,y);g.scale(w,h);
  const c=g.createRadialGradient(0,0,0,0,0,1);
  c.addColorStop(0,tone);c.addColorStop(.4,tone+'63');c.addColorStop(1,tone+'00');
  g.fillStyle=c;g.globalAlpha=a;g.fillRect(-1,-1,2,2);g.restore();
 }
 function arc(radius:number,width:number,paint:string|CanvasGradient,opacity:number,start=0,length=tau,ratio=1){
  g.beginPath();g.ellipse(0,0,radius,radius*ratio,0,start,start+length);
  g.lineWidth=width;g.globalAlpha=opacity;g.strokeStyle=paint;g.stroke();
 }
 g.globalCompositeOperation='lighter';
 const bank=radial(1.9);
 bank.addColorStop(0,accent);bank.addColorStop(.45,chip);bank.addColorStop(1,rim);
 // Split each orbit by physical depth. Only its far half can be
 // occulted by the shadow. Both halves share the same radius and phase.
 const paint=radial(4.94);
 for(const [stop,hex] of [[0,rim+'00'],[.11,rim+'ed'],[.32,accent],[.52,chip],[.65,chip+'cc'],[.88,rim+'97'],[1,rim+'00']] as const)paint.addColorStop(stop,hex);
 function half(near:boolean){
  g.save();
  if(slope<0)g.scale(1,-1);
  const a=near?0:Math.PI;
  const ratio=Math.max(.00001,Math.abs(slope));
  // The far side curves around the shadow. Compress its inner edge
  // into the return arc and keep the outer wings tangent to the gas.
  const bow=near?0:facing*facing*side*side;
  const trace=(radius:number,w:number,paint:string|CanvasGradient,opacity:number)=>{
   if(near||side<.001){arc(radius,w,paint,opacity,a,Math.PI,ratio);return}
   const height=Math.hypot(radius*ratio,Math.min(1.95,1.06+.20*radius)*bow);
   const shoulder=radius*(.552-.32*bow);
   g.beginPath();g.moveTo(-radius,0);
   g.bezierCurveTo(-radius,-.552*height*(1-bow),-shoulder,-height,0,-height);
   g.bezierCurveTo(shoulder,-height,radius,-.552*height*(1-bow),radius,0);
   g.lineWidth=w;g.strokeStyle=paint;g.globalAlpha=opacity;g.stroke();
  };
  const strength=[1.11,.81,.85,.155,.62][o.theme];
  for(let i=0;i<76;i++){
   const radius=1.23+i*.048;
   const wave=clock+.97*i;
   const exposure=strength*(.22+.78*ratio)*Math.exp(-.56*(radius-1.23));
   const shape=o.theme===4?.28+1.6*Math.pow(Math.cos(radius*4.4),12):.84+.16*Math.cos(i*2.7);
   trace(radius,.058+.065*side,paint,Math.min(1,exposure*shape));
   trace(radius,.13+.24*side,paint,Math.min(1,exposure*.215*shape));
   const start=((wave%tau)+tau)%tau;
   for(const left of [start,start-tau]){
    const from=Math.max(a,left),to=Math.min(left+.5,a+Math.PI);
    if(to>from)arc(radius,.025,chip,exposure*.92*(1-bow),from,to-from,ratio);
   }
  }
  g.restore();
 }
 half(false);
 glow(0,0,3.15,3.15,rim,.43);
 if(o.theme===3){
  g.save();g.rotate(azimuth+.68*(depth-.156)+t*.19);
  for(let i=0;i<130;i++){
   const a=rand()*tau+t*.0336;
   g.strokeStyle=rim;g.lineWidth=.014;g.globalAlpha=.08*visibility;
   g.beginPath();g.moveTo(Math.cos(a),Math.sin(a));const d=1.1+rand()**3*1.6;
   g.lineTo(d*Math.cos(a+.024),d*Math.sin(a+.024));g.stroke();
  }
  for(let i=0;i<28;i++)arc(1+i*.014,.042,bank,.55*visibility*Math.exp(-i*.12),2.33+i*.021,2.41-i*.053);
  glow(-.91,-.4,.74,.66,chip,.93*visibility);g.restore();
 }else if(o.theme===4){
  for(const a of [1.23,1.342,1.51,1.675,1.87,2.064]){
   arc(a,.12,rim,.12);arc(a,.024,bank,.95);arc(a,.018,accent,.78*visibility,azimuth+t*.58+a+.5*depth,1.7);
  }
 }else{
  for(let i=0;i<60;i++){
   const u=i/60,rad=1.23+u*.82;
   const band=.5+.5*Math.cos(tau*(u*11.7-.16));
   const alpha=(.30+.25*rand()+.74*band**3)*Math.exp(-2.16*u);
   const ink=u>.42?rim:bank;
   // Signed depth exchanges the two arcs at the equator. Both tend
   // continuously to the same circle at the poles.
   g.lineWidth=.024;g.globalAlpha=Math.min(1,alpha);g.strokeStyle=ink;
   const join=rad+(.15+.31*u)*Math.abs(front);
   for(const sign of [-1,1]){
    const wide=Math.max(0,sign*front),tight=Math.max(0,-sign*front);
    const wing=rad*(1-.07*tight)+(.25+.68*u)*wide;
    const h=sign*(rad+(.052+.18*u)*wide);
    g.beginPath();g.moveTo(-join,0);
    g.bezierCurveTo(-wing,h*.552,-.552*wing,h,0,h);
    g.bezierCurveTo(.552*wing,h,wing,h*.552,join,0);g.stroke();
   }
   arc(rad,.017,chip,alpha*.62*visibility,azimuth+t*.28*(1-u*.5)+i*1.37,1.5);
  }
  if(o.theme===1)for(let i=0;i<64;i++){
   const rad=1.14+i*.047;
   for(const a of [0,Math.PI])arc(rad,.084,bank,.52*visibility*Math.exp(-i*.048),a+azimuth+t*.58-4.4*Math.log(rad),1.2);
  }
  if(o.theme===2)for(const d of [-1,1])glow(0,d*1.18,.52,.78,accent,.96*side);
 }
 g.globalAlpha=1;g.globalCompositeOperation='source-over';g.fillStyle='#030303';
 g.beginPath();g.arc(0,0,1,0,tau);g.fill();
 g.globalCompositeOperation='lighter';
 arc(1,.025,accent,.85);arc(1,.117,chip,.16);
 const bounce=[1,.36,.36,.065,.18][o.theme]*side*side;
 glow(-.32,2.4*slope-.12*facing,1.52,.47,chip,.68*bounce);
 glow(-.32,2.4*slope+.20*facing,1.52,.42,chip,.44*bounce);
 glow(-1.28,2*slope,.96,.77,accent,.92*bounce);
 glow(-.28,2.4*slope+.116*facing,1.49,.112,chip,.25*bounce);
 half(true);
 g.restore();
}
