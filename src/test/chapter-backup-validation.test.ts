import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { normalizeImportedChapterLinks } from "@/lib/chapter-validation";
import { setChapterRead } from "@/lib/chapter-rules";
import { exportLibrary, importLibrary, initialize, LibraryDB } from "@/lib/library-db";
import { parseBackup } from "@/lib/library-rules";
import { emptyTitle } from "@/lib/library-types";

const databases: LibraryDB[] = [];
afterEach(async () => {
  for (const db of databases) await db.delete();
  databases.length = 0;
});

function backup(chapterLinks: unknown) {
  return {
    app: "tomeki",
    version: 1,
    titles: [
      {
        ...emptyTitle(),
        id: "title",
        name: "A title",
        chapterLinks,
        history: [{ ts: 100, chap: 0.5, kind: "read", customHistory: "keep" }],
      },
    ],
    sources: [],
    settings: {},
    imgs: {},
  };
}

describe("chapter backup compatibility", () => {
  it("round-trips chapter inventory and explicit read states without links or invented history", async () => {
    const chapters = [
      {
        id: "read",
        chap: 1,
        name: "The beginning",
        read: true,
        bookmarked: true,
        readAt: 150,
        lastPageRead: 4,
        custom: { sourceId: "9223372036854775807" },
      },
      { id: "unread", chap: 2, read: false, bookmarked: false, lastPageRead: 0 },
      { id: "legacy", chap: 3.5, url: "https://example.com/chapter/3.5", lang: "en" },
      { id: "special", chap: -1, label: "Bonus", bookmarked: true },
    ];
    const input = backup(chapters);
    const preview = parseBackup(JSON.stringify(input));
    expect(preview.backup.titles[0]?.chapterLinks).toEqual(chapters);
    expect(preview.warnings).toEqual([]);

    const db = new LibraryDB(`chapter-backup-${crypto.randomUUID()}`);
    databases.push(db);
    await initialize(db);
    await importLibrary(preview.backup, "skip", false, db);
    const output = await exportLibrary(db);
    const reparsed = parseBackup(JSON.stringify(output));

    expect(reparsed.backup.titles[0]?.chapterLinks).toEqual(chapters);
    expect(reparsed.backup.titles[0]?.history).toEqual(input.titles[0]?.history);
    expect(reparsed.backup.titles[0]?.["originalImportRecord"]).toBeUndefined();
    expect(reparsed.backup.titles[0]?.chapterLinks?.[1]).not.toHaveProperty("readAt");
    expect(reparsed.backup.titles[0]?.chapterLinks?.[2]).not.toHaveProperty("read");
  });

  it("keeps chapter rows when optional state is malformed and exports their original values", async () => {
    const chapters = [
      {
        id: "chapter",
        chap: 1,
        url: "https://example.com/1",
        name: {},
        read: "false",
        bookmarked: 1,
        readAt: -1,
        lastPageRead: 1.5,
        custom: { keep: true },
      },
      { id: "invalid-core", chap: 2, url: {} },
    ];
    const input = backup(chapters);
    const preview = parseBackup(JSON.stringify(input));
    const normalized = [
      { id: "chapter", chap: 1, url: "https://example.com/1", custom: { keep: true } },
    ];
    expect(preview.backup.titles[0]?.chapterLinks).toEqual(normalized);
    expect(preview.backup.titles[0]?.["originalImportRecord"]).toEqual(input.titles[0]);
    expect(preview.warnings.join(" ")).toContain("chapterLinks");

    const db = new LibraryDB(`chapter-backup-malformed-${crypto.randomUUID()}`);
    databases.push(db);
    await initialize(db);
    await importLibrary(preview.backup, "skip", false, db);
    const output = await exportLibrary(db);
    expect(output.titles[0]?.chapterLinks).toEqual(normalized);
    expect(output.titles[0]?.history).toEqual(input.titles[0]?.history);
    expect(output.titles[0]?.["originalImportRecord"]).toEqual(input.titles[0]);
  });

  it("repairs duplicate IDs without collisions and keeps them stable through export and re-import", async () => {
    const chapters = [
      { id: "same", chap: 1, read: false },
      { id: "same", chap: 2, read: false, custom: "keep" },
      { id: "same:import:1", chap: 3, read: false },
      { id: "same", chap: 4, read: false },
      { id: "same:import:3", chap: 5, read: false },
    ];
    const base = backup(chapters);
    const input = {
      ...base,
      titles: [
        {
          ...base.titles[0],
          history: [
            ...base.titles[0]!.history,
            { ts: 150, chap: 1, kind: "chapter-read", chapterId: "same", chapters: 1 },
          ],
        },
      ],
    };
    const preview = parseBackup(JSON.stringify(input));
    const title = preview.backup.titles[0]!;
    expect(title.chapterLinks?.map((chapter) => chapter.id)).toEqual([
      "same",
      "same:import:2",
      "same:import:1",
      "same:import:4",
      "same:import:3",
    ]);
    expect(title.chapterLinks?.[1]?.["custom"]).toBe("keep");
    expect(title["originalImportRecord"]).toEqual(input.titles[0]);
    expect(preview.warnings.join(" ")).toContain("chapterLinks");
    expect(
      setChapterRead(title, "same:import:2", true, 200).chapterLinks?.map(
        (chapter) => chapter.read,
      ),
    ).toEqual([false, true, false, false, false]);
    expect(title.history).toEqual(input.titles[0]?.history);

    const db = new LibraryDB(`chapter-backup-ids-${crypto.randomUUID()}`);
    databases.push(db);
    await initialize(db);
    await importLibrary(preview.backup, "skip", false, db);
    const output = await exportLibrary(db);
    const reparsed = parseBackup(JSON.stringify(output));
    expect(reparsed.backup.titles[0]?.chapterLinks).toEqual(title.chapterLinks);
    expect(reparsed.backup.titles[0]?.history).toEqual(input.titles[0]?.history);
    expect(reparsed.backup.titles[0]?.["originalImportRecord"]).toEqual(input.titles[0]);
    expect(reparsed.warnings).toEqual([]);
    expect(normalizeImportedChapterLinks(chapters).chapterLinks).toEqual(title.chapterLinks);
    expect(chapters.map((chapter) => chapter.id)).toEqual([
      "same",
      "same",
      "same:import:1",
      "same",
      "same:import:3",
    ]);
  });

  it("retains malformed imported reading metadata while exporting usable records without invented history", async () => {
    const importedReading = {
      source: "kuroha",
      custom: { keep: true },
      position: {
        chapterId: "9223372036854775807",
        page: "4",
        scroll: 0.5,
        updatedAt: -1,
        custom: "position",
      },
      bookmarks: [
        {
          chapterId: "9223372036854775807",
          page: 4,
          pageId: {},
          imageUrl: "https://example.com/page",
          percent: 2,
          custom: "bookmark",
        },
        { chapterId: "other", page: 1.5 },
      ],
      history: [
        {
          url: "https://example.com/1",
          lastRead: 100,
          readDuration: -1,
          chapterId: 1,
          custom: "history",
        },
        { url: {}, lastRead: 200 },
      ],
    };
    const base = backup([{ id: "chapter", chap: 1 }]);
    const input = { ...base, titles: [{ ...base.titles[0], importedReading }] };
    const normalized = {
      source: "kuroha",
      custom: { keep: true },
      position: { chapterId: "9223372036854775807", scroll: 0.5, custom: "position" },
      bookmarks: [
        {
          chapterId: "9223372036854775807",
          page: 4,
          imageUrl: "https://example.com/page",
          custom: "bookmark",
        },
      ],
      history: [{ url: "https://example.com/1", lastRead: 100, custom: "history" }],
    };
    const preview = parseBackup(JSON.stringify(input));
    expect(preview.backup.titles[0]?.importedReading).toEqual(normalized);
    expect(preview.backup.titles[0]?.history).toEqual(base.titles[0]?.history);
    expect(preview.backup.titles[0]?.["originalImportRecord"]).toEqual(input.titles[0]);
    expect(preview.warnings.join(" ")).toContain("importedReading");

    const db = new LibraryDB(`chapter-backup-imported-reading-${crypto.randomUUID()}`);
    databases.push(db);
    await initialize(db);
    await importLibrary(preview.backup, "skip", false, db);
    const output = await exportLibrary(db);
    const reparsed = parseBackup(JSON.stringify(output));
    expect(reparsed.backup.titles[0]?.importedReading).toEqual(normalized);
    expect(reparsed.backup.titles[0]?.history).toEqual(base.titles[0]?.history);
    expect(reparsed.backup.titles[0]?.["originalImportRecord"]).toEqual(input.titles[0]);
    expect(reparsed.warnings).toEqual([]);
  });

  it.each([{ source: ["kuroha"] }, { source: { toString: 1 } }])(
    "safely retains a malformed imported reading source %j",
    ({ source }) => {
      const base = backup([]);
      const input = {
        ...base,
        titles: [{ ...base.titles[0], importedReading: { source, custom: "keep" } }],
      };
      const preview = parseBackup(JSON.stringify(input));
      expect(preview.backup.titles[0]?.importedReading).toBeUndefined();
      expect(preview.backup.titles[0]?.["originalImportRecord"]).toEqual(input.titles[0]);
      expect(preview.warnings.join(" ")).toContain("importedReading");
    },
  );

  it("round-trips a special chapter completion using its ID without turning it into numeric progress", () => {
    const base = backup([{ id: "special", chap: -1, label: "Afterword", read: true, readAt: 200 }]);
    const history = [
      ...base.titles[0]!.history,
      {
        ts: 200,
        chap: 0.5,
        kind: "chapter-read",
        chapterId: "special",
        chapters: 1,
        custom: "keep",
      },
    ];
    const input = {
      ...base,
      titles: [{ ...base.titles[0], progress: { chap: 0.5, ts: 100 }, history }],
    };
    const preview = parseBackup(JSON.stringify(input));
    const reparsed = parseBackup(JSON.stringify(preview.backup));
    expect(reparsed.backup.titles[0]?.history).toEqual(history);
    expect(reparsed.backup.titles[0]?.progress).toEqual(input.titles[0]?.progress);
    expect(reparsed.warnings).toEqual([]);
  });

  it("leaves legacy links, decimal chapters, special labels and duplicate chapter numbers intact", () => {
    const chapters = [
      { id: "english", chap: 2.5, url: "https://example.com/en/2.5", lang: "en", custom: [1] },
      { id: "japanese", chap: 2.5, url: "https://example.com/ja/2.5", lang: "ja" },
      { id: "extra", chap: -1, label: "Afterword", url: "https://example.com/extra" },
    ];
    expect(normalizeImportedChapterLinks(chapters)).toEqual({
      chapterLinks: chapters,
      malformed: false,
    });
  });

  it("preserves explicit false and zero values and leaves absent state absent", () => {
    const chapters = [
      {
        id: "known",
        chap: 0,
        name: "",
        read: false,
        bookmarked: false,
        readAt: 0,
        lastPageRead: 0,
      },
      { id: "unknown", chap: 1 },
    ];
    expect(normalizeImportedChapterLinks(chapters)).toEqual({
      chapterLinks: chapters,
      malformed: false,
    });
  });

  it.each([
    ["name", {}],
    ["read", "false"],
    ["bookmarked", 1],
    ["readAt", -1],
    ["readAt", Infinity],
    ["readAt", 8.64e15 + 1],
    ["lastPageRead", -1],
    ["lastPageRead", 0.5],
    ["lastPageRead", Number.MAX_SAFE_INTEGER + 1],
  ])("strips malformed %s without mutating the original chapter", (field, value) => {
    const raw = { id: "chapter", chap: 1, [field as string]: value, custom: "keep" };
    const before = { ...raw };
    const result = normalizeImportedChapterLinks([raw]);
    expect(result).toEqual({
      chapterLinks: [{ id: "chapter", chap: 1, custom: "keep" }],
      malformed: true,
    });
    expect(raw).toEqual(before);
  });

  it("rejects malformed core records while keeping recoverable inventory", () => {
    const valid = { id: "valid", chap: 1 };
    const result = normalizeImportedChapterLinks([
      null,
      [],
      "chapter",
      { id: 1, chap: 1 },
      { id: "negative", chap: -2 },
      { id: "infinite", chap: Infinity },
      { id: "special", chap: -1, label: " " },
      { id: "url", chap: 2, url: {} },
      { id: "language", chap: 3, lang: [] },
      { id: "label", chap: 4, label: {} },
      valid,
    ]);
    expect(result).toEqual({ chapterLinks: [valid], malformed: true });
  });

  it("keeps omitted inventory optional and normalizes malformed collections", () => {
    expect(normalizeImportedChapterLinks(undefined)).toEqual({
      chapterLinks: undefined,
      malformed: false,
    });
    for (const raw of [null, {}, "chapters", 1]) {
      expect(normalizeImportedChapterLinks(raw)).toEqual({ chapterLinks: [], malformed: true });
    }
  });
});
