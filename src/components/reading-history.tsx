import { importedReadingOf } from "@/lib/imported-reading";
import { safeUrl, type Title } from "@/lib/library-types";

export function ReadingHistory({ title }: { title: Title }) {
  const imported = importedReadingOf(title.importedReading);
  const entries = [
    ...title.history.map((point) => {
      const chapter = title.chapterLinks?.find((row) => row.id === point.chapterId);
      const label =
        typeof point["chapterLabel"] === "string" ? point["chapterLabel"] : chapter?.label;
      return {
        ts: point.ts,
        label:
          point.kind === "adjust"
            ? `Adjusted to chapter ${point.chap}`
            : label || `Chapter ${point.chap}`,
        imported: point.kind === "imported-history",
        url: undefined as string | undefined,
      };
    }),
    ...(imported?.history ?? [])
      .filter((point) => !point.chapterId && point.lastRead > 0)
      .map((point) => ({
        ts: point.lastRead,
        label:
          title.chapterLinks?.find((row) => row["sourceUrl"] === point.url)?.label || "Chapter",
        imported: true,
        url: safeUrl(point.url),
      })),
  ]
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 30);
  if (!entries.length) return null;
  return (
    <section className="form-section" aria-label="Reading history">
      <h2>Reading history</h2>
      {entries.map((entry, index) => (
        <div className="distribution-row" key={index}>
          <span>
            {entry.url ? (
              <a href={entry.url} target="_blank" rel="noopener noreferrer">
                {entry.label}
              </a>
            ) : (
              entry.label
            )}
            {entry.imported && <small className="history-imported">Imported</small>}
          </span>
          <time dateTime={new Date(entry.ts).toISOString()}>
            {new Date(entry.ts).toLocaleString()}
          </time>
        </div>
      ))}
    </section>
  );
}
