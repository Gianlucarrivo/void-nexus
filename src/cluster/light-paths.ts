// Schwarzschild null geodesics in the plane of a light ray. Distances
// are in critical impact parameters (3 sqrt(3) GM/c²). For u=1/r,
// u'' + u = u²/sqrt(3), with a parallel beam arriving from infinity.
// Integrate once per context, not once per pixel per animation frame.
// The angular interval includes both crossings of the disk plane.
export const impactSteps=640, angleSteps=320, maxImpact=5.2;
export function lightPaths(){
 const table=new Float32Array(impactSteps*angleSteps);
 const h=2*Math.PI/(angleSteps-1),k=1/Math.sqrt(3);
 for(let i=0;i<impactSteps;i++){
  const b=1+(maxImpact-1)*(i/(impactSteps-1))**2;
  let u=0,v=1/b;
  for(let j=1;j<angleSteps;j++){
   // Velocity Verlet, terminated when a scattered ray leaves the scene.
   v+=h*.5*u*(k*u-1);
   u+=h*v;
   if(u<=0)break;
   v+=h*.5*u*(k*u-1);
   table[i+j*impactSteps]=u;
  }
 }
 return table;
}
