/** Saved tags are lowercase; matching also accepts spaces, hyphens and underscores. */
export function normalizeTagName(name: string): string {
  const value = name.trim().replace(/\s+/g, ' ').toLowerCase();
  // Historical default tag typo. Keep existing titles linked to the correct tag.
  return value === 'monters' ? 'monster' : value;
}

export function tagMatchKey(name: string): string {
  return normalizeTagName(name).replace(/[\s_-]+/g, '');
}

export function normalizeTagList(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const name = normalizeTagName(raw);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    result.push(name);
  }
  return result;
}

/** Match only tags already in the library; never invent tags from external metadata. */
export function matchExistingTags(incoming: readonly string[], catalog: readonly string[]): string[] {
  const available = new Map<string, string>();
  for (const raw of catalog) {
    const name = normalizeTagName(raw);
    const key = tagMatchKey(name);
    if (key && !available.has(key)) available.set(key, name);
  }
  return normalizeTagList(incoming.map(raw => available.get(tagMatchKey(raw)) ?? ''));
}
