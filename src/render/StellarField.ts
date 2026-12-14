import * as THREE from 'three';
import type { Appearance } from '../types';

type Detail = 'high'|'balanced'|'economy';
function random(seed:number):()=>number { let value=seed>>>0;return()=>{value=(Math.imul(value,1664525)+1013904223)>>>0;return value/4294967296;}; }

/** Deterministic scenery. These drawables never enter the graph, counts or picking. */
export class StellarField {
  readonly sky=new THREE.Group();
  readonly galaxy=new THREE.Group();
  private signature='';
  private materials:THREE.ShaderMaterial[]=[];

  constructor(){this.sky.name='decorative-distant-stars';this.galaxy.name='decorative-galactic-dust';}

  configure(appearance:Appearance|null,quality:Detail,extent:number,pixelRatio:number,background:string):void{
    const density=Math.max(0,Math.min(2,appearance?.stars??.8));
    const dust=Math.max(0,Math.min(2,appearance?.dust??.65));
    const brightness=Math.max(0,Math.min(2,appearance?.starBrightness??.8));
    const paper=appearance?.theme==='paper';
    const span=Math.max(70,Math.min(950,extent));
    const signature=[density,dust,brightness,paper,quality,Math.round(span)].join(':');
    if(this.signature!==signature){
      this.signature=signature;this.clear();
      this.sky.add(this.makeVeil(paper, brightness, pixelRatio, background, dust, quality));
      const budget=quality==='high'?1:quality==='balanced'?.7:.4;
      const rnd=random(0x71a4c38d);
      // A quiet sky surrounds the camera. Fine points are intentionally abundant.
      const skyCount=Math.round(140000*density*budget);
      const skyPosition=new Float32Array(skyCount*3),skySize=new Float32Array(skyCount),skyLight=new Float32Array(skyCount),skyColor=new Float32Array(skyCount*3);
      for(let i=0;i<skyCount;i++){
        const y=rnd()*2-1,a=rnd()*Math.PI*2,r=1400+rnd()*900,s=Math.sqrt(1-y*y);
        skyPosition.set([r*Math.cos(a)*s,r*y,r*Math.sin(a)*s],i*3);
        const power=rnd();skySize[i]=power>.995?4.25:power>.97?2.15:.94+rnd()*.92;
        skyLight[i]=(power>.99?.95:.25+rnd()*.51)*brightness*(paper?.3:1);
        const warm=rnd();skyColor.set(paper?[.24,.29,.34]:warm>.58?[.99,.89,.73]:[.64,.8,.99],i*3);
      }
      this.sky.add(this.make(skyPosition,skySize,skyLight,skyColor,0,false,pixelRatio));
      // Three broad, broken arms provide depth; they are not aligned to data rings.
      const dustCount=Math.round(68000*dust*budget);
      const dustPosition=new Float32Array(dustCount*3),dustSize=new Float32Array(dustCount),dustLight=new Float32Array(dustCount),dustColor=new Float32Array(dustCount*3);
      for(let i=0;i<dustCount;i++){
        const q=Math.pow(rnd(),.72),r=span*(.35+q*1.49);
        const arm=Math.floor(rnd()*3),along=q*3.65+arm*Math.PI*2/3;
        const scatter=(rnd()+rnd()+rnd()-1.5)*(.16+q*.21);
        const a=i%6===0?rnd()*Math.PI*2:along+scatter+.57;
        const irregular=1+.045*Math.sin(a*7+q*8)+.021*Math.sin(a*17)+.008*Math.sin(a*51);
        const radial=r*irregular+(rnd()+rnd()+rnd()-1.5)*span*(.035+q*.10);
        dustPosition.set([Math.cos(a)*radial,(rnd()+rnd()-1)*span*(.04+.055*q),Math.sin(a)*radial],i*3);
        dustSize[i]=.74+Math.pow(rnd(),3)*2.35;
        dustLight[i]=(.23+rnd()*.65)*brightness*(paper?.26:quality==='high'?1:.72);
        const warm=rnd();dustColor.set(paper?[.36,.34,.29]:warm>.32?[.91,.73,.47]:[.41,.63,.88],i*3);
      }
      this.galaxy.add(this.make(dustPosition,dustSize,dustLight,dustColor,0,false,pixelRatio));
      // A low density volumetric haze joins the specks without a flat sky texture.
      const hazeCount=Math.round(165*dust*budget);
      const hazePosition=new Float32Array(hazeCount*3),hazeSize=new Float32Array(hazeCount),hazeLight=new Float32Array(hazeCount),hazeColor=new Float32Array(hazeCount*3);
      for(let i=0;i<hazeCount;i++){
        const q=rnd(),r=span*(.23+q*1.8),a=q*3.65+Math.floor(rnd()*3)*Math.PI*2/3+.57+(rnd()-.5)*.24;
        hazePosition.set([Math.cos(a)*r,(rnd()-.5)*span*.09,Math.sin(a)*r],i*3);
        hazeSize[i]=span*(.22+rnd()*.30);hazeLight[i]=(.043+rnd()*.075)*brightness*(paper?.2:1);
        hazeColor.set(paper?[.25,.25,.23]:i%4?[.20,.34,.47]:[.53,.32,.16],i*3);
      }
      this.galaxy.add(this.make(hazePosition,hazeSize,hazeLight,hazeColor,1,true,pixelRatio));
    }
    this.galaxy.rotation.x=THREE.MathUtils.degToRad((appearance?.tilt??28)-28);
    for(const material of this.materials) {
      if(material.uniforms.uPixelRatio) material.uniforms.uPixelRatio.value=pixelRatio;
      const color:unknown=material.uniforms.uBackground?.value;
      if(color instanceof THREE.Color)color.set(background).convertLinearToSRGB();
    }
  }

  private makeVeil(paper:boolean,brightness:number,pixelRatio:number,background:string,dust:number,quality:Detail):THREE.Mesh {
    const material=new THREE.ShaderMaterial({
      defines:{DETAIL:quality==='economy'?0:1},
      uniforms:{uDust:{value:dust},uPaper:{value:paper?1:0},uBrightness:{value:brightness},uPixelRatio:{value:pixelRatio},uBackground:{value:new THREE.Color(background).convertLinearToSRGB()}},
      vertexShader:'varying vec3 vPosition;void main(){vPosition=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec3 vPosition;uniform float uDust;uniform float uPaper;uniform float uBrightness;uniform vec3 uBackground;
        float hash(vec3 p){p=fract(p*.3183099+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
        float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
        void main(){
          vec3 p=normalize(vPosition);
          float broad=noise(p*4.8);
          float warp=noise(p*11.7+vec3(broad,0.,broad));
          vec3 q=p*18.+vec3(broad*2.7,warp*1.6,broad);
          float n=.46*noise(q)+.26*noise(q*2.18)+.15*noise(q*4.57);
          #if DETAIL
            n+=.085*noise(q*9.3)+.045*noise(q*19.2);
          #else
            n+=.065;
          #endif
          float plane=p.y+.25+.27*p.x+.13*(warp-.5)+.2*(broad-.5);
          float band=exp(-abs(plane)*6.);
          float lane=1.-.88*exp(-abs(plane+.026+.14*(n-.5))*38.);
          float cloud=smoothstep(.19,.85,n+.19*(warp-.5));
          float lace=1.-smoothstep(.0,.13,abs(n-.48));
          vec3 blue=vec3(.112,.233,.36);
          vec3 amber=vec3(.36,.206,.109);
          float heat=smoothstep(.25,.87,broad*.65+warp*.45+.22*p.x);
          vec3 gas=mix(blue,amber,heat);
          vec3 color=uBackground+vec3(.006,.011,.022)*uBrightness;
          color+=gas*(cloud+.15*lace)*(.12+1.65*band)*lane*uDust*uBrightness;
          color+=vec3(.05,.085,.12)*smoothstep(.28,.83,broad)*cloud*uBrightness;
          gl_FragColor=vec4(color,(1.-uPaper));}`,
      side:THREE.BackSide,transparent:false,depthTest:false,depthWrite:false,toneMapped:false,
    });
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(2600,24,16),material);mesh.frustumCulled=false;mesh.visible=!paper;mesh.renderOrder=-120;mesh.userData.decorative=true;this.materials.push(material);return mesh;
  }

  followCamera(position:THREE.Vector3):void {this.sky.position.copy(position);}

  private make(position:Float32Array,size:Float32Array,intensity:Float32Array,color:Float32Array,worldSize:number,haze:boolean,pixelRatio:number):THREE.Points{
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(position,3));geometry.setAttribute('aSize',new THREE.BufferAttribute(size,1));geometry.setAttribute('aIntensity',new THREE.BufferAttribute(intensity,1));geometry.setAttribute('aColor',new THREE.BufferAttribute(color,3));
    const material=new THREE.ShaderMaterial({
      uniforms:{uPixelRatio:{value:pixelRatio},uWorldSize:{value:worldSize}},
      vertexShader:'attribute float aSize;attribute float aIntensity;attribute vec3 aColor;uniform float uPixelRatio;uniform float uWorldSize;varying float vIntensity;varying vec3 vColor;void main(){vIntensity=aIntensity;vColor=aColor;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;float scale=mix(1.,850./max(5.,-mv.z),uWorldSize);gl_PointSize=clamp(aSize*scale*uPixelRatio,.45,220.);}',
      fragmentShader:haze
        ?'varying float vIntensity;varying vec3 vColor;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float a=exp(-d*d*5.)*(1.-smoothstep(.65,1.,d));gl_FragColor=vec4(vColor,a*vIntensity);}'
        :'varying float vIntensity;varying vec3 vColor;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float a=1.-smoothstep(.12,1.,d);gl_FragColor=vec4(vColor,a*vIntensity);}',
      transparent:true,depthWrite:false,depthTest:true,toneMapped:false,blending:THREE.NormalBlending,
    });
    const points=new THREE.Points(geometry,material);points.frustumCulled=false;points.renderOrder=haze?-100:-90;points.userData.decorative=true;this.materials.push(material);return points;
  }
  private clear(){for(const group of [this.sky,this.galaxy]){for(const child of [...group.children]){const points=child as THREE.Points;points.geometry.dispose();(points.material as THREE.Material).dispose();group.remove(child);}}this.materials=[];}
  dispose(){this.clear();this.sky.removeFromParent();this.galaxy.removeFromParent();}
}
