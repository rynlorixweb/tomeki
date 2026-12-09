import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TitleDetail } from "@/components/title-detail";
import { TitleCard } from "@/components/title-card";
import { LibraryPage } from "@/components/library-page";
import { getDB } from "@/lib/library-db";
import { emptyTitle, type Title } from "@/lib/library-types";
import { offerUndo } from "@/lib/undo";
import { toast } from "sonner";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: ComponentProps<"a"> & { to: string }) => <a href={to}>{children}</a>,
  useNavigate: () => vi.fn(),
}));
vi.mock("@/components/library-provider", () => ({
  useLibrary: () => ({
    titles: libraryTitles,
    sources: [],
    tags: [],
    loading: false,
    settings: { hideMatureCovers: false, showMature: true, layout: "grid" },
  }),
}));
vi.mock("@/components/cover", () => ({ Cover: () => null }));
vi.mock("@/lib/undo", () => ({ offerUndo: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));

let title: Title;
let libraryTitles: Title[];
beforeEach(async () => {
  vi.clearAllMocks();
  await getDB().delete();
  await getDB().open();
  title = {
    ...emptyTitle(),
    name: "A title",
    latest: { chap: 10, ts: 0 },
    url: "https://example.com/title",
  };
  libraryTitles = [title];
  await getDB().titles.put(title);
});

afterEach(async () => {
  cleanup();
  await getDB().delete();
});

async function saved() {
  const current = await getDB().titles.get(title.id);
  expect(current).toBeDefined();
  return current!;
}

describe("reading updates from stale title renders", () => {
  it("shows the saved state without displaying the inline progress editor", async () => {
    await getDB().titles.update(title.id, { progress: { chap: 4, ts: 10 } });
    render(<TitleDetail title={{ ...title, progress: { chap: 4, ts: 10 } }} />);
    expect(screen.getByRole("button", { name: "Added to library" }).getAttribute("aria-disabled")).toBe("true");
    expect(screen.queryByRole("heading", { name: "Reading progress" })).toBeNull();
    expect(screen.queryByRole("spinbutton", { name: "Current chapter" })).toBeNull();
    expect(screen.getByRole("link", { name: "Edit" })).toBeDefined();
    expect((await saved()).progress?.chap).toBe(4);
  });

  it("uses current metadata when the delayed finished-chapter action is accepted", async () => {
    render(<TitleDetail title={title} />);
    fireEvent.click(screen.getByRole("link", { name: "Start Reading" }));
    await waitFor(async () => expect((await saved()).status).toBe("reading"));
    fireEvent.focus(window);
    expect(toast).toHaveBeenCalled();
    const options = vi.mocked(toast).mock.calls[0]?.[1];
    const action = options?.action;
    if (!action || typeof action !== "object" || !("onClick" in action))
      throw new Error("Missing reading action");

    await getDB().titles.update(title.id, {
      notes: "New notes",
      pubStatus: "completed",
      latest: { chap: 1, ts: 0 },
    });
    fireEvent.click(screen.getByRole("button", { name: "Toggle favorite" }));
    await waitFor(async () => expect((await saved()).favorite).toBe(true));
    action.onClick({} as Parameters<typeof action.onClick>[0]);
    await waitFor(() => expect(offerUndo).toHaveBeenCalled());

    expect(await saved()).toMatchObject({
      status: "completed",
      notes: "New notes",
      favorite: true,
      progress: { chap: 1 },
    });
  });

  it("does not recreate a deleted title when an old reading action fires", async () => {
    render(<TitleDetail title={title} />);
    fireEvent.click(screen.getByRole("link", { name: "Start Reading" }));
    await waitFor(async () => expect((await saved()).status).toBe("reading"));
    fireEvent.focus(window);
    const action = vi.mocked(toast).mock.calls[0]?.[1]?.action;
    if (!action || typeof action !== "object" || !("onClick" in action))
      throw new Error("Missing reading action");

    await getDB().titles.delete(title.id);
    action.onClick({} as Parameters<typeof action.onClick>[0]);
    await waitFor(() => expect(screen.queryByRole("alert")).toBeTruthy());
    expect(await getDB().titles.get(title.id)).toBeUndefined();
    expect(offerUndo).not.toHaveBeenCalled();
  });

  it("keeps reading data when a stale library card toggles a favorite", async () => {
    render(
      <TitleCard
        title={title}
        coverHidden={false}
        statusCard={false}
        selecting={false}
        picked={false}
        onTogglePick={vi.fn()}
        onContinue={vi.fn()}
      />,
    );
    await getDB().titles.update(title.id, {
      status: "reading",
      progress: { chap: 4, ts: 10 },
      history: [{ chap: 4, ts: 10, kind: "read" }],
    });

    fireEvent.click(screen.getByRole("button", { name: "Add favorite A title" }));
    await waitFor(async () => expect((await saved()).favorite).toBe(true));

    expect(await saved()).toMatchObject({
      status: "reading",
      progress: { chap: 4 },
      history: [{ chap: 4, ts: 10, kind: "read" }],
    });
  });

  it("keeps current progress and captures it for Undo when the library changes status in bulk", async () => {
    render(<LibraryPage />);
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    fireEvent.click(screen.getByRole("button", { name: "Select A title" }));
    await getDB().titles.update(title.id, {
      progress: { chap: 4, ts: 10 },
      history: [{ chap: 4, ts: 10, kind: "read" }],
    });

    fireEvent.change(screen.getByRole("combobox", { name: "Move selected to status" }), {
      target: { value: "on_hold" },
    });
    await waitFor(() => expect(offerUndo).toHaveBeenCalled());

    expect(await saved()).toMatchObject({
      status: "on_hold",
      progress: { chap: 4 },
      history: [{ chap: 4, ts: 10, kind: "read" }],
    });
    expect(vi.mocked(offerUndo).mock.calls[0]?.[1]).toMatchObject([
      { status: "plan", progress: { chap: 4 } },
    ]);
  });

  it("rolls back the entire batch if a selected title was deleted before saving", async () => {
    const deleted = { ...emptyTitle(), name: "Deleted title" };
    libraryTitles.push(deleted);
    await getDB().titles.put(deleted);
    render(<LibraryPage />);
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    fireEvent.click(screen.getByRole("button", { name: "Select all" }));
    await getDB().titles.delete(deleted.id);

    fireEvent.change(screen.getByRole("combobox", { name: "Move selected to status" }), {
      target: { value: "on_hold" },
    });
    await waitFor(() => expect(toast.error).toHaveBeenCalled());

    expect(await saved()).toEqual(title);
    expect(await getDB().titles.get(deleted.id)).toBeUndefined();
    expect(offerUndo).not.toHaveBeenCalled();
  });
});
