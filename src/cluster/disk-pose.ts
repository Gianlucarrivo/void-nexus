export type DiskPose={angle:number;inc:number;phase:number};
const banks=[.24,-.32,.52,-.25,.21];
// Follow the same Y then X rotations as the projected stars. The normal
// sets the apparent opening and axis. A radial reference in the disk plane
// keeps the material attached to the disk as the viewer moves around it.
export function diskPose(style:number,degrees:number,yaw:number,tilt:number,orbit:number):DiskPose{
 const bank=banks[style]+.075*Math.sin(orbit);
 const inc=degrees*Math.PI/180;
 const cb=Math.cos(bank),sb=Math.sin(bank),ci=Math.cos(inc),si=Math.sin(inc);
 const cy=Math.cos(yaw),sy=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt);
 const nx=sb*ci*cy-si*sy,nz=sb*ci*sy+si*cy;
 const ny=-cb*ci*ct-nz*st,depth=nz*ct-cb*ci*st;
 const opening=Math.hypot(nx,ny);
 const angle=Math.atan2(nx,-ny);
 const projectedX=cb*cy,projectedY=sb*ct-cb*sy*st;
 const z=cb*sy*ct+sb*st;
 const phase=Math.atan2(-z,projectedY*nx-projectedX*ny);
 return {angle,inc:Math.atan2(depth,opening),phase};
}
