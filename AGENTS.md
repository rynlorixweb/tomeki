<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Keep library persistence in browser-only Dexie/IndexedDB services called after hydration; personal records never enter SSR or published seed assets.
- Keep backup validation, duplicate matching, filtering, and progress transitions as typed pure functions with focused tests to protect data integrity.
- Use shared root navigation and distinct leaf routes with individual metadata; pages share one local library context.
- Preserve original record fields and cover references, separate images from titles in IndexedDB, and snapshot transactionally before imports and destructive updates.
- Keep quick-search matching and source-search URL generation in typed pure helpers; unknown websites use labeled site-scoped search rather than guessed endpoints.
- Pass quick-add names through ephemeral library context, not URLs or server loaders, to keep personal drafts on-device.
- Compress covers in the browser (max 600px wide, WebP) on upload and via Settings → Shrink covers; why: embedded base64 originals made backups ~1 MB per title.
- Resolve reading targets and final-chapter confirmation in browser-safe pure helpers; why: returning from a fallback or final chapter must never save an invented next chapter or complete an ongoing series.
- Offer Undo through `offerUndo` / `restoreTitles` with copies of the titles taken before the change; why: covers stay in IndexedDB after a delete or edit, so restoring the old record brings its cover and tags back without rebuilding anything.
- Keep card and filter display logic (`readingProgress`, `activeFilterChips`) as typed pure functions with tests, so the cards, chips and chapter limits cannot drift apart.
- Other apps' backups are converted in `src/lib/external-backup.ts` (pure, no network) to a normal Tomeki `Backup`, so the existing preview/duplicate/snapshot import is reused. Ids are derived from source + link so re-importing is idempotent. Covers from those files are links (`coverUrl`), not saved images: `Cover` shows `coverUrl` only when a title has no saved cover.
