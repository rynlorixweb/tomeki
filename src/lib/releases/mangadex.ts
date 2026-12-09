export const mangaDexId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function mangaDexFeed(id: string, language: string, offset: number) {
  if (
    !mangaDexId.test(id) ||
    !/^([a-z]{2,3})(-[a-z]{2,4})?$/i.test(language) ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset > 9900
  )
    throw new Error("Invalid manga feed");
  const url = new URL(`https://api.mangadex.org/manga/${id}/feed`);
  url.searchParams.set("translatedLanguage[]", language);
  url.searchParams.set("order[createdAt]", "asc");
  url.searchParams.set("limit", "100");
  url.searchParams.set("offset", String(offset));
  for (const rating of ["safe", "suggestive", "erotica", "pornographic"])
    url.searchParams.append("contentRating[]", rating);
  return url;
}
