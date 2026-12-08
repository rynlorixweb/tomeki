import { describe, expect, it } from 'vitest';
import { emptyTitle } from '@/lib/library-types';
import { changeProgress } from '@/lib/library-rules';
import { finishChapter, readingTarget } from '@/lib/reading-flow';

const single = () => ({ ...emptyTitle(), pubStatus: 'completed', latest: { chap: 1, ts: 0 }, url: 'https://example.com/one' });
const nineteen = () => ({ ...emptyTitle(), pubStatus: 'completed', latest: { chap: 19, ts: 0 }, url: 'https://example.com/series' });
describe('reading chapter boundaries', () => {
 it('a one-chapter title finishes at 1, never 2', () => {
  const title = { ...single(), progress: { chap: 1, ts: 0 } };
  expect(readingTarget(title).chap).toBe(1);
  expect(() => changeProgress(title, 2)).toThrow();
  const saved = finishChapter(title, 1, 100);
  expect(saved.progress?.chap).toBe(1);
  expect(saved.history.at(-1)?.chap).toBe(1);
  expect(saved.status).toBe('completed');
  expect(saved.completedAt).toBe(100);
 });
 it('a finished 19-chapter title never advances to 20', () => {
  const title = { ...nineteen(), progress: { chap: 19, ts: 0 } };
  expect(readingTarget(title).chap).toBe(19);
  expect(() => changeProgress(title, 20)).toThrow();
  expect(finishChapter(title, 19).progress?.chap).toBe(19);
 });
 it('confirms completion only when the finished series reaches its final chapter', () => {
  const title = { ...nineteen(), progress: { chap: 18, ts: 0 } };
  expect(readingTarget(title).chap).toBe(19);
  expect(finishChapter(title, 19).status).toBe('completed');
  expect(finishChapter(title, 18).status).not.toBe('completed');
 });
 it('a caught-up ongoing series stays Reading', () => {
  const title = { ...nineteen(), pubStatus: 'ongoing', status: 'reading' };
  expect(finishChapter(title, 19).status).toBe('reading');
 });
 it('a fallback current-chapter link records that actual chapter, not the next', () => {
  const title = { ...nineteen(), progress: { chap: 12, ts: 0 }, chapterLinks: [{ id: '12', chap: 12, url: 'https://example.com/chapter-12' }] };
  expect(readingTarget(title)).toEqual({ url: 'https://example.com/chapter-12', chap: 12, chapterId:'12' });
 });
 it('prefers the saved next chapter and preserves fractional chapters', () => {
  const title = { ...nineteen(), progress: { chap: 12, ts: 0 }, chapterLinks: [{ id: '13', chap: 13, url: 'https://example.com/chapter-13' }] };
  expect(readingTarget(title).chap).toBe(13);
  expect(finishChapter(title, 12.5).progress?.chap).toBe(12.5);
 });
 it('does not invent a numbered prompt for a generic URL with no known chapters', () => {
  expect(readingTarget({ ...emptyTitle(), url: 'https://example.com/series' }).chap).toBeNull();
 });
 it('named special editions do not affect the numeric limit', () => {
  const title = { ...single(), chapterLinks: [{ id: 'special', chap: -1, label: 'Special Edition', url: 'https://example.com/special' }] };
  expect(readingTarget(title).chap).toBe(1);
  expect(() => changeProgress(title, 2)).toThrow();
 });
 it('respects a newer saved numbered chapter without rewriting original metadata', () => {
  const title = { ...nineteen(), chapterLinks: [{ id: '20', chap: 20, url: 'https://example.com/chapter-20' }] };
  expect(changeProgress(title, 20).progress?.chap).toBe(20);
  expect(title.latest.chap).toBe(19);
 });
});
