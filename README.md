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

On the Add page, paste a chapter or series link (or tap **Paste**). Tomeki picks the source from the domain, guesses the title from the address, reads the chapter number, and fills the form for you to check. It only reads the text of the link; nothing is fetched from the website.

To share links straight from your phone, install Tomeki as an app (Chrome on Android: menu, then **Install app**). It then appears in the Share sheet. iPhone Safari does not support sharing into web apps, so use **Paste** there.

## One-tap add with cover (userscript)

A website cannot read another website, so Tomeki cannot fetch a title or cover from a link by itself. The userscript runs on the manga page in your own browser, where the title and cover are already on screen, and hands them to Tomeki's Add form.

1. Install a userscript manager: Violentmonkey or Tampermonkey (desktop browsers, Firefox for Android, Kiwi Browser). Brave on Android has no extensions, so use **Paste title** there.
2. Open `https://tomeki.lovable.app/tomeki.user.js` and confirm the install.
3. On a manga page, tap the round **T** button (or the script manager's menu, "Add this page to Tomeki"). Tomeki opens with the title, author, cover and link filled in. Press **Save**.

The script asks once to download covers from the site; allow it. Nothing is saved until you press Save, and nothing is sent anywhere except to your own Tomeki tab. To use another site, add an `// @match` line to the script. If you host Tomeki on another address, change `TOMEKI` at the top of the script.

## Branding

The Tomeki logo files live in `public/`: `tomeki-mark.png` (T mark, used in the header and footer), `tomeki-logo.png` (full logo for dark backgrounds), `tomeki-logo-dark.png` (full logo for light backgrounds), plus `favicon.png`, `apple-touch-icon.png` and `icon-512.png`.

Existing libraries keep working after the rename: the IndexedDB database is still called `manga-management` on purpose, and backups from Tomeki, Manga Management and MangaShelf can all be imported.

## Built with

- TanStack Start, React and TypeScript
- Tailwind CSS
- Dexie (IndexedDB) for on-device storage
- Built and hosted with [Lovable](https://lovable.dev); pushes to the connected branch sync back to the Lovable editor
