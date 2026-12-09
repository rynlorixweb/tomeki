import type { ChapterLink } from "./library-types";

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function numberedChapter(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function validCore(value: unknown): value is ChapterLink {
  return (
    record(value) &&
    typeof value["id"] === "string" &&
    (value["url"] === undefined || typeof value["url"] === "string") &&
    (numberedChapter(value["chap"]) ||
      (value["chap"] === -1 && typeof value["label"] === "string" && !!value["label"].trim())) &&
    ["label", "lang"].every(
      (field) => value[field] === undefined || typeof value[field] === "string",
    )
  );
}

const optionalFields: Record<string, (value: unknown) => boolean> = {
  name: (value) => typeof value === "string",
  coverUrl: (value) => typeof value === "string",
  read: (value) => typeof value === "boolean",
  bookmarked: (value) => typeof value === "boolean",
  readAt: (value) => numberedChapter(value) && value <= 8.64e15,
  lastPageRead: (value) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0,
};

/** Keep chapter inventory even without links; the caller retains malformed originals in backup metadata. */
export function normalizeImportedChapterLinks(raw: unknown): {
  chapterLinks: ChapterLink[] | undefined;
  malformed: boolean;
} {
  if (raw === undefined) return { chapterLinks: undefined, malformed: false };
  if (!Array.isArray(raw)) return { chapterLinks: [], malformed: true };

  const chapterLinks: ChapterLink[] = [];
  // A repaired ID must not take an original ID from a later row.
  const reservedIds = new Set(
    raw.flatMap((item) => (record(item) && typeof item["id"] === "string" ? [item["id"]] : [])),
  );
  const seenIds = new Set<string>();
  const nextSuffix = new Map<string, number>();
  let malformed = false;
  for (const item of raw) {
    if (!validCore(item)) {
      malformed = true;
      continue;
    }
    let chapter = item;
    for (const [field, valid] of Object.entries(optionalFields)) {
      if (item[field] !== undefined && !valid(item[field])) {
        if (chapter === item) chapter = { ...item };
        delete chapter[field];
        malformed = true;
      }
    }
    if (seenIds.has(item.id)) {
      let suffix = nextSuffix.get(item.id) ?? 1;
      let id: string;
      do {
        id = `${item.id}:import:${suffix++}`;
      } while (reservedIds.has(id));
      nextSuffix.set(item.id, suffix);
      reservedIds.add(id);
      chapter = { ...chapter, id };
      malformed = true;
    }
    seenIds.add(item.id);
    chapterLinks.push(chapter);
  }
  return { chapterLinks, malformed };
}
