import { describe, it, expect } from 'vitest';
import { readEvents, chaptersSince, readingStreak, needsBackupReminder, recentlyFinished, weeklyChapters, longestStreak, goalProgress, weeklyGoalOf, startOfWeek, type ReadEvent } from '@/lib/reading-stats';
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

const NOON = (y: number, m: number, d: number) => new Date(y, m, d, 12).getTime();
const ev = (ts: number, chapters = 1): ReadEvent => ({ ts, chapters });
const WED = NOON(2026, 11, 9); // Wednesday 9 Dec 2026

describe('weeklyChapters', () => {
 it('returns the requested number of weeks, oldest first, ending with this week', () => {
  const bars = weeklyChapters([], 8, WED);
  expect(bars).toHaveLength(8);
  expect(bars[7]!.start).toBe(startOfWeek(WED));
  expect(bars.every((b, i) => i === 0 || b.start > bars[i - 1]!.start)).toBe(true);
 });
 it('puts chapters into the Monday-to-Sunday week they were read', () => {
  // Weeks: 23 Nov, 30 Nov, 7 Dec. Sunday 6 Dec belongs to the 30 Nov week; Monday 7 Dec starts a new one.
  const events = [ev(NOON(2026, 11, 6), 3), ev(NOON(2026, 11, 7), 2), ev(NOON(2026, 11, 9), 1.5), ev(NOON(2026, 10, 24), 4)];
  expect(weeklyChapters(events, 3, WED).map(b => b.chapters)).toEqual([4, 3, 3.5]);
 });
 it('ignores events older than the window', () => {
  expect(weeklyChapters([ev(NOON(2026, 0, 5), 9)], 4, WED).reduce((sum, b) => sum + b.chapters, 0)).toBe(0);
 });
});

describe('longestStreak', () => {
 it('finds the longest run of consecutive days', () => {
  expect(longestStreak([1, 2, 3, 7, 8, 12].map(d => ev(NOON(2026, 10, d))))).toBe(3);
  expect(longestStreak([])).toBe(0);
 });
 it('counts several chapters on one day as one day', () => {
  expect(longestStreak([ev(NOON(2026, 10, 1)), ev(NOON(2026, 10, 1) + 3600_000), ev(NOON(2026, 10, 2))])).toBe(2);
 });
});

describe('weekly goal', () => {
 it('reports progress, what is left, and when it is reached', () => {
  expect(goalProgress(12, 20)).toEqual({ goal: 20, done: 12, left: 8, pct: 60, reached: false });
  expect(goalProgress(25, 20)).toMatchObject({ pct: 100, left: 0, reached: true });
  expect(goalProgress(2.5, 10)!.left).toBe(7.5);
 });
 it('is null without a usable goal', () => {
  expect(goalProgress(5, undefined)).toBeNull();
  expect(goalProgress(5, 0)).toBeNull();
  expect(goalProgress(5, -3)).toBeNull();
 });
 it('reads the saved goal safely', () => {
  expect(weeklyGoalOf({ weeklyGoal: 25 })).toBe(25);
  expect(weeklyGoalOf({ weeklyGoal: '25' })).toBe(0);
  expect(weeklyGoalOf({ weeklyGoal: 99999 })).toBe(1000);
  expect(weeklyGoalOf({})).toBe(0);
 });
});
