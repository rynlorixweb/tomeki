import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { exportLibrary, importLibrary, LibraryDB } from "@/lib/library-db";
import { findDuplicate, resolveTitles } from "@/lib/library-rules";
import { emptyTitle, type Backup, type Title } from "@/lib/library-types";

const databases: LibraryDB[] = [];
const oldCover = "b2xk";
const newCover = "bmV3";

afterEach(async () => {
  for (const db of databases) await db.delete();
  databases.length = 0;
});

function title(id: string, fields: Partial<Title> = {}): Title {
  return { ...emptyTitle(), id, name: id, ...fields };
}

function backup(titles: Title[], imgs: Record<string, string>): Backup {
  return { app: "tomeki", version: 1, titles, imgs, sources: [], settings: {} };
}

async function library(titles: Title[], imgs: Record<string, string>) {
  const db = new LibraryDB(`import-integrity-${crypto.randomUUID()}`);
  databases.push(db);
  await db.titles.bulkPut(titles);
  await db.images.bulkPut(Object.entries(imgs).map(([ref, data]) => ({ ref, data })));
  return db;
}

describe("import identity", () => {
  it("updates the exact ID when another title matches its incoming URL", () => {
    const urlMatch = title("url-match", { url: "https://example.com/series/a" });
    const idMatch = title("id-match", { url: "https://example.com/series/b", retained: true });
    const incoming = title(idMatch.id, { name: "Updated", url: urlMatch.url });

    for (const existing of [
      [urlMatch, idMatch],
      [idMatch, urlMatch],
    ]) {
      expect(findDuplicate(incoming, existing)).toBe(idMatch);
      const result = resolveTitles([incoming], existing, "update");
      expect(result).toMatchObject({ added: 0, updated: 1, skipped: 0 });
      expect(result.titles.find((t) => t.id === urlMatch.id)).toEqual(urlMatch);
      expect(result.titles.find((t) => t.id === idMatch.id)).toMatchObject({
        name: "Updated",
        retained: true,
      });
      expect(new Set(result.titles.map((t) => t.id)).size).toBe(2);
    }
  });
});

describe("import cover isolation", () => {
  it("keeps a skipped title and its cover, without storing the rejected collision", async () => {
    const existing = title("existing", { coverRef: "cover", originalField: true });
    const db = await library([existing], { cover: oldCover });
    await db.metadata.put({ id: "backup-extra", value: { oldMetadata: true } });
    const input = {
      ...backup([title(existing.id, { name: "Skipped", coverRef: "cover" })], { cover: newCover }),
      importedMetadata: true,
    };

    expect(await importLibrary(input, "skip", false, db)).toEqual({
      added: 0,
      updated: 0,
      skipped: 1,
    });
    expect(await db.titles.get(existing.id)).toMatchObject(existing);
    expect(await db.images.toArray()).toEqual([{ ref: "cover", data: oldCover }]);
    expect(await exportLibrary(db)).toMatchObject({ oldMetadata: true, importedMetadata: true });
    expect((await db.snapshots.toArray())[0]?.backup).toMatchObject({
      titles: [existing],
      imgs: { cover: oldCover },
      oldMetadata: true,
    });
  });

  it("gives a separately imported duplicate its own cover and preserves title metadata", async () => {
    const existing = title("existing", { coverRef: "cover" });
    const db = await library([existing], { cover: oldCover });
    const input = backup(
      [title(existing.id, { name: "Separate", coverRef: "cover", custom: { keep: true } })],
      { cover: newCover },
    );

    expect(await importLibrary(input, "separate", false, db)).toEqual({
      added: 1,
      updated: 0,
      skipped: 0,
    });
    const output = await exportLibrary(db);
    const imported = output.titles.find((t) => t.id !== existing.id);
    expect(imported).toMatchObject({
      name: "Separate",
      importedOriginalId: existing.id,
      custom: { keep: true },
    });
    expect(imported?.coverRef).not.toBe(existing.coverRef);
    expect(output.imgs["cover"]).toBe(oldCover);
    expect(output.imgs[imported?.coverRef ?? ""]).toBe(newCover);
    expect(input.titles[0]?.coverRef).toBe("cover");
  });

  it("remaps new-title covers without colliding with existing or incoming image keys", async () => {
    const existing = title("existing", { coverRef: "cover" });
    const reserved = title("reserved", { coverRef: "cover:import:1" });
    const db = await library([existing, reserved], {
      cover: oldCover,
      "cover:import:1": "cmVzZXJ2ZWQ=",
    });
    const input = backup(
      [title("new", { coverRef: "cover" }), title("other", { coverRef: "cover:import:2" })],
      { cover: newCover, "cover:import:2": "b3RoZXI=", orphan: "b3JwaGFu" },
    );

    await importLibrary(input, "skip", false, db);
    const output = await exportLibrary(db);
    const importedRef = output.titles.find((t) => t.id === "new")?.coverRef ?? "";
    expect(importedRef).not.toBe("cover");
    expect(importedRef).not.toBe("cover:import:1");
    expect(importedRef).not.toBe("cover:import:2");
    expect(output.imgs).toMatchObject({
      cover: oldCover,
      "cover:import:1": "cmVzZXJ2ZWQ=",
      "cover:import:2": "b3RoZXI=",
    });
    expect(output.imgs["orphan"]).toBeUndefined();
    expect(await db.images.get("orphan")).toEqual({ ref: "orphan", data: "b3JwaGFu" });
    expect(output.imgs[importedRef]).toBe(newCover);
  });

  it("keeps a dangling existing cover reference separate from an unrelated incoming image", async () => {
    const existing = title("existing", { coverRef: "missing-cover" });
    const db = await library([existing], {});

    await importLibrary(
      backup([title("new", { coverRef: "missing-cover" })], { "missing-cover": newCover }),
      "skip",
      false,
      db,
    );
    const output = await exportLibrary(db);
    const importedRef = output.titles.find((t) => t.id === "new")?.coverRef ?? "";
    expect(await db.titles.get(existing.id)).toMatchObject({ coverRef: "missing-cover" });
    expect(output.imgs["missing-cover"]).toBeUndefined();
    expect(output.imgs[importedRef]).toBe(newCover);
    expect((await db.snapshots.toArray())[0]?.backup).toMatchObject({
      titles: [existing],
      imgs: {},
    });
  });

  it("updates an accepted cover without changing another title sharing the old ref", async () => {
    const existing = title("existing", { coverRef: "cover" });
    const sibling = title("sibling", { coverRef: "cover" });
    const db = await library([existing, sibling], { cover: oldCover });

    await importLibrary(
      backup([title(existing.id, { name: "Updated", coverRef: "cover" })], { cover: newCover }),
      "update",
      false,
      db,
    );
    const output = await exportLibrary(db);
    const updatedRef = output.titles.find((t) => t.id === existing.id)?.coverRef ?? "";
    expect(output.titles.find((t) => t.id === sibling.id)?.coverRef).toBe("cover");
    expect(output.imgs["cover"]).toBe(oldCover);
    expect(output.imgs[updatedRef]).toBe(newCover);
  });

  it("retains an existing cover when the update omits its cover reference", async () => {
    const existing = title("existing", { coverRef: "cover" });
    const db = await library([existing], { cover: oldCover });

    await importLibrary(
      backup([title(existing.id, { name: "Updated" })], { cover: newCover }),
      "update",
      false,
      db,
    );
    expect(await db.titles.get(existing.id)).toMatchObject({ name: "Updated", coverRef: "cover" });
    expect(await db.images.toArray()).toEqual([{ ref: "cover", data: oldCover }]);
  });

  it("reuses an identical cover without changing its reference", async () => {
    const db = await library([title("existing", { coverRef: "cover" })], { cover: oldCover });

    await importLibrary(
      backup([title("new", { coverRef: "cover" })], { cover: oldCover }),
      "skip",
      false,
      db,
    );
    expect(await db.titles.get("new")).toMatchObject({ coverRef: "cover" });
    expect(await db.images.toArray()).toEqual([{ ref: "cover", data: oldCover }]);
  });

  it("preserves replacement refs and orphan image data while snapshotting the old covers", async () => {
    const existing = title("existing", { coverRef: "cover" });
    const db = await library([existing], { cover: oldCover });
    const input = backup([title("replacement", { coverRef: "cover" })], {
      cover: newCover,
      orphan: "b3JwaGFu",
    });

    await importLibrary(input, "skip", true, db);
    const output = await exportLibrary(db);
    expect(output.titles).toHaveLength(1);
    expect(output.titles[0]).toMatchObject({ id: "replacement", coverRef: "cover" });
    expect(output.imgs).toEqual({ cover: newCover });
    expect(await db.images.get("orphan")).toEqual({ ref: "orphan", data: "b3JwaGFu" });
    expect((await db.snapshots.toArray())[0]).toMatchObject({
      label: "Before replacement",
      backup: { titles: [existing], imgs: { cover: oldCover } },
    });
  });
});

it('reuses the same remapped cover across repeated update imports', async () => {
  const db = await library([title('old', { coverRef:'cover' })], { cover:oldCover });
  const input = backup([title('other', { coverRef:'cover' })], { cover:newCover });
  await importLibrary(input, 'update', false, db);
  const expected = await db.titles.get('other');
  await importLibrary(input, 'update', false, db);
  expect((await db.titles.get('other'))?.coverRef).toBe(expected?.coverRef);
  expect(await db.images.count()).toBe(2);
});
