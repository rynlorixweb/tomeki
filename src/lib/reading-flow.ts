import { safeUrl, type Title } from './library-types';
import { changeProgress, changeStatus, knownChapterLimit } from './library-rules';

export function isFinalChapter(title: Title, chap: number): boolean {
 const limit = knownChapterLimit(title);
 return title.pubStatus === 'completed' && limit !== undefined && chap === limit;
}

export function readingTarget(title: Title): { url: string | undefined; chap: number | null } {
 const current = title.progress?.chap ?? 0;
 const limit = knownChapterLimit(title);
 const next = limit === undefined ? current + 1 : Math.min(current + 1, limit);
 const links = (title.chapterLinks ?? []).filter(l => !l.label && l.chap >= 0 && safeUrl(l.url));
 const link = links.find(l => l.chap === next) ?? links.find(l => l.chap === current);
 if (link) return { url: safeUrl(link.url), chap: link.chap };
 // A general website URL does not identify a chapter. Only propose a number
 // when the library contains a known chapter limit.
 return { url: safeUrl(title.url), chap: limit === undefined ? null : next };
}

export function finishChapter(title: Title, chap: number, now = Date.now()): Title {
 const changed = changeProgress(title, chap, now);
 return isFinalChapter(title, chap) ? changeStatus(changed, 'completed', now) : changed;
}