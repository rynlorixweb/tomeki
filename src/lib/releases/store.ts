import { getDB, type LibraryDB } from "../library-db";
import { subscription, type Item, type Subscription } from "./adapters";

export interface Release extends Item {
  titleId: string;
  source: string;
  foundAt: number;
}
export interface Check {
  titleId: string;
  source: string;
  seen?: string[];
  lease?: string;
  started: number;
  finished?: number;
  error?: boolean;
}
export async function refreshTracked(
  load: (sub: Subscription) => Promise<Item[]>,
  manual = false,
  db: LibraryDB = getDB(),
) {
  const found: Release[] = [];
  const [titles, settings, sources] = await Promise.all([
    db.titles.toArray(),
    db.settings.get("preferences"),
    db.sources.toArray(),
  ]);
  const hiddenSources = new Set(sources.filter((s) => s.adult).map((s) => s.id));
  let failed = 0,
    checked = 0;
  for (const title of titles) {
    if (settings?.showMature === false && (title.mature || hiddenSources.has(title.siteId ?? "")))
      continue;
    const sub = subscription(title);
    if (!sub) continue;
    const now = Date.now(),
      token = crypto.randomUUID();
    const claimed = await db.transaction("rw", db.releaseChecks, async () => {
      const old = await db.releaseChecks.get(title.id);
      if (
        old?.source === sub.key &&
        ((old.lease && now - old.started < 10 * 60_000) ||
          (!manual && now - (old.finished ?? 0) < (old.error ? 5 : 30) * 60_000))
      )
        return false;
      await db.releaseChecks.put({
        ...(old?.source === sub.key ? old : {}),
        titleId: title.id,
        source: sub.key,
        started: now,
        lease: token,
      });
      return true;
    });
    if (!claimed) continue;
    try {
      const items = await load(sub);
      const fresh = await db.transaction(
        "rw",
        [db.titles, db.releaseChecks, db.releases],
        async () => {
          const old = await db.releaseChecks.get(title.id);
          const current = await db.titles.get(title.id);
          if (old?.lease !== token || !current || subscription(current)?.key !== sub.key) return [];
          const seen = new Set(old.seen);
          const newItems: Release[] = [];
          for (const item of items) {
            if (seen.has(item.id)) continue;
            seen.add(item.id);
            if (old.seen)
              newItems.push({ ...item, titleId: title.id, source: sub.key, foundAt: Date.now() });
          }
          // A re-enabled subscription may already have durable inbox entries.
          const existing = await db.releases.bulkGet(
            newItems.map((x) => [x.titleId, x.source, x.id]),
          );
          const unique = newItems.filter((_, i) => !existing[i]);
          await db.releases.bulkAdd(unique);
          await db.releaseChecks.put({
            titleId: title.id,
            source: sub.key,
            seen: [...seen],
            started: now,
            finished: Date.now(),
          });
          return unique;
        },
      );
      found.push(...fresh);
      checked++;
    } catch {
      failed++;
      await db.transaction("rw", db.releaseChecks, async () => {
        const state = await db.releaseChecks.get(title.id);
        if (state?.lease === token) {
          delete state.lease;
          await db.releaseChecks.put({ ...state, error: true, finished: Date.now() });
        }
      });
    }
  }
  return { found, failed, checked };
}

export async function configureTracking(id: string, enabled: boolean, feed: string, db = getDB()) {
  await db.transaction("rw", db.titles, db.releaseChecks, async () => {
    const old = await db.titles.get(id);
    if (!old) throw new Error("Title no longer exists");
    const next = { ...old, trackReleases: enabled, releaseFeed: feed };
    if (subscription(old)?.key !== subscription(next)?.key || !enabled)
      await db.releaseChecks.delete(id);
    await db.titles.update(id, { trackReleases: enabled, releaseFeed: feed });
  });
}
