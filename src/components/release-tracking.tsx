import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { configureTracking } from "@/lib/releases/store";
import { type Title, safeUrl } from "@/lib/library-types";
import { subscription } from "@/lib/releases/adapters";
import { refreshReleases } from "@/lib/releases/client";
export function ReleaseTracking({ title }: { title: Title }) {
  const current = typeof title["releaseFeed"] === "string" ? title["releaseFeed"] : "";
  const [url, setUrl] = useState(current);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => setUrl(current), [current]);
  const tracked = !!subscription(title);
  async function save(enabled: boolean) {
    if (enabled && url && !safeUrl(url)) {
      toast.error("Enter a valid feed URL.");
      return;
    }
    if (enabled && !subscription({ ...title, trackReleases: true, releaseFeed: url })) {
      toast.error("Enter a series RSS or Atom feed.");
      return;
    }
    setBusy(true);
    try {
      await configureTracking(title.id, enabled, url.trim());
      setOpen(false);
      if (enabled)
        void refreshReleases(true)
          .then((r) => {
            if (r.failed) toast.error("Source check failed. Retry in Updates.");
          })
          .catch(() => toast.error("Check again when online."));
    } catch {
      toast.error("Could not save tracking.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="release-controls">
      <Button variant="secondary" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {tracked ? "Manage updates" : "Track updates"}
      </Button>
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save(true);
          }}
          className="grid gap-2"
        >
          {(!subscription({ ...title, releaseFeed: "", trackReleases: true }) || current) && (
            <label className="field">
              Series RSS or Atom feed
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://…"
              />
            </label>
          )}
          <div className="flex gap-2">
            <Button disabled={busy}>Track releases</Button>
            {tracked && (
              <Button disabled={busy} type="button" variant="ghost" onClick={() => save(false)}>
                Stop tracking
              </Button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
