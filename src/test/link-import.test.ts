import { describe, it, expect } from 'vitest';
import { applyGuess, cleanTitleText, extractUrl, findDuplicate, matchSource, parseLink } from '@/lib/link-import';
import { emptyTitle, initialSources } from '@/lib/library-types';

const p = (url: string, hint?: string) => parseLink(url, initialSources, hint)!;

describe('extractUrl', () => {
  it('finds a link inside shared text and trims punctuation', () => {
    expect(extractUrl('Check this out: https://asurascans.com/comics/x/chapter/3).')).toBe('https://asurascans.com/comics/x/chapter/3');
  });
  it('accepts a bare domain and rejects unsafe or empty input', () => {
    expect(extractUrl('toonily.com/webtoon/abc')).toBe('https://toonily.com/webtoon/abc');
    expect(extractUrl('javascript:alert(1)')).toBeUndefined();
    expect(extractUrl('just words', '')).toBeUndefined();
  });
});

describe('matchSource', () => {
  it('matches by domain, ignoring www and subdomains', () => {
    expect(matchSource('www.toongod.org', initialSources)?.id).toBe('toongod');
    expect(matchSource('m.mangafire.to', initialSources)?.id).toBe('mangafire');
  });
  it('still finds a source after its domain changes', () => {
    expect(matchSource('asuracomic.net', initialSources)?.id).toBe('asura');
    expect(matchSource('example.org', initialSources)).toBeUndefined();
  });
});

describe('parseLink', () => {
  it('reads an Asura chapter link with a hash in the slug', () => {
    const g = p('https://asurascans.com/comics/solo-leveling-3f1a2b9c/chapter/45');
    expect(g).toMatchObject({ siteId: 'asura', name: 'Solo Leveling', chap: 45, kind: 'chapter' });
  });
  it('reads a MangaFire chapter link with a site id and language segment', () => {
    expect(p('https://mangafire.to/read/one-piece.dkw/en/chapter-1090')).toMatchObject({ siteId: 'mangafire', name: 'One Piece', chap: 1090, kind: 'chapter' });
  });
  it('reads a series link without a chapter', () => {
    expect(p('https://mangafire.to/manga/one-piece.dkw')).toMatchObject({ name: 'One Piece', kind: 'series' });
    expect(p('https://mangafire.to/manga/one-piece.dkw').chap).toBeUndefined();
  });
  it('reads a Webtoons episode link and skips the genre segment', () => {
    expect(p('https://www.webtoons.com/en/fantasy/tower-of-god/episode-12/viewer?title_no=95&episode_no=12')).toMatchObject({ name: 'Tower of God', chap: 12, kind: 'chapter' });
    expect(p('https://www.webtoons.com/en/fantasy/tower-of-god/list?title_no=95')).toMatchObject({ name: 'Tower of God', kind: 'series' });
  });
  it('reads a chapter number baked into the slug, including decimals', () => {
    expect(p('https://en-thunderscans.com/some-great-title-chapter-12/')).toMatchObject({ siteId: 'thunder', name: 'Some Great Title', chap: 12 });
    expect(p('https://toonily.com/webtoon/my-story/chapter-5-5/')).toMatchObject({ name: 'My Story', chap: 5.5 });
  });
  it('does not mistake a page number or year for the chapter', () => {
    expect(p('https://mangadex.org/chapter/9d7a5e5c-1c2b-4a6e-8f10-0a9c1b2d3e4f/1')).toMatchObject({ kind: 'chapter', name: '' });
    expect(p('https://mangadex.org/chapter/9d7a5e5c-1c2b-4a6e-8f10-0a9c1b2d3e4f/1').chap).toBeUndefined();
    expect(p('https://example.com/manga/cool-story/chapter-12-2024')).toMatchObject({ chap: 12 });
  });
  it('is unknown when the link has nothing readable', () => {
    expect(p('https://nhentai.net/g/123456/')).toMatchObject({ siteId: 'nhentai', kind: 'unknown', name: '' });
  });
  it('uses a shared page title when it agrees with the link, and ignores junk', () => {
    expect(p('https://asurascans.com/comics/solo-leveling-3f1a2b9c/chapter/45', 'Read Solo Leveling: Arise Chapter 45 - Asura Scans').name).toBe('Solo Leveling: Arise');
    expect(p('https://asurascans.com/comics/solo-leveling-3f1a2b9c/chapter/45', 'Just a moment...').name).toBe('Solo Leveling');
    expect(p('https://asurascans.com/comics/solo-leveling-3f1a2b9c/chapter/45', 'Totally Different Show').name).toBe('Solo Leveling');
  });
  it('uses a title pasted together with the link, but not chatter around it', () => {
    expect(p('Cute Doujin Title » nhentai: hentai doujinshi and manga\nhttps://nhentai.net/g/571168/')).toMatchObject({ siteId: 'nhentai', name: 'Cute Doujin Title', kind: 'series' });
    expect(p('Check this out: https://nhentai.net/g/571168/').name).toBe('');
  });
  it('returns nothing for text that is not a link', () => {
    expect(parseLink('hello there', initialSources)).toBeUndefined();
  });
});

describe('applyGuess', () => {
  it('fills the form from a chapter link so Continue opens that chapter', () => {
    const g = p('https://asurascans.com/comics/solo-leveling-3f1a2b9c/chapter/45');
    const t = applyGuess(emptyTitle(), g);
    expect(t).toMatchObject({ name: 'Solo Leveling', siteId: 'asura', status: 'reading' });
    expect(t.progress?.chap).toBe(44);
    expect(t.latest?.chap).toBe(45);
    expect(t.chapterLinks?.[0]).toMatchObject({ chap: 45, url: g.url });
  });
  it('keeps what is already typed and does not duplicate the chapter link', () => {
    const g = p('https://asurascans.com/comics/solo-leveling-3f1a2b9c/chapter/45');
    const typed = { ...emptyTitle(), name: 'My own name' };
    const once = applyGuess(typed, g);
    const twice = applyGuess(once, g);
    expect(twice.name).toBe('My own name');
    expect(twice.chapterLinks).toHaveLength(1);
  });
  it('selects Adult Manhwa and mature content for ToonGod and Toonily links', () => {
    for(const url of ['https://www.toongod.org/webtoon/secret-class/','https://toonily.com/serie/my-story/']) {
      const title=applyGuess(emptyTitle(),p(url));
      expect(title.type).toBe('webtoon');
      expect(title.mature).toBe(true);
      expect(title.status).toBe('plan');
    }
    expect(applyGuess(emptyTitle(),p('https://mangafire.to/manga/one-piece.dkw')).type).toBe('manga');
  });
  it('puts a series link in the website field and leaves status alone', () => {
    const t = applyGuess(emptyTitle(), p('https://mangafire.to/manga/one-piece.dkw'));
    expect(t).toMatchObject({ name: 'One Piece', url: 'https://mangafire.to/manga/one-piece.dkw', status: 'plan' });
  });
});

describe('findDuplicate', () => {
  it('finds a title with the same name or the same link', () => {
    const g = p('https://asurascans.com/comics/solo-leveling-3f1a2b9c/chapter/45');
    expect(findDuplicate([{ ...emptyTitle(), name: 'solo  leveling' }], g)).toBeDefined();
    expect(findDuplicate([{ ...emptyTitle(), name: 'Other', url: g.url }], g)).toBeDefined();
    expect(findDuplicate([{ ...emptyTitle(), name: 'Other' }], g)).toBeUndefined();
  });
});

describe('doujin titles and gallery links', () => {
  it('automatically completes nhentai galleries including reader page links', () => {
    for (const url of ['https://nhentai.net/g/704026/1/', 'https://www.nhentai.net/g/704026/']) {
      const guess = p(url);
      expect(guess).toMatchObject({
        url: 'https://nhentai.net/g/704026/',
        kind: 'unknown',
        nhentaiGallery: true,
        siteId: 'nhentai',
      });
      const result = applyGuess(emptyTitle(), guess, 1000);
      expect(result).toMatchObject({
        url: 'https://nhentai.net/g/704026/',
        type: 'doujinshi',
        status: 'completed',
        pubStatus: 'completed',
        mature: true,
      });
      expect(result.completedAt).toBe(1000);
      expect(result.chapterLinks).toMatchObject([{chap:1,url:'https://nhentai.net/g/704026/1/',read:true}]);
      expect(result.altNames).toEqual(['704026']);
      expect(result.progress?.chap).toBe(1);
      expect(result.latest?.chap).toBe(1);
      expect(applyGuess(result,guess).chapterLinks).toHaveLength(1);
      expect(applyGuess(result,guess).altNames).toEqual(['704026']);
    }
  });
  it('preserves existing alternative names and never adds the gallery ID twice', () => {
    const original = {...emptyTitle(),name:'Edited name',altNames:['Previous Name',' 704026 ']};
    const guess=p('https://nhentai.net/g/704026/1/');
    expect(applyGuess(original,guess).altNames).toEqual(['Previous Name',' 704026 ']);
    expect(applyGuess({...original,altNames:['Previous Name']},guess).altNames).toEqual(['Previous Name','704026']);
    expect(applyGuess(emptyTitle(),p('https://mangafire.to/manga/one-piece.dkw')).altNames).toEqual([]);
  });
  it('leaves unrelated links at their original defaults', () => {
    for (const url of ['https://mangafire.to/manga/one-piece.dkw','https://nhentai.net/','https://nhentai.net/search/?q=example','https://nhentai.net.evil.test/g/704026/1/']) {
      const guess=p(url);
      expect(guess.nhentaiGallery).toBeUndefined();
      const result=applyGuess(emptyTitle(),guess);
      expect(result).toMatchObject({type:'manga',status:'plan',pubStatus:'ongoing',mature:false});
    }
  });

  it('keeps the title and offers the artist as author', () => {
    expect(cleanTitleText('[Mama-san Ballet (Chiyoda Ao)] Rental Okaa-san [English] [asdhll]')).toEqual({ name: 'Rental Okaa-san', author: 'Chiyoda Ao' });
    expect(cleanTitleText('(C99) [Circle] Some Title [Digital]')).toEqual({ name: 'Some Title', author: 'Circle' });
    expect(cleanTitleText('Plain Title')).toEqual({ name: 'Plain Title' });
    expect(cleanTitleText('[Only Tag]')).toEqual({ name: '[Only Tag]' });
  });
  it('uses a shared page title for a gallery link, with the artist as author', () => {
    const g = p('https://nhentai.net/g/571168/1/', '[Mama-san Ballet (Chiyoda Ao)] Rental Okaa-san [English] [asdhll] » nhentai: hentai doujinshi and manga');
    expect(g).toMatchObject({ siteId: 'nhentai', name: 'Rental Okaa-san', author: 'Chiyoda Ao', url: 'https://nhentai.net/g/571168/' });
    expect(applyGuess(emptyTitle(), g)).toMatchObject({ name: 'Rental Okaa-san', author: 'Chiyoda Ao' });
  });
  it('saves a reader page as the gallery page', () => {
    expect(p('https://nhentai.net/g/571168/1/').url).toBe('https://nhentai.net/g/571168/');
    expect(p('https://nhentai.net/g/571168/').url).toBe('https://nhentai.net/g/571168/');
  });
});
