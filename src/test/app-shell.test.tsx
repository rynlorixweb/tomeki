import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/app-shell";
import { initialSources } from "@/lib/library-types";

const { navigate, route } = vi.hoisted(() => ({
  navigate: vi.fn(),
  route: { pathname: "/reading", search: {} as { q?: string } },
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, onClick, ...props }: ComponentProps<"a"> & { to: string }) => (
    <a
      href={to}
      {...props}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
    >
      {children}
    </a>
  ),
  useLocation: () => route,
  useNavigate: () => navigate,
}));
vi.mock("@/components/library-provider", () => ({
  useLibrary: () => ({
    titles: [],
    sources: initialSources,
    settings: { showMature: false, hideMatureCovers: true },
    error: "",
    loading: false,
    setDraftName: vi.fn(),
  }),
}));

beforeEach(() => {
  vi.useFakeTimers();
  navigate.mockClear();
  route.pathname = "/reading";
  route.search = {};
  document.documentElement.dataset["theme"] = "dark";
  localStorage.removeItem("tomeki-theme");
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("catalogue shell", () => {
  it("keeps source discovery and mobile navigation available and identifies the current page", () => {
    render(
      <AppShell>
        <h1>Reading</h1>
      </AppShell>,
    );

    const tabs = within(screen.getByRole("navigation", { name: "Library status" }));
    expect(tabs.getAllByRole("link").map(link => link.textContent)).toEqual([
      "Library", "Reading", "Plan to read", "Completed", "On hold", "Dropped",
    ]);
    expect(tabs.queryByText(/^[0-9]+$/)).not.toBeInTheDocument();
    expect(tabs.getByRole("link", { name: /^Library/ })).toHaveAttribute("href", "/");
    expect(tabs.getByRole("link", { name: /^Reading/ })).toHaveAttribute("aria-current", "page");
    expect(tabs.getByRole("link", { name: /^Library/ })).not.toHaveAttribute("aria-current");
    const mobile = within(screen.getByRole("navigation", { name: "Quick navigation" }));
    expect(mobile.getByRole("link", { name: "Reading" })).toHaveAttribute("aria-current", "page");
    expect(mobile.getByRole("link", { name: "Sources" })).toHaveAttribute("href", "/sources");
  });

  it("debounces library searches and cancels the pending search when submitted or cleared", () => {
    render(
      <AppShell>
        <h1>Library</h1>
      </AppShell>,
    );
    const search = screen.getByRole("combobox", { name: "Search library" });

    fireEvent.change(search, { target: { value: "solo" } });
    expect(navigate).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(200));
    expect(navigate).toHaveBeenLastCalledWith({ to: "/", search: { q: "solo" }, replace: true });

    navigate.mockClear();
    fireEvent.change(search, { target: { value: "tower" } });
    fireEvent.submit(search.closest("form")!);
    expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: "/", search: { q: "tower" } });
    act(() => vi.advanceTimersByTime(300));
    expect(navigate).toHaveBeenCalledTimes(1);

    fireEvent.change(search, { target: { value: "another" } });
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(search).toHaveValue("");
    expect(navigate).toHaveBeenLastCalledWith({ to: "/", search: { q: "" }, replace: true });
    act(() => vi.advanceTimersByTime(300));
    expect(navigate).toHaveBeenCalledTimes(2);
  });

  it("keeps website suggestions keyboard accessible and dismisses them after opening or leaving", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(
      <AppShell>
        <h1>Library</h1>
      </AppShell>,
    );
    const search = screen.getByRole("combobox", { name: "Search library" });

    act(() => search.focus());
    fireEvent.keyDown(search, { key: "ArrowDown" });
    const first = screen.getByRole("option", { name: "Open MangaFire" });
    expect(first).toHaveAttribute("aria-selected", "true");
    expect(search).toHaveAttribute("aria-activedescendant", first.id);
    fireEvent.keyDown(search, { key: "Enter" });
    expect(open).not.toHaveBeenCalled();
    expect(screen.getByTitle("Source website")).toHaveAttribute("src","https://mangafire.to/");
    fireEvent.keyDown(document.activeElement!,{key:"Escape"});
    expect(search).toHaveAttribute("aria-expanded", "false");
    expect(navigate).not.toHaveBeenCalled();

    fireEvent.click(search);
    fireEvent.keyDown(search, { key: "Escape" });
    expect(search).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(search);
    fireEvent.pointerDown(screen.getByRole("heading", { name: "Library" }));
    expect(search).toHaveAttribute("aria-expanded", "false");
  });

  it("focuses search with slash without stealing focus while typing", () => {
    render(
      <AppShell>
        <label>
          Notes
          <input />
        </label>
      </AppShell>,
    );
    const search = screen.getByRole("combobox", { name: "Search library" });
    const notes = screen.getByRole("textbox", { name: "Notes" });

    act(() => notes.focus());
    fireEvent.keyDown(notes, { key: "/" });
    expect(notes).toHaveFocus();
    fireEvent.keyDown(document.body, { key: "/" });
    expect(search).toHaveFocus();
  });

  it("keeps theme changes and menu destinations usable from the header", () => {
    render(
      <AppShell>
        <h1>Library</h1>
      </AppShell>,
    );
    const header = within(screen.getByRole("banner"));

    fireEvent.click(header.getByRole("button", { name: "Switch to light theme" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(localStorage.getItem("tomeki-theme")).toBe("light");
    fireEvent.click(header.getByRole("button", { name: "Open menu" }));
    const dialog = screen.getByRole("dialog", { name: "Tomeki" });
    fireEvent.click(within(dialog).getByRole("button", {name: "AMOLED black"}));
    expect(document.documentElement).toHaveAttribute("data-theme","amoled");
    expect(localStorage.getItem("tomeki-theme")).toBe("amoled");
    const sources = within(dialog).getByRole("link", { name: "Sources" });
    expect(sources).toHaveAttribute("href", "/sources");
    fireEvent.click(sources);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
