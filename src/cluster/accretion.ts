// Lengths are measured in shadow radii. Keep the sky texture, the visible
// rectangle and the shader in the same coordinate system during camera moves.
export const lensDiameter=10.4;
export const accretionShader=`#version 300 es
precision highp float;
uniform float time,inc,angle,power,size,style,phase,swarm;
uniform vec3 tint,outerTint;
uniform sampler2D sky;
uniform highp sampler3D volume;
uniform mat3 toMatter;
uniform bool rawRows;
out vec4 frag;
const float field=${lensDiameter};
float sq(float x){return x*x;}
float bell(float x){return exp(-x*x);}
float hash(vec2 p){
 vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
 v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
 vec2 a=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
}
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}

float density(vec3 p){return texture(volume,p/96.).r;}
// Sample an inclined rotating volume on both sides of the plane of the
// sky. The asymmetric deflection acts on the captured sky itself.
vec3 lens(vec2 q,float r){
 float weight=power*(1.-smoothstep(3.12,4.96,r));
 float depth=weight/(.72+r*r);
 vec3 ray=toMatter*vec3(q.x,-q.y,0.)/r;
 vec3 axis=toMatter[2];
 vec3 nearSide=ray*.87+axis*.493;
 vec3 farSide=ray*.77-axis*.638;
 float shear=3.36+1.12*nearSide.x+.87*farSide.z*nearSide.y+.69*farSide.y;
 float focus=1.86+.74*nearSide.y-.53*farSide.x*nearSide.z;
 vec2 warped=turn(depth*shear)*q*exp(-depth*focus);
 vec2 uv=.5+warped/field;
 if(rawRows)uv.y=1.-uv.y;
 vec3 skyLight=texture(sky,uv).rgb;
 // Azimuthally stretched cloud bands and finer grains at a second depth.
 // The radial coordinate has no branch cut at the back of the disk.
 vec3 p=nearSide*4.2+vec3(3.7*r,0.,.71*r);
 float cloud=density(p);
 float streak=density(nearSide*6.+vec3(19.*r+1.8*cloud,r*3.,1.));
 float back=density(farSide*5.2+vec3(7.5*r,1.,r*2.7));
 vec3 dustRay=toMatter*vec3(warped.x,-warped.y,1.45-.18*r*r);
 float grains=density(33.*dustRay+cloud*.53);
 float arcs=smoothstep(1.61,2.52,r)*min(1.06,weight);
 float dust=pow(grains,6.)*min(swarm,1.35)*(.14+.54*back*cloud);
 float shroud=(.003+.064*streak*streak)*sq(cloud+.15)+.014*back*back;
 // Reduce the direct view of the diffuse sky at grazing incidence,
 // leaving compact grains visible against the dark side of the caustic.
 return skyLight*(1.+arcs*(.54*streak-.58))+arcs*(shroud+dust);
}

// Differential rotation and two scales of turbulence break up the
// individual threads without reseeding them between frames.
float strands(float radius,vec2 orbit,float pixel){
 vec2 a=turn(-time*.31-phase)*orbit;
 vec2 b=turn(-time*.49-phase)*orbit;
 float body=noise(a*3.+vec2(5.5*radius,0.));
 float detail=noise(b*7.+vec2(21.*radius,1.9*body));
 float grain=noise(b*24.+vec2(44.*radius,3.*body));
 float t=radius+.013*(body-.5)+.008*(detail-.5)+.003*(grain-.5);
 float f=1.-smoothstep(.028,.073,pixel);
 float g=1.-smoothstep(.012,.036,pixel);
 return (.89+.22*body)*(.71+.43*detail+.13*grain+f*(.245*cos(69.*t)+.19*sin(104.*t+.46*a.y))
     +g*(.17*sin(157.*t+1.4*detail)+.10*sin(227.*t)));
}
void main(){
 vec2 q=(gl_FragCoord.xy/size-.5)*field;
 float r=max(length(q),.0001);
 if(r>5.16){frag=vec4(0.);return;}
 vec3 bg=lens(q,r);
 vec2 p=turn(angle)*q;
 p.y=-p.y;
 vec2 dir=p/r;
 float x=abs(p.x),y=p.y,px=field/size;
 float depth=sin(inc),open=abs(depth),side=cos(inc);
 // Cross the disk plane continuously, swapping the near and far images.
 float facing=2.*smoothstep(-.156,.156,depth)-1.;
 float edge=1.-smoothstep(.16,.76,open);
 float outside=smoothstep(1.-px*.6,1.+px*.6,r);
 float motion=phase+time*.28;
 float prograde=clamp(.99-.34*dir.x*side,.52,1.48);
 float limb=abs(r-1.);
 float photon=(.47*bell(limb/max(.011,px*.56))+.18*exp(-limb*6.))*(.92-.33*dir.x);
 float rad=length(vec2(p.x,y/max(.08,open)));
 float footprint=max(px,fwidth(rad));
 float diskGrain=strands(rad,vec2(p.x,y/max(.08,open))/max(.001,rad),footprint);
 float projected=(1.+.49*depth*dir.y)*smoothstep(1.05,1.31,rad)*exp(-.98*max(rad-1.3,0.))
      *(1.-smoothstep(3.6,4.92,rad))*diskGrain*prograde;
 // Parity changes across the near stream. The lower image fans out and
 // joins the two tapering wings, the upper image remains nearly circular.
 float lower=smoothstep(-.13,.19,y*facing)*abs(facing);
 float spread=lower*edge;
 float path=length(vec2(p.x*(1.-.49*spread*exp(-2.26*max(0.,y*facing))),y/(1.+.048*spread)));
 // The far image broadens towards the outer edge, without moving
 // the inner caustic that borders the shadow.
 float u=(path-1.238)/(1.+.176*spread);
 float ribs=strands(u+1.238,dir,px);
 float mainRing=smoothstep(-.093,-.012,u)*(1.-smoothstep(.53,.81,u))
     *exp(-1.72*max(0.,u))*((.85+.24*smoothstep(-.012,.086,u))*ribs+.45*bell((u-.008)/.054));
 float fine=.45*bell((u-.006)/max(.019,px*.69))+.10*exp(-abs(u)*6.);
 float image=(mainRing+fine+(.063+.052*spread)*bell((path-1.15)/.135))*(1.085-.39*dir.x*side)*outside;
 // Hot near-side image across the shadow, with a bright upper spill
 // and a fainter reflection below. Taper both width and flux at the tips.
 float tip=1.-smoothstep(3.13,4.98,x);
 float flare=bell((p.x+1.34)/.62)*bell((y-.045*facing)/.48);
 float track=y+(.50*depth*exp(-x*x*.77)+facing*(-.060*bell((x-2.56)/1.07)+.048*smoothstep(3.,4.7,x)));
 float k=smoothstep(.95,1.97,x);
 float width=mix(.047,.241,k)*(1.-.58*smoothstep(2.22,4.75,x));
 vec2 grain=vec2(4.5*p.x-time*1.22,track*14.);
 float clouds=noise(grain)+.62*noise(grain*2.1+vec2(time*.31,0.));
 float filaments=mix(1.,.42+clouds*.51,k);
 // Carry a sparse particulate layer into both images of the hot stream.
 float flecks=density(toMatter*vec3(p.x,-track,.4)*26.+vec3(-time*5.,0.,0.));
 filaments*=.85+.30*flecks;
 float spine=bell(track/width)*mix(1.99,1.01,k);
 float reflected=.79*bell((track+.093*facing)/.178)+.23*bell((track-.21*facing)/.25);
 float skirt=bell(track/(width*1.57))*.30*filaments;
 float bridge=bell((x-1.85)/.67)*bell((y-.24*facing)/.28);
 float stream=(.96-.45*dir.x)*bridge+tip*(spine*filaments+mix(reflected,skirt,k))*(1.-.43*tanh(1.34*p.x));
 float heat=0.,tone=0.;
 if(style==0.){
  heat=photon+image*mix(.58,1.,edge)+edge*(stream+1.37*flare+.20*bell((x-1.56)/.56)*bell(y/.54))
      +(1.-edge)*outside*projected*1.46;
  tone=max(smoothstep(1.26,2.14,u+1.238)*.88,smoothstep(1.61,4.1,x)*.88);
 }else if(style==1.){
  // Boreal: tidally stretched twin arms above a continuous luminous ring.
  vec2 spiral=turn(-motion+.52*(depth-.156)+4.4*log(r))*dir;
  float vortex=noise(spiral*3.7+vec2(8.*r,1.));
  float arms=pow(abs(spiral.x),3.)*(.25+1.74*vortex);
  heat=photon+outside*(.57*image+prograde*(.68+arms*2.)*ribs*
       smoothstep(1.,1.16,r)*exp(-1.42*(r-1.14))+.56*projected)+.25*edge*stream;
  tone=smoothstep(1.12,2.93,r);
 }else if(style==2.){
  // Quasar: pinched disk and two hot bases continuous with the polar jets.
  float poles=bell(p.x/.29)*exp(-limb*3.8);
  heat=photon+outside*(1.9*poles+1.53*bell((r-1.14)/.11)*ribs+
       .56*image+.91*projected)+edge*(stream*.63+flare)*exp(-.13*x);
  tone=smoothstep(1.2,2.58,r);
 }else if(style==3.){
  // Eclipse: an occulted photosphere, diamond flare and fine coronal loops.
  vec2 sun=turn(-.39+.08*sin(motion)+.68*(depth-.156))*dir;
  float corona=noise(sun*34.+vec2(time*.23,limb*1.7));
  float bead=bell((sun.y+.04)/.135)*max(0.,-sun.x);
  float crescent=pow(.5-.5*sun.x,3.);
  heat=photon+outside*((.24+2.9*crescent)*exp(-limb*5.7)*(.48+.69*ribs)
      +(.09+.65*crescent)*sq(corona)*exp(-limb*1.65))+2.3*bead*bell(limb/.22);
  tone=smoothstep(1.05,1.74,r);
 }else{
  // Platinum: separated silver filaments with two travelling highlights.
  float glint=pow(abs((turn(motion+.52*(depth-.156))*dir).x),9.);
  float rings=1.84*bell((r-1.23)/.055)+.68*bell((r-1.51)/.033)+.37*bell((r-1.87)/.025);
  heat=1.35*photon+outside*((.52+glint)*rings*ribs+.32*image+.39*projected)
     +edge*(.35*stream+.28*flare);
  tone=smoothstep(1.16,2.41,r);
 }
 float grit=density(toMatter*vec3(q.x,-q.y,.33)*29.);
 heat*=1.+.26*(grit-.5)*smoothstep(.85,1.3,r);
 vec3 pigment=mix(tint,outerTint,tone);
 vec3 light=1.-exp(-1.76*max(heat,0.)*pigment);
 float mask=1.-smoothstep(4.98,5.16,r);
 frag=vec4((light+(1.-light)*bg*outside)*mask,mask);
}`;
