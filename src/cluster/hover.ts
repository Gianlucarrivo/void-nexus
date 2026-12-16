const ease=(t:number)=>{
 const u=Math.min(1,Math.max(0,t));
 return u*u*(3-2*u);
};

// Keys identify clusters, not individual labels. Moving from a title to a
// member of the same group must not restart the light or the expansion.
export function hoverLights(){
 const transitions=new Map<string,{from:number,target:number,time:number}>();
 return (id:string,before:number,target:number,dt:number,instant:boolean)=>{
  if(instant||before===target){transitions.delete(id);return target}
  let state=transitions.get(id);
  if(!state||state.target!==target){
   state={from:before,target,time:0};
   transitions.set(id,state);
  }
  state.time+=dt;
  const {from,time}=state;
  // The neighbouring stars fade first. On a direct switch, lift the new
  // group out of shadow during that interval, then bring up its rays.
  const entering=target>1;
  const duration=entering?.74:target<1?.29:.38;
  if(time>=duration){transitions.delete(id);return target}
  if(entering&&from<=1){
   // Overlap recovery and bloom to avoid a visible halt at level 1.
   return from+(1-from)*ease(time/.31)+(target-1)*ease((time-.075)/.665);
  }
  return from+(target-from)*ease(time/duration);
 };
}

export function hoverSpread(strength:number){
 return .065*strength;
}

// Luminosity is a seeded, squared sample. Give system centres priority
// without turning every member of a dense group into a diffraction cross.
export function hoverBeacon(centre:boolean,luminosity:number){
 return luminosity>(centre?.16:.78);
}


// A small phase-dependent lead lets individual lights resolve in succession.
// Both endpoints are exact so a rapid reversal cannot produce a brightness pop.
export function stellarRise(t:number,phase:number){
 return t+.21*Math.sin(phase*2.7)*t*(1-t);
}

export function waveLight(from:number,entering:boolean,elapsed:number,distance:number,instant:boolean){
 if(instant)return entering?1:0;
 if(!entering)return from*(1-ease(elapsed/.32));
 const delay=.04+.67*Math.min(1,Math.max(0,distance));
 return from+(1-from)*ease((elapsed-delay)/.33);
}
