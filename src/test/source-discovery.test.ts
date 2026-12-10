import "fake-indexeddb/auto";
import { beforeEach, expect, it } from "vitest";
import { exportLibrary, getDB, importLibrary, LibraryDB } from "@/lib/library-db";
import { parseBackup } from "@/lib/library-rules";
import { emptyTitle } from "@/lib/library-types";
import { firstSourceChapter, saveDiscoveredTitle } from "@/lib/source-discovery";

const id = "b0b721ff-c388-4486-aa0f-c2b0bb321512";
const url = `https://mangadex.org/title/${id}`;
const manga = {
  source: "MANGADEX",
  id,
  title: "Title",
  url,
  publicUrl: url,
  cover: "https://example.org/cover.jpg",
  adult: false,
};
const chapters = [
  { id: "three", source: "MANGADEX", number: 3, label: "Chapter 3", url: "https://example.org/3" },
  { id: "two", source: "MANGADEX", number: 2, label: "Chapter 2", url: "https://example.org/2" },
];

beforeEach(async () => {
  await getDB().titles.clear();
});

it("saves metadata and chapters once under concurrent requests", async () => {
  const ids = await Promise.all(
    Array.from({ length: 3 }, () => saveDiscoveredTitle(manga, chapters, false, false)),
  );
  expect(new Set(ids).size).toBe(1);
  expect(await getDB().titles.toArray()).toMatchObject([
    {
      name: manga.title,
      url,
      coverUrl: manga.cover,
      progress: { chap: 0 },
      latest: { chap: 3 },
      chapterLinks: [
        { id: "three", chap: 3 },
        { id: "two", chap: 2 },
      ],
    },
  ]);
});

it("recognizes a manually saved MangaDex URL with a slug and preserves progress", async () => {
  const existing = {
    ...emptyTitle(),
    name: "My title",
    url: `${url}/my-title?utm_source=test`,
    progress: { chap: 26, ts: 1 },
  };
  await getDB().titles.add(existing);
  expect(await saveDiscoveredTitle(manga, chapters, false, false)).toBe(existing.id);
  expect(await getDB().titles.toArray()).toEqual([existing]);
});

it("picks the lowest readable chapter and skips unusable external links", () => {
  expect(
    firstSourceChapter([{ ...chapters[0]!, number: 1, url: "/native-only" }, ...chapters], false)
      ?.id,
  ).toBe("two");
  expect(
    firstSourceChapter([{ ...chapters[0]!, number: 1, url: "/native-only" }, ...chapters], true)
      ?.number,
  ).toBe(1);
});

it("round-trips a native title and its reader descriptors through a backup", async () => {
  const nativeTitle = { ...manga, id: "1234" };
  const chapter = { ...chapters[0]!, id: "44", url: "/chapter/native", title: "Native chapter" };
  const titleId = await saveDiscoveredTitle(nativeTitle, [chapter], true, false);
  const backup = parseBackup(JSON.stringify(await exportLibrary())).backup;
  const restored = new LibraryDB("restored-source-discovery");
  try {
    await importLibrary(backup, "skip", false, restored);
    expect(await restored.titles.get(titleId)).toMatchObject({
      kotatsu: nativeTitle,
      chapterLinks: [{ id: chapter.id, chap: chapter.number, kotatsuChapter: chapter }],
      progress: { chap: 0 },
    });
  } finally {
    await restored.delete();
  }
});

it("saves a catalog-only record with its known count without inventing chapter links", async () => {
  const mal = { ...manga, id:"1", source:"MYANIMELIST", chapterCount:92, publicUrl:"https://myanimelist.net/manga/1" };
  const saved = await saveDiscoveredTitle(mal, [], false, false);
  expect(saved).toBe("myanimelist:1");
  expect(await getDB().titles.get(saved)).toMatchObject({ latest:{chap:92}, chapterLinks:[], progress:{chap:0} });
});
