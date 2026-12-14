import {makeSvg} from './dom';
/** Local line icons. Paths are static artwork, never taken from note content. */
type Part=[keyof SVGElementTagNameMap,Record<string,string>,Part[]?];
export function drawParts(svg:SVGElement,parts:Part[]){
 for(const [tag,attrs,children] of parts){
  const node=makeSvg(tag,svg.ownerDocument);
  for(const [name,value] of Object.entries(attrs))node.setAttribute(name,value);
  if(children)drawParts(node,children);
  svg.append(node);
 }
}
const paths:Record<string,Part[]> = {
 brand:[["path",{"d":"M5 13.2A7.6 7.6 0 0 1 17.4 6.4M19.2 10.1A7.6 7.6 0 0 1 7 17.9"}],["path",{"d":"M4.6 11C-6 22 17.9 12.7 21.6 7.1Q23.7 4 18 5.2"}],["path",{"fill":"currentColor","stroke":"none","d":"m12 6 .9 3.2L16 10l-3.1.9L12 14l-.9-3.1L8 10l3.1-.8Z"}]],
 home:[["path",{"d":"M4.1 12a7.9 7.9 0 0 1 13.3-5.8M20 12A8 8 0 0 1 6.6 18"}],["ellipse",{"cx":"12","cy":"12","rx":"11.4","ry":"3.1","transform":"rotate(-27 12 12)"}],["circle",{"cx":"12","cy":"12","r":"1.6","fill":"currentColor"}]],
 zen:[["path",{"d":"M19.9 15.1A8.8 8.8 0 0 1 8.9 4.1a9 9 0 1 0 11 11Z"}],["path",{"d":"m16 2 .9 3.9L21 7l-4.1 1L16 12l-1.1-4-4-1 4-1.1Z","fill":"currentColor","stroke":"none"}]],
 help:[["circle",{"cx":"12","cy":"12","r":"9.3"}],["path",{"d":"m16.7 7.3-2.9 6.5-6.5 2.9 2.9-6.5Z"}],["path",{"d":"m10.2 10.2 3.6 3.6M12 2.7v1.9M12 19.4v1.9"}]],
 settings:[["path",{"d":"M3 6h4m4 0h10M3 12h10m4 0h4M3 18h3m4 0h11"}],["circle",{"cx":"9","cy":"6","r":"2"}],["circle",{"cx":"15","cy":"12","r":"2"}],["circle",{"cx":"8","cy":"18","r":"2"}]],
 orbit:[["ellipse",{"cx":"12","cy":"12","rx":"11","ry":"5.6","transform":"rotate(-34 12 12)"}],["circle",{"cx":"12","cy":"12","r":"1.6","fill":"currentColor"}],["circle",{"cx":"18","cy":"5.1","r":"1.65","fill":"currentColor"}]],
 network:[["path",{"d":"m8 10.6 7.9-4.3M8 13.4l7.9 4.3"}],["circle",{"cx":"5.4","cy":"12","r":"2.8"}],["circle",{"cx":"18.2","cy":"5","r":"2.6"}],["circle",{"cx":"18.2","cy":"19","r":"2.6"}]],
 search:[["circle",{"cx":"10.25","cy":"10.25","r":"7.1"}],["path",{"d":"m15.4 15.4 5.4 5.4"}]],
 folder:[["path",{"d":"M2.5 8.5v-3Q2.5 4 4 4h5l2.5 2.7H20q1.5 0 1.5 1.5v9.9q0 1.9-2 1.9h-15q-2 0-2-2Z"}],["path",{"d":"M2.5 10h19"}]],
 planet:[["path",{"d":"M13.7 2.8H6.5q-2 0-2 2v14.4q0 2 2 2h11q2 0 2-2V8.6ZM13.5 3v6h6M8 13h8M8 16.8h5"}]],
 attachment:[["path",{"d":"m19.6 12.4-7.5 7.4a6 6 0 0 1-8.5-8.5l8-8a4.2 4.2 0 0 1 6 6l-8 7.9a2.3 2.3 0 0 1-3.2-3.3l7.1-7.1"}]],
 book:[["path",{"d":"M12 6C9 3.7 5 3.8 2.5 4.4v14C6 17.5 9 18 12 20c3-2 6-2.5 9.5-1.6v-14C18 3.5 15 4 12 6Zm0 0v14"}]],
 back:[["path",{"d":"M20 12H4m7-7-7 7 7 7"}]],arrow:[["path",{"d":"M4 12h16m-7-7 7 7-7 7"}]],
 close:[["path",{"d":"M5.5 5.5 18.5 18.5M18.5 5.5l-13 13"}]],
 filter:[["path",{"d":"M3 4.5h18l-7 8v6L10 21v-8.5Z"}]],
 list:[["path",{"d":"M8.5 5.5H21M8.5 12H21M8.5 18.5H21"}],["path",{"d":"M3 5.5h.5M3 12h.5M3 18.5h.5","stroke-width":"2.8"}]],
 plus:[["path",{"d":"M12 4v16M4 12h16"}]],minus:[["path",{"d":"M4 12h16"}]],
 pause:[["path",{"stroke-width":"3.6","stroke-linecap":"butt","d":"M8 4.6v14.8M16 4.6v14.8"}]],
 play:[["path",{"d":"m6.8 4.2 12.5 7.8-12.5 7.8Z","fill":"currentColor"}]],
 focus:[["path",{"d":"M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5"}],["circle",{"cx":"12","cy":"12","r":"3.2"}]],
 expand:[["path",{"d":"M9 3h12v12M21 3l-7.5 7.5M3 12v9h9m-9 0 7.5-7.5"}]],
 shrink:[["path",{"d":"M14 3v7h7m-7 0 7-7M3 14h7v7m0-7-7 7"}]],
 open:[["path",{"d":"M14 3h7v7m0-7L10 14M10 4H4v16h16v-6"}]],
 chevron:[["path",{"d":"m9 5.5 6.5 6.5-6.5 6.5"}]],chevrondown:[["path",{"d":"m5 9 7 7 7-7"}]],
 more:[["path",{"d":"M5 12h.01M12 12h.01M19 12h.01","stroke-width":"3.3"}]],
 sun:[["circle",{"cx":"12","cy":"12","r":"4"}],["path",{"d":"M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.4 17.6 5 19"}]],
 satellite:[["circle",{"cx":"12","cy":"12","r":"4"}]],
 link:[["path",{"d":"M9.3 14.7l5.4-5.4M8 10l-3.6 3.6a4.3 4.3 0 1 0 6 6L14 16m-4-8 3.6-3.6a4.3 4.3 0 1 1 6 6L16 14"}]],
 check:[["path",{"d":"m4.5 12 5 5 10-10"}]],
 download:[["path",{"d":"M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"}]],
 upload:[["path",{"d":"M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4"}]],
 refresh:[["path",{"d":"M20 9a8.5 8.5 0 0 0-15-2M4 15a8.5 8.5 0 0 0 15 2M20 4v5h-5M4 20v-5h5"}]],
 info:[["circle",{"cx":"12","cy":"12","r":"9"}],["path",{"d":"M10 11h2v6m-2 0h4M12 7h.01"}]],
 motion:[["path",{"d":"M2 8h6M2 16h6"}],["circle",{"cx":"15","cy":"12","r":"7"}]],
 reset:[["path",{"d":"M4 10a8.5 8.5 0 1 1 0 5M4 4v6h6"}]],
 eyeoff:[["path",{"d":"M3 3l18 18M10 5.2c.65-.13 1.3-.2 2-.2 6 0 10 7 10 7s-1.1 2-3.1 3.8M6.5 6.5C3.6 8.6 2 12 2 12s4 7 10 7a10 10 0 0 0 5.5-1.5M10 10a3 3 0 0 0 4 4"}]],
 eye:[["path",{"d":"M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"}],["circle",{"cx":"12","cy":"12","r":"3"}]],
};
export function icon(name:string):SVGSVGElement {
 const svg=makeSvg('svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');
 svg.setAttribute('stroke-width','1.65');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
 svg.setAttribute('aria-hidden','true');svg.dataset.icon=name;drawParts(svg,paths[name]??paths.info);return svg;
}

/** Geometric lettering, drawn on an eleven-unit cap height. */
export function wordmark():SVGSVGElement {
 const svg=icon('brand');svg.setAttribute('viewBox','0 0 123 14');svg.setAttribute('class','vn-wordmark');
 svg.setAttribute('stroke-linejoin','miter');svg.setAttribute('stroke-linecap','square');
 svg.replaceChildren();drawParts(svg,[["g",{"stroke-width":"2.15"},[["path",{"d":"M1.5 2 6 12h1L11.5 2M31.5 2v10M38 2v10h4.5a5 5 0 0 0 0-10Z"}],["circle",{"cx":"21.5","cy":"7","r":"5.25"}]]],["g",{"stroke-width":"1.35","opacity":".8"},[["path",{"d":"M58 12V2l9 10V2M81 2h-8v10h8m-8-5h6M86 2l9 10M95 2l-9 10M100 2v6a4.5 4.5 0 0 0 9 0V2M122 2h-6a2.5 2.5 0 0 0 0 5h4a2.5 2.5 0 0 1 0 5h-6"}]]]]);
 return svg;
}
