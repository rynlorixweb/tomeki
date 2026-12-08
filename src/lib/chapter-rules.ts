import type { ChapterLink, Title } from "./library-types";

export function isNumberedChapter(chapter: ChapterLink): boolean {
  return !chapter.label && Number.isFinite(chapter.chap) && chapter.chap >= 0;
}

/** Explicit imported/edited states override the old aggregate progress cursor. */
export function isChapterRead(title: Title, chapter: ChapterLink): boolean {
  if (typeof chapter.read === "boolean") return chapter.read;
  const progress = title.progress?.chap ?? 0;
  return isNumberedChapter(chapter) && progress > 0 && chapter.chap <= progress;
}

export function hasUnreadNumberedChapters(title: Title): boolean {
  return (title.chapterLinks ?? []).some(
    (chapter) => isNumberedChapter(chapter) && !isChapterRead(title, chapter),
  );
}

/** Freeze the old inferred states before moving the cursor past other saved chapters. */
export function materializeChapterReadState(title: Title): ChapterLink[] {
  return (title.chapterLinks ?? []).map((chapter) => ({
    ...chapter,
    read: isChapterRead(title, chapter),
  }));
}

function requireChapter(title: Title, id: string): ChapterLink {
  const chapter = title.chapterLinks?.find((item) => item.id === id);
  if (!chapter) throw new Error("This chapter no longer exists.");
  return chapter;
}

export function reopenUnreadTitle(title: Title): Title {
  if (title.status !== "completed" || !hasUnreadNumberedChapters(title)) return title;
  const changed = { ...title, status: "reading" };
  delete changed.completedAt;
  return changed;
}

/** Manual chapter states describe the catalogue; they do not claim a reading session happened now. */
export function setChapterRead(title: Title, id: string, read: boolean, now = Date.now()): Title {
  const chapter = requireChapter(title, id);
  if (isChapterRead(title, chapter) === read) return title;
  const progress = title.progress?.chap ?? 0;
  const changed: Title = {
    ...title,
    chapterLinks: materializeChapterReadState(title).map((item) =>
      item.id === id ? { ...item, read } : item,
    ),
    updatedAt: now,
    ...(read && isNumberedChapter(chapter) && chapter.chap > progress
      ? { progress: { ...title.progress, chap: chapter.chap, ts: now } }
      : {}),
  };
  return reopenUnreadTitle(changed);
}

export function setChapterBookmarked(
  title: Title,
  id: string,
  bookmarked: boolean,
  now = Date.now(),
): Title {
  const chapter = requireChapter(title, id);
  if (!!chapter.bookmarked === bookmarked) return title;
  return {
    ...title,
    chapterLinks: title.chapterLinks?.map((item) =>
      item.id === id ? { ...item, bookmarked } : item,
    ),
    updatedAt: now,
  };
}

/** Only saved numbered chapters strictly before the selected row are changed. */
export function markPreviousChaptersRead(title: Title, id: string, now = Date.now()): Title {
  const selected = requireChapter(title, id);
  if (!isNumberedChapter(selected)) {
    throw new Error("Previous chapters are only available for numbered chapters.");
  }
  const previous = (title.chapterLinks ?? []).filter(
    (chapter) => isNumberedChapter(chapter) && chapter.chap < selected.chap,
  );
  if (previous.every((chapter) => isChapterRead(title, chapter))) return title;
  const progress = title.progress?.chap ?? 0;
  const highest = Math.max(progress, ...previous.map((chapter) => chapter.chap));
  const changed: Title = {
    ...title,
    chapterLinks: materializeChapterReadState(title).map((chapter) =>
      isNumberedChapter(chapter) && chapter.chap < selected.chap
        ? { ...chapter, read: true }
        : chapter,
    ),
    updatedAt: now,
    ...(highest > progress ? { progress: { ...title.progress, chap: highest, ts: now } } : {}),
  };
  return reopenUnreadTitle(changed);
}
