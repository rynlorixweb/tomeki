import { describe, it, expect } from 'vitest';
import { parseBackup, resolveTitles } from '@/lib/library-rules';
import { findDuplicates } from '@/lib/duplicates';
import { findDuplicate as findForLink, type LinkGuess } from '@/lib/link-import';
import { emptyTitle, specificUrl, type Title } from '@/lib/library-types';

let n = 0;
const make = (patch: Partial<Title> = {}): Title => ({ ...emptyTitle(), id: `id-${++n}`, name: `Title number ${n}`, ...patch });
const backupText = (titles: Title[]) => JSON.stringify({ app: 'tomeki', version: 1, exportedAt: 'x', titles, sources: [], settings: {}, tags: [], imgs: {} });

describe('specificUrl: only a particular page identifies a title', () => {
  it('ignores a website front page however it is written', () => {
    for (const home of ['https://site.example/', 'https://site.example', 'http://www.site.example/', 'https://SITE.example/#top', 'https://site.example/?utm_source=share', undefined, '', 'not a link', 'javascript:alert(1)'])
      expect(specificUrl(home)).toBeUndefined();
  });
  it('keeps a particular page, in one canonical form', () => {
    expect(specificUrl('https://www.site.example/series/solo-leveling/')).toBe('https://site.example/series/solo-leveling');
    expect(specificUrl('http://site.example/g/455929/?utm_medium=x#c')).toBe('https://site.example/g/455929');
    expect(specificUrl('https://site.example/?p=12')).toBe('https://site.example/?p=12');
  });
});

describe('importing a backup where many titles share their website front page', () => {
  // The Add form fills in the chosen source's front page, so a big library can have hundreds of titles on one address.
  const shared = Array.from({ length: 60 }, (_, i) => make({ url: ['https://site.example/', 'https://site.example', 'http://www.site.example/'][i % 3] }));

  it('"skip duplicates" imports every one of them', () => {
    const preview = parseBackup(backupText(shared), []);
    expect(preview.duplicates).toBe(0);
    const result = resolveTitles(preview.backup.titles, [], 'skip');
    expect(result).toMatchObject({ added: 60, skipped: 0 });
    expect(result.titles).toHaveLength(60);
  });
  it('"update existing" does not merge them into one title', () => {
    const result = resolveTitles(shared, [], 'update');
    expect(result).toMatchObject({ added: 60, updated: 0 });
    expect(new Set(result.titles.map(t => t.id)).size).toBe(60);
  });
  it('importing the same backup again adds nothing and loses nothing', () => {
    const first = resolveTitles(shared, [], 'skip');
    const again = resolveTitles(shared, first.titles, 'skip');
    expect(again).toMatchObject({ added: 0, skipped: 60 });
    expect(again.titles).toHaveLength(60);
  });
  it('still skips a title whose id is already in the library', () => {
    const existing = [make({ id: 'same-id', url: 'https://site.example/' })];
    const result = resolveTitles([make({ id: 'same-id', name: 'Renamed', url: 'https://site.example/' }), make({ url: 'https://site.example/' })], existing, 'skip');
    expect(result).toMatchObject({ added: 1, skipped: 1 });
  });
  it('still treats two titles with the same specific page as duplicates', () => {
    const a = make({ url: 'https://site.example/g/455929/' });
    const b = make({ url: 'http://www.site.example/g/455929?utm_source=x' });
    const result = resolveTitles([a, b, make({ url: 'https://site.example/g/1/' })], [], 'skip');
    expect(result).toMatchObject({ added: 2, skipped: 1 });
    expect(parseBackup(backupText([a, b]), []).duplicates).toBe(1);
  });
  it('counts a title already in your library as a duplicate by its specific page', () => {
    const library = [make({ url: 'https://site.example/series/abc' })];
    expect(parseBackup(backupText([make({ url: 'https://www.site.example/series/abc/' })]), library).duplicates).toBe(1);
    expect(parseBackup(backupText([make({ url: 'https://site.example/' })]), library).duplicates).toBe(0);
  });
});

describe('the Add page duplicate warning is not fooled by a shared front page either', () => {
  const library = [make({ name: 'Alpha', url: 'https://site.example/' }), make({ name: 'Beta', url: 'https://site.example/' }), make({ name: 'Gamma', url: 'https://site.example/series/gamma' })];
  it('does not warn just because a new title is on the same website', () => {
    expect(findDuplicates(library, { name: 'Brand New', urls: ['https://site.example/'] })).toEqual([]);
  });
  it('still warns for the same page, or a saved chapter link', () => {
    expect(findDuplicates(library, { name: 'Other', urls: ['https://www.site.example/series/gamma/'] }).map(t => t.name)).toEqual(['Gamma']);
    const withChapter = [make({ name: 'Delta', chapterLinks: [{ id: 'c', chap: 3, url: 'https://site.example/series/delta/chapter-3' }] })];
    expect(findDuplicates(withChapter, { name: 'Other', urls: ['https://site.example/series/delta/chapter-3/'] }).map(t => t.name)).toEqual(['Delta']);
  });
  it('still warns for the same name', () => {
    expect(findDuplicates(library, { name: 'alpha' }).map(t => t.name)).toEqual(['Alpha']);
  });
});

describe('pasting a link is not fooled by a shared front page', () => {
  const guess = (patch: { url?: string; name?: string | undefined }): LinkGuess => ({ host: 'site.example', kind: 'series', url: patch.url ?? 'https://site.example/', name: patch.name ?? '' });
  it('a front-page link matches nothing on its own', () => {
    expect(findForLink([make({ url: 'https://site.example/' })], guess({}))).toBeUndefined();
  });
  it('a specific page still matches by address, and any link matches by name', () => {
    const t = make({ name: 'Gamma', url: 'https://site.example/series/gamma' });
    expect(findForLink([t], guess({ url: 'https://site.example/series/gamma' }))).toBe(t);
    expect(findForLink([t], guess({ name: 'GAMMA' }))).toBe(t);
  });
});
