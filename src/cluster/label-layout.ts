export type LabelPose={dx:number,dy:number,west:boolean,alpha:number,blocked:number};
type Bounds={left:number,right:number,top:number,bottom:number,mobile:boolean,hx:number,hy:number,radius:number};
const limit=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));

/** Keep offsets relative to the projected star, so drag and orbit have no camera lag. */
export function labelPose(x:number,y:number,w:number,h:number,b:Bounds,occupied:number[][],
                          prev:LabelPose|undefined,dt:number,instant:boolean):LabelPose{
 const gap=b.mobile?14:8;
 const west=prev?.west??(x<(b.left+b.right)/2);
 const natural=-h/2-5;
 let dx=prev?.dx??(west?-w-gap:gap),dy=prev?.dy??natural;
 let best=Infinity;
 const inside=x>=b.left-18&&x<=b.right+18&&y>=b.top-16&&y<=b.bottom+10;
 if(inside&&b.right-b.left>=w&&b.bottom-b.top>=h){
  // Keep the initial side through centre crossings. Slide vertically around
  // nearby captions and the horizon, using the previous route to break ties.
  const scan=(left:number,penalty:number)=>{
   const l=limit(left,b.left,b.right-w),r=l+w;
   const min=Math.max(b.top,y+natural-Math.max(74,h*3.5)),max=Math.min(b.bottom-h,y+natural+Math.max(74,h*3.5));
   if(min>max)return;
   const target=limit(y+natural,min,max);
   let above=target,below=target;
   const dist=b.hx-limit(b.hx,l,r);
   const chord=Math.sqrt(Math.max(0,b.radius*b.radius-dist*dist));
   const near=x>l-gap+1&&x<r+gap-1;
   // Walk out of intersecting forbidden intervals in both directions.
   for(let i=0;i<occupied.length+3;i++){
    const a=above,z=below;
    const skip=(top:number,bottom:number)=>{
     if(above>top-h&&above<bottom)above=top-h;
     if(below>top-h&&below<bottom)below=bottom;
    };
    if(chord)skip(b.hy-chord-2,b.hy+chord+2);
    if(near)skip(y-gap,y+gap);
    for(const [u,t,v,k] of occupied)if(l<v+22&&r>u-22)skip(t-6,k+6);
    if(a===above&&z===below||above<min&&below>max)break;
   }
   for(const top of [above,below]){
    if(top<min||top>max)continue;
    const score=Math.abs(top-y-natural)+penalty+(prev?.alpha?Math.hypot(l-x-prev.dx,top-y-prev.dy)*.94:0);
    if(score<best){best=score;dx=l-x;dy=top-y}
   }
  };
  scan(x+(west?-w-gap:gap),0);
  if(best===Infinity)scan(x+(west?gap:-w-gap),h+gap);
  if(best===Infinity)scan(x-w/2,h*1.5);
 }
 const placed=best!==Infinity;
 if(!prev||instant)return {dx,dy,west,alpha:placed?1:0,blocked:0};
 const blocked=placed?0:prev.blocked+dt;
 // A transient occlusion should not blink. Only fully invisible labels may
 // re-anchor immediately. Bound corrections even after a slow frame.
 const alpha=limit(prev.alpha+(placed?dt*5:blocked>.12?-dt*5:0),0,1);
 if(prev.alpha&&placed){
  const distance=Math.hypot(dx-prev.dx,dy-prev.dy);
  if(distance>.05){
   const f=Math.min(1-Math.exp(-dt*19),8/distance);
   dx=prev.dx+(dx-prev.dx)*f;
   dy=prev.dy+(dy-prev.dy)*f;
   // If the shortest path would cut through another caption, slide along
   // the nearest edge while the anchor moves past it.
   for(const [l,t,r,k] of occupied){
    const left=x+dx,top=y+dy;
    const pad=b.mobile?3:16;
    if(left>r+pad||left+w<l-pad||top>k+3||top+h<t-3)continue;
    const sx=left+w/2<(l+r)/2?l-pad-left-w:r+pad-left;
    const sy=top+h/2<(t+k)/2?t-3-top-h:k+3-top;
    // Spend the motion budget on clearance first, then on tracking.
    if(Math.abs(sx)-pad+3<Math.abs(sy)&&left+sx>=b.left&&left+w+sx<=b.right){
     const u=limit(dx+sx-prev.dx,-8,8),v=Math.sqrt(64-u*u);
     dx=prev.dx+u;dy=prev.dy+limit(dy-prev.dy,-v,v);
    }else if(top+sy>=b.top&&top+h+sy<=b.bottom){
     const v=limit(dy+sy-prev.dy,-8,8),u=Math.sqrt(64-v*v);
     dy=prev.dy+v;dx=prev.dx+limit(dx-prev.dx,-u,u);
    }
   }
  }
 }
 return {dx,dy,west,alpha,blocked};
}
