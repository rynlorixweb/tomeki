import { mangaDexId, mangaDexFeed } from "./mangadex";
import { safeUrl, type Title } from "../library-types";
import { parserTitle, type ParserTitle } from "../native-catalog";

export interface Item {
  id: string;
  label: string;
  url?: string | undefined;
}
export type Subscription =
  | { kind: "feed" | "anime"; key: string; url: string }
  | { kind: "mangadex"; key: string; id: string; language: string }
  | { kind: "kotatsu"; key: string; manga: ParserTitle };
export function subscription(title: Title): Subscription | undefined {
  if (title["trackReleases"] !== true) return;
  const feed = safeUrl(typeof title["releaseFeed"] === "string" ? title["releaseFeed"] : undefined);
  if (feed) return { kind: "feed", key: "feed:" + feed, url: feed };
  const manga = parserTitle(title["kotatsu"]);
  if (manga) return { kind: "kotatsu", key: `kotatsu:${manga.source}:${manga.id}`, manga };
  const url = safeUrl(title.url);
  if (!url) return;
  const { hostname, pathname } = new URL(url);
  const uuid = pathname.split("/")[2] ?? "";
  if (
    /^(www\.)?mangadex\.org$/.test(hostname) &&
    pathname.startsWith("/title/") &&
    mangaDexId.test(uuid)
  ) {
    const language = /^[a-z]{2,3}(-[a-z]{2,4})?$/i.test(title.lang ?? "")
      ? title.lang!.toLowerCase()
      : "en";
    return { kind: "mangadex", key: `mangadex:${uuid}:${language}`, id: uuid, language };
  }
  const id = pathname.match(/^\/anime\/(\d+)(?:\/|$)/)?.[1];
  if (id && /^(www\.)?myanimelist\.net$/.test(hostname))
    return {
      kind: "anime",
      key: "mal:" + id,
      url: `https://api.jikan.moe/v4/anime/${id}/episodes`,
    };
  return undefined;
}
export function feedItems(text: string, base: string): Item[] {
  const xml = new DOMParser().parseFromString(text, "application/xml");
  const root = xml.documentElement.localName;
  if (
    xml.querySelector("parsererror") ||
    !["rss", "feed", "RDF"].includes(root) ||
    (root === "rss" && !xml.querySelector("rss > channel"))
  )
    throw new Error("Invalid feed");
  const nodes =
    root === "feed"
      ? xml.querySelectorAll("feed > entry")
      : xml.querySelectorAll("channel > item, RDF > item");
  return Array.from(nodes, (node) => {
    const field = (name: string) =>
      Array.from(node.children)
        .find((el) => el.localName === name)
        ?.textContent?.trim();
    const link =
      root === "feed"
        ? Array.from(node.children)
            .find(
              (el) =>
                el.localName === "link" && [null, "alternate"].includes(el.getAttribute("rel")),
            )
            ?.getAttribute("href")
        : field("link");
    const url = link ? safeUrl(new URL(link, base).href) : undefined;
    const id = field("guid") || field("id") || url;
    if (!id) throw new Error("Feed item has no stable ID");
    return { id, label: field("title") || "New release", url };
  });
}
export interface Transport {
  text: (url: string) => Promise<string>;
  chapters: (manga: ParserTitle) => Promise<Item[]>;
}
export async function fetchItems(sub: Subscription, io: Transport): Promise<Item[]> {
  if (sub.kind === "kotatsu") return io.chapters(sub.manga);
  if (sub.kind === "feed") return feedItems(await io.text(sub.url), sub.url);
  const result: Item[] = [];
  if (sub.kind === "mangadex") {
    for (let offset = 0; offset <= 9900; offset += 100) {
      const data = JSON.parse(await io.text(mangaDexFeed(sub.id, sub.language, offset).href));
      if (
        data.result !== "ok" ||
        !Array.isArray(data.data) ||
        !Number.isInteger(data.total) ||
        data.offset !== offset
      )
        throw new Error("Invalid chapter list");
      for (const row of data.data) {
        if (!mangaDexId.test(row.id) || !row.attributes) throw new Error("Missing chapter ID");
        result.push({
          id: row.id,
          label:
            [row.attributes.chapter && "Chapter " + row.attributes.chapter, row.attributes.title]
              .filter(Boolean)
              .join(" · ") || "New chapter",
          url: "https://mangadex.org/chapter/" + row.id,
        });
      }
      if (offset + data.data.length >= data.total) return result;
      if (data.data.length !== 100) throw new Error("Incomplete chapter list");
    }
    throw new Error("Incomplete chapter list");
  }
  for (let page = 1; page <= 300; page++) {
    const data = JSON.parse(await io.text(sub.url + "?page=" + page));
    if (!Array.isArray(data.data) || typeof data.pagination?.has_next_page !== "boolean")
      throw new Error("Invalid episode response");
    for (const episode of data.data) {
      if (!Number.isSafeInteger(episode.mal_id)) throw new Error("Missing episode ID");
      result.push({
        id: String(episode.mal_id),
        label: `Episode ${episode.mal_id}${episode.title ? " · " + episode.title : ""}`,
        url: safeUrl(episode.url),
      });
    }
    if (!data.pagination.has_next_page) return result;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error("Incomplete episode list");
}
