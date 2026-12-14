/** Only decorative sampling and rendering resolution depend on the quality tier. */
export const qualityProfiles=[
 {name:'Low',resolution:1,lens:320,dust:.42,particles:.54},
 {name:'Balanced',resolution:1.5,lens:640,dust:1,particles:1},
 {name:'High',resolution:2,lens:1024,dust:1.35,particles:1.32}
] as const;
export function pageWeight(bytes:number){
 if(!Number.isFinite(bytes)||bytes<=0)return 0;
 return Math.min(1,Math.log1p(bytes/2048)/Math.log(33));
}
/** Radius of the solid light, in screen CSS pixels. Glow is a separate pass. */
export function noteRadius(weight:number,zoom:number,mobile:boolean){
 const base=.83+2.35*weight**1.25;
 return Math.max(.8,Math.min(mobile?3.5:4.2,base*(mobile?.83:1)*zoom**.38));
}
