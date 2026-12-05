# Tomeki roadmap
- [x] Global quick search with keyboard access and title prefill
- [x] Source-search shortcuts in quick search and Add/Edit title
- [x] Search rule tests and desktop/mobile end-to-end checks
- [x] XD design system, shared navigation, and all content pages
- [x] Local database, title editing, progress/history, sources and tags
- [x] Import preview, duplicate policies, snapshots, complete backup export/restore
- [x] Search, combined filtering, statistics, privacy and storage preferences
- [x] Rule tests, real-backup end-to-end verification, responsive checks
- [x] Local installation guidance and clean source delivery
- [x] Remove Upcoming from the top navigation
- [x] Add Start Reading / Continue Reading to title details
- [x] Type-colored cover dots (Manhua, Manhwa, Manga, Doujinshi)
- [x] Paste cover images on desktop and mobile
- [x] Audit every image-entry path for consistent desktop/mobile paste support
- [x] Auto-fill Original URL from the chosen source
- [x] Status-page chapter badges (next chapter blue, caught-up slate, underlined) and removal of the card status row
- [x] Per-chapter-link translation flags (EN/JA/ZH) in form, detail list, and up to 2 flags on cards
- [x] Chapter link editing in place and chapter-number ordering in form and detail list
- [x] Remove the Expected release date field from the title form
- [x] Brand logo: MM monogram in header/footer, full wordmark in menu, new browser-tab icon
- [x] Rebrand to Tomeki: new T logo in header/footer, favicon and touch icons, name in titles, meta tags and backups (database name kept for compatibility)
- [x] Reading flow: next-chapter Continue link and "Finished chapter?" prompt on return
- [x] Prevent phantom chapter progress, confirm final-chapter completion, remove card +1, and verify reading flow (covered by reading-flow tests)
- [x] Library organization: multi-select batch edit, streak/weekly/monthly stats + recently finished, backup reminder

Verified the supplied 17-title backup, 11 source relationships, and 17 identical exported cover records. Seventeen automated tests pass. Browser checks cover import, duplicate skip, add/edit, decimal progress, reload persistence, export, combined filters, source creation, mature visibility, reset/snapshot recovery, every content page, and a 430px layout without overflow. No browser errors observed. The unprovided 86-title backup is not verified. Personal data is not bundled with the application; import it through Settings on the user's device. Source archive and local instructions are delivered separately.
- [x] Load/click smoothness: memoized covers, async image decoding, lazy source logos
- [x] Smoother clicks: routes preload on hover/tap, search navigates after a short pause, skeleton cards while the library opens
- [x] Layout: sticky top bar, compact one-line Sources strip, mobile bottom tab bar (Library, Reading, Add, Stats, Menu)
