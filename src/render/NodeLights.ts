import * as THREE from 'three';

/** One point per graph identity. The luminous core stays legible below a pixel
 * of projected world radius. Wings and diffraction spikes grow on approach. */
export function nodeLights(count: number) {
  const geo = new THREE.BufferGeometry();
  for (const [name, width] of [['position', 3], ['size', 1], ['color', 3]] as const) {
    const attr = new THREE.BufferAttribute(new Float32Array(count * width), width);
    if (name !== 'color') attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, attr);
  }
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { uPixelRatio: { value: 1 }, uGlow: { value: .7 }, uPaper: { value: 0 } },
    vertexShader: `
      attribute float size;
      attribute vec3 color;
      uniform float uPixelRatio;
      varying vec3 tint;
      varying float span;
      void main(){
        tint = pow(max(color, vec3(0.)), vec3(1./2.2));
        span = size;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        gl_PointSize = size * uPixelRatio;
        if(size < .1) gl_Position = vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: `
      uniform float uGlow, uPaper;
      varying vec3 tint;
      varying float span;
      void main(){
        vec2 p = gl_PointCoord * 2. - 1.;
        float r = length(p);
        if (r > 1.) discard;
        float falloff = 1.-smoothstep(.72,1.,r);
        float k = min(16.,span*.47);
        float core = exp(-r*r*k*k);
        vec2 a = abs(mat2(.993,.118,-.118,.993)*p);
        float rays = exp(-a.x*82.-a.y*5.) + exp(-a.y*94.-a.x*3.6);
        float flare = smoothstep(13.,72.,span)*rays;
        float haze = exp(-r*4.8)*.62 + exp(-r*10.)*.92;
        float energy = (.12+uGlow)*(haze + flare*1.52)*falloff;
        if(uPaper>.5){
          vec3 ink = tint*.36;
          gl_FragColor = vec4(mix(ink,vec3(1.),core*smoothstep(24.,60.,span)),
            clamp(energy+core*1.4,0.,1.));
        }else{
          vec3 light = mix(tint,vec3(1.),.78)*core*1.55 + tint*tint*energy;
          gl_FragColor = vec4(light,1.);
        }
      }`
  });
  const points = new THREE.Points(geo,material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  return points;
}
