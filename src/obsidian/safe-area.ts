/** In a srcdoc frame env(safe-area-inset-*) may be zero. Intersect the
 * outer safe viewport with the actual pane to avoid charging the inset twice. */
export function watchSafeArea(frame:HTMLIFrameElement){
 const doc=frame.ownerDocument,win=doc.defaultView!;
 const root=frame.contentDocument!.documentElement;
 const probe=doc.createElement('div');
 probe.style.cssText='position:fixed;inset:0;visibility:hidden;pointer-events:none;box-sizing:border-box;';
 const sides=['top','right','bottom','left'] as const;
 for(const side of sides)probe.style.setProperty('padding-'+side,
   'max(env(safe-area-inset-'+side+',0px),var(--safe-area-inset-'+side+',0px))');
 doc.body.append(probe);
 function sync(){
  const rect=frame.getBoundingClientRect(),style=win.getComputedStyle(probe);
  const gap=[rect.top,win.innerWidth-rect.right,win.innerHeight-rect.bottom,rect.left];
  sides.forEach((side,i)=>{
    const inset=parseFloat(style.getPropertyValue('padding-'+side))||0;
    root.style.setProperty('--safe-'+side,Math.max(0,inset-Math.max(0,gap[i]))+'px');
  });
 }
 const observer=new win.ResizeObserver(sync);observer.observe(frame);observer.observe(probe);
 win.addEventListener('resize',sync);win.visualViewport?.addEventListener('resize',sync);sync();
 return ()=>{observer.disconnect();probe.remove();win.removeEventListener('resize',sync);win.visualViewport?.removeEventListener('resize',sync)};
}
