/** Obsidian creates detached elements in the workspace. Import them into
 * the isolated pane so constructors, focus and events belong to its window.
 * Offline builds inject the browser implementations from src/demo. */
function inDocument<T extends Node>(node:T,doc:Document):T{
  return node.ownerDocument===doc ? node : doc.importNode(node,false);
}

export function makeElement<K extends keyof HTMLElementTagNameMap>(
  tag:K, doc:Document=window.document
):HTMLElementTagNameMap[K] {
  return inDocument(createEl(tag),doc);
}

export function makeSvg<K extends keyof SVGElementTagNameMap>(
  tag:K, doc:Document=window.document
):SVGElementTagNameMap[K] {
  return inDocument(createSvg(tag),doc);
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
