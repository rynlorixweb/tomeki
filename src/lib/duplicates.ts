import { specificUrl, type Title } from './library-types';

/** Letters and numbers only, lower case, accents dropped, so "Solo-Leveling" matches "solo leveling". */
export function nameKey(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

export interface DuplicateQuery { name: string; altNames?: string[]; urls?: (string | undefined)[]; excludeId?: string | undefined }

const MIN_KEY = 2;

/** Titles already in the library with the same name, the same alternative title, or the same specific link (not just the same website). */
export function findDuplicates(titles: Title[], q: DuplicateQuery, limit = 3): Title[] {
  const mine = new Set([q.name, ...(q.altNames ?? [])].map(nameKey).filter(k => k.length >= MIN_KEY));
  const links = new Set((q.urls ?? []).map(u => specificUrl(u)).filter((u): u is string => !!u));
  if (!mine.size && !links.size) return [];
  const out: Title[] = [];
  for (const t of titles) {
    if (t.id === q.excludeId) continue;
    const sameName = [t.name, ...t.altNames].some(n => mine.has(nameKey(n)) && nameKey(n).length >= MIN_KEY);
    const sameLink = links.size > 0 && [t.url, ...(t.chapterLinks ?? []).map(l => l.url)].some(u => { const k = specificUrl(u); return !!k && links.has(k); });
    if (sameName || sameLink) { out.push(t); if (out.length >= limit) break; }
  }
  return out;
}
