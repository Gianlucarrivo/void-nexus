import {makeElement} from '../dom';
import {jetAtlas} from './jet-gpu';
import {options as o,color} from './options';

import {clamp,seed} from './sky';

// Emission in the polar plane, drawn after the lens so the near jet is
// continuous from the photon ring. The same field serves WebGL and Canvas.
const w=156,h=448,reach=6.9;
const rand=seed(8659);
const noise=Float32Array.from({length:4096},rand);
const gauss=Float32Array.from({length:1024},(_,i)=>Math.exp(-i*i/65536));
function bell(x:number){
  const u=Math.abs(x)*256;
  if(u>=1023)return 0;
  const i=Math.floor(u);
  return gauss[i]+(gauss[i+1]-gauss[i])*(u-i);
}
function wave(x:number){
  const k=Math.floor(x),s=x-k;
  return noise[k&4095]+(noise[(k+1)&4095]-noise[k&4095])*s*s*(3-2*s)-.5;
}
function plasma(){
  const c=makeElement('canvas');c.width=w;c.height=h;
  const g=c.getContext('2d')!,im=g.createImageData(w,h),pixels=im.data;
  for(let i=3;i<pixels.length;i+=4)pixels[i]=255;
  return {c,g,im,pixels};
}
// Do not rewrite the texture of the opposite jet while it is being composited.
const fields:ReturnType<typeof plasma>[]=[];
function jet(clock:number,side:number){
  const {c,g,im,pixels}=fields[side<0?0:1]??=plasma();
  const [r,green,b]=color().beam,[vr,vg,vb]=color().mist,[fr,fg,fb]=color().halo;
  for(let row=0;row<h;row++){
    // The spine moves slowly. Keep the finer, faster turbulence in the mist.
    const z=reach*row/h,u=z-clock*.55+side*52;
    const flow=z-clock*1.12+side*52;
    const swell=wave(u*1.54),fine=wave(4*u)+.27*wave(8*u);
    const twist=z*5.7-clock*1.12+side*.78+swell;
    const axis=z*(.022*wave(u*.77)+.0015*fine+.009*Math.sin(twist));
    const radius=(.055+.069*z)*(1+.41*swell+.095*fine+.13*Math.cos(twist));
    const envelope=clamp(z*7+.09)*(1-z/reach)**1.68;
    const knot=.57+.92*bell(swell*4.2)+.13*fine;
    const spine=.028+.046*radius+.004*Math.cos(twist*.72);
    const front=.69*Math.sin(twist),back=.94*Math.sin(twist+2.56);
    const thread=.5+.46*Math.cos(twist);
    const center=radius*(.16*front+.06*back);
    for(let i=0,k=row*w*4;i<w;i++,k+=4){
      const x=(i+.5-w/2)*3.8/w-axis;
      const v=x/radius,whorl=v+.31*wave(2*v+u*2.7)+.21*wave(4*v-u*4);
      const gas=bell(whorl*.47)*(.36+.24*swell+.16*wave(7*v+flow*5))+.095*bell(v*.215);
      const flows=bell((whorl-front)*4.7)*thread+bell((whorl-back)*4)*(1-thread);
      const hot=bell((x-center)/spine)*(.48+.26*knot)+.41*bell(v*1.53)*knot;
      const core=hot*envelope,veil=gas*envelope,edge=flows*envelope;
      if(o.tone){
        const jet=core*250,gasLight=veil*240;
        pixels[k]=jet*(.29+.71*r)+gasLight*vr+edge*210*fr;
        pixels[k+1]=jet*(.29+.71*green)+gasLight*vg+edge*210*fg;
        pixels[k+2]=jet*(.29+.71*b)+gasLight*vb+edge*210*fb;
      }else{
        pixels[k]=core*146+veil*153+edge*108;
        pixels[k+1]=core*224+veil*76+edge*110;
        pixels[k+2]=core*255+veil*293+edge*226;
      }
    }
  }
  g.putImageData(im,0,0);return c;
}
let atlas:ReturnType<typeof jetAtlas>,tried=false;
export function quasar(g:CanvasRenderingContext2D,x:number,y:number,r:number,time:number,angle:number,inc:number,accelerate=false){
  if(r<=0||x < -r*8||x>innerWidth+r*8||y < -r*8||y>innerHeight+r*8)return;
  if(accelerate&&!tried){
    tried=true;
    try{atlas=jetAtlas(noise)}catch(error){console.warn('Quasar Canvas',error)}
  }
  const both=accelerate?atlas?.(time):undefined;
  const projected=Math.max(.08,Math.cos(inc));
  g.save();g.translate(x,y);g.rotate(angle);g.scale(r,r);
  g.globalCompositeOperation='lighter';
  g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
  for(const sign of [-1,1]){
    g.save();g.scale(1,sign);
    const intensity=(.85-sign*Math.sin(inc)*.27)*Math.sqrt(projected);
    g.globalAlpha=clamp(intensity);
    if(both)g.drawImage(both,sign<0?2:162,0,w,h,-1.9,1,3.8,reach*projected);
    else g.drawImage(jet(time,sign),-1.9,1,3.8,reach*projected);
    // Small lens bloom at the base, tapering into the moving filaments.
    g.translate(0,1.14);g.scale(.48,.84*projected);
    const glow=g.createRadialGradient(0,0,0,0,0,1);
    glow.addColorStop(0,o.tone?color().star+'ef':'#defaffef');glow.addColorStop(.14,o.tone?color().jet+'9a':'#9bceff9a');
    glow.addColorStop(.45,o.tone?color().jet+'36':'#9468ff36');glow.addColorStop(1,o.tone?color().jet+'00':'#642fff00');
    g.fillStyle=glow;g.fillRect(-1,-1,2,2);
    g.restore();
  }
  g.restore();
}
