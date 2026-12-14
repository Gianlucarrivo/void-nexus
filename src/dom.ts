/** Obsidian supplies createEl in workspace windows. Standalone previews and
 * the isolated Cluster document need elements from their own DOM realm. */
export function makeElement<K extends keyof HTMLElementTagNameMap>(
  tag:K, doc:Document=window.document
):HTMLElementTagNameMap[K] {
  const view=doc.defaultView;
  if(view && typeof view.createEl==='function')return view.createEl(tag);
  return doc.createElement(tag);
}

export function makeSvg(doc:Document=window.document):SVGSVGElement {
  const view=doc.defaultView;
  if(view && typeof view.createSvg==='function')return view.createSvg('svg');
  return doc.createElementNS('http://www.w3.org/2000/svg','svg');
}

/** Obsidian extends Node in the workspace but not in an isolated iframe. */
export function isTarget<T extends Node>(target:EventTarget|null,kind:new()=>T):target is T {
  if(!target)return false;
  if('instanceOf' in target && typeof target.instanceOf==='function'){
    const node=target as Node;
    return node.instanceOf(kind);
  }
  return target instanceof kind;
}
