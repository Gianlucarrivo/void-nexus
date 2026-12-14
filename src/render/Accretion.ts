import * as THREE from 'three';
import type { Palette } from '../types';

// The disk is real annular geometry. Its far half is masked by the opaque sphere.
// A view-dependent shell suggests light bending around the silhouette.
export function accretion(group: THREE.Group, radius: number, palette: Palette, glow: number, paper: boolean) {
  const shade = new THREE.Color(palette.disk).convertLinearToSRGB();
  const uniforms = {
    uColor: {value: shade}, uTime:{value:0}, uGlow:{value:glow}, uPaper:{value:Number(paper)}
  };
  const disk = new THREE.Mesh(new THREE.RingGeometry(4.76, 15, 192, 8), new THREE.ShaderMaterial({
    uniforms,
    vertexShader:`varying vec2 vDisk;
      void main(){vDisk=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      uniform vec3 uColor; uniform float uGlow,uTime,uPaper;
      varying vec2 vDisk;
      float ridge(float x,float width){return exp(-abs(x)*width);}
      void main(){
        float r=length(vDisk), a=atan(vDisk.y,vDisk.x);
        float q=r-4.76, t=mod(uTime,10000.)*.18;
        float phase=a+t*pow(5./r,1.5);
        float ripple=sin(phase*3.+r*2.)*.13+sin(7.*phase-3.*r)*.04;
        float stria=sin(10.*q+ripple*4.)*.22+sin(18.*q+phase*2.)*.12;
        float thread=.74+stria*exp(-2.*fwidth(r));
        float hot=ridge(q-.49,3.8)+.38*ridge(q-1.10,5.);
        float sweep=.8+.30*cos(a+.30)+.09*sin(4.*phase+r);
        float opacity=smoothstep(.0,.16,q)*(1.-smoothstep(4.,10.2,q));
        float plasma=(hot+thread*exp(-.38*q))*sweep;
        vec3 hue=mix(uColor*uColor,uColor,exp(-q*.45));
        vec3 color=mix(hue,vec3(1.,.98,.93),clamp(hot+.15,0.,1.)*(1.-uPaper));
        gl_FragColor=vec4(color*(1.+uGlow*.34),opacity*min(1.,plasma*(.85+.57*uGlow)));
      }`,
    transparent:true, side:THREE.DoubleSide, depthWrite:false, toneMapped:false
  }));
  disk.rotation.x=-Math.PI/2-.235;
  disk.rotation.y=-.06;
  disk.renderOrder=3;
  group.add(disk);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(radius*1.72,96,64),new THREE.ShaderMaterial({
    uniforms,transparent:true, depthWrite:false,toneMapped:false,
    blending:paper?THREE.NormalBlending:THREE.AdditiveBlending,
    vertexShader:`varying vec3 vN,vEye,vAxis;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        vEye=-mv.xyz;vN=normalMatrix*normal;
        vAxis=normalMatrix*vec3(0.,.97,-.24);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`varying vec3 vN,vEye,vAxis;uniform vec3 uColor;uniform float uGlow,uPaper;
      void main(){
        vec3 eye=normalize(vEye), n=normalize(vN), axis=normalize(vAxis);
        vec3 tangent=n-eye*dot(n,eye);
        float r=length(tangent)*1.72;
        float h=dot(tangent,axis), side=dot(tangent,cross(axis,eye));
        float width=clamp(fwidth(r),.008,.085);
        float edge=exp(-abs(r-1.018)/max(.016,width*.64));
        float arc=1.08+.36*max(h,0.)+.055*side;
        float bend=exp(-abs(r-arc)/(.027+width*.50));
        float halo=exp(-abs(r-1.07)*5.5)*smoothstep(.97,1.03,r);
        float light=(.85+.5*side+.58*h)*(.96*edge+.66*bend+.42*halo*uGlow);
        vec3 tint=mix(uColor*uColor,vec3(1.,.96,.89),edge*.56*(1.-uPaper));
        gl_FragColor=vec4(tint,clamp(light,0.,1.));
      }`
  }));
  lens.renderOrder=2;
  group.add(lens);
  return disk;
}
