import { safeUrl, type Source, type Title } from './library-types';

function normalize(value: string) {
 return value.normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

export function searchableSources(sources: Source[], showMature: boolean) {
 return sources.filter(source => source.enabled && (showMature || !source.adult) && !!safeUrl(source.url));
}

export function searchLibrary(titles: Title[], sources: Source[], showMature: boolean, query: string) {
 const words = normalize(query).split(' ').filter(Boolean);
 const visible = titles.filter(title => showMature || (!title.mature && !sources.find(source => source.id === title.siteId)?.adult));
 if (!words.length) return [...visible].sort((a,b) => (b.lastReadAt ?? b.updatedAt) - (a.lastReadAt ?? a.updatedAt));
 return visible.filter(title => {
  const text = normalize([title.name, ...title.altNames, title.author ?? ''].join(' '));
  return words.every(word => text.includes(word));
 }).sort((a,b) => Number(normalize(b.name).startsWith(normalize(query))) - Number(normalize(a.name).startsWith(normalize(query))) || a.name.localeCompare(b.name));
}

// Unknown/custom websites use a site-scoped search instead of guessing their search API.
export function sourceSearch(source: Source, query: string): { url: string; externalSearch: boolean } | undefined {
 const base = safeUrl(source.url);
 const term = query.trim();
 if (!base || !term) return undefined;
 const host = new URL(base).hostname.replace(/^www\./, '');
 if (host === 'mangafire.to') {
  const url = new URL('/filter', base);
  url.searchParams.set('keyword', term);
  return {url: url.href, externalSearch: false};
 }
 if (host === 'nhentai.net') {
  const url = new URL('/search/', base);
  url.searchParams.set('q', term);
  return {url: url.href, externalSearch: false};
 }
 const url = new URL('https://www.google.com/search');
 url.searchParams.set('q', `site:${host} ${term}`);
 return {url: url.href, externalSearch: true};
}

/** Order used for source shortcuts (Home strip, search suggestions); unknown sources go last. */
export const shortcutOrder = ['mangafire','asura','hivetoons','thunder','drake','toongod','toonily2','nhentai','rolia','stonescape'];
function hostOf(url: string) { const safe = safeUrl(url); return safe ? new URL(safe).hostname.replace(/^www\./, '') : ''; }

export interface WebsiteSuggestion { id: string; source: Source; url: string; host: string; kind: 'open' | 'search'; externalSearch: boolean }
/**
 * Websites offered under the search bar. With nothing typed: every enabled site, to open.
 * With text: sites whose name or address matches (to open) first, then "search this text on <site>" for each site.
 */
export function websiteSuggestions(sources: Source[], showMature: boolean, query: string): WebsiteSuggestion[] {
 const term = normalize(query);
 const shown = searchableSources(sources, showMature).sort((a, b) => {
  const ai = shortcutOrder.indexOf(a.id), bi = shortcutOrder.indexOf(b.id);
  return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
 });
 const open = (source: Source): WebsiteSuggestion => ({ id: `open:${source.id}`, source, url: safeUrl(source.url) as string, host: hostOf(source.url), kind: 'open', externalSearch: false });
 if (!term) return shown.map(open);
 const matches = shown.filter(s => normalize(s.name).includes(term) || hostOf(s.url).includes(term)).map(open);
 const searches = shown.flatMap((source): WebsiteSuggestion[] => {
  const found = sourceSearch(source, query);
  return found ? [{ id: `search:${source.id}`, source, url: found.url, host: hostOf(source.url), kind: 'search', externalSearch: found.externalSearch }] : [];
 });
 return [...matches, ...searches];
}

export function sourceDomain(source: Source, all: Source[]) {
  if (!all.some(s => s.id !== source.id && s.name.trim().toLowerCase() === source.name.trim().toLowerCase())) return;
  try { return new URL(source.url).host; } catch { return; }
}
