import { describe, it, expect } from 'vitest';
import { readEvents, chaptersSince, readingStreak, needsBackupReminder, recentlyFinished } from '@/lib/reading-stats';
import { emptyTitle } from '@/lib/library-types';
const DAY = 86_400_000; const now = new Date(2026, 11, 3, 12).getTime();
const t = (hist: [number, number, string][]) => ({ ...emptyTitle(), history: hist.map(([ts, chap, kind]) => ({ ts, chap, kind })) });
describe('reading stats', () => {
 it('counts chapters gained, ignoring adjustments down', () => {
  const ev = readEvents([t([[now - 3 * DAY, 10, 'read'], [now - DAY, 13, 'read'], [now, 12, 'adjust'], [now, 14, 'read']])]);
  expect(chaptersSince(ev, 0)).toBe(1 + 3 + 2);
  expect(chaptersSince(ev, now - 2 * DAY)).toBe(5);
 });
 it('streak counts consecutive days ending today or yesterday', () => {
  expect(readingStreak([{ ts: now, chapters: 1 }, { ts: now - DAY, chapters: 1 }, { ts: now - 3 * DAY, chapters: 1 }], now)).toBe(2);
  expect(readingStreak([{ ts: now - DAY, chapters: 1 }], now)).toBe(1);
  expect(readingStreak([{ ts: now - 2 * DAY, chapters: 1 }], now)).toBe(0);
 });
 it('backup reminder after 7 days or never, only with titles', () => {
  expect(needsBackupReminder(undefined, 3, now)).toBe(true);
  expect(needsBackupReminder(now - 6 * DAY, 3, now)).toBe(false);
  expect(needsBackupReminder(now - 7 * DAY, 3, now)).toBe(true);
  expect(needsBackupReminder(undefined, 0, now)).toBe(false);
 });
 it('recently finished sorts newest completion first', () => {
  const a = { ...emptyTitle(), status: 'completed', completedAt: 1 }, b = { ...emptyTitle(), status: 'completed', completedAt: 2 };
  expect(recentlyFinished([a, b]).map(x => x.completedAt)).toEqual([2, 1]);
 });
});
