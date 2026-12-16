import {palette} from './colors';
import {makeElement} from '../dom';
export const tau=Math.PI*2;
export function seed(n:number){return ()=>{n=Math.imul(n,1664525)+1013904223|0;return (n>>>0)/4294967296}}
export const clamp=(v:number,a=0,b=1)=>Math.min(b,Math.max(a,v));
function surface(w:number,h=w){const c=makeElement('canvas');c.width=w;c.height=h;return c.getContext('2d')!}
const rng=seed(962331),noise=Float32Array.from({length:65536},rng);
function at(x:number,y:number){return noise[(x&255)+((y&255)<<8)]}
function n(x:number,y:number){
 const i=Math.floor(x),j=Math.floor(y);x-=i;y-=j;x*=x*(3-2*x);y*=y*(3-2*y);
 return (at(i,j)*(1-x)+at(i+1,j)*x)*(1-y)+(at(i,j+1)*(1-x)+at(i+1,j+1)*x)*y;
}
function fbm(x:number,y:number){
 let s=0;for(let i=0,a=.53;i<8;i++,a*=.5){s+=a*n(x,y);const xx=x*1.72+y*1.15;y=y*1.72-x*1.15;x=xx}return s;
}
// Keep the expensive spatial fields independent of brightness, coverage and colour.
const w=1320,h=820;

function generate(aurora:boolean){
 const fields=new Uint8ClampedArray(w*h*4),r=seed(876005);
 // One extra byte per pixel on the ordinary sky. The colour boundary
 // follows the same turbulence as the dust, independent of exposure.
 const tint=aurora?undefined:new Uint8ClampedArray(w*h);
 let row=0;
 function fill(lines:number){
  const end=Math.min(h,row+lines);
  for(let j=row,k=row*w*4;j<end;j++)for(let i=0;i<w;i++){
   const x=i/w-.5,y=j/h-.5,m=fbm(4*x+11.1+(aurora?3:0),5*y+12);
   const a=fbm(x*14+m*1.9,10*y+7.5+m*1.7),d=y+x*1.05+(m-.5)*.51;
   const t=r()*2.2+1.4+3.4*Math.exp(-12*(x*x+y*y));
   if(aurora){
    // Store separate intensity masks for the curtains and diffuse veil.
    // Keep its seeded geometry separate from the charcoal field.
    const u=x+.036*Math.sin(y*9+x*8)+.035*m;
    const curtain=y+.21+.094*Math.sin(9*x+2*m)+.12*x+.10*(m-.5);
    const rays=fbm(98*u,2*y+7);
    const band=Math.exp(-Math.abs(curtain)*(curtain<0?8:33))*(.35+1.8*rays*rays)*(.5+m);
    const sea=Math.exp(-((y-.31+x*.38+.21*(m-.5))**2)*18)*a*a;
    fields[k++]=band*54;fields[k++]=sea*119;fields[k++]=0;fields[k++]=t;
    continue;
   }
   const b=(.18+Math.exp(-d*d*16))*Math.pow(clamp((a-.265)*1.75),2.6)*(16+38*m);
   const amber=Math.exp(-((d-.18)**2)*37)*Math.max(0,m-.38)*a*35;
   tint![k>>2]=255*clamp(.36+3.1*(m-.51)+1.2*d+.44*(a-.6));
   fields[k++]=b*.6+amber;fields[k++]=b*.84+amber*.62;fields[k++]=b*1.23+amber*.35;fields[k++]=t;
  }
  row=end;
 }
 return {tint,get ready(){return row===h},fill,read(){if(row<h)fill(h);return fields}};
}
// Prepare the second sky a few rows at a time between frames. If selected
// early, finish the existing field with the same seeded sequence.
let graphiteField:ReturnType<typeof generate>|undefined,auroraField:ReturnType<typeof generate>|undefined;
export function prepareSky(theme:number,canvas:HTMLCanvasElement){
 const next=theme===1?(graphiteField??=generate(false)):(auroraField??=generate(true));
 function step(){
  if(!canvas.isConnected||next.ready)return;
  next.fill(8);
  if(!next.ready)schedule();
 }
 function schedule(){
  if(window.requestIdleCallback)window.requestIdleCallback(step,{timeout:100});
  else window.setTimeout(step,16);
 }
 schedule();
}
let last='',output:CanvasRenderingContext2D|undefined,frame:ImageData;
export function firmament(brightness:number,clouds:number,theme:number,tone:number){
 const aurora=theme===1;
 if(!output){output=surface(w,h);frame=output.createImageData(w,h)}
 const key=brightness+'-'+clouds+'-'+theme+'-'+tone;
 if(key===last)return output.canvas;
 const field=aurora?(auroraField??=generate(true)):(graphiteField??=generate(false));
 const fields=field.read(),pixels=frame.data;
 const {curtain,veil,graphite}=palette(theme,tone);
 const power=brightness/100,amount=clouds/100;
 const r=32/255;
 // Shift the visibility threshold of the faint, broad outskirts first.
 const coverage=Float32Array.from({length:256},(_,value)=>{
   if(!amount||!value)return 0;
   // Reveal more mid-tone filaments in Graphite without lifting the black
   // floor or clipping the bright ridges. Reuse the cached sky field.
   const gain=aurora?1:1+1.85*clamp((value-3)/10)/(1+value*.028);
   return gain*(amount<1?Math.max(0,1-(1-amount)*20/value)*amount**.55
     :1+(amount-1)*(.44+2.35/(1+value*.13)));
 });
 for(let i=0;i<fields.length;i+=4){
   const R=fields[i],G=fields[i+1],B=fields[i+2],base=fields[i+3];
   const peak=Math.max(R,G,B),k=coverage[peak];
   if(aurora){
    for(let j=0;j<3;j++)pixels[i+j]=(base*.52+(R*curtain[j]+G*veil[j])*k)*power;
    pixels[i+3]=255;continue;
   }
   const fog=(.65*peak+.35*(R+G+B)/3)*k;
   const light=fog*(r*1.35+.24*clamp((peak-9)/54));
   if(graphite){
    pixels[i]=pixels[i+1]=pixels[i+2]=(base*.52+light)*power;
   }else{
    const blend=field.tint![i>>2]/255;
    const emission=light*(2.45-.52*clamp(peak/54));
    for(let j=0;j<3;j++){
     const pigment=curtain[j]+(veil[j]-curtain[j])*blend;
     pixels[i+j]=(base*.52+emission*pigment)*power;
    }
   }
   pixels[i+3]=255;
 }
 output.putImageData(frame,0,0);last=key;return output.canvas;
}
export function glow(rgb:string){
 const g=surface(96),gr=g.createRadialGradient(48,48,0,48,48,48);
 for(const [x,a]of [[0,1],[.046,1],[.10,.8],[.18,.38],[.35,.14],[.66,.033],[1,0]])gr.addColorStop(x,'rgba('+rgb+','+a+')');
 g.fillStyle=gr;g.fillRect(0,0,96,96);
 return g.canvas;
}
// Bake the white peak, tinted falloff and tapered diffraction spikes once
// per colour. Each note then costs a single sprite, even at maximum zoom.
// Only the pointed note gets the long diffraction pattern. The narrow
// axes are independent of vault links and keep their width at high DPI.
export function pointerLight(){
 const g=surface(128),pixels=g.createImageData(128,128);
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const u=(x-63.5)/2,v=(y-63.5)/2,r=u*u+v*v;
  const ray=(across:number,length:number)=>Math.exp(-across*across*5-r/(length*length));
  const rays=.89*ray(.56*u+.83*v,17)+.68*ray(.57*u-.82*v,14)+.49*ray(.99*u-.13*v,10);
  const a=1.3*Math.exp(-r/3.6)+.39*Math.exp(-r/23)+.115*Math.exp(-r/111)+rays;
  const i=4*(y*128+x);
  pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=255;
  pixels.data[i+3]=255*Math.min(1,a)*clamp((1024-r)/410);
 }
 g.putImageData(pixels,0,0);
 return g.canvas;
}

export function stellarLight(hex:string,bright:boolean,angle=0){
 const c=Math.cos(angle),s=Math.sin(angle);
 const g=surface(96),pixels=g.createImageData(96,96);
 const rgb=hex.match(/[0-9a-f]{2}/gi)!.map(v=>parseInt(v,16));
 for(let y=0;y<96;y++)for(let x=0;x<96;x++){
  const dx=(x-47.5)/6,dy=(y-47.5)/6;
  const u=c*dx-s*dy,v=s*dx+c*dy,r2=u*u+v*v;
  // A sharp core survives downsampling at one device pixel. A much
  // fainter skirt and unequal oblique rays keep the satellites point-like.
  const core=1.62*Math.exp(-(bright?4.7:1.75)*r2);
  const haze=(bright?.37:.16)*Math.exp(-r2*.46)+(bright?.136:.044)*Math.exp(-r2*.091);
  const a=u*.94+v*.34,b=v*.94-u*.34;
  const rays=bright ? .49*Math.exp(-b*b*27-a*a*.078)+.29*Math.exp(-a*a*31-b*b*.16)
   +.21*Math.exp(-(u+v)*(u+v)*18-r2*.11) : 0;
  const light=core+haze+rays,white=Math.min(1,core+rays*.6);
  const i=4*(96*y+x);
  for(let c=0;c<3;c++)pixels.data[i+c]=rgb[c]+(255-rgb[c])*white;
  pixels.data[i+3]=255*Math.min(1,light)*clamp((64-r2)/16);
 }
 g.putImageData(pixels,0,0);
 return g.canvas;
}
const rand=seed(581);
export const distant=Array.from({length:4700},()=>({u:rand(),v:rand(),z:rand(),a:rand()*tau,s:rand()**5}));
export const halo=Array.from({length:5100},()=>{
 const a=rand()*tau,r=1.08+rand()**1.65*5.25;
 return {a,r,inc:Math.asin(2*rand()-1),axis:rand()*tau,s:rand()**4,phase:rand()*tau,lum:rand()};
});
