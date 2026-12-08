import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { ChapterPanel } from "@/components/chapter-panel";
import { ReadingHistory } from "@/components/reading-history";
import { TitleDetail } from "@/components/title-detail";
import { TitleForm } from "@/components/title-form";
import { LibraryPage } from "@/components/library-page";
import { getDB } from "@/lib/library-db";
import { emptyTitle, type Title } from "@/lib/library-types";
import { offerUndo } from "@/lib/undo";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: ComponentProps<"a"> & { to: string }) => <a href={to}>{children}</a>,
  useNavigate: () => vi.fn(),
}));
vi.mock("@/components/library-provider", () => ({
  useLibrary: () => ({
    titles: [title],
    sources: [],
    tags: [],
    loading: false,
    draftName: "",
    setDraftName: vi.fn(),
    settings: { hideMatureCovers: false, showMature: true, layout: "grid" },
  }),
}));
vi.mock("@/components/cover", () => ({ Cover: () => null }));
vi.mock("@/lib/undo", () => ({ offerUndo: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));

let title: Title;
beforeEach(async () => {
  vi.clearAllMocks();
  await getDB().delete();
  await getDB().open();
  title = {
    ...emptyTitle(),
    name: "A title",
    status: "reading",
    progress: { chap: 3, ts: 10 },
    latest: { chap: 3, ts: 10 },
    url: "https://example.com/title",
    history: [{ ts: 10, chap: 3, kind: "read" }],
    chapterLinks: [
      {
        id: "one",
        chap: 1,
        read: true,
        name: "The beginning",
        url: "https://example.com/chapter/1",
      },
      {
        id: "two",
        chap: 2,
        read: false,
        bookmarked: true,
        lastPageRead: 4,
        name: "A missing link",
      },
      { id: "three", chap: 3, read: false, url: "https://example.com/chapter/3" },
    ],
  };
  await getDB().titles.put(title);
});
afterEach(async () => {
  cleanup();
  await getDB().delete();
});

async function saved() {
  return (await getDB().titles.get(title.id))!;
}

function acceptReadingPrompt() {
  fireEvent.focus(window);
  const action = vi.mocked(toast).mock.calls.at(-1)?.[1]?.action;
  if (!action || typeof action !== "object" || !("onClick" in action))
    throw new Error("Missing reading action");
  action.onClick({} as Parameters<typeof action.onClick>[0]);
}

describe("chapter panel", () => {
  it("shows imported names and page positions without creating links for missing URLs", () => {
    render(<ChapterPanel title={title} onOpen={vi.fn()} />);
    expect(screen.getByText("1 / 3 read")).toBeInTheDocument();
    expect(screen.getByText("A missing link")).toBeInTheDocument();
    expect(screen.getByText("Page 5")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open Chapter 2" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Chapter 1" })).toHaveAttribute(
      "href",
      "https://example.com/chapter/1",
    );
  });

  it("shows each chapter language before its label and describes row actions without changing their names", () => {
    title.lang = " JA_jp ";
    title.chapterLinks = [
      { id: "english variant", chap: 1, lang: "en", read: false, url: "https://example.com/en/1" },
      { id: "inherited", chap: 2, lang: " ", read: false },
      { id: "regional", chap: 3, lang: "ES_mx", read: false, url: "https://example.com/mx/3" },
      { id: "unknown", chap: 4, lang: "xx-ZZ", read: false, url: "https://example.com/unknown/4" },
      { id: "unsupported-region", chap: 5, lang: "zh-TW", read: false, url: "https://example.com/tw/5" },
    ];
    const onOpen = vi.fn();
    render(<ChapterPanel title={title} onOpen={onOpen} />);
    const rows = screen.getAllByRole("listitem");
    const descriptions = ["English", "Japanese", "Spanish (Mexico)", "XX-ZZ", "ZH-TW"];
    for (const [index, row] of rows.entries()) {
      const description = descriptions[index]!;
      const indicator =
        index >= 3
          ? within(row).getByText(description)
          : within(row).getByRole("img", { name: description });
      expect(row.querySelector(".chapter-label")?.firstChild).toBe(indicator);
      expect(indicator.nextSibling).toHaveTextContent(`Chapter ${index + 1}`);
      expect(
        within(row).getByRole("button", { name: `Mark Chapter ${index + 1} read` }),
      ).toHaveAccessibleDescription(description);
      expect(
        within(row).getByRole("button", { name: `Bookmark Chapter ${index + 1}` }),
      ).toHaveAccessibleDescription(description);
      expect(
        within(row).getByRole("button", { name: `More actions for Chapter ${index + 1}` }),
      ).toHaveAccessibleDescription(description);
      if (index !== 1) {
        expect(
          within(row).getByRole("link", { name: `Open Chapter ${index + 1}` }),
        ).toHaveAccessibleDescription(description);
      }
    }
    expect(screen.queryByRole("link", { name: "Open Chapter 2" })).not.toBeInTheDocument();
    expect(within(rows[3]!).queryByRole("img")).not.toBeInTheDocument();
    expect(within(rows[4]!).queryByRole("img")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Open Chapter 3" }));
    expect(onOpen).toHaveBeenCalledWith(title.chapterLinks[2]);
  });

  it("filters unread holes and bookmarks independently of the aggregate progress", () => {
    render(<ChapterPanel title={title} onOpen={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Unread" }));
    expect(screen.queryByText("Chapter 1", { exact: true })).not.toBeInTheDocument();
    expect(screen.getByText("Chapter 2", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("Chapter 3", { exact: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Bookmarked" }));
    expect(screen.getByText("Chapter 2", { exact: true })).toBeInTheDocument();
    expect(screen.queryByText("Chapter 3", { exact: true })).not.toBeInTheDocument();
  });

  it("keeps never-opened default page positions out of the chapter list", () => {
    title.chapterLinks = [
      { id: "one", chap: 1, read: false, lastPageRead: 0 },
      { id: "two", chap: 2, read: false, lastPageRead: 0, readAt: 1000 },
    ];
    render(<ChapterPanel title={title} onOpen={vi.fn()} />);
    expect(screen.getAllByText("Page 1")).toHaveLength(1);
  });

  it("updates the current stored row and offers its previous state for Undo", async () => {
    render(<ChapterPanel title={title} onOpen={vi.fn()} />);
    await getDB().titles.update(title.id, { notes: "Edited in another tab" });
    fireEvent.click(screen.getByRole("button", { name: "Mark Chapter 2 read" }));
    await waitFor(() => expect(offerUndo).toHaveBeenCalledTimes(1));
    const current = await saved();
    expect(current.notes).toBe("Edited in another tab");
    expect(current.chapterLinks?.find((chapter) => chapter.id === "two")).toMatchObject({
      read: true,
      bookmarked: true,
      lastPageRead: 4,
    });
    expect(current.history).toEqual(title.history);
    expect(vi.mocked(offerUndo).mock.calls[0]?.[1]).toMatchObject({
      notes: "Edited in another tab",
      chapterLinks: title.chapterLinks,
    });
  });

  it("toggles bookmarks using current data even before the view rerenders", async () => {
    render(<ChapterPanel title={title} onOpen={vi.fn()} />);
    const button = screen.getByRole("button", { name: "Bookmark Chapter 1" });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(offerUndo).toHaveBeenCalledTimes(2));
    expect((await saved()).chapterLinks?.[0]?.bookmarked).toBe(false);
    expect((await saved()).history).toEqual(title.history);
  });

  it("marks only previous known chapters from the row menu", async () => {
    render(<ChapterPanel title={title} onOpen={vi.fn()} />);
    fireEvent.keyDown(screen.getByRole("button", { name: "More actions for Chapter 3" }), {
      key: "ArrowDown",
    });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Mark previous chapters read" }));
    await waitFor(() => expect(offerUndo).toHaveBeenCalledTimes(1));
    expect((await saved()).chapterLinks?.map((chapter) => chapter.read)).toEqual([
      true,
      true,
      false,
    ]);
    expect((await saved()).history).toEqual(title.history);
  });

  it("does not recreate a chapter removed in another tab", async () => {
    render(<ChapterPanel title={title} onOpen={vi.fn()} />);
    await getDB().titles.update(title.id, {
      chapterLinks: title.chapterLinks?.filter((chapter) => chapter.id !== "two"),
    });
    fireEvent.click(screen.getByRole("button", { name: "Mark Chapter 2 read" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("This chapter no longer exists."));
    expect((await saved()).chapterLinks).toHaveLength(2);
    expect(offerUndo).not.toHaveBeenCalled();
  });

  it("preserves opaque Kuroha positions as page information without inventing chapters", () => {
    title = {
      ...title,
      chapterLinks: [],
      importedReading: {
        source: "kuroha",
        position: { chapterId: "9223372036854775806", page: 8 },
        bookmarks: [{ chapterId: "9223372036854775806", pageId: "9223372036854775807", page: 2 }],
      },
    };
    render(<ChapterPanel title={title} onOpen={vi.fn()} />);
    fireEvent.click(screen.getByText("Imported reading · 1 page bookmark"));
    expect(screen.getByText("Page 9")).toBeInTheDocument();
    expect(screen.getByText("Page 3")).toBeInTheDocument();
    expect(screen.getByText("Chapter links weren’t included in this backup.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Open Chapter/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/9223372036854775806/)).not.toBeInTheDocument();
  });

  it("keeps imported history dated and does not duplicate its matched chapters", () => {
    title = {
      ...title,
      history: [{ ts: 1000, chap: 1, kind: "imported-history", chapterId: "one" }],
      importedReading: {
        source: "mihon",
        history: [
          { url: "/one", lastRead: 1000, chapterId: "one" },
          { url: "/unmatched", lastRead: 2000 },
        ],
      },
    };
    const { container } = render(<ReadingHistory title={title} />);
    expect(screen.getAllByText("Imported")).toHaveLength(2);
    expect(screen.getAllByText("Chapter 1")).toHaveLength(1);
    expect([...container.querySelectorAll("time")].map((time) => time.dateTime)).toEqual([
      new Date(2000).toISOString(),
      new Date(1000).toISOString(),
    ]);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("retains the name of a removed special chapter without showing a numeric cursor", () => {
    title = {
      ...title,
      chapterLinks: [],
      history: [
        {
          ts: 1000,
          chap: 3,
          kind: "chapter-read",
          chapterId: "removed",
          chapterLabel: "Epilogue",
          chapters: 1,
        },
      ],
      importedReading: {
        source: "mihon",
        history: [{ url: "/unknown", lastRead: 0 }],
      },
    };
    render(<ReadingHistory title={title} />);
    expect(screen.getByText("Epilogue")).toBeInTheDocument();
    expect(screen.queryByText("Chapter 3")).not.toBeInTheDocument();
    expect(screen.queryByText("Imported")).not.toBeInTheDocument();
  });
});

describe("chapter integration", () => {
  it("confirms the opened chapter variant by ID using the latest stored title", async () => {
    title.chapterLinks = [
      { id: "first", chap: 2, read: false, url: "https://example.com/first" },
      { id: "second", chap: 2, read: false, url: "https://example.com/second" },
    ];
    await getDB().titles.put(title);
    render(<TitleDetail title={title} />);
    fireEvent.click(screen.getAllByRole("link", { name: "Open Chapter 2" })[1]!);
    await getDB().titles.update(title.id, { notes: "Keep this note" });
    acceptReadingPrompt();
    await waitFor(() => expect(offerUndo).toHaveBeenCalled());
    const current = await saved();
    expect(current.notes).toBe("Keep this note");
    expect(current.chapterLinks?.map((chapter) => chapter.read)).toEqual([false, true]);
    expect(current.history.at(-1)).toMatchObject({
      kind: "chapter-read",
      chapterId: "second",
      chapters: 1,
    });
  });

  it("keeps the resume target ID through the library card and return prompt", async () => {
    title.chapterLinks = [
      { id: "already", chap: 2, read: true, url: "https://example.com/already" },
      { id: "unread", chap: 2, read: false, url: "https://example.com/unread" },
    ];
    await getDB().titles.put(title);
    render(<LibraryPage status="reading" />);
    fireEvent.click(
      screen.getAllByRole("link", { name: "Continue reading A title from chapter 2" })[0]!,
    );
    acceptReadingPrompt();
    await waitFor(() => expect(offerUndo).toHaveBeenCalled());
    expect((await saved()).chapterLinks?.map((chapter) => chapter.read)).toEqual([true, true]);
    expect((await saved()).history.at(-1)).toMatchObject({ chapterId: "unread" });
  });

  it("keeps inherited and imported locale strings when editing and adding chapters without URLs", async () => {
    title.lang = "ja";
    title.chapterLinks = [
      {
        id: "two",
        chap: 2,
        read: false,
        bookmarked: true,
        lastPageRead: 4,
        name: "Imported name",
        custom: { keep: true },
      },
      { id: "regional", chap: 4, lang: "ES_mx", read: false },
      { id: "unknown", chap: 5, lang: "xx-CUSTOM", read: false },
    ];
    await getDB().titles.put(title);
    render(<TitleForm existing={title} />);
    const form = document.getElementById("form-links")!;
    const language = within(form).getByRole("combobox", { name: "Language" });
    fireEvent.click(screen.getByRole("button", { name: "Edit chapter 2 link" }));
    expect(language).toHaveValue("");
    expect(language).toHaveDisplayValue("Same as title (Japanese)");
    fireEvent.click(screen.getByRole("button", { name: "Update chapter" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit chapter 4 link" }));
    expect(language).toHaveValue("ES_mx");
    expect(language).toHaveDisplayValue(/Spanish \(Mexico\)/);
    fireEvent.click(screen.getByRole("button", { name: "Update chapter" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit chapter 5 link" }));
    expect(language).toHaveValue("xx-CUSTOM");
    expect(language).toHaveDisplayValue(/XX-CUSTOM/);
    fireEvent.click(screen.getByRole("button", { name: "Update chapter" }));
    expect(language).toHaveValue("");
    fireEvent.change(within(form).getByRole("textbox", { name: "Chapter" }), {
      target: { value: "3" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add chapter" }));
    fireEvent.click(screen.getByRole("button", { name: "Save title" }));
    await waitFor(() => expect(offerUndo).toHaveBeenCalled());
    const current = await saved();
    expect(current.lang).toBe("ja");
    expect(current.chapterLinks?.[0]).toMatchObject({
      id: "two",
      read: false,
      bookmarked: true,
      lastPageRead: 4,
      name: "Imported name",
      custom: { keep: true },
    });
    expect(current.chapterLinks?.[0]?.lang).toBeUndefined();
    expect(current.chapterLinks?.[1]).toMatchObject({ chap: 3 });
    expect(current.chapterLinks?.[1]?.lang).toBeUndefined();
    expect(current.chapterLinks?.find((chapter) => chapter.id === "regional")?.lang).toBe("ES_mx");
    expect(current.chapterLinks?.find((chapter) => chapter.id === "unknown")?.lang).toBe(
      "xx-CUSTOM",
    );
    expect(current.chapterLinks?.every((chapter) => !chapter.url)).toBe(true);
  });
});
