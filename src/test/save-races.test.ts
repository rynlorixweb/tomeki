import 'fake-indexeddb/auto';
import { afterEach, expect, it } from 'vitest';
import { LibraryDB, importLibrary, saveTitle } from '@/lib/library-db';
import { emptyTitle, type Backup } from '@/lib/library-types';

const db = new LibraryDB('save-races');
afterEach(async () => { await db.delete(); await db.open(); });

it('preserves a progress change made in another tab while a name is edited', async () => {
  const original = { ...emptyTitle(), name: 'Original' };
  await db.titles.put({ ...original, progress: { chap: 12, ts: 10 } });
  await saveTitle({ ...original, name: 'Edited' }, undefined, db, original);
  expect(await db.titles.get(original.id)).toMatchObject({ name: 'Edited', progress: { chap: 12 } });
});

it('rejects a conflicting edit without changing the draft or its cover', async () => {
  const original = { ...emptyTitle(), name: 'Original' };
  await db.titles.put({ ...original, name: 'Newer' });
  const draft = { ...original, name: 'My edit' };
  await expect(saveTitle(draft, 'image', db, original)).rejects.toThrow();
  expect(draft.coverRef).toBe(original.coverRef);
  expect(await db.images.count()).toBe(0);
  expect((await db.titles.get(original.id))?.name).toBe('Newer');
});

it('rolls back a replacement interrupted after title writes', async () => {
  const original = { ...emptyTitle(), name: 'Keep', coverRef: 'keep' };
  await db.titles.put(original);
  await db.images.put({ ref: 'keep', data: 'original' });
  const input: Backup = { app:'tomeki',version:1,titles:[emptyTitle()],sources:[],imgs:{},settings:{} };
  db.metadata.hook('creating', () => { throw new Error('Interrupted'); });
  await expect(importLibrary(input, 'update', true, db)).rejects.toThrow('Interrupted');
  db.close();
  await db.open();
  expect(await db.titles.toArray()).toEqual([original]);
  expect(await db.images.get('keep')).toEqual({ ref:'keep',data:'original' });
  expect(await db.snapshots.count()).toBe(0);
});
