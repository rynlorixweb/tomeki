import { safeUrl } from "./library-types";
import { mangaDexId } from "./releases/mangadex";
import type { DiscoveredChapter, DiscoveredTitle } from "./source-discovery";

type MangaDexRow = {
  id: string;
  attributes: {
    title: Record<string, string>;
    altTitles: Record<string, string>[];
    contentRating: string;
  };
  relationships: { type: string; attributes?: { fileName?: string; name?: string } }[];
};

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("MangaDex unavailable");
  return response.json() as Promise<T>;
}

export async function searchMangaDex(
  query: string,
  offset: number,
  signal: AbortSignal,
): Promise<DiscoveredTitle[]> {
  const args = new URLSearchParams({ title: query, offset: String(offset) });
  const result = await getJson<{ data: MangaDexRow[] }>(`/api/manga-search?${args}`, signal);
  return result.data.flatMap((row) => {
    const title = row.attributes.title["en"] ?? Object.values(row.attributes.title)[0];
    if (!title || !mangaDexId.test(row.id)) return [];
    const url = `https://mangadex.org/title/${row.id}`;
    const filename = row.relationships.find((item) => item.type === "cover_art")?.attributes
      ?.fileName;
    const author = row.relationships.find((item) => item.type === "author")?.attributes?.name;
    return [
      {
        source: "MANGADEX",
        id: row.id,
        url,
        publicUrl: url,
        title,
        adult: ["erotica", "pornographic"].includes(row.attributes.contentRating),
        altNames: [
          ...new Set(
            row.attributes.altTitles
              ?.flatMap((names) => Object.values(names))
              .filter((name) => name !== title),
          ),
        ],
        ...(filename
          ? {
              cover: `https://uploads.mangadex.org/covers/${row.id}/${encodeURIComponent(filename)}.512.jpg`,
            }
          : {}),
        ...(author ? { author } : {}),
      },
    ];
  });
}

type Feed = {
  total: number;
  data: {
    id: string;
    attributes: { chapter: string | null; title: string | null; externalUrl: string | null };
  }[];
};

export async function mangaDexChapters(
  manga: DiscoveredTitle,
  signal: AbortSignal,
): Promise<DiscoveredChapter[]> {
  const chapters = new Map<string, DiscoveredChapter>();
  for (let offset = 0; offset <= 9900; offset += 100) {
    const feed = await getJson<Feed>(
      `/api/manga-feed?id=${manga.id}&language=en&offset=${offset}`,
      signal,
    );
    for (const row of feed.data) {
      if (!mangaDexId.test(row.id)) continue;
      const { chapter, title, externalUrl } = row.attributes;
      const number = chapter?.trim() ? Number(chapter) : NaN;
      const url = externalUrl ? safeUrl(externalUrl) : `https://mangadex.org/chapter/${row.id}`;
      if (url)
        chapters.set(row.id, {
          id: row.id,
          source: manga.source,
          number: Number.isFinite(number) && number >= 0 ? number : -1,
          label: chapter?.trim() ? `Chapter ${chapter}` : title || "Special",
          title,
          url,
        });
    }
    if (offset + feed.data.length >= feed.total) return [...chapters.values()];
    if (!feed.data.length) throw new Error("Incomplete manga feed");
  }
  throw new Error("Manga feed exceeds provider limit");
}
