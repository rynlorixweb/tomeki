# Manga Management

## Reference findings
- Inspected the actual graphics trees for all 12 Adobe XD artboards, their text, typography, dimensions, and interaction definitions—not just the preview.
- The design uses Poppins, the specified dark/blue palette, a search-first header, horizontal reading-status navigation, source shortcuts, cover grid/list layouts, a slide-out menu, and sort/filter controls.
- “Manu” is the main navigation menu. Add Titles and Sort & Filter are overlays on the library. Edit Title is a detail/edit view.
- **The uploaded November 13 backup contains 17 titles, 11 sources, and 17 embedded images.** It is not the 86-title November 14 backup named in the brief. Import the actual supplied records without inventing the missing 69 titles; the larger backup can be imported later.

## What to build
1. Reproduce the XD design, adapted to desktop/laptop and smaller screens. Keep the original palette, Poppins typography, source shortcuts, cover presentation, and grid/list choices.
2. Provide Home, Reading, Plan to Read, Completed, On Hold, Dropped, Upcoming, Sources, Statistics, Settings & Import, Add Title, and title detail/edit views.
3. Build local title management: metadata, uploaded covers, custom tags/categories, favorites, ratings, notes, chapter links, release dates, and decimal chapter progress with reading history.
4. Provide combined search/filtering and sorting by name, dates, rating, progress, and latest chapter. Statistics derive entirely from the stored library.
5. Provide editable sources and tag management, preserving original source relationships and exact initial tag spellings.
6. Provide mature-title visibility and hidden-cover preferences. Hide mature covers initially, and require an explicit visibility choice. No personal backup or cover images will be published as website assets.

## Import, backup, and protection
- Start with an empty local library and a clear import action; select the supplied backup on the device, rather than distributing personal records inside the published application.
- Validate MangaShelf version 1 and the application's own backup format. Preview title/source/image counts, malformed records, missing references, and duplicates before any changes.
- Offer skip, update matching entries, or import separately. Match original IDs and reliable source/URL identifiers, not title names alone.
- Preserve all supported information and unknown fields. Keep original image references and embedded covers in local storage.
- Create a recoverable local snapshot before imports or destructive changes; commit imports atomically. Require explicit confirmation for replacement, deletion, and reset.
- Export a complete round-trip backup including titles, sources, tags, categories, settings, covers, and additional metadata. Provide snapshot recovery and storage information.
- Warn in Settings that clearing browser storage removes the local library and recommend regular exports.

## Technical approach
- Retain the project's React/TypeScript and TanStack Start routing; this fulfills the React/Vite preference without replacing the supported framework.
- Use Dexie/IndexedDB in the browser only, with versioned tables, indexes, transactions, and image storage separate from title records. No Lovable Cloud, login, or external API is needed.
- Separate database, typed records, import/export validation, filtering/progress rules, and reusable page controls. Preserve additional fields when editing records.
- Add distinct page metadata and use shared design tokens and accessible controls. Lazy-load covers and keep large image data out of localStorage.

## Verification and delivery
- Test the supplied backup's actual 17-title count, 11 sources, 17 cover references, metadata, fractional chapters, history, duplicate policies, and malformed inputs.
- Exercise import → browse → edit → progress update → export → reload → restore using a real local library.
- Check navigation, forms, confirmation dialogs, search/combined filters, grid/list switching, source/tag management, and desktop/laptop/mobile layout.
- Provide source and local run/build instructions, plus backup/restore guidance and verified limitations. Test against the larger 86-title backup if supplied; do not claim that unprovided file was tested.