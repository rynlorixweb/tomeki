import { describe, expect, it } from "vitest";
import { emptyTitle, type ChapterLink, type Title } from "@/lib/library-types";
import {
  isChapterRead,
  markPreviousChaptersRead,
  setChapterBookmarked,
  setChapterRead,
} from "@/lib/chapter-rules";
import { changeProgress, readingProgress } from "@/lib/library-rules";
import { finishChapter, isFinalChapter, readingTarget } from "@/lib/reading-flow";
import { readEvents } from "@/lib/reading-stats";

const chapter = (chap: number, patch: Partial<ChapterLink> = {}): ChapterLink => ({
  id: `chapter-${chap}`,
  chap,
  url: `https://example.com/chapter/${chap}`,
  ...patch,
});
const title = (patch: Partial<Title> = {}): Title => ({
  ...emptyTitle(),
  name: "A title",
  status: "reading",
  progress: { chap: 2, ts: 5 },
  latest: { chap: 10, ts: 5 },
  chapterLinks: [chapter(2), chapter(3), chapter(10)],
  ...patch,
});

describe("saved chapter states", () => {
  it("preserves legacy inference while respecting explicit unread flags and chapter zero", () => {
    const legacy = title();
    expect(isChapterRead(legacy, chapter(2))).toBe(true);
    expect(isChapterRead(legacy, chapter(2, { read: false }))).toBe(false);
    expect(isChapterRead(legacy, chapter(3, { read: true }))).toBe(true);
    expect(isChapterRead(emptyTitle(), chapter(0))).toBe(false);
    expect(isChapterRead(legacy, chapter(-1, { label: "Extra" }))).toBe(false);
  });

  it("materializes previous states before a manual high-water advance without inventing activity", () => {
    const before = title({ history: [{ ts: 5, chap: 2, kind: "read" }], lastReadAt: 5 });
    const saved = setChapterRead(before, "chapter-10", true, 100);

    expect(saved.chapterLinks?.map((item) => item.read)).toEqual([true, false, true]);
    expect(saved.progress).toEqual({ chap: 10, ts: 100 });
    expect(saved.updatedAt).toBe(100);
    expect(saved.history).toBe(before.history);
    expect(saved.lastReadAt).toBe(5);
    expect(saved.startedAt).toBeUndefined();
    expect(saved.chapterLinks?.every((item) => item.readAt === undefined)).toBe(true);
    expect(before.chapterLinks?.every((item) => item.read === undefined)).toBe(true);
  });

  it("keeps the cursor and old reading dates when a chapter is marked unread, reopening a completed title", () => {
    const before = title({
      status: "completed",
      completedAt: 8,
      progress: { chap: 10, ts: 5 },
      chapterLinks: [chapter(3, { read: true, readAt: 7 }), chapter(10, { read: true })],
    });
    const saved = setChapterRead(before, "chapter-3", false, 100);

    expect(saved).toMatchObject({ status: "reading", progress: { chap: 10, ts: 5 } });
    expect(saved.completedAt).toBeUndefined();
    expect(saved.chapterLinks?.[0]).toMatchObject({ read: false, readAt: 7 });
    expect(readingProgress(saved).caughtUp).toBe(false);
    expect(readingTarget(saved).chapterId).toBe("chapter-3");
    expect(saved.history).toBe(before.history);
  });

  it("changes a bookmark without changing reading state or imported metadata", () => {
    const before = title({
      chapterLinks: [
        chapter(2, {
          read: true,
          readAt: 7,
          lastPageRead: 11,
          name: "The beginning",
          importedSourceOrder: 12,
        }),
      ],
    });
    const saved = setChapterBookmarked(before, "chapter-2", true, 100);

    expect(saved.chapterLinks?.[0]).toEqual({ ...before.chapterLinks?.[0], bookmarked: true });
    expect(saved.progress).toBe(before.progress);
    expect(saved.history).toBe(before.history);
    expect(saved.status).toBe(before.status);
    expect(saved.updatedAt).toBe(100);
  });

  it("marks only earlier known numbered rows, preserving fractions, variants and specials", () => {
    const before = title({
      progress: { chap: 0, ts: 5 },
      chapterLinks: [
        chapter(1),
        chapter(3.5),
        chapter(5),
        chapter(5, { id: "other-five", lang: "ja" }),
        chapter(10),
        chapter(-1, { label: "Extra", bookmarked: true }),
      ],
    });
    const saved = markPreviousChaptersRead(before, "chapter-5", 100);

    expect(saved.chapterLinks?.map((item) => item.read)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(saved.chapterLinks?.map((item) => item.id)).toEqual(
      before.chapterLinks?.map((item) => item.id),
    );
    expect(saved.progress?.chap).toBe(3.5);
    expect(saved.history).toEqual([]);
    expect(saved.lastReadAt).toBeUndefined();
    expect(saved.chapterLinks?.every((item) => item.readAt === undefined)).toBe(true);
    expect(saved.chapterLinks?.at(-1)?.bookmarked).toBe(true);
  });

  it("rejects removed rows and does not treat named extras as an ordered chapter range", () => {
    const saved = title({ chapterLinks: [chapter(-1, { label: "Extra" })] });
    expect(() => setChapterRead(saved, "removed", true)).toThrow(/no longer exists/);
    expect(() => setChapterBookmarked(saved, "removed", true)).toThrow(/no longer exists/);
    expect(() => markPreviousChaptersRead(saved, "removed")).toThrow(/no longer exists/);
    expect(() => markPreviousChaptersRead(saved, "chapter--1")).toThrow(/numbered/);
  });

  it("does not credit a manual high-water advance when the next aggregate step is saved", () => {
    const before = title({
      latest: { chap: 12, ts: 5 },
      history: [{ ts: 5, chap: 2, kind: "read" }],
    });
    const catalogued = setChapterRead(before, "chapter-10", true, 100);
    const saved = changeProgress(catalogued, 11, 200);

    expect(saved.chapterLinks?.map((item) => item.read)).toEqual([true, true, true]);
    expect(readEvents([saved])).toEqual([
      { ts: 5, chapters: 1 },
      { ts: 200, chapters: 1 },
    ]);
  });

  it("lets an explicit aggregate cursor reset numbered flags while retaining chapter metadata", () => {
    const saved = changeProgress(
      title({
        progress: { chap: 10, ts: 5 },
        chapterLinks: [
          chapter(2, { read: false, bookmarked: true, readAt: 4 }),
          chapter(10, { read: true }),
        ],
      }),
      2,
      100,
    );
    expect(saved.chapterLinks).toEqual([
      chapter(2, { read: true, bookmarked: true, readAt: 4 }),
      chapter(10, { read: false }),
    ]);
    expect(saved.history.at(-1)?.kind).toBe("adjust");
    expect(readEvents([saved])).toEqual([]);
  });
});

describe("reading saved chapters", () => {
  it("identifies one same-number variant and never credits it twice", () => {
    const before = title({
      chapterLinks: [
        chapter(10, { read: false }),
        chapter(10, { id: "variant", read: false, lang: "ja" }),
      ],
    });
    const saved = finishChapter(before, 10, 100, "variant");
    expect(saved.chapterLinks?.map((item) => item.read)).toEqual([false, true]);
    expect(saved.chapterLinks?.[1]).toMatchObject({ readAt: 100, lang: "ja" });
    const repeated = finishChapter(saved, 10, 200, "variant");
    expect(repeated.history).toEqual(saved.history);
    expect(repeated.chapterLinks?.[1]?.readAt).toBe(100);
    expect(readEvents([repeated])).toEqual([{ ts: 100, chapters: 1 }]);
  });

  it("records a named extra without inventing numeric progress or completing an ongoing title", () => {
    const before = title({ chapterLinks: [chapter(-1, { label: "Extra", read: false })] });
    const saved = finishChapter(before, null, 100, "chapter--1");
    expect(saved.progress).toBe(before.progress);
    expect(saved.chapterLinks?.[0]).toMatchObject({ read: true, readAt: 100 });
    expect(saved.history.at(-1)).toMatchObject({
      kind: "chapter-read",
      chapterId: "chapter--1",
      chapterLabel: "Extra",
      chapters: 1,
    });
    expect({ ...saved, chapterLinks: [] }.history.at(-1)?.chapterLabel).toBe("Extra");
    expect(saved.status).toBe("reading");
    expect(saved.completedAt).toBeUndefined();
  });

  it("rejects a removed or changed chapter instead of saving an outdated completion prompt", () => {
    expect(() => finishChapter(title(), 3, 100, "removed")).toThrow(/no longer exists/);
    expect(() => finishChapter(title(), 4, 100, "chapter-3")).toThrow(/changed/);
    expect(() => finishChapter(title(), null, 100)).toThrow(/Choose a saved chapter/);
  });

  it("completes a finished series when the last unread gap closes, with prompt eligibility matching the save", () => {
    const before = title({
      pubStatus: "completed",
      progress: { chap: 10, ts: 5 },
      chapterLinks: [chapter(3, { read: false }), chapter(10, { read: true })],
    });
    expect(isFinalChapter(before, 3, "chapter-3")).toBe(true);
    expect(finishChapter(before, 3, 100, "chapter-3")).toMatchObject({
      status: "completed",
      completedAt: 100,
    });
    expect(isFinalChapter({ ...before, pubStatus: "ongoing" }, 3, "chapter-3")).toBe(false);
    expect(finishChapter({ ...before, pubStatus: "ongoing" }, 3, 100, "chapter-3").status).toBe(
      "reading",
    );
  });

  it("does not promise completion while a same-number variant remains unread", () => {
    const before = title({
      pubStatus: "completed",
      chapterLinks: [chapter(10, { read: false }), chapter(10, { id: "variant", read: false })],
    });
    expect(isFinalChapter(before, 10, "chapter-10")).toBe(false);
    expect(isFinalChapter(before, 10)).toBe(false);
    expect(finishChapter(before, 10, 100, "chapter-10").status).toBe("reading");
  });

  it("does not treat an earlier raw-number confirmation as the final chapter", () => {
    const before = title({
      pubStatus: "completed",
      progress: { chap: 10, ts: 5 },
      chapterLinks: [],
    });
    expect(isFinalChapter(before, 2)).toBe(false);
    expect(finishChapter(before, 2, 100)).toMatchObject({
      status: "reading",
      progress: { chap: 10 },
    });
  });

  it("does not lower the statistics baseline when an old raw-number confirmation arrives", () => {
    const before = title({
      progress: { chap: 10, ts: 5 },
      latest: { chap: 12, ts: 5 },
      chapterLinks: [],
      history: [{ ts: 5, chap: 10, kind: "read" }],
    });
    const confirmed = finishChapter(before, 2, 100);
    const saved = changeProgress(confirmed, 11, 200);
    expect(confirmed.progress?.chap).toBe(10);
    expect(readEvents([saved])).toEqual([
      { ts: 5, chapters: 1 },
      { ts: 200, chapters: 1 },
    ]);
  });
});
