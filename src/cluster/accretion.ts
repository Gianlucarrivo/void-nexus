import {maxImpact} from './light-paths';
// Lengths are measured in shadow radii. Keep the sky texture, the visible
// rectangle and the shader in the same coordinate system during camera moves.
export const lensDiameter=10.4;
export const accretionShader=`#version 300 es
precision highp float;
uniform float time,inc,angle,power,size,style,phase,swarm,slope;
uniform vec3 tint,outerTint;
uniform sampler2D sky;
uniform highp sampler2D paths;
const float maxImpact=${maxImpact};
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
 // Separate fine suspended grains from knots in the cooler outer gas.
 // Both fields follow the original material frame, including its parallax.
 float veil=density(dustRay*12.7+vec3(3.*back,1.7*streak,cloud));
 float inner=1.-smoothstep(3.,4.18,r);
 float grains5=pow(grains,5.);
 float dust=grains5*(.22+.88*back*cloud);
 dust+=inner*(grains5*(.02+.29*back*cloud)+.24*sq(veil)*smoothstep(.48,.92,grains));
 dust*=min(swarm,1.35);
 float shroud=(.003+.064*streak*streak)*sq(cloud+.15)+.014*back*back;
 // Reduce the direct view of the diffuse sky at grazing incidence,
 // leaving compact grains visible against the dark side of the caustic.
 return skyLight*(1.+arcs*(.54*streak-.58))+arcs*(shroud*(1.+inner*(.80*veil-.15))+dust*mix(vec3(1.),outerTint,.27*inner));
}

// Differential rotation and two scales of turbulence break up the
// individual threads without reseeding them between frames.
float strands(float radius,vec2 orbit,float pixel){
 vec2 a=turn(-time*.63)*orbit;
 vec2 b=turn(-time*.93)*orbit;
 float body=noise(a*3.+vec2(5.5*radius,0.));
 float detail=noise(b*7.+vec2(21.*radius,1.9*body));
 float grain=noise(b*24.+vec2(44.*radius,3.*body));
 float t=radius+.013*(body-.5)+.008*(detail-.5)+.003*(grain-.5);
 float f=1.-smoothstep(.028,.073,pixel);
 float g=1.-smoothstep(.012,.036,pixel);
 return (.89+.22*body)*(.71+.43*detail+.13*grain+f*(.245*cos(69.*t)+.19*sin(104.*t+.46*a.y))
     +g*(.17*sin(157.*t+1.4*detail)+.10*sin(227.*t)));
}

// Convolve narrow annuli with the radial footprint of a chord sample.
// Preserve the area of each peak even at grazing incidence.
float annulus(float delta,float width,float footprint){
 float sigma=sqrt(width*width+footprint*footprint/6.);
 return bell(delta/sigma)*width/sigma;
}

// Integrate emission through a finite slab. In the frame of the line of
// nodes each ray has constant x and intersects y = v slope(i) + h cos(i).
// v is signed depth in the disk, h is the height above its mid-plane.
// Both an edge-on chord and a polar view sample the very same material.
float disk(vec2 p,float d,float side,float px){
 float x=abs(p.x),vmax=sqrt(max(0.,24.40-x*x));
 float h=(.049+.144*smoothstep(1.05,2.05,x))*(1.-.47*smoothstep(2.4,4.7,x));
 float blur=sqrt(sq(h*side)+sq(.51*px));
 float orient=d<0.?-1.:1.;
 float lo=max(0.,(p.y*orient-5.2*blur)/max(.00001,abs(d)));
 float hi=min( vmax,(p.y*orient+5.2*blur)/max(.00001,abs(d)));
 if(hi<=lo||abs(p.y)>abs(d)*vmax+5.2*blur)return 0.;
 float flux=0.;
 mat2 spin=turn(phase-.58*time);
 float span=hi-lo;
 float stepV=span/12.;
 float product=1./max(1.77245*blur, .002);
 // Integrate only the foreground. All returning light comes from rayGas.
 for(int i=0;i<12;i++){
  float v=lo+(float(i)+.5)*stepV;
  vec2 hit=vec2(p.x,v);
  float R=max(length(hit),.0001);
  vec2 arm=spin*(hit/R);
  // Retain the near side only. Behind the tangent the light
  // must be traced around the shadow, never added as a flat ellipse.
  float visibility=smoothstep(.0,.54,side*v/R);
  // Radial optical depth stops the grazing chord saturating to white.
  float absorption=1./sqrt(1.+sq(side*(.53+.11*smoothstep(1.1,3.8,R)))/(.055+d*d));
  float glow=bell((p.y-d*v)/(blur*3.15));
  float band=bell((p.y-d*v)/blur)+.173*glow;
  float grain=density(vec3(arm*4.6,R*3.1));
  float orbit=density(vec3(arm*2.7,R*2.7));
  float thread=cos(R*13.+grain*1.6+arm.y)/(1.+22.*stepV*stepV);
  float ribs=.24+.60*grain+.74*orbit+.31*thread;
  ribs*=1.+.26*(grain-.5)*(orbit+.42);
  float gas=smoothstep(1.11,1.34,R)*exp(-.834*max(R-1.36,0.))*(1.-smoothstep(3.82,4.94,R));
  float spot=pow(max(0.,arm.x),6.);
  float shape=.86+.42*spot+.12*arm.y;
  if(style==1.){
   vec2 winding=turn(3.9*log(R)+time*.18)*arm;
   shape=.45+2.25*sq(sq(winding.x));
  }else if(style==2.)shape=.94+1.6*bell((R-1.43)/.16);
  else if(style==3.)shape=(.16+.84*spot)*(.6+1.5*bell((R-1.35)/.31));
  else if(style==4.){
   float footprint=stepV*abs(v)/R;
   shape=(.15+1.42*annulus(R-1.48,.12,footprint)+1.2*annulus(R-2.21,.095,footprint)
         +1.35*annulus(R-3.1,.092,footprint)+1.55*annulus(R-3.9,.09,footprint))*(.8+1.8*spot);
  }
  float doppler=1.-.62*side*p.x/R;
  flux+=absorption*visibility*gas*shape*ribs*doppler*band*stepV;
 }
 // The fine equatorial striations share the orbit of the thick gas.
 // Integrate their contrast over the projected vertical footprint.
 float aperture=sqrt(d*d+.00036*side*side);
 vec2 plane=vec2(p.x,p.y/aperture*orient);
 float rho=max(.001,length(plane));
 vec2 uv=spin*(plane/rho);
 float pattern=density(vec3(uv*8.,18.*rho));
 float narrow=cos(62.*rho+uv.y+pattern*1.25)+.43*sin(111.*rho+uv.x);
 float contrast=(.025+.555*smoothstep(.51,1.35,x))*abs(d)/(aperture+px*17.);
 float filaments=1.+(.42*narrow+pattern-.5)*contrast*exp(-.38*sq(max(0.,rho-4.)));
 float drift=density(vec3(turn(phase-time*.55)*vec2(p.x,p.y*d),length(p)*6.)*4.8);
 return flux*product*(1.+1.37*side*side*smoothstep(1.,2.85,x))*(.68+.65*drift)*filaments;
}
// A ray intersects the disk at two polar angles separated by pi.
// Near the line of sight the volume integral resolves its optical
// thickness. The same partition is applied to the two intersections.
vec2 rayGas(vec2 dir,float b,float phi,float d,float side,float px){
 const float pi=3.14159265;
 vec2 dim=vec2(textureSize(paths,0));
 float impact=sqrt(max(0.,b-1.)/(maxImpact-1.));
 vec2 uv=vec2(impact,phi/(2.*pi));
 float inv=texture(paths,(.5+uv*(dim-1.))/dim).r;
 float radius=1./max(.12,inv);
 if(inv<.2||radius<1.05||cos(phi)>.54)return vec2(0.);
 float atLimb=1.-smoothstep(.0,.54,cos(phi));
 float escape=smoothstep(1.055,1.19,radius)*(1.-smoothstep(3.92,4.94,radius));
 vec2 arm=vec2(sin(phi)*dir.x,cos(phi)*side+sin(phi)*dir.y*d);
 arm=turn(phase)*arm/max(.0001,length(arm));
 float radial=radius-1.155;
 vec2 matter=turn(-time*pow(1.55/radius,1.5)*.64)*arm;
 float eddy=density(vec3(matter*5.,radius*5.));
 float f=log(radius/1.155)+.020*(eddy-.5);
 // Match the radial footprint to compression of the returning rays.
 float sigma=min(.14,px*(.74+.60*radius));
 float grain=strands(1.238+f*.79,arm,sigma);
 float flow=density(vec3(matter*6.,8.*f));
 float knots=density(vec3(matter*17.,36.*f+eddy));
 // Narrow emission lines have unequal spacing and energy. Integrate
 // over the pixel footprint so the finest lines merge at low zoom.
 float bands=.78*annulus(f-.069,.029,sigma)+.57*annulus(f-.177,.019,sigma)
    +1.02*annulus(f-.295,.025,sigma)+.69*annulus(f-.389,.018,sigma)
    +1.17*annulus(f-.502,.024,sigma)+.72*annulus(f-.596,.016,sigma)
    +1.01*annulus(f-.706,.023,sigma)+.82*annulus(f-.819,.019,sigma)
    +.96*annulus(f-.918,.021,sigma)+.56*annulus(f-1.024,.016,sigma)
    +.78*annulus(f-1.125,.022,sigma)+.61*annulus(f-1.233,.019,sigma);
 float doppler=1./(1.+.155*side*dir.x*b/pow(radius,1.5));
 // Bands break into brighter knots and diffuse trails in material space.
 float wisps=density(vec3(matter*3.4,28.*f+2.6*flow));
 float heat=(.15+.34*grain+.15*wisps+bands*(.45+1.1*wisps))*(.46+.76*flow+.33*knots)*pow(doppler,3.);
 heat*=1.+side*side*sq(dir.x)*(.46+.72*smoothstep(3.14,3.21,phi));
 heat*=1.76*exp(-(.555+.074*smoothstep(3.5,4.68,radius))*max(0.,radial))*escape*atLimb;
 return vec2(heat,smoothstep(.03,1.18,f));
}
void main(){
 vec2 q=(gl_FragCoord.xy/size-.5)*field;
 float r=max(length(q),.0001);
 if(r>5.16){frag=vec4(0.);return;}
 vec3 bg=lens(q,r);
 vec2 p=turn(angle)*q;
 p.y=-p.y;
 vec2 dir=p/r;
 float y=p.y,px=field/size;
 float depth=-sin(inc),side=max(0.,cos(inc));
 float facing=depth/sqrt(.0019+depth*depth);
 float outside=smoothstep(1.-px*.6,1.+px*.6,r);
 // The central strand sits just ahead of the diffuse return light.
 float central=1.-smoothstep(.77,1.58,r);
 float grazing=side*side*side*side/(1.+8.*slope*slope);
 float direct=disk(p+vec2(0.,.44*slope*central*sq(grazing)),slope,side,px);

 // A ray in the second image reaches the opposite side of the same
 // rotating disk. Unroll it in the local basis before sampling the gas.
 vec2 local=turn(phase)*vec2(dir.x,-dir.y*depth-side*.65);
 local/=sqrt(.024+dot(local,local));
 vec2 rotating=turn(-time*.58)*local;
 float prograde=clamp(.99-.34*dir.x*side,.52,1.48);
 float limb=abs(r-1.);
 float photon=(.42*bell(limb/max(.012,px*.58))+.165*exp(-limb*5.8))*(.92-.33*dir.x*side);
 float d=slope;
 float c=sqrt(max(0.,side*side+(sin(inc)-d)*(sin(inc)+d)));
 const float pi=3.14159265;
 float delta=atan(abs(d)/max(.000001,c*abs(dir.y)));
 float phi=d*dir.y>0.?delta:pi-delta;
 vec2 gas=rayGas(dir,r,phi,d,c,px);
 vec2 other=rayGas(dir,r,phi+pi,d,c,px);
 // Block the returning image where there is opaque foreground gas.
 // The sub-pixel image just above the critical curve is demagnified.
 other.x*=exp(-2.2*gas.x)*(.22+.78*side*side)*(1.-.84*smoothstep(.35,1.37,phi));
 gas.y=(gas.x*gas.y+other.x*other.y)/max(.0001,gas.x+other.x);
 gas.x+=other.x;
 float ribs=strands(r,local,px);
 float heat=0.,tone=0.;
 float inner=bell((r-1.25)/.54);
 float transmission=exp(-1.45*direct);
 float lensed=gas.x*outside*transmission;
 photon*=transmission;
 // Two soft paths on either side of the projected near chord. Their
 // centres travel with the material and clear the shadow at high pitch.
 float chord=y-slope*(1.-.38*grazing)*sqrt(max(.01,5.75-p.x*p.x));
 float bounce=.51*bell((chord+.12*facing)/.227)+.32*bell((chord-.20*facing)/.209);
 // Grazing light wraps around the near limb of the shadow. Leave the
 // unobstructed interior dark, especially when looking down the axis.
 float arc=bell((limb-.042)/.048)*bell(chord/.60);
 float flare=density(vec3(turn(phase-time*.58)*vec2(p.x,1.43)*2.65,2.1*chord));
 float rimLight=bell((chord-(.115-.068*sq(p.x))*facing)/.055);
 bounce+=.25*arc+(.089+.14*flare)*rimLight;
 bounce*=.92+.16*flare;
 float hot=bell((p.x+1.28)/.66)*bell(chord/.49);
 float glancing=side*side*(bounce*central*(1.-.52*side*p.x)+.78*hot);
 direct*=1.-central*.45*grazing;

 if(style==0.){
  heat=photon+lensed+direct+.038*inner*outside+glancing;
  tone=mix(smoothstep(1.55,4.1,r)*.91,gas.y*.92,lensed/(.001+lensed+direct));
 }else if(style==1.){
  vec2 spiral=turn(4.4*log(r)+time*.18)*rotating;
  float vortex=noise(spiral*3.7+vec2(8.*r,1.));
  float arms=pow(abs(spiral.x),3.)*(.25+1.74*vortex);
  heat=photon+.78*direct+outside*(.57*lensed+prograde*(.68+arms*2.)*ribs*
       smoothstep(1.,1.16,r)*exp(-1.42*(r-1.14)));
  tone=smoothstep(1.12,2.93,r);
 }else if(style==2.){
  float poles=bell(p.x/.29)*exp(-limb*3.8)*side;
  heat=photon+.83*direct+outside*(1.9*poles+1.53*bell((r-1.14)/.11)*ribs+.56*lensed);
  tone=smoothstep(1.2,2.58,r);
 }else if(style==3.){
  vec2 sun=turn(-.39)*rotating;
  float corona=noise(sun*34.+vec2(time*.23,limb*1.7));
  float bead=bell((sun.y+.04)/.135)*max(0.,-sun.x);
  float crescent=pow(.5-.5*sun.x,3.);
  heat=photon+.48*direct+outside*((.24+2.9*crescent)*exp(-limb*5.7)*(.48+.69*ribs)
      +(.09+.65*crescent)*sq(corona)*exp(-limb*1.65))+2.3*bead*bell(limb/.22);
  tone=smoothstep(1.05,1.74,r);
 }else{
  float glint=pow(abs(rotating.x),9.);
  float rings=1.84*annulus(r-1.23,.032,px)+.51*annulus(r-1.342,.015,px)
     +.77*annulus(r-1.51,.021,px)+.36*annulus(r-1.675,.014,px)
     +.48*annulus(r-1.87,.018,px)+.25*annulus(r-2.064,.015,px);
  heat=1.35*photon+.86*direct+outside*((.52+glint)*rings*ribs+.32*lensed);
  tone=smoothstep(1.16,2.41,r);
 }
 if(style!=0.)heat+=glancing*(style==3.?.065:style==4.?.18:.36);
 float grit=density(toMatter*vec3(q.x,-q.y,.33)*29.);
 heat*=1.+(.26+.18*min(1.,power)*smoothstep(1.45,2.55,r))*(grit-.5)*smoothstep(.85,1.3,r);
 vec3 pigment=mix(tint,outerTint,tone);
 // Lift midtones without clipping the hot inner stream to solid white.
 float exposure=1.76+.39*(1.-smoothstep(3.55,4.6,r))/(1.+.65*max(heat,0.));
 vec3 light=1.-exp(-exposure*max(heat,0.)*pigment);
 float mask=1.-smoothstep(4.98,5.16,r);
 frag=vec4((light+(1.-light)*bg*outside)*mask,mask);
}`;
