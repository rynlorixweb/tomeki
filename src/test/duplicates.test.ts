import { describe, it, expect } from 'vitest';
import { findDuplicates, nameKey } from '@/lib/duplicates';
import { emptyTitle } from '@/lib/library-types';

const t = (name: string, extra: Partial<ReturnType<typeof emptyTitle>> = {}) => ({ ...emptyTitle(), name, ...extra });

describe('nameKey', () => {
  it('ignores case, punctuation, spacing and accents', () => {
    expect(nameKey('Solo-Leveling!')).toBe(nameKey('solo  leveling'));
    expect(nameKey('Café Noir')).toBe(nameKey('cafe noir'));
  });
  it('keeps non-Latin titles distinct', () => {
    expect(nameKey('俺だけレベルアップ')).not.toBe(nameKey('進撃の巨人'));
    expect(nameKey('俺だけレベルアップ').length).toBeGreaterThan(2);
  });
});

describe('findDuplicates', () => {
  const library = [t('Solo Leveling', { altNames: ['Only I Level Up', ''] }), t('One Piece'), t('Berserk', { url: 'https://mangafire.to/manga/berserk.abc' })];
  it('matches the title, an alternative title of an existing entry, or one typed now', () => {
    expect(findDuplicates(library, { name: 'solo-leveling' }).map(x => x.name)).toEqual(['Solo Leveling']);
    expect(findDuplicates(library, { name: 'Only I Level Up' }).map(x => x.name)).toEqual(['Solo Leveling']);
    expect(findDuplicates(library, { name: 'New Name', altNames: ['one piece'] }).map(x => x.name)).toEqual(['One Piece']);
  });
  it('matches the same link even when the name differs', () => {
    expect(findDuplicates(library, { name: 'Other', urls: ['https://www.mangafire.to/manga/berserk.abc/'] }).map(x => x.name)).toEqual(['Berserk']);
  });
  it('matches a saved chapter link', () => {
    const lib = [t('Tower of God', { chapterLinks: [{ id: 'c', chap: 5, url: 'https://x.com/tog/chapter-5', lang: 'en' }] })];
    expect(findDuplicates(lib, { name: '', urls: ['https://x.com/tog/chapter-5'] })).toHaveLength(1);
  });
  it('does not flag empty names, unrelated titles, or the title being edited', () => {
    expect(findDuplicates(library, { name: '' })).toEqual([]);
    expect(findDuplicates(library, { name: 'Vagabond' })).toEqual([]);
    expect(findDuplicates(library, { name: 'One Piece', excludeId: library[1]!.id })).toEqual([]);
  });
  it('lists at most a few matches', () => {
    const many = Array.from({ length: 6 }, () => t('Same Name'));
    expect(findDuplicates(many, { name: 'Same Name' })).toHaveLength(3);
  });
});
