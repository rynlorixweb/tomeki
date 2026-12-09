import { emptyTitle, safeUrl, specificUrl, type ChapterLink, type Title } from "./library-types";
import { getDB } from "./library-db";
import type { ParserChapter, ParserTitle } from "./native-catalog";
import { mangaDexId } from "./releases/mangadex";

export interface DiscoveredTitle extends ParserTitle {
  altNames?: string[];
  author?: string;
}
export interface DiscoveredChapter extends ParserChapter {
  title?: string | null;
}

export function firstSourceChapter(chapters: DiscoveredChapter[], native: boolean) {
  return [...chapters]
    .filter((chapter) => (native ? !!chapter.url : safeUrl(chapter.url)))
    .sort((a, b) => (a.number < 0 ? Infinity : a.number) - (b.number < 0 ? Infinity : b.number))[0];
}

function mangaDexKey(value?: string) {
  const url = safeUrl(value);
  if (!url) return;
  const { hostname, pathname } = new URL(url);
  const id = pathname.split("/")[2];
  if (
    hostname.replace(/^www\./, "") === "mangadex.org" &&
    pathname.startsWith("/title/") &&
    id &&
    mangaDexId.test(id)
  )
    return id.toLowerCase();
  return undefined;
}

export function discoveredLibraryTitle(titles: Title[], manga: ParserTitle, native: boolean) {
  const id = discoveryId(manga, native);
  const url = specificUrl(manga.publicUrl);
  const dexId = mangaDexKey(url);
  return (
    titles.find((title) => title.id === id) ??
    titles.find(
      (title) =>
        url && (specificUrl(title.url) === url || (dexId && mangaDexKey(title.url) === dexId)),
    )
  );
}

function discoveryId(manga: ParserTitle, native: boolean) {
  return native ? `kotatsu:${manga.source}:${manga.id}` : `mangadex:${manga.id}`;
}

export async function saveDiscoveredTitle(
  manga: DiscoveredTitle,
  chapters: DiscoveredChapter[],
  native: boolean,
  adult: boolean,
) {
  const db = getDB();
  return db.transaction("rw", db.titles, async () => {
    const existing = discoveredLibraryTitle(await db.titles.toArray(), manga, native);
    if (existing) return existing.id;
    const chapterLinks: ChapterLink[] = chapters.map((chapter) => ({
      id: chapter.id,
      chap: chapter.number < 0 ? -1 : chapter.number,
      ...(chapter.number < 0 ? { label: chapter.label } : {}),
      ...(chapter.title ? { name: chapter.title } : {}),
      url: safeUrl(chapter.url),
      ...(native ? { kotatsuChapter: chapter } : { lang: "en" }),
    }));
    const title = emptyTitle();
    const id = discoveryId(manga, native);
    await db.titles.add({
      ...title,
      id,
      name: manga.title,
      altNames: manga.altNames ?? [],
      ...(manga.author ? { author: manga.author } : {}),
      url: safeUrl(manga.publicUrl),
      coverUrl: safeUrl(manga.cover),
      mature: manga.adult || adult,
      ...(native ? { kotatsu: manga } : {}),
      latest: {
        chap: chapterLinks.reduce((max, chapter) => Math.max(max, chapter.chap), 0),
        ts: title.updatedAt,
      },
      chapterLinks,
    });
    return id;
  });
}
