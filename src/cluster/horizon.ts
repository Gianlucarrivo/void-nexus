import {tr} from '../i18n';
import {makeElement} from '../dom';
import {source as host} from './source';
import {quasar} from './quasar';
import {roll} from './atmosphere';
import {options as o,color,quality} from './options';
import {tau,clamp,seed} from './sky';

// In a ray's orbital plane use u=b/r, with b in units of the critical impact
// parameter. Trace the first two crossings of a tilted 3D emission disk.
// This short integration and the screen-space lens are visual approximations.
// The radial integration depends only on b, never on disk rotation, time
// or palette. Keep both ends of each integration interval for interpolation.
// Extra samples near the photon ring preserve the narrow secondary image.
const rayCount=4096,steps=50;
function trajectories(){
 const table=new Float32Array(rayCount*steps*2);
 for(let i=0;i<rayCount;i++){
  const t=3*i/(rayCount-1)-1;
  const b=Math.max(.0001,1+t*Math.abs(t)),mu=.57735027/b,h=.128;
  let u=0,v=1;
  for(let j=0;j<steps;j++){
   const next=u+h*v+.5*h*h*u*(mu*u-1);
   v+=.5*h*(u*(mu*u-1)+next*(mu*next-1));
   const k=(j*rayCount+i)*2;
   table[k]=u;table[k+1]=next;
   u=next;
   if(u<0||u>2.59*b||(j+1)*h>6.27)break;
  }
 }
 return table;
}
const fs=`#version 300 es
precision highp float;
uniform float time,inc,angle,power,size,style;
uniform vec3 tint,outerTint;
uniform sampler2D sky;
uniform bool rawRows;
uniform highp sampler2D rays;
out vec4 frag;
float hash(vec2 p){
 vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
 v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
 vec2 a=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
}
float plasma(float r,vec3 p,float side){
 float v=atan(p.y*sin(inc)-p.z*cos(inc),p.x);
 float ph=v-time*1.55*pow(max(1.,r),-1.5)-2.5*log(r);
 vec2 a=vec2(cos(ph),sin(ph));
 float structure=noise(a*3.+r*3.);
 float ring=noise(vec2(31.*r+2.6*structure,2.*a.y+.55*a.x));
 float hot=noise(vec2(74.*r+2.*structure,5.*a.x+2.*a.y));
 float gas=(.24+structure*.76)*(.39+1.12*ring+hot*.53);
 float doppler=clamp(1.09-.76*p.x*cos(inc),.42,1.94);
 float heat=smoothstep(1.06,1.28,r)*(1.-smoothstep(2.6,4.22,r))*exp(-.99*(r-1.28));
 return gas*heat*doppler*doppler*side;
}
void main(){
 vec2 uv=gl_FragCoord.xy/size;
 vec2 q=(uv-.5)*9.;
 float b=max(.0001,length(q));
 float ca=cos(angle),sa=sin(angle);
 vec2 w=mat2(ca,sa,-sa,ca)*q;
 vec2 dir=w/b;
 float fade=1.-smoothstep(3.35,4.46,b);
 float deflect=power*fade*1.72/(b+.07);
 vec2 warped=.5+q/9.*(1.-deflect/b);
 if(rawRows)warped.y=1.-warped.y;
 vec3 bg=texture(sky,warped).rgb;
 if(b>4.47){frag=vec4(0.);return;}
 float glow=0.;
 float ny=cos(inc),nz=sin(inc);
 float crossAt=mod(atan(-nz,dir.y*ny)+3.14159265,3.14159265);
 float col=(1.+sign(b-1.)*sqrt(abs(b-1.)))*float(${rayCount-1})/3.;
 for(int i=0;i<2;i++){
  float stepIndex=crossAt/.128;
  ivec2 addr=ivec2(int(col),int(stepIndex));
  vec2 ends=mix(texelFetch(rays,addr,0).rg,texelFetch(rays,addr+ivec2(1,0),0).rg,fract(col));
  float rad=b/max(.00001,mix(ends.x,ends.y,fract(stepIndex)));
  if(rad>1.06&&rad<4.22){
   vec3 pos=vec3(dir*sin(crossAt),cos(crossAt));
   glow+=plasma(rad,pos,crossAt>3.14?.50:1.);
  }
  crossAt+=3.14159265;
 }
 // Finite optical thickness at grazing angles and warm photon-ring bloom.
 float limb=abs(b-1.);
 float nearSide=smoothstep(.988,1.016,b);
 float edge=pow(abs(cos(inc)),7.);
 float asym=clamp(1.-.55*w.x,.32,1.8);
 float y=abs(w.y+sin(inc)*.81/(1.+.45*w.x*w.x));
 float plume=exp(-y/(.047+.021*abs(w.x)))*exp(-pow(abs(w.x)/2.55,3.));
 float light=glow*1.12+edge*asym*plume*(1.9+.7*noise(vec2(w.x*5.-time,90.*y)));
 light+=1.75*exp(-limb*92.)+.32*exp(-limb*12.)+nearSide*(.23*exp(-limb*2.7)+.09*exp(-limb*.9));
 light+=edge*asym*.43*exp(-y*4.-abs(w.x)*.71);
 if(style==1.)light=light*.76+glow*.84*pow(.5+.5*cos(b*32.-time),2.);
 if(style==2.)light=light*.83+.43*exp(-abs(w.x)*6.)*nearSide*exp(-limb*3.);
 if(style==3.)light=light*.19+nearSide*(2.5*exp(-limb*18.)+.25*exp(-limb*2.7));
 if(style==4.)light=light*.22+1.38*exp(-limb*100.)+.68*edge*plume+.6*glow*pow(.5+.5*cos(b*48.),5.);
 light*=fade;
 vec3 radiance=1.-exp(-light*mix(tint,outerTint,.75*smoothstep(1.34,3.55,b))*1.67);
 if(style==3.)bg*=mix(.28,1.,smoothstep(1.38,4.36,b));
 vec3 result=bg*nearSide*(1.-radiance*.84)+radiance;
 // Blend the edge with the live canvas, never paint a rectangular sky patch.
 float mask=1.-smoothstep(4.05,4.47,b);
 frag=vec4(result*mask,mask);
}`;
function engine(){
 const canvas=makeElement('canvas'),source=makeElement('canvas'),ctx=source.getContext('2d',{alpha:false})!;
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});
 if(!gl)return;
 const program=gl.createProgram();
 for(const [type,src] of [[gl.VERTEX_SHADER,`#version 300 es
 void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0.,1.);}`],[gl.FRAGMENT_SHADER,fs]] as const){
  const shader=gl.createShader(type)!;gl.shaderSource(shader,src);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)||'shader');
  gl.attachShader(program,shader);
 }
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'shader link');
 gl.useProgram(program);
 gl.activeTexture(gl.TEXTURE1);
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RG32F,rayCount,steps,0,gl.RG,gl.FLOAT,trajectories());
 gl.uniform1i(gl.getUniformLocation(program,'rays'),1);
 gl.activeTexture(gl.TEXTURE0);
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,1);
 const loc=(n:string)=>gl.getUniformLocation(program,n);
 const rows=loc('rawRows');
 // WebKit waits on the entire backing store when uploading a canvas directly.
 // Stage just the sky behind the lens, leaving the foreground and current pose live.
 const webkit=host.webkit;
 let staged='',lastX=0,lastY=0,lastRadius=0,lastAngle=0,lastInc=0,stamp=0;
 let skyKey='',skyStamp=0,skyRadius=0,skyX=0,skyY=0;
 const uni=['time','inc','angle','power','size','style'].map(loc),tint=loc('tint'),outer=loc('outerTint');
 return (c:CanvasRenderingContext2D,x:number,y:number,r:number,time:number,inc:number,a:number,targetRadius:number)=>{
  if(gl.isContextLost())return false;
  const dpr=c.getTransform().a,extent=r*9;
  // Grow once for the destination and defer shrinking until the camera settles.
  const profile=quality();
  const wanted=clamp(Math.round(Math.max(r,targetRadius)*9*dpr*profile.resolution/96)*64,profile.resolution===1?128:256,profile.lens);
  const size=targetRadius?Math.min(profile.lens,Math.max(canvas.width,wanted)):wanted;
  if(canvas.width!==size||canvas.height!==size){
   canvas.width=canvas.height=source.width=source.height=size;
   gl.viewport(0,0,size,size);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   staged=skyKey='';
  }
  const l=x-extent/2,t=y-extent/2;
  const capture=()=>{
   ctx.fillStyle='#020308';ctx.fillRect(0,0,size,size);
   ctx.drawImage(c.canvas,l*dpr,t*dpr,extent*dpr,extent*dpr,0,0,size,size);
  };
  const pipeline=webkit&&o.quality===2;
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,pipeline?0:1);gl.uniform1i(rows,Number(pipeline));
  const moving=webkit&&targetRadius>0;
  const key=pipeline||moving?[o.quality,o.theme,o.tone,o.brightness,o.clouds,o.stars,o.swarm,c.canvas.width,c.canvas.height].join('/'):'';
  const now=performance.now();
  // WebKit synchronizes CPU and GPU on a sky upload. During a camera move
  // only reuse the background, never the live disk shader or foreground.
  const reuseSky=moving&&skyKey===key&&now-skyStamp<60&&Math.hypot(x-skyX,y-skyY)<r*.7&&Math.abs(r-skyRadius)<r*.18;
  if(!moving)skyKey='';
  if(!reuseSky){
   if(moving){skyKey=key;skyStamp=now;skyX=x;skyY=y;skyRadius=r;staged=''}
   if(pipeline){
    // Discard the staged sky on a cut, resize, resume, or fast change of viewpoint.
    const reuse=key===staged&&now-stamp<75&&Math.hypot(x-lastX,y-lastY)<r*.24&&
      Math.abs(lastRadius-r)<r*.035&&Math.abs(lastAngle-a)+Math.abs(lastInc-inc)<.045;
    if(!reuse)capture();
    const sky=ctx.getImageData(0,0,size,size);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,sky.data);
    if(reuse)capture();
    staged=moving?'':key;lastX=x;lastY=y;lastRadius=r;lastInc=inc;lastAngle=a;stamp=now;
   }else{
    staged='';capture();
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,source);
   }
  }
  [time,inc,a,o.bend*.01,size,o.theme].forEach((v,i)=>gl.uniform1f(uni[i],v));
  gl.uniform3fv(tint,color().disk);gl.uniform3fv(outer,color().outer);gl.drawArrays(gl.TRIANGLES,0,3);
  c.drawImage(canvas,l,t,extent,extent);return true;
 };
}
let render:ReturnType<typeof engine>;
try{render=engine()}catch(e){console.warn(tr('Lente Canvas'),e)}
// Fallback for embedded browsers without WebGL2. Project inclined annuli and
// distinguish the near half from the arcs occluded by the spherical shadow.
function annuli(g:CanvasRenderingContext2D,x:number,y:number,r:number,t:number,inc:number,a:number){
 const tint=o.tone?color().chip:color().accent;
 g.save();g.translate(x,y);g.rotate(a);g.scale(r,r);
 const halo=g.createRadialGradient(0,0,.99,0,0,3.1);
 halo.addColorStop(0,tint+'ed');halo.addColorStop(.24,tint+'36');halo.addColorStop(1,tint+'00');
 g.fillStyle=halo;g.fillRect(-3.1,-3.1,6.2,6.2);
 g.fillStyle='#020205';g.beginPath();g.arc(0,0,1,0,tau);g.fill();
 g.lineWidth=.024;g.strokeStyle=o.tone?color().star:'#fff5df';g.stroke();g.globalCompositeOperation='lighter';
 const random=seed(910);
 for(let i=0;i<160;i++){
  const rad=1.09+random()**1.5*2.1;
  g.globalAlpha=(.065+random()*.48)*Math.exp(1.1-rad);
  g.lineWidth=.009+random()*.041;g.strokeStyle=rad>1.82?color().rim:tint;g.beginPath();
  const start=t*.63/rad+random()*tau;
  for(let j=0;j<=96;j++){
   const angle=start+tau*j/96,z=rad*Math.sin(angle)*Math.cos(inc);
   const px=rad*Math.cos(angle),py=-rad*Math.sin(angle)*Math.sin(inc);
   const far=z<0,dist=Math.hypot(px,py);
   if(far&&dist<1){g.moveTo(px,py);continue}
   if(far&&Math.hypot(px,py)>.99&&Math.hypot(px,py)<1.07)g.moveTo(px,py);
   else g.lineTo(px,py);
  }
  g.stroke();
 }
 g.restore();
}
export function horizon(g:CanvasRenderingContext2D,x:number,y:number,r:number,time:number,tilt:number,yaw:number,bank=0,targetRadius=0){
 const inc=clamp(o.tilt*Math.PI/180+tilt,-1.48,1.48);
 const a=roll(tilt,yaw)+bank;
 const visible=x+r*4.5>=0&&y+r*4.5>=0&&x-r*4.5<=innerWidth&&y-r*4.5<=innerHeight;
 if(visible&&!render?.(g,x,y,r,time,inc,a,targetRadius))annuli(g,x,y,r,time,inc,a);
 if(o.theme===2)quasar(g,x,y,r,time,a,inc,!!render&&o.quality===2);
}
export const gpu=()=>!!render;
