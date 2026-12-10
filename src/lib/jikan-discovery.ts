import type { DiscoveredTitle } from "./source-discovery";

interface MangaRow {
  mal_id: number;
  title: string;
  title_synonyms?: string[];
  authors?: { name: string }[];
  images?: { webp?: { image_url?: string } };
  genres?: { mal_id: number }[];
  chapters?: number | null;
}

/** MyAnimeList provides bibliographic records, including counts but no readable pages. */
export async function searchMyAnimeList(
  query: string,
  offset: number,
  signal: AbortSignal,
  showMature: boolean,
) {
  const params = new URLSearchParams({ q: query, page: String(1 + offset / 20), limit: "20" });
  if (!showMature) params.set("sfw", "true");
  const response = await fetch(`https://api.jikan.moe/v4/manga?${params}`, { signal });
  if (!response.ok) throw new Error("MyAnimeList search unavailable");
  const result: { data: MangaRow[] } = await response.json();
  return result.data.flatMap((row): DiscoveredTitle[] => {
    if (!Number.isSafeInteger(row.mal_id) || row.mal_id <= 0 || !row.title) return [];
    const url = `https://myanimelist.net/manga/${row.mal_id}`;
    const cover = row.images?.webp?.image_url;
    const author = row.authors?.map((item) => item.name).join(", ");
    return [
      {
        source: "MYANIMELIST",
        id: String(row.mal_id),
        title: row.title,
        url,
        publicUrl: url,
        adult: !!row.genres?.some((genre) => [9, 12, 49].includes(genre.mal_id)),
        altNames: row.title_synonyms ?? [],
        ...(cover ? { cover } : {}),
        ...(author ? { author } : {}),
        ...(row.chapters && row.chapters > 0 ? { chapterCount: row.chapters } : {}),
      },
    ];
  });
}
