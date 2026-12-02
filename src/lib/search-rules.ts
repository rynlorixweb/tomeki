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