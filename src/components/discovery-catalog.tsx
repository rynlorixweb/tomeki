import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { BookOpen, Check, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import { catalog, type ParserSite, type ParserTitle } from "@/lib/native-catalog";
import { browseSource } from "@/lib/android";
import { safeUrl } from "@/lib/library-types";
import {
  indexDiscoveredLibrary,
  firstSourceChapter,
  saveDiscoveredTitle,
  type DiscoveredChapter,
  type DiscoveredTitle,
} from "@/lib/source-discovery";
import { searchMyAnimeList } from "@/lib/jikan-discovery";
import { mangaDexChapters, searchMangaDex } from "@/lib/mangadex-discovery";
import { Cover } from "./cover";
import { TitleActionBar } from "./title-action-bar";
import { useLibrary } from "./library-provider";

export function DiscoveryCatalog({ saved, native }: { saved?: ParserTitle; native: boolean }) {
  const [webSource, setWebSource] = useState("MangaDex");
  const [open, setOpen] = useState(false);
  const [sites, setSites] = useState<ParserSite[]>([]);
  const [site, setSite] = useState<ParserSite>();
  const [manga, setManga] = useState<DiscoveredTitle | undefined>(saved);
  const [titles, setTitles] = useState<DiscoveredTitle[]>([]);
  const [chapters, setChapters] = useState<DiscoveredChapter[]>([]);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const [limit, setLimit] = useState(60);
  const [offset, setOffset] = useState(0);
  const [more, setMore] = useState(false);
  const [saving, setSaving] = useState<string>();
  const inFlight = useRef(false);
  const { settings, titles: libraryTitles, loading: libraryLoading } = useLibrary();
  const lookup = useMemo(
    () => (open ? indexDiscoveredLibrary(libraryTitles) : undefined),
    [open, libraryTitles],
  );
  const savedTitle = manga && lookup?.(manga, native);
  const first = firstSourceChapter(chapters, native);
  const publicUrl = safeUrl(manga?.publicUrl);
  const adult = !!(manga?.adult || site?.adult);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    let active = true;
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError("");
    async function load() {
      if (manga) {
        const items = native
          ? (await catalog.chapters({ source: manga.source, manga })).items
          : manga.source === "MYANIMELIST"
            ? []
            : await mangaDexChapters(manga, signal);
        if (active) setChapters(items);
      } else if (site || !native) {
        const items =
          native && site
            ? (await catalog.titles({ source: site.id, query: search, offset })).items
            : search
              ? webSource === "MyAnimeList"
                ? await searchMyAnimeList(search, offset, signal, settings.showMature)
                : await searchMangaDex(search, offset, signal)
              : [];
        if (active) {
          setTitles((old) =>
            offset
              ? [...new Map([...old, ...items].map((item) => [item.id, item])).values()]
              : items,
          );
          setMore(native ? items.length > 0 : items.length === 20);
        }
      } else {
        const result = await catalog.catalog();
        if (active)
          setSites(
            [...result.items].sort(
              (a, b) => Number(a.broken) - Number(b.broken) || a.name.localeCompare(b.name),
            ),
          );
      }
    }
    load()
      .catch(() => {
        if (active) setError("Source unavailable. Try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [open, site, manga, search, retry, offset, native, webSource, settings.showMature]);

  function selectSite(value?: ParserSite) {
    setSite(value);
    setManga(undefined);
    setQuery("");
    setSearch("");
    setOffset(0);
    setTitles([]);
    setLimit(60);
  }
  async function save(title: DiscoveredTitle, loaded?: DiscoveredChapter[]) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(title.id);
    try {
      const items =
        loaded ??
        (native
          ? (await catalog.chapters({ source: title.source, manga: title })).items
          : title.source === "MYANIMELIST"
            ? []
            : await mangaDexChapters(title, new AbortController().signal));
      await saveDiscoveredTitle(title, items, native, !!(title.adult || site?.adult));
      toast.success(`Added “${title.title}” to your library.`);
    } catch {
      toast.error("Could not add this title. Check the source and try again.");
    } finally {
      inFlight.current = false;
      setSaving(undefined);
    }
  }
  function read(chapter: DiscoveredChapter) {
    if (manga)
      void catalog.read({ chapter, manga }).catch(() => toast.error("Reader unavailable."));
  }
  const filtered = sites.filter(
    (s) =>
      (settings.showMature || !s.adult) &&
      [s.id, s.name, s.language].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <Button
        ref={trigger}
        variant="secondary"
        onClick={() => {
          selectSite();
          setChapters([]);
          setLoading(true);
          setManga(saved);
          setOpen(true);
        }}
      >
        {saved ? "Read chapters" : native ? "Browse Kotatsu" : "Search sources"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="catalog-detail"
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            trigger.current?.focus();
          }}
        >
          <DialogTitle>
            {manga?.title ?? site?.name ?? (native ? "Kotatsu sources" : "Search sources")}
          </DialogTitle>
          <DialogDescription className="sr-only">Browse titles and chapters.</DialogDescription>
          {(site || manga) && !saved && (
            <Button variant="ghost" onClick={() => (manga ? setManga(undefined) : selectSite())}>
              Back
            </Button>
          )}
          {!manga && (
            <form
              className="catalog-search"
              onSubmit={(e) => {
                e.preventDefault();
                setOffset(0);
                setTitles([]);
                setSearch(query);
                setRetry((n) => n + 1);
              }}
            >
              {!native && (
                <select
                  aria-label="Catalog source"
                  value={webSource}
                  onChange={(e) => {
                    setWebSource(e.target.value);
                    setOffset(0);
                    setTitles([]);
                  }}
                >
                  <option>MangaDex</option>
                  <option>MyAnimeList</option>
                </select>
              )}
              <input
                aria-label={site || !native ? "Search source titles" : "Filter sources"}
                placeholder={site || !native ? "Search titles" : "Search sources or language"}
                value={query}
                maxLength={native ? undefined : 150}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(60);
                }}
              />
              {(site || !native) && (
                <Button type="submit" disabled={!query.trim()}>
                  Search
                </Button>
              )}
            </form>
          )}
          {manga && !saved && (
            <>
              <TitleActionBar>
                {savedTitle ? (
                  <Button variant="secondary" asChild>
                    <Link
                      to="/title/$id"
                      params={{ id: savedTitle.id }}
                      onClick={() => setOpen(false)}
                    >
                      <Check />
                      Added to library
                    </Link>
                  </Button>
                ) : (
                  <Button
                    onClick={() => save(manga, chapters)}
                    disabled={!!saving || !!error || loading || libraryLoading}
                  >
                    <Plus />
                    {saving ? "Adding…" : "Add to library"}
                  </Button>
                )}
                {first && !native ? (
                  <Button variant="secondary" asChild>
                    <a href={first.url} target="_blank" rel="noopener noreferrer">
                      <BookOpen />
                      Read first
                    </a>
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    disabled={!first}
                    onClick={() => first && read(first)}
                  >
                    <BookOpen />
                    Read first
                  </Button>
                )}
              </TitleActionBar>
              <div className="discovered-summary">
                <div className="discovered-cover" key={manga.id}>
                  <Cover
                    name={manga.title}
                    url={manga.cover}
                    hidden={adult && settings.hideMatureCovers}
                  />
                </div>
                <div>
                  {manga.author && <p>{manga.author}</p>}
                  {publicUrl && (
                    <a href={publicUrl} target="_blank" rel="noopener noreferrer">
                      Open source ↗
                    </a>
                  )}
                </div>
              </div>
            </>
          )}
          {loading && <p role="status">Loading…</p>}
          {error && (
            <p role="alert">
              {error} <button onClick={() => setRetry((n) => n + 1)}>Retry</button>
            </p>
          )}
          {site && (
            <button
              onClick={() =>
                catalog
                  .website({ source: site.id })
                  .then((r) => browseSource(r.url))
                  .catch(() => toast.error("Website unavailable."))
              }
            >
              Open website ↗
            </button>
          )}
          {!error && !loading && (
            <div className="catalog-list">
              {manga
                ? chapters.slice(0, limit).map((chapter) =>
                    native ? (
                      <button key={chapter.id} onClick={() => read(chapter)}>
                        {chapter.label}
                      </button>
                    ) : (
                      <a
                        key={chapter.id}
                        href={chapter.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {chapter.label}
                        {chapter.title && ` · ${chapter.title}`}
                      </a>
                    ),
                  )
                : site || !native
                  ? titles
                      .filter((t) => settings.showMature || !t.adult)
                      .map((title) => {
                        const existing = lookup?.(title, native);
                        return (
                          <div className="catalog-result" key={title.id}>
                            <button
                              onClick={() => {
                                setChapters([]);
                                setLoading(true);
                                setManga(title);
                                setLimit(60);
                              }}
                            >
                              {title.title}
                            </button>
                            {existing ? (
                              <Link
                                to="/title/$id"
                                params={{ id: existing.id }}
                                onClick={() => setOpen(false)}
                                aria-label={`Open ${title.title} in library`}
                              >
                                <Check size={16} />
                                In library
                              </Link>
                            ) : (
                              <button
                                disabled={!!saving || libraryLoading}
                                aria-label={`Add ${title.title} to library`}
                                onClick={() => save(title)}
                              >
                                <Plus size={16} />
                                {saving === title.id ? "Adding…" : "Add to library"}
                              </button>
                            )}
                          </div>
                        );
                      })
                  : filtered.slice(0, limit).map((s) => (
                      <button key={s.id} onClick={() => selectSite(s)}>
                        {s.name}{" "}
                        <small>
                          {s.language}
                          {s.broken ? " · Reported broken" : ""}
                        </small>
                      </button>
                    ))}
              {manga && chapters.length === 0 && (
                <p>
                  {manga.source === "MYANIMELIST"
                    ? "MyAnimeList provides title details only."
                    : native
                      ? "No readable chapters found."
                      : "No readable chapters found in English."}
                </p>
              )}
              {!manga &&
                (site || !native) &&
                (native || search) &&
                !titles.some((title) => settings.showMature || !title.adult) && (
                  <p>No titles found.</p>
                )}
              {!site && !manga && native && !filtered.length && <p>No sources found.</p>}
              {(manga ? chapters.length > limit : native && !site && filtered.length > limit) && (
                <Button onClick={() => setLimit((n) => n + 60)}>Show more</Button>
              )}
              {!manga && more && (site || !native) && (
                <Button onClick={() => setOffset((n) => (native ? titles.length : n + 20))}>
                  More titles
                </Button>
              )}
            </div>
          )}
          {!savedTitle &&
            (error ||
              (manga && !first && !loading) ||
              (!manga &&
                !!search &&
                !loading &&
                !titles.some((title) => settings.showMature || !title.adult))) && (
              <Link to="/add" onClick={() => setOpen(false)}>
                Add manually
              </Link>
            )}
        </DialogContent>
      </Dialog>
    </>
  );
}
