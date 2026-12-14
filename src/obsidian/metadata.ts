/** Pure metadata normalization. Never rewrites a note or infers hierarchy from folders. */
export function textValue(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

export function listValue(value: unknown): string[] {
  const values = Array.isArray(value) ? value : value == null ? [] : [value];
  return [...new Set(values.map(textValue).filter(Boolean))];
}

export function firstText(...values: unknown[]): string {
  for (const value of values) {
    const text = textValue(value);
    if (text) return text;
  }
  return '';
}

export function linkTarget(value: string): string {
  return value.trim().replace(/^!\[\[/, '[[').replace(/^\[\[/, '').replace(/\]\]$/, '')
    .split('|')[0].split('#')[0].trim();
}

export function metadataAreas(frontmatter: Record<string, unknown>): string[] {
  const raw = listValue(frontmatter.aree ?? frontmatter.areas ?? frontmatter.area ?? frontmatter.macroarea);
  return [...new Set(raw.map(area => {
    const alias = area.match(/^\[\[[^|]+\|(.+)\]\]$/);
    const value = alias ? alias[1] : linkTarget(area).split('/').pop() ?? '';
    return value.replace(/\.md$/i, '').trim();
  }).filter(Boolean))];
}

export function explicitParents(frontmatter: Record<string, unknown>): string[] {
  const result = ['parent', 'parents', 'padre', 'genitore', 'genitori'].flatMap(key => listValue(frontmatter[key]));
  const relationships = frontmatter.relazioni;
  if (relationships && typeof relationships === 'object' && !Array.isArray(relationships)) {
    for (const key of ['parent', 'parents', 'padre', 'genitore', 'genitori']) {
      result.push(...listValue((relationships as Record<string, unknown>)[key]));
    }
  }
  return [...new Set(result.map(linkTarget).filter(Boolean))];
}

export function explicitLinks(frontmatter: Record<string, unknown>): string[] {
  return [...new Set(['links', 'collegamenti', 'related', 'riferimenti']
    .flatMap(key => listValue(frontmatter[key])).map(linkTarget).filter(Boolean))];
}

export function reliableMetadataId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  if (!id || id.length > 200 || /[\s[\]<>/\\]/.test(id)) return null;
  return id;
}

/** Existing path identities win, including after a rename. Duplicate metadata IDs get private IDs. */
export function assignIdentities(
  files: { path: string; metadataId: unknown }[], saved: Record<string, string>, makeId: () => string,
): Record<string, string> {
  const result: Record<string, string> = Object.create(null) as Record<string,string>;
  const counts = new Map<string, number>();
  for (const file of files) {
    const id = reliableMetadataId(file.metadataId);
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const used = new Set<string>();
  const sorted = files.slice().sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  // Reserve stored IDs first so a newly added file cannot take an established identity.
  for (const file of sorted) {
    const previous = saved[file.path];
    if (typeof previous === 'string' && previous.length > 0 && !used.has(previous)) {
      result[file.path] = previous;
      used.add(previous);
    }
  }
  for (const file of sorted) {
    if (result[file.path]) continue;
    const metadataId = reliableMetadataId(file.metadataId);
    let id = metadataId && counts.get(metadataId) === 1 ? `meta:${metadataId}` : '';
    if (!id || used.has(id)) {
      id = makeId();
      let suffix = 1;
      const base = id;
      while (used.has(id)) id = `${base}:${suffix++}`;
    }
    result[file.path] = id;
    used.add(id);
  }
  return result;
}

export function renameIdentities(identities: Record<string, string>, oldPath: string, newPath: string): void {
  for (const path of Object.keys(identities)) {
    if (path === oldPath || path.startsWith(`${oldPath}/`)) {
      const id = identities[path];
      delete identities[path];
      identities[newPath + path.slice(oldPath.length)] = id;
    }
  }
}
