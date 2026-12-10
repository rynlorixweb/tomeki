import { emptyTitle, safeUrl, specificUrl, type ChapterLink, type Title } from "./library-types";
import { getDB } from "./library-db";
import type { ParserChapter, ParserTitle } from "./native-catalog";
import { mangaDexId } from "./releases/mangadex";

export interface DiscoveredTitle extends ParserTitle {
  chapterCount?: number;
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

function sourceKey(value?: string) {
  const url = specificUrl(value);
  if (!url) return;
  const dex = mangaDexKey(url);
  if (dex) return `mangadex:${dex}`;
  const { hostname, pathname } = new URL(url);
  const mal = pathname.match(/^\/manga\/(\d+)(?:\/|$)/);
  if (hostname.replace(/^www\./, "") === "myanimelist.net" && mal) return `myanimelist:${mal[1]}`;
  return url;
}

/** Build once per library change while browsing a page of results. */
export function indexDiscoveredLibrary(titles: Title[]) {
  const byId = new Map<string, Title>();
  const byUrl = new Map<string, Title>();
  for (const title of titles) {
    byId.set(title.id, title);
    const key = sourceKey(title.url);
    if (key && !byUrl.has(key)) byUrl.set(key, title);
  }
  return (manga: ParserTitle, native: boolean) => {
    const key = sourceKey(manga.publicUrl);
    return byId.get(discoveryId(manga, native)) ?? (key ? byUrl.get(key) : undefined);
  };
}

function discoveryId(manga: ParserTitle, native: boolean) {
  return native
    ? `kotatsu:${manga.source}:${manga.id}`
    : `${manga.source.toLowerCase()}:${manga.id}`;
}

export async function saveDiscoveredTitle(
  manga: DiscoveredTitle,
  chapters: DiscoveredChapter[],
  native: boolean,
  adult: boolean,
) {
  const db = getDB();
  return db.transaction("rw", db.titles, async () => {
    const existing = indexDiscoveredLibrary(await db.titles.toArray())(manga, native);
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
        chap: chapterLinks.reduce(
          (max, chapter) => Math.max(max, chapter.chap),
          manga.chapterCount ?? 0,
        ),
        ts: title.updatedAt,
      },
      chapterLinks,
    });
    return id;
  });
}
