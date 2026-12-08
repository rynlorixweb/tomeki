import { getDB, syncTags } from "./library-db";
import type { Title } from "./library-types";

/** Apply an action to the stored record, keeping concurrent edits and Undo's before value. */
export async function updateTitle(
  id: string,
  change: (title: Title) => Title | undefined,
  db = getDB(),
) {
  return db.transaction("rw", db.titles, db.tags, async () => {
    const current = await db.titles.get(id);
    if (!current) throw new Error("This title no longer exists.");
    const before = structuredClone(current);
    const title = change(current);
    if (!title) return undefined;
    await syncTags([title], db);
    await db.titles.put(title);
    return { before, title };
  });
}

/** A failed action must not leave only part of a selected batch changed. */
export async function updateTitles(
  ids: string[],
  change: (title: Title) => Title | undefined,
  db = getDB(),
) {
  return db.transaction("rw", db.titles, db.tags, async () => {
    const results: { before: Title; title: Title }[] = [];
    for (const id of ids) {
      const result = await updateTitle(id, change, db);
      if (result) results.push(result);
    }
    return results;
  });
}
