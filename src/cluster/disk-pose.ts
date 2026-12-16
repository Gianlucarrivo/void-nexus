export type DiskPose={angle:number;inc:number;phase:number;yaw:number;pitch:number};
const banks=[.131,-.29,.43,-.23,.19];
// Follow the same Y then X rotations as the projected stars. The normal
// sets the apparent opening and axis. A radial reference in the disk plane
// keeps the material attached to the disk as the viewer moves around it.
export function diskPose(style:number,degrees:number,yaw:number,tilt:number,orbit:number):DiskPose{
 const bank=banks[style]+.009*Math.sin(orbit);
 // Positive user tilt raises the near rim (screen y increases downward).
 const inc=-degrees*Math.PI/180;
 const cb=Math.cos(bank),sb=Math.sin(bank),ci=Math.cos(inc),si=Math.sin(inc);
 const cy=Math.cos(yaw),sy=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt);
 const nx=sb*ci*cy-si*sy,nz=sb*ci*sy+si*cy;
 const ny=-cb*ci*ct-nz*st,depth=nz*ct-cb*ci*st;
 const opening=Math.hypot(nx,ny);
 const angle=Math.atan2(nx,-ny);
 const projectedX=cb*cy,projectedY=sb*ct-cb*sy*st;
 const z=cb*sy*ct+sb*st;
 const phase=Math.atan2(-z,projectedY*nx-projectedX*ny);
 return {angle,inc:Math.atan2(depth,opening),phase,yaw,pitch:tilt};
}

// Map each camera basis vector back through pitch, yaw, and the spinning
// volume. The inclined spin axis gives the near and far layers parallax.
// Column-major order is shared with the Canvas star projection.
export function lensFrame(yaw:number,pitch:number,time:number){
 const cy=Math.cos(yaw),sy=Math.sin(yaw),ct=Math.cos(pitch),st=Math.sin(pitch);
 const c=Math.cos(.116*time),s=Math.sin(.116*time),h=Math.cos(.54),k=Math.sin(.54);
 const m=new Float32Array(9);
 for(let i=0;i<3;i++){
  const x=Number(i===0),y=Number(i===1),z=Number(i===2);
  const a=ct*y+st*z,b=ct*z-st*y;
  const u=cy*x+sy*b,v=cy*b-sy*x,w=h*a+k*v;
  m[i*3]=c*u+s*w;m[i*3+1]=c*w-s*u;m[i*3+2]=h*v-k*a;
 }
 return m;
}

// Foreshortening of the primary image close to the equatorial plane.
// Keep the camera and disk normal in physical angles. The same signed
// projection applies to every radius and every camera orientation.
export function projectedSlope(inc:number){
 const d=Math.sin(inc);
 return d*(1-.706*(1-d*d)*Math.exp(-5.4*d*d));
}
