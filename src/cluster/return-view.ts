/** A rotation arms the timer. Other actions only postpone an armed return. */
export function returnView(){
 let armed=false,lastInput=0;
 let start:{at:number,yaw:number,tilt:number,panX:number,panY:number,zoom:number}|undefined;
 function activity(now:number){lastInput=now;start=undefined}
 return {
  arm(now:number){armed=true;activity(now)},
  cancel(){armed=false;start=undefined},
  activity,
  sample(now:number,delay:number,blocked:boolean,reduced:boolean,yaw:number,tilt:number,panX:number,panY:number,zoom:number){
   if(!armed||!delay||blocked||now-lastInput<delay*1000)return;
   start??={at:now,yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),tilt,panX,panY,zoom};
   const u=reduced?1:Math.min(1,Math.max(0,(now-start.at)/1050));
   const k=1-u*u*(3-2*u);
   const pose={yaw:k?start.yaw*k:0,tilt:k?start.tilt*k:0,panX:start.panX*k,panY:start.panY*k,zoom:1+(start.zoom-1)*k};
   if(u===1){armed=false;start=undefined}
   return pose;
  }
 };
}
