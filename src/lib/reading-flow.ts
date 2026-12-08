import { safeUrl, sortChapterLinks, type Title } from './library-types';
import { changeStatus, knownChapterLimit, readingProgress } from './library-rules';
import { hasUnreadNumberedChapters, isChapterRead, isNumberedChapter, materializeChapterReadState, setChapterRead } from './chapter-rules';

/** Whether confirming this chapter can complete the known numbered chapters of a finished series. */
export function isFinalChapter(title: Title, chap: number, chapterId?: string): boolean {
 const limit = knownChapterLimit(title);
 if (title.pubStatus!=='completed'||limit===undefined||!Number.isFinite(chap)||chap<0||chap>limit||Math.max(title.progress?.chap??0,chap)<limit) return false;
 const selected = chapterId!==undefined ? title.chapterLinks?.find(chapter=>chapter.id===chapterId) : title.chapterLinks?.find(chapter=>isNumberedChapter(chapter)&&chapter.chap===chap);
 if (chapterId!==undefined&&(!selected||!isNumberedChapter(selected)||selected.chap!==chap)) return false;
 if (!selected&&chap!==limit) return false;
 return !(title.chapterLinks??[]).some(chapter=>isNumberedChapter(chapter)&&!isChapterRead(title,chapter)&&chapter.id!==selected?.id);
}

export function readingTarget(title: Title): { url: string | undefined; chap: number | null; chapterId?: string } {
 const current = title.progress?.chap ?? 0;
 const limit = knownChapterLimit(title);
 const next = limit === undefined ? current + 1 : Math.min(current + 1, limit);
 const chapters = sortChapterLinks(title.chapterLinks??[]);
 const unread = chapters.find(chapter=>isNumberedChapter(chapter)&&!isChapterRead(title,chapter));
 if (unread) {
  const url = safeUrl(unread.url);
  return url ? {url,chap:unread.chap,chapterId:unread.id} : {url:safeUrl(title.url),chap:null};
 }
 const links = chapters.filter(chapter => isNumberedChapter(chapter) && safeUrl(chapter.url));
 const link = links.find(l => l.chap === next) ?? links.find(l => l.chap === current);
 if (link) return { url: safeUrl(link.url), chap: link.chap, chapterId:link.id };
 const special = chapters.find(chapter=>!isNumberedChapter(chapter)&&!isChapterRead(title,chapter)&&safeUrl(chapter.url));
 if (special&&(limit===undefined||!safeUrl(title.url))) return {url:safeUrl(special.url),chap:null,chapterId:special.id};
 // A general website URL does not identify a chapter. Only propose a number
 // when the library contains a known chapter limit.
 return { url: safeUrl(title.url), chap: limit === undefined ? null : next };
}

export function finishChapter(title: Title, chap: number | null, now = Date.now(), chapterId?: string): Title {
 const chapter = chapterId!==undefined ? title.chapterLinks?.find(item=>item.id===chapterId) : title.chapterLinks?.find(item=>isNumberedChapter(item)&&item.chap===chap);
 if (chapterId!==undefined && !chapter) throw new Error('This chapter no longer exists.');
 if (chapter && (isNumberedChapter(chapter)?chapter.chap:null)!==chap) throw new Error('This chapter has changed. Open it again before marking it read.');
 if (chap===null&&!chapter) throw new Error('Choose a saved chapter before marking it read.');
 if (chap!==null) {
  if (!Number.isFinite(chap)||chap<0) throw new Error('Chapter must be a number of zero or greater.');
  const limit=knownChapterLimit(title);
  if (limit!==undefined&&chap>limit) throw new Error(`This title only has ${limit} known chapters. Update its latest chapter before saving a higher number.`);
 }
 let changed: Title;
 if (chapter) {
  changed=setChapterRead(title,chapter.id,true,now);
  if (!isChapterRead(title,chapter)) {
   changed={...changed,chapterLinks:changed.chapterLinks?.map(item=>item.id===chapter.id?{...item,readAt:now}:item),lastReadAt:now,startedAt:title.startedAt??now,updatedAt:now,history:[...title.history,{ts:now,chap:chap??(title.progress?.chap??0),kind:'chapter-read',chapterId:chapter.id,...(chap===null&&chapter.label?{chapterLabel:chapter.label}:{}),chapters:1}]};
  }
 } else {
  const current=title.progress?.chap??0;
  const finished=chap!;
  // A late confirmation may describe an older chapter; preserve the cursor without creating a backwards stats baseline.
  changed={...title,...(title.chapterLinks?{chapterLinks:materializeChapterReadState(title)}:{}),progress:{...title.progress,chap:Math.max(current,finished),ts:now},lastReadAt:now,startedAt:title.startedAt??now,updatedAt:now,history:[...title.history,{ts:now,chap:finished,kind:'chapter-read',chapters:finished>current?1:0}]};
 }
 return chap!==null&&isFinalChapter(changed,chap,chapter?.id)&&!hasUnreadNumberedChapters(changed)&&changed.status!=='completed' ? changeStatus(changed,'completed',now) : changed;
}

/** The title with status moved to Reading when opening a chapter should start it; undefined when nothing needs to change. */
export function startReading(title: Title, now = Date.now()): Title | undefined {
 if (title.status === 'completed') return undefined;
 if (title.status === 'reading' && title.startedAt) return undefined;
 return changeStatus(title, 'reading', now);
}

/** The "Continue reading" row: most recently read titles that still have a chapter link to open. */
export function resumeTitles(titles: Title[], limit = 8): Title[] {
  return titles
    .filter(t => !!readingTarget(t).url && !(readingProgress(t).caughtUp && t.pubStatus === 'completed'))
    .sort((a, b) => (b.lastReadAt ?? b.updatedAt) - (a.lastReadAt ?? a.updatedAt))
    .slice(0, limit);
}
