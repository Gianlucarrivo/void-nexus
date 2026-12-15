import {color,options as o} from './options';
import {tau,seed} from './sky';
import type {DiskPose} from './disk-pose';

// Canvas-only hosts still use a live disk. Build the emission out of paths
// in shadow radii, with the near stream drawn after the opaque silhouette.
export function canvasDisk(g:CanvasRenderingContext2D,x:number,y:number,r:number,t:number,pose:DiskPose){
 const {chip,rim,accent}=color(),rand=seed(910);
 const depth=Math.sin(pose.inc),open=Math.abs(depth),edge=1-Math.min(1,Math.max(0,(open-.16)/.65));
 const clock=t*.28+pose.phase;
 const front=Math.tanh(depth*12);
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
 const bank=g.createLinearGradient(-1.9,0,1.9,0);
 bank.addColorStop(0,accent);bank.addColorStop(.45,chip);bank.addColorStop(1,rim);
 glow(0,0,3.15,3.15,rim,.43);
 if(o.theme===3){
  g.rotate(.68*(depth-.156));
  for(let i=0;i<130;i++){
   const a=rand()*tau+pose.phase+t*.0336;
   g.strokeStyle=rim;g.lineWidth=.014;g.globalAlpha=.08;
   g.beginPath();g.moveTo(Math.cos(a),Math.sin(a));const d=1.1+rand()**3*1.6;
   g.lineTo(d*Math.cos(a+.024),d*Math.sin(a+.024));g.stroke();
  }
  for(let i=0;i<28;i++)arc(1+i*.014,.042,bank,.55*Math.exp(-i*.12),2.33+i*.021,2.41-i*.053);
  glow(-.91,-.4,.74,.66,chip,.93);
 }else if(o.theme===4){
  for(const a of [1.23,1.51,1.87]){
   arc(a,.19,rim,.15);arc(a,.046,bank,1);arc(a,.028,accent,.71,clock+a+.5*depth,1.7);
  }
 }else{
  for(let i=0;i<40;i++){
   const u=i/40,rad=1.2+u*.86;
   const alpha=(.53+rand()*.45)*Math.exp(-2.51*u);
   arc(rad,.037,u>.42?rim:bank,alpha,Math.PI,Math.PI);
   g.beginPath();g.moveTo(-2.85,.04*front);
   g.bezierCurveTo(-rad,.15*front,-rad,rad*(1+.05*front),0,rad*(1+.05*front));
   g.bezierCurveTo(rad,rad*(1+.05*front),rad,.15*front,2.85,.04*front);g.stroke();
   arc(rad,.026,chip,alpha*.5,pose.phase+t*.28*(1-u*.5)+i*1.37,1.5);
   if(open>.12)arc(1.3+u*3.1,.09,bank,(1-edge)*alpha,0,tau,open);
  }
  if(o.theme===1)for(let i=0;i<64;i++){
   const rad=1.14+i*.047;
   for(const a of [0,Math.PI])arc(rad,.084,bank,.52*Math.exp(-i*.048),a+clock-4.4*Math.log(rad),1.2);
  }
  if(o.theme===2)for(const d of [-1,1])glow(0,d*1.18,.52,.78,accent,.96);
 }
 g.globalAlpha=1;g.globalCompositeOperation='source-over';g.fillStyle='#030303';
 g.beginPath();g.arc(0,0,1,0,tau);g.fill();
 g.globalCompositeOperation='lighter';
 arc(1,.031,accent,.67);arc(1,.117,chip,.13);
 if(o.theme!==3&&edge>0){
  const level=[1,.27,.68,0,.33][o.theme]*edge;
  const light=g.createLinearGradient(-4.94,0,4.94,0);
  for(const [stop,hex] of [[0,rim+'00'],[.11,rim+'c9'],[.32,accent],[.52,chip],[.65,chip+'cc'],[.88,rim+'77'],[1,rim+'00']] as const)light.addColorStop(stop,hex);
  glow(-1.37,.03*front,1.68,.78,chip,level);glow(0,-.5*depth,1.62,.49,chip,level*.47);
  for(let i=0;i<70;i++){
   const k=((i+rand())/70-.5)*.8,offset=.025*Math.sin(i+clock);
   g.beginPath();g.moveTo(-4.94,-.06+offset);
   g.bezierCurveTo(-2.6,k*1.7,-1.3,k*.55,0,-.5*depth+k*.15);
   g.bezierCurveTo(1.3,k*.55,2.6,k*1.7,4.94,-.06+offset);
   g.strokeStyle=light;g.globalAlpha=level*(.092+.18*Math.exp(-k*k*36));g.lineWidth=.062;g.stroke();
  }
 }
 g.restore();
}
