import {makeElement} from '../dom';
import {color,options} from './options';

// Both jets share one atlas. Each texel evaluates the same field as the CPU
// fallback, including its seeded noise. Duplicate border columns for filtering.
const fragment=`#version 300 es
precision highp float;
uniform highp sampler2D randomField;
uniform float clock;
uniform bool tinted;
uniform vec3 beam,mist,halo;
out vec4 frag;
float sampleAt(int i){return texelFetch(randomField,ivec2(i&63,(i>>6)&63),0).r;}
float wave(float x){
 int i=int(floor(x));return mix(sampleAt(i),sampleAt(i+1),smoothstep(0.,1.,fract(x)))-.5;
}
float bell(float x){return exp(-x*x);}
void main(){
 float side=gl_FragCoord.x<160.?-1.:1.;
 float z=6.9*floor(448.-gl_FragCoord.y)/448.;
 float u=z-clock*.55+side*52.;
 float flow=z-clock*1.12+side*52.;
 float swell=wave(u*1.54),fine=wave(4.*u)+.27*wave(8.*u);
 float twist=z*5.7-clock*1.12+side*.78+swell;
 float axis=z*(.022*wave(u*.77)+.0015*fine+.009*sin(twist));
 float radius=(.055+.069*z)*(1.+.41*swell+.095*fine+.13*cos(twist));
 float envelope=clamp(z*7.+.09,0.,1.)*pow(1.-z/6.9,1.68);
 float knot=.57+.92*bell(swell*4.2)+.13*fine;
 float spine=.028+.046*radius+.004*cos(twist*.72);
 float front=.69*sin(twist),back=.94*sin(twist+2.56);
 float thread=.5+.46*cos(twist);
 float center=radius*(.16*front+.06*back);
 float x=(clamp(mod(gl_FragCoord.x,160.),2.5,157.5)-80.)*3.8/156.-axis;
 float v=x/radius,whorl=v+.31*wave(2.*v+u*2.7)+.21*wave(4.*v-u*4.);
 float gas=bell(whorl*.47)*(.36+.24*swell+.16*wave(7.*v+flow*5.))+.095*bell(v*.215);
 float flows=bell((whorl-front)*4.7)*thread+bell((whorl-back)*4.)*(1.-thread);
 float hot=bell((x-center)/spine)*(.48+.26*knot)+.41*bell(v*1.53)*knot;
 vec3 light=tinted?hot*250.*(.29+.71*beam)+gas*240.*mist+flows*210.*halo:
  hot*vec3(146.,224.,255.)+gas*vec3(153.,76.,293.)+flows*vec3(108.,110.,226.);
 frag=vec4(light*(envelope/255.),1.);
}`;
export function jetAtlas(noise:Float32Array<ArrayBuffer>){
 const c=makeElement('canvas');c.width=320;c.height=448;
 const gl=c.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false});
 if(!gl)return;
 const program=gl.createProgram();
 for(const [kind,text] of [[gl.VERTEX_SHADER,`#version 300 es
 void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0.,1.);}`],[gl.FRAGMENT_SHADER,fragment]] as const){
  const shader=gl.createShader(kind)!;gl.shaderSource(shader,text);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)||'jet shader');
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'jet program');
 gl.useProgram(program);
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,64,64,0,gl.RED,gl.FLOAT,noise);
 const [clock,tinted,beam,mist,halo]=['clock','tinted','beam','mist','halo'].map(n=>gl.getUniformLocation(program,n));
 return (time:number)=>{
  if(gl.isContextLost())return;
  const p=color();
  gl.uniform1f(clock,time);gl.uniform1i(tinted,Number(!!options.tone));
  gl.uniform3fv(beam,p.beam);gl.uniform3fv(mist,p.mist);gl.uniform3fv(halo,p.halo);
  gl.drawArrays(gl.TRIANGLES,0,3);
  return c;
 };
}
