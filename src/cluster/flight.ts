/** A fresh continuous path per flight. Integrating a smooth velocity curve
 * avoids a stop between segments and keeps the motion independent of FPS. */
export function flightPath(random:()=>number=Math.random){
 let direction=random()<.5?-1:1;
 const speed=()=>direction*(.036+.038*random());
 const target=(previous:number)=>{
  if(random()<.18)direction*=-1;
  const scale=1+(random()-.5)*.09;
  return {speed:speed(),tilt:(random()-.5)*.28,
   scale:Math.abs(scale-previous)<.012?previous+(previous>1?-.016:.016):scale};
 };
 let start=0,angle=0,duration=11+random()*12;
 let from={speed:speed(),tilt:0,scale:1},to=target(1);
 return (clock:number)=>{
  while(clock>=start+duration){
   angle+=duration*(from.speed+to.speed)*.5;
   start+=duration;from=to;to=target(from.scale);duration=11+random()*12;
  }
  const u=Math.max(0,(clock-start)/duration),ease=u*u*(3-2*u);
  return {
   yaw:angle+duration*(from.speed*u+(to.speed-from.speed)*u*u*u*(1-.5*u)),
   tilt:from.tilt+(to.tilt-from.tilt)*ease,
   scale:from.scale+(to.scale-from.scale)*ease
  };
 };
}
export const mayFly=(minutes:number,idleMs:number,blocked:boolean)=>minutes>0&&!blocked&&idleMs>=minutes*60000;
