import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TitleCard } from "@/components/title-card";
import { emptyTitle, type Title } from "@/lib/library-types";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    params,
    ...props
  }: ComponentProps<"a"> & { to: string; params?: { id: string } }) => (
    <a href={to.replace("$id", params?.id ?? "")} {...props} />
  ),
}));
vi.mock("@/components/cover", () => ({ Cover: () => null }));

afterEach(cleanup);

function title(patch: Partial<Title> = {}): Title {
  return {
    ...emptyTitle(),
    id: "title",
    name: "A title",
    url: "https://example.com/title",
    ...patch,
  };
}

function renderCard(record: Title, props: Partial<ComponentProps<typeof TitleCard>> = {}) {
  const onContinue = vi.fn();
  const onTogglePick = vi.fn();
  const result = render(
    <TitleCard
      title={record}
      coverHidden={false}
      statusCard={true}
      selecting={false}
      picked={false}
      onContinue={onContinue}
      onTogglePick={onTogglePick}
      {...props}
    />,
  );
  return { ...result, onContinue, onTogglePick };
}

describe("catalogue card presentation", () => {
  it("shows the saved chapter when the next chapter has no link and opens that same target", () => {
    const record = title({
      progress: { chap: 4, ts: 0 },
      latest: { chap: 10, ts: 0 },
      chapterLinks: [{ id: "chapter-4", chap: 4, url: "https://example.com/chapter/4" }],
    });
    const { container, onContinue } = renderCard(record);

    expect(container.querySelector(".card-chapter")).toHaveTextContent(/^Ch\. 4$/);
    const links = screen.getAllByRole("link", { name: "Continue reading A title from chapter 4" });
    for (const link of links) {
      expect(link).toHaveAttribute("href", "https://example.com/chapter/4");
      fireEvent.click(link);
    }
    expect(onContinue).toHaveBeenCalledTimes(links.length);
    expect(onContinue).toHaveBeenLastCalledWith(record, 4, "chapter-4");
  });

  it.each([
    { read: 0, label: "Start" },
    { read: 4, label: "Continue" },
  ])("uses $label when the website link has no known chapter", ({ read, label }) => {
    const record = title({ progress: { chap: read, ts: 0 }, latest: { chap: 0, ts: 0 } });
    const { container, onContinue } = renderCard(record);

    expect(container.querySelector(".card-chapter")).toHaveTextContent(new RegExp(`^${label}$`));
    expect(screen.queryByRole("link", { name: /from chapter/ })).not.toBeInTheDocument();
    const link = screen.getAllByRole("link", { name: `${label} reading A title` })[0]!;
    expect(link).toHaveAttribute("href", record.url);
    fireEvent.click(link);
    expect(onContinue).toHaveBeenCalledWith(record, null, undefined);
  });

  it("uses the highest known chapter for progress, including saved chapter links", () => {
    const record = title({
      progress: { chap: 4, ts: 0 },
      latest: { chap: 5, ts: 0 },
      chapterLinks: [{ id: "chapter-20", chap: 20, url: "https://example.com/chapter/20" }],
    });
    const { container } = renderCard(record, { statusCard: false });

    expect(container.querySelector(".meta-left")).toHaveTextContent(/^Ch\. 4 \/ 20$/);
    expect(screen.getByText("Read 4 of 20 chapters")).toBeInTheDocument();
  });

  it("keeps unknown totals distinct from zero chapters", () => {
    const { container } = renderCard(title(), { statusCard: false });
    expect(container.querySelector(".meta-left")).toHaveTextContent(/^Ch\. 0 \/ —$/);
  });

  it("shows caught-up status and removes reading actions for a finished series", () => {
    const record = title({ progress: { chap: 10, ts: 0 }, latest: { chap: 10, ts: 0 } });
    const { container, rerender } = renderCard(record);
    expect(container.querySelector(".card-chapter")).toHaveTextContent("Caught up");

    rerender(
      <TitleCard
        title={{ ...record, pubStatus: "completed" }}
        coverHidden={false}
        statusCard={true}
        selecting={false}
        picked={false}
        onContinue={vi.fn()}
        onTogglePick={vi.fn()}
      />,
    );
    expect(container.querySelector(".card-chapter")).toHaveTextContent(/^Ch\. 10$/);
    expect(screen.queryByRole("link", { name: /reading A title/ })).not.toBeInTheDocument();
  });

  it("keeps selection and favorites available without exposing a Continue action while selecting", () => {
    const record = title({ progress: { chap: 4, ts: 0 }, latest: { chap: 10, ts: 0 } });
    const { onTogglePick, onContinue } = renderCard(record, { selecting: true, picked: true });

    expect(screen.queryByRole("link", { name: /reading A title/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add favorite A title" })).toBeInTheDocument();
    const select = screen.getByRole("button", { name: "Select A title" });
    expect(select).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(select);
    expect(onTogglePick).toHaveBeenCalledWith(record.id);
    expect(onContinue).not.toHaveBeenCalled();
  });

  it("labels the saved edit date and keeps the title below metadata without flags or an empty type badge", () => {
    const updatedAt = new Date("2026-05-06T12:00:00Z").getTime();
    const { container } = renderCard(
      title({ updatedAt, releaseDate: "2027-02-01", type: " ", lang: "ja" }),
    );
    const info = container.querySelector(".title-info");
    expect(info).not.toBeNull();
    const date = within(info as HTMLElement).getByTitle(/^Updated /);
    expect(date).toHaveTextContent(
      new Date(updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    );
    expect(info?.lastElementChild).toBe(screen.getByRole("link", { name: "A title" }));
    expect(container.querySelector(".title-meta")).not.toHaveTextContent("🇯🇵");
    expect(container.querySelector(".type-badge")).not.toBeInTheDocument();
  });
});
