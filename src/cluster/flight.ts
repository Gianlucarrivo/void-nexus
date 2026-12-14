/** A continuous orbit around the optical axis. Slow zoom in logarithmic
 * space gives equal weight to approaching and pulling back. */
export function leg(t:number){
 const cycle=2*Math.PI*t/39;
 const reach=.84+.16*Math.cos(Math.PI*t/39);
 return {
  scale:Math.exp((1-Math.cos(cycle))*.54*reach),
  yaw:.015*t+.048*Math.sin(t*.14),
  tilt:.126*Math.sin(t*.13)+.028*Math.sin(t*.23)
 };
}
export const mayFly=(minutes:number,idleMs:number,blocked:boolean)=>minutes>0&&!blocked&&idleMs>=minutes*60000;
