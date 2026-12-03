import type { Title } from './library-types';
const DAY = 86_400_000;
function dayKey(ts: number) { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; }
export interface ReadEvent { ts: number; chapters: number }
// Each forward progress step counts the chapters gained since the previous history entry (a first entry counts as 1).
export function readEvents(titles: Title[]): ReadEvent[] {
 const out: ReadEvent[] = [];
 for (const t of titles) {
  let prev: number | undefined;
  for (const h of [...t.history].sort((a, b) => a.ts - b.ts)) {
   if (h.kind === 'read') { const gain = prev === undefined ? 1 : Math.max(0, h.chap - prev); if (gain > 0) out.push({ ts: h.ts, chapters: gain }); }
   prev = h.chap;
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
