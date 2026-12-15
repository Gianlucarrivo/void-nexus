import type {System} from './orbits';

// One shared angular clock. The local basis turns with the sector, so the
// relative bearing of a note and its folder survives even a very long tour.
export const orbitalRate=.085;
export function systemPose(s:System,azimuth:number,spread:number){
 const a=azimuth+s.angle*(1+.34*(spread-1));
 const r=.87+(s.radius-.87)*spread;
 const scale=Math.sqrt(spread),c=Math.cos(a),v=Math.sin(a);
 return {x:r*c,y:r*v,cos:scale*c,sin:scale*v};
}

// Scintillation is photometric only. The two frequencies are different
// for each star and the narrow peak never moves its click target.
export function scintillation(phase:number,lum:number,seconds:number){
 const a=Math.sin(phase+seconds*(1.9+lum*1.6));
 const b=Math.sin(phase*7.31+seconds*(3.7+phase*.47));
 const crest=Math.max(0,.61*a+.39*b);
 return .65+.19*a+.105*b+.45*crest**6;
}

// Angle at t=0, radius relative to the map, rate at 40%, arc, inclination,
// line of nodes. The apparent ellipse comes from the same camera as the notes.
export const peripheralOrbits=[
 [-1.32,1.32,.084,.79,.19,1.12],[-2.15,.89,-.088,.58,-.54,1.87],
 [-.97,1.31,-.14,.91,.92,2.4],[-.66,1.66,-.109,.83,-.18,.54],
 [-.46,1.47,-.103,.66,.76,1.5],[.25,1.57,.099,.89,-1.02,.26],
 [2.28,1.25,-.157,.78,.39,2.73],[1.87,1.05,.124,.63,-.83,1.15],
 [-2.32,1.37,.118,.83,.49,.9],[1.03,1.53,-.093,.94,.96,-.57]
].map(([initial,radius,rate,arc,inc,axis])=>{
 const c=Math.cos(axis),s=Math.sin(axis),k=radius*Math.cos(inc);
 return {initial:initial-axis,rate:rate/.4,arc:Math.sign(rate)*arc,
   ux:radius*c,uy:radius*s,vx:-k*s,vy:k*c,vz:radius*Math.sin(inc)};
});
