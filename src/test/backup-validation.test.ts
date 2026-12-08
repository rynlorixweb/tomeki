import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { exportLibrary, importLibrary, initialize, LibraryDB } from "@/lib/library-db";
import {
  defaultFilters,
  filterTitles,
  knownChapterLimit,
  parseBackup,
  readingProgress,
} from "@/lib/library-rules";
import { emptyTitle, type Title } from "@/lib/library-types";
import { readingTarget } from "@/lib/reading-flow";
import { readEvents } from "@/lib/reading-stats";

const databases: LibraryDB[] = [];
afterEach(async () => {
  for (const db of databases) await db.delete();
  databases.length = 0;
});

function rawBackup(title: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return {
    app: "tomeki",
    version: 1,
    titles: [{ ...emptyTitle(), id: "imported", name: "Imported title", ...title }],
    sources: [],
    settings: {},
    imgs: {},
    ...extra,
  };
}
function parsedTitle(title: Record<string, unknown>) {
  return parseBackup(JSON.stringify(rawBackup(title))).backup.titles[0]!;
}

describe("backup runtime validation", () => {
  it("keeps valid decimal and special links while excluding malformed chapter records", () => {
    const numbered = {
      id: "chapter",
      chap: 2.5,
      url: "https://example.com/2.5",
      lang: "en",
      custom: { keep: true },
    };
    const special = { id: "extra", chap: -1, label: "Extra", url: "https://example.com/extra" };
    const chapterLinks = [
      null,
      [],
      "chapter",
      { id: "bad", chap: "3", url: "https://example.com/3" },
      { id: "bad-url", chap: 4, url: {} },
      { id: "bad-label", chap: 5, url: "", label: {} },
      numbered,
      special,
    ];
    const raw = rawBackup({ chapterLinks });
    const result = parseBackup(JSON.stringify(raw));
    const title = result.backup.titles[0]!;
    expect(() => knownChapterLimit(title)).not.toThrow();
    expect(title.chapterLinks).toEqual([numbered, special]);
    expect(knownChapterLimit(title)).toBe(2.5);
    expect(readingTarget(title)).toEqual({ url: numbered.url, chap: numbered.chap, chapterId: numbered.id });
    expect(title["originalImportRecord"]).toEqual(raw.titles[0]);
    expect(result.rejected).toBe(0);
    expect(result.warnings.join(" ")).toContain("chapterLinks");
  });

  it("keeps valid history and prevents malformed records from crashing reading statistics", () => {
    const first = { ts: 100, chap: 2, kind: "read", imported: true };
    const last = { ts: 200, chap: 3.5, kind: "read" };
    const history = [
      null,
      [],
      { ts: 150, chap: "3", kind: "read" },
      { ts: {}, chap: 3, kind: "read" },
      { ts: 160, chap: 3, kind: {} },
      first,
      last,
    ];
    const title = parsedTitle({ history });
    expect(() => readEvents([title])).not.toThrow();
    expect(title.history).toEqual([first, last]);
    expect(readEvents([title])).toEqual([
      { ts: 100, chapters: 1 },
      { ts: 200, chapters: 1.5 },
    ]);
    expect(title["originalImportRecord"]).toMatchObject({ history });
  });

  it.each(["progress", "latest"] as const)(
    "normalizes malformed %s points without losing extension data",
    (field) => {
      for (const point of [
        null,
        false,
        [],
        "4",
        { chap: {}, ts: 50, extra: "keep" },
        { chap: -1, ts: 50 },
      ]) {
        const title = parsedTitle({ [field]: point });
        expect(title[field]?.chap).toBe(0);
        expect(readingProgress(title).ratio).toBe(0);
        expect(title["originalImportRecord"]).toMatchObject({ [field]: point });
        if (point && typeof point === "object" && "extra" in point)
          expect(title[field]?.["extra"]).toBe("keep");
      }
      const title = parsedTitle({ [field]: { chap: 4.5, ts: "yesterday", extra: "keep" } });
      expect(title[field]).toEqual({ chap: 4.5, ts: 0, extra: "keep" });
    },
  );

  it("removes malformed display fields and keeps release-date sorting usable", () => {
    const invalid = parsedTitle({
      author: {},
      releaseDate: {},
      lang: [],
      rating: "five",
      coverRef: {},
      coverUrl: {},
      url: {},
      siteId: {},
      lastReadAt: "yesterday",
      startedAt: [],
      completedAt: {},
    });
    const valid: Title = { ...emptyTitle(), id: "valid", name: "Valid", releaseDate: "2027-01-01" };
    expect(() =>
      filterTitles([valid, invalid], { ...defaultFilters, sort: "releaseDate" }, true),
    ).not.toThrow();
    for (const field of [
      "author",
      "releaseDate",
      "lang",
      "rating",
      "coverRef",
      "coverUrl",
      "url",
      "siteId",
      "lastReadAt",
      "startedAt",
      "completedAt",
    ])
      expect(invalid[field]).toBeUndefined();
    expect(invalid["originalImportRecord"]).toMatchObject({ author: {}, releaseDate: {} });
  });

  it("normalizes overflowing JSON numbers before progress and date calculations", () => {
    const text = JSON.stringify(
      rawBackup({
        progress: { chap: "overflow", ts: 0 },
        latest: { chap: "overflow", ts: 0 },
        createdAt: "overflow",
        updatedAt: "overflow",
      }),
    ).replaceAll('"overflow"', "1e309");
    const title = parseBackup(text).backup.titles[0]!;
    expect(title).toMatchObject({
      progress: { chap: 0 },
      latest: { chap: 0 },
      createdAt: 0,
      updatedAt: 0,
    });
    expect(readingProgress(title)).toMatchObject({ read: 0, total: 0, ratio: 0 });
  });

  it("imports valid data alongside malformed tags and settings and preserves the originals on export", async () => {
    const tags = [
      null,
      { id: "bad", name: {} },
      { id: [], name: "Invalid" },
      { id: "valid-tag", name: "Custom" },
    ];
    const settings = {
      layout: {},
      density: [],
      showMature: "false",
      hideMatureCovers: null,
      lastBackupAt: {},
      weeklyGoal: {},
      customPreference: { keep: true },
    };
    const raw = rawBackup(
      {
        author: {},
        tags: ["Custom"],
        chapterLinks: [null],
        history: [null],
        customTitle: { keep: true },
      },
      { tags, settings, customBackup: { keep: true } },
    );
    const result = parseBackup(JSON.stringify(raw));
    const db = new LibraryDB(`backup-validation-${crypto.randomUUID()}`);
    databases.push(db);
    await initialize(db);
    await expect(importLibrary(result.backup, "skip", false, db)).resolves.toMatchObject({
      added: 1,
    });
    const output = await exportLibrary(db);
    expect(output.tags).toContainEqual({ id: "valid-tag", name: "Custom" });
    expect(output.settings).toMatchObject({
      layout: "grid",
      density: "comfortable",
      showMature: true,
      hideMatureCovers: true,
      customPreference: { keep: true },
    });
    expect(output.settings["lastBackupAt"]).toBeUndefined();
    expect(output.settings["weeklyGoal"]).toBeUndefined();
    expect(output["originalImportTags"]).toEqual(tags);
    expect(output["originalImportSettings"]).toEqual(settings);
    expect(output["customBackup"]).toEqual({ keep: true });
    expect(output.titles[0]?.["customTitle"]).toEqual({ keep: true });
    expect(output.titles[0]?.["originalImportRecord"]).toEqual(raw.titles[0]);
  });

  it("accepts sparse legacy records and preserves unknown valid scalar values", () => {
    const raw = {
      app: "mangashelf",
      version: 1,
      titles: [
        {
          id: "legacy",
          name: "Legacy",
          status: "custom-status",
          type: "custom-type",
          pubStatus: "custom-publication",
          custom: 42,
        },
      ],
    };
    const result = parseBackup(JSON.stringify(raw));
    expect(result.rejected).toBe(0);
    expect(result.backup.titles[0]).toMatchObject({
      ...raw.titles[0],
      history: [],
      tags: [],
      altNames: [],
      categories: [],
    });
    expect(result.backup.titles[0]?.["originalImportRecord"]).toBeUndefined();
    expect(result.warnings).toEqual([]);
  });

  it("replaces non-array collections with safe defaults while retaining the raw values", () => {
    const raw = rawBackup(
      {
        altNames: {},
        tags: 1,
        categories: null,
        history: {},
        chapterLinks: 1,
        tagIds: [null, "tag"],
      },
      { tags: {} },
    );
    const result = parseBackup(JSON.stringify(raw));
    expect(result.backup.titles[0]).toMatchObject({
      altNames: [],
      tags: [],
      categories: [],
      history: [],
      chapterLinks: [],
      tagIds: ["tag"],
    });
    expect(result.backup.tags).toEqual([]);
    expect(result.backup.titles[0]?.["originalImportRecord"]).toEqual(raw.titles[0]);
    expect(result.backup["originalImportTags"]).toEqual({});
  });
});
