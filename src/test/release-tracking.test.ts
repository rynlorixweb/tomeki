import "fake-indexeddb/auto";
import Dexie from "dexie";
import { describe, expect, it, afterEach, vi } from "vitest";
import { LibraryDB } from "@/lib/library-db";
import { emptyTitle } from "@/lib/library-types";
import { refreshTracked } from "@/lib/releases/store";
import { fetchItems, feedItems, subscription } from "@/lib/releases/adapters";

const db = new LibraryDB("release-test");
const title = {
  ...emptyTitle(),
  id: "legacy",
  progress: { chap: 9, ts: 1 },
  trackReleases: true,
  releaseFeed: "https://example.test/feed",
};
const item = (id: string) => ({ id, label: id });
afterEach(async () => {
  await db.delete();
  await db.open();
});
describe("release checks", () => {
  it("migrates a v1 library without changing saved chapters or progress", async () => {
    await db.delete();
    const legacy = new Dexie(db.name);
    legacy
      .version(1)
      .stores({
        titles: "id,name,status,type,siteId,updatedAt,*tags,*tagIds",
        sources: "id,name,url",
        tags: "id,&name",
        images: "ref",
        settings: "id",
        snapshots: "++id,createdAt",
        metadata: "id",
      });
    await legacy.table("titles").put(title);
    legacy.close();
    await db.open();
    expect(await db.titles.get(title.id)).toEqual(title);
    expect(await db.releaseChecks.count()).toBe(0);
  });
  it("baselines after first success, skips overlap, survives reopen and deduplicates retries", async () => {
    await db.titles.put(title);
    const fail = () => Promise.reject(new Error("offline"));
    expect((await refreshTracked(fail, true, db)).failed).toBe(1);
    const load = vi.fn(async () => [item("1"), item("2")]);
    await Promise.all([refreshTracked(load, true, db), refreshTracked(load, true, db)]);
    expect(await db.releases.count()).toBe(0);
    expect((await db.releaseChecks.get(title.id))?.seen).toEqual(["1", "2"]);
    db.close();
    await db.open();
    await refreshTracked(fail, true, db);
    const next = () => Promise.resolve([item("3"), item("3"), item("1")]);
    const calls = await Promise.all([
      refreshTracked(next, true, db),
      refreshTracked(next, true, db),
    ]);
    expect(calls.flatMap((x) => x.found).map((x) => x.id)).toEqual(["3"]);
    expect((await refreshTracked(next, true, db)).found).toEqual([]);
    expect(await db.titles.get(title.id)).toEqual(title);
  });
  it("discards a response after the user changes the feed", async () => {
    await db.titles.put(title);
    await refreshTracked(async () => [item("old")], true, db);
    await refreshTracked(
      async () => {
        await db.titles.update(title.id, { releaseFeed: "https://else.test/feed" });
        return [item("stale")];
      },
      true,
      db,
    );
    expect(await db.releases.count()).toBe(0);
    expect((await refreshTracked(async () => [item("new baseline")], true, db)).found).toEqual([]);
  });
  it("rejects incomplete responses and reads stable RSS/Atom IDs", async () => {
    expect(() => feedItems("<rss/>", title.releaseFeed)).toThrow();
    expect(() => feedItems("<html/>", title.releaseFeed)).toThrow();
    expect(
      feedItems(
        '<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>e1</id><link href="/1"/><title>Special</title></entry></feed>',
        title.releaseFeed,
      ),
    ).toEqual([{ id: "e1", label: "Special", url: "https://example.test/1" }]);
    expect(
      feedItems(
        "<rss><channel><item><guid>stable</guid><title>Episode 1</title></item></channel></rss>",
        title.releaseFeed,
      )[0]?.id,
    ).toBe("stable");
    const sub = subscription({
      ...title,
      releaseFeed: "",
      url: "https://myanimelist.net/anime/1/Cowboy_Bebop",
    })!;
    const transport = {
      text: vi
        .fn()
        .mockResolvedValueOnce(
          JSON.stringify({ pagination: { has_next_page: true }, data: [{ mal_id: 1 }] }),
        )
        .mockRejectedValueOnce(Error("offline")),
      chapters: vi.fn(),
    };
    await expect(fetchItems(sub, transport)).rejects.toThrow("offline");
    expect(transport.text.mock.calls[1]?.[0]).toContain("page=2");
  });
});
