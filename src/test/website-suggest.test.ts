import { describe, it, expect } from 'vitest';
import { websiteSuggestions } from '@/lib/search-rules';
import type { Source } from '@/lib/library-types';

const src = (id: string, name: string, url: string, patch: Partial<Source> = {}): Source => ({ id, name, url, category: 'c', enabled: true, adult: false, ...patch });
const sources = [
  src('custom', 'My Site', 'https://my-site.example/'),
  src('asura', 'Asura Scans', 'https://asurascans.com/'),
  src('mangafire', 'MangaFire', 'https://mangafire.to/'),
  src('nhentai', 'nhentai', 'https://nhentai.net/', { adult: true }),
  src('off', 'Switched Off', 'https://off.example/', { enabled: false }),
];

describe('website suggestions under the search bar', () => {
  it('lists every enabled website when nothing is typed, in shortcut order', () => {
    const list = websiteSuggestions(sources, false, '');
    expect(list.map(s => s.source.id)).toEqual(['mangafire', 'asura', 'custom']);
    expect(list.every(s => s.kind === 'open')).toBe(true);
    expect(list[0]).toMatchObject({ host: 'mangafire.to', url: 'https://mangafire.to/' });
  });
  it('hides mature and switched-off websites unless allowed', () => {
    expect(websiteSuggestions(sources, false, '').map(s => s.source.id)).not.toContain('nhentai');
    expect(websiteSuggestions(sources, true, '').map(s => s.source.id)).toContain('nhentai');
    expect(websiteSuggestions(sources, true, '').map(s => s.source.id)).not.toContain('off');
  });
  it('offers a search on each website once text is typed', () => {
    const list = websiteSuggestions(sources, false, 'solo leveling');
    const searches = list.filter(s => s.kind === 'search');
    expect(searches.map(s => s.source.id)).toEqual(['mangafire', 'asura', 'custom']);
    expect(new URL(searches[0]!.url).searchParams.get('keyword')).toBe('solo leveling');
    expect(searches[0]!.externalSearch).toBe(false);
    expect(searches[1]!.externalSearch).toBe(true);
    expect(new URL(searches[1]!.url).searchParams.get('q')).toBe('site:asurascans.com solo leveling');
  });
  it('puts websites whose name or address matches first, to open', () => {
    const byName = websiteSuggestions(sources, false, 'fire');
    expect(byName[0]).toMatchObject({ kind: 'open', source: { id: 'mangafire' } });
    expect(byName.slice(1).every(s => s.kind === 'search')).toBe(true);
    const byAddress = websiteSuggestions(sources, false, 'asurascans');
    expect(byAddress[0]).toMatchObject({ kind: 'open', source: { id: 'asura' } });
  });
  it('is empty when no website is turned on, and ignores unsafe addresses', () => {
    expect(websiteSuggestions([src('a', 'A', 'https://a.example/', { enabled: false })], false, '')).toEqual([]);
    expect(websiteSuggestions([src('bad', 'Bad', 'javascript:alert(1)')], false, 'x')).toEqual([]);
  });
});
