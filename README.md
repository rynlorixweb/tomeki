# Manga Management

This project was built with [Lovable](https://lovable.dev).

## Personal library

Manga Management stores your library in IndexedDB on the current browser and device. There is no account, cloud database, scraping, or automatic chapter syncing. Changing browser, browser profile, device, or website origin creates a separate local library. Export backups to move between them.

### Import and restore
1. Open **Settings & Import**, choose Merge or Replace, and select a JSON backup.
2. Review the detected title, source, cover, duplicate, and warning counts.
3. Choose Skip, Update, or Separate for duplicates; then confirm import. Replace requires an extra confirmation.
4. A complete local recovery snapshot is saved before import, title deletion, or reset. Restore or download snapshots in Settings.
5. **Export library** downloads all records, covers, history, sources, tags, preferences, and additional supported metadata. Keep this file outside browser storage.

The supplied November 13 reference contains 17 titles, 11 sources, and 17 images—not the 86-title November 14 file described in the brief. Personal backups are not bundled or published. Select your backup in the application to import it on your own device.

Mature covers are hidden initially. Metadata and cover visibility are controlled separately in Settings. The app does not download or host reading content.

### Local development
Use a current Node.js version (22+) and Bun. Run `bun install`, then `bun run dev`. For production, run `bun run build`. The existing TanStack Start/Vite deployment targets the Lovable-supported runtime; production output is not a standalone static HTML folder. Local development does not require Cloud credentials.

Run focused protection tests with `bunx vitest run src/test/library-rules.test.ts`. Browser storage can be cleared by the browser or user; regular exports are essential. Backups are plain JSON and not encrypted. Unknown fields are preserved but not every third-party field has an editor. Chapter links are manually entered, and release dates are user-maintained.

## Build with Lovable

Open your project in the [Lovable editor](https://lovable.dev) and keep building.

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: connect the project to GitHub and every change made in Lovable is committed straight to your repository.
- **Full ownership**: this code is yours. Push to your repository and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Built with

- TanStack Start
- TypeScript
- React
- Tailwind CSS
