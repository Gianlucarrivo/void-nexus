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
/** Nominal radius in CSS pixels. Size is primarily driven by the note, even at high zoom. */
export function noteRadius(weight:number,zoom:number,mobile:boolean){
 const limit=mobile?1.75:2;
 const scale=Math.min(1,.93*zoom**.16);
 return .8+(limit-.8)*weight**1.22*scale;
}
