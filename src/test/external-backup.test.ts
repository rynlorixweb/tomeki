import { describe, it, expect } from 'vitest';
import { deflateRawSync, gzipSync } from 'node:zlib';
import { readExternalBackup, sniffBackup } from '@/lib/external-backup';
import { parseBackup, resolveTitles } from '@/lib/library-rules';
import { initialSources } from '@/lib/library-types';

// ---------- tiny builders for the two file formats ----------
const varint = (n: number | bigint): number[] => { let v = BigInt(n); const out: number[] = []; do { let b = Number(v & 0x7fn); v >>= 7n; if (v) b |= 0x80; out.push(b); } while (v); return out; };
const key = (no: number, wire: number) => varint((no << 3) | wire);
const str = (no: number, s: string) => { const b = [...new TextEncoder().encode(s)]; return [...key(no, 2), ...varint(b.length), ...b]; };
const vi = (no: number, n: number | bigint) => [...key(no, 0), ...varint(n)];
const msg = (no: number, bytes: number[]) => [...key(no, 2), ...varint(bytes.length), ...bytes];
const f32 = (no: number, x: number) => { const b = new Uint8Array(4); new DataView(b.buffer).setFloat32(0, x, true); return [...key(no, 5), ...b]; };

interface MihonSpec { source: bigint; url: string; title: string; author?: string; artist?: string; genre?: string[]; status?: number; thumb?: string; added?: number; favorite?: boolean; categories?: number[]; chapters?: { read: boolean; num: number }[]; lastRead?: number }
const mihonManga = (m: MihonSpec) => msg(1, [
  ...vi(1, m.source), ...str(2, m.url), ...str(3, m.title), ...(m.artist ? str(4, m.artist) : []), ...(m.author ? str(5, m.author) : []),
  ...(m.genre ?? []).flatMap(g => str(7, g)), ...vi(8, m.status ?? 0), ...(m.thumb ? str(9, m.thumb) : []), ...(m.added ? vi(13, m.added) : []),
  ...(m.chapters ?? []).flatMap((c, i) => msg(16, [...str(1, `/c${i}`), ...vi(4, c.read ? 1 : 0), ...f32(9, c.num)])),
  ...(m.categories ?? []).flatMap(c => vi(17, c)),
  ...(m.favorite === undefined ? [] : vi(100, m.favorite ? 1 : 0)),
  ...(m.lastRead ? msg(104, [...str(1, '/c1'), ...vi(2, m.lastRead)]) : []),
]);
const mihonFile = (manga: MihonSpec[], extra: number[] = []) => new Uint8Array(gzipSync(Buffer.from([
  ...manga.flatMap(mihonManga),
  ...msg(2, [...str(1, 'Reading'), ...vi(2, 0)]), ...msg(2, [...str(1, 'Finished'), ...vi(2, 1)]),
  ...msg(101, [...str(1, 'MangaFire'), ...vi(2, 2499283573021220255n)]), ...msg(101, [...str(1, 'Weird Site'), ...vi(2, 77)]),
  ...extra,
])));
const chapters = (count: number, read: number) => Array.from({ length: count }, (_, i) => ({ read: i < read, num: i + 1 }));

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files: Record<string, string>, stored: string[] = []): Uint8Array {
  const local: Buffer[] = [], central: Buffer[] = []; let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.from(content), method = stored.includes(name) ? 0 : 8, data = method ? deflateRawSync(raw) : raw, n = Buffer.from(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(method, 8); lh.writeUInt32LE(crc32(raw), 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(method, 10); ch.writeUInt32LE(crc32(raw), 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(offset, 42);
    local.push(lh, n, data); central.push(ch, n); offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...local, cd, end]));
}

const opts = { sources: initialSources };
const NOW = 1_700_000_000_000;

describe('recognising a backup file', () => {
  it('tells the formats apart by their first bytes', () => {
    expect(sniffBackup(new TextEncoder().encode('{"app":"tomeki"}'))).toBe('json');
    expect(sniffBackup(new TextEncoder().encode('\ufeff  \n{"a":1}'))).toBe('json');
    expect(sniffBackup(mihonFile([]))).toBe('gzip');
    expect(sniffBackup(zip({ index: '[]' }))).toBe('zip');
    expect(sniffBackup(new Uint8Array([1, 2, 3, 4]))).toBe('unknown');
    expect(sniffBackup(new Uint8Array(0))).toBe('unknown');
  });
});

describe('Mihon / Tachiyomi backup (.tachibk)', () => {
  const file = () => mihonFile([
    { source: 2499283573021220255n, url: '/manga/solo-leveling.oj11', title: 'Solo Leveling', author: 'Chugong', artist: 'DUBU', genre: ['Action', 'Manhwa'], status: 1, thumb: 'https://img.example/solo.jpg', added: NOW, categories: [0], chapters: chapters(10, 4), lastRead: NOW + 5000 },
    { source: 77n, url: '/x/finished-story', title: 'Finished Story', status: 2, added: NOW - 9000, chapters: chapters(8, 8), categories: [1] },
    { source: 77n, url: 'https://weird.example/series/abc', title: 'Absolute Link', chapters: [] },
    { source: 77n, url: '/h/just-browsed', title: 'Just Browsed', favorite: false, chapters: chapters(3, 1) },
    { source: 2499283573021220255n, url: '/manga/unnumbered.1', title: 'No Numbers', chapters: [{ read: true, num: -1 }, { read: true, num: -1 }, { read: false, num: -1 }] },
  ]);

  it('imports the library titles, with progress, source, link, author and tags', async () => {
    const r = await readExternalBackup(file(), opts);
    expect(r.label).toBe('Mihon / Tachiyomi');
    expect(r).toMatchObject({ library: 4, historyOnly: 1 });
    expect(r.backup.titles.map(t => t.name)).toEqual(['Solo Leveling', 'Finished Story', 'Absolute Link', 'No Numbers']);
    const solo = r.backup.titles[0]!;
    expect(solo).toMatchObject({ name: 'Solo Leveling', siteId: 'mangafire', url: 'https://mangafire.to/manga/solo-leveling.oj11', author: 'Chugong, DUBU', coverUrl: 'https://img.example/solo.jpg', pubStatus: 'ongoing', type: 'manhwa', tags: ['Action', 'Manhwa'], status: 'reading', createdAt: NOW, lastReadAt: NOW + 5000 });
    expect(solo.progress?.chap).toBe(4);
    expect(solo.latest?.chap).toBe(10);
  });
  it('maps shelf names to Tomeki statuses, and falls back to progress', async () => {
    const [solo, finished, absolute] = (await readExternalBackup(file(), opts)).backup.titles;
    expect(solo!.status).toBe('reading');       // shelf "Reading"
    expect(finished!.status).toBe('completed'); // shelf "Finished"
    expect(absolute!.status).toBe('plan');      // nothing read, no shelf
  });
  it('keeps an absolute link, leaves unknown sites without a source, and explains in notes', async () => {
    const r = await readExternalBackup(file(), opts);
    const [, finished, absolute] = r.backup.titles;
    expect(absolute).toMatchObject({ url: 'https://weird.example/series/abc' });
    expect(absolute!.siteId).toBeUndefined();
    expect(finished!.url).toBeUndefined();
    expect(finished!.notes).toContain('source: Weird Site');
    expect(r.notes.some(n => n.includes('not in your Sources'))).toBe(true);
    expect(r.notes.some(n => n.includes('relative paths'))).toBe(true);
  });
  it('counts chapters when the app has no chapter numbers', async () => {
    const t = (await readExternalBackup(file(), opts)).backup.titles[3]!;
    expect(t.progress?.chap).toBe(2);
    expect(t.latest?.chap).toBe(3);
  });
  it('brings in titles that were only browsed when asked', async () => {
    const r = await readExternalBackup(file(), { ...opts, includeHistoryOnly: true });
    expect(r.backup.titles.map(t => t.name)).toContain('Just Browsed');
    expect(r.backup.titles).toHaveLength(5);
  });
  it('treats a missing "favorite" flag as saved to the library', async () => {
    const r = await readExternalBackup(mihonFile([{ source: 77n, url: '/a', title: 'A' }]), opts);
    expect(r.library).toBe(1);
  });
  it('gives the same ids every time, so importing twice adds nothing new', async () => {
    const a = await readExternalBackup(file(), opts), b = await readExternalBackup(file(), opts);
    expect(a.backup.titles.map(t => t.id)).toEqual(b.backup.titles.map(t => t.id));
    expect(new Set(a.backup.titles.map(t => t.id)).size).toBe(a.backup.titles.length);
    const first = resolveTitles(a.backup.titles, [], 'skip');
    const again = resolveTitles(b.backup.titles, first.titles, 'skip');
    expect(first.added).toBe(4);
    expect(again).toMatchObject({ added: 0, skipped: 4 });
  });
  it('produces a backup that Tomeki\'s own importer accepts, and keeps your sources for "Replace"', async () => {
    const r = await readExternalBackup(file(), opts);
    const preview = parseBackup(JSON.stringify(r.backup), []);
    expect(preview).toMatchObject({ detected: 4, rejected: 0 });
    expect(r.backup.sources).toHaveLength(initialSources.length);
    expect(r.backup['importedFrom']).toBe('Mihon / Tachiyomi');
  });
  it('flags titles that are already in your library by their page', async () => {
    const r = await readExternalBackup(file(), opts);
    const existing = [{ ...r.backup.titles[0]!, id: 'mine', url: 'https://www.mangafire.to/manga/solo-leveling.oj11/' }];
    expect(parseBackup(JSON.stringify(r.backup), existing).duplicates).toBe(1);
  });
  it('rejects files that are not a Mihon backup, with a clear message', async () => {
    await expect(readExternalBackup(new Uint8Array(gzipSync(Buffer.from('hello, this is not a backup'))), opts)).rejects.toThrow(/not a readable Mihon|No titles/);
    await expect(readExternalBackup(mihonFile([]), opts)).rejects.toThrow(/No titles were found/);
    await expect(readExternalBackup(new Uint8Array([0x1f, 0x8b, 8, 0, 1, 2, 3]), opts)).rejects.toThrow(/damaged/);
  });
});

describe('Kotatsu / Kuroha backup (.zip)', () => {
  const manga = (id: number, title: string, extra: Record<string, unknown> = {}) => ({ id, title, alt_title: null, url: `/m/${id}`, public_url: `https://mangafire.to/manga/${title.toLowerCase().replace(/ /g, '-')}.x${id}`, rating: -1, nsfw: false, cover_url: `https://img.example/${id}.jpg`, state: 'ONGOING', author: 'Someone', source: 'MANGAFIRE', tags: [{ id: 1, title: 'Action', key: 'action', source: 'MANGAFIRE' }], ...extra });
  const entries = () => ({
    'index.json': JSON.stringify([{ app_id: 'app.kuroha', app_version: 1, created_at: NOW }]),
    'categories.json': JSON.stringify([{ category_id: 1, title: 'Reading', created_at: 0, sort_key: 0 }, { category_id: 2, title: 'Dropped', created_at: 0, sort_key: 1 }]),
    'favourites.json': JSON.stringify([
      { manga_id: 1, category_id: 1, sort_key: 0, created_at: NOW, manga: manga(1, 'Solo Leveling', { alt_title: 'Na Honjaman Level Up', state: 'FINISHED' }) },
      { manga_id: 2, category_id: 2, sort_key: 0, created_at: NOW - 1, manga: manga(2, 'Quit This One', { nsfw: true, source: 'OTHER', public_url: 'https://elsewhere.example/title/2' }) },
      { manga_id: 3, category_id: 1, sort_key: 0, created_at: NOW - 2, manga: manga(3, 'Almost Done', { state: 'FINISHED' }) },
    ]),
    'history.json': JSON.stringify([
      { manga_id: 1, created_at: NOW, updated_at: NOW + 9000, chapter_id: 5, page: 3, scroll: 0, percent: 0.5, chapters: 100, manga: manga(1, 'Solo Leveling') },
      { manga_id: 3, created_at: NOW, updated_at: NOW + 8000, chapter_id: 5, page: 3, scroll: 0, percent: 1, chapters: 40, manga: manga(3, 'Almost Done') },
      { manga_id: 9, created_at: NOW, updated_at: NOW + 7000, chapter_id: 5, page: 3, scroll: 0, percent: 0.1, chapters: 20, manga: manga(9, 'Only Read') },
    ]),
  });

  it('imports saved titles with link, source, tags, alternative title, progress and shelf', async () => {
    const r = await readExternalBackup(zip(entries()), opts);
    expect(r).toMatchObject({ label: 'Kuroha', library: 3, historyOnly: 1 });
    const [solo, quit, done] = r.backup.titles;
    expect(solo).toMatchObject({ name: 'Solo Leveling', siteId: 'mangafire', url: 'https://mangafire.to/manga/solo-leveling.x1', author: 'Someone', altNames: ['Na Honjaman Level Up'], tags: ['Action'], pubStatus: 'completed', coverUrl: 'https://img.example/1.jpg', status: 'reading', lastReadAt: NOW + 9000, createdAt: NOW });
    expect(solo!.progress?.chap).toBe(50);
    expect(solo!.latest?.chap).toBe(100);
    expect(quit).toMatchObject({ status: 'dropped', mature: true });
    expect(quit!.siteId).toBeUndefined();
    expect(done).toMatchObject({ status: 'reading' });   // shelf "Reading" wins over progress
    expect(done!.progress?.chap).toBe(40);
  });
  it('estimates the chapter from the progress percentage and says so', async () => {
    const r = await readExternalBackup(zip(entries()), opts);
    expect(r.notes.some(n => n.includes('estimates'))).toBe(true);
  });
  it('skips titles that were only read, unless asked', async () => {
    expect((await readExternalBackup(zip(entries()), opts)).backup.titles.map(t => t.name)).not.toContain('Only Read');
    const withHistory = await readExternalBackup(zip(entries()), { ...opts, includeHistoryOnly: true });
    expect(withHistory.backup.titles.map(t => t.name)).toContain('Only Read');
    expect(withHistory.backup.titles.find(t => t.name === 'Only Read')).toMatchObject({ status: 'reading' });
  });
  it('reads stored (uncompressed) entries and entries inside a folder', async () => {
    const nested = Object.fromEntries(Object.entries(entries()).map(([n, c]) => [`backup/${n}`, c]));
    const r = await readExternalBackup(zip(nested, ['backup/favourites.json']), opts);
    expect(r.library).toBe(3);
  });
  it('recognises plain Kotatsu backups, and still works without an index', async () => {
    const kotatsu = { ...entries(), 'index.json': JSON.stringify([{ app_id: 'org.koitharu.kotatsu', app_version: 1, created_at: 0 }]) };
    expect((await readExternalBackup(zip(kotatsu), opts)).label).toBe('Kotatsu');
    const { 'index.json': _drop, ...noIndex } = entries();
    expect((await readExternalBackup(zip(noIndex), opts)).label).toBe('Kotatsu / Kuroha');
  });
  it('gives stable ids and works with Tomeki\'s importer', async () => {
    const a = await readExternalBackup(zip(entries()), opts), b = await readExternalBackup(zip(entries()), opts);
    expect(a.backup.titles.map(t => t.id)).toEqual(b.backup.titles.map(t => t.id));
    expect(parseBackup(JSON.stringify(a.backup), [])).toMatchObject({ detected: 3, rejected: 0, duplicates: 0 });
  });
  it('rejects empty or damaged ZIP files with a clear message', async () => {
    await expect(readExternalBackup(zip({ 'favourites.json': '[]', 'history.json': '[]' }), opts)).rejects.toThrow(/No titles were found/);
    await expect(readExternalBackup(zip({ 'favourites.json': '{not json' }), opts)).rejects.toThrow(/damaged/);
    await expect(readExternalBackup(new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3]), opts)).rejects.toThrow(/damaged or incomplete/);
  });
  it('refuses anything else', async () => {
    await expect(readExternalBackup(new Uint8Array([1, 2, 3]), opts)).rejects.toThrow(/not a Mihon, Tachiyomi, Kotatsu or Kuroha/);
  });
});
