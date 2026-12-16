import {tr} from '../i18n';
import {makeElement} from '../dom';
import {source as host} from './source';
import {quasar} from './quasar';
import {lensFrame,projectedSlope,type DiskPose} from './disk-pose';
import {options as o,color,quality} from './options';
import {clamp,seed} from './sky';
import {canvasDisk} from './accretion-canvas';

import {lightPaths,impactSteps,angleSteps} from './light-paths';
import {accretionShader as fs,lensDiameter} from './accretion';

function engine(){
 const canvas=makeElement('canvas'),source=makeElement('canvas'),ctx=source.getContext('2d',{alpha:false})!;
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});
 if(!gl)return;
 // Switch both the disk and the star field to Canvas on context loss.
 canvas.addEventListener('webglcontextlost',()=>{render=undefined},{once:true});
 const program=gl.createProgram();
 for(const [type,src] of [[gl.VERTEX_SHADER,`#version 300 es
 void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0.,1.);}`],[gl.FRAGMENT_SHADER,fs]] as const){
  const shader=gl.createShader(type)!;gl.shaderSource(shader,src);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)||'shader');
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'shader link');
 gl.useProgram(program);
 gl.activeTexture(gl.TEXTURE0);
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 // An immutable, periodic 96³ scalar field, linearly sampled across slices.
 const rng=seed(738791),density=new Uint8Array(96**3);
 for(let i=0;i<density.length;i++)density[i]=rng()*256;
 gl.activeTexture(gl.TEXTURE1);
 gl.bindTexture(gl.TEXTURE_3D,gl.createTexture());
 gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,96,96,96,0,gl.RED,gl.UNSIGNED_BYTE,density);
 gl.uniform1i(gl.getUniformLocation(program,'volume'),1);
 gl.activeTexture(gl.TEXTURE2);
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.R16F,impactSteps,angleSteps,0,gl.RED,gl.FLOAT,lightPaths());
 gl.uniform1i(gl.getUniformLocation(program,'paths'),2);
 gl.activeTexture(gl.TEXTURE0);
 const frame=gl.getUniformLocation(program,'toMatter');
 const loc=(n:string)=>gl.getUniformLocation(program,n);
 const rows=loc('rawRows'),swarm=loc('swarm');
 // WebKit waits on the entire backing store when uploading a canvas directly.
 // Stage just the sky behind the lens, leaving the foreground and current pose live.
 const webkit=host.webkit;
 let staged='',lastX=0,lastY=0,lastRadius=0,lastAngle=0,lastInc=0,stamp=0;
 let skyKey='',skyStamp=0,skyRadius=0,skyX=0,skyY=0;
 const uni=['time','inc','angle','power','size','style','phase','slope'].map(loc),tint=loc('tint'),outer=loc('outerTint');
 return (c:CanvasRenderingContext2D,x:number,y:number,r:number,time:number,{inc,angle:a,phase,yaw,pitch}:DiskPose,targetRadius:number)=>{
  if(gl.isContextLost()){render=undefined;return false}
  const dpr=c.getTransform().a,extent=r*lensDiameter;
  // Grow once for the destination and defer shrinking until the camera settles.
  const profile=quality();
  const wanted=clamp(Math.round(Math.max(r,targetRadius)*lensDiameter*dpr*profile.resolution/80)*64,profile.resolution===1?128:256,profile.lens);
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
  [time,inc,a,o.bend*.01,size,o.theme,phase,projectedSlope(inc)].forEach((v,i)=>gl.uniform1f(uni[i],v));
  gl.uniformMatrix3fv(frame,false,lensFrame(yaw,pitch,time));
  gl.uniform1f(swarm,o.swarm*.01);
  gl.uniform3fv(tint,color().disk);gl.uniform3fv(outer,color().outer);gl.drawArrays(gl.TRIANGLES,0,3);
  c.drawImage(canvas,l,t,extent,extent);return true;
 };
}
let render:ReturnType<typeof engine>;
try{render=engine()}catch(e){console.warn(tr('Lente Canvas'),e)}
export function horizon(g:CanvasRenderingContext2D,x:number,y:number,r:number,time:number,pose:DiskPose,targetRadius=0){
 const visible=x+r*lensDiameter*.5>=0&&y+r*lensDiameter*.5>=0&&x-r*lensDiameter*.5<=innerWidth&&y-r*lensDiameter*.5<=innerHeight;
 if(visible&&!render?.(g,x,y,r,time,pose,targetRadius))canvasDisk(g,x,y,r,time,pose);
 if(o.theme===2)quasar(g,x,y,r,time,pose.angle,pose.inc,!!render&&o.quality===2);
}
export const gpu=()=>!!render;
