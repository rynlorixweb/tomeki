import { useId, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Bookmark, Check, Circle, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Cover } from "./cover";
import { LanguageFlag } from "./language-flag";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import {
  isChapterRead,
  markPreviousChaptersRead,
  setChapterBookmarked,
  setChapterRead,
} from "@/lib/chapter-rules";
import { importedReadingOf } from "@/lib/imported-reading";
import { updateTitle } from "@/lib/library-updates";
import { safeUrl, sortChapterLinks, type ChapterLink, type Title } from "@/lib/library-types";
import { offerUndo } from "@/lib/undo";

type ChapterFilter = "all" | "unread" | "bookmarked";

export function ChapterPanel({
  title,
  onOpen,
  hideCovers = false,
}: {
  title: Title;
  onOpen: (chapter: ChapterLink) => void;
  hideCovers?: boolean;
}) {
  const [filter, setFilter] = useState<ChapterFilter>("all");
  const [limit, setLimit] = useState(100);
  const languageId = useId();
  const chapters = sortChapterLinks(title.chapterLinks ?? []);
  const readCount = chapters.filter((chapter) => isChapterRead(title, chapter)).length;
  const filtered = chapters.filter((chapter) =>
    filter === "unread"
      ? !isChapterRead(title, chapter)
      : filter === "bookmarked"
        ? chapter.bookmarked
        : true,
  );
  const imported = importedReadingOf(title.importedReading);
  const bookmarks = imported?.bookmarks ?? [];

  async function changeChapter(id: string, action: "read" | "bookmark" | "previous") {
    try {
      const result = await updateTitle(title.id, (current) => {
        const chapter = current.chapterLinks?.find((row) => row.id === id);
        if (!chapter) throw new Error("This chapter no longer exists.");
        if (action === "previous") return markPreviousChaptersRead(current, id);
        if (action === "bookmark") return setChapterBookmarked(current, id, !chapter.bookmarked);
        return setChapterRead(current, id, !isChapterRead(current, chapter));
      });
      if (!result) return;
      const chapter = result.title.chapterLinks!.find((row) => row.id === id)!;
      const message =
        action === "previous"
          ? "Previous chapters marked read"
          : action === "bookmark"
            ? chapter.bookmarked
              ? "Chapter bookmarked"
              : "Bookmark removed"
            : isChapterRead(result.title, chapter)
              ? "Chapter marked read"
              : "Chapter marked unread";
      offerUndo(message, result.before);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <section className="form-section chapter-panel" aria-label="Chapters">
      <div className="chapter-panel-heading">
        <h2>
          Chapters
          {chapters.length > 0 && (
            <span>
              {readCount} / {chapters.length} read
            </span>
          )}
        </h2>
        <Button variant="ghost" size="sm" asChild>
          <Link to="/title/$id/edit" params={{ id: title.id }} hash="form-links">
            {chapters.length ? "Edit chapters" : "Add chapters"}
          </Link>
        </Button>
      </div>
      {chapters.length > 0 ? (
        <>
          <div className="chapter-filters" role="group" aria-label="Filter chapters">
            {(["all", "unread", "bookmarked"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => {
                  setFilter(value);
                  setLimit(100);
                }}
              >
                {value === "all" ? "All" : value === "unread" ? "Unread" : "Bookmarked"}
              </button>
            ))}
          </div>
          <ul className="chapter-list">
            {filtered.slice(0, limit).map((chapter, index) => {
              const flagId = `${languageId}-${index}`;
              const read = isChapterRead(title, chapter);
              const label = chapter.label || `Chapter ${chapter.chap}`;
              const url = safeUrl(chapter.url);
              const name = chapter.name?.trim();
              const coverUrl = safeUrl(chapter.coverUrl);
              const scanlator =
                typeof chapter["scanlator"] === "string" ? chapter["scanlator"].trim() : "";
              const hasPrevious =
                !chapter.label &&
                chapter.chap >= 0 &&
                chapters.some(
                  (other) =>
                    !other.label &&
                    other.chap >= 0 &&
                    other.chap < chapter.chap &&
                    !isChapterRead(title, other),
                );
              const content = (
                <>
                  {coverUrl && (
                    <span className="chapter-cover" aria-hidden="true">
                      <Cover url={coverUrl} name="" hidden={hideCovers} />
                    </span>
                  )}
                  <span className="chapter-label">
                    <LanguageFlag id={flagId} language={chapter.lang} fallback={title.lang} />
                    {label}
                    {url && <ArrowUpRight size={13} aria-hidden="true" />}
                  </span>
                  {((name && name.toLowerCase() !== label.toLowerCase()) || scanlator) && (
                    <span className="chapter-name">
                      {[name && name.toLowerCase() !== label.toLowerCase() ? name : "", scanlator]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  )}
                  {!read &&
                    chapter.lastPageRead !== undefined &&
                    (chapter.lastPageRead > 0 || (chapter.readAt ?? 0) > 0) && (
                      <span className="chapter-position">Page {chapter.lastPageRead + 1}</span>
                    )}
                </>
              );
              return (
                <li key={chapter.id} className="chapter-row" data-read={read}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="chapter-read"
                    aria-label={`Mark ${label} ${read ? "unread" : "read"}`}
                    aria-describedby={flagId}
                    aria-pressed={read}
                    title={read ? "Mark unread" : "Mark read"}
                    onClick={() => void changeChapter(chapter.id, "read")}
                  >
                    {read ? <Check /> : <Circle />}
                  </Button>
                  {url ? (
                    <a
                      className="chapter-title"
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={url}
                      aria-label={`Open ${label}`}
                      aria-describedby={flagId}
                      onClick={() => onOpen(chapter)}
                    >
                      {content}
                    </a>
                  ) : (
                    <span className="chapter-title" title="Add a link to open this chapter">
                      {content}
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="chapter-bookmark"
                    aria-label={`${chapter.bookmarked ? "Remove bookmark from" : "Bookmark"} ${label}`}
                    aria-describedby={flagId}
                    aria-pressed={!!chapter.bookmarked}
                    title={chapter.bookmarked ? "Remove bookmark" : "Bookmark"}
                    onClick={() => void changeChapter(chapter.id, "bookmark")}
                  >
                    <Bookmark className={chapter.bookmarked ? "fill-current" : undefined} />
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`More actions for ${label}`}
                        aria-describedby={flagId}
                        disabled={!hasPrevious}
                      >
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => void changeChapter(chapter.id, "previous")}>
                        Mark previous chapters read
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
          {filtered.length === 0 && (
            <p className="chapter-empty">
              {filter === "unread" ? "No unread chapters." : "No bookmarked chapters."}
            </p>
          )}
          {filtered.length > limit && (
            <Button
              type="button"
              variant="ghost"
              className="chapter-show-more"
              onClick={() => setLimit((value) => value + 100)}
            >
              Show more ({filtered.length - limit})
            </Button>
          )}
        </>
      ) : (
        <p className="chapter-empty">No chapters added yet.</p>
      )}
      {(imported?.position || bookmarks.length > 0) && (
        <details className="imported-reading">
          <summary>
            Imported reading
            {bookmarks.length > 0 &&
              ` · ${bookmarks.length} ${bookmarks.length === 1 ? "page bookmark" : "page bookmarks"}`}
          </summary>
          {chapters.length === 0 && <p>Chapter links weren’t included in this backup.</p>}
          {imported?.position && (
            <div className="distribution-row">
              <span>Saved position</span>
              <span>
                {imported.position.page !== undefined
                  ? `Page ${imported.position.page + 1}`
                  : "Saved"}
                {imported.position.updatedAt !== undefined &&
                  imported.position.updatedAt > 0 &&
                  ` · ${new Date(imported.position.updatedAt).toLocaleDateString()}`}
              </span>
            </div>
          )}
          {bookmarks.map((bookmark, index) => (
            <div
              className="distribution-row"
              key={`${bookmark.chapterId}:${bookmark.pageId ?? index}`}
            >
              <span>Page {bookmark.page + 1}</span>
              <span>
                {bookmark.createdAt !== undefined && bookmark.createdAt > 0
                  ? new Date(bookmark.createdAt).toLocaleDateString()
                  : "Imported bookmark"}
              </span>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
