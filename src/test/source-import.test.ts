import "fake-indexeddb/auto";
import { afterEach, expect, it } from "vitest";
import { importLibrary, initialize, LibraryDB } from "@/lib/library-db";
import { emptyTitle, initialSources } from "@/lib/library-types";
const db = new LibraryDB("source-import");
afterEach(async () => {
  await db.delete();
  await db.open();
});
it("retains the library source when a backup reuses its ID for a different site", async () => {
  const old = { ...initialSources[0]!, url: "https://first.test/", enabled: false };
  const other = { ...old, name: "Another site", url: "https://other.test/" };
  await db.sources.put(old);
  await db.titles.put({ ...emptyTitle(), id: "first", name: "First", siteId: old.id });
  const backup = {
    app: "tomeki",
    version: 1,
    settings: {},
    imgs: {},
    sources: [other],
    titles: [{ ...emptyTitle(), id: "second", name: "Second", siteId: old.id }],
  };
  await importLibrary(backup, "skip", false, db);
  await importLibrary(backup, "skip", false, db);
  expect(await db.sources.get(old.id)).toEqual(old);
  const title = await db.titles.get("second");
  expect((await db.sources.get(title!.siteId!))?.url).toBe(other.url);
  expect(await db.sources.count()).toBe(2);
});
it("preserves existing source preferences when recovering a missing settings record", async () => {
  const old = { ...initialSources[0]!, url: "https://custom.test/", enabled: false };
  await db.sources.put(old);
  await initialize(db);
  expect(await db.sources.get(old.id)).toEqual(old);
});
