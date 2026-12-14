import * as THREE from 'three';
import type { Orbit } from '../types';

/** The short highlight follows the real phase of the folder, even when paused. */
export function ringLight(orbit: Orbit, base: string, accent: THREE.Color, opacity: number) {
  return new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false,
    uniforms:{
      base:{value:new THREE.Color(base).convertLinearToSRGB()},
      accent:{value:accent.clone().convertLinearToSRGB()},
      opacity:{value:opacity}, phase:{value:orbit.phase}, hover:{value:0}
    },
    vertexShader:`attribute vec2 direction;varying vec2 vDir;
      void main(){vDir=direction;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float phase, opacity, hover;
      uniform vec3 base,accent;varying vec2 vDir;
      void main(){
        float delta=mod(phase-atan(vDir.y,vDir.x)+12.56637,6.283185);
        float tail=exp(-delta*3.9);
        float weight=max(hover,tail);
        gl_FragColor=vec4(mix(base,accent,weight),min(.96,opacity*(1.+3.*weight)));
      }`
  });
}
