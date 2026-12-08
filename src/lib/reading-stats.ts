import type { Title } from './library-types';
const DAY = 86_400_000;
function dayKey(ts: number) { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; }
export interface ReadEvent { ts: number; chapters: number }
// Actual chapter completions count one row; legacy aggregate progress uses its previous cursor.
export function readEvents(titles: Title[]): ReadEvent[] {
 const out: ReadEvent[] = [];
 for (const t of titles) {
  let prev: number | undefined;
  for (const h of [...t.history].sort((a, b) => a.ts - b.ts)) {
   if (h.kind === 'chapter-read') {
    if (h.chapters === 1) out.push({ ts: h.ts, chapters: 1 });
    prev = undefined;
   } else if (h.kind === 'read') {
    const gain = typeof h.chapters === 'number' && Number.isFinite(h.chapters) ? Math.max(0,h.chapters) : prev === undefined ? 1 : Math.max(0,h.chap-prev);
    if (gain > 0) out.push({ ts: h.ts, chapters: gain });
    prev = h.chap;
   } else if (h.kind === 'adjust') prev = h.chap;
  }
 }
 return out;
}
export function chaptersSince(events: ReadEvent[], since: number) { return Math.round(events.filter(e => e.ts >= since).reduce((s, e) => s + e.chapters, 0) * 10) / 10; }
// Consecutive days with reading, ending today (or yesterday, so the streak survives until the day is over).
export function readingStreak(events: ReadEvent[], now = Date.now()) {
 const days = new Set(events.map(e => dayKey(e.ts)));
 let cursor = days.has(dayKey(now)) ? now : now - DAY;
 let streak = 0;
 while (days.has(dayKey(cursor))) { streak++; cursor -= DAY; }
 return streak;
}
export function startOfWeek(now = Date.now()) { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); }
export function startOfMonth(now = Date.now()) { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(1); return d.getTime(); }
export function recentlyFinished(titles: Title[], limit = 5) { return titles.filter(t => t.status === 'completed' && t.completedAt).sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)).slice(0, limit); }
export const BACKUP_REMINDER_DAYS = 7;
// null = never backed up.
export function daysSinceBackup(lastBackupAt: number | undefined, now = Date.now()) { return lastBackupAt ? Math.floor((now - lastBackupAt) / DAY) : null; }
export function needsBackupReminder(lastBackupAt: number | undefined, titleCount: number, now = Date.now()) { const d = daysSinceBackup(lastBackupAt, now); return titleCount > 0 && (d === null || d >= BACKUP_REMINDER_DAYS); }

const round1 = (n: number) => Math.round(n * 10) / 10;
export interface WeekBar { start: number; chapters: number }
// Chapters read in each of the last `weeks` weeks (Monday to Sunday), oldest first, the current week last.
export function weeklyChapters(events: ReadEvent[], weeks = 8, now = Date.now()): WeekBar[] {
 const thisWeek = new Date(startOfWeek(now));
 const out: WeekBar[] = [];
 for (let i = weeks - 1; i >= 0; i--) {
  const from = new Date(thisWeek); from.setDate(from.getDate() - 7 * i);
  const to = new Date(from); to.setDate(to.getDate() + 7);
  out.push({ start: from.getTime(), chapters: round1(events.filter(e => e.ts >= from.getTime() && e.ts < to.getTime()).reduce((sum, e) => sum + e.chapters, 0)) });
 }
 return out;
}
// Longest run of consecutive reading days ever recorded.
export function longestStreak(events: ReadEvent[]) {
 const days = [...new Set(events.map(e => { const d = new Date(e.ts); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }))].sort((a, b) => a - b);
 let best = 0, run = 0, prev: number | undefined;
 for (const d of days) { run = prev !== undefined && d - prev === DAY ? run + 1 : 1; best = Math.max(best, run); prev = d; }
 return best;
}
export interface GoalProgress { goal: number; done: number; left: number; pct: number; reached: boolean }
// null when no goal is set.
export function goalProgress(done: number, goal: number | undefined): GoalProgress | null {
 if (!goal || !Number.isFinite(goal) || goal <= 0) return null;
 return { goal, done, left: Math.max(0, round1(goal - done)), pct: Math.min(100, Math.round((done / goal) * 100)), reached: done >= goal };
}
export function weeklyGoalOf(settings: Record<string, unknown>): number {
 const g = settings['weeklyGoal'];
 return typeof g === 'number' && Number.isFinite(g) && g > 0 ? Math.min(1000, Math.round(g)) : 0;
}
