import {seed,tau,clamp} from './sky';
import {options as o,color,quality} from './options';

// Draw individual points only. All diffuse clouds belong to the background sky.
const rand=seed(638519);
const grain=Array.from({length:2800},()=>{
 const a=rand()*tau,d=(rand()+rand()+rand())*.48;
 return {a,d,h:rand()-.5,size:.24+rand()**3*.76,lum:.15+rand()*.45}
});
type Hub={x:number;y:number;r:number;a:number;light:number};
export function dust(g:CanvasRenderingContext2D,hubs:Map<string,Hub>,cx:number,cy:number,zoom:number,t:number,sparse:number,gain:number){
 if(!hubs.size||!o.stars)return;
 const count=Math.ceil(Math.min(265,grain.length/hubs.size)*quality().dust);
 g.save();g.globalCompositeOperation='lighter';
 const scale=clamp(Math.sqrt(zoom),.8,1.58);
 let cursor=0;
 for(const h of hubs.values()){
  const x=cx+h.x*zoom,y=cy+h.y*zoom,r=h.r*zoom;
  if(r<1||x<-2*r||x>innerWidth+2*r||y<-2*r||y>innerHeight+2*r)continue;
  const intensity=h.light*(.45+sparse*.55)*Math.sqrt(o.stars/100)*gain;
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
