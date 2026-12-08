/** Source reading records whose chapter numbers or full reading history are not known. */
export interface ImportedHistory {
  url: string;
  lastRead: number;
  readDuration?: number;
  chapterId?: string;
  [key: string]: unknown;
}

export interface ImportedPosition {
  chapterId: string;
  /** The source app's zero-based page index. */
  page?: number;
  scroll?: number;
  percent?: number;
  chapters?: number;
  createdAt?: number;
  updatedAt?: number;
  [key: string]: unknown;
}

export interface ImportedPageBookmark {
  chapterId: string;
  pageId?: string;
  /** The source app's zero-based page index. */
  page: number;
  scroll?: number;
  imageUrl?: string;
  createdAt?: number;
  percent?: number;
  [key: string]: unknown;
}

export interface ImportedReading {
  source: "mihon" | "kotatsu" | "kuroha";
  history?: ImportedHistory[];
  position?: ImportedPosition;
  bookmarks?: ImportedPageBookmark[];
  [key: string]: unknown;
}

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === "string";
const id = (value: unknown): value is string => text(value) && !!value;
const nonnegative = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;
const integer = (value: unknown): value is number =>
  nonnegative(value) && Number.isSafeInteger(value);
const timestamp = (value: unknown): value is number => nonnegative(value) && value <= 8.64e15;
const percent = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= -1 && value <= 1;

/** Native backups may contain untrusted fields; preserve usable records and unknown metadata. */
export function normalizeImportedReading(value: unknown): {
  reading: ImportedReading | undefined;
  malformed: boolean;
} {
  if (value === undefined) return { reading: undefined, malformed: false };
  if (
    !record(value) ||
    typeof value["source"] !== "string" ||
    !["mihon", "kotatsu", "kuroha"].includes(value["source"])
  )
    return { reading: undefined, malformed: true };
  let malformed = false;
  const result: Record<string, unknown> = { ...value };
  const clean = (
    raw: unknown,
    required: Record<string, (field: unknown) => boolean>,
    optional: Record<string, (field: unknown) => boolean>,
  ) => {
    if (!record(raw) || Object.entries(required).some(([key, valid]) => !valid(raw[key]))) {
      malformed = true;
      return undefined;
    }
    const entry = { ...raw };
    for (const [key, valid] of Object.entries(optional)) {
      if (entry[key] !== undefined && !valid(entry[key])) {
        delete entry[key];
        malformed = true;
      }
    }
    return entry;
  };
  if (value["position"] !== undefined) {
    const position = clean(
      value["position"],
      { chapterId: id },
      {
        page: integer,
        scroll: nonnegative,
        percent,
        chapters: integer,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
    );
    if (position) result["position"] = position;
    else delete result["position"];
  }
  for (const field of ["history", "bookmarks"] as const) {
    const raw = value[field];
    if (raw === undefined) continue;
    if (!Array.isArray(raw)) {
      delete result[field];
      malformed = true;
      continue;
    }
    result[field] = raw.flatMap((entry) => {
      const cleaned =
        field === "history"
          ? clean(
              entry,
              { url: text, lastRead: timestamp },
              { readDuration: nonnegative, chapterId: id },
            )
          : clean(
              entry,
              { chapterId: id, page: integer },
              { pageId: id, scroll: nonnegative, imageUrl: text, createdAt: timestamp, percent },
            );
      return cleaned ? [cleaned] : [];
    });
  }
  return { reading: result as ImportedReading, malformed };
}

export function importedReadingOf(value: unknown): ImportedReading | undefined {
  return normalizeImportedReading(value).reading;
}
