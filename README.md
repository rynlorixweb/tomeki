# Tomeki

This project was built with [Lovable](https://lovable.dev).

## Personal library

Tomeki stores your library in IndexedDB on the current browser and device. There is no account, cloud database, scraping, or automatic chapter syncing. Changing browser, browser profile, device, or website origin creates a separate local library. Export backups to move between them.

### Import and restore
1. Open **Settings & Import**, choose Merge or Replace, and select a JSON backup.
2. Review the detected title, source, cover, duplicate, and warning counts.
3. Choose Skip, Update, or Separate for duplicates; then confirm import. Replace requires an extra confirmation.
4. A complete local recovery snapshot is saved before import, title deletion, or reset. Restore or download snapshots in Settings.
5. **Export library** downloads all records, covers, history, sources, tags, preferences, and additional supported metadata. Keep this file outside browser storage.

Mature covers are hidden initially. Metadata and cover visibility are controlled separately in Settings. The app does not download or host reading content.

### Local development
Use a current Node.js version (22+) and Bun. Run `bun install`, then `bun run dev`. For production, run `bun run build`. The existing TanStack Start/Vite deployment targets the Lovable-supported runtime; production output is not a standalone static HTML folder. Local development does not require Cloud credentials.

Run focused protection tests with `bunx vitest run src/test/library-rules.test.ts`. Browser storage can be cleared by the browser or user; regular exports are essential. Backups are plain JSON and not encrypted. Unknown fields are preserved but not every third-party field has an editor. Chapter links are manually entered, and release dates are user-maintained.

## Add from a link

On the Add page, paste a chapter or series link (or tap **Paste**). Tomeki picks the source from the domain, guesses the title from the address, reads the chapter number, and fills the form for you to check. For nhentai gallery links, Tomeki also tries to fetch the title, tags, artist and cover URL from a server-side gallery lookup. This depends on nhentai being reachable from the host; when it is not, the link and gallery's first reader page still fill in, and you can use the browser userscript or enter details manually. Other links are parsed locally without fetching.

To share links straight from your phone, install Tomeki as an app (Chrome on Android: menu, then **Install app**). It then appears in the Share sheet. iPhone Safari does not support sharing into web apps, so use **Paste** there.

## One-tap add with cover (userscript)

A website cannot read another website, so Tomeki cannot fetch a title or cover from a link by itself. The userscript runs on the manga page in your own browser, where the title and cover are already on screen, and hands them to Tomeki's Add form.

1. Install a userscript manager: Violentmonkey or Tampermonkey (desktop browsers, Firefox for Android, Kiwi Browser). Brave on Android has no extensions, so use **Paste title** there.
2. Open `https://tomeki.lovable.app/tomeki.user.js` and confirm the install.
3. On a manga page, tap the round **T** button (or the script manager's menu, "Add this page to Tomeki"). Tomeki opens with the title, author, cover and link filled in. Press **Save**.

The script opens Tomeki as soon as you tap its button, then reads gallery details through nhentai's same-origin API in your browser (with page metadata as a fallback). This avoids the cloud server's cross-origin lookup problem when the gallery is accessible in your own browser. The script asks once to download covers from the site; allow it. Nothing is saved until you press Save, and nothing is sent anywhere except to your own Tomeki tab. To use another site, add an `// @match` line to the script. If you host Tomeki on another address, change `TOMEKI` at the top of the script.

## Install and offline

Tomeki is an installable web app. In Chrome on Android use the menu, then **Install app**; on iPhone use Share, then **Add to Home Screen**. Settings has an **Install & offline** section with an install button where the browser allows it.

On the published site a small service worker (`public/sw.js`) saves the app's pages and files after the first visit, so the whole app opens without a connection. Your library lives in the browser's own database, so it is never part of that cache. Pages try the network first, so a new publish shows up as soon as you are online. Offline use can be switched off in Settings. It does nothing in the editor preview or the dev server.

## Simpler library controls

The status navigation stays unchanged. Statistics hides zero-value cards by default; **Show all statistics** reveals them again, and tag/source breakdowns can expand. Weekly goals are optional. Sources lists websites linked to your library first; **Show other sources** reveals every available website. The Add/Edit form keeps common details visible and puts rarely used Categories and Notes under **Advanced details**. Settings shows used tags first, with a toggle for unused tags. The legacy `monters` spelling is treated as `monster` without removing saved associations. New local recovery snapshots retain the latest three copies.

When a valid nhentai gallery or reader URL is pasted (e.g. `https://nhentai.net/g/704026/1/`), the gallery number `704026` is added once as an alternative title. It remains searchable in the library even if gallery metadata cannot be fetched. Any already entered alternative titles are preserved. The Add form uses concise link feedback and a compact browser-helper link.

## Existing-tag-only autofill

Gallery autofill and the **Add to Tomeki** browser helper now match tags against your saved catalogue. A tag not already in your catalogue is skipped; no new tag is created from imported metadata. Add/Edit shows lowercase, deduplicated tags and provides a search box instead of a custom-tag creator. New tags can still be explicitly created in **Settings → Tags**. Existing custom tags are not silently deleted from saved titles; unmatched historical tags are listed under a reviewable section when editing.

On startup, Tomeki rechecks legacy tag spelling and case duplicates even when older import flags say migration was completed. Use **Settings → Tags → Repair duplicate tags** to run the check on demand. To remove unwanted tags that were previously auto-created, use the trash button beside a tag in Settings; confirmation removes it from all linked titles and creates a local recovery snapshot.

## Duplicates and reading goals

The Add and Edit forms warn when the title (or an alternative title, or the link) matches something already in your library, and the button changes to **Save anyway**. Statistics shows chapters per week for the last 8 weeks, your reading streak with your best streak, and an optional weekly goal.

## Branding

The Tomeki logo files live in `public/`: `tomeki-mark.png` (T mark, used in the header and footer), `tomeki-logo.png` (full logo for dark backgrounds), `tomeki-logo-dark.png` (full logo for light backgrounds), plus `favicon.png`, `apple-touch-icon.png` and `icon-512.png`.

Existing libraries keep working after the rename: the IndexedDB database is still called `manga-management` on purpose, and backups from Tomeki, Manga Management and MangaShelf can all be imported.

## Built with

- TanStack Start, React and TypeScript
- Tailwind CSS
- Dexie (IndexedDB) for on-device storage
- Built and hosted with [Lovable](https://lovable.dev); pushes to the connected branch sync back to the Lovable editor
