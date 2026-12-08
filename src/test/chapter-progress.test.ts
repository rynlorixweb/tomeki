import { describe, expect, it } from "vitest";
import { emptyTitle, type ChapterLink, type Title } from "@/lib/library-types";
import { readingProgress } from "@/lib/library-rules";
import { finishChapter, readingTarget, resumeTitles } from "@/lib/reading-flow";
import { readEvents } from "@/lib/reading-stats";

const chapter = (chap: number, read: boolean): ChapterLink => ({
  id: `chapter-${chap}`,
  chap,
  url: `https://example.com/chapter/${chap}`,
  read,
});
const title = (patch: Partial<Title> = {}): Title => ({
  ...emptyTitle(),
  status: "reading",
  progress: { chap: 2, ts: 5 },
  latest: { chap: 10, ts: 5 },
  chapterLinks: [chapter(2, true), chapter(3, false), chapter(10, false)],
  ...patch,
});

describe("individual chapter progress", () => {
  it("finishes only the actual chapter and records one read, preserving unread gaps", () => {
    const before = title();
    const saved = finishChapter(before, 10, 100, "chapter-10");

    expect(saved.chapterLinks?.map((link) => link.read)).toEqual([true, false, true]);
    expect(saved.progress?.chap).toBe(10);
    expect(saved.history).toEqual([
      { ts: 100, chap: 10, kind: "chapter-read", chapterId: "chapter-10", chapters: 1 },
    ]);
    expect(readEvents([saved])).toEqual([{ ts: 100, chapters: 1 }]);
    expect(before.chapterLinks?.map((link) => link.read)).toEqual([true, false, false]);
  });

  it("does not complete a published-finished title while an earlier known chapter is unread", () => {
    const saved = finishChapter(title({ pubStatus: "completed" }), 10, 100, "chapter-10");
    expect(saved.status).toBe("reading");
    expect(saved.completedAt).toBeUndefined();
    expect(readingProgress(saved).caughtUp).toBe(false);
  });

  it("revisits an explicit unread chapter below the high-water mark", () => {
    const saved = title({
      pubStatus: "completed",
      progress: { chap: 10, ts: 5 },
      chapterLinks: [chapter(2, true), chapter(3, false), chapter(10, true)],
    });
    expect(readingProgress(saved).caughtUp).toBe(false);
    expect(readingTarget(saved)).toEqual({
      url: "https://example.com/chapter/3",
      chap: 3,
      chapterId: "chapter-3",
    });
    expect(resumeTitles([saved])).toEqual([saved]);
  });

  it("does not make a URL or a chapter confirmation target for an inventory row without a link", () => {
    const saved = title({
      url: "https://example.com/series",
      chapterLinks: [{ id: "no-link", chap: 3, read: false }],
    });
    expect(readingTarget(saved)).toEqual({ url: "https://example.com/series", chap: null });
  });
});

describe("chapter activity statistics", () => {
  it("counts actual chapter events individually rather than the numeric gap", () => {
    const saved = title({
      history: [
        { ts: 10, chap: 2, kind: "read" },
        { ts: 20, chap: 10, kind: "chapter-read", chapterId: "chapter-10", chapters: 1 },
        { ts: 30, chap: 11, kind: "read" },
      ],
    });
    expect(readEvents([saved])).toEqual([
      { ts: 10, chapters: 1 },
      { ts: 20, chapters: 1 },
      { ts: 30, chapters: 1 },
    ]);
  });

  it("does not count imported activity or use it to infer a later reading gain", () => {
    expect(
      readEvents([
        title({
          history: [
            { ts: 10, chap: 3, kind: "imported-history" },
            { ts: 20, chap: 10, kind: "read" },
          ],
        }),
      ]),
    ).toEqual([{ ts: 20, chapters: 1 }]);
  });
});
