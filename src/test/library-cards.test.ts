import 'fake-indexeddb/auto';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { LibraryDB, initialize, saveTitle, deleteTitle, restoreTitles, getDB } from '@/lib/library-db';
import { activeFilterChips, defaultFilters, readingProgress, sortLabels } from '@/lib/library-rules';
import { startReading } from '@/lib/reading-flow';
import { emptyTitle, type Title } from '@/lib/library-types';

const toastCalls: { message: string; options?: { action?: { label: string; onClick: () => void } } }[] = [];
vi.mock('sonner', () => ({
  toast: Object.assign(
    (message: string, options?: { action?: { label: string; onClick: () => void } }) => { toastCalls.push({ message, ...(options ? { options } : {}) }); },
    { success: vi.fn(), error: vi.fn() },
  ),
}));

const databases: LibraryDB[] = [];
afterEach(async () => {
  for (const db of databases) await db.delete();
  databases.length = 0;
  toastCalls.length = 0;
});
function title(patch: Partial<Title> = {}): Title { return { ...emptyTitle(), id: 't1', name: 'Solo Leveling', ...patch }; }

describe('reading progress on cards', () => {
  it('is a fraction of the highest known chapter', () => {
    const p = readingProgress(title({ progress: { chap: 45, ts: 0 }, latest: { chap: 120, ts: 0 } }));
    expect(p).toMatchObject({ read: 45, total: 120, caughtUp: false });
    expect(p.ratio).toBeCloseTo(0.375);
  });
  it('uses chapter links when they go past the latest chapter', () => {
    const p = readingProgress(title({ progress: { chap: 10, ts: 0 }, latest: { chap: 5, ts: 0 }, chapterLinks: [{ id: 'a', chap: 20, url: 'https://example.com/20' }] }));
    expect(p.total).toBe(20);
  });
  it('is empty when no chapter count is known, and never exceeds 100%', () => {
    expect(readingProgress(title({ progress: { chap: 4, ts: 0 } }))).toMatchObject({ total: 0, ratio: 0, caughtUp: false });
    const over = readingProgress(title({ progress: { chap: 130, ts: 0 }, latest: { chap: 120, ts: 0 } }));
    expect(over.ratio).toBe(1);
    expect(over.caughtUp).toBe(true);
  });
});

describe('active filter chips', () => {
  it('shows nothing for the default view', () => expect(activeFilterChips(defaultFilters)).toEqual([]));
  it('lists every active filter with readable labels', () => {
    const chips = activeFilterChips(
      { ...defaultFilters, type: 'manhwa', source: 'asura', status: 'reading', tags: ['Elf', 'Magic'], rating: 7, favorite: true, mature: 'general' },
      { sourceName: id => (id === 'asura' ? 'Asura Scans' : id) },
    );
    expect(chips.map(c => c.label)).toEqual(['Type: manhwa', 'Source: Asura Scans', 'Status: Reading', 'Tag: Elf', 'Tag: Magic', 'Rating ≥ 7', 'Favorites only', 'General']);
  });
  it('removing a chip clears only that filter', () => {
    const f = { ...defaultFilters, type: 'manga', tags: ['Elf', 'Magic'] };
    const chips = activeFilterChips(f);
    const elf = chips.find(c => c.id === 'tag:Elf')!;
    expect(elf.clear(f)).toEqual({ ...f, tags: ['Magic'] });
    expect(chips.find(c => c.id === 'type')!.clear(f).type).toBe('');
  });
  it('shows a sort chip only when the order differs from the baseline', () => {
    expect(activeFilterChips({ ...defaultFilters, sort: 'name', descending: false }).map(c => c.label)).toEqual([`Sort: ${sortLabels['name']} ↑`]);
    const upcoming = { ...defaultFilters, sort: 'releaseDate', descending: false };
    expect(activeFilterChips(upcoming, { baseline: upcoming })).toEqual([]);
    const chip = activeFilterChips({ ...upcoming, sort: 'rating' }, { baseline: upcoming })[0]!;
    expect(chip.clear({ ...upcoming, sort: 'rating' })).toMatchObject({ sort: 'releaseDate', descending: false });
  });
});

describe('opening a chapter from a card', () => {
  it('moves a title to Reading the first time', () => expect(startReading(title({ status: 'plan' }), 5)).toMatchObject({ status: 'reading', startedAt: 5 }));
  it('changes nothing when already reading or completed', () => {
    expect(startReading(title({ status: 'reading', startedAt: 1 }))).toBeUndefined();
    expect(startReading(title({ status: 'completed' }))).toBeUndefined();
  });
});

describe('undo', () => {
  it('restores a deleted title with its cover reference and tags', async () => {
    const db = new LibraryDB('undo-delete'); databases.push(db); await initialize(db);
    const t = title({ coverRef: 'image:1', tags: ['Elf'] });
    await saveTitle(t, undefined, db);
    const before = structuredClone(await db.titles.get('t1'))!;
    await deleteTitle('t1', db);
    expect(await db.titles.get('t1')).toBeUndefined();
    await restoreTitles([before], db);
    const back = await db.titles.get('t1');
    expect(back).toMatchObject({ name: 'Solo Leveling', coverRef: 'image:1', tags: ['Elf'] });
    expect(back?.tagIds?.length).toBe(1);
  });
  it('restores the earlier version of an edited title', async () => {
    const db = new LibraryDB('undo-edit'); databases.push(db); await initialize(db);
    await saveTitle(title({ progress: { chap: 3, ts: 0 } }), undefined, db);
    const before = structuredClone(await db.titles.get('t1'))!;
    await saveTitle({ ...before, name: 'Renamed', progress: { chap: 9, ts: 1 } }, undefined, db);
    await restoreTitles([before], db);
    expect(await db.titles.get('t1')).toMatchObject({ name: 'Solo Leveling', progress: { chap: 3 } });
  });
  it('offerUndo shows an Undo toast that puts the earlier title back', async () => {
    const { offerUndo } = await import('@/lib/undo');
    const db = getDB(); await initialize(db);
    const original = title({ name: 'Original' });
    await saveTitle(structuredClone(original), undefined, db);
    offerUndo('Title updated', original);
    await saveTitle({ ...original, name: 'Edited' }, undefined, db);
    expect(toastCalls[0]?.message).toBe('Title updated');
    expect(toastCalls[0]?.options?.action?.label).toBe('Undo');
    toastCalls[0]?.options?.action?.onClick();
    await vi.waitFor(async () => expect((await db.titles.get('t1'))?.name).toBe('Original'));
  });
});

describe('only show titles from chosen sites', () => {
  const src = (id: string, focus?: boolean) => ({ id, name: id, url: 'https://x.test/', category: 'c', enabled: true, adult: false, ...(focus === undefined ? {} : { focus }) });
  const list = [title({ id: 'a', siteId: 'mangafire' }), title({ id: 'b', siteId: 'asura' }), title({ id: 'c' })];
  it('shows everything when no site is switched on', async () => {
    const { scopeToSources } = await import('@/lib/library-rules');
    expect(scopeToSources(list, [src('mangafire'), src('asura', false)])).toHaveLength(3);
  });
  it('keeps only titles saved with the switched-on site(s)', async () => {
    const { scopeToSources } = await import('@/lib/library-rules');
    expect(scopeToSources(list, [src('mangafire', true), src('asura')]).map(t => t.id)).toEqual(['a']);
    expect(scopeToSources(list, [src('mangafire', true), src('asura', true)]).map(t => t.id)).toEqual(['a', 'b']);
  });
  it('persists the switch on the source', async () => {
    const { setSourceFocus } = await import('@/lib/library-db');
    const db = new LibraryDB('source-focus'); databases.push(db); await initialize(db);
    await setSourceFocus('mangafire', true, db);
    expect((await db.sources.get('mangafire'))?.focus).toBe(true);
    await setSourceFocus('mangafire', false, db);
    expect((await db.sources.get('mangafire'))?.focus).toBe(false);
    await expect(setSourceFocus('nope', true, db)).rejects.toThrow('Source not found');
  });
});

describe('continue row and progress colours', () => {
  const link = (chap: number) => ({ id: `l${chap}`, chap, url: `https://example.com/${chap}` });
  it('lists the most recently read titles that have something to open', async () => {
    const { resumeTitles } = await import('@/lib/reading-flow');
    const list = [
      title({ id: 'old', url: 'https://example.com/old', lastReadAt: 100 }),
      title({ id: 'new', url: 'https://example.com/new', lastReadAt: 900 }),
      title({ id: 'nolink', lastReadAt: 999 }),
      title({ id: 'done', url: 'https://example.com/done', pubStatus: 'completed', progress: { chap: 10, ts: 0 }, latest: { chap: 10, ts: 0 }, lastReadAt: 950 }),
      title({ id: 'chapters', chapterLinks: [link(1)], lastReadAt: 500 }),
    ];
    expect(resumeTitles(list).map(t => t.id)).toEqual(['new', 'chapters', 'old']);
  });
  it('caps the row', async () => {
    const { resumeTitles } = await import('@/lib/reading-flow');
    const many = Array.from({ length: 12 }, (_, i) => title({ id: `t${i}`, url: 'https://example.com/x', lastReadAt: i }));
    expect(resumeTitles(many)).toHaveLength(8);
    expect(resumeTitles(many, 3).map(t => t.id)).toEqual(['t11', 't10', 't9']);
  });
  it('colours the progress bar by status', () => {
    const base = { progress: { chap: 5, ts: 0 }, latest: { chap: 50, ts: 0 } };
    expect(readingProgress(title({ ...base, status: 'reading' })).tone).toBe('reading');
    expect(readingProgress(title({ ...base, status: 'on_hold' })).tone).toBe('hold');
    expect(readingProgress(title({ ...base, status: 'dropped' })).tone).toBe('dropped');
    expect(readingProgress(title({ ...base, status: 'plan' })).tone).toBe('plan');
    expect(readingProgress(title({ ...base, status: 'completed' })).tone).toBe('done');
    expect(readingProgress(title({ status: 'reading', progress: { chap: 50, ts: 0 }, latest: { chap: 50, ts: 0 } })).tone).toBe('done');
  });
});
