# Rusty Squirrel

**Rusty Squirrel** is a local-first Chrome & Brave extension (Manifest V3) and companion web studio for saving Instagram photos, carousels, Reels, Stories, Highlights, Profiles, and Saved Posts in their highest native quality.

Everything runs **100% locally** inside your browser using your existing Instagram session—no external servers, no third-party proxies, no credential sharing, and no analytics or tracking.

---

## Stash, Hoard & Forage

Rusty Squirrel uses three squirrel-inspired actions across Instagram:

| Action | Purpose | Where it appears |
| --- | --- | --- |
| **Stash** | Save a single item in original quality (1 post/carousel, 1 Reel, or 1 active Story/Highlight slide) | Inline post button, modal post view, Story & Reel floating docks |
| **Hoard** | Bulk archive multiple items at once (default limit: `30` posts, `0` = all) | Profile dock, Saved Posts dock, Story/Highlight dock, and extension popup |
| **Forage** | Sift posts one by one with keyboard shortcuts (`Y` = Stash + Next, `H` = Next slide, `N` = Skip, `Esc` = Exit) | Saved Posts dock & Profile dock |

---

## Features

- **Highest Native Quality Automatically**: Resolves original-resolution images and non-blob MP4 videos directly from Instagram media metadata and CDN candidates—including accessible private accounts you already follow.
- **Clean Automatic Folder Organization**:
  ```text
  Downloads/RustySquirrel/<username>/Posts/
  Downloads/RustySquirrel/<username>/Reels/
  Downloads/RustySquirrel/<username>/Stories/
  Downloads/RustySquirrel/<username>/Highlights/<Highlight_Title>/
  Downloads/RustySquirrel/WhatsApp/<Contact>/Status/        (optional opt-in)
  Downloads/RustySquirrel/Facebook/<Author>/Stories|Reels/  (optional opt-in)
  ```
  Items archived from **Saved** automatically route into their true Instagram category (`Posts` or `Reels`) instead of creating a redundant `saved` folder.
- **Optional Extra Platforms (Stash Only)**: Enable **WhatsApp Web Status** (`web.whatsapp.com`) and/or **Facebook Stories & Reels** (`facebook.com`) individually inside extension **Settings** via MV3 `optional_host_permissions`—Instagram-only users are never prompted for extra site access at install time.
- **Unified Floating Docks & Acorn Mode**: Compact, draggable floating docks tailored to **Saved** (top-center default), **Profile**, **Reel**, and **Story/Highlight** pages—with collapsible advanced options, live per-file byte/percentage progress, and one-click collapse into a tiny **Acorn** icon.
- **Forage Mode on Saved & Profile Pages**:
  - Open any `/saved/` page or Instagram profile (`/<username>/`, `/reels/`, `/tagged/`) and click **Forage** on the floating dock to sift posts with your keyboard (automatically opens the first post if no modal is open):
    - **`Y`** — Stash post -> advance to next post (also auto-unsaves on `/saved/` when enabled)
    - **`H`** — View next slide inside the current carousel post (never advances to the next post)
    - **`N`** — Skip immediately -> advance to next post
    - **`Esc`** — Exit Forage mode
- **Smart Saved & Batch Controls**:
  - **Verified Auto-Unsave**: Only unsaves a post after every slide in the post finishes writing cleanly.
  - **Keep Collection Items Saved**: Optionally downloads posts belonging to Instagram Collections while cancelling the 2-click collection unsave confirmation so your curated collections stay intact.
  - **Skip Video-Only Posts**: Optionally skips pure-video posts and Reels while preserving mixed photo + video carousels in full.
- **Three Download Modes**:
  1. **Standard Browser (Default)** — Saves directly through Chrome/Brave's native download manager.
  2. **Direct Folder Write** — Uses the File System Access API to write straight to a chosen folder with zero browser *Save As* dialogs. Syncs across Settings, Instagram docks, and the Duplicate Scanner.
  3. **Single `.zip` Bundle** — Packs multi-slide or Hoard batches into a `.zip` archive (auto-splitting large batches around ~40 MB) so *Save As* appears once per batch.
- **Verified Local Duplicate Scanner**:
  - Multi-stage, 100% local verification in the extension Settings page:
    - **Exact Duplicates**: Size pre-filter -> SHA-256 hash -> full byte-for-byte comparison.
    - **Different-Resolution Visual Duplicates**: Perceptual `dHash` + 32×32 RGB pixel comparison, listed separately so you can keep the highest-resolution copy.
  - Automatically syncs with your chosen **Main Direct Folder** for instant 1-click scans, with an optional **Other Folder…** button for scanning elsewhere.
  - Includes thumbnails, file paths, reclaimable size stats, live search filtering, pagination, and explicit deletion confirmation.
- **Local History, Stats & Persistent Diagnostic Logs**: Stored exclusively in `chrome.storage.local` with JSON export and a priority-preserving diagnostic log buffer (up to 1,500 lines) that retains failure summaries.
- **Bilingual & Themed**: Full **English** and **Bahasa Indonesia** UI across the popup, settings page, and Instagram docks, with Dark and Light theme support.

---

## Installation (Chrome & Brave)

### Option 1: Install from GitHub Releases (Recommended)

1. Download **`rusty-squirrel-chrome-brave-extension.zip`** from the latest [GitHub Release](../../releases/latest) and extract it.
2. Open `chrome://extensions` (Chrome) or `brave://extensions` (Brave).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the extracted `rusty-squirrel-extension` folder.

> **Updating:** Replace the contents of your `rusty-squirrel-extension` folder with the new release files, then click the reload icon on the Rusty Squirrel card in `chrome://extensions`.

### Option 2: Build the Extension Locally

```bash
npm install
npm run build:extension
```

This generates:
- `release-dist/rusty-squirrel-extension/` — Unpacked extension folder ready for **Load unpacked**
- `release-dist/rusty-squirrel-chrome-brave-extension.zip` — Stable release archive
- `release-dist/rusty-squirrel-v<version>.zip` — Versioned archive
- `release-dist/SHA256SUMS.txt` & `release-dist/build-meta.json` — Integrity checksums and build metadata

### Note for Brave Users (Direct Folder Write)

Brave disables the File System Access API (`showDirectoryPicker`) by default. To use **Direct Folder Write** or the **Duplicate Scanner** in Brave:
1. Open `brave://flags/#file-system-access-api`
2. Set it to **Enabled** and relaunch Brave.

Alternatively, **Standard Browser** and **Single `.zip` Bundle** modes work out of the box without changing any flags.

---

## Development

### Prerequisites

- **Node.js** 20+ (Node 24 is used in CI)
- **npm**

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the companion web studio & extension packager at `http://localhost:3000` |
| `npm run build` | Build the companion web app to `dist/` |
| `npm run build:extension` | Generate unpacked MV3 extension files and `.zip` packages in `release-dist/` |
| `npm run version:bump` | Bump the Semantic Version in `package.json` (`patch`, `minor`, or `major`) and promote `## [Unreleased]` in `CHANGELOG.md` |
| `npm test` | Run the Node.js unit test suites (`rustEngine.test.ts` & `platformStash.test.ts`) |
| `npm run lint` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Remove `dist/` and `release-dist/` build artifacts |

You can also run the duplicate scanner unit tests directly:

```bash
npx tsx --test src/utils/duplicateScanner.test.ts
```

---

## Project Structure

```text
.
├── .github/workflows/
│   └── release-extension.yml    # Automated CI test, build, ZIP packaging & GitHub Release workflow
├── scripts/
│   └── build-extension.ts       # CLI packager that builds unpacked extension + ZIP + SHA-256 checksums
├── src/
│   ├── components/              # Companion web studio UI (Workbench, Folder Settings, Duplicate Scanner, Packager, Guide)
│   ├── data/                    # Sample showcase data for the web studio
│   └── utils/
│       ├── extensionGenerator.ts # Manifest V3 extension generator (manifest, background, content, popup, options, Rust crate)
│       ├── rustEngine.ts         # Core shortcode decoding, path formatting, dock placement, review/unsave & sync logic
│       ├── duplicateScanner.ts   # Local SHA-256 / byte-for-byte & visual dHash/RGB duplicate engine
│       ├── zipBuilder.ts         # Pure-TS CRC32 & ZIP archive builder
│       ├── pngGenerator.ts       # Programmatic binary PNG icon generator (16px, 48px, 128px)
│       ├── rustEngine.test.ts    # Unit & generated-script syntax regression tests
│       └── duplicateScanner.test.ts
├── CHANGELOG.md                 # Release history (Keep a Changelog 1.1.0 + SemVer 2.0.0)
├── index.html
├── package.json
└── vite.config.ts
```

---

## Privacy & Permissions

Rusty Squirrel only requests the minimum Manifest V3 permissions required to function locally:

- **`downloads`** — Save media files and `.zip` bundles into your browser's Downloads directory.
- **`storage`** — Persist your settings, local download history, and diagnostic logs in `chrome.storage.local`.
- **`activeTab`** — Detect the active Instagram tab when opening the extension popup.
- **`scripting`** — Dynamically register or unregister the optional WhatsApp Web and Facebook Stash scripts only when enabled by the user in Settings.
- **Host Permissions** (`https://www.instagram.com/*`, `https://*.cdninstagram.com/*`, `https://*.fbcdn.net/*`) — Read media URLs on Instagram and fetch original-quality image/video bytes directly from Meta CDNs.
- **Optional Host Permissions** (`https://web.whatsapp.com/*`, `https://www.facebook.com/*`, `https://m.facebook.com/*`) — Never requested at install; granted or revoked individually in extension Settings for optional Stash docks.

No external domains are contacted, and no cookies, tokens, or downloaded media ever leave your device.

---

## Automated Releases & Versioning

This project follows strict 3-segment [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html) (`MAJOR.MINOR.PATCH`) and documents every release in [`CHANGELOG.md`](./CHANGELOG.md) using [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/).

- **Single source of truth**: The SemVer version (`MAJOR.MINOR.PATCH`) lives in `package.json` (`src/utils/extensionVersion.ts`) and feeds `manifest.json`, diagnostic logs, and the web studio UI automatically. Run `npm run version:bump` (`patch`, `minor`, or `major`) to bump `package.json` and automatically promote `## [Unreleased]` into a dated `CHANGELOG.md` release section.
- **Automatic 3-segment patch bumping & release notes in CI**: Pushing to `main` or `master` (or triggering `.github/workflows/release-extension.yml` manually) runs unit tests, type-checks, builds the web app, checks existing `vX.Y.Z` git tags (automatically bumping the `PATCH` segment if the current version was already released), extracts the matching notes from `CHANGELOG.md`, packages the extension `.zip`, and publishes a clean `vX.Y.Z` GitHub Release with SHA-256 checksums.

---

## Disclaimer

Rusty Squirrel is intended for personal archiving and managing your own saved content. Please respect creators' intellectual property rights and Instagram's Terms of Use. This project is not affiliated with, endorsed by, or connected to Instagram or Meta Platforms, Inc.
