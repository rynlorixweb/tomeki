import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import { useLibrary } from "@/components/library-provider";
import { Button } from "@/components/ui/button";
import { getDB } from "@/lib/library-db";
import { pageHead } from "@/lib/page-head";
import { enableNotifications, notificationsEnabled, refreshReleases } from "@/lib/releases/client";
import { type Release } from "@/lib/releases/store";
import { subscription } from "@/lib/releases/adapters";

export const Route = createFileRoute("/updates")({
  head: () => pageHead("Updates", "New chapters and episodes from tracked titles."),
  component: Updates,
});
function Updates() {
  const { titles, sources, settings } = useLibrary();
  const [items, setItems] = useState<Release[]>([]);
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [enabled, setEnabled] = useState(false);
  const visible = titles.filter(
    (t) => settings.showMature || !(t.mature || sources.some((s) => s.id === t.siteId && s.adult)),
  );
  const names = new Map(visible.map((t) => [t.id, t.name]));
  const shown = items.filter((i) => names.has(i.titleId));
  const tracked = visible.filter((t) => subscription(t)).length;
  useEffect(() => {
    void notificationsEnabled()
      .then(setEnabled)
      .catch(() => {});
    const sub = liveQuery(() => getDB().releases.orderBy("foundAt").reverse().toArray()).subscribe({
      next: setItems,
      error: () => setNotice("Could not read updates."),
    });
    return () => sub.unsubscribe();
  }, []);
  async function refresh() {
    setBusy(true);
    try {
      const r = await refreshReleases(true);
      setNotice(
        r.failed
          ? `${r.failed} source checks failed. Retry when available.`
          : r.checked
            ? "Up to date."
            : "A check is already running.",
      );
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Check failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <h1>Updates</h1>
        <Button disabled={busy || !tracked} onClick={refresh}>
          {busy ? "Checking…" : "Refresh"}
        </Button>
      </div>
      <label className="toggle">
        <input
          type="checkbox"
          checked={enabled}
          onChange={async (e) => {
            try {
              const wanted = e.target.checked;
              const on = await enableNotifications(wanted);
              setEnabled(on);
              if (wanted && !on) setNotice("Allow notifications in device settings.");
            } catch {
              setNotice("Notifications unavailable.");
            }
          }}
        />
        Release notifications
      </label>
      {notice && <p role="status">{notice}</p>}
      {!shown.length && (
        <p className="section-note">
          {tracked ? "No new releases yet." : "Open a library title and choose Track updates."}
        </p>
      )}
      <div className="managed-sources">
        {shown.map((i) => (
          <Link
            className="source-row"
            key={JSON.stringify([i.titleId, i.source, i.id])}
            to="/title/$id"
            params={{ id: i.titleId }}
          >
            <span className="source-label">
              <strong>{names.get(i.titleId)}</strong>
              <small>{i.label}</small>
            </span>
            ›
          </Link>
        ))}
      </div>
    </>
  );
}
