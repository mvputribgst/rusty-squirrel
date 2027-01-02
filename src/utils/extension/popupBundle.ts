import type { FolderSettings } from "../rustEngine.ts";

export interface BuildPopupFilesParams {
  settings: FolderSettings;
  lang: "id" | "en";
  isEn: boolean;
}

export interface PopupFileBundle {
  popupHtml: string;
  popupCss: string;
  popupJs: string;
}

export function buildPopupFiles({
  settings,
  lang,
  isEn,
}: BuildPopupFilesParams): PopupFileBundle {
  const popupHtml = `<!doctype html>
<html lang="${lang}" class="${settings.defaultDarkMode ? 'dark' : ''}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Rusty Squirrel</title>
    <link rel="stylesheet" href="popup.css" />
  </head>
  <body>
    <header class="topbar">
      <div class="brand-wrap">
        <img src="icons/icon48.png" alt="Rusty Squirrel" class="brand-icon" width="22" height="22" />
        <span class="brand">Rusty Squirrel</span>
      </div>
      <div class="topbar-actions">
        <button id="openScannerBtn" type="button" class="icon-btn" title="${isEn ? 'Open Duplicate Scanner page' : 'Buka halaman Pemindai Duplikat'}" aria-label="${isEn ? 'Duplicate Scanner' : 'Pemindai Duplikat'}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
          <span id="scannerLabel">${isEn ? 'Duplicates' : 'Duplikat'}</span>
        </button>
        <button id="openOptionsBtn" type="button" class="icon-btn" title="${isEn ? 'Open extension settings' : 'Buka halaman pengaturan ekstensi'}" aria-label="${isEn ? 'Extension settings' : 'Pengaturan ekstensi'}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
          <span id="optionsLabel">${isEn ? 'Settings' : 'Pengaturan'}</span>
        </button>
        <button id="themeToggle" type="button" class="icon-btn" aria-label="${isEn ? 'Toggle theme' : 'Ubah tema'}">${isEn ? 'Theme' : 'Tema'}</button>
      </div>
    </header>
    <div id="brandHint" class="brand-hint">${isEn ? 'Stash = single save · Hoard = bulk archive · Forage = sift one by one' : 'Stash = memungut · Hoard = mengumpulkan · Forage = memilah satu per satu'}</div>
    <main class="content">
      <section id="extraPlatformCard" class="extra-card hidden">
        <div class="extra-card-head">
          <strong id="extraPlatformTitle">Facebook Stories &amp; Reels</strong>
          <span id="extraPlatformBadge" class="extra-badge">Opt-in</span>
        </div>
        <p id="extraPlatformDesc" class="extra-card-desc"></p>
        <div class="extra-card-actions">
          <button id="extraPlatformActionBtn" type="button" class="btn-primary compact"></button>
        </div>
      </section>
      <div class="toolbar">
        <button id="scanBtn" type="button" class="btn-primary">${isEn ? 'Scan This Page' : 'Pindai Halaman Ini'}</button>
        <button id="autoScrollBtn" type="button" class="btn-secondary">${isEn ? 'Auto-Scroll Profile' : 'Auto-Scroll Profil'}</button>
      </div>
      <div class="options-bar">
        <label class="opt-field">
          <span id="limitLabelText">${isEn ? 'Hoard limit' : 'Batas Hoard'}</span>
          <input id="limitInput" type="number" min="0" max="500" value="30" title="${isEn ? '0 = hoard all' : '0 = kumpulkan semua'}" />
        </label>
        <label id="skipVideoWrap" class="opt-check" title="${isEn ? 'Skip video-only posts/Reels — mixed photo + video carousels are still downloaded' : 'Lewati postingan video murni/Reels — carousel campuran foto & video tetap diunduh'}">
          <input id="skipVideoToggle" type="checkbox" />
          <span id="skipVideoLabelText">${isEn ? 'Skip video-only' : 'Lewati video murni'}</span>
        </label>
        <label id="unsaveWrap" class="opt-check hidden">
          <input id="unsaveToggle" type="checkbox" checked />
          <span id="unsaveLabelText">${isEn ? 'Auto-unsave after hoard' : 'Unsave setelah dikumpulkan'}</span>
        </label>
      </div>
      <div class="subbar">
        <button id="selectAllBtn" type="button" class="link-btn">${isEn ? 'Select All' : 'Pilih Semua'}</button>
        <button id="stopScrollBtn" type="button" class="link-btn hidden">${isEn ? 'Stop' : 'Hentikan'}</button>
        <button id="downloadSelectedBtn" type="button" class="btn-primary compact" disabled>Hoard (0)</button>
      </div>
      <div id="statusText" class="status">${isEn ? 'Open a post, story, highlight, reel, profile, or Saved Posts (/saved/all-posts/), then click Scan to hoard.' : 'Buka postingan, story, highlight, reels, profil, atau Tersimpan (/saved/all-posts/), lalu pindai untuk mulai mengumpulkan.'}</div>
      <div id="mediaGrid" class="grid"></div>
    </main>
    <script type="module" src="popup.js"></script>
  </body>
</html>
`;

  const popupCss = `:root {
  --bg: #f3f4f8;
  --surface: rgba(255, 255, 255, 0.82);
  --border: rgba(15, 23, 42, 0.1);
  --text: #0f172a;
  --muted: #64748b;
}
html.dark {
  --bg: #07080b;
  --surface: rgba(22, 24, 31, 0.82);
  --border: rgba(255, 255, 255, 0.12);
  --text: #f8fafc;
  --muted: #94a3b8;
}
* { box-sizing: border-box; }
body {
  width: 400px;
  min-height: 480px;
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 13px;
}
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  backdrop-filter: blur(20px);
}
.brand-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.brand-icon {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  display: block;
  flex-shrink: 0;
}
.brand { font-weight: 700; font-size: 14px; white-space: nowrap; }
.topbar-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.brand-hint {
  padding: 6px 14px;
  font-size: 11px;
  line-height: 1.35;
  color: var(--muted);
  border-bottom: 1px solid var(--border);
  background: var(--bg);
}
.content { padding: 12px 16px 14px; }
.toolbar, .subbar { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
.subbar { justify-content: space-between; }
.options-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 10px;
  margin-bottom: 10px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--surface);
  font-size: 12px;
}
.opt-field, .opt-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text);
  white-space: nowrap;
}
.opt-field input {
  width: 56px;
  height: 26px;
  padding: 0 6px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
  text-align: center;
}
.opt-check { cursor: pointer; }
.opt-check input { accent-color: #e1306c; cursor: pointer; }
button {
  border-radius: 999px;
  padding: 8px 13px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.btn-primary {
  background: linear-gradient(135deg, #e1306c, #c13584, #f56040);
  color: #ffffff;
  border: none;
  flex: 1;
}
.btn-primary.compact { flex: 0 0 auto; padding: 6px 14px; }
.btn-secondary, .icon-btn {
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--border);
}
.icon-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 10px;
  font-size: 11px;
  line-height: 1;
}
.icon-btn:hover {
  border-color: rgba(225, 48, 108, 0.55);
}
.link-btn {
  background: transparent;
  border: none;
  color: var(--muted);
  padding: 4px 6px;
}
.link-btn:hover { color: var(--text); }
.hidden, [hidden] { display: none !important; }
button:disabled { opacity: 0.42; cursor: not-allowed; }
.status { color: var(--muted); font-size: 12px; margin-bottom: 12px; line-height: 1.45; }
.grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  max-height: 320px;
  overflow-y: auto;
}
.card {
  border: 1px solid var(--border);
  background: var(--surface);
  border-radius: 14px;
  overflow: hidden;
  padding: 8px;
}
.card img {
  width: 100%;
  height: 120px;
  object-fit: cover;
  border-radius: 10px;
  margin-bottom: 6px;
}
.card-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
  color: var(--muted);
}
.extra-card {
  border: 1px solid rgba(245, 158, 11, 0.45);
  background: rgba(245, 158, 11, 0.1);
  border-radius: 14px;
  padding: 10px 12px;
  margin-bottom: 12px;
}
.extra-card.active {
  border-color: rgba(16, 185, 129, 0.45);
  background: rgba(16, 185, 129, 0.1);
}
.extra-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
  font-size: 12.5px;
}
.extra-badge {
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.2);
  color: #d97706;
}
html.dark .extra-badge { color: #fbbf24; }
.extra-card.active .extra-badge {
  background: rgba(16, 185, 129, 0.2);
  color: #059669;
}
html.dark .extra-card.active .extra-badge { color: #34d399; }
.extra-card-desc {
  margin: 0 0 8px;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--text);
}
.extra-card-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
`;

  const popupJs = `const scanBtn = document.getElementById('scanBtn');
const autoScrollBtn = document.getElementById('autoScrollBtn');
const stopScrollBtn = document.getElementById('stopScrollBtn');
const selectAllBtn = document.getElementById('selectAllBtn');
const downloadBtn = document.getElementById('downloadSelectedBtn');
const openScannerBtn = document.getElementById('openScannerBtn');
const scannerLabel = document.getElementById('scannerLabel');
const openOptionsBtn = document.getElementById('openOptionsBtn');
const optionsLabel = document.getElementById('optionsLabel');
const themeToggle = document.getElementById('themeToggle');
const limitLabelText = document.getElementById('limitLabelText');
const limitInput = document.getElementById('limitInput');
const unsaveWrap = document.getElementById('unsaveWrap');
const unsaveToggle = document.getElementById('unsaveToggle');
const unsaveLabelText = document.getElementById('unsaveLabelText');
const skipVideoWrap = document.getElementById('skipVideoWrap');
const skipVideoToggle = document.getElementById('skipVideoToggle');
const skipVideoLabelText = document.getElementById('skipVideoLabelText');
const statusText = document.getElementById('statusText');
const brandHint = document.getElementById('brandHint');
const mediaGrid = document.getElementById('mediaGrid');
const extraPlatformCard = document.getElementById('extraPlatformCard');
const extraPlatformTitle = document.getElementById('extraPlatformTitle');
const extraPlatformBadge = document.getElementById('extraPlatformBadge');
const extraPlatformDesc = document.getElementById('extraPlatformDesc');
const extraPlatformActionBtn = document.getElementById('extraPlatformActionBtn');

const WA_HOST_ORIGINS = ['https://web.whatsapp.com/*'];
const FB_HOST_ORIGINS = ['https://*.facebook.com/*'];
const THREADS_HOST_ORIGINS = ['https://*.threads.com/*', 'https://*.threads.net/*'];
const X_HOST_ORIGINS = ['https://*.x.com/*', 'https://*.twitter.com/*', 'https://*.twimg.com/*'];
const TIKTOK_HOST_ORIGINS = [
  'https://*.tiktok.com/*',
  'https://*.tiktokcdn.com/*',
  'https://*.tiktokcdn-us.com/*',
  'https://*.tiktokcdn-eu.com/*',
  'https://*.tiktokv.com/*',
  'https://*.tiktokv.us/*',
];
let activeExtraPlatform = null; // 'facebook' | 'whatsapp' | 'threads' | 'x' | 'tiktok' | null

const POPUP_I18N = {
  id: {
    brandHint: 'Stash = memungut · Hoard = mengumpulkan · Forage = memilah satu per satu',
    scanner: 'Duplikat',
    scannerTitle: 'Buka halaman Pemindai Duplikat',
    options: 'Pengaturan',
    optionsTitle: 'Buka halaman pengaturan ekstensi',
    theme: 'Tema',
    themeAria: 'Ubah tema',
    scan: 'Pindai Halaman Ini',
    autoScroll: 'Auto-Scroll Profil',
    limitLabel: 'Batas Hoard',
    limitTitle: '0 = kumpulkan semua',
    unsaveLabel: 'Unsave setelah dikumpulkan',
    skipVideoLabel: 'Lewati video murni',
    skipVideoTitle: 'Lewati postingan video murni/Reels — carousel campuran foto & video tetap diunduh',
    allSkippedVideoOnly: 'Semua {skipped} post terpilih adalah video murni — dilewati.',
    skippedVideoSuffix: ' (dilewati {skipped} video murni)',
    selectAll: 'Pilih Semua',
    stop: 'Hentikan',
    downloadCount: 'Hoard ({count})',
    idleStatus: 'Buka postingan, story, highlight, reels, profil, atau Tersimpan (/saved/all-posts/), lalu pindai untuk mulai mengumpulkan.',
    openIgFirst: 'Buka halaman instagram.com terlebih dahulu.',
    scanning: 'Rusty sedang memindai media kualitas asli dari sesi aktif...',
    reloadTab: 'Muat ulang tab Instagram Anda lalu coba pindai lagi.',
    foundItems: 'Ditemukan {count} file dari @{username} — siap dikumpulkan.',
    startAutoScroll: 'Rusty mulai menggulir profil / tab Reels (anti rate-limit)...',
    autoScrollFailed: 'Gagal memindai profil. Pastikan Anda berada di halaman profil Instagram.',
    autoScrollDone: 'Selesai! {count} file siap dipilih untuk dikumpulkan dari @{username}.',
    progressSaved: 'Memindai Tersimpan: {posts}{limit} postingan ({media} file)...',
    progressScroll: 'Menggulir profil otomatis... {links} tautan terkumpul.',
    progressResolve: 'Mengambil URL kualitas asli ({processed}/{total}) — {media} media ditemukan...',
    progressUnsave: 'Meng-unsave otomatis ({processed}/{total}) — {unsaved} berhasil...',
    downloadingVerify: 'Rusty sedang mengumpulkan {count} file & memverifikasi selesai sebelum unsave...',
    downloadingBatch: 'Rusty sedang mengumpulkan {count} file berjeda aman ke folder RustySquirrel...',
    zipPacking: 'Rusty sedang mengemas {count} file ke 1 arsip .zip...',
    directWriting: 'Rusty sedang mengumpulkan {count} file langsung ke folder pilihan...',
    downloadFailed: 'Gagal mengumpulkan: {error}',
    unknownError: 'kesalahan tidak diketahui',
    unsavingPosts: '{count} file berhasil dikumpulkan. Meng-unsave {total} postingan...',
    doneWithUnsave: 'Selesai! Rusty mengumpulkan {count} file & meng-unsave {unsaved}/{total} postingan.',
    unsaveFailed: '{count} file berhasil dikumpulkan, tetapi unsave otomatis gagal. Pastikan tab Instagram masih terbuka.',
    doneSimple: 'Selesai! Rusty berhasil mengumpulkan {count} file ke folder RustySquirrel.',
    doneZip: 'Selesai! Rusty mengemas {count} file ke {zips} arsip .zip.',
    doneDirect: 'Selesai! Rusty mengumpulkan {count} file langsung ke folder "{folder}".',
    extraOffBadge: 'Belum aktif',
    extraOnBadge: 'Aktif',
    fbTitle: 'Facebook Stories & Reels',
    fbNeedEnable: 'Izin Facebook bersifat opsional dan belum diaktifkan. Klik tombol di bawah untuk langsung mengaktifkan dock Rusty · FB Story & FB Reels di tab ini (termasuk web.facebook.com).',
    fbEnableBtn: 'Aktifkan di Facebook',
    fbActiveMedia: '✓ Rusty aktif di halaman Story/Reel ini. Gunakan dock mengambang Rusty · FB Story / FB Reels untuk 1-klik Stash.',
    fbActiveBrowse: '✓ Rusty aktif di Facebook. Buka Story (/stories/...) atau Reel (/reel/...) mana saja agar dock Stash muncul.',
    fbRefreshBtn: 'Segarkan Dock',
    waTitle: 'WhatsApp Web Status',
    waNeedEnable: 'Izin WhatsApp Web bersifat opsional (khusus situs web.whatsapp.com) dan belum diaktifkan. Klik tombol di bawah untuk memberi izin & mengaktifkan dock Rusty · WA Status.',
    waEnableBtn: 'Aktifkan di WhatsApp Web',
    waActive: '✓ Izin WhatsApp Web aktif. Buka Status foto/video agar dock Rusty · WA Status muncul, atau klik tombol di bawah untuk memunculkan dock langsung.',
    waShowDockBtn: 'Tampilkan / Segarkan Dock',
    waDockShown: '✓ Dock Rusty · WA Status aktif di tab ini.',
    waDockNeedReload: 'Izin aktif, tetapi tab WhatsApp belum terhubung — muat ulang tab web.whatsapp.com (F5) lalu coba lagi.',
    thTitle: 'Threads Stash (threads.com / threads.net)',
    thNeedEnable: 'Izin Threads bersifat opsional dan belum aktif. Klik tombol di bawah untuk mengaktifkan tombol Stash pada postingan foto/video Threads.',
    thEnableBtn: 'Aktifkan di Threads',
    thActive: '✓ Rusty aktif di Threads. Klik tombol Stash di bawah postingan foto/video atau buka dock Rusty · Threads.',
    thRefreshBtn: 'Segarkan Tombol & Dock',
    xTitle: 'Twitter / X Stash (x.com / twitter.com)',
    xNeedEnable: 'Izin Twitter/X bersifat opsional dan belum aktif. Klik tombol di bawah untuk mengaktifkan tombol Stash foto asli, video & GIF di X.',
    xEnableBtn: 'Aktifkan di Twitter / X',
    xActive: '✓ Rusty aktif di Twitter/X. Klik tombol Stash di bilah bawah tweet media atau buka dock Rusty · X. (Muat ulang tab bila video belum terindeks).',
    xRefreshBtn: 'Segarkan Tombol & Dock',
    ttTitle: 'TikTok Posts & Stories (tiktok.com)',
    ttNeedEnable: 'Izin TikTok bersifat opsional dan belum aktif. Klik tombol di bawah untuk mengaktifkan tombol Stash video tanpa watermark, slide foto (foto saja) & Story web TikTok.',
    ttEnableBtn: 'Aktifkan di TikTok',
    ttActive: '✓ Rusty aktif di TikTok. Klik tombol Stash pada postingan/Story atau buka dock Rusty · TikTok.',
    ttRefreshBtn: 'Segarkan Tombol & Dock',
    extraEnabling: 'Mengaktifkan izin...',
    extraDenied: 'Izin ditolak browser — fitur tetap nonaktif.',
    extraRefreshed: '✓ Dock disegarkan pada tab aktif.',
  },
  en: {
    brandHint: 'Stash = single save · Hoard = bulk archive · Forage = sift one by one',
    scanner: 'Duplicates',
    scannerTitle: 'Open Duplicate Scanner page',
    options: 'Settings',
    optionsTitle: 'Open extension settings',
    theme: 'Theme',
    themeAria: 'Toggle theme',
    scan: 'Scan This Page',
    autoScroll: 'Auto-Scroll Profile',
    limitLabel: 'Hoard limit',
    limitTitle: '0 = hoard all',
    unsaveLabel: 'Auto-unsave after hoard',
    skipVideoLabel: 'Skip video-only',
    skipVideoTitle: 'Skip video-only posts/Reels — mixed photo + video carousels are still downloaded',
    allSkippedVideoOnly: 'All {skipped} selected posts are video-only — skipped.',
    skippedVideoSuffix: ' ({skipped} video-only skipped)',
    selectAll: 'Select All',
    stop: 'Stop',
    downloadCount: 'Hoard ({count})',
    idleStatus: 'Open a post, story, highlight, reel, profile, or Saved Posts (/saved/all-posts/), then click Scan to hoard.',
    openIgFirst: 'Please open an instagram.com tab first.',
    scanning: 'Rusty is scanning original-quality media using your active session...',
    reloadTab: 'Reload your Instagram tab and try scanning again.',
    foundItems: 'Found {count} files from @{username} — ready to hoard.',
    startAutoScroll: 'Rusty is starting rate-limit-safe profile / Reels auto-scroll...',
    autoScrollFailed: 'Profile scan failed. Make sure you are on an Instagram profile page.',
    autoScrollDone: 'Done! {count} files ready to hoard from @{username}.',
    progressSaved: 'Scanning Saved: {posts}{limit} posts ({media} files)...',
    progressScroll: 'Auto-scrolling profile... {links} links collected.',
    progressResolve: 'Resolving original URLs ({processed}/{total}) — {media} media found...',
    progressUnsave: 'Auto-unsaving ({processed}/{total}) — {unsaved} done...',
    downloadingVerify: 'Rusty is hoarding {count} files & verifying completion before unsave...',
    downloadingBatch: 'Rusty is hoarding {count} files with safe pacing to RustySquirrel...',
    zipPacking: 'Rusty is bundling {count} files into 1 .zip archive...',
    directWriting: 'Rusty is hoarding {count} files directly to your chosen folder...',
    downloadFailed: 'Hoard failed: {error}',
    unknownError: 'unknown error',
    unsavingPosts: '{count} files hoarded. Unsaving {total} posts...',
    doneWithUnsave: 'Done! Rusty hoarded {count} files & unsaved {unsaved}/{total} posts.',
    unsaveFailed: '{count} files hoarded, but auto-unsave failed. Keep the Instagram tab open.',
    doneSimple: 'Done! Rusty hoarded {count} files to your RustySquirrel folder.',
    doneZip: 'Done! Rusty bundled {count} files into {zips} .zip archive(s).',
    doneDirect: 'Done! Rusty hoarded {count} files directly into "{folder}".',
    extraOffBadge: 'Off',
    extraOnBadge: 'Active',
    fbTitle: 'Facebook Stories & Reels',
    fbNeedEnable: 'Facebook support is opt-in and not enabled yet. Click below to enable the Rusty · FB Story & FB Reels dock right on this tab (including web.facebook.com).',
    fbEnableBtn: 'Enable on Facebook',
    fbActiveMedia: '✓ Rusty is active on this Story/Reel. Use the floating Rusty · FB Story / FB Reels dock on the page for 1-click Stash.',
    fbActiveBrowse: '✓ Rusty is active on Facebook. Open any Story (/stories/...) or Reel (/reel/...) to show the floating Stash dock.',
    fbRefreshBtn: 'Refresh Dock',
    waTitle: 'WhatsApp Web Status',
    waNeedEnable: 'WhatsApp Web requires an optional site permission (web.whatsapp.com) and is off by default. Click below to grant it and enable the Rusty · WA Status dock.',
    waEnableBtn: 'Enable on WhatsApp Web',
    waActive: '✓ WhatsApp Web permission is active. Open any photo/video Status to show the dock, or click below to display it immediately.',
    waShowDockBtn: 'Show / Refresh Dock',
    waDockShown: '✓ Rusty · WA Status dock is now visible on this tab.',
    waDockNeedReload: 'Permission is active, but the WhatsApp tab is not connected yet — reload web.whatsapp.com (F5) and try again.',
    thTitle: 'Threads Stash (threads.com / threads.net)',
    thNeedEnable: 'Threads support is opt-in and not enabled yet. Click below to enable inline Stash buttons on Threads photo/video posts.',
    thEnableBtn: 'Enable on Threads',
    thActive: '✓ Rusty is active on Threads. Click the Stash button under any photo/video post or expand the Rusty · Threads dock.',
    thRefreshBtn: 'Refresh Buttons & Dock',
    xTitle: 'Twitter / X Stash (x.com / twitter.com)',
    xNeedEnable: 'Twitter/X support is opt-in and not enabled yet. Click below to enable inline Stash buttons for orig photos, videos & GIFs on X.',
    xEnableBtn: 'Enable on Twitter / X',
    xActive: '✓ Rusty is active on Twitter/X. Click the Stash button on any media tweet or expand the Rusty · X dock. (Reload tab once if a video was loaded earlier).',
    xRefreshBtn: 'Refresh Buttons & Dock',
    ttTitle: 'TikTok Posts & Stories (tiktok.com)',
    ttNeedEnable: 'TikTok support is opt-in and not enabled yet. Click below to enable Stash for no-watermark videos, photo slides (photos only) & web Stories.',
    ttEnableBtn: 'Enable on TikTok',
    ttActive: '✓ Rusty is active on TikTok. Click inline Stash on any post/Story or expand the Rusty · TikTok dock.',
    ttRefreshBtn: 'Refresh Buttons & Dock',
    extraEnabling: 'Requesting permission...',
    extraDenied: 'Permission declined — feature remains off.',
    extraRefreshed: '✓ Dock refreshed on this tab.',
  },
};

let activeLang = '${lang}';
let activeDownloadMode = '${settings.downloadMode || 'browser'}';
let hasCustomStatus = false;
let isOnSavedPage = false;
let configuredDefaultAutoUnsave = true;

function isVideoOnlyPostGroup(items) {
  if (!Array.isArray(items) || items.length === 0) return false;
  return items.every((item) => String(item?.format || '').toLowerCase() === 'video');
}

function isSavedPageUrl(url) {
  if (!url) return false;
  return /instagram\\.com\\/[^/?#]+\\/saved(?:\\/|$)/i.test(String(url));
}

function detectExtraPlatformTab(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ''));
    const host = parsed.hostname.toLowerCase();
    if (host === 'web.whatsapp.com') return { platform: 'whatsapp', onMediaRoute: false };
    if (host === 'facebook.com' || host.endsWith('.facebook.com')) {
      const p = parsed.pathname.toLowerCase();
      const onMediaRoute = /^\\/(?:stories(?:\\.php)?\\b|reel\\/|reels(?:\\/|$)|share\\/r\\/|watch\\/reels)/.test(p);
      return { platform: 'facebook', onMediaRoute };
    }
    if (
      host === 'threads.com' ||
      host.endsWith('.threads.com') ||
      host === 'threads.net' ||
      host.endsWith('.threads.net')
    ) {
      return { platform: 'threads', onMediaRoute: false };
    }
    if (
      host === 'x.com' ||
      host.endsWith('.x.com') ||
      host === 'twitter.com' ||
      host.endsWith('.twitter.com')
    ) {
      return { platform: 'x', onMediaRoute: false };
    }
    if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
      return { platform: 'tiktok', onMediaRoute: false };
    }
  } catch {
    // Ignore non-URL tabs
  }
  return null;
}

function getExtraPlatformOrigins(platform) {
  if (platform === 'facebook') return FB_HOST_ORIGINS;
  if (platform === 'threads') return THREADS_HOST_ORIGINS;
  if (platform === 'x') return X_HOST_ORIGINS;
  if (platform === 'tiktok') return TIKTOK_HOST_ORIGINS;
  return WA_HOST_ORIGINS;
}

async function syncPopupPageContext() {
  let activeTab = null;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTab = tab || null;
    isOnSavedPage = Boolean(tab?.url && isSavedPageUrl(tab.url));
  } catch {
    isOnSavedPage = false;
  }
  if (unsaveWrap) {
    unsaveWrap.classList.toggle('hidden', !isOnSavedPage);
  }
  if (unsaveToggle) {
    unsaveToggle.checked = isOnSavedPage ? configuredDefaultAutoUnsave : false;
  }

  const extra = detectExtraPlatformTab(activeTab?.url);
  activeExtraPlatform = extra?.platform || null;
  if (!extraPlatformCard || !extra) {
    extraPlatformCard?.classList.add('hidden');
    return;
  }

  const origins = getExtraPlatformOrigins(extra.platform);
  let granted = false;
  try {
    granted = Boolean(await chrome.permissions?.contains?.({ origins }));
  } catch {
    granted = false;
  }

  extraPlatformCard.classList.remove('hidden');
  extraPlatformCard.classList.toggle('active', granted);
  if (extraPlatformTitle) {
    extraPlatformTitle.textContent =
      extra.platform === 'facebook'
        ? t('fbTitle')
        : extra.platform === 'threads'
          ? t('thTitle')
          : extra.platform === 'x'
            ? t('xTitle')
            : extra.platform === 'tiktok'
              ? t('ttTitle')
              : t('waTitle');
  }
  if (extraPlatformBadge) {
    extraPlatformBadge.textContent = granted ? t('extraOnBadge') : t('extraOffBadge');
  }
  if (extraPlatformDesc) {
    if (extra.platform === 'facebook') {
      extraPlatformDesc.textContent = !granted
        ? t('fbNeedEnable')
        : extra.onMediaRoute
          ? t('fbActiveMedia')
          : t('fbActiveBrowse');
    } else if (extra.platform === 'threads') {
      extraPlatformDesc.textContent = !granted ? t('thNeedEnable') : t('thActive');
    } else if (extra.platform === 'x') {
      extraPlatformDesc.textContent = !granted ? t('xNeedEnable') : t('xActive');
    } else if (extra.platform === 'tiktok') {
      extraPlatformDesc.textContent = !granted ? t('ttNeedEnable') : t('ttActive');
    } else {
      extraPlatformDesc.textContent = !granted ? t('waNeedEnable') : t('waActive');
    }
  }
  if (extraPlatformActionBtn) {
    extraPlatformActionBtn.disabled = false;
    extraPlatformActionBtn.dataset.mode = granted ? 'refresh' : 'enable';
    extraPlatformActionBtn.textContent = granted
      ? extra.platform === 'whatsapp'
        ? t('waShowDockBtn')
        : extra.platform === 'threads'
          ? t('thRefreshBtn')
          : extra.platform === 'x'
            ? t('xRefreshBtn')
            : extra.platform === 'tiktok'
              ? t('ttRefreshBtn')
              : t('fbRefreshBtn')
      : extra.platform === 'facebook'
        ? t('fbEnableBtn')
        : extra.platform === 'threads'
          ? t('thEnableBtn')
          : extra.platform === 'x'
            ? t('xEnableBtn')
            : extra.platform === 'tiktok'
              ? t('ttEnableBtn')
              : t('waEnableBtn');
  }
}

extraPlatformActionBtn?.addEventListener('click', async () => {
  if (!activeExtraPlatform || extraPlatformActionBtn.disabled) return;
  const platform = activeExtraPlatform;
  const origins = getExtraPlatformOrigins(platform);
  const mode = extraPlatformActionBtn.dataset.mode || 'enable';
  extraPlatformActionBtn.disabled = true;
  try {
    if (mode === 'enable') {
      extraPlatformActionBtn.textContent = t('extraEnabling');
      const granted = await chrome.permissions.request({ origins });
      if (!granted) {
        setStatus(t('extraDenied'));
        await syncPopupPageContext();
        return;
      }
    }
    await chrome.runtime.sendMessage({
      type: 'RUSTY_SQUIRREL_SYNC_EXTRA_PLATFORMS',
      injectExistingTabs: true,
      platform,
    });
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    let pingRes = null;
    if (tab?.id) {
      try {
        pingRes = await chrome.tabs.sendMessage(tab.id, {
          type: 'RUSTY_SQUIRREL_PING_DOCK',
          forceShow: platform === 'whatsapp',
        });
      } catch {
        pingRes = null;
      }
    }
    if (platform === 'whatsapp') {
      setStatus(pingRes?.dockVisible ? t('waDockShown') : t('waDockNeedReload'));
    } else {
      setStatus(t('extraRefreshed'));
    }
  } catch (err) {
    setStatus(err?.message || t('extraDenied'));
  } finally {
    await syncPopupPageContext();
  }
});

function t(key, vars = {}) {
  const dict = POPUP_I18N[activeLang] || POPUP_I18N.id;
  let str = dict[key] || POPUP_I18N.id[key] || key;
  for (const [k, v] of Object.entries(vars)) {
    str = str.replace(new RegExp(\`\\\\{\${k}\\\\}\`, 'g'), String(v));
  }
  return str;
}

function applyPopupLanguage(lang) {
  activeLang = lang === 'en' ? 'en' : 'id';
  document.documentElement.lang = activeLang;
  if (brandHint) brandHint.textContent = t('brandHint');
  if (scannerLabel) scannerLabel.textContent = t('scanner');
  if (openScannerBtn) {
    openScannerBtn.title = t('scannerTitle');
    openScannerBtn.setAttribute('aria-label', t('scanner'));
  }
  if (optionsLabel) optionsLabel.textContent = t('options');
  if (openOptionsBtn) {
    openOptionsBtn.title = t('optionsTitle');
    openOptionsBtn.setAttribute('aria-label', t('options'));
  }
  if (themeToggle) {
    themeToggle.textContent = t('theme');
    themeToggle.setAttribute('aria-label', t('themeAria'));
  }
  if (scanBtn) scanBtn.textContent = t('scan');
  if (autoScrollBtn) autoScrollBtn.textContent = t('autoScroll');
  if (limitLabelText) limitLabelText.textContent = t('limitLabel');
  if (limitInput) limitInput.title = t('limitTitle');
  if (unsaveLabelText) unsaveLabelText.textContent = t('unsaveLabel');
  if (skipVideoLabelText) skipVideoLabelText.textContent = t('skipVideoLabel');
  if (skipVideoWrap) skipVideoWrap.title = t('skipVideoTitle');
  if (selectAllBtn) selectAllBtn.textContent = t('selectAll');
  if (stopScrollBtn) stopScrollBtn.textContent = t('stop');
  if (!hasCustomStatus && statusText) {
    statusText.textContent = t('idleStatus');
  }
  updateDownloadButton();
}

async function hydratePopupDefaults() {
  try {
    const stored = await chrome.storage.local.get('rustySquirrelConfig');
    const cfg = stored?.rustySquirrelConfig;
    if (!cfg) {
      applyPopupLanguage(activeLang);
      await syncPopupPageContext();
      return;
    }
    if (typeof cfg.defaultDarkMode === 'boolean') {
      document.documentElement.classList.toggle('dark', cfg.defaultDarkMode);
    }
    if (limitInput && typeof cfg.defaultSavedLimit === 'number' && cfg.defaultSavedLimit >= 0) {
      limitInput.value = String(cfg.defaultSavedLimit);
    }
    if (typeof cfg.defaultAutoUnsave === 'boolean') {
      configuredDefaultAutoUnsave = cfg.defaultAutoUnsave;
    }
    if (skipVideoToggle && typeof cfg.skipVideoOnlyPosts === 'boolean') {
      skipVideoToggle.checked = cfg.skipVideoOnlyPosts;
    }
    if (cfg.downloadMode === 'direct_folder' || cfg.downloadMode === 'zip_bundle' || cfg.downloadMode === 'browser') {
      activeDownloadMode = cfg.downloadMode;
    }
    applyPopupLanguage(cfg.language || activeLang);
  } catch {
    applyPopupLanguage(activeLang);
  }
  await syncPopupPageContext();
}

hydratePopupDefaults();

chrome.storage?.onChanged?.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes.rustySquirrelConfig?.newValue) return;
  const cfg = changes.rustySquirrelConfig.newValue;
  if (cfg.downloadMode === 'direct_folder' || cfg.downloadMode === 'zip_bundle' || cfg.downloadMode === 'browser') {
    activeDownloadMode = cfg.downloadMode;
  }
  if (skipVideoToggle && typeof cfg.skipVideoOnlyPosts === 'boolean') {
    skipVideoToggle.checked = cfg.skipVideoOnlyPosts;
  }
  if (cfg.language) applyPopupLanguage(cfg.language);
});

openScannerBtn?.addEventListener('click', async () => {
  const scannerUrl = chrome.runtime.getURL('scanner.html');
  try {
    const existing = await chrome.tabs.query({ url: scannerUrl });
    if (Array.isArray(existing) && existing[0]?.id) {
      await chrome.tabs.update(existing[0].id, { active: true });
      if (existing[0].windowId) {
        await chrome.windows?.update?.(existing[0].windowId, { focused: true }).catch?.(() => {});
      }
      return;
    }
  } catch {
    // Fallback to creating a new tab
  }
  chrome.tabs.create({ url: scannerUrl });
});

openOptionsBtn?.addEventListener('click', () => {
  if (chrome.runtime.openOptionsPage) {
    chrome.runtime.openOptionsPage();
  } else {
    chrome.tabs.create({ url: chrome.runtime.getURL('options.html') });
  }
});

let scannedItems = [];
const selectedIds = new Set();

function setStatus(message) {
  hasCustomStatus = true;
  statusText.textContent = message;
}

function getMaxPostsOption() {
  const val = parseInt(limitInput?.value || '0', 10);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function renderGrid() {
  mediaGrid.innerHTML = '';
  for (const item of scannedItems) {
    const card = document.createElement('label');
    card.className = 'card';
    card.innerHTML = \`
      <img src="\${item.thumbnailUrl || item.url}" alt="Preview \${item.shortcode}" />
      <div class="card-meta">
        <span><input type="checkbox" \${selectedIds.has(item.id) ? 'checked' : ''} data-id="\${item.id}" /> \${item.width}x\${item.height}</span>
        <span>\${item.format === 'video' ? 'MP4' : 'JPG'}</span>
      </div>
    \`;
    const checkbox = card.querySelector('input');
    checkbox.addEventListener('change', (e) => {
      if (e.target.checked) selectedIds.add(item.id);
      else selectedIds.delete(item.id);
      updateDownloadButton();
    });
    mediaGrid.appendChild(card);
  }
  updateDownloadButton();
}

function updateDownloadButton() {
  downloadBtn.textContent = t('downloadCount', { count: selectedIds.size });
  downloadBtn.disabled = selectedIds.size === 0;
}

async function getActiveInstagramTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.includes('instagram.com')) {
    setStatus(t('openIgFirst'));
    return null;
  }
  return tab;
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'RUSTY_SQUIRREL_FILE_PROGRESS' && msg.source === 'popup') {
    const total = Math.max(1, Math.floor(msg.totalFiles || 1));
    const idx = Math.min(total, Math.max(1, Math.floor(msg.fileIndex || 1)));
    const done = Math.min(
      total,
      Math.max(
        0,
        Math.floor(
          typeof msg.processedCount === 'number'
            ? msg.processedCount
            : msg.phase === 'complete' || msg.phase === 'error'
              ? idx
              : idx - 1
        )
      )
    );
    if (msg.phase === 'zip_pack') {
      setStatus(activeLang === 'en' ? \`Packing .zip (\${total} files)...\` : \`Mengemas .zip (\${total} file)...\`);
    } else {
      setStatus(
        activeLang === 'en'
          ? \`Hoarding \${done}/\${total} files (file #\${idx})...\`
          : \`Mengumpulkan \${done}/\${total} file (berkas #\${idx})...\`
      );
    }
    return;
  }
  if (msg?.type !== 'RUSTY_SQUIRREL_SCAN_PROGRESS') return;
  if (msg.phase === 'saved') {
    const targetLabel = msg.limit ? \`/\${msg.limit}\` : '';
    setStatus(t('progressSaved', { posts: msg.postsFound, limit: targetLabel, media: msg.mediaFound }));
  } else if (msg.phase === 'scroll') {
    setStatus(t('progressScroll', { links: msg.collectedLinks }));
  } else if (msg.phase === 'resolve') {
    setStatus(t('progressResolve', { processed: msg.processed, total: msg.total, media: msg.mediaFound }));
  } else if (msg.phase === 'unsave') {
    setStatus(t('progressUnsave', { processed: msg.processed, total: msg.total, unsaved: msg.unsavedCount }));
  }
});

scanBtn.addEventListener('click', async () => {
  const tab = await getActiveInstagramTab();
  if (!tab) return;
  const maxPosts = getMaxPostsOption();
  stopScrollBtn.classList.remove('hidden');
  setStatus(t('scanning'));
  chrome.tabs.sendMessage(
    tab.id,
    { type: 'RUSTY_SQUIRREL_SCAN_PAGE', options: { maxPosts } },
    (res) => {
      stopScrollBtn.classList.add('hidden');
      if (!res?.ok) {
        setStatus(t('reloadTab'));
        return;
      }
      scannedItems = res.data.items || [];
      selectedIds.clear();
      scannedItems.forEach((item) => selectedIds.add(item.id));
      setStatus(t('foundItems', { count: scannedItems.length, username: res.data.username }));
      renderGrid();
    }
  );
});

autoScrollBtn.addEventListener('click', async () => {
  const tab = await getActiveInstagramTab();
  if (!tab) return;
  const maxPosts = getMaxPostsOption();
  stopScrollBtn.classList.remove('hidden');
  setStatus(t('startAutoScroll'));
  chrome.tabs.sendMessage(
    tab.id,
    { type: 'RUSTY_SQUIRREL_AUTO_SCROLL_COLLECT', options: { maxPosts } },
    (res) => {
      stopScrollBtn.classList.add('hidden');
      if (!res?.ok) {
        setStatus(t('autoScrollFailed'));
        return;
      }
      scannedItems = res.data.items || [];
      selectedIds.clear();
      scannedItems.forEach((item) => selectedIds.add(item.id));
      setStatus(t('autoScrollDone', { count: scannedItems.length, username: res.data.username }));
      renderGrid();
    }
  );
});

stopScrollBtn.addEventListener('click', async () => {
  const tab = await getActiveInstagramTab();
  if (tab) chrome.tabs.sendMessage(tab.id, { type: 'RUSTY_SQUIRREL_STOP_SCROLL' });
  stopScrollBtn.classList.add('hidden');
});

selectAllBtn.addEventListener('click', () => {
  scannedItems.forEach((item) => selectedIds.add(item.id));
  renderGrid();
});

downloadBtn.addEventListener('click', async () => {
  const rawChosen = scannedItems.filter((item) => selectedIds.has(item.id));
  const shouldUnsave = isOnSavedPage && Boolean(unsaveToggle?.checked);
  const skipVideoOnly = Boolean(skipVideoToggle?.checked);
  downloadBtn.disabled = true;

  // Map every scanned parent post's full slide list so mixed photo+video carousels
  // are accurately preserved even if individual slides were toggled in the grid.
  const fullSlidesByParent = new Map();
  for (const item of scannedItems) {
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    if (!pid) continue;
    if (!fullSlidesByParent.has(pid)) fullSlidesByParent.set(pid, []);
    fullSlidesByParent.get(pid).push(item);
  }

  // Build rich parent-post metadata so Layer 3 native fallback also has shortcode & fullMediaId
  const allParentMetaMap = new Map();
  for (const item of rawChosen) {
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    if (!pid) continue;
    if (!allParentMetaMap.has(pid)) {
      allParentMetaMap.set(pid, {
        parentMediaId: pid,
        fullMediaId: String(item.fullMediaId || pid),
        shortcode: String(item.shortcode || ''),
        items: [],
      });
    }
    allParentMetaMap.get(pid).items.push(item);
  }

  const parentMetaMap = new Map();
  const chosen = [];
  let skippedVideoPosts = 0;

  for (const [pid, grp] of allParentMetaMap.entries()) {
    const postSlides = fullSlidesByParent.get(pid) || grp.items;
    if (skipVideoOnly && isVideoOnlyPostGroup(postSlides)) {
      skippedVideoPosts++;
      continue;
    }
    parentMetaMap.set(pid, grp);
    chosen.push(...grp.items);
  }

  const skippedSuffix =
    skippedVideoPosts > 0 ? t('skippedVideoSuffix', { skipped: skippedVideoPosts }) : '';

  if (chosen.length === 0) {
    if (skippedVideoPosts > 0) {
      setStatus(t('allSkippedVideoOnly', { skipped: skippedVideoPosts }));
    }
    updateDownloadButton();
    return;
  }

  async function runUnsaveForParents(tab, parentIds) {
    if (!tab || !parentIds || parentIds.length === 0) return 0;
    let unsavedCount = 0;
    for (const pid of parentIds) {
      const grp = parentMetaMap.get(String(pid));
      if (!grp) continue;
      const unsaveRes = await new Promise((resolve) => {
        chrome.tabs.sendMessage(
          tab.id,
          {
            type: 'RUSTY_SQUIRREL_UNSAVE_MEDIA',
            targets: [
              {
                parentMediaId: grp.parentMediaId,
                fullMediaId: grp.fullMediaId,
                shortcode: grp.shortcode,
              },
            ],
          },
          (resp) => {
            if (chrome.runtime.lastError) resolve({ ok: false });
            else resolve(resp);
          }
        );
      });
      if (unsaveRes?.ok) {
        const addedUnsaved = unsaveRes.data?.unsavedCount || 0;
        unsavedCount += addedUnsaved;
        if (addedUnsaved > 0) {
          chrome.runtime.sendMessage({
            type: 'RUSTY_SQUIRREL_RECORD_UNSAVE',
            parentMediaId: grp.parentMediaId,
            shortcode: grp.shortcode,
          });
        }
        if (unsaveRes.data?.rateLimited) break;
      }
    }
    return unsavedCount;
  }

  // Optional Mode 2 (direct_folder): prefer Settings-configured extension folder, else active Instagram tab handle
  if (activeDownloadMode === 'direct_folder') {
    const tab = await getActiveInstagramTab();
    setStatus(t('directWriting', { count: chosen.length }));
    let directRes = await new Promise((resolve) => {
      chrome.runtime.sendMessage(
        {
          type: 'RUSTY_SQUIRREL_WRITE_EXT_DIRECT_BATCH',
          items: chosen,
          options: { source: 'popup' },
        },
        (resp) => {
          if (chrome.runtime.lastError) resolve({ ok: false, needsPermission: true });
          else resolve(resp);
        }
      );
    });
    if ((!directRes?.ok || directRes?.needsPermission) && tab) {
      directRes = await new Promise((resolve) => {
        chrome.tabs.sendMessage(
          tab.id,
          {
            type: 'RUSTY_SQUIRREL_DIRECT_WRITE_IF_GRANTED',
            items: chosen,
            source: 'popup',
          },
          (resp) => {
            if (chrome.runtime.lastError) resolve({ ok: false, needsGesture: true });
            else resolve(resp);
          }
        );
      });
    }
    if (directRes?.ok && !directRes.needsGesture && !directRes.needsPermission) {
      const downloadedCount = directRes.succeededCount ?? 0;
      if (shouldUnsave && tab && (directRes.completedParentIds || []).length > 0) {
        setStatus(t('unsavingPosts', { count: downloadedCount, total: directRes.completedParentIds.length }));
        const unsavedCount = await runUnsaveForParents(tab, directRes.completedParentIds);
        setStatus(
          t('doneWithUnsave', {
            count: downloadedCount,
            unsaved: unsavedCount,
            total: directRes.completedParentIds.length,
          }) + skippedSuffix
        );
      } else {
        setStatus(
          t('doneDirect', {
            count: downloadedCount,
            folder: directRes.folderName || 'RustySquirrel',
          }) + skippedSuffix
        );
      }
      updateDownloadButton();
      return;
    }
  }

  // Optional Mode 3 (zip_bundle): combine multi-file selections into 1 .zip archive so Save As opens at most once
  if (activeDownloadMode === 'zip_bundle' && (chosen.length > 1 || shouldUnsave)) {
    const tab = shouldUnsave ? await getActiveInstagramTab() : null;
    setStatus(t('zipPacking', { count: chosen.length }));
    const zipRes = await new Promise((resolve) => {
      chrome.runtime.sendMessage(
        {
          type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
          items: chosen,
          options: {
            verifyCompletion: shouldUnsave,
            source: 'popup',
            downloadMode: 'zip_bundle',
            forceZip: true,
          },
        },
        (resp) => {
          if (chrome.runtime.lastError) resolve({ ok: false, error: chrome.runtime.lastError.message });
          else resolve(resp);
        }
      );
    });
    if (!zipRes?.ok) {
      setStatus(t('downloadFailed', { error: zipRes?.error || t('unknownError') }));
      updateDownloadButton();
      return;
    }
    const downloadedCount = zipRes.succeededCount ?? 0;
    if (shouldUnsave && tab && (zipRes.completedParentIds || []).length > 0) {
      setStatus(t('unsavingPosts', { count: downloadedCount, total: zipRes.completedParentIds.length }));
      const unsavedCount = await runUnsaveForParents(tab, zipRes.completedParentIds);
      setStatus(
        t('doneWithUnsave', {
          count: downloadedCount,
          unsaved: unsavedCount,
          total: zipRes.completedParentIds.length,
        }) + skippedSuffix
      );
    } else {
      setStatus(t('doneZip', { count: downloadedCount, zips: zipRes.zipCount || 1 }) + skippedSuffix);
    }
    updateDownloadButton();
    return;
  }

  setStatus(
    shouldUnsave
      ? t('downloadingVerify', { count: chosen.length })
      : t('downloadingBatch', { count: chosen.length })
  );

  if (shouldUnsave && parentMetaMap.size > 0) {
    const tab = await getActiveInstagramTab();
    const groups = Array.from(parentMetaMap.values());
    let downloadedCount = 0;
    let unsavedCount = 0;
    let eligibleCount = 0;

    for (let i = 0; i < groups.length; i++) {
      const grp = groups[i];
      const dlRes = await new Promise((resolve) => {
        chrome.runtime.sendMessage(
          {
            type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
            items: grp.items,
            options: { verifyCompletion: true, source: 'popup', downloadMode: 'browser' },
          },
          (resp) => {
            if (chrome.runtime.lastError) resolve({ ok: false, error: chrome.runtime.lastError.message });
            else resolve(resp);
          }
        );
      });

      if (dlRes?.ok) {
        downloadedCount += dlRes.succeededCount ?? 0;
        if ((dlRes.completedParentIds || []).includes(grp.parentMediaId) && tab) {
          eligibleCount++;
          setStatus(t('unsavingPosts', { count: downloadedCount, total: groups.length }));
          const addedUnsaved = await runUnsaveForParents(tab, [grp.parentMediaId]);
          unsavedCount += addedUnsaved;
        }
      }
    }

    setStatus(
      t('doneWithUnsave', {
        count: downloadedCount,
        unsaved: unsavedCount,
        total: eligibleCount || groups.length,
      }) + skippedSuffix
    );
    updateDownloadButton();
    return;
  }

  chrome.runtime.sendMessage(
    {
      type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
      items: chosen,
      options: { verifyCompletion: false, source: 'popup', downloadMode: 'browser' },
    },
    (res) => {
      if (!res?.ok) {
        setStatus(t('downloadFailed', { error: res?.error || t('unknownError') }));
        updateDownloadButton();
        return;
      }

      const downloadedCount = res.succeededCount ?? (res.results || []).length;
      setStatus(t('doneSimple', { count: downloadedCount }) + skippedSuffix);
      updateDownloadButton();
    }
  );
});

themeToggle.addEventListener('click', async () => {
  const isDark = document.documentElement.classList.toggle('dark');
  try {
    const stored = await chrome.storage.local.get('rustySquirrelConfig');
    const prev = stored?.rustySquirrelConfig || {};
    await chrome.storage.local.set({
      rustySquirrelConfig: { ...prev, defaultDarkMode: isDark },
    });
  } catch {
    // Ignore storage failures
  }
});
`;


  return { popupHtml, popupCss, popupJs };
}
