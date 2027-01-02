# Changelog

All notable changes to **Rusty Squirrel** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.22.0] - 2026-12-31

### Changed
- **Modular Extension Architecture (`src/utils/extension/`)**:
  - Split the 16,454-line `src/utils/extensionGenerator.ts` monolith into focused component modules (`manifestBuilder.ts`, `rustCoreTemplates.ts`, `backgroundScript.ts`, `igHookScript.ts`, `igContentScript.ts`, `popupBundle.ts`, `optionsBundle.ts`, `readmeTemplate.ts`), leaving `extensionGenerator.ts` as a thin orchestrator.
- **Single-Source Shared Browser-Safe Engines (`src/utils/extension/shared/`)**:
  - Eliminated duplicate "mirror" implementations between `src/utils/rustEngine.ts`, `content.js`, and `ig_hook.js` by moving Story/Highlight parsing/gating/selection and Carousel/Review/Dock logic into self-contained ES modules serialized directly into generated extension scripts.

### Fixed
- **Instagram Story & Highlight Slide Drift & Partial-Cache Hoard All (`igContentScript.ts`, `instagramStoryHighlight.js`)**:
  - Captured a synchronous click-time snapshot (`visibleToken` from `<img>` or `<video poster>`, progress-bar slide index, and total slide bar count) the instant Stash/Hoard is clicked so auto-advancing Stories/Highlights mid-resolve never download the wrong slide.
  - Added `expectedSlideCount` completeness validation to `canShortCircuitStoryHook` and popup Story/Highlight scanning so Hoard All never short-circuits on a partial Tier-0 hook cache when more slides exist on screen.

## [1.21.1] - 2026-12-29

### Added
- **Two-Finger Horizontal Touchpad Swipe for Carousels (`content.js`, `tt_content.js`, `rustEngine.ts`)**:
  - Extended carousel wheel navigation to support two-finger horizontal touchpad swipes (`deltaX`) on Instagram posts and TikTok photo carousels (swipe left -> next slide, swipe right -> previous slide), while keeping native smooth horizontal scrolling on Threads carousels.
  - Added horizontal gesture accumulation (so gentle slow swipes trigger reliably without browser rubberband), 380ms horizontal momentum cooldown (1 swipe = 1 slide), and a 300ms boundary shield so swiping back to slide 1 never accidentally triggers browser Back navigation.

## [1.21.0] - 2026-12-29

### Added
- **Mouse-Wheel Carousel Slide Navigation (`content.js`, `th_content.js`, `tt_content.js`, Settings)**:
  - Hovering over the media area of any multi-slide carousel post and scrolling down/up now smoothly flips to the next/previous slide (Instagram feed, post modals, and direct `/p/` pages, plus Threads carousels and TikTok photo carousels).
  - Smart boundary pass-through releases wheel scrolling cleanly at the first slide (scrolling up) and last slide (scrolling down), ignores scrollable comment sidebars, `/stories/`, `/reels/`, and horizontal trackpad swipes, and uses a 240ms cooldown so one wheel notch advances one slide cleanly.
  - Added a **Flip carousel slides with mouse wheel scroll** (`wheelSlideNavigation`, enabled by default) toggle in both Extension Settings and Web App Settings, backed by unit tests in `rustEngine.test.ts`.
- **GitHub Release & Custom Domain Telemetry Packaging (`.github/workflows/release-extension.yml`, `server.ts`)**:
  - Wired `LOG_INGEST_SECRET` and `LOG_API_PUBLIC_URL` (defaulting to `https://rustysquirrel.ai.studio`) into the automated GitHub Release extension build and prioritized custom public domains over raw `.run.app` origins when packaging ZIPs on the server.

## [1.20.0] - 2026-12-22

### Added
- **Zero-Config Redacted Diagnostic Log API & Web Console (`server.ts`, `src/utils/logRedactor.ts`, `src/components/DiagnosticLogsView.tsx`, Firebase Firestore)**:
  - Added full-stack Express API (`POST /api/debug-logs/ingest`, `GET /api/debug-logs`, `GET /api/debug-logs/summary`, `DELETE /api/debug-logs/:batchId`, `POST /api/extension/package`) backed by Firebase Firestore with hardened `firestore.rules`.
  - Embedded write-only ingest endpoint & server-side secret automatically when packaging the extension ZIP (zero manual URL/token configuration required by users).
  - Double-layer diagnostic-preserving redaction (client extension + Express server) strips cookies, auth tokens, signed CDN query params, local OS paths, emails, phone numbers, WhatsApp JIDs, IPs, captions, and raw usernames while preserving route shapes, deterministic per-session pseudonyms, CDN hostnames, HTTP status codes, resolver tiers, slide counts, and error codes.
  - Added 3-second debounced auto-reporting on errors/warnings (with 30s anti-flood cooldown) plus manual **Kirim Log / Send Log** buttons across all 6 platform docks (Instagram, Facebook, WhatsApp Web, Threads, Twitter/X, TikTok) and Extension Settings (**Uji Kirim** & auto-report toggle).
  - Added the **Log Diagnostik** tab in the web app for instant login-free log inspection, platform/severity/version filtering, JSON export, and Google Sign-In protected admin deletion.
- **Comprehensive Regression Test Suite (`src/utils/extensionRegression.test.ts`, `firestore.rules.test.ts`, `duplicateScanner.test.ts`)**:
  - Wired all 5 test suites into `npm test` covering `zipBuilder.ts`, `pngGenerator.ts`, exhaustive generated extension JS compilation & manifest permission audit, runtime `vm` sandbox tests for all 6 MAIN-world hooks (`ig_hook.js`, `fb_hook.js`, `wa_hook.js`, `th_hook.js`, `x_hook.js`, `tt_hook.js`), `logRedactor.ts`, `logApiCore.ts`, and Firestore Dirty Dozen security rule verification.

## [1.19.1] - 2026-12-22

### Fixed
- **Instagram Highlight Stash & Hoard All Reliability (`ig_hook.js`, `content.js`, `rustEngine.ts`)**:
  - Fixed a regression where `ig_hook.js` fell back to the user's regular active Story cache (`reelsByUser` / `reelsById`) whenever a Highlight reel was not yet cached, causing Highlight Stash/Hoard to download the wrong regular Story or skip Highlight API tiers.
  - Expanded `ig_hook.js` passive sniffing to cover `/api/graphql`, `/api/v1/highlights/`, `responseType === 'json'` / `'arraybuffer'` XHR responses, Polaris GraphQL Highlight reels without a `highlight:` prefix (`reel_type === 'highlight_reel'`, `highlight_reel_id`, `cover_media`), and raised payload traversal limits from 5,000 to 25,000 nodes so large Highlight batches are no longer truncated.
  - Added `canShortCircuitStoryHook` gating in `fetchHighlightById` and `fetchStoriesByUsername` so single-slide React Fiber hits never short-circuit **Hoard All**, video slides never stop on a poster-only thumbnail, and missing active slide IDs continue through REST, GraphQL, Inline SSR (`xdt_api__v1__feed__reels_media`), and `/api/v1/media/<id>/info/` (including Fiber-discovered `activeMediaId`).
  - Hardened `extractHighlightReelPayloadItems` against multi-highlight responses returning the wrong `[0]` reel, and updated the floating Story/Highlight dock to sync its `Rusty · Highlight` vs `Rusty · Story` label in-place on SPA transitions.

## [1.19.0] - 2026-12-21

### Added
- **Optional TikTok Posts & Stories Stash (`tiktok.com` — `tt_hook.js`, `tt_content.js`)**:
  - Added an opt-in **TikTok** toggle under **Settings -> Optional Extra Platforms** (plus 1-click activation from the extension Popup when viewing `tiktok.com`) using MV3 `optional_host_permissions` covering `tiktok.com` and regional TikTok CDNs (`tiktokcdn.com`, `tiktokcdn-us.com`, `tiktokcdn-eu.com`, `tiktokv.com`, `tiktokv.us`) so Instagram-only users are never prompted at install.
  - **No-Watermark Videos**: Passively indexes TikTok hydration JSON (`__UNIVERSAL_DATA_FOR_REHYDRATION__`, `SIGI_STATE`), feed/detail API responses, and React Fiber nodes (`tt_hook.js`) to extract highest-quality no-watermark H.264 `playAddr` streams, fetching videos through an in-page session bridge (`credentials: 'include'` + `Referer`) and CDN `backupUrls` retry in `background.js` so downloads never fail with HTTP 403.
  - **Photo Mode Carousels (Photos Only, No Audio)**: Automatically saves all high-resolution photo slides from `/@<user>/photo/<id>` and `imagePost` carousels while intentionally excluding background audio tracks.
  - **TikTok Web Stories**: Automatically detects TikTok Stories presented on web (via Story flags, Story endpoints, `/story/` URLs, or Story viewer overlays), switches the dock title to `Rusty · TT Story`, routes saved files to `Downloads/RustySquirrel/TikTok/<Author>/Stories/`, and includes run-token transition unlocking + a `55s` watchdog so moving to the next video or Story slide never leaves Stash stuck.

## [1.18.1] - 2026-12-21

### Fixed
- **Twitter / X Stash Reliability (`x_hook.js`, `x_content.js`, `background.js`, `platformStash.ts`)**:
  - Fixed `x_hook.js` XHR interception throwing `InvalidStateError` when X sets `xhr.responseType = 'json'` (now reads `this.response` directly, plus `text`/`arraybuffer` and `window.__INITIAL_STATE__`), and expanded extraction to cover `unified_card` media entities, syndication `mediaDetails`, and deep React Fiber `memoizedProps` + `memoizedState` probing.
  - Fixed `findQuoteCardContainers` in `x_content.js` falsely matching outer tweet containers by strictly excluding any `div[role="link"]` containing the primary author header or outer action bar.
  - Stopped `pointerdown`/`mousedown` propagation on inline Stash buttons so X's outer tweet navigation handler never hijacks clicks, added Lightbox modal (`[aria-modal="true"]`) and lazy-loaded photo container detection, switched dock icons to CSP-safe inline Acorn SVG, and added a `background.js` syndication fallback (`RUSTY_SQUIRREL_FETCH_X_TWEET`) so video/GIF Stash works even on tabs opened before enabling X.
- **Stuck "Stashing..." Recovery Across Slide & Status Transitions (`background.js`, `fb_content.js`, `content.js`, `wa_content.js`)**:
  - Added `AbortController` connection (`25s`), stream-stall (`20s`), and total (`90s`) timeouts to `background.js::fetchMediaAsBytes` so stalled CDN streams can never hang Direct Folder or ZIP downloads indefinitely.
  - Added run-token guards, two-phase slide/status-transition unlocking, clean viewer-exit teardown, and `55s` safety watchdogs across **Facebook Stories**, **Instagram Stories**, and **WhatsApp Web Status**: when a Story or Status auto-advances to the next slide/profile while a previous slow download is still finishing in `background.js`, the Stash button immediately unlocks for the new slide while the previous save completes silently in the background.

## [1.18.0] - 2026-12-20

### Added
- **Optional Threads Stash (`threads.com` / `threads.net` — `th_hook.js`, `th_content.js`)**:
  - Added an opt-in **Threads** toggle under **Settings -> Optional Extra Platforms** (plus 1-click activation from the extension Popup when viewing Threads) using MV3 `optional_host_permissions` (`https://*.threads.com/*`, `https://*.threads.net/*`) so Instagram-only users are never prompted at install.
  - Injects clean inline **Stash** buttons onto photo, video, and multi-slide carousel posts with a passive `MAIN`-world GraphQL/SSR/React Fiber sniffer (`th_hook.js`), DOM high-res `srcset` fallback, persistent **`✓ Stashed`** history tracking, Direct Folder / ZIP / Browser support, and a collapsed-by-default **`Rusty · Threads`** utility & diagnostic Log dock saving to `Downloads/RustySquirrel/Threads/<Author>/Posts/`.
- **Optional Twitter / X Stash (`x.com` / `twitter.com` — `x_hook.js`, `x_content.js`)**:
  - Added an opt-in **Twitter / X** toggle under **Settings -> Optional Extra Platforms** (plus 1-click Popup activation) using MV3 `optional_host_permissions` (`https://*.x.com/*`, `https://*.twitter.com/*`, `https://*.twimg.com/*`), registering content scripts strictly on `x.com`/`twitter.com` pages while granting `twimg.com` fetch access for Direct Folder & ZIP writes.
  - Injects inline **Stash** buttons onto media tweets with automatic `pbs.twimg.com` **`name=orig`** photo resolution upgrades, passive `MAIN`-world GraphQL extraction of highest-bitrate progressive `.mp4` videos and animated GIFs (`x_hook.js`), strict **quote-tweet isolation** (quoted tweet media never bleeds into the outer tweet), persistent **`✓ Stashed`** badges, and a collapsed-by-default **`Rusty · X`** utility & diagnostic Log dock saving to `Downloads/RustySquirrel/X/<Author>/Posts/`.

## [1.17.7] - 2026-12-19

### Changed
- **Collapsed Badge Default Across All Floating Docks (`content.js`, `wa_content.js`, `fb_content.js`, `rustEngine.ts`)**:
  - All floating docks (Instagram Story/Highlight/Reels/Saved/Profile, WhatsApp Web Status/Profile Photo, and Facebook Story/Reel) now start collapsed as the compact `38×38` acorn badge by default until explicitly expanded by the user.

### Fixed
- **Zero-Overflow Dock & Queue Bar Layout Hardening (`content.js`, `wa_content.js`, `fb_content.js`)**:
  - Added scoped `box-sizing: border-box` and `max-width: 100%` containment styles plus `overflow: hidden` and viewport-bounded `max-height` scrolling on every floating dock so host-page CSS and long labels/progress bars can never push elements outside the dock border.
  - Fixed Instagram dock `mainBar` (`flex-wrap: nowrap` + `flex-shrink: 0`) overflowing horizontally on multi-button modes/Indonesian labels, and added missing `box-sizing: border-box` to `100%`-width `summaryBar`, `fileProgressWrap`, `profileFileProgressWrap`, and `statusRow` containers that previously poked past the right edge.
  - Wrapped WhatsApp Web and Facebook dock panels inside a dedicated `expandedWrap` container (preventing Facebook's live Story context line from rendering outside the collapsed circular badge), unified their collapsed `38×38` single-circle styling, and allowed `mainRow`, `statusRow`, `logHeaderRow`, and review quick-action rows to wrap cleanly with `overflow-wrap: anywhere`.

## [1.17.6] - 2026-12-19

### Fixed
- **Single-Click Stash Button & Queue Bar Reliability During Active Queue (`content.js`)**:
  - Replaced destructive `btn.innerHTML` rewrites in `applyPostButtonVisualState` with persistent `pointer-events: none` icon/label slots and a render-snapshot diff guard so live queue progress updates never detach child nodes between `mousedown` and `mouseup` (eliminating swallowed clicks that required pressing Stash twice).
  - Reused persistent DOM nodes inside `syncPostQueueBar` so the queue Cancel button stays reliably clickable during rapid byte progress ticks.
  - Added a synchronous `directTarget` fast-path in `direct_folder` mode when folder permission is already granted so clicking Stash queues immediately without waiting on an offscreen IPC round-trip while an active file write is in progress.
- **Instagram Story & Highlight Multi-Tier Resolver (`ig_hook.js`, `content.js`, `manifest.json`)**:
  - Added a lightweight `MAIN`-world network sniffer and React Fiber inspector (`ig_hook.js`) registered at `document_start` on `https://www.instagram.com/*` that passively caches Story and Highlight payloads from Polaris GraphQL (`/graphql/query`, including Relay NDJSON chunks) and REST endpoints, and extracts active Story `mediaId` + HD media URLs even on `/stories/<username>/` URLs with MSE `blob:` `<video>` playback.
  - Upgraded `fetchStoriesByUsername` and `fetchHighlightById` to a 6-tier resolver (sniffed cache + React Fiber -> inline SSR/Relay JSON -> `/api/v1/feed/reels_tray/` -> `/api/v1/feed/reels_media/` & `/feed/user/<id>/story/` -> GraphQL query -> `/api/v1/media/<id>/info/` -> centered DOM fallback).

## [1.17.5] - 2026-12-18

### Fixed
- **Comparison Lightbox Auto-Advance on Mark & Zero Layout Shift (`scanner.html`, `scanner.css`, `scanner.js`)**:
  - Marking a duplicate for deletion inside the comparison lightbox (`Y` or **Mark to delete**) now automatically advances to the next comparison group in the active filtered/sorted order (staying on the current group if unmarking or when only one group remains).
  - Removed the green/red top and bottom border bars from `.lightbox-media` and locked `.lightbox-card`, `.lightbox-head`, and `.lightbox-footer` dimensions with `object-fit: contain` so flipping photos (`H` / `←` `→`) never shifts the image position.

## [1.17.4] - 2026-12-18

### Added
- **Floating Selection Bar & Centered Delete Confirmation Overlay (`scanner.html`, `scanner.css`, `scanner.js`)**:
  - Converted `#dupConfirmBox` from an inline top bar into a fixed centered overlay modal (`role="alertdialog" aria-modal="true"`, backdrop blur, Escape & backdrop dismiss, exact count + folder + freed space summary) so confirmation is always visible regardless of scroll position.
  - Added a fixed bottom floating action bar (`#dupSelectionFab`) showing selected count, reclaimable size, **Clear**, and **Delete** buttons whenever duplicates are selected.
- **Comparison Lightbox Auto-Advance, In-Modal Marking & Forage-Style Shortcuts (`scanner.html`, `scanner.css`, `scanner.js`, `duplicateScanner.ts`)**:
  - Flagging **Not a duplicate** (`Bukan duplikat`) inside the comparison lightbox now automatically advances to the next visual duplicate group in the active filtered/sorted order (wrapping around, and closing cleanly when none remain).
  - Added **Mark to delete / Unmark** (`Tandai hapus` / `Batal tandai`, or **Mark other copies** when viewing the kept file) and **Keep instead** (`Pertahankan ini`) controls right inside the lightbox to select duplicates without deleting yet, with live role badge and border status feedback.
  - Added Forage-style guarded keyboard shortcuts inside the lightbox (`Y` toggle select, `N` flag Not a duplicate & advance on visual groups / skip to next group on exact groups, `H` / `←` / `→` flip photos, `Esc` close confirm overlay or lightbox) with keycap hints in the lightbox footer.

## [1.17.3] - 2026-12-18

### Fixed
- **Draggable Collapsed Acorn Badge (`wa_content.js`, `fb_content.js`)**:
  - Enabled drag-to-reposition with a 5px movement threshold directly on the collapsed acorn badge (`acornBtn`) on both WhatsApp Web and Facebook (dragging moves and saves position without expanding; tapping/clicking or pressing Enter/Space expands the dock cleanly and clamps it inside the viewport).
- **WhatsApp Web Chat Media Filtering & Distinct Profile Photo Mode (`wa_content.js`, `background.js`)**:
  - Removed `[data-testid="media-viewer"]` and `[data-icon="x-viewer"]` from explicit Status markers and added strict Chat Media Viewer rejection (detecting Download/Forward/Star/Zoom/React/Pin toolbars, bottom thumbnail filmstrips, and multi-button top-right bars) so the dock no longer appears when viewing regular photos or videos inside a chat.
  - Added dedicated **Profile Photo Viewer** classification (`mode: 'profile_photo'`) with a distinct dock label (`Rusty · WA Profil` / `Rusty · WA Profile`), distinct log title, distinct saved subfolder (`WhatsApp/<Contact>/ProfilePhotos/`), distinct filename prefix (`wa_profile_...`), and support for high-res profile photo CDNs (`pps.whatsapp.net`).
  - Prevented Popup **Show / Refresh Dock** from staying permanently pinned across normal chats once a real Status or Profile Photo viewer has been opened and closed.

## [1.17.2] - 2026-12-18

### Fixed
- **WhatsApp Web Status Video Service-Worker Streaming & Auto-Wait (`wa_hook.js`, `wa_content.js`)**:
  - Routed same-origin `https://web.whatsapp.com/...` Status video stream URLs through the `MAIN`-world hook (`wa_hook.js`) so fetches pass through WhatsApp Web's Service Worker instead of failing with `HTTP 404` when bypassed by an isolated content script.
  - Added automatic `Range: bytes=0-` retry and `206 Partial Content` `Content-Range` chunk reassembly (up to 60 MB, cached for direct-save fallback on large videos) so progressive Status streams save as complete MP4 files.
  - Added a brief automatic readiness wait (`Menunggu media...` / `Waiting for media...`, up to 5.5s) and `http -> blob:` transition polling when clicking **Stash** on a Status video that is still buffering, plus safe pathname + `readyState` diagnostic logging.

## [1.17.1] - 2026-12-18

### Fixed
- **WhatsApp Web Status Dock Detection & Media Selection (`wa_content.js`, `wa_hook.js`, `popup.js`, `background.js`)**:
  - Replaced legacy `data-testid` / `[role="progressbar"]`-only Status Viewer detection with multi-signal detection supporting modern WhatsApp Web builds (plain `<div>` top progress tracks, localized ID/EN ARIA Close/Pause/Mute/Reply/Next controls, and refreshed icons) while staying hidden on normal chats.
  - Penalized full-bleed blurred backdrop `<img>` elements (`filter: blur(...)`) and `aria-hidden` decorative layers in `pickActiveWaStatusMediaCandidate` so portrait Status photos and videos are never overshadowed by a blurred background, and added fallback detection for CSS `background-image: url("blob:...")` layers.
  - Extended `wa_hook.js` blob cache to capture `application/octet-stream` media blobs (40-item LRU) and fixed `kind=undefined` diagnostic logging in `wa_content.js`.
  - Upgraded the Popup **Show / Refresh Dock** (`Tampilkan / Segarkan Dock`) button on `web.whatsapp.com` to force-display the `Rusty · WA Status` dock on demand and report real connection status if the tab needs a reload after granting optional `https://web.whatsapp.com/*` host permission.

## [1.17.0] - 2026-12-18

### Added
- **Full Main Folder URL (`file:///...`) & Location Verification (`options.html`, `options.js`, `scanner.html`, `scanner.js`)**:
  - Automatically derives and displays the full `file:///...` URL of the main Rusty Squirrel folder in both **Settings** (path preview, Direct Folder card, and Duplicate Scanner launcher) and the dedicated **Duplicate Scanner** page, complete with **Copy URL** (`Salin URL`) and **Show in File Manager** (`Buka di File Manager`) actions.
  - Uses existing `chrome.downloads` history combined with live file-existence and byte-size checks inside the granted `FileSystemDirectoryHandle` to empirically verify the exact OS folder path without ever guessing or fabricating paths.
  - Displays a live **Active folder contents (location proof)** (`Isi folder aktif (bukti lokasi)`) summary (top subfolders/files and counts) directly from the granted folder handle so users can confirm the exact directory even when Chrome hides OS parent paths for Direct Folder handles.
  - Adds an optional **Set Full Path** (`Catat Path Lengkap`) input in Settings (accepting Windows, macOS, Linux, UNC, `file:///`, or Windows Explorer "Copy as path" quoted strings) to persist a custom `file:///...` reference across Settings and Duplicate Scanner whenever auto-verification cannot match a recent download.
  - Infers the real OS Downloads directory from recent browser downloads in standard Browser and ZIP modes so the main folder preview displays an accurate `file:///.../Downloads/RustySquirrel` URL.

## [1.16.1] - 2026-12-17

### Fixed
- **Paginated & Filtered Bulk Selection Scope in Duplicate Scanner (`scanner.js`)**:
  - Scoped the bulk **Select Redundant Copies / Select Lower-Res Copies** button strictly to the duplicate groups currently visible on screen (respecting both pagination `visibleLimit` and active search/sort filters) instead of silently selecting off-page groups beyond the current page.
  - Updated the button label and tooltip to show the exact number of visible copies that will be selected (`Pilih Duplikat Terlihat (N)` / `Select Visible Copies (N)` and `Pilih Resolusi Rendah Terlihat (N)` / `Select Visible Lower-Res (N)` whenever results are paginated or filtered).

## [1.16.0] - 2026-12-17

### Added
- **False-Positive Flagging for Visual / Different-Resolution Duplicates (`scanner.html`, `scanner.js`)**:
  - Added a **Not a duplicate** (`Bukan duplikat`) flag action on every visual-duplicate group header (and inside the full-size **Lightbox** preview alongside `←` / `→` keyboard & button flip controls) to dismiss similar-composition shots with subtle pose/expression differences — intentionally never shown on verified byte-for-byte **Exact** duplicates.
  - Added a per-file **Different** (`Beda foto`) split button on 3+-file visual groups so one distinct pose can be isolated without dissolving the remaining true duplicates in that group.
  - Persisted dismissed pairs locally per folder in IndexedDB (`rusty_squirrel_dup_cache_v1` v2, `false_positives` store) so flagged pairs stay hidden across repeat scans, **Full Rescan**, and **Clear Index**, while automatically pruning pairs if either file is deleted.
  - Added an inline **Undo** (`Urungkan`) button after flagging and a reversible **Not Duplicates (N)** (`Ditandai Keliru (N)`) review tab with search filter, side-by-side Lightbox inspection, per-pair **Restore** (`Pulihkan`), and **Restore All** (`Pulihkan Semua`) that re-clusters results immediately without rescanning.

### Fixed
- **Settings Launcher IndexedDB Sync (`options.js`)**: Aligned `loadDupFolderSnapshotOnly()` with the `rusty_squirrel_dup_cache_v1` v2 schema (`files`, `folders`, `false_positives`) so the Settings Duplicate Scanner launcher card accurately displays cached media, duplicate group counts, and flagged false-positive counts.

## [1.15.0] - 2026-12-17

### Added
- **Dedicated Full-Tab Duplicate Scanner Page (`scanner.html`, `scanner.css`, `scanner.js`)**:
  - Promotes the Verified Local Duplicate Scanner into its own spacious extension workspace tab (`max-width: 1180px`) with zero extra `manifest.json` permissions, sharing the same `chrome-extension://` origin, unified Direct Folder handle, language/theme config, and `rusty_squirrel_dup_cache_v1` IndexedDB index.
  - Features a 3-zone header (Settings link, live ID/EN language switcher, theme toggle, primary scan controls), 4-column tabular KPI strip with reclaimable storage summary, sticky review toolbar with search filter and sort selector (Space Saved, Most Copies, Filename), full-height natural page scrolling, `68×68` lazy thumbnails, and a click-to-inspect **Lightbox Preview Modal** for full-size photo and video verification.
- **Quick Entry Shortcuts**:
  - Added a dedicated **Duplicates** (`Duplikat`) button right in the extension Popup top bar to jump straight into `scanner.html` (reusing any open Scanner tab).
  - Streamlined the Settings page Duplicate Scanner section into a compact launcher card showing synced main folder status, live local IndexedDB index stats, and an **Open Duplicate Scanner ↗** (`Buka Pemindai Duplikat ↗`) button.

## [1.14.0] - 2026-12-17

### Added
- **Persistent Incremental Duplicate Scanner Cache (`IndexedDB`) & Lazy Thumbnails**:
  - Stores per-file fingerprints (`SHA-256`, dimensions, duration, dHash/aHash, and 32×32 RGB frames) and folder scan snapshots locally in a dedicated `rusty_squirrel_dup_cache_v1` IndexedDB database, strictly validated by `schemaVersion`, `relativePath`, `kind`, exact byte size, and `lastModified`.
  - Upgrades repeat scans to $O(K \cdot N)$ incremental matching while keeping 100% reliability: unchanged files skip image/video re-decoding, exact duplicates ALWAYS run live byte-for-byte verification on matching SHA-256 groups, and newly promoted exact-copy survivors are automatically re-evaluated against all visual candidates.
  - Syncs IndexedDB immediately after deleting duplicates in the scanner, prunes externally removed files automatically, restores the last saved scan snapshot on Settings open (with delete locked until a quick live verification scan runs), and switches duplicate row thumbnails to lazy on-demand loading for visible groups only.
  - Added **Full Rescan** (`Pindai Penuh`) and **Clear Index** (`Hapus Indeks`) controls plus live cache-hit / new-file / pruned-entry summaries in both Bahasa Indonesia and English.

## [1.13.3] - 2026-12-17

### Fixed
- **`0/X` live progress counter regression during Hoarding & Post Download Queue**:
  - Wired real-time `completedCount`, `processedCount`, `completedParentsCount`, and `parentCompleted` fields into `background.js` `RUSTY_SQUIRREL_FILE_PROGRESS` events across Direct Folder Write (`writeItemsToExtensionDirHandle`), Browser Downloads (`downloadMediaList`), and ZIP Bundle (`downloadMediaAsZipBundle`), and normalized `parentMediaId` string keys consistently across all batch runners.
  - Fixed queued multi-slide Post Stash buttons (`Pungut 0/X` / `Stash 0/X`) and the floating queue bar (`(0/X)`) so `activePostSlideProgress` advances live (`1/X`, `2/X`, ..., `X/X`) during unified Direct Folder, Browser, and ZIP downloads instead of freezing at `0/X` until batch completion.
  - Fixed Saved & Profile Hoard summary bars (`Terkumpul: 0/X file (0/Y post)`) so both file and post counters increment live on every completed file across ZIP Bundle, Direct Folder, and Browser modes (plus live Saved scanning progress, live Story/Highlight Hoard button slide counts, and live Popup batch progress).

## [1.13.2] - 2026-12-17

### Fixed
- **Facebook Story Fiber probe (`domFiberHop`) & multi-slide progress bar (`domSlide=1/1` bug)**:
  - Fixed `probeActiveFacebookElement()` to walk up DOM ancestors (`domHop < 12`) from Facebook's imperatively-created `<video>` element to reach the enclosing `CometVideoPlayer` React Fiber (`__reactFiber$` / `__reactProps$`), restoring live `fiberIds`, `probeUrl`, `probeSlide`, and `author` capture on Video Stories.
  - Fixed `detectStoryProgressBarState()` so when Facebook places `role="progressbar"` ONLY on the currently active slide's bar (1 element out of N siblings), Rusty walks up to the sibling flex row and identifies the exact active slide index (`2/3`, `3/3`), and scans all candidate rows to prefer multi-slide rows (`>= 2` horizontal tracks) over outer 1-child wrappers.
- **Instagram Post Stash button jumping next to username**:
  - Restricted the `<header>` fallback in `findPostButtonSlot()` strictly to Instagram's explicit **More options (`•••`)** SVG button (never attaching next to Follow or username links), added non-`<section>` Bookmark action-bar detection, and auto-relocated any header-placed button back beside the Bookmark icon as soon as the action bar finishes mounting.

## [1.13.1] - 2026-12-16

### Fixed
- **Facebook Story multi-slide detection (Slide 2, Slide 3, ... when URL stays on Slide 1)**:
  - Fixed a field-name mismatch between `fb_hook.js` (`fiberIds`/`photoUrl`/`slideIndex`) and `fb_content.js` (`ids`/`directUrl`), which had caused React Fiber IDs and active slide indices to be discarded during Story Stash.
  - Upgraded `fb_hook.js` React Fiber probing to read `videoFBID`, `implementations[].data.{hdSrc,sdSrc,videoId}`, camelCase `hdSrc`/`sdSrc`, and React hook state (`memoizedState`), while strictly skipping multi-slide container arrays (`edges`/`nodes`/`unified_stories`) so ancestor bucket Fibers never leak Slide 1 onto Slide 2 or Slide 3.
  - Prevented Facebook's unchanged Slide 1 URL token (`/stories/<bucket>/<slide1Token>/`) from overriding `activeSlideIndex > 0` or live React Fiber IDs in `pickActiveFacebookStorySlide`.
  - Upgraded Story progress bar detection to compute visible intersection fill ratios (handling `width:%`, `scaleX()`, `translateX(-100%..0%)`, bright/dim tracks, and sibling progress bar containers) and added `elementsFromPoint` / visibility filtering when multiple `<video>` elements exist in the DOM.

## [1.13.0] - 2026-12-16

### Added
- **Consistent collapsible diagnostic logs across ALL modes**:
  - Added the same collapsible **`Log (N)` + `Salin Log` + `Hapus`** diagnostic drawer to **Instagram Story/Highlight**, **Instagram Reels**, **WhatsApp Web Status**, and **Facebook Stories & Reels** docks—matching **Instagram Saved** and **Profile** docks so every mode looks consistent and lets you copy full logs whenever a download fails.
  - Logged every resolution, probe, fallback, and error step across all platforms, turning the `Log (N)` badge rose whenever an error occurs.

### Fixed
- **Instagram Highlight Stash reliability (5-tier fallback + live logs)**:
  - Fixed `parseStoryUrl` so Highlight URLs with an active slide media ID (`/stories/highlights/<highlightId>/<mediaId>/`) preserve `mediaId`.
  - Upgraded Highlight extraction (`fetchHighlightById`) into a 5-tier pipeline with step-by-step diagnostic logs: REST `reels_media`, Legacy/Polaris GraphQL `reels_media` (`xdt_api__v1__feed__reels_media__connection`), single-slide `/api/v1/media/<mediaId>/info/`, inline `<script type="application/json">` SSR/Relay scan, and a viewport-wide centered `<video>`/`<img>` DOM fallback (no longer missing portal Highlight viewers).
  - Fixed unified Direct Folder error handling and verified download completion (`verifyCompletion: true`) in Story/Highlight and Reels docks so failures always surface clearly with actionable logs.

## [1.12.0] - 2026-12-16

### Changed
- **Unified Direct Folder Write Permission (1 permission for everything)**:
  - Consolidated Direct Folder Write into a single extension-origin folder handle managed in **Settings -> Main Direct Folder**, eliminating the confusing split between Instagram-page and extension permissions.
  - Clicking the folder button on any Instagram dock, WhatsApp Web dock, or Facebook dock now routes directly to **`options.html#direct-folder`** (focusing an existing Settings tab or opening one and scrolling/highlighting the folder card).
  - Added a 1-click **`Re-confirm` / `Izinkan Ulang`** button in Settings to renew the single unified folder permission after a browser restart without re-navigating the OS folder tree—immediately covering Instagram, WhatsApp Web, Facebook, Popup, and Settings Duplicate Scanner.

### Fixed
- **Facebook Story slide & person transition detection + 10-second duplicate Stash safeguard**:
  - Upgraded `fb_hook.js` (`MAIN` world) to track Story `bucketId` and `slideIndex` across GraphQL payloads and expose a live React Fiber probe (`RUSTY_FB_PROBE_ACTIVE_STORY`) for the centered active `<video>`/`<img>`.
  - Upgraded `fb_content.js` to decode base64 Facebook Story URL tokens, detect the active Story progress bar slide index and scoped active-card author (showing live `Author · Slide X/Y` context in the dock), prioritize the live visible `<img>` for Photo Stories, and strictly match Video Stories to the active slide/person—refusing to download stale cached slides from a previous slide or previous person (`fb_slide_not_synced`).
  - Added a **10-second duplicate Stash safeguard** (`DUPLICATE_COOLDOWN_MS = 10000`) keyed by normalized CDN asset fingerprint (`extractFacebookAssetFingerprint`) that blocks re-stashing the exact same Story within 10 seconds with a clear countdown notice (`fb_duplicate_cooldown`).

## [1.11.2] - 2026-12-16

### Fixed
- **Facebook (`web.facebook.com` & all `*.facebook.com` subdomains) activation & injection**:
  - Expanded `optional_host_permissions` and dynamic content script matching from `www.facebook.com`/`m.facebook.com` to **`https://*.facebook.com/*`**, fixing cases where desktop Facebook redirects to **`web.facebook.com`** (or regional subdomains) and preventing stale registered script patterns on extension updates.
  - Added support for additional Facebook Story & Reel routes (`/stories/?bucket_id=...`, `/stories.php`, `/share/r/<id>`, `/watch/reels/<id>`) and widened `fb_hook.js` passive GraphQL detection.
  - Triggered immediate injection into already-open Facebook & WhatsApp Web tabs on `chrome.permissions.onAdded` and `chrome.runtime.onInstalled` (plus `RUSTY_SQUIRREL_PING_DOCK` dock refresh).
  - Added a 1-click **Enable on Facebook / WhatsApp Web** & **Refresh Dock** status card directly inside the extension popup when viewing Facebook or WhatsApp Web tabs.

## [1.11.1] - 2026-12-16

### Fixed
- **Comprehensive error handling & recovery for WhatsApp Web & Facebook Stash**:
  - Added extension reload (`context_invalidated`), IPC timeout (`AbortController` / 45–50s guards), revoked blob, buffering video, tainted canvas (`SecurityError`), Facebook DASH-only stream, unindexed media, and expired CDN (`403`/`410`) detection with clear bilingual (ID/EN) actionable messages.
  - Added automatic **direct in-page download** for oversized WhatsApp Status videos (>35 MB) to avoid Chrome's 64 MB IPC limit and base64 RAM spikes, plus a 60 MB blob cache cap.
  - Enabled verified download completion (`verifyCompletion: true`) and automatic **HD → SD fallback retry** for Facebook Stories & Reels whenever a primary HD CDN URL fails or expires.
  - Serialized dynamic content-script registration (`syncExtraPlatformScripts`) with a promise mutex to prevent `chrome.permissions.onAdded` race conditions, hardened `saveDataUrlItem` with 0-byte checks, `writable.abort()` on write failure, and honest Direct Folder fallback reporting, and routed WA/FB errors into Settings' **Saved Diagnostic Log**.
  - Locked optional platform toggles in Settings during async permission/sync operations and surfaced registration errors cleanly instead of showing false success.

## [1.11.0] - 2026-12-16

### Added
- **Optional WhatsApp Web Status Stash (`web.whatsapp.com`)**: Opt-in toggle in extension **Settings -> Optional Extra Platforms** (powered by MV3 `optional_host_permissions` and dynamic `chrome.scripting` registration) adds a draggable, collapsible **`Rusty · WA Status`** floating dock whenever you view a photo or video Status—capturing decrypted Status media via a `MAIN`-world blob cache hook and saving to `Downloads/RustySquirrel/WhatsApp/<Contact>/Status/` (with full Direct Folder Write & Standard Browser support).
- **Optional Facebook Stories & Reels Stash (`facebook.com`)**: Separate opt-in toggle in extension **Settings** adds **`Rusty · FB Story`** and **`Rusty · FB Reels`** floating docks with a passive `MAIN`-world GraphQL/SSR media sniffer to Stash original-resolution Story photos and progressive MP4 Reels/Stories directly into `Downloads/RustySquirrel/Facebook/<Author>/Stories/` and `Reels/`.

## [1.10.0] - 2026-12-15

### Added
- **`H` shortcut for Carousel Next Slide in Forage Mode**: Press **`H`** (or click **`H · Slide`**) while sifting posts in Saved or Profile Forage Mode to flip to the next slide inside the current carousel post without advancing to the next post. Automatically ignores the outer modal Next Post arrow so single-item posts or final slides never jump ahead accidentally.

## [1.9.2] - 2026-12-15

### Fixed
- **Forage Mode last-post duplicate guard & high-visibility warning**: Once Forage Mode reaches the last post on Saved or Profile pages (including when Instagram's Next arrow no longer advances), pressing **`Y`** or **`N`** is now strictly locked so the final post can never be stashed twice. The dock banner turns into a high-contrast amber warning with a 1-click **`Esc · Exit`** button, paired with a prominent floating bottom-center warning toast that pulses if `Y`/`N` is pressed again.

## [1.9.1] - 2026-12-15

### Changed
- Renamed keyboard post-by-post Review mode to **Forage** (`Forage` / `Stop Forage`) in both English and Bahasa Indonesia to complete Rusty Squirrel's action triplet (**Stash**, **Hoard**, **Forage**), with Indonesian descriptions explaining **Forage** as *memilah* across floating docks, tooltips, popup/settings glossaries, companion web guide, and documentation.

## [1.9.0] - 2026-12-15

### Added
- **Profile Review Mode (`Review` / `Pilah`) on Profile pages**: Added keyboard-driven post-by-post review directly on the `Rusty · Profile` floating dock (`/<username>/`, `/<username>/reels/`, and `/<username>/tagged/`)—automatically opens the first post if no modal is open, then lets you press **`Y`** (Stash + advance to next post, without unsave), **`N`** (Skip -> next post), or **`Esc`** to exit cleanly, with live Stashed/Skipped counters, quick clickable action buttons, and full Direct Folder / `.zip` / Standard download support.

## [1.8.1] - 2026-12-15

### Added
- **Single-source Semantic Versioning & automatic CI patch bumping**: Centralized the 3-segment SemVer version (`MAJOR.MINOR.PATCH`) in `package.json` (`src/utils/extensionVersion.ts`), added `npm run version:bump` (`patch` / `minor` / `major`), and configured GitHub Actions to automatically increment the `PATCH` version whenever the current version tag already exists.
- **Synced Duplicate Scanner main folder**: Automatically syncs the Duplicate Scanner in extension Settings with your selected Main Direct Folder for instant 1-click scanning (`Scan "<Folder>"`), plus an optional **Other Folder…** action that scans elsewhere without overwriting the main folder.
- **Duplicate Scanner search & pagination**: Added live filtering by filename, account, folder, or SHA-256 prefix, plus 30-group pagination (`Show 30 more` / `Show all`) for smooth scrolling across hundreds of duplicate groups.
- **Repository documentation**: Added a full English `README.md` and adopted Keep a Changelog (`CHANGELOG.md`).

### Changed
- Simplified the Chrome/Brave extension manifest name (`name`, `short_name`, and `action.default_title`) to **Rusty Squirrel** with a concise English description so it no longer truncates in the browser address bar or extensions page.
- Upgraded Duplicate Scanner result cards with larger 54×54 thumbnails, `IMG`/`VID` fallbacks, bold filenames, color-coded status badges (`Keep`, `Duplicate`, `Will delete`), folder paths, and reclaimable size totals.

### Fixed
- Fixed Duplicate Scanner cards collapsing into unreadable 2px lines when scanning hundreds of duplicate groups by switching `.dup-list` from shrinking Flexbox to CSS Grid with `flex-shrink: 0` on cards.
- Fixed the Duplicate Scanner delete confirmation banner staying visible when `0` files were selected by raising `.hidden` specificity (`!important`) and hiding the banner whenever selection is empty.

## [1.8.0] - 2026-12-14

### Added
- **Controlled Cleanup Mode (`Review`) on Saved pages**: Keyboard-driven triage on `/saved/` modals—press **`Y`** to Stash, Auto-unsave (if enabled), and advance to the next post; **`N`** to skip to the next post; or **`Esc`** to exit cleanly.
- **Keep Collection items saved (`skipCollectionUnsave`)**: Downloads posts belonging to Instagram Collections while automatically cancelling the 2-click collection unsave confirmation modal so curated collections remain intact.
- **Main Direct Folder picker in Settings**: Select, view status, or reset your Direct Folder directly from the extension Settings page with automatic sync to all Instagram docks.

### Fixed
- Restored the inline **Stash** button inside post modals opened from Saved pages.
- Fixed layout spacing and alignment inside the Hoard & Saved Posts Settings card.

## [1.7.0] - 2026-12-12

### Added
- **Unified compact 4-mode floating docks**: Consistent single-row Liquid Glass docks for `Saved`, `Profile`, `Story`, and `Reels` with embedded Rusty logo, collapsible **Advanced Options** drawer, and one-click collapse to a mini **Acorn** icon.
- **Live per-file download progress**: Real-time file counter, filename, transferred MB, and percentage bar inside floating docks.
- **Priority-preserving diagnostic log buffer**: Expanded local diagnostic log retention to 1,500 lines while protecting `[SCAN]`, `[ERR]`, `[SUMMARY]`, and `[FAIL]` entries from eviction during large batches, with actionable per-post failure URLs.

### Changed
- Anchored the **Saved** floating dock to **top-center** by default on desktop viewports.
- Simplified inline and dock action labels to clean single-word **Stash** and **Hoard** verbs (with natural Indonesian equivalents *memungut* and *mengumpulkan*) without redundant "HD" suffixes.

## [1.6.0] - 2026-12-10

### Added
- **Verified Local Duplicate Scanner**: 100% local multi-stage duplicate detection in extension Settings using SHA-256 + byte-for-byte comparison for exact copies and perceptual `dHash` + 32×32 RGB pixel verification (including video frames) for different-resolution duplicates.
- **Optional Download Modes**: Added **Direct Folder Write** (File System Access API, zero *Save As* dialogs) and **Single `.zip` Bundle** (auto-splitting ~40 MB batches) alongside Standard Browser downloads.
- **Skip Video-Only Posts**: Optional filter that skips Reels and pure-video posts while keeping mixed photo + video carousels intact.
- **Sequential FIFO Stash queue & persistent `✓ Stashed` badges**: Rate-limit-safe queue with mini status bar and persistent downloaded markers across scrolling and reloads.
- **Bilingual English & Bahasa Indonesia UI** with Dark and Light themes across Popup, Settings, and all floating docks.
