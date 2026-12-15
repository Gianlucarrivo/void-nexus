export type LabelPose={dx:number,dy:number,west:boolean,alpha:number,blocked:number};
type Bounds={left:number,right:number,top:number,bottom:number,mobile:boolean,hx:number,hy:number,radius:number};
const limit=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));

/** Keep the same anchor across collisions, including when a label fades out.
 * Only the edge of the usable viewport may constrain a title. */
export function labelPose(x:number,y:number,w:number,h:number,b:Bounds,occupied:number[][],
                          prev:LabelPose|undefined,dt:number,instant:boolean,centered=false):LabelPose{
 const gap=b.mobile?14:8;
 const west=prev?.west??(x<(b.left+b.right)/2);
 const naturalX=centered?-w/2:west?-w-gap:gap;
 const naturalY=-h/2-(centered?0:5);
 const l=limit(x+naturalX,b.left,b.right-w),t=limit(y+naturalY,b.top,b.bottom-h);
 const r=l+w,k=t+h;
 const dx=l-x,dy=t-y;
 const inside=x>=b.left-10&&x<=b.right+10&&y>=b.top-10&&y<=b.bottom+10
    &&w<=b.right-b.left&&h<=b.bottom-b.top;
 // A slightly wider release margin prevents flicker around a tangency.
 const pad=prev&&prev.blocked>0?5:1;
 const blockedByCore=Math.hypot(b.hx-limit(b.hx,l,r),b.hy-limit(b.hy,t,k))<b.radius+pad;
 const placed=inside&&!blockedByCore&&!occupied.some(([u,v,z,q])=>l<z+pad&&r>u-pad&&t<q+pad&&k>v-pad);
 if(!prev||instant)return {dx,dy,west,alpha:placed?1:0,blocked:0};
 const blocked=placed?0:prev.blocked+dt;
 const alpha=limit(prev.alpha+(placed?dt*5:blocked>.12?-dt*5:0),0,1);
 return {dx,dy,west,alpha,blocked};
}

// Reserve a neighbourhood once, in orbital coordinates. Euclidean clearance
// remains invariant as the graph turns, unlike screen-space slot assignment.
export function reserveAnchor(x:number,y:number,occupied:Array<{x:number,y:number}>,clearance:number){
 const angle=Math.atan2(y,x),radius=Math.max(.78,Math.min(1.14,Math.hypot(x,y)));
 let best={x,y},cost=Infinity;
 for(let i=0;i<17;i++){
  const a=angle+Math.ceil(i*.5)*(i%2?1:-1)*.075;
  for(const delta of [0,.12,-.12,.25,-.25,.39]){
   const r=radius+delta;
   if(r<.71||r>1.34)continue;
   const u=Math.cos(a)*r,v=Math.sin(a)*r;
   let deficit=0;
   for(const p of occupied)deficit=Math.max(deficit,clearance-Math.hypot(p.x-u,p.y-v));
   const score=(deficit>0?1+deficit*5:0)+1.45*Math.abs(delta)+Math.abs(a-angle);
   if(score<cost){best={x:u,y:v};cost=score}
   if(cost===0)return best;
  }
 }
 return best;
}
