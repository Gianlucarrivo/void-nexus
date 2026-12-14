import {seed,tau,clamp} from './sky';
import {options as o,color,quality} from './options';

// Very faint, unresolved dust at the depth of each group. Never enters the graph or hit testing.
const rand=seed(638519);
const grain=Array.from({length:2800},()=>{
 const a=rand()*tau,d=(rand()+rand()+rand())*.48;
 return {a,d,h:rand()-.5,size:.24+rand()**3*.76,lum:.15+rand()*.45}
});
type Hub={x:number;y:number;r:number;a:number;light:number};
export function dust(g:CanvasRenderingContext2D,hubs:Map<string,Hub>,cx:number,cy:number,zoom:number,t:number,sparse:number,progress:number,focus:string,tex:HTMLCanvasElement){
 if(!hubs.size||!o.stars)return;
 const count=Math.ceil(Math.min(265,grain.length/hubs.size)*quality().dust);
 g.save();g.globalCompositeOperation='lighter';
 const scale=clamp(Math.sqrt(zoom),.8,1.58);
 let cursor=0;
 for(const [id,h] of hubs){
  const x=cx+h.x*zoom,y=cy+h.y*zoom,r=h.r*zoom;
  if(r<1||x<-2*r||x>innerWidth+2*r||y<-2*r||y>innerHeight+2*r)continue;
  const intensity=h.light*(.45+sparse*.55)*Math.sqrt(o.stars/100)*(focus&&focus!==id?1-.86*progress:1);
  g.globalAlpha=.051*intensity;g.drawImage(tex,x-r*1.6,y-r*1.6,r*3.2,r*3.2);
  g.fillStyle=color().star;
  for(let i=0;i<count;i++){
    const p=grain[(cursor++)%grain.length],a=p.a+h.a+t*.032;
    const dx=Math.cos(a)*p.d,dy=Math.sin(a)*p.d*.74+p.h*.29;
    const size=p.size*scale;
    g.globalAlpha=clamp(p.lum*intensity*.78);
    g.fillRect(x+dx*r,y+dy*r,size,size);
  }
 }
 g.restore();
}
export const roll=(tilt:number,yaw:number)=>[.105,-.32,.52,-.095,.03][o.theme]+Math.sin(yaw)*.52+tilt*.15;
export function emission(g:CanvasRenderingContext2D,x:number,y:number,r:number,time:number,tilt:number,yaw:number,bank=0){
 if(!o.theme||o.theme===2||r<=0)return;
 g.save();g.translate(x,y);g.rotate(roll(tilt,yaw)+bank);g.scale(r,r);
 g.globalCompositeOperation='lighter';
 const c=color().rim;
 if(o.theme===3){
  const sun=g.createRadialGradient(0,0,.98,0,0,5);
  const hue='#'+color().disk.map(v=>Math.round(255*v).toString(16).padStart(2,'0')).join('');
  sun.addColorStop(0,o.tone?hue:'#ff8026');sun.addColorStop(.12,o.tone?hue+'61':'#fc5d2061');sun.addColorStop(.4,o.tone?hue+'2d':'#b52f112d');sun.addColorStop(1,hue+'00');
  g.fillStyle=sun;g.fillRect(-5,-5,10,10);
  g.strokeStyle=c;
  for(let j=0;j<340;j++){
   const a=j*tau/340+time*.042,rad=1.28+.86*(.5+.5*Math.sin(13*a+Math.cos(5*a)+time*.3))**4*(.5+.5*Math.cos(j*143));
   g.globalAlpha=.13;g.lineWidth=.014;g.beginPath();g.moveTo(Math.cos(a),Math.sin(a));g.quadraticCurveTo(rad*Math.cos(a+.13),rad*Math.sin(a+.13),1.04*Math.cos(a+.24),1.04*Math.sin(a+.24));g.stroke();
  }
 }else if(o.theme===4){
  g.strokeStyle=c;g.lineWidth=.013;
  for(const radius of [1.68,2.1,3.54,3.62]){
   g.globalAlpha=radius>3?.23:.41;g.beginPath();g.arc(0,0,radius,0,tau);g.stroke();
  }
  g.beginPath();
  for(let i=0;i<120;i++){
    const a=tau*i/120,l=i%10===0?3.84:3.675;
    g.moveTo(3.62*Math.cos(a),3.62*Math.sin(a));g.lineTo(l*Math.cos(a),l*Math.sin(a));
  }
  g.globalAlpha=.48;g.stroke();
 }else{
  g.strokeStyle=c;g.lineWidth=.016;
  for(let i=0;i<60;i++){
    g.globalAlpha=.11*(1-i/60);g.beginPath();g.ellipse(0,0,2.7+.036*i,.55+i*.008,0,.8+time*.14+i*.018,3.2+time*.14+i*.018);g.stroke();
  }
 }
 g.restore();
}
