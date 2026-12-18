export interface DuplicateScannerPageBundle {
  scannerHtml: string;
  scannerCss: string;
  scannerJs: string;
}

export function generateDuplicateScannerPage(opts: {
  lang: 'id' | 'en';
  defaultDarkMode: boolean;
  extensionVersion: string;
}): DuplicateScannerPageBundle {
  const { lang, defaultDarkMode, extensionVersion } = opts;
  const isEn = lang === 'en';

  const scannerHtml = `<!doctype html>
<html lang="${lang}" class="${defaultDarkMode ? 'dark' : ''}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${isEn ? 'Duplicate Scanner — Rusty Squirrel' : 'Pemindai Duplikat — Rusty Squirrel'}</title>
    <link rel="stylesheet" href="scanner.css" />
  </head>
  <body>
    <header class="topbar">
      <div class="topbar-inner">
        <div class="brand-zone">
          <img src="icons/icon48.png" alt="Rusty Squirrel" class="brand-icon" width="32" height="32" />
          <div class="brand-titles">
            <span class="brand-name">Rusty Squirrel</span>
            <span class="brand-sep" aria-hidden="true">/</span>
            <h1 class="brand-page" data-i18n="pageHeading">${isEn ? 'Duplicate Scanner' : 'Pemindai Duplikat'}</h1>
          </div>
        </div>

        <nav class="nav-zone" aria-label="${isEn ? 'Workspace navigation' : 'Navigasi ruang kerja'}">
          <button id="openSettingsBtn" type="button" class="nav-link" data-i18n="navSettings">${isEn ? 'Settings' : 'Pengaturan'}</button>
          <button id="langToggleBtn" type="button" class="nav-link" aria-label="${isEn ? 'Switch language' : 'Ganti bahasa'}">${isEn ? 'EN / ID' : 'ID / EN'}</button>
          <button id="themeBtn" type="button" class="nav-link" data-i18n="navTheme">${isEn ? 'Theme' : 'Tema'}</button>
        </nav>

        <div class="cta-zone">
          <button id="dupScanBtn" type="button" class="btn-primary" data-i18n="dupScanBtn">${isEn ? 'Pick Folder & Scan' : 'Pilih Folder & Pindai'}</button>
        </div>
      </div>
    </header>

    <main class="workspace">
      <section class="control-strip" aria-label="${isEn ? 'Folder and cache controls' : 'Kontrol folder dan indeks'}">
        <div class="control-meta">
          <div id="dupSyncedFolderBar" class="meta-line hidden">
            <span id="dupSyncedFolderText"></span>
          </div>
          <div id="dupFolderLocationBar" class="meta-line meta-location hidden">
            <code id="dupFolderUrlCode" class="folder-url-code"></code>
            <button id="dupCopyFolderUrlBtn" type="button" class="btn-inline hidden">${isEn ? 'Copy URL' : 'Salin URL'}</button>
            <button id="dupRevealFolderBtn" type="button" class="btn-inline hidden">${isEn ? 'Show in File Manager' : 'Buka di File Manager'}</button>
          </div>
          <div id="dupFolderContentsBar" class="meta-line meta-muted hidden">
            <span id="dupFolderContentsText"></span>
          </div>
          <div id="dupCacheBar" class="meta-line meta-cache hidden">
            <span id="dupCacheInfoText"></span>
          </div>
          <div id="dupDefaultHint" class="meta-line meta-muted" data-i18n="dupSub">
            ${
              isEn
                ? '100% local verification: exact duplicates are checked via SHA-256 + live byte-for-byte read, and different-resolution copies via dHash + 32×32 RGB visual signatures.'
                : 'Verifikasi 100% lokal: duplikat identik dicek SHA-256 + perbandingan byte-per-byte langsung, dan beda resolusi dicek visual dHash + piksel RGB 32×32.'
            }
          </div>
        </div>
        <div class="control-actions">
          <button id="dupFullRescanBtn" type="button" class="btn-secondary hidden" data-i18n="dupFullRescanBtn">${isEn ? 'Full Rescan' : 'Pindai Penuh'}</button>
          <button id="dupScanOtherBtn" type="button" class="btn-secondary hidden" data-i18n="dupScanOtherBtn">${isEn ? 'Other Folder…' : 'Folder Lain…'}</button>
          <button id="dupClearCacheBtn" type="button" class="btn-ghost hidden" data-i18n="dupClearCacheBtn">${isEn ? 'Clear Index' : 'Hapus Indeks'}</button>
        </div>
      </section>

      <div id="dupNotice" class="alert-box hidden" role="alert"></div>

      <section id="dupProgressWrap" class="progress-panel hidden" aria-live="polite">
        <div class="progress-head">
          <span id="dupProgressText"></span>
          <span id="dupProgressPct" class="mono-num">0%</span>
        </div>
        <div class="progress-track">
          <div id="dupProgressFill" class="progress-fill"></div>
        </div>
      </section>

      <section id="dupEmptyHero" class="empty-hero">
        <div class="empty-hero-copy">
          <h2 data-i18n="emptyTitle">${isEn ? 'Ready to verify your local media archive' : 'Siap memverifikasi arsip media lokal Anda'}</h2>
          <p data-i18n="emptyDesc">
            ${
              isEn
                ? 'Scan your synced RustySquirrel folder or pick any directory. Repeat scans reuse your local fingerprint index so only new or modified files are decoded, while deletions stay synced automatically.'
                : 'Pindai folder utama RustySquirrel yang tersinkron atau pilih folder mana saja. Pemindaian ulang memanfaatkan indeks sidik lokal sehingga hanya file baru/berubah yang diproses, dan file yang dihapus langsung tersinkron.'
            }
          </p>
          <div class="empty-pillars">
            <div class="pillar">
              <strong data-i18n="pillarExactTitle">${isEn ? 'Exact Byte-for-Byte' : 'Identik Byte-per-Byte'}</strong>
              <span data-i18n="pillarExactDesc">${isEn ? 'SHA-256 pre-filter followed by live byte comparison before any deletion.' : 'Pra-filter SHA-256 diikuti pengecekan byte langsung dari disk sebelum hapus.'}</span>
            </div>
            <div class="pillar">
              <strong data-i18n="pillarVisualTitle">${isEn ? 'Different Resolution' : 'Beda Resolusi'}</strong>
              <span data-i18n="pillarVisualDesc">${isEn ? 'Perceptual dHash/aHash + 32×32 RGB check (including 3 frames for videos) listed separately.' : 'Pencocokan visual dHash/aHash + RGB 32×32 (termasuk 3 frame video) didaftarkan terpisah.'}</span>
            </div>
            <div class="pillar">
              <strong data-i18n="pillarCacheTitle">${isEn ? 'Incremental Local Index' : 'Indeks Lokal Inkremental'}</strong>
              <span data-i18n="pillarCacheDesc">${isEn ? 'Stored 100% locally in IndexedDB; skips unchanged files and loads thumbnails on demand.' : 'Tersimpan 100% lokal di IndexedDB; lewati file tak berubah dan muat thumbnail sesuai tampilan.'}</span>
            </div>
          </div>
          <div class="empty-actions">
            <button id="dupHeroScanBtn" type="button" class="btn-primary" data-i18n="dupScanBtn">${isEn ? 'Pick Folder & Scan' : 'Pilih Folder & Pindai'}</button>
            <button id="dupHeroOtherBtn" type="button" class="btn-secondary hidden" data-i18n="dupScanOtherBtn">${isEn ? 'Other Folder…' : 'Folder Lain…'}</button>
          </div>
        </div>
      </section>

      <section id="dupResultsArea" class="results-area hidden">
        <div class="kpi-strip">
          <div class="kpi-item">
            <span class="kpi-label" data-i18n="dupStatScanned">${isEn ? 'Media Scanned' : 'Media Dipindai'}</span>
            <strong id="dupStatScanned" class="kpi-value mono-num">0</strong>
          </div>
          <div class="kpi-item">
            <span class="kpi-label" data-i18n="dupStatExact">${isEn ? 'Exact Copies' : 'Duplikat Identik'}</span>
            <strong id="dupStatExact" class="kpi-value mono-num">0</strong>
          </div>
          <div class="kpi-item">
            <span class="kpi-label" data-i18n="dupStatRes">${isEn ? 'Different Res' : 'Beda Resolusi'}</span>
            <strong id="dupStatRes" class="kpi-value mono-num">0</strong>
          </div>
          <div class="kpi-item">
            <span class="kpi-label" data-i18n="dupStatSelected">${isEn ? 'Selected to Delete' : 'Dipilih Hapus'}</span>
            <strong id="dupStatSelected" class="kpi-value mono-num">0</strong>
            <span id="dupStatReclaim" class="kpi-sub mono-num">0 B</span>
          </div>
        </div>

        <div class="sticky-toolbar">
          <div class="toolbar-left">
            <div class="segmented-tabs" role="tablist">
              <button id="dupTabExact" type="button" role="tab" aria-selected="true" class="seg-tab active"></button>
              <button id="dupTabRes" type="button" role="tab" aria-selected="false" class="seg-tab"></button>
              <button id="dupTabDismissed" type="button" role="tab" aria-selected="false" class="seg-tab hidden"></button>
            </div>
            <input id="dupFilterInput" type="search" class="filter-input" placeholder="${isEn ? 'Filter by filename, account, or folder...' : 'Cari nama file, akun, atau folder...'}" />
            <select id="dupSortSelect" class="sort-select" aria-label="${isEn ? 'Sort duplicate groups' : 'Urutkan grup duplikat'}">
              <option value="savings" data-i18n="sortSavings">${isEn ? 'Largest space saved' : 'Hemat ruang terbesar'}</option>
              <option value="copies" data-i18n="sortCopies">${isEn ? 'Most copies' : 'Salinan terbanyak'}</option>
              <option value="name" data-i18n="sortName">${isEn ? 'Filename (A–Z)' : 'Nama file (A–Z)'}</option>
            </select>
          </div>
          <div class="toolbar-right">
            <button id="dupSelectAutoBtn" type="button" class="btn-secondary"></button>
            <button id="dupClearSelBtn" type="button" class="btn-ghost hidden" data-i18n="dupClearSel">${isEn ? 'Clear' : 'Batal Pilih'}</button>
            <button id="dupDeleteBtn" type="button" class="btn-danger hidden"></button>
            <button id="dupRestoreAllBtn" type="button" class="btn-secondary hidden" data-i18n="dupRestoreAllBtn">${isEn ? 'Restore All' : 'Pulihkan Semua'}</button>
          </div>
        </div>

        <div id="dupConfirmBox" class="confirm-overlay hidden" role="alertdialog" aria-modal="true" aria-labelledby="dupConfirmTitle" aria-live="assertive">
          <div class="confirm-card">
            <div class="confirm-card-head">
              <h2 id="dupConfirmTitle" data-i18n="dupConfirmTitle">${isEn ? 'Confirm Permanent Delete' : 'Konfirmasi Hapus Permanen'}</h2>
              <p id="dupConfirmText"></p>
            </div>
            <div class="confirm-actions">
              <button id="dupConfirmCancelBtn" type="button" class="btn-secondary" data-i18n="dupCancel">${isEn ? 'Cancel' : 'Batal'}</button>
              <button id="dupConfirmOkBtn" type="button" class="btn-danger" data-i18n="dupConfirmOk">${isEn ? 'Confirm Delete' : 'Ya, Hapus Permanen'}</button>
            </div>
          </div>
        </div>

        <div class="list-meta-bar">
          <div class="status-cluster">
            <span id="dupStatusMsg" class="status-msg" role="status" aria-live="polite"></span>
            <button id="dupUndoDismissBtn" type="button" class="inline-undo-btn hidden" data-i18n="dupUndoBtn">${isEn ? 'Undo' : 'Urungkan'}</button>
          </div>
          <span id="dupPageSummary" class="page-summary mono-num"></span>
        </div>

        <div id="dupList" class="dup-list"></div>

        <div id="dupLoadMoreWrap" class="load-more-bar hidden">
          <button id="dupLoadMoreBtn" type="button" class="btn-secondary"></button>
          <button id="dupShowAllBtn" type="button" class="btn-ghost"></button>
        </div>

        <div id="dupSelectionFab" class="selection-fab hidden" role="region" aria-label="${isEn ? 'Selected duplicate actions' : 'Aksi duplikat terpilih'}">
          <span id="dupSelectionFabText" class="selection-fab-text mono-num"></span>
          <div class="selection-fab-actions">
            <button id="dupFabClearBtn" type="button" class="btn-ghost btn-compact" data-i18n="dupClearSel">${isEn ? 'Clear' : 'Batal Pilih'}</button>
            <button id="dupFabDeleteBtn" type="button" class="btn-danger btn-compact"></button>
          </div>
        </div>
      </section>
    </main>

    <footer class="workspace-footer">
      <span>Rusty Squirrel v${extensionVersion}</span>
      <span aria-hidden="true">·</span>
      <span data-i18n="footerPrivacy">${isEn ? '100% local & private — zero files leave your browser' : '100% lokal & privat — tidak ada file yang keluar dari browser Anda'}</span>
    </footer>

    <div id="dupLightbox" class="lightbox hidden" role="dialog" aria-modal="true" aria-labelledby="dupLightboxTitle">
      <div class="lightbox-card">
        <div class="lightbox-head">
          <div class="lightbox-title-row">
            <strong id="dupLightboxTitle"></strong>
            <span id="dupLightboxGroupMeta" class="lightbox-group-badge mono-num hidden"></span>
            <span id="dupLightboxRoleBadge" class="lightbox-role-badge hidden"></span>
          </div>
          <div class="lightbox-sub-row">
            <span id="dupLightboxMeta" class="lightbox-meta-line mono-num"></span>
            <div class="lightbox-actions">
              <button id="dupLightboxKeepBtn" type="button" class="dup-keep-btn btn-compact hidden"></button>
              <button id="dupLightboxSelectBtn" type="button" class="lightbox-select-btn hidden"></button>
              <div id="dupLightboxNav" class="lightbox-nav hidden">
                <button id="dupLightboxPrevBtn" type="button" class="btn-secondary btn-compact" aria-label="${isEn ? 'Previous image in group' : 'Media sebelumnya di grup'}">←</button>
                <span id="dupLightboxCounter" class="lightbox-counter mono-num">1/2</span>
                <button id="dupLightboxNextBtn" type="button" class="btn-secondary btn-compact" aria-label="${isEn ? 'Next image in group' : 'Media berikutnya di grup'}">→</button>
              </div>
              <button id="dupLightboxFlagBtn" type="button" class="dup-flag-btn hidden" data-i18n="dupFlagGroupBtn">${isEn ? 'Not a duplicate' : 'Bukan duplikat'}</button>
              <button id="dupLightboxCloseBtn" type="button" class="btn-ghost btn-compact" data-i18n="lightboxClose">${isEn ? 'Close' : 'Tutup'}</button>
            </div>
          </div>
        </div>
        <div id="dupLightboxMedia" class="lightbox-media"></div>
        <div id="dupLightboxFooter" class="lightbox-footer">
          <div id="dupLightboxShortcuts" class="lightbox-shortcuts"></div>
          <span id="dupLightboxFeedback" class="lightbox-feedback" role="status" aria-live="polite"></span>
        </div>
      </div>
    </div>

    <script src="scanner.js"></script>
  </body>
</html>
`;

  const scannerCss = `:root {
  color-scheme: light;
  --bg: #f6f7f9;
  --surface: #ffffff;
  --surface-subtle: #f1f3f6;
  --border: #e2e6ec;
  --border-strong: #cbd2dc;
  --text: #0f172a;
  --muted: #526071;
  --accent: #e1306c;
  --accent-hover: #c9255c;
  --keep: #0f766e;
  --keep-bg: rgba(15, 118, 110, 0.1);
  --danger: #dc2626;
  --danger-hover: #b91c1c;
  --danger-bg: rgba(220, 38, 38, 0.09);
  --warn: #b45309;
  --warn-bg: rgba(217, 119, 6, 0.1);
  --warn-border: rgba(217, 119, 6, 0.34);
  --info: #3730a3;
}
html.dark {
  color-scheme: dark;
  --bg: #0b0d12;
  --surface: #131722;
  --surface-subtle: #191f2d;
  --border: rgba(255, 255, 255, 0.1);
  --border-strong: rgba(255, 255, 255, 0.18);
  --text: #f3f6fb;
  --muted: #98a4b7;
  --accent: #e1306c;
  --accent-hover: #f0467e;
  --keep: #34d399;
  --keep-bg: rgba(16, 185, 129, 0.14);
  --danger: #ef4444;
  --danger-hover: #dc2626;
  --danger-bg: rgba(239, 68, 68, 0.14);
  --warn: #fbbf24;
  --warn-bg: rgba(245, 158, 11, 0.12);
  --warn-border: rgba(245, 158, 11, 0.35);
  --info: #a5b4fc;
}
* { box-sizing: border-box; }
.hidden, [hidden] { display: none !important; }
body {
  margin: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  color: var(--text);
  font-family: "Plus Jakarta Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.mono-num {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-variant-numeric: tabular-nums;
}

/* Top Bar (3-zone contract) */
.topbar {
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}
.topbar-inner {
  max-width: 1180px;
  margin: 0 auto;
  padding: 14px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}
.brand-zone {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex-shrink: 0;
}
.brand-icon {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  flex-shrink: 0;
}
.brand-titles {
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}
.brand-name {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.015em;
  color: var(--text);
}
.brand-sep {
  color: var(--muted);
  font-weight: 400;
}
.brand-page {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--muted);
}
.nav-zone {
  display: flex;
  align-items: center;
  gap: 20px;
}
.nav-link {
  border: none;
  background: transparent;
  padding: 6px 2px;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
  cursor: pointer;
  white-space: nowrap;
  transition: color 150ms ease;
}
.nav-link:hover, .nav-link:focus-visible {
  color: var(--text);
  outline: none;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.cta-zone {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

/* Buttons */
button {
  font-family: inherit;
}
.btn-primary, .btn-secondary, .btn-ghost, .btn-danger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 16px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, opacity 150ms ease, transform 120ms ease;
}
.btn-primary:focus-visible,
.btn-secondary:focus-visible,
.btn-ghost:focus-visible,
.btn-danger:focus-visible,
.seg-tab:focus-visible,
.filter-input:focus-visible,
.sort-select:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
button:disabled {
  opacity: 0.52;
  cursor: not-allowed;
}
.btn-primary {
  border: 1px solid transparent;
  background: var(--accent);
  color: #ffffff;
}
.btn-primary:hover:not(:disabled) { background: var(--accent-hover); }
.btn-secondary {
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
}
.btn-secondary:hover:not(:disabled) { background: var(--surface-subtle); }
.btn-ghost {
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
}
.btn-ghost:hover:not(:disabled) {
  background: var(--surface-subtle);
  color: var(--text);
}
.btn-danger {
  border: 1px solid transparent;
  background: var(--danger);
  color: #ffffff;
}
.btn-danger:hover:not(:disabled) { background: var(--danger-hover); }

/* Main Workspace */
.workspace {
  flex: 1;
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  padding: 20px 24px 88px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.control-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 20px;
  padding: 14px 18px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
}
.control-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1 1 360px;
}
.meta-line {
  font-size: 13px;
  line-height: 1.45;
  color: var(--text);
}
.meta-line.warn {
  color: var(--warn);
}
.meta-cache {
  font-size: 12.5px;
  color: var(--info);
}
.meta-muted {
  font-size: 12.5px;
  color: var(--muted);
}
.meta-location {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.folder-url-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11.5px;
  line-height: 1.4;
  padding: 3px 8px;
  border-radius: 7px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  color: var(--text);
  word-break: break-all;
  user-select: all;
}
.btn-inline {
  padding: 3px 8px;
  font-size: 11.5px;
  font-weight: 600;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--surface-subtle);
  color: var(--text);
  cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease;
}
.btn-inline:hover {
  background: var(--border);
}
.control-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.alert-box {
  padding: 12px 16px;
  border-radius: 12px;
  border: 1px solid var(--warn-border);
  background: var(--warn-bg);
  color: var(--warn);
  font-size: 13px;
}

.progress-panel {
  padding: 14px 18px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
}
.progress-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  font-size: 13px;
  color: var(--muted);
  margin-bottom: 8px;
}
.progress-track {
  height: 7px;
  border-radius: 999px;
  background: var(--surface-subtle);
  overflow: hidden;
}
.progress-fill {
  height: 100%;
  width: 0%;
  background: var(--accent);
  transition: width 140ms ease;
}

/* Empty / Ready State */
.empty-hero {
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface);
  padding: 32px 28px;
}
.empty-hero-copy {
  max-width: 880px;
}
.empty-hero h2 {
  margin: 0 0 8px;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
  text-wrap: balance;
}
.empty-hero p {
  margin: 0 0 24px;
  font-size: 14px;
  color: var(--muted);
  max-width: 68ch;
}
.empty-pillars {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
  padding: 18px 0;
  margin-bottom: 24px;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}
.pillar {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.pillar strong {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text);
}
.pillar span {
  font-size: 12.5px;
  color: var(--muted);
  line-height: 1.5;
}
.empty-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

/* KPI Strip */
.kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  overflow: hidden;
  margin-bottom: 16px;
}
.kpi-item {
  padding: 14px 18px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  border-right: 1px solid var(--border);
}
.kpi-item:last-child { border-right: none; }
.kpi-label {
  font-size: 12px;
  color: var(--muted);
}
.kpi-value {
  font-size: 24px;
  font-weight: 700;
  line-height: 1.2;
  color: var(--text);
}
.kpi-sub {
  font-size: 12px;
  color: var(--muted);
}

/* Sticky Review & Action Toolbar */
.sticky-toolbar {
  position: sticky;
  top: 10px;
  z-index: 20;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
  margin-bottom: 12px;
}
html.dark .sticky-toolbar {
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.38);
}
.toolbar-left, .toolbar-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.toolbar-left {
  flex: 1 1 520px;
}
.segmented-tabs {
  display: inline-flex;
  gap: 3px;
  padding: 3px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--surface-subtle);
}
.seg-tab {
  border: none;
  border-radius: 7px;
  min-height: 30px;
  padding: 0 12px;
  font-size: 12.5px;
  font-weight: 600;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, color 140ms ease;
}
.seg-tab.active {
  background: var(--text);
  color: var(--bg);
}
.filter-input {
  flex: 1 1 200px;
  min-width: 170px;
  height: 36px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--surface-subtle);
  color: var(--text);
  font-size: 13px;
}
.sort-select {
  height: 36px;
  padding: 0 10px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--surface-subtle);
  color: var(--text);
  font-size: 12.5px;
  font-weight: 500;
}

.confirm-overlay {
  position: fixed;
  inset: 0;
  z-index: 75;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(5, 8, 15, 0.56);
  backdrop-filter: blur(4px);
}
.confirm-card {
  width: min(460px, 100%);
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 20px 22px;
  border-radius: 16px;
  border: 1px solid var(--warn-border);
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 22px 54px rgba(15, 23, 42, 0.28);
}
.confirm-card-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.confirm-card-head h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--warn);
}
.confirm-card-head p {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.5;
  color: var(--text);
}
.confirm-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px;
}

.selection-fab {
  position: fixed;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 45;
  display: flex;
  align-items: center;
  gap: 14px;
  max-width: calc(100vw - 24px);
  padding: 10px 12px 10px 16px;
  border-radius: 14px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  box-shadow: 0 14px 36px rgba(15, 23, 42, 0.22);
}
.selection-fab-text {
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
}
.selection-fab-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.list-meta-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin-bottom: 12px;
  min-height: 20px;
}
.status-cluster {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  min-width: 0;
}
.status-msg {
  font-size: 12.5px;
  color: var(--keep);
  font-weight: 500;
}
.inline-undo-btn {
  border: 1px solid var(--border-strong);
  border-radius: 7px;
  background: var(--surface);
  color: var(--text);
  padding: 3px 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.inline-undo-btn:hover {
  border-color: var(--warn);
  color: var(--warn);
}
.page-summary {
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
}

/* Duplicate Group List (natural full-page scroll) */
.dup-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
}
.dup-group {
  flex-shrink: 0;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  overflow: hidden;
}
.dup-group-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 11px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--surface-subtle);
  font-size: 12.5px;
  color: var(--muted);
}
.dup-group-head strong {
  color: var(--text);
  font-size: 13px;
  font-weight: 700;
}
.dup-group-head-right {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.dup-flag-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: color 140ms ease, border-color 140ms ease, background-color 140ms ease;
}
.dup-flag-btn:hover, .dup-flag-btn:focus-visible {
  color: var(--warn);
  border-color: var(--warn-border);
  background: var(--warn-bg);
  outline: none;
}
.dup-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
  transition: background-color 120ms ease;
}
.dup-row:last-child { border-bottom: none; }
.dup-row:hover { background: var(--surface-subtle); }
.dup-row.selected { background: var(--danger-bg); }
.dup-row input[type="checkbox"] {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
  cursor: pointer;
  accent-color: var(--accent);
}
.dup-thumb-btn {
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 10px;
  width: 68px;
  height: 68px;
  flex-shrink: 0;
  overflow: hidden;
  background: var(--surface-subtle);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.dup-thumb-btn:hover .dup-thumb {
  transform: scale(1.04);
}
.dup-thumb {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 150ms ease;
}
.dup-thumb-fallback {
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
  letter-spacing: 0.04em;
}
.dup-row-main {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.dup-name-line {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
}
.dup-name {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}
.dup-role {
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}
.dup-role.keep { color: var(--keep); }
.dup-role.del { color: var(--danger); }
.dup-role.dup { color: var(--muted); }
.dup-path {
  font-size: 12px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dup-meta {
  font-size: 12px;
  color: var(--muted);
}
.dup-row-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.dup-keep-btn {
  min-height: 32px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.dup-keep-btn:hover { background: var(--surface-subtle); }
.dup-split-btn {
  min-height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.dup-split-btn:hover {
  border-color: var(--warn-border);
  background: var(--warn-bg);
  color: var(--warn);
}
.dismissed-pair-files {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1px;
  background: var(--border);
}
.dismissed-pair-cell {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  background: var(--surface);
  min-width: 0;
}
@media (max-width: 720px) {
  .dismissed-pair-files {
    grid-template-columns: 1fr;
  }
}

.empty-list-msg {
  padding: 36px 20px;
  text-align: center;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  color: var(--muted);
  font-size: 13.5px;
}

.load-more-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin-top: 16px;
}

.workspace-footer {
  max-width: 1180px;
  width: 100%;
  margin: 0 auto;
  padding: 16px 24px 28px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--muted);
}

/* Lightbox Modal */
.lightbox {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(5, 8, 15, 0.78);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}
.lightbox-card {
  width: min(960px, 100%);
  height: min(86vh, 820px);
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface);
  overflow: hidden;
}
.lightbox-head {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 18px;
  border-bottom: 1px solid var(--border);
}
.lightbox-title-row {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 8px;
  min-width: 0;
  height: 24px;
}
.lightbox-title-row strong {
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
  flex: 0 1 auto;
}
.lightbox-sub-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 32px;
  min-width: 0;
}
.lightbox-meta-line {
  font-size: 12px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
  flex: 1 1 auto;
}
.lightbox-group-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--surface-subtle);
  color: var(--muted);
  white-space: nowrap;
  flex-shrink: 0;
}
.lightbox-role-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 6px;
  white-space: nowrap;
  flex-shrink: 0;
}
.lightbox-role-badge.keep {
  color: var(--keep);
  background: rgba(22, 163, 74, 0.12);
  border: 1px solid rgba(22, 163, 74, 0.3);
}
.lightbox-role-badge.del {
  color: var(--danger);
  background: var(--danger-bg);
  border: 1px solid var(--danger);
}
.lightbox-role-badge.dup {
  color: var(--muted);
  background: var(--surface-subtle);
  border: 1px solid var(--border);
}
.lightbox-actions {
  display: inline-flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-shrink: 0;
  height: 32px;
}
.lightbox-nav {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.lightbox-select-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 30px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: color 140ms ease, border-color 140ms ease, background-color 140ms ease;
}
.lightbox-select-btn:hover,
.lightbox-select-btn:focus-visible {
  border-color: var(--danger);
  color: var(--danger);
  background: var(--danger-bg);
  outline: none;
}
.lightbox-select-btn.is-selected {
  border-color: var(--danger);
  background: var(--danger-bg);
  color: var(--danger);
}
.btn-compact {
  min-height: 30px;
  padding: 0 10px;
  font-size: 12.5px;
}
.lightbox-counter {
  font-size: 12px;
  color: var(--muted);
  min-width: 38px;
  text-align: center;
}
.lightbox-media {
  flex: 1 1 auto;
  min-height: 0;
  padding: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg);
  overflow: hidden;
}
.lightbox-media img,
.lightbox-media video {
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  object-fit: contain;
  border-radius: 8px;
  display: block;
}
.lightbox-footer {
  flex-shrink: 0;
  min-height: 38px;
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
  padding: 8px 18px;
  border-top: 1px solid var(--border);
  background: var(--surface-subtle);
  font-size: 11.5px;
  color: var(--muted);
  overflow: hidden;
}
.lightbox-shortcuts {
  display: inline-flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px 12px;
  overflow: hidden;
  flex-shrink: 0;
}
.lightbox-shortcuts span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.lightbox-shortcuts kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 19px;
  padding: 0 5px;
  border-radius: 5px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1;
}
.lightbox-feedback {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--keep);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-align: right;
  min-width: 0;
}

@media (max-width: 860px) {
  .topbar-inner { padding: 12px 16px; flex-wrap: wrap; gap: 12px; }
  .workspace { padding: 16px 16px 88px; }
  .empty-pillars { grid-template-columns: 1fr; }
  .kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .kpi-item:nth-child(2) { border-right: none; }
  .kpi-item:nth-child(1), .kpi-item:nth-child(2) { border-bottom: 1px solid var(--border); }
  .sticky-toolbar { position: static; }
  .selection-fab {
    bottom: 12px;
    width: calc(100vw - 24px);
    justify-content: space-between;
  }
  .lightbox { padding: 10px; }
  .lightbox-card { height: 92vh; max-height: 94vh; }
  .lightbox-sub-row { flex-direction: column; align-items: stretch; gap: 6px; }
  .lightbox-actions { justify-content: flex-start; overflow-x: auto; }
  .lightbox-footer { flex-wrap: wrap; min-height: 36px; }
  .lightbox-shortcuts { flex-wrap: wrap; flex-shrink: 1; }
}
`;

  const scannerJs = `const SCANNER_I18N = {
  id: {
    pageTitle: 'Pemindai Duplikat — Rusty Squirrel',
    pageHeading: 'Pemindai Duplikat',
    navSettings: 'Pengaturan',
    navTheme: 'Tema',
    dupScanBtn: 'Pilih Folder & Pindai',
    dupScanMainBtn: 'Pindai "{name}"',
    dupFullRescanBtn: 'Pindai Penuh',
    dupScanOtherBtn: 'Folder Lain…',
    dupClearCacheBtn: 'Hapus Indeks',
    dupSub: 'Verifikasi 100% lokal: duplikat identik dicek SHA-256 + perbandingan byte-per-byte langsung, dan beda resolusi dicek visual dHash + piksel RGB 32×32.',
    dupSyncReady: 'Folder utama tersinkron: {name} — siap dipindai langsung 1 klik.',
    dupSyncReconfirm: 'Folder utama tersinkron: {name} — klik Pindai untuk konfirmasi izin browser.',
    dupSyncFromDock: 'Folder utama dari Dock: {name} — konfirmasi 1× di sini agar selanjutnya langsung pindai.',
    dupCacheCleared: 'Indeks cache pemindai duplikat untuk folder ini telah dihapus.',
    directNoticeBraveOff: 'Perhatian (Brave): File System Access API nonaktif secara bawaan di Brave. Aktifkan brave://flags/#file-system-access-api lalu Relaunch.',
    directNoticeUnsupported: 'Browser ini tidak mendukung File System Access API (showDirectoryPicker).',
    emptyTitle: 'Siap memverifikasi arsip media lokal Anda',
    emptyDesc: 'Pindai folder utama RustySquirrel yang tersinkron atau pilih folder mana saja. Pemindaian ulang memanfaatkan indeks sidik lokal sehingga hanya file baru/berubah yang diproses, dan file yang dihapus langsung tersinkron.',
    pillarExactTitle: 'Identik Byte-per-Byte',
    pillarExactDesc: 'Pra-filter SHA-256 diikuti pengecekan byte langsung dari disk sebelum hapus.',
    pillarVisualTitle: 'Beda Resolusi',
    pillarVisualDesc: 'Pencocokan visual dHash/aHash + RGB 32×32 (termasuk 3 frame video) didaftarkan terpisah.',
    pillarCacheTitle: 'Indeks Lokal Inkremental',
    pillarCacheDesc: 'Tersimpan 100% lokal di IndexedDB; lewati file tak berubah dan muat thumbnail sesuai tampilan.',
    dupStatScanned: 'Media Dipindai',
    dupStatExact: 'Duplikat Identik',
    dupStatRes: 'Beda Resolusi',
    dupStatSelected: 'Dipilih Hapus',
    sortSavings: 'Hemat ruang terbesar',
    sortCopies: 'Salinan terbanyak',
    sortName: 'Nama file (A–Z)',
    dupClearSel: 'Batal Pilih',
    dupCancel: 'Batal',
    dupConfirmTitle: 'Konfirmasi Hapus Permanen',
    dupConfirmOk: 'Ya, Hapus Permanen',
    footerPrivacy: '100% lokal & privat — tidak ada file yang keluar dari browser Anda',
    lightboxClose: 'Tutup',
    lightboxNoHandle: 'Pratinjau penuh tersedia setelah pindai langsung selesai (bukan snapshot tersimpan).',
    lightboxKeepBtn: 'Pertahankan ini',
    lightboxSelectCopy: 'Tandai hapus',
    lightboxUnselectCopy: 'Batal tandai',
    lightboxSelectOthers: 'Tandai salinan lain ({n})',
    lightboxUnselectOthers: 'Batal tandai ({n})',
    lightboxRoleKeep: 'Dipertahankan',
    lightboxRoleDel: 'Akan dihapus',
    lightboxRoleDup: 'Duplikat',
    lightboxRoleVariant: 'Varian lain',
    lightboxShortcutFlip: 'Ganti foto',
    lightboxShortcutSelect: 'Tandai hapus & lanjut',
    lightboxShortcutFlag: 'Bukan duplikat & lanjut',
    lightboxShortcutNextGrp: 'Grup berikutnya',
    lightboxShortcutClose: 'Tutup',
    lightboxMarkedMsg: 'Ditandai untuk dihapus (belum dihapus).',
    lightboxMarkedNextMsg: 'Ditandai hapus · lanjut ke perbandingan berikutnya.',
    lightboxUnmarkedMsg: 'Tanda hapus dibatalkan.',
    lightboxKeptMsg: 'Dijadikan file yang dipertahankan.',
    lightboxAdvancedMsg: 'Lanjut ke perbandingan berikutnya.',
    lightboxAllDoneMsg: 'Semua grup mirip selesai diperiksa.',
    dupFlagGroupBtn: 'Bukan duplikat',
    dupFlagGroupTitle: 'Tandai grup ini sebagai deteksi keliru (mis. pose/ekspresi sedikit berbeda) agar tidak muncul lagi di pemindaian berikutnya',
    dupSplitFileBtn: 'Beda foto',
    dupSplitFileTitle: 'Tandai file ini berbeda dari file lain di grup ini (mis. beda pose) tanpa membubarkan duplikat lainnya',
    dupUndoBtn: 'Urungkan',
    dupRestorePairBtn: 'Pulihkan',
    dupRestoreAllBtn: 'Pulihkan Semua',
    copyUrlBtn: 'Salin URL',
    copiedUrlBtn: 'Tersalin!',
    revealFolderBtn: 'Buka di File Manager',
    dupRedactedUrlHint: 'Chrome menyembunyikan path induk folder "{name}". Catat path lengkapnya di Pengaturan agar tampil sebagai file:///.',
    dupContentsPrefix: 'Isi folder aktif (bukti lokasi): ',
    dupVerifiedTag: 'URL terverifikasi: ',
    dupManualTag: 'URL tercatat: ',
    dupBrowserTag: 'URL folder utama: ',
  },
  en: {
    pageTitle: 'Duplicate Scanner — Rusty Squirrel',
    pageHeading: 'Duplicate Scanner',
    navSettings: 'Settings',
    navTheme: 'Theme',
    dupScanBtn: 'Pick Folder & Scan',
    dupScanMainBtn: 'Scan "{name}"',
    dupFullRescanBtn: 'Full Rescan',
    dupScanOtherBtn: 'Other Folder…',
    dupClearCacheBtn: 'Clear Index',
    dupSub: '100% local verification: exact duplicates are checked via SHA-256 + live byte-for-byte read, and different-resolution copies via dHash + 32×32 RGB visual signatures.',
    dupSyncReady: 'Synced main folder: {name} — ready for instant 1-click scan.',
    dupSyncReconfirm: 'Synced main folder: {name} — click Scan to re-confirm browser permission.',
    dupSyncFromDock: 'Main folder from Dock: {name} — confirm once here for instant 1-click scans afterwards.',
    dupCacheCleared: 'Duplicate scanner index cache cleared for this folder.',
    directNoticeBraveOff: 'Heads-up (Brave): File System Access API is disabled by default in Brave. Enable brave://flags/#file-system-access-api and relaunch.',
    directNoticeUnsupported: 'This browser does not expose the File System Access API (showDirectoryPicker).',
    emptyTitle: 'Ready to verify your local media archive',
    emptyDesc: 'Scan your synced RustySquirrel folder or pick any directory. Repeat scans reuse your local fingerprint index so only new or modified files are decoded, while deletions stay synced automatically.',
    pillarExactTitle: 'Exact Byte-for-Byte',
    pillarExactDesc: 'SHA-256 pre-filter followed by live byte comparison before any deletion.',
    pillarVisualTitle: 'Different Resolution',
    pillarVisualDesc: 'Perceptual dHash/aHash + 32×32 RGB check (including 3 frames for videos) listed separately.',
    pillarCacheTitle: 'Incremental Local Index',
    pillarCacheDesc: 'Stored 100% locally in IndexedDB; skips unchanged files and loads thumbnails on demand.',
    dupStatScanned: 'Media Scanned',
    dupStatExact: 'Exact Copies',
    dupStatRes: 'Different Res',
    dupStatSelected: 'Selected to Delete',
    sortSavings: 'Largest space saved',
    sortCopies: 'Most copies',
    sortName: 'Filename (A–Z)',
    dupClearSel: 'Clear',
    dupCancel: 'Cancel',
    dupConfirmTitle: 'Confirm Permanent Delete',
    dupConfirmOk: 'Confirm Delete',
    footerPrivacy: '100% local & private — zero files leave your browser',
    lightboxClose: 'Close',
    lightboxNoHandle: 'Full preview is available after running a live scan (not on restored snapshots).',
    lightboxKeepBtn: 'Keep instead',
    lightboxSelectCopy: 'Mark to delete',
    lightboxUnselectCopy: 'Unmark',
    lightboxSelectOthers: 'Mark other copies ({n})',
    lightboxUnselectOthers: 'Unmark copies ({n})',
    lightboxRoleKeep: 'Keep',
    lightboxRoleDel: 'Will delete',
    lightboxRoleDup: 'Duplicate',
    lightboxRoleVariant: 'Variant',
    lightboxShortcutFlip: 'Flip photo',
    lightboxShortcutSelect: 'Mark delete & next',
    lightboxShortcutFlag: 'Not dup & next',
    lightboxShortcutNextGrp: 'Next group',
    lightboxShortcutClose: 'Close',
    lightboxMarkedMsg: 'Marked for deletion (not deleted yet).',
    lightboxMarkedNextMsg: 'Marked to delete · moved to next comparison.',
    lightboxUnmarkedMsg: 'Removed deletion mark.',
    lightboxKeptMsg: 'Set as the copy to keep.',
    lightboxAdvancedMsg: 'Moved to next comparison.',
    lightboxAllDoneMsg: 'All visual groups reviewed.',
    dupFlagGroupBtn: 'Not a duplicate',
    dupFlagGroupTitle: 'Mark this group as a false positive (e.g. subtle pose or expression difference) so it stays hidden on future scans',
    dupSplitFileBtn: 'Different',
    dupSplitFileTitle: 'Mark this file as different from the others in this group (e.g. different pose) while keeping true duplicates grouped',
    dupUndoBtn: 'Undo',
    dupRestorePairBtn: 'Restore',
    dupRestoreAllBtn: 'Restore All',
    copyUrlBtn: 'Copy URL',
    copiedUrlBtn: 'Copied!',
    revealFolderBtn: 'Show in File Manager',
    dupRedactedUrlHint: 'Chrome hides the OS parent path for "{name}". Record its full path in Settings to display a file:/// URL here.',
    dupContentsPrefix: 'Active folder contents (location proof): ',
    dupVerifiedTag: 'Verified URL: ',
    dupManualTag: 'Recorded URL: ',
    dupBrowserTag: 'Main folder URL: ',
  },
};

const EXT_FS_DB_NAME = 'rusty_squirrel_ext_fs_v1';
const EXT_FS_STORE_NAME = 'handles';
const EXT_FS_HANDLE_KEY = 'targetDir';
const DIRECT_FOLDER_META_KEY = 'rustySquirrelDirectFolderMeta';

const DUP_CACHE_DB_NAME = 'rusty_squirrel_dup_cache_v1';
const DUP_CACHE_DB_VERSION = 2;
const DUP_CACHE_FILES_STORE = 'files';
const DUP_CACHE_FOLDERS_STORE = 'folders';
const DUP_CACHE_DISMISSED_STORE = 'false_positives';
const DUP_CACHE_SCHEMA_VERSION = 1;
const DUP_RGB32_BYTE_LENGTH = 32 * 32 * 3;
const DUP_PAGE_SIZE = 30;
const DUP_PHOTO_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'bmp']);
const DUP_VIDEO_EXTS = new Set(['mp4', 'mov', 'm4v', 'webm', 'mkv']);

const openSettingsBtn = document.getElementById('openSettingsBtn');
const langToggleBtn = document.getElementById('langToggleBtn');
const themeBtn = document.getElementById('themeBtn');
const dupScanBtn = document.getElementById('dupScanBtn');
const dupFullRescanBtn = document.getElementById('dupFullRescanBtn');
const dupScanOtherBtn = document.getElementById('dupScanOtherBtn');
const dupClearCacheBtn = document.getElementById('dupClearCacheBtn');
const dupHeroScanBtn = document.getElementById('dupHeroScanBtn');
const dupHeroOtherBtn = document.getElementById('dupHeroOtherBtn');
const dupSyncedFolderBar = document.getElementById('dupSyncedFolderBar');
const dupSyncedFolderText = document.getElementById('dupSyncedFolderText');
const dupFolderLocationBar = document.getElementById('dupFolderLocationBar');
const dupFolderUrlCode = document.getElementById('dupFolderUrlCode');
const dupCopyFolderUrlBtn = document.getElementById('dupCopyFolderUrlBtn');
const dupRevealFolderBtn = document.getElementById('dupRevealFolderBtn');
const dupFolderContentsBar = document.getElementById('dupFolderContentsBar');
const dupFolderContentsText = document.getElementById('dupFolderContentsText');
const dupCacheBar = document.getElementById('dupCacheBar');
const dupCacheInfoText = document.getElementById('dupCacheInfoText');
const dupDefaultHint = document.getElementById('dupDefaultHint');
const dupNotice = document.getElementById('dupNotice');
const dupProgressWrap = document.getElementById('dupProgressWrap');
const dupProgressText = document.getElementById('dupProgressText');
const dupProgressPct = document.getElementById('dupProgressPct');
const dupProgressFill = document.getElementById('dupProgressFill');
const dupEmptyHero = document.getElementById('dupEmptyHero');
const dupResultsArea = document.getElementById('dupResultsArea');
const dupStatScanned = document.getElementById('dupStatScanned');
const dupStatExact = document.getElementById('dupStatExact');
const dupStatRes = document.getElementById('dupStatRes');
const dupStatSelected = document.getElementById('dupStatSelected');
const dupStatReclaim = document.getElementById('dupStatReclaim');
const dupTabExact = document.getElementById('dupTabExact');
const dupTabRes = document.getElementById('dupTabRes');
const dupTabDismissed = document.getElementById('dupTabDismissed');
const dupFilterInput = document.getElementById('dupFilterInput');
const dupSortSelect = document.getElementById('dupSortSelect');
const dupSelectAutoBtn = document.getElementById('dupSelectAutoBtn');
const dupClearSelBtn = document.getElementById('dupClearSelBtn');
const dupDeleteBtn = document.getElementById('dupDeleteBtn');
const dupRestoreAllBtn = document.getElementById('dupRestoreAllBtn');
const dupConfirmBox = document.getElementById('dupConfirmBox');
const dupConfirmText = document.getElementById('dupConfirmText');
const dupConfirmCancelBtn = document.getElementById('dupConfirmCancelBtn');
const dupConfirmOkBtn = document.getElementById('dupConfirmOkBtn');
const dupSelectionFab = document.getElementById('dupSelectionFab');
const dupSelectionFabText = document.getElementById('dupSelectionFabText');
const dupFabClearBtn = document.getElementById('dupFabClearBtn');
const dupFabDeleteBtn = document.getElementById('dupFabDeleteBtn');
const dupStatusMsg = document.getElementById('dupStatusMsg');
const dupUndoDismissBtn = document.getElementById('dupUndoDismissBtn');
const dupPageSummary = document.getElementById('dupPageSummary');
const dupList = document.getElementById('dupList');
const dupLoadMoreWrap = document.getElementById('dupLoadMoreWrap');
const dupLoadMoreBtn = document.getElementById('dupLoadMoreBtn');
const dupShowAllBtn = document.getElementById('dupShowAllBtn');
const dupLightbox = document.getElementById('dupLightbox');
const dupLightboxTitle = document.getElementById('dupLightboxTitle');
const dupLightboxGroupMeta = document.getElementById('dupLightboxGroupMeta');
const dupLightboxRoleBadge = document.getElementById('dupLightboxRoleBadge');
const dupLightboxMeta = document.getElementById('dupLightboxMeta');
const dupLightboxMedia = document.getElementById('dupLightboxMedia');
const dupLightboxNav = document.getElementById('dupLightboxNav');
const dupLightboxPrevBtn = document.getElementById('dupLightboxPrevBtn');
const dupLightboxCounter = document.getElementById('dupLightboxCounter');
const dupLightboxNextBtn = document.getElementById('dupLightboxNextBtn');
const dupLightboxKeepBtn = document.getElementById('dupLightboxKeepBtn');
const dupLightboxSelectBtn = document.getElementById('dupLightboxSelectBtn');
const dupLightboxFlagBtn = document.getElementById('dupLightboxFlagBtn');
const dupLightboxCloseBtn = document.getElementById('dupLightboxCloseBtn');
const dupLightboxShortcuts = document.getElementById('dupLightboxShortcuts');
const dupLightboxFeedback = document.getElementById('dupLightboxFeedback');

let activeLang = document.documentElement.lang === 'en' ? 'en' : 'id';
let currentDirectFolderMeta = null;
let currentExtHasHandle = false;
let currentExtFolderGranted = false;
let currentDownloadMode = 'browser';
let currentBaseFolder = 'RustySquirrel';
let detectedBrowserDownloadsRoot = '';
let dupActiveObjectUrls = [];
let dupLightboxTempUrl = null;
let dupLightboxContext = null; // { files: [], index: number, visualGroup: object | null, group: object | null, groupType: 'exact'|'resolution'|'dismissed', groupSig: string }
let dupLightboxBusy = false;
let dupLightboxFeedbackTimer = null;
let dupLastDirHandle = null;
let dupLastIsMainSyncedFolder = false;

let dupState = {
  folderKey: '',
  folderName: '',
  isMainSyncedFolder: false,
  isRestoredSnapshot: false,
  cacheMeta: null,
  totalFilesScanned: 0,
  exactGroups: [],
  resolutionGroups: [],
  rawVisualPairs: [],
  filesByPath: new Map(),
  dismissedPairs: [],
  lastUndoDismissPairKeys: [],
  activeTab: 'exact',
  selectedIds: new Set(),
  visibleLimit: DUP_PAGE_SIZE,
  filterQuery: '',
  sortBy: 'savings',
};

function getLang() {
  return activeLang === 'en' ? 'en' : 'id';
}

function t(key) {
  const l = getLang();
  return (SCANNER_I18N[l] && SCANNER_I18N[l][key]) || SCANNER_I18N.id[key] || key;
}

function applyLanguage(lang) {
  activeLang = lang === 'en' ? 'en' : 'id';
  document.documentElement.lang = activeLang;
  document.title = t('pageTitle');
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
  if (langToggleBtn) langToggleBtn.textContent = activeLang === 'en' ? 'EN / ID' : 'ID / EN';
  syncDupScannerFolderButtons();
  renderDupCacheBar();
  renderDupResults();
  if (dupLightbox && !dupLightbox.classList.contains('hidden')) {
    updateLightboxChrome();
  }
}

function revokeDupPreviewUrls() {
  for (const url of dupActiveObjectUrls) {
    try { URL.revokeObjectURL(url); } catch {}
  }
  dupActiveObjectUrls = [];
  closeLightbox();
}
window.addEventListener('beforeunload', revokeDupPreviewUrls);

// ============================================================================
// Shared Extension Direct Folder Handle DB (same origin as options.html)
// ============================================================================
function openExtFsDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(EXT_FS_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(EXT_FS_STORE_NAME)) {
        db.createObjectStore(EXT_FS_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('indexedDB open failed'));
  });
}

async function saveExtDirHandle(handle) {
  const db = await openExtFsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(EXT_FS_STORE_NAME, 'readwrite');
    if (handle) tx.objectStore(EXT_FS_STORE_NAME).put(handle, EXT_FS_HANDLE_KEY);
    else tx.objectStore(EXT_FS_STORE_NAME).delete(EXT_FS_HANDLE_KEY);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('indexedDB write failed')); };
  });
}

async function loadExtDirHandle() {
  try {
    const db = await openExtFsDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(EXT_FS_STORE_NAME, 'readonly');
      const req = tx.objectStore(EXT_FS_STORE_NAME).get(EXT_FS_HANDLE_KEY);
      req.onsuccess = () => { const r = req.result || null; db.close(); resolve(r); };
      req.onerror = () => { db.close(); resolve(null); };
    });
  } catch {
    return null;
  }
}

async function loadExtDirHandleStatus() {
  try {
    const handle = await loadExtDirHandle();
    if (!handle) return { hasHandle: false, granted: false, name: '' };
    const perm = await handle.queryPermission?.({ mode: 'readwrite' });
    return { hasHandle: true, granted: perm === 'granted', name: handle.name || '' };
  } catch {
    return { hasHandle: false, granted: false, name: '' };
  }
}

// ============================================================================
// Full Folder Location URL & Empirical Verification (mirrors rustEngine.ts)
// ============================================================================
function normalizeLocalOsPath(rawInput) {
  let s = String(rawInput || '').trim();
  if (!s) return '';
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  if (!s) return '';
  if (/^file:\\/\\//i.test(s)) {
    try {
      const parsed = new URL(s);
      const pathname = decodeURIComponent(parsed.pathname || '');
      if (parsed.hostname && parsed.hostname.toLowerCase() !== 'localhost') {
        s = \`\\\\\\\\\${parsed.hostname}\${pathname.replace(/\\//g, '\\\\')}\`;
      } else if (/^\\/[a-zA-Z]:\\//.test(pathname)) {
        s = pathname.slice(1).replace(/\\//g, '\\\\');
      } else {
        s = pathname;
      }
    } catch {
      return '';
    }
  }
  if (/^[a-zA-Z]:[\\\\/]+$/.test(s)) return \`\${s[0].toUpperCase()}:\\\\\`;
  if (s === '/') return '/';
  if (/^[a-zA-Z]:[\\\\/]/.test(s)) return \`\${s[0].toUpperCase()}:\${s.slice(2).replace(/[\\\\/]+$/, '').replace(/\\//g, '\\\\')}\`;
  if (s.startsWith('\\\\\\\\')) return \`\\\\\\\\\${s.slice(2).replace(/[\\\\/]+$/, '').replace(/\\//g, '\\\\')}\`;
  if (s.startsWith('/')) return s.replace(/\\/+$/, '') || '/';
  return s.replace(/[\\\\/]+$/, '');
}

function osPathToFileUrl(rawPath) {
  const normalized = normalizeLocalOsPath(rawPath);
  if (!normalized) return '';
  const encodeSeg = (seg) => encodeURIComponent(seg).replace(/%3A/gi, ':');
  if (/^[a-zA-Z]:\\\\/.test(normalized)) {
    const drive = normalized.slice(0, 2);
    const rest = normalized.slice(3).split('\\\\').filter(Boolean).map(encodeSeg).join('/');
    return rest ? \`file:///\${drive}/\${rest}\` : \`file:///\${drive}/\`;
  }
  if (normalized.startsWith('\\\\\\\\')) {
    const parts = normalized.slice(2).split('\\\\').filter(Boolean);
    if (parts.length < 2) return '';
    return \`file://\${parts[0]}/\${parts.slice(1).map(encodeSeg).join('/')}\`;
  }
  if (normalized.startsWith('/')) {
    const parts = normalized.slice(1).split('/').filter(Boolean).map(encodeSeg);
    return \`file:///\${parts.join('/')}\`;
  }
  return '';
}

function joinOsPath(baseOsDir, relativeParts) {
  const base = normalizeLocalOsPath(baseOsDir);
  if (!base) return '';
  const isWin = /^[a-zA-Z]:\\\\/.test(base) || base.startsWith('\\\\\\\\');
  const sep = isWin ? '\\\\' : '/';
  const cleanParts = (relativeParts || [])
    .flatMap((p) => String(p || '').split(/[\\\\/]/))
    .map((seg) => seg.trim())
    .filter((seg) => seg && seg !== '.' && seg !== '..');
  if (cleanParts.length === 0) return base;
  const trimmedBase = base.endsWith(sep) ? base.slice(0, -1) : base;
  return \`\${trimmedBase}\${sep}\${cleanParts.join(sep)}\`;
}

function extractMatchingFolderCandidateFromDownloadPath(downloadFilename, targetFolderName) {
  const normalized = normalizeLocalOsPath(downloadFilename);
  const target = String(targetFolderName || '').trim();
  if (!normalized || !target) return null;
  const isWinDrive = /^[a-zA-Z]:\\\\/.test(normalized);
  const isWinUnc = normalized.startsWith('\\\\\\\\');
  const isPosix = normalized.startsWith('/');
  if (!isWinDrive && !isWinUnc && !isPosix) return null;
  const sep = isWinDrive || isWinUnc ? '\\\\' : '/';
  let prefix = '/';
  let body = normalized.slice(1);
  if (isWinDrive) { prefix = \`\${normalized.slice(0, 2)}\\\\\`; body = normalized.slice(3); }
  else if (isWinUnc) { prefix = '\\\\\\\\'; body = normalized.slice(2); }
  const segments = body.split(sep).filter(Boolean);
  if (segments.length < 2) return null;
  const dirSegments = segments.slice(0, -1);
  let matchIdx = -1;
  for (let i = dirSegments.length - 1; i >= 0; i--) {
    if (dirSegments[i] === target) { matchIdx = i; break; }
  }
  if (matchIdx === -1) {
    const targetLower = target.toLowerCase();
    for (let i = dirSegments.length - 1; i >= 0; i--) {
      if (dirSegments[i].toLowerCase() === targetLower) { matchIdx = i; break; }
    }
  }
  if (matchIdx === -1 || (isWinUnc && matchIdx < 1)) return null;
  const rootOsPath = \`\${prefix}\${segments.slice(0, matchIdx + 1).join(sep)}\`;
  const relativeFilePath = segments.slice(matchIdx + 1).join('/');
  return relativeFilePath ? { rootOsPath, relativeFilePath } : null;
}

function extractDownloadsBaseDirFromPaths(downloadFilenames) {
  const counts = new Map();
  for (const raw of downloadFilenames || []) {
    const normalized = normalizeLocalOsPath(raw);
    if (!normalized) continue;
    const isWin = /^[a-zA-Z]:\\\\/.test(normalized) || normalized.startsWith('\\\\\\\\');
    const isPosix = normalized.startsWith('/');
    if (!isWin && !isPosix) continue;
    const sep = isWin ? '\\\\' : '/';
    const lastSep = normalized.lastIndexOf(sep);
    if (lastSep <= 0) continue;
    const dir = normalized.slice(0, lastSep);
    const parts = dir.split(sep).filter(Boolean);
    let dlIdx = -1;
    for (let i = parts.length - 1; i >= 0; i--) {
      if (/^(downloads|unduhan)$/i.test(parts[i])) { dlIdx = i; break; }
    }
    let candidateDir = dir;
    if (dlIdx >= 0) {
      if (/^[a-zA-Z]:\\\\/.test(dir)) candidateDir = parts.slice(0, dlIdx + 1).join('\\\\');
      else if (dir.startsWith('\\\\\\\\')) candidateDir = \`\\\\\\\\\${parts.slice(0, dlIdx + 1).join('\\\\')}\`;
      else candidateDir = \`/\${parts.slice(0, dlIdx + 1).join('/')}\`;
    }
    counts.set(candidateDir, (counts.get(candidateDir) || 0) + 1);
  }
  let bestDir = '';
  let bestCount = 0;
  for (const [dir, cnt] of counts.entries()) {
    if (cnt > bestCount) { bestCount = cnt; bestDir = dir; }
  }
  return bestDir;
}

function formatMainFolderLocationDisplay(meta, opts = {}) {
  const isEn = opts.lang === 'en';
  const entries = Array.isArray(meta?.sampleEntries) ? meta.sampleEntries.filter(Boolean) : [];
  const subCnt = Math.max(0, Number(meta?.subfolderCount) || 0);
  const fileCnt = Math.max(0, Number(meta?.fileCount) || 0);
  let contentsSummary = '';
  if (entries.length > 0 || subCnt > 0 || fileCnt > 0) {
    const sampleText = entries.slice(0, 4).join(', ');
    const countParts = [];
    if (subCnt > 0) countParts.push(isEn ? \`\${subCnt} folder\${subCnt === 1 ? '' : 's'}\` : \`\${subCnt} subfolder\`);
    if (fileCnt > 0) countParts.push(isEn ? \`\${fileCnt} file\${fileCnt === 1 ? '' : 's'}\` : \`\${fileCnt} file\`);
    const countsText = countParts.join(', ');
    contentsSummary = sampleText && countsText ? \`\${sampleText} (\${countsText})\` : sampleText || countsText;
  }
  const verifiedOs = normalizeLocalOsPath(meta?.verifiedOsPath);
  const verifiedUrl = osPathToFileUrl(verifiedOs || meta?.verifiedFileUrl);
  if (verifiedUrl && verifiedOs) {
    return {
      fullUrl: verifiedUrl,
      osPath: verifiedOs,
      source: 'verified_handle',
      contentsSummary,
      verifiedDownloadId: typeof meta?.verifiedDownloadId === 'number' ? meta.verifiedDownloadId : null,
    };
  }
  const manualOs = normalizeLocalOsPath(meta?.manualFullPath);
  const manualUrl = osPathToFileUrl(manualOs);
  if (manualUrl && manualOs) {
    return { fullUrl: manualUrl, osPath: manualOs, source: 'manual_note', contentsSummary, verifiedDownloadId: null };
  }
  if (opts.downloadMode !== 'direct_folder' && opts.browserDownloadsRoot) {
    const baseParts = String(opts.baseFolder || 'RustySquirrel').split(/[\\\\/]/).map((s) => s.trim()).filter(Boolean);
    const fullBrowserOs = joinOsPath(opts.browserDownloadsRoot, baseParts.length ? baseParts : ['RustySquirrel']);
    const fullBrowserUrl = osPathToFileUrl(fullBrowserOs);
    if (fullBrowserUrl) {
      return { fullUrl: fullBrowserUrl, osPath: fullBrowserOs, source: 'browser_downloads', contentsSummary, verifiedDownloadId: null };
    }
  }
  if (meta?.name) {
    return { fullUrl: '', osPath: meta.name, source: 'handle_redacted', contentsSummary, verifiedDownloadId: null };
  }
  return { fullUrl: '', osPath: '', source: 'none', contentsSummary: '', verifiedDownloadId: null };
}

async function queryRecentDownloadItems() {
  if (!chrome.downloads?.search) return [];
  try {
    return await new Promise((resolve) => {
      chrome.downloads.search({ limit: 80, orderBy: ['-startTime'] }, (items) => {
        if (chrome.runtime?.lastError) resolve([]);
        else resolve(Array.isArray(items) ? items : []);
      });
    });
  } catch {
    return [];
  }
}

async function resolveRelativeFileInDirHandle(dirHandle, relativePath) {
  const parts = String(relativePath || '').split('/').filter(Boolean);
  if (parts.length === 0) return null;
  let curr = dirHandle;
  for (let i = 0; i < parts.length - 1; i++) {
    curr = await curr.getDirectoryHandle(parts[i]);
  }
  const fh = await curr.getFileHandle(parts[parts.length - 1]);
  return await fh.getFile();
}

async function inspectAndVerifyDirectFolderHandle(dirHandle, existingMeta) {
  const folderName = dirHandle?.name || existingMeta?.name || 'RustySquirrel';
  const sameFolderName = existingMeta?.name && existingMeta.name.toLowerCase() === folderName.toLowerCase();
  const dirs = [];
  const files = [];
  let subfolderCount = 0;
  let fileCount = 0;
  try {
    let seen = 0;
    for await (const entry of dirHandle.values()) {
      if (entry.name.startsWith('.')) continue;
      if (entry.kind === 'directory') {
        subfolderCount++;
        if (dirs.length < 4) dirs.push(\`\${entry.name}/\`);
      } else if (entry.kind === 'file') {
        fileCount++;
        if (files.length < 4) files.push(entry.name);
      }
      seen++;
      if (seen >= 120) break;
    }
  } catch {
    // Handle might not be readable yet
  }
  const sampleEntries = [...dirs, ...files].slice(0, 4);

  let verifiedOsPath = sameFolderName ? (existingMeta?.verifiedOsPath || '') : '';
  let verifiedFileUrl = sameFolderName ? (existingMeta?.verifiedFileUrl || '') : '';
  let verifiedDownloadId = sameFolderName && typeof existingMeta?.verifiedDownloadId === 'number'
    ? existingMeta.verifiedDownloadId
    : null;

  const dlItems = await queryRecentDownloadItems();
  if (!detectedBrowserDownloadsRoot && dlItems.length > 0) {
    detectedBrowserDownloadsRoot = extractDownloadsBaseDirFromPaths(dlItems.map((it) => it.filename).filter(Boolean));
  }
  for (const item of dlItems) {
    if (!item?.filename) continue;
    const cand = extractMatchingFolderCandidateFromDownloadPath(item.filename, folderName);
    if (!cand) continue;
    try {
      const liveFile = await resolveRelativeFileInDirHandle(dirHandle, cand.relativeFilePath);
      if (liveFile && (!item.fileSize || item.fileSize <= 0 || liveFile.size === item.fileSize)) {
        verifiedOsPath = cand.rootOsPath;
        verifiedFileUrl = osPathToFileUrl(cand.rootOsPath);
        verifiedDownloadId = typeof item.id === 'number' ? item.id : null;
        break;
      }
    } catch {
      // Candidate file not inside this handle — continue checking
    }
  }

  return {
    name: folderName,
    source: 'extension',
    updatedAt: new Date().toISOString(),
    verifiedOsPath: verifiedOsPath || '',
    verifiedFileUrl: verifiedFileUrl || '',
    verifiedDownloadId,
    manualFullPath: sameFolderName ? (existingMeta?.manualFullPath || '') : '',
    sampleEntries,
    subfolderCount,
    fileCount,
  };
}

// ============================================================================
// Pure Incremental Cache & Snapshot Helpers (mirroring src/utils/dupScanCache.ts)
// ============================================================================
function computeDupFolderScopeKey(folderName, isMainSyncedFolder) {
  const normalized = String(folderName || '').trim().toLowerCase().replace(/\\s+/g, ' ');
  if (!normalized) return '';
  return \`\${isMainSyncedFolder ? 'main' : 'folder'}::\${normalized}\`;
}

function buildCanonicalPathPairKey(pathA, pathB) {
  return pathA <= pathB ? \`\${pathA}\\u0000\${pathB}\` : \`\${pathB}\\u0000\${pathA}\`;
}

function isValidHex64(val) {
  return typeof val === 'string' && /^[0-9a-f]{16}$/i.test(val);
}

function hasValidCachedVisualFrames(entry, kind) {
  if (!entry) return false;
  if (!Number.isFinite(entry.width) || (entry.width || 0) <= 0) return false;
  if (!Number.isFinite(entry.height) || (entry.height || 0) <= 0) return false;
  if (kind === 'video' && (!Number.isFinite(entry.durationSec) || (entry.durationSec || 0) <= 0)) {
    return false;
  }
  const expectedFrames = kind === 'video' ? 3 : 1;
  if (!Array.isArray(entry.frames) || entry.frames.length !== expectedFrames) return false;
  return entry.frames.every(
    (fr) =>
      Boolean(fr) &&
      isValidHex64(fr.dHashHex) &&
      isValidHex64(fr.aHashHex) &&
      fr.rgb32 instanceof Uint8Array &&
      fr.rgb32.byteLength === DUP_RGB32_BYTE_LENGTH
  );
}

function isDupCacheMetadataFresh(entry, fileMeta) {
  if (!entry) return false;
  if (entry.schemaVersion !== DUP_CACHE_SCHEMA_VERSION) return false;
  if (entry.relativePath !== fileMeta.relativePath) return false;
  if (entry.kind !== fileMeta.kind) return false;
  if (!Number.isFinite(fileMeta.sizeBytes) || fileMeta.sizeBytes <= 0) return false;
  if (entry.sizeBytes !== fileMeta.sizeBytes) return false;
  if (entry.lastModified !== fileMeta.lastModified) return false;
  return true;
}

function canReuseCachedSha256(entry, fileMeta) {
  if (!isDupCacheMetadataFresh(entry, fileMeta)) return false;
  return typeof entry.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(entry.sha256);
}

function canReuseCachedVisual(entry, fileMeta) {
  if (!isDupCacheMetadataFresh(entry, fileMeta)) return false;
  return hasValidCachedVisualFrames(entry, fileMeta.kind);
}

function hydrateFilesFromDupCache(currentFiles, cachedByPath, forceFullRescan) {
  const unchangedPaths = new Set();
  const changedOrNewPaths = new Set();
  const currentPathSet = new Set();
  let shaHitCount = 0;
  let visualHitCount = 0;

  for (const file of currentFiles) {
    currentPathSet.add(file.relativePath);
    const cached = forceFullRescan ? undefined : cachedByPath.get(file.relativePath);
    if (cached && isDupCacheMetadataFresh(cached, file)) {
      unchangedPaths.add(file.relativePath);
      if (canReuseCachedSha256(cached, file)) {
        file.sha256 = cached.sha256 || null;
        shaHitCount++;
      }
      if (canReuseCachedVisual(cached, file)) {
        file.width = cached.width ?? null;
        file.height = cached.height ?? null;
        file.durationSec = cached.durationSec ?? null;
        file.frames = cached.frames ?? null;
        visualHitCount++;
      }
    } else {
      changedOrNewPaths.add(file.relativePath);
    }
  }

  const removedPaths = [];
  for (const cachedPath of cachedByPath.keys()) {
    if (!currentPathSet.has(cachedPath)) {
      removedPaths.push(cachedPath);
    }
  }

  return { unchangedPaths, changedOrNewPaths, removedPaths, shaHitCount, visualHitCount };
}

function computeIncrementalVisualPairMatches(visualCands, changedOrNewPaths, priorSnapshot, verifyPair, forceFullRescan) {
  const byPath = new Map();
  for (const cand of visualCands) byPath.set(cand.relativePath, cand);

  const hasValidBaseline =
    !forceFullRescan &&
    Boolean(priorSnapshot) &&
    priorSnapshot.schemaVersion === DUP_CACHE_SCHEMA_VERSION &&
    Array.isArray(priorSnapshot.visualCandidatePaths) &&
    Array.isArray(priorSnapshot.visualPairs);

  const priorCandidateSet = hasValidBaseline ? new Set(priorSnapshot.visualCandidatePaths) : null;
  const dirtyPaths = new Set();
  if (hasValidBaseline && priorCandidateSet) {
    for (const cand of visualCands) {
      if (changedOrNewPaths.has(cand.relativePath) || !priorCandidateSet.has(cand.relativePath)) {
        dirtyPaths.add(cand.relativePath);
      }
    }
  } else {
    for (const cand of visualCands) dirtyPaths.add(cand.relativePath);
  }

  const pairStatsByIdKey = new Map();
  const matchedPairByCanon = new Map();
  let reusedPairCount = 0;
  let comparisonsRun = 0;

  if (hasValidBaseline && priorSnapshot) {
    for (const pair of priorSnapshot.visualPairs) {
      if (!pair?.pathA || !pair?.pathB || pair.pathA === pair.pathB) continue;
      if (dirtyPaths.has(pair.pathA) || dirtyPaths.has(pair.pathB)) continue;
      const a = byPath.get(pair.pathA);
      const b = byPath.get(pair.pathB);
      if (!a || !b) continue;
      if (a.sha256 && b.sha256 && a.sha256 === b.sha256 && a.sizeBytes === b.sizeBytes) continue;
      const canon = buildCanonicalPathPairKey(pair.pathA, pair.pathB);
      if (matchedPairByCanon.has(canon)) continue;
      const stats = { similarityPct: pair.similarityPct, maxHammingDist: pair.maxHammingDist };
      matchedPairByCanon.set(canon, {
        pathA: pair.pathA <= pair.pathB ? pair.pathA : pair.pathB,
        pathB: pair.pathA <= pair.pathB ? pair.pathB : pair.pathA,
        ...stats,
      });
      pairStatsByIdKey.set(\`\${a.id}::\${b.id}\`, stats);
      reusedPairCount++;
    }
  }

  const visitedPairs = new Set();
  if (!hasValidBaseline) {
    for (let i = 0; i < visualCands.length; i++) {
      const a = visualCands[i];
      for (let j = i + 1; j < visualCands.length; j++) {
        const b = visualCands[j];
        if (a.sha256 && b.sha256 && a.sha256 === b.sha256 && a.sizeBytes === b.sizeBytes) continue;
        comparisonsRun++;
        const m = verifyPair(a, b);
        if (m) {
          const canon = buildCanonicalPathPairKey(a.relativePath, b.relativePath);
          matchedPairByCanon.set(canon, {
            pathA: a.relativePath <= b.relativePath ? a.relativePath : b.relativePath,
            pathB: a.relativePath <= b.relativePath ? b.relativePath : a.relativePath,
            ...m,
          });
          pairStatsByIdKey.set(\`\${a.id}::\${b.id}\`, m);
        }
      }
    }
  } else if (dirtyPaths.size > 0) {
    for (let i = 0; i < visualCands.length; i++) {
      const a = visualCands[i];
      if (!dirtyPaths.has(a.relativePath)) continue;
      for (let j = 0; j < visualCands.length; j++) {
        if (i === j) continue;
        const b = visualCands[j];
        const canon = buildCanonicalPathPairKey(a.relativePath, b.relativePath);
        if (visitedPairs.has(canon)) continue;
        visitedPairs.add(canon);
        if (a.sha256 && b.sha256 && a.sha256 === b.sha256 && a.sizeBytes === b.sizeBytes) continue;
        comparisonsRun++;
        const m = verifyPair(a, b);
        if (m) {
          matchedPairByCanon.set(canon, {
            pathA: a.relativePath <= b.relativePath ? a.relativePath : b.relativePath,
            pathB: a.relativePath <= b.relativePath ? b.relativePath : a.relativePath,
            ...m,
          });
          pairStatsByIdKey.set(\`\${a.id}::\${b.id}\`, m);
        }
      }
    }
  }

  return {
    pairStatsByIdKey,
    matchedPairs: Array.from(matchedPairByCanon.values()),
    comparisonsRun,
    reusedPairCount,
    usedIncrementalMode: hasValidBaseline,
  };
}

function serializeDupFileForSnapshot(f) {
  return {
    id: f.id,
    name: f.name,
    relativePath: f.relativePath,
    sizeBytes: f.sizeBytes,
    lastModified: f.lastModified,
    kind: f.kind,
    width: f.width ?? null,
    height: f.height ?? null,
    durationSec: f.durationSec ?? null,
    sha256: f.sha256 ?? null,
  };
}

function serializeExactGroupsForSnapshot(exactGroups) {
  return (exactGroups || []).map((g) => ({
    sha256: g.sha256,
    sizeBytes: g.sizeBytes,
    keepFileId: g.keepFileId,
    files: (g.files || []).map(serializeDupFileForSnapshot),
  }));
}

function serializeResolutionGroupsForSnapshot(resolutionGroups) {
  return (resolutionGroups || []).map((g) => ({
    keepFileId: g.keepFileId,
    hasDifferentResolutions: Boolean(g.hasDifferentResolutions),
    highestRes: g.highestRes,
    matchSimilarityPct: g.matchSimilarityPct,
    maxHammingDist: g.maxHammingDist,
    files: (g.files || []).map(serializeDupFileForSnapshot),
  }));
}

function pruneDeletedPathsFromFolderSnapshot(snapshot, deletedPaths) {
  if (!snapshot) return snapshot;
  const deletedSet = new Set();
  for (const p of deletedPaths || []) {
    const trimmed = String(p || '').trim();
    if (trimmed) deletedSet.add(trimmed);
  }
  if (deletedSet.size === 0) return snapshot;

  const pruneGroups = (groups) => {
    const next = [];
    for (const grp of groups || []) {
      const rem = (grp.files || []).filter((f) => !deletedSet.has(f.relativePath));
      if (rem.length < 2) continue;
      const keepFileId = rem.some((f) => f.id === grp.keepFileId) ? grp.keepFileId : rem[0].id;
      next.push({ ...grp, keepFileId, files: rem });
    }
    return next;
  };

  return {
    ...snapshot,
    totalFilesScanned: Math.max(0, (snapshot.totalFilesScanned || 0) - deletedSet.size),
    visualCandidatePaths: (snapshot.visualCandidatePaths || []).filter((p) => !deletedSet.has(p)),
    visualPairs: (snapshot.visualPairs || []).filter(
      (pair) => !deletedSet.has(pair.pathA) && !deletedSet.has(pair.pathB)
    ),
    exactGroups: pruneGroups(snapshot.exactGroups || []),
    resolutionGroups: pruneGroups(snapshot.resolutionGroups || []),
  };
}

function buildDismissedPairsForGroup(folderKey, files, createdAt = Date.now()) {
  if (!folderKey || !Array.isArray(files) || files.length < 2) return [];
  const seen = new Set();
  const out = [];
  for (let i = 0; i < files.length; i++) {
    for (let j = i + 1; j < files.length; j++) {
      const a = files[i];
      const b = files[j];
      if (!a?.relativePath || !b?.relativePath || a.relativePath === b.relativePath) continue;
      const first = a.relativePath <= b.relativePath ? a : b;
      const second = a.relativePath <= b.relativePath ? b : a;
      const canonPair = buildCanonicalPathPairKey(first.relativePath, second.relativePath);
      if (seen.has(canonPair)) continue;
      seen.add(canonPair);
      out.push({
        pairKey: \`\${folderKey}::\${canonPair}\`,
        folderKey,
        canonPair,
        pathA: first.relativePath,
        pathB: second.relativePath,
        nameA: first.name || first.relativePath.split('/').pop() || first.relativePath,
        nameB: second.name || second.relativePath.split('/').pop() || second.relativePath,
        createdAt,
      });
    }
  }
  return out;
}

function buildDismissedPairsForFileInGroup(folderKey, targetFile, groupFiles, createdAt = Date.now()) {
  if (!folderKey || !targetFile?.relativePath || !Array.isArray(groupFiles) || groupFiles.length < 2) return [];
  const seen = new Set();
  const out = [];
  for (const other of groupFiles) {
    if (!other?.relativePath || other.relativePath === targetFile.relativePath) continue;
    const first = targetFile.relativePath <= other.relativePath ? targetFile : other;
    const second = targetFile.relativePath <= other.relativePath ? other : targetFile;
    const canonPair = buildCanonicalPathPairKey(first.relativePath, second.relativePath);
    if (seen.has(canonPair)) continue;
    seen.add(canonPair);
    out.push({
      pairKey: \`\${folderKey}::\${canonPair}\`,
      folderKey,
      canonPair,
      pathA: first.relativePath,
      pathB: second.relativePath,
      nameA: first.name || first.relativePath.split('/').pop() || first.relativePath,
      nameB: second.name || second.relativePath.split('/').pop() || second.relativePath,
      createdAt,
    });
  }
  return out;
}

function filterVisualPairsByDismissed(visualPairs, dismissedCanonPairKeys) {
  if (!Array.isArray(visualPairs) || visualPairs.length === 0) return [];
  if (!dismissedCanonPairKeys || dismissedCanonPairKeys.size === 0) return [...visualPairs];
  return visualPairs.filter((pair) => {
    if (!pair?.pathA || !pair?.pathB || pair.pathA === pair.pathB) return false;
    return !dismissedCanonPairKeys.has(buildCanonicalPathPairKey(pair.pathA, pair.pathB));
  });
}

function rebuildResolutionGroupsFromVisualPairs(filesByPath, rawVisualPairs, dismissedCanonPairKeys) {
  const activePairs = filterVisualPairsByDismissed(rawVisualPairs, dismissedCanonPairKeys);
  if (activePairs.length === 0) return [];

  const parent = new Map();
  const ensure = (p) => { if (!parent.has(p)) parent.set(p, p); };
  const findRoot = (p) => {
    let curr = p;
    while (parent.get(curr) !== curr) curr = parent.get(curr);
    let walk = p;
    while (parent.get(walk) !== curr) {
      const next = parent.get(walk);
      parent.set(walk, curr);
      walk = next;
    }
    return curr;
  };

  const pairStatsByCanon = new Map();
  const participatingPaths = new Set();
  for (const pair of activePairs) {
    const a = filesByPath.get(pair.pathA);
    const b = filesByPath.get(pair.pathB);
    if (!a || !b) continue;
    if (a.sha256 && b.sha256 && a.sha256 === b.sha256 && a.sizeBytes === b.sizeBytes) continue;
    ensure(pair.pathA);
    ensure(pair.pathB);
    participatingPaths.add(pair.pathA);
    participatingPaths.add(pair.pathB);
    const ra = findRoot(pair.pathA);
    const rb = findRoot(pair.pathB);
    if (ra !== rb) parent.set(rb, ra);
    pairStatsByCanon.set(buildCanonicalPathPairKey(pair.pathA, pair.pathB), {
      similarityPct: pair.similarityPct,
      maxHammingDist: pair.maxHammingDist,
    });
  }

  const clusters = new Map();
  for (const p of participatingPaths) {
    const file = filesByPath.get(p);
    if (!file) continue;
    const root = findRoot(p);
    if (!clusters.has(root)) clusters.set(root, []);
    clusters.get(root).push(file);
  }

  const groups = [];
  for (const list of clusters.values()) {
    if (list.length < 2) continue;
    const ordered = [...list].sort(
      (a, b) =>
        (b.width || 0) * (b.height || 0) - (a.width || 0) * (a.height || 0) ||
        (b.sizeBytes || 0) - (a.sizeBytes || 0) ||
        a.relativePath.localeCompare(b.relativePath)
    );
    let simSum = 0;
    let cnt = 0;
    let worstH = 0;
    for (let i = 0; i < ordered.length; i++) {
      for (let j = i + 1; j < ordered.length; j++) {
        const st = pairStatsByCanon.get(buildCanonicalPathPairKey(ordered[i].relativePath, ordered[j].relativePath));
        if (st) { simSum += st.similarityPct; cnt++; worstH = Math.max(worstH, st.maxHammingDist); }
      }
    }
    const resSet = new Set(ordered.map((f) => \`\${f.width || 0}x\${f.height || 0}\`));
    const top = ordered[0];
    groups.push({
      keepFileId: top.id,
      hasDifferentResolutions: resSet.size > 1,
      highestRes: top.width && top.height ? \`\${top.width}×\${top.height}\` : '—',
      matchSimilarityPct: cnt > 0 ? Number((simSum / cnt).toFixed(1)) : 99.0,
      maxHammingDist: worstH,
      files: ordered,
    });
  }
  return groups;
}

function pruneDismissedPairsForDeletedPaths(dismissedPairs, deletedPaths) {
  const deletedSet = new Set();
  for (const p of deletedPaths || []) {
    const trimmed = String(p || '').trim();
    if (trimmed) deletedSet.add(trimmed);
  }
  if (deletedSet.size === 0) return { remaining: [...(dismissedPairs || [])], removedPairKeys: [] };
  const remaining = [];
  const removedPairKeys = [];
  for (const rec of dismissedPairs || []) {
    if (deletedSet.has(rec.pathA) || deletedSet.has(rec.pathB)) removedPairKeys.push(rec.pairKey);
    else remaining.push(rec);
  }
  return { remaining, removedPairKeys };
}

// ============================================================================
// IndexedDB Persistent Duplicate Cache (rusty_squirrel_dup_cache_v1)
// ============================================================================
function openDupCacheDb() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DUP_CACHE_DB_NAME, DUP_CACHE_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DUP_CACHE_FILES_STORE)) {
          const store = db.createObjectStore(DUP_CACHE_FILES_STORE, { keyPath: 'cacheKey' });
          store.createIndex('byFolder', 'folderKey', { unique: false });
        }
        if (!db.objectStoreNames.contains(DUP_CACHE_FOLDERS_STORE)) {
          db.createObjectStore(DUP_CACHE_FOLDERS_STORE, { keyPath: 'folderKey' });
        }
        if (!db.objectStoreNames.contains(DUP_CACHE_DISMISSED_STORE)) {
          const store = db.createObjectStore(DUP_CACHE_DISMISSED_STORE, { keyPath: 'pairKey' });
          store.createIndex('byFolder', 'folderKey', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function loadDismissedVisualPairs(folderKey) {
  if (!folderKey) return [];
  const db = await openDupCacheDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      if (!db.objectStoreNames.contains(DUP_CACHE_DISMISSED_STORE)) {
        db.close();
        resolve([]);
        return;
      }
      const tx = db.transaction(DUP_CACHE_DISMISSED_STORE, 'readonly');
      const idx = tx.objectStore(DUP_CACHE_DISMISSED_STORE).index('byFolder');
      const req = idx.getAll(IDBKeyRange.only(folderKey));
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        db.close();
        resolve(rows);
      };
      req.onerror = () => { db.close(); resolve([]); };
    } catch {
      try { db.close(); } catch {}
      resolve([]);
    }
  });
}

async function saveDismissedVisualPairs(records) {
  if (!Array.isArray(records) || records.length === 0) return true;
  const db = await openDupCacheDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DUP_CACHE_DISMISSED_STORE, 'readwrite');
      const store = tx.objectStore(DUP_CACHE_DISMISSED_STORE);
      for (const rec of records) store.put(rec);
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); resolve(false); };
      tx.onabort = () => { db.close(); resolve(false); };
    } catch {
      try { db.close(); } catch {}
      resolve(false);
    }
  });
}

async function deleteDismissedVisualPairs(pairKeys) {
  if (!Array.isArray(pairKeys) || pairKeys.length === 0) return true;
  const db = await openDupCacheDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DUP_CACHE_DISMISSED_STORE, 'readwrite');
      const store = tx.objectStore(DUP_CACHE_DISMISSED_STORE);
      for (const k of pairKeys) store.delete(k);
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); resolve(false); };
      tx.onabort = () => { db.close(); resolve(false); };
    } catch {
      try { db.close(); } catch {}
      resolve(false);
    }
  });
}

async function clearDismissedVisualPairs(folderKey) {
  if (!folderKey) return false;
  const db = await openDupCacheDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DUP_CACHE_DISMISSED_STORE, 'readwrite');
      const store = tx.objectStore(DUP_CACHE_DISMISSED_STORE);
      const keyReq = store.index('byFolder').getAllKeys(IDBKeyRange.only(folderKey));
      keyReq.onsuccess = () => {
        for (const k of keyReq.result || []) store.delete(k);
      };
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); resolve(false); };
      tx.onabort = () => { db.close(); resolve(false); };
    } catch {
      try { db.close(); } catch {}
      resolve(false);
    }
  });
}

async function saveDupFolderSnapshotOnly(snapshot) {
  if (!snapshot?.folderKey) return false;
  const db = await openDupCacheDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DUP_CACHE_FOLDERS_STORE, 'readwrite');
      tx.objectStore(DUP_CACHE_FOLDERS_STORE).put(snapshot);
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); resolve(false); };
      tx.onabort = () => { db.close(); resolve(false); };
    } catch {
      try { db.close(); } catch {}
      resolve(false);
    }
  });
}

async function loadDupFolderSnapshotOnly(folderKey) {
  if (!folderKey) return null;
  const db = await openDupCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DUP_CACHE_FOLDERS_STORE, 'readonly');
      const req = tx.objectStore(DUP_CACHE_FOLDERS_STORE).get(folderKey);
      req.onsuccess = () => {
        const snap = req.result || null;
        db.close();
        resolve(snap && snap.schemaVersion === DUP_CACHE_SCHEMA_VERSION ? snap : null);
      };
      req.onerror = () => { db.close(); resolve(null); };
    } catch {
      try { db.close(); } catch {}
      resolve(null);
    }
  });
}

async function loadDupFolderCache(folderKey) {
  const cachedByPath = new Map();
  if (!folderKey) return { cachedByPath, snapshot: null };
  const db = await openDupCacheDb();
  if (!db) return { cachedByPath, snapshot: null };
  return new Promise((resolve) => {
    let snapshot = null;
    try {
      const tx = db.transaction([DUP_CACHE_FILES_STORE, DUP_CACHE_FOLDERS_STORE], 'readonly');
      const filesStore = tx.objectStore(DUP_CACHE_FILES_STORE);
      const folderIndex = filesStore.index('byFolder');
      const filesReq = folderIndex.getAll(IDBKeyRange.only(folderKey));
      filesReq.onsuccess = () => {
        const rows = Array.isArray(filesReq.result) ? filesReq.result : [];
        for (const row of rows) {
          if (row && row.relativePath) cachedByPath.set(row.relativePath, row);
        }
      };
      const snapReq = tx.objectStore(DUP_CACHE_FOLDERS_STORE).get(folderKey);
      snapReq.onsuccess = () => {
        const snap = snapReq.result || null;
        snapshot = snap && snap.schemaVersion === DUP_CACHE_SCHEMA_VERSION ? snap : null;
      };
      tx.oncomplete = () => { db.close(); resolve({ cachedByPath, snapshot }); };
      tx.onerror = () => { db.close(); resolve({ cachedByPath, snapshot: null }); };
      tx.onabort = () => { db.close(); resolve({ cachedByPath, snapshot: null }); };
    } catch {
      try { db.close(); } catch {}
      resolve({ cachedByPath, snapshot: null });
    }
  });
}

async function saveDupFolderCache(folderKey, entriesToPut, removedPaths, snapshot) {
  if (!folderKey) return false;
  const db = await openDupCacheDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([DUP_CACHE_FILES_STORE, DUP_CACHE_FOLDERS_STORE], 'readwrite');
      const filesStore = tx.objectStore(DUP_CACHE_FILES_STORE);
      for (const entry of entriesToPut || []) filesStore.put(entry);
      for (const relPath of removedPaths || []) filesStore.delete(\`\${folderKey}::\${relPath}\`);
      if (snapshot) tx.objectStore(DUP_CACHE_FOLDERS_STORE).put(snapshot);
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); resolve(false); };
      tx.onabort = () => { db.close(); resolve(false); };
    } catch {
      try { db.close(); } catch {}
      resolve(false);
    }
  });
}

async function deleteDupCachePathsAndUpdateSnapshot(folderKey, deletedPaths, nextSnapshot) {
  if (!folderKey) return false;
  const db = await openDupCacheDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([DUP_CACHE_FILES_STORE, DUP_CACHE_FOLDERS_STORE], 'readwrite');
      const filesStore = tx.objectStore(DUP_CACHE_FILES_STORE);
      for (const relPath of deletedPaths || []) filesStore.delete(\`\${folderKey}::\${relPath}\`);
      if (nextSnapshot) tx.objectStore(DUP_CACHE_FOLDERS_STORE).put(nextSnapshot);
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); resolve(false); };
      tx.onabort = () => { db.close(); resolve(false); };
    } catch {
      try { db.close(); } catch {}
      resolve(false);
    }
  });
}

async function clearDupFolderCache(folderKey) {
  if (!folderKey) return false;
  const db = await openDupCacheDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([DUP_CACHE_FILES_STORE, DUP_CACHE_FOLDERS_STORE], 'readwrite');
      const filesStore = tx.objectStore(DUP_CACHE_FILES_STORE);
      const folderIndex = filesStore.index('byFolder');
      const keyReq = folderIndex.getAllKeys(IDBKeyRange.only(folderKey));
      keyReq.onsuccess = () => {
        const keys = Array.isArray(keyReq.result) ? keyReq.result : [];
        for (const k of keys) filesStore.delete(k);
      };
      tx.objectStore(DUP_CACHE_FOLDERS_STORE).delete(folderKey);
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); resolve(false); };
      tx.onabort = () => { db.close(); resolve(false); };
    } catch {
      try { db.close(); } catch {}
      resolve(false);
    }
  });
}

// ============================================================================
// Verification Math, Visual Extraction, Lazy Thumbnails & Lightbox
// ============================================================================
function formatDupTimestamp(isoStr) {
  if (!isoStr) return '';
  try {
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleString(getLang() === 'en' ? 'en-US' : 'id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function dupFmtBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 1024) return \`\${Math.max(0, Math.round(bytes || 0))} B\`;
  const kb = bytes / 1024;
  if (kb < 1024) return \`\${kb.toFixed(1)} KB\`;
  return \`\${(kb / 1024).toFixed(2)} MB\`;
}

function dupClassifyKind(filename, mimeType) {
  const ext = String(filename || '').split('.').pop()?.toLowerCase();
  if (ext && DUP_PHOTO_EXTS.has(ext)) return 'photo';
  if (ext && DUP_VIDEO_EXTS.has(ext)) return 'video';
  if (String(mimeType || '').startsWith('image/')) return 'photo';
  if (String(mimeType || '').startsWith('video/')) return 'video';
  return null;
}

function areByteArraysIdentical(a, b) {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

async function computeSha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const arr = new Uint8Array(digest);
  let out = '';
  for (let i = 0; i < arr.length; i++) out += arr[i].toString(16).padStart(2, '0');
  return out;
}

function computeDHashHexFromGray9x8(gray9x8) {
  let bits = 0n;
  for (let y = 0; y < 8; y++) {
    const row = y * 9;
    for (let x = 0; x < 8; x++) {
      bits <<= 1n;
      if (gray9x8[row + x] > gray9x8[row + x + 1]) bits |= 1n;
    }
  }
  return bits.toString(16).padStart(16, '0');
}

function computeAHashHexFromGray8x8(gray8x8) {
  let sum = 0;
  for (let i = 0; i < 64; i++) sum += gray8x8[i];
  const avg = sum / 64;
  let bits = 0n;
  for (let i = 0; i < 64; i++) {
    bits <<= 1n;
    if (gray8x8[i] >= avg) bits |= 1n;
  }
  return bits.toString(16).padStart(16, '0');
}

function hammingDistanceHex64(a, b) {
  if (!a || !b || a.length !== 16 || b.length !== 16) return 64;
  let xor = BigInt('0x' + a) ^ BigInt('0x' + b);
  let d = 0;
  while (xor > 0n) {
    xor &= xor - 1n;
    d++;
  }
  return d;
}

function compareRgb32Buffers(a, b) {
  if (!a || !b || a.length !== b.length || a.length === 0) return { similarity: 0, correlation: 0 };
  const len = a.length;
  let absDiff = 0;
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < len; i++) {
    absDiff += Math.abs(a[i] - b[i]);
    sumA += a[i];
    sumB += b[i];
  }
  const meanA = sumA / len;
  const meanB = sumB / len;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < len; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  const meanAbsDiff = absDiff / len;
  const similarity = Math.max(0, 1 - meanAbsDiff / 255);
  const correlation =
    denA < 1e-6 && denB < 1e-6
      ? meanAbsDiff <= 4 ? 1 : 0
      : denA > 0 && denB > 0
        ? num / Math.sqrt(denA * denB)
        : 0;
  return { similarity, correlation };
}

function drawVisualSignature(source, w, h) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h, 0, 0, 32, 32);
  const rgba = ctx.getImageData(0, 0, 32, 32).data;
  const rgb32 = new Uint8Array(32 * 32 * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
    rgb32[j] = rgba[i];
    rgb32[j + 1] = rgba[i + 1];
    rgb32[j + 2] = rgba[i + 2];
  }
  const sampleGray = (tw, th) => {
    const out = new Uint8Array(tw * th);
    for (let ty = 0; ty < th; ty++) {
      const y0 = Math.floor((ty * 32) / th);
      const y1 = Math.max(y0 + 1, Math.floor(((ty + 1) * 32) / th));
      for (let tx = 0; tx < tw; tx++) {
        const x0 = Math.floor((tx * 32) / tw);
        const x1 = Math.max(x0 + 1, Math.floor(((tx + 1) * 32) / tw));
        let luma = 0;
        let cnt = 0;
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const idx = (y * 32 + x) * 3;
            luma += 0.299 * rgb32[idx] + 0.587 * rgb32[idx + 1] + 0.114 * rgb32[idx + 2];
            cnt++;
          }
        }
        out[ty * tw + tx] = Math.round(luma / cnt);
      }
    }
    return out;
  };
  return {
    dHashHex: computeDHashHexFromGray9x8(sampleGray(9, 8)),
    aHashHex: computeAHashHexFromGray8x8(sampleGray(8, 8)),
    rgb32,
  };
}

async function extractMediaVisual(file) {
  const blob = await file.fileHandle.getFile();
  if (file.kind === 'photo') {
    try {
      const bmp = await createImageBitmap(blob);
      try {
        file.width = bmp.width;
        file.height = bmp.height;
        file.frames = [drawVisualSignature(bmp, bmp.width, bmp.height)];
        return true;
      } finally {
        bmp.close();
      }
    } catch {
      return false;
    }
  }
  const url = URL.createObjectURL(blob);
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      v.pause();
      v.removeAttribute('src');
      v.load();
      URL.revokeObjectURL(url);
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), 7000);
    const seekTo = (sec) =>
      new Promise((res, rej) => {
        v.addEventListener('seeked', () => res(), { once: true });
        v.addEventListener('error', () => rej(new Error('seek')), { once: true });
        v.currentTime = Math.max(0, sec);
      });
    v.addEventListener(
      'loadeddata',
      async () => {
        try {
          const w = v.videoWidth;
          const h = v.videoHeight;
          const dur = Number.isFinite(v.duration) ? v.duration : 0;
          if (!w || !h || dur <= 0) {
            clearTimeout(timer);
            finish(false);
            return;
          }
          file.width = w;
          file.height = h;
          file.durationSec = Number(dur.toFixed(2));
          const times = [dur * 0.15, dur * 0.5, dur * 0.85].map((tm) =>
            Math.min(Math.max(0.05, tm), Math.max(0.05, dur - 0.05))
          );
          const frames = [];
          for (let i = 0; i < times.length; i++) {
            await seekTo(times[i]);
            frames.push(drawVisualSignature(v, w, h));
          }
          file.frames = frames;
          clearTimeout(timer);
          finish(true);
        } catch {
          clearTimeout(timer);
          finish(false);
        }
      },
      { once: true }
    );
    v.addEventListener('error', () => { clearTimeout(timer); finish(false); }, { once: true });
    v.src = url;
  });
}

async function generateLazyDupThumb(file) {
  if (file.previewUrl) return file.previewUrl;
  if (!file.fileHandle) return null;
  if (file._thumbPromise) return file._thumbPromise;
  file._thumbPromise = (async () => {
    try {
      const blob = await file.fileHandle.getFile();
      if (file.kind === 'photo') {
        const url = URL.createObjectURL(blob);
        dupActiveObjectUrls.push(url);
        file.previewUrl = url;
        return url;
      }
      const tempUrl = URL.createObjectURL(blob);
      return await new Promise((resolve) => {
        const v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        v.preload = 'metadata';
        let done = false;
        const finish = (dataUrl) => {
          if (done) return;
          done = true;
          v.pause();
          v.removeAttribute('src');
          v.load();
          URL.revokeObjectURL(tempUrl);
          if (dataUrl) file.previewUrl = dataUrl;
          resolve(dataUrl || null);
        };
        const timer = setTimeout(() => finish(null), 4000);
        v.addEventListener('loadeddata', () => {
          const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
          const targetTime = dur > 0 ? Math.min(Math.max(0.05, dur * 0.25), Math.max(0.05, dur - 0.05)) : 0;
          const capture = () => {
            try {
              const w = v.videoWidth || 200;
              const h = v.videoHeight || 200;
              const tc = document.createElement('canvas');
              const sc = Math.min(1, 200 / Math.max(w, h));
              tc.width = Math.max(1, Math.round(w * sc));
              tc.height = Math.max(1, Math.round(h * sc));
              tc.getContext('2d')?.drawImage(v, 0, 0, tc.width, tc.height);
              clearTimeout(timer);
              finish(tc.toDataURL('image/jpeg', 0.78));
            } catch {
              clearTimeout(timer);
              finish(null);
            }
          };
          if (targetTime > 0.05) {
            v.addEventListener('seeked', capture, { once: true });
            try { v.currentTime = targetTime; } catch { capture(); }
          } else {
            capture();
          }
        }, { once: true });
        v.addEventListener('error', () => { clearTimeout(timer); finish(null); }, { once: true });
        v.src = tempUrl;
      });
    } catch {
      return null;
    }
  })();
  return file._thumbPromise;
}

function getDupGroupSig(grp) {
  if (!grp || !Array.isArray(grp.files) || grp.files.length === 0) return '';
  return grp.files.map((f) => String(f.relativePath || f.id || f.name || '')).sort().join('|');
}

function getOrderedDupGroupsForType(groupType) {
  const source =
    groupType === 'resolution'
      ? dupState.resolutionGroups
      : groupType === 'exact'
        ? dupState.exactGroups
        : [];
  return getFilteredAndVisibleDupGroups(source).filteredGroups;
}

function classifyDupLightboxKeyEvent(input) {
  if (!input.lightboxOpen || input.confirmOpen || input.hasModifier || input.isRepeat) {
    return 'ignore';
  }
  const normalizedKey = String(input.key || '').trim().toLowerCase();
  if (normalizedKey === 'escape') return 'close';
  if (input.isEditableTarget || input.busy) return 'ignore';
  if (normalizedKey === 'arrowleft') return input.hasMultipleFiles ? 'prev_file' : 'ignore';
  if (normalizedKey === 'arrowright' || normalizedKey === 'h') return input.hasMultipleFiles ? 'next_file' : 'ignore';
  if (normalizedKey === 'y') return input.canSelect ? 'toggle_select' : 'ignore';
  if (normalizedKey === 'n') {
    if (input.isVisualGroup) return 'not_dup_next';
    return input.hasMultipleGroups ? 'next_group' : 'ignore';
  }
  return 'ignore';
}

function resolveNextLightboxGroupSig(prevOrderedSigs, currentSig, nextAvailableSigs) {
  const available = new Set();
  for (const sig of nextAvailableSigs) {
    if (sig && sig !== currentSig) available.add(sig);
  }
  if (available.size === 0) return null;
  const list = Array.isArray(prevOrderedSigs) ? prevOrderedSigs : [];
  const startIdx = list.indexOf(currentSig);
  if (list.length > 0) {
    const offset = startIdx >= 0 ? startIdx + 1 : 0;
    for (let step = 0; step < list.length; step++) {
      const candidate = list[(offset + step) % list.length];
      if (candidate && available.has(candidate)) return candidate;
    }
  }
  for (const fallback of available) return fallback;
  return null;
}

function isEditableKeyboardTarget(target) {
  if (!target || typeof target !== 'object') return false;
  const tag = String(target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target.isContentEditable) return true;
  return false;
}

function setLightboxFeedback(text) {
  if (!dupLightboxFeedback) return;
  if (dupLightboxFeedbackTimer) {
    clearTimeout(dupLightboxFeedbackTimer);
    dupLightboxFeedbackTimer = null;
  }
  dupLightboxFeedback.textContent = text || '';
  if (text) {
    dupLightboxFeedbackTimer = setTimeout(() => {
      if (dupLightboxFeedback) dupLightboxFeedback.textContent = '';
      dupLightboxFeedbackTimer = null;
    }, 2600);
  }
}

function appendShortcutChip(container, keysLabel, descLabel) {
  const item = document.createElement('span');
  const kbd = document.createElement('kbd');
  kbd.textContent = keysLabel;
  item.appendChild(kbd);
  const txt = document.createTextNode(descLabel);
  item.appendChild(txt);
  container.appendChild(item);
}

function closeLightbox() {
  if (dupLightboxTempUrl) {
    try { URL.revokeObjectURL(dupLightboxTempUrl); } catch {}
    dupLightboxTempUrl = null;
  }
  if (dupLightboxFeedbackTimer) {
    clearTimeout(dupLightboxFeedbackTimer);
    dupLightboxFeedbackTimer = null;
  }
  if (dupLightboxFeedback) dupLightboxFeedback.textContent = '';
  if (dupLightboxMedia) {
    dupLightboxMedia.textContent = '';
  }
  dupLightboxContext = null;
  dupLightboxBusy = false;
  dupLightbox?.classList.add('hidden');
}

function openDeleteConfirmOverlay() {
  if (dupState.isRestoredSnapshot || dupState.activeTab === 'dismissed') return;
  if (dupState.selectedIds.size === 0 || !dupConfirmBox || !dupConfirmText) return;
  const isEn = getLang() === 'en';
  let selBytes = 0;
  const fileMap = new Map();
  for (const g of getAllDupGroups()) for (const f of g.files) fileMap.set(f.id, f);
  for (const id of dupState.selectedIds) selBytes += fileMap.get(id)?.sizeBytes || 0;
  dupConfirmText.textContent = isEn
    ? \`Permanently delete \${dupState.selectedIds.size} verified duplicate file(s) (\${dupFmtBytes(selBytes)}) from "\${dupState.folderName}"?\`
    : \`Hapus permanen \${dupState.selectedIds.size} file duplikat terverifikasi (\${dupFmtBytes(selBytes)}) dari "\${dupState.folderName}"?\`;
  dupConfirmBox.classList.remove('hidden');
  dupConfirmCancelBtn?.focus?.();
}

function closeDeleteConfirmOverlay() {
  dupConfirmBox?.classList.add('hidden');
}

function updateLightboxChrome() {
  const ctx = dupLightboxContext;
  const isEn = getLang() === 'en';
  const count = ctx?.files?.length || 0;
  const currentFile = count > 0 ? ctx.files[ctx.index || 0] : null;
  const grp = ctx?.group || null;
  const groupType = ctx?.groupType || (ctx?.visualGroup ? 'resolution' : 'dismissed');
  const isSnapshot = Boolean(dupState.isRestoredSnapshot);
  const canInteractGroup = Boolean(grp && !isSnapshot && groupType !== 'dismissed');
  const isKeep = Boolean(grp && currentFile && currentFile.id === grp.keepFileId);
  const isSel = Boolean(currentFile && !isSnapshot && dupState.selectedIds.has(currentFile.id));
  const otherFiles = grp ? (grp.files || []).filter((f) => f.id !== grp.keepFileId) : [];
  const allOthersSelected = otherFiles.length > 0 && otherFiles.every((f) => dupState.selectedIds.has(f.id));
  const orderedGroups = groupType === 'exact' || groupType === 'resolution' ? getOrderedDupGroupsForType(groupType) : [];
  const groupPos = ctx?.groupSig ? orderedGroups.findIndex((g) => getDupGroupSig(g) === ctx.groupSig) : -1;

  if (dupLightboxNav) {
    dupLightboxNav.classList.toggle('hidden', count <= 1);
  }
  if (dupLightboxCounter && count > 1) {
    dupLightboxCounter.textContent = \`\${(ctx.index || 0) + 1} / \${count}\`;
  }
  if (dupLightboxGroupMeta) {
    if (groupPos >= 0 && orderedGroups.length > 0) {
      const label =
        groupType === 'resolution'
          ? isEn ? 'Visual' : 'Mirip'
          : isEn ? 'Exact' : 'Identik';
      dupLightboxGroupMeta.textContent = \`\${label} \${groupPos + 1}/\${orderedGroups.length}\`;
      dupLightboxGroupMeta.classList.remove('hidden');
    } else {
      dupLightboxGroupMeta.classList.add('hidden');
    }
  }
  if (dupLightboxRoleBadge) {
    if (canInteractGroup && currentFile) {
      dupLightboxRoleBadge.classList.remove('hidden', 'keep', 'del', 'dup');
      if (isKeep) {
        dupLightboxRoleBadge.classList.add('keep');
        dupLightboxRoleBadge.textContent = t('lightboxRoleKeep');
      } else if (isSel) {
        dupLightboxRoleBadge.classList.add('del');
        dupLightboxRoleBadge.textContent = t('lightboxRoleDel');
      } else {
        dupLightboxRoleBadge.classList.add('dup');
        dupLightboxRoleBadge.textContent = groupType === 'resolution' ? t('lightboxRoleVariant') : t('lightboxRoleDup');
      }
    } else {
      dupLightboxRoleBadge.classList.add('hidden');
    }
  }
  if (dupLightboxKeepBtn) {
    const showKeep = Boolean(canInteractGroup && !isKeep && currentFile);
    dupLightboxKeepBtn.classList.toggle('hidden', !showKeep);
    if (showKeep) {
      dupLightboxKeepBtn.textContent = t('lightboxKeepBtn');
    }
  }
  if (dupLightboxSelectBtn) {
    const showSelect = Boolean(canInteractGroup && currentFile && (isKeep ? otherFiles.length > 0 : true));
    dupLightboxSelectBtn.classList.toggle('hidden', !showSelect);
    if (showSelect) {
      if (isKeep) {
        dupLightboxSelectBtn.classList.toggle('is-selected', allOthersSelected);
        dupLightboxSelectBtn.textContent = (allOthersSelected ? t('lightboxUnselectOthers') : t('lightboxSelectOthers')).replace('{n}', String(otherFiles.length));
      } else {
        dupLightboxSelectBtn.classList.toggle('is-selected', isSel);
        dupLightboxSelectBtn.textContent = isSel ? t('lightboxUnselectCopy') : t('lightboxSelectCopy');
      }
    }
  }
  if (dupLightboxFlagBtn) {
    const showFlag = Boolean(ctx?.visualGroup);
    dupLightboxFlagBtn.classList.toggle('hidden', !showFlag);
    if (showFlag) {
      dupLightboxFlagBtn.textContent = t('dupFlagGroupBtn');
      dupLightboxFlagBtn.title = t('dupFlagGroupTitle');
      dupLightboxFlagBtn.disabled = dupLightboxBusy;
    }
  }
  if (dupLightboxShortcuts) {
    dupLightboxShortcuts.textContent = '';
    if (canInteractGroup) {
      appendShortcutChip(dupLightboxShortcuts, 'Y', t('lightboxShortcutSelect'));
    }
    if (ctx?.visualGroup) {
      appendShortcutChip(dupLightboxShortcuts, 'N', t('lightboxShortcutFlag'));
    } else if (orderedGroups.length > 1) {
      appendShortcutChip(dupLightboxShortcuts, 'N', t('lightboxShortcutNextGrp'));
    }
    if (count > 1) {
      appendShortcutChip(dupLightboxShortcuts, 'H / ←→', t('lightboxShortcutFlip'));
    }
    appendShortcutChip(dupLightboxShortcuts, 'Esc', t('lightboxShortcutClose'));
  }
}

async function openFileLightbox(file, groupContext = null) {
  if (!file || !dupLightbox || !dupLightboxTitle || !dupLightboxMeta || !dupLightboxMedia) return;
  if (dupLightboxTempUrl) {
    try { URL.revokeObjectURL(dupLightboxTempUrl); } catch {}
    dupLightboxTempUrl = null;
  }
  dupLightboxMedia.textContent = '';

  if (groupContext && Array.isArray(groupContext.files) && groupContext.files.length > 0) {
    const safeIdx = Math.max(0, Math.min(groupContext.files.length - 1, groupContext.index || 0));
    const grp = groupContext.group || groupContext.visualGroup || null;
    const gType = groupContext.groupType || (groupContext.visualGroup ? 'resolution' : grp ? 'exact' : 'dismissed');
    dupLightboxContext = {
      files: groupContext.files,
      index: safeIdx,
      visualGroup: groupContext.visualGroup || null,
      group: grp,
      groupType: gType,
      groupSig: groupContext.groupSig || (grp ? getDupGroupSig(grp) : ''),
    };
  } else {
    dupLightboxContext = { files: [file], index: 0, visualGroup: null, group: null, groupType: 'dismissed', groupSig: '' };
  }
  updateLightboxChrome();

  dupLightboxTitle.textContent = file.name || file.relativePath;
  const parts = [file.relativePath];
  if (file.width && file.height) parts.push(\`\${file.width}×\${file.height}\`);
  if (file.sizeBytes) parts.push(dupFmtBytes(file.sizeBytes));
  dupLightboxMeta.textContent = parts.join(' · ');
  dupLightbox.classList.remove('hidden');

  if (!file.fileHandle) {
    if (file.previewUrl) {
      const img = document.createElement('img');
      img.src = file.previewUrl;
      img.alt = file.name || file.relativePath;
      dupLightboxMedia.appendChild(img);
      return;
    }
    const note = document.createElement('p');
    note.className = 'meta-muted';
    note.textContent = t('lightboxNoHandle');
    dupLightboxMedia.appendChild(note);
    return;
  }
  try {
    const blob = await file.fileHandle.getFile();
    const url = URL.createObjectURL(blob);
    if (!dupLightboxContext || dupLightboxContext.files[dupLightboxContext.index] !== file) {
      try { URL.revokeObjectURL(url); } catch {}
      return;
    }
    dupLightboxTempUrl = url;
    if (file.kind === 'video') {
      const v = document.createElement('video');
      v.src = url;
      v.controls = true;
      v.playsInline = true;
      dupLightboxMedia.appendChild(v);
    } else {
      const img = document.createElement('img');
      img.src = url;
      img.alt = file.name || file.relativePath;
      dupLightboxMedia.appendChild(img);
    }
  } catch {
    const note = document.createElement('p');
    note.className = 'meta-muted';
    note.textContent = t('lightboxNoHandle');
    dupLightboxMedia.appendChild(note);
  }
}

function stepLightbox(delta) {
  const ctx = dupLightboxContext;
  if (!ctx || !Array.isArray(ctx.files) || ctx.files.length <= 1) return;
  const nextIdx = (ctx.index + delta + ctx.files.length) % ctx.files.length;
  openFileLightbox(ctx.files[nextIdx], {
    files: ctx.files,
    index: nextIdx,
    visualGroup: ctx.visualGroup,
    group: ctx.group,
    groupType: ctx.groupType,
    groupSig: ctx.groupSig,
  });
}

function toggleSelectFromLightbox() {
  const ctx = dupLightboxContext;
  if (!ctx || !ctx.group || dupState.isRestoredSnapshot || ctx.groupType === 'dismissed') return;
  const grp = ctx.group;
  const currentFile = ctx.files[ctx.index];
  if (!currentFile) return;
  let added = false;
  if (currentFile.id === grp.keepFileId) {
    const others = (grp.files || []).filter((f) => f.id !== grp.keepFileId);
    if (others.length === 0) return;
    const allSelected = others.every((f) => dupState.selectedIds.has(f.id));
    for (const f of others) {
      if (allSelected) dupState.selectedIds.delete(f.id);
      else dupState.selectedIds.add(f.id);
    }
    added = !allSelected;
  } else {
    if (dupState.selectedIds.has(currentFile.id)) {
      dupState.selectedIds.delete(currentFile.id);
      added = false;
    } else {
      dupState.selectedIds.add(currentFile.id);
      added = true;
    }
  }
  sanitizeDupSelection();
  closeDeleteConfirmOverlay();
  renderDupResults();
  if (added && (ctx.groupType === 'exact' || ctx.groupType === 'resolution')) {
    const ordered = getOrderedDupGroupsForType(ctx.groupType);
    const prevSigs = ordered.map((g) => getDupGroupSig(g));
    const currentSig = ctx.groupSig || getDupGroupSig(grp);
    const nextSig = resolveNextLightboxGroupSig(prevSigs, currentSig, prevSigs);
    if (nextSig) {
      const nextGrp = ordered.find((g) => getDupGroupSig(g) === nextSig);
      if (nextGrp) {
        openGroupInLightbox(nextGrp, ctx.groupType, t('lightboxMarkedNextMsg'));
        return;
      }
    }
  }
  updateLightboxChrome();
  setLightboxFeedback(added ? t('lightboxMarkedMsg') : t('lightboxUnmarkedMsg'));
}

function keepCurrentFromLightbox() {
  const ctx = dupLightboxContext;
  if (!ctx || !ctx.group || dupState.isRestoredSnapshot || ctx.groupType === 'dismissed') return;
  const currentFile = ctx.files[ctx.index];
  if (!currentFile || currentFile.id === ctx.group.keepFileId) return;
  ctx.group.keepFileId = currentFile.id;
  dupState.selectedIds.delete(currentFile.id);
  closeDeleteConfirmOverlay();
  updateLightboxChrome();
  setLightboxFeedback(t('lightboxKeptMsg'));
  renderDupResults();
}

function openGroupInLightbox(grp, groupType, feedbackMsg = '') {
  if (!grp || !Array.isArray(grp.files) || grp.files.length === 0) {
    closeLightbox();
    return;
  }
  openFileLightbox(grp.files[0], {
    files: grp.files,
    index: 0,
    visualGroup: groupType === 'resolution' ? grp : null,
    group: grp,
    groupType,
    groupSig: getDupGroupSig(grp),
  });
  if (feedbackMsg) setLightboxFeedback(feedbackMsg);
}

function skipToNextGroupInLightbox() {
  const ctx = dupLightboxContext;
  if (!ctx || (ctx.groupType !== 'exact' && ctx.groupType !== 'resolution')) return;
  const ordered = getOrderedDupGroupsForType(ctx.groupType);
  if (ordered.length <= 1) return;
  const prevSigs = ordered.map((g) => getDupGroupSig(g));
  const nextSig = resolveNextLightboxGroupSig(prevSigs, ctx.groupSig, prevSigs);
  if (!nextSig) return;
  const nextGrp = ordered.find((g) => getDupGroupSig(g) === nextSig);
  if (nextGrp) openGroupInLightbox(nextGrp, ctx.groupType, t('lightboxAdvancedMsg'));
}

async function flagCurrentVisualGroupAndAdvance() {
  const ctx = dupLightboxContext;
  const grp = ctx?.visualGroup || null;
  if (!grp || dupLightboxBusy) return;
  dupLightboxBusy = true;
  if (dupLightboxFlagBtn) dupLightboxFlagBtn.disabled = true;
  const prevOrdered = getOrderedDupGroupsForType('resolution');
  const prevSigs = prevOrdered.map((g) => getDupGroupSig(g));
  const currentSig = ctx.groupSig || getDupGroupSig(grp);
  try {
    await flagVisualGroupAsFalsePositive(grp);
    const nextOrdered = getOrderedDupGroupsForType('resolution');
    const nextBySig = new Map(nextOrdered.map((g) => [getDupGroupSig(g), g]));
    const nextSig = resolveNextLightboxGroupSig(prevSigs, currentSig, nextBySig.keys());
    dupLightboxBusy = false;
    if (nextSig && nextBySig.has(nextSig)) {
      openGroupInLightbox(nextBySig.get(nextSig), 'resolution', t('lightboxAdvancedMsg'));
    } else {
      closeLightbox();
      if (dupStatusMsg && !dupStatusMsg.textContent) {
        dupStatusMsg.textContent = t('lightboxAllDoneMsg');
      }
    }
  } catch {
    dupLightboxBusy = false;
    if (dupLightboxFlagBtn) dupLightboxFlagBtn.disabled = false;
  }
}

dupLightboxCloseBtn?.addEventListener('click', closeLightbox);
dupLightboxPrevBtn?.addEventListener('click', () => stepLightbox(-1));
dupLightboxNextBtn?.addEventListener('click', () => stepLightbox(1));
dupLightboxSelectBtn?.addEventListener('click', toggleSelectFromLightbox);
dupLightboxKeepBtn?.addEventListener('click', keepCurrentFromLightbox);
dupLightboxFlagBtn?.addEventListener('click', () => {
  flagCurrentVisualGroupAndAdvance();
});
dupLightbox?.addEventListener('click', (ev) => {
  if (ev.target === dupLightbox) closeLightbox();
});
window.addEventListener('keydown', (ev) => {
  const confirmOpen = Boolean(dupConfirmBox && !dupConfirmBox.classList.contains('hidden'));
  if (confirmOpen && ev.key === 'Escape') {
    ev.preventDefault();
    closeDeleteConfirmOverlay();
    return;
  }
  const lightboxOpen = Boolean(dupLightbox && !dupLightbox.classList.contains('hidden'));
  if (!lightboxOpen) return;

  const ctx = dupLightboxContext;
  const groupType = ctx?.groupType || 'dismissed';
  const orderedGroups = groupType === 'exact' || groupType === 'resolution' ? getOrderedDupGroupsForType(groupType) : [];
  const action = classifyDupLightboxKeyEvent({
    key: ev.key,
    lightboxOpen,
    confirmOpen,
    hasModifier: Boolean(ev.metaKey || ev.ctrlKey || ev.altKey),
    isRepeat: Boolean(ev.repeat),
    isEditableTarget: isEditableKeyboardTarget(ev.target),
    busy: dupLightboxBusy,
    canSelect: Boolean(ctx?.group && !dupState.isRestoredSnapshot && groupType !== 'dismissed'),
    isVisualGroup: Boolean(ctx?.visualGroup),
    hasMultipleFiles: Boolean(ctx?.files?.length > 1),
    hasMultipleGroups: orderedGroups.length > 1,
  });
  if (action === 'ignore') return;
  ev.preventDefault();
  if (action === 'close') closeLightbox();
  else if (action === 'prev_file') stepLightbox(-1);
  else if (action === 'next_file') stepLightbox(1);
  else if (action === 'toggle_select') toggleSelectFromLightbox();
  else if (action === 'not_dup_next') flagCurrentVisualGroupAndAdvance();
  else if (action === 'next_group') skipToNextGroupInLightbox();
});

function verifyVisualDuplicatePair(a, b) {
  if (a.kind !== b.kind || !a.width || !a.height || !b.width || !b.height) return null;
  if (!a.frames?.length || !b.frames?.length || a.frames.length !== b.frames.length) return null;
  const arA = a.width / a.height;
  const arB = b.width / b.height;
  if (Math.abs(arA - arB) / Math.max(arA, arB) > 0.04) return null;
  if (a.kind === 'video' && Math.abs((a.durationSec || 0) - (b.durationSec || 0)) > 0.35) return null;
  let simSum = 0;
  let worstH = 0;
  for (let i = 0; i < a.frames.length; i++) {
    const dDist = hammingDistanceHex64(a.frames[i].dHashHex, b.frames[i].dHashHex);
    const aDist = hammingDistanceHex64(a.frames[i].aHashHex, b.frames[i].aHashHex);
    if (dDist > 6 || aDist > 8) return null;
    const rgb = compareRgb32Buffers(a.frames[i].rgb32, b.frames[i].rgb32);
    if (rgb.similarity < 0.94 || rgb.correlation < 0.96) return null;
    simSum += rgb.similarity;
    worstH = Math.max(worstH, dDist);
  }
  return { similarityPct: Number(((simSum / a.frames.length) * 100).toFixed(1)), maxHammingDist: worstH };
}

async function walkDirectoryForMedia(dirHandle, prefix, out, onFound) {
  for await (const handle of dirHandle.values()) {
    if (handle.kind === 'directory') {
      if (handle.name.startsWith('.')) continue;
      await walkDirectoryForMedia(handle, prefix ? \`\${prefix}/\${handle.name}\` : handle.name, out, onFound);
    } else if (handle.kind === 'file') {
      const f = await handle.getFile();
      const kind = dupClassifyKind(f.name, f.type);
      if (!kind) continue;
      const rel = prefix ? \`\${prefix}/\${f.name}\` : f.name;
      out.push({
        id: \`opt:\${rel}:\${f.size}:\${f.lastModified}\`,
        name: f.name,
        relativePath: rel,
        sizeBytes: f.size,
        lastModified: f.lastModified,
        kind,
        parentDirHandle: dirHandle,
        fileHandle: handle,
      });
      onFound(out.length, rel);
    }
  }
}

// ============================================================================
// UI State Rendering, Sorting & Controls
// ============================================================================
function setDupProgress(visible, text, pct) {
  if (!dupProgressWrap) return;
  dupProgressWrap.classList.toggle('hidden', !visible);
  if (dupProgressText) dupProgressText.textContent = text || '';
  const clamped = Math.min(100, Math.max(0, Math.round(pct || 0)));
  if (dupProgressPct) dupProgressPct.textContent = \`\${clamped}%\`;
  if (dupProgressFill) dupProgressFill.style.width = \`\${clamped}%\`;
}

function getAllDupGroups() {
  return [...dupState.exactGroups, ...dupState.resolutionGroups];
}

function sanitizeDupSelection() {
  for (const grp of getAllDupGroups()) {
    if (grp.files.length > 0 && grp.files.every((f) => dupState.selectedIds.has(f.id))) {
      dupState.selectedIds.delete(grp.keepFileId || grp.files[0].id);
    }
  }
}

function getDupFolderPath(relativePath) {
  const raw = String(relativePath || '');
  const idx = raw.lastIndexOf('/');
  return idx > 0 ? raw.slice(0, idx) : '/';
}

function getGroupReclaimBytes(grp) {
  return (grp.files || []).reduce((sum, f) => (f.id === grp.keepFileId ? sum : sum + (f.sizeBytes || 0)), 0);
}

function createFlagSvgIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const p1 = document.createElementNS(ns, 'path');
  p1.setAttribute('d', 'M4 22V4');
  const p2 = document.createElementNS(ns, 'path');
  p2.setAttribute('d', 'M4 5h12l-2 4 2 4H4');
  svg.appendChild(p1);
  svg.appendChild(p2);
  return svg;
}

function getDismissedCanonSet(records = dupState.dismissedPairs) {
  const set = new Set();
  for (const r of records || []) {
    if (r?.canonPair) set.add(r.canonPair);
    else if (r?.pathA && r?.pathB) set.add(buildCanonicalPathPairKey(r.pathA, r.pathB));
  }
  return set;
}

function syncUndoDismissButton() {
  if (!dupUndoDismissBtn) return;
  const hasUndo = Array.isArray(dupState.lastUndoDismissPairKeys) && dupState.lastUndoDismissPairKeys.length > 0;
  dupUndoDismissBtn.classList.toggle('hidden', !hasUndo);
  dupUndoDismissBtn.textContent = t('dupUndoBtn');
}

function rebuildResolutionGroupsPreservingKeep(dismissedCanonSet) {
  const prevKeepBySig = new Map();
  for (const grp of dupState.resolutionGroups || []) {
    const sig = (grp.files || []).map((f) => f.relativePath).sort().join('|');
    if (sig && grp.keepFileId) prevKeepBySig.set(sig, grp.keepFileId);
  }

  let nextGroups = [];
  if (Array.isArray(dupState.rawVisualPairs) && dupState.rawVisualPairs.length > 0) {
    nextGroups = rebuildResolutionGroupsFromVisualPairs(
      dupState.filesByPath,
      dupState.rawVisualPairs,
      dismissedCanonSet
    );
  } else {
    // Fallback for legacy snapshots without rawVisualPairs
    for (const grp of dupState.resolutionGroups || []) {
      const files = grp.files || [];
      const synthPairs = [];
      for (let i = 0; i < files.length; i++) {
        for (let j = i + 1; j < files.length; j++) {
          synthPairs.push({
            pathA: files[i].relativePath,
            pathB: files[j].relativePath,
            similarityPct: grp.matchSimilarityPct || 99.0,
            maxHammingDist: grp.maxHammingDist || 0,
          });
        }
      }
      const subMap = new Map(files.map((f) => [f.relativePath, f]));
      nextGroups.push(...rebuildResolutionGroupsFromVisualPairs(subMap, synthPairs, dismissedCanonSet));
    }
  }

  for (const grp of nextGroups) {
    const sig = (grp.files || []).map((f) => f.relativePath).sort().join('|');
    const prevKeep = prevKeepBySig.get(sig);
    if (prevKeep && grp.files.some((f) => f.id === prevKeep)) {
      grp.keepFileId = prevKeep;
    }
  }
  return nextGroups;
}

async function applyDismissedStateChange({
  recordsToAdd = [],
  pairKeysToRemove = [],
  clearAll = false,
  statusText = '',
  undoPairKeys = [],
}) {
  if (!dupState.folderKey) return;

  if (clearAll) {
    await clearDismissedVisualPairs(dupState.folderKey);
    dupState.dismissedPairs = [];
  } else {
    if (recordsToAdd.length > 0) {
      await saveDismissedVisualPairs(recordsToAdd);
    }
    if (pairKeysToRemove.length > 0) {
      await deleteDismissedVisualPairs(pairKeysToRemove);
    }
    const byKey = new Map((dupState.dismissedPairs || []).map((r) => [r.pairKey, r]));
    for (const rec of recordsToAdd) byKey.set(rec.pairKey, rec);
    for (const k of pairKeysToRemove) byKey.delete(k);
    dupState.dismissedPairs = Array.from(byKey.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  const dismissedCanonSet = getDismissedCanonSet(dupState.dismissedPairs);
  dupState.resolutionGroups = rebuildResolutionGroupsPreservingKeep(dismissedCanonSet);

  const liveFileIds = new Set();
  for (const g of getAllDupGroups()) for (const f of g.files) liveFileIds.add(f.id);
  for (const id of Array.from(dupState.selectedIds)) {
    if (!liveFileIds.has(id)) dupState.selectedIds.delete(id);
  }
  sanitizeDupSelection();
  dupConfirmBox?.classList.add('hidden');

  if (dupState.cacheMeta) {
    dupState.cacheMeta = {
      ...dupState.cacheMeta,
      resolutionGroups: serializeResolutionGroupsForSnapshot(dupState.resolutionGroups),
    };
    await saveDupFolderSnapshotOnly(dupState.cacheMeta);
  }

  dupState.lastUndoDismissPairKeys = Array.isArray(undoPairKeys) ? undoPairKeys : [];
  if (dupState.activeTab === 'dismissed' && dupState.dismissedPairs.length === 0) {
    dupState.activeTab = dupState.resolutionGroups.length > 0 ? 'resolution' : 'exact';
  }
  if (dupStatusMsg && statusText) {
    dupStatusMsg.textContent = statusText;
  }
  syncUndoDismissButton();
  renderDupCacheBar();
  renderDupResults();
}

async function flagVisualGroupAsFalsePositive(grp) {
  if (!dupState.folderKey || !grp?.files || grp.files.length < 2) return;
  const isEn = getLang() === 'en';
  const records = buildDismissedPairsForGroup(dupState.folderKey, grp.files, Date.now());
  if (records.length === 0) return;
  await applyDismissedStateChange({
    recordsToAdd: records,
    undoPairKeys: records.map((r) => r.pairKey),
    statusText: isEn
      ? \`Marked \${records.length} pair\${records.length === 1 ? '' : 's'} as not duplicate — hidden on future scans.\`
      : \`Ditandai bukan duplikat (\${records.length} pasangan) — tidak akan muncul lagi di pindai berikutnya.\`,
  });
}

async function splitFileFromVisualGroup(grp, targetFile) {
  if (!dupState.folderKey || !grp?.files || grp.files.length < 3 || !targetFile) return;
  const isEn = getLang() === 'en';
  const records = buildDismissedPairsForFileInGroup(dupState.folderKey, targetFile, grp.files, Date.now());
  if (records.length === 0) return;
  await applyDismissedStateChange({
    recordsToAdd: records,
    undoPairKeys: records.map((r) => r.pairKey),
    statusText: isEn
      ? \`Excluded "\${targetFile.name}" from this visual group (remaining copies stay grouped).\`
      : \`"\${targetFile.name}" dipisahkan dari grup ini (duplikat lain tetap dikelompokkan).\`,
  });
}

async function undoLastDismiss() {
  const keys = Array.isArray(dupState.lastUndoDismissPairKeys) ? [...dupState.lastUndoDismissPairKeys] : [];
  if (keys.length === 0) return;
  const isEn = getLang() === 'en';
  await applyDismissedStateChange({
    pairKeysToRemove: keys,
    undoPairKeys: [],
    statusText: isEn
      ? 'Undid false-positive flag and restored visual group.'
      : 'Tanda bukan duplikat dibatalkan; grup visual dipulihkan.',
  });
}

async function restoreDismissedPair(rec) {
  if (!rec?.pairKey) return;
  const isEn = getLang() === 'en';
  await applyDismissedStateChange({
    pairKeysToRemove: [rec.pairKey],
    undoPairKeys: [],
    statusText: isEn
      ? \`Restored pair "\${rec.nameA}" ↔ "\${rec.nameB}".\`
      : \`Memulihkan pasangan "\${rec.nameA}" ↔ "\${rec.nameB}".\`,
  });
}

async function restoreAllDismissedPairs() {
  if (!dupState.dismissedPairs.length) return;
  const isEn = getLang() === 'en';
  const count = dupState.dismissedPairs.length;
  await applyDismissedStateChange({
    clearAll: true,
    undoPairKeys: [],
    statusText: isEn
      ? \`Restored all \${count} flagged pair\${count === 1 ? '' : 's'}.\`
      : \`Semua \${count} pasangan yang ditandai keliru berhasil dipulihkan.\`,
  });
}

function renderDupCacheBar() {
  const meta = dupState.cacheMeta;
  const isEn = getLang() === 'en';
  if (!meta) {
    dupCacheBar?.classList.add('hidden');
    dupFullRescanBtn?.classList.add('hidden');
    dupClearCacheBtn?.classList.add('hidden');
    return;
  }
  dupCacheBar?.classList.remove('hidden');
  if (dupFullRescanBtn) {
    dupFullRescanBtn.textContent = t('dupFullRescanBtn');
    dupFullRescanBtn.classList.remove('hidden');
  }
  if (dupClearCacheBtn) {
    dupClearCacheBtn.textContent = t('dupClearCacheBtn');
    dupClearCacheBtn.classList.remove('hidden');
  }
  const ts = formatDupTimestamp(meta.scannedAt);
  const parts = [
    isEn
      ? \`Local index: \${meta.totalFilesScanned || 0} media cached\`
      : \`Indeks lokal: \${meta.totalFilesScanned || 0} media tersimpan\`,
  ];
  if (ts) parts.push(isEn ? \`Last scan \${ts}\` : \`Pindai terakhir \${ts}\`);
  if (dupState.dismissedPairs.length > 0) {
    parts.push(
      isEn
        ? \`\${dupState.dismissedPairs.length} flagged not duplicate\`
        : \`\${dupState.dismissedPairs.length} ditandai bukan duplikat\`
    );
  }
  if (dupState.isRestoredSnapshot) parts.push(isEn ? 'Saved snapshot' : 'Snapshot tersimpan');
  if (dupCacheInfoText) dupCacheInfoText.textContent = parts.join(' · ');
}

function buildThumbButtonForFile(file, onInspect, isEn) {
  const thumbBtn = document.createElement('button');
  thumbBtn.type = 'button';
  thumbBtn.className = 'dup-thumb-btn';
  thumbBtn.title = isEn ? 'Inspect preview' : 'Lihat pratinjau penuh';
  thumbBtn.addEventListener('click', onInspect);

  if (file?.previewUrl) {
    const img = document.createElement('img');
    img.src = file.previewUrl;
    img.alt = file.name || file.relativePath || '';
    img.loading = 'lazy';
    img.className = 'dup-thumb';
    thumbBtn.appendChild(img);
  } else {
    const fallback = document.createElement('span');
    fallback.className = 'dup-thumb-fallback';
    fallback.textContent = file?.kind === 'video' ? 'VID' : 'IMG';
    thumbBtn.appendChild(fallback);
    if (file?.fileHandle) {
      generateLazyDupThumb(file).then((url) => {
        if (!url || !fallback.isConnected) return;
        const img = document.createElement('img');
        img.src = url;
        img.alt = file.name || file.relativePath || '';
        img.loading = 'lazy';
        img.className = 'dup-thumb';
        fallback.replaceWith(img);
      });
    }
  }
  return thumbBtn;
}

function renderDupResults() {
  if (!dupResultsArea || !dupList) return;
  const hasWorkspaceData = Boolean(dupState.folderName);
  dupEmptyHero?.classList.toggle('hidden', hasWorkspaceData);
  dupResultsArea.classList.toggle('hidden', !hasWorkspaceData);
  if (!hasWorkspaceData) {
    dupSelectionFab?.classList.add('hidden');
    return;
  }

  const isEn = getLang() === 'en';
  const isSnapshot = Boolean(dupState.isRestoredSnapshot);
  const isDismissedTab = dupState.activeTab === 'dismissed';
  if (dupState.selectedIds.size === 0 || isSnapshot || isDismissedTab) {
    dupConfirmBox?.classList.add('hidden');
  }
  syncUndoDismissButton();

  const exactDupCount = dupState.exactGroups.reduce((s, g) => s + Math.max(0, g.files.length - 1), 0);
  const resDupCount = dupState.resolutionGroups.reduce((s, g) => s + Math.max(0, g.files.length - 1), 0);
  let selBytes = 0;
  const fileMap = new Map();
  for (const g of getAllDupGroups()) for (const f of g.files) fileMap.set(f.id, f);
  for (const id of dupState.selectedIds) selBytes += fileMap.get(id)?.sizeBytes || 0;

  if (dupStatScanned) dupStatScanned.textContent = String(dupState.totalFilesScanned);
  if (dupStatExact) dupStatExact.textContent = String(exactDupCount);
  if (dupStatRes) dupStatRes.textContent = String(resDupCount);
  if (dupStatSelected) dupStatSelected.textContent = String(dupState.selectedIds.size);
  if (dupStatReclaim) dupStatReclaim.textContent = dupFmtBytes(selBytes);

  if (dupTabExact) {
    dupTabExact.textContent = isEn
      ? \`Exact Byte-for-Byte (\${dupState.exactGroups.length})\`
      : \`Duplikat Identik (\${dupState.exactGroups.length})\`;
    dupTabExact.classList.toggle('active', dupState.activeTab === 'exact');
    dupTabExact.setAttribute('aria-selected', String(dupState.activeTab === 'exact'));
  }
  if (dupTabRes) {
    dupTabRes.textContent = isEn
      ? \`Different Resolution (\${dupState.resolutionGroups.length})\`
      : \`Beda Resolusi (\${dupState.resolutionGroups.length})\`;
    dupTabRes.classList.toggle('active', dupState.activeTab === 'resolution');
    dupTabRes.setAttribute('aria-selected', String(dupState.activeTab === 'resolution'));
  }
  if (dupTabDismissed) {
    const dismissedCount = dupState.dismissedPairs.length;
    dupTabDismissed.classList.toggle('hidden', dismissedCount === 0 && !isDismissedTab);
    dupTabDismissed.textContent = isEn
      ? \`Not Duplicates (\${dismissedCount})\`
      : \`Ditandai Keliru (\${dismissedCount})\`;
    dupTabDismissed.classList.toggle('active', isDismissedTab);
    dupTabDismissed.setAttribute('aria-selected', String(isDismissedTab));
  }

  if (dupFilterInput) {
    dupFilterInput.placeholder = isEn
      ? 'Filter by filename, account, or folder...'
      : 'Cari nama file, akun, atau folder...';
    if (dupFilterInput.value !== (dupState.filterQuery || '')) {
      dupFilterInput.value = dupState.filterQuery || '';
    }
  }

  const query = String(dupState.filterQuery || '').trim().toLowerCase();
  const limit = Math.max(DUP_PAGE_SIZE, dupState.visibleLimit || DUP_PAGE_SIZE);

  // ---- Tab 3: Dismissed False-Positive Visual Pairs ----
  if (isDismissedTab) {
    dupSortSelect?.classList.add('hidden');
    dupSelectAutoBtn?.classList.add('hidden');
    dupClearSelBtn?.classList.add('hidden');
    dupDeleteBtn?.classList.add('hidden');
    dupRestoreAllBtn?.classList.toggle('hidden', dupState.dismissedPairs.length === 0);
    if (dupRestoreAllBtn) {
      dupRestoreAllBtn.textContent = t('dupRestoreAllBtn');
    }
    dupSelectionFab?.classList.add('hidden');

    const filteredPairs = query
      ? dupState.dismissedPairs.filter(
          (rec) =>
            String(rec.nameA || '').toLowerCase().includes(query) ||
            String(rec.nameB || '').toLowerCase().includes(query) ||
            String(rec.pathA || '').toLowerCase().includes(query) ||
            String(rec.pathB || '').toLowerCase().includes(query)
        )
      : [...dupState.dismissedPairs];

    const visiblePairs = filteredPairs.slice(0, limit);
    if (dupPageSummary) {
      const folderPrefix = dupState.folderName ? \`\${dupState.folderName} · \` : '';
      dupPageSummary.textContent = isEn
        ? \`\${folderPrefix}Showing \${visiblePairs.length} of \${filteredPairs.length} flagged pair\${filteredPairs.length === 1 ? '' : 's'}\`
        : \`\${folderPrefix}Menampilkan \${visiblePairs.length} dari \${filteredPairs.length} pasangan ditandai keliru\`;
    }

    dupList.textContent = '';
    if (filteredPairs.length === 0) {
      dupLoadMoreWrap?.classList.add('hidden');
      const empty = document.createElement('div');
      empty.className = 'empty-list-msg';
      empty.textContent = query
        ? isEn
          ? \`No flagged pairs match "\${dupState.filterQuery}".\`
          : \`Tidak ada pasangan ditandai keliru yang cocok dengan "\${dupState.filterQuery}".\`
        : isEn
          ? 'No visual pairs have been flagged as false positives for this folder.'
          : 'Belum ada pasangan visual yang ditandai sebagai deteksi keliru di folder ini.';
      dupList.appendChild(empty);
      return;
    }

    visiblePairs.forEach((rec, idx) => {
      const card = document.createElement('div');
      card.className = 'dup-group';

      const head = document.createElement('div');
      head.className = 'dup-group-head';
      const left = document.createElement('strong');
      left.textContent = isEn
        ? \`Marked Not Duplicate #\${idx + 1}\`
        : \`Ditandai Bukan Duplikat #\${idx + 1}\`;

      const rightWrap = document.createElement('div');
      rightWrap.className = 'dup-group-head-right';
      const ts = formatDupTimestamp(rec.createdAt);
      if (ts) {
        const metaSpan = document.createElement('span');
        metaSpan.className = 'mono-num';
        metaSpan.textContent = ts;
        rightWrap.appendChild(metaSpan);
      }
      const restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.className = 'dup-keep-btn';
      restoreBtn.textContent = t('dupRestorePairBtn');
      restoreBtn.addEventListener('click', () => restoreDismissedPair(rec));
      rightWrap.appendChild(restoreBtn);

      head.appendChild(left);
      head.appendChild(rightWrap);
      card.appendChild(head);

      const pairGrid = document.createElement('div');
      pairGrid.className = 'dismissed-pair-files';

      const fileA = dupState.filesByPath.get(rec.pathA) || {
        name: rec.nameA,
        relativePath: rec.pathA,
        kind: dupClassifyKind(rec.nameA, '') || 'photo',
        sizeBytes: 0,
      };
      const fileB = dupState.filesByPath.get(rec.pathB) || {
        name: rec.nameB,
        relativePath: rec.pathB,
        kind: dupClassifyKind(rec.nameB, '') || 'photo',
        sizeBytes: 0,
      };
      const pairFiles = [fileA, fileB];

      pairFiles.forEach((f, pairIdx) => {
        const cell = document.createElement('div');
        cell.className = 'dismissed-pair-cell';
        cell.appendChild(
          buildThumbButtonForFile(
            f,
            () => openFileLightbox(f, { files: pairFiles, index: pairIdx, visualGroup: null }),
            isEn
          )
        );
        const info = document.createElement('div');
        info.className = 'dup-row-main';
        const nameEl = document.createElement('div');
        nameEl.className = 'dup-name';
        nameEl.textContent = f.name || f.relativePath;
        nameEl.title = f.name || f.relativePath;
        const pathEl = document.createElement('div');
        pathEl.className = 'dup-path';
        pathEl.textContent = getDupFolderPath(f.relativePath);
        pathEl.title = f.relativePath;
        info.appendChild(nameEl);
        info.appendChild(pathEl);
        if (f.width && f.height || f.sizeBytes) {
          const metaEl = document.createElement('div');
          metaEl.className = 'dup-meta mono-num';
          const mp = [];
          if (f.width && f.height) mp.push(\`\${f.width}×\${f.height}\`);
          if (f.sizeBytes) mp.push(dupFmtBytes(f.sizeBytes));
          metaEl.textContent = mp.join(' · ');
          info.appendChild(metaEl);
        }
        cell.appendChild(info);
        pairGrid.appendChild(cell);
      });

      card.appendChild(pairGrid);
      dupList.appendChild(card);
    });

    const remDismissed = filteredPairs.length - visiblePairs.length;
    if (dupLoadMoreWrap) dupLoadMoreWrap.classList.toggle('hidden', remDismissed <= 0);
    if (remDismissed > 0) {
      const nextStep = Math.min(DUP_PAGE_SIZE, remDismissed);
      if (dupLoadMoreBtn) {
        dupLoadMoreBtn.textContent = isEn
          ? \`Show \${nextStep} more (\${remDismissed} left)\`
          : \`Tampilkan \${nextStep} lagi (sisa \${remDismissed})\`;
      }
      if (dupShowAllBtn) {
        dupShowAllBtn.textContent = isEn
          ? \`Show all (\${filteredPairs.length})\`
          : \`Tampilkan semua (\${filteredPairs.length})\`;
      }
    }
    return;
  }

  // ---- Tabs 1 & 2: Exact & Different Resolution Duplicates ----
  dupSortSelect?.classList.remove('hidden');
  dupRestoreAllBtn?.classList.add('hidden');

  const activeGroups = dupState.activeTab === 'exact' ? dupState.exactGroups : dupState.resolutionGroups;
  const sortBy = dupState.sortBy || 'savings';
  const { filteredGroups, visibleGroups, visibleRedundantCount, isSubset } = getFilteredAndVisibleDupGroups(activeGroups);

  if (dupSelectAutoBtn) {
    dupSelectAutoBtn.classList.toggle('hidden', visibleGroups.length === 0 || isSnapshot);
    dupSelectAutoBtn.textContent =
      dupState.activeTab === 'exact'
        ? isSubset
          ? isEn
            ? \`Select Visible Copies (\${visibleRedundantCount})\`
            : \`Pilih Duplikat Terlihat (\${visibleRedundantCount})\`
          : isEn
            ? \`Select Redundant Copies (\${visibleRedundantCount})\`
            : \`Pilih Salinan Duplikat (\${visibleRedundantCount})\`
        : isSubset
          ? isEn
            ? \`Select Visible Lower-Res (\${visibleRedundantCount})\`
            : \`Pilih Resolusi Rendah Terlihat (\${visibleRedundantCount})\`
          : isEn
            ? \`Select Lower-Res Copies (\${visibleRedundantCount})\`
            : \`Pilih Resolusi Lebih Rendah (\${visibleRedundantCount})\`;
    dupSelectAutoBtn.title = isEn
      ? \`Selects only the \${visibleRedundantCount} redundant copy/copies inside the \${visibleGroups.length} group(s) currently shown on screen\`
      : \`Hanya memilih \${visibleRedundantCount} salinan duplikat dari \${visibleGroups.length} grup yang sedang tampil di halaman ini\`;
  }
  const showSelActions = dupState.selectedIds.size > 0 && !isSnapshot;
  if (dupClearSelBtn) dupClearSelBtn.classList.toggle('hidden', !showSelActions);
  if (dupDeleteBtn) {
    dupDeleteBtn.classList.toggle('hidden', !showSelActions);
    dupDeleteBtn.textContent = isEn
      ? \`Delete (\${dupState.selectedIds.size} · \${dupFmtBytes(selBytes)})\`
      : \`Hapus (\${dupState.selectedIds.size} · \${dupFmtBytes(selBytes)})\`;
  }
  if (dupSelectionFab) {
    dupSelectionFab.classList.toggle('hidden', !showSelActions);
    if (dupSelectionFabText) {
      dupSelectionFabText.textContent = isEn
        ? \`\${dupState.selectedIds.size} selected · \${dupFmtBytes(selBytes)}\`
        : \`\${dupState.selectedIds.size} dipilih · \${dupFmtBytes(selBytes)}\`;
    }
    if (dupFabClearBtn) dupFabClearBtn.textContent = t('dupClearSel');
    if (dupFabDeleteBtn) {
      dupFabDeleteBtn.textContent = isEn
        ? \`Delete (\${dupState.selectedIds.size})\`
        : \`Hapus (\${dupState.selectedIds.size})\`;
    }
  }
  if (dupSortSelect && dupSortSelect.value !== sortBy) {
    dupSortSelect.value = sortBy;
  }

  if (dupPageSummary) {
    const folderPrefix = dupState.folderName ? \`\${dupState.folderName} · \` : '';
    dupPageSummary.textContent = isEn
      ? \`\${folderPrefix}Showing \${visibleGroups.length} of \${filteredGroups.length} group\${filteredGroups.length === 1 ? '' : 's'}\`
      : \`\${folderPrefix}Menampilkan \${visibleGroups.length} dari \${filteredGroups.length} grup\`;
  }

  dupList.textContent = '';
  if (filteredGroups.length === 0) {
    dupLoadMoreWrap?.classList.add('hidden');
    const empty = document.createElement('div');
    empty.className = 'empty-list-msg';
    empty.textContent = query
      ? isEn
        ? \`No duplicate groups match "\${dupState.filterQuery}".\`
        : \`Tidak ada grup duplikat yang cocok dengan "\${dupState.filterQuery}".\`
      : dupState.activeTab === 'exact'
        ? isEn
          ? 'No byte-for-byte identical duplicates found in this folder.'
          : 'Tidak ada duplikat identik (byte-per-byte) di folder ini.'
        : isEn
          ? 'No different-resolution visual duplicates found in this folder.'
          : 'Tidak ada duplikat beda resolusi di folder ini.';
    dupList.appendChild(empty);
    return;
  }

  const isVisualTab = dupState.activeTab === 'resolution';

  visibleGroups.forEach((grp, idx) => {
    const card = document.createElement('div');
    card.className = 'dup-group';

    const head = document.createElement('div');
    head.className = 'dup-group-head';
    const left = document.createElement('strong');
    const reclaimBytes = getGroupReclaimBytes(grp);
    left.textContent = !isVisualTab
      ? isEn
        ? \`Exact #\${idx + 1} · \${grp.files.length} identical copies\`
        : \`Identik #\${idx + 1} · \${grp.files.length} salinan identik\`
      : grp.hasDifferentResolutions
        ? isEn
          ? \`Different Resolution #\${idx + 1} · \${grp.matchSimilarityPct}% visual match (Best \${grp.highestRes})\`
          : \`Beda Resolusi #\${idx + 1} · Kemiripan \${grp.matchSimilarityPct}% (Tertinggi \${grp.highestRes})\`
        : isEn
          ? \`Same Resolution, Different File #\${idx + 1} · \${grp.matchSimilarityPct}% (\${grp.highestRes})\`
          : \`Resolusi Sama · Beda Kompresi #\${idx + 1} · \${grp.matchSimilarityPct}% (\${grp.highestRes})\`;

    const rightWrap = document.createElement('div');
    rightWrap.className = 'dup-group-head-right';
    const right = document.createElement('span');
    right.className = 'mono-num';
    right.textContent = !isVisualTab
      ? \`\${dupFmtBytes(grp.sizeBytes)} each · save \${dupFmtBytes(reclaimBytes)} · SHA \${String(grp.sha256 || '').slice(0, 8)}\`
      : \`dHash \${grp.maxHammingDist}/64 · save \${dupFmtBytes(reclaimBytes)}\`;
    rightWrap.appendChild(right);

    if (isVisualTab) {
      const flagBtn = document.createElement('button');
      flagBtn.type = 'button';
      flagBtn.className = 'dup-flag-btn';
      flagBtn.title = t('dupFlagGroupTitle');
      flagBtn.appendChild(createFlagSvgIcon());
      const flagLabel = document.createElement('span');
      flagLabel.textContent = t('dupFlagGroupBtn');
      flagBtn.appendChild(flagLabel);
      flagBtn.addEventListener('click', () => flagVisualGroupAsFalsePositive(grp));
      rightWrap.appendChild(flagBtn);
    }

    head.appendChild(left);
    head.appendChild(rightWrap);
    card.appendChild(head);

    grp.files.forEach((file, fileIdx) => {
      const isKeep = file.id === grp.keepFileId;
      const isSel = !isSnapshot && dupState.selectedIds.has(file.id);
      const row = document.createElement('div');
      row.className = \`dup-row\${isSel ? ' selected' : ''}\`;

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = isSel;
      cb.disabled = isKeep || isSnapshot;
      cb.setAttribute('aria-label', isEn ? \`Select \${file.name}\` : \`Pilih \${file.name}\`);
      cb.addEventListener('change', () => {
        if (dupState.isRestoredSnapshot) return;
        dupConfirmBox?.classList.add('hidden');
        if (cb.checked) dupState.selectedIds.add(file.id);
        else dupState.selectedIds.delete(file.id);
        sanitizeDupSelection();
        renderDupResults();
      });
      row.appendChild(cb);

      const thumbBtn = buildThumbButtonForFile(
        file,
        () =>
          openFileLightbox(file, {
            files: grp.files,
            index: fileIdx,
            visualGroup: isVisualTab ? grp : null,
            group: grp,
            groupType: isVisualTab ? 'resolution' : 'exact',
            groupSig: getDupGroupSig(grp),
          }),
        isEn
      );
      row.appendChild(thumbBtn);

      const main = document.createElement('div');
      main.className = 'dup-row-main';

      const nameLine = document.createElement('div');
      nameLine.className = 'dup-name-line';
      const nameEl = document.createElement('span');
      nameEl.className = 'dup-name';
      nameEl.textContent = file.name || file.relativePath;
      nameEl.title = file.name || file.relativePath;

      const roleText = document.createElement('span');
      roleText.className = \`dup-role \${isKeep ? 'keep' : isSel ? 'del' : 'dup'}\`;
      roleText.textContent = isKeep
        ? isEn ? '· Keep' : '· Dipertahankan'
        : isSel
          ? isEn ? '· Will delete' : '· Akan dihapus'
          : isVisualTab
            ? isEn ? '· Lower / variant' : '· Varian lebih rendah'
            : isEn ? '· Duplicate' : '· Duplikat';
      nameLine.appendChild(nameEl);
      nameLine.appendChild(roleText);

      const pathEl = document.createElement('div');
      pathEl.className = 'dup-path';
      pathEl.textContent = getDupFolderPath(file.relativePath);
      pathEl.title = file.relativePath;

      const metaEl = document.createElement('div');
      metaEl.className = 'dup-meta mono-num';
      const metaParts = [];
      if (file.width && file.height) metaParts.push(\`\${file.width}×\${file.height}\`);
      metaParts.push(dupFmtBytes(file.sizeBytes || 0));
      if (file.kind === 'video') metaParts.push(file.durationSec ? \`Video (\${file.durationSec}s)\` : 'Video');
      metaEl.textContent = metaParts.join(' · ');

      main.appendChild(nameLine);
      main.appendChild(pathEl);
      main.appendChild(metaEl);
      row.appendChild(main);

      const showKeepAction = !isKeep && !isSnapshot;
      const showSplitAction = isVisualTab && grp.files.length >= 3;
      if (showKeepAction || showSplitAction) {
        const actions = document.createElement('div');
        actions.className = 'dup-row-actions';
        if (showKeepAction) {
          const keepBtn = document.createElement('button');
          keepBtn.type = 'button';
          keepBtn.className = 'dup-keep-btn';
          keepBtn.textContent = isEn ? 'Keep instead' : 'Pertahankan ini';
          keepBtn.addEventListener('click', () => {
            grp.keepFileId = file.id;
            dupState.selectedIds.delete(file.id);
            dupConfirmBox?.classList.add('hidden');
            renderDupResults();
          });
          actions.appendChild(keepBtn);
        }
        if (showSplitAction) {
          const splitBtn = document.createElement('button');
          splitBtn.type = 'button';
          splitBtn.className = 'dup-split-btn';
          splitBtn.textContent = t('dupSplitFileBtn');
          splitBtn.title = t('dupSplitFileTitle');
          splitBtn.addEventListener('click', () => splitFileFromVisualGroup(grp, file));
          actions.appendChild(splitBtn);
        }
        row.appendChild(actions);
      }

      card.appendChild(row);
    });
    dupList.appendChild(card);
  });

  const remaining = filteredGroups.length - visibleGroups.length;
  if (dupLoadMoreWrap) dupLoadMoreWrap.classList.toggle('hidden', remaining <= 0);
  if (remaining > 0) {
    const nextStep = Math.min(DUP_PAGE_SIZE, remaining);
    if (dupLoadMoreBtn) {
      dupLoadMoreBtn.textContent = isEn
        ? \`Show \${nextStep} more (\${remaining} left)\`
        : \`Tampilkan \${nextStep} lagi (sisa \${remaining})\`;
    }
    if (dupShowAllBtn) {
      dupShowAllBtn.textContent = isEn
        ? \`Show all (\${filteredGroups.length})\`
        : \`Tampilkan semua (\${filteredGroups.length})\`;
    }
  }
}

function resolveDupScannerFolderSyncState() {
  const folderName = String(currentDirectFolderMeta?.name || '').trim();
  if (!folderName) {
    return {
      hasSyncedMainFolder: false,
      folderName: '',
      scanStrategy: 'pick',
      showOtherFolderOption: false,
      shouldPersistPickedHandleAsMain: false,
    };
  }
  if (currentExtHasHandle && currentExtFolderGranted) {
    return {
      hasSyncedMainFolder: true,
      folderName,
      scanStrategy: 'reuse_granted',
      showOtherFolderOption: true,
      shouldPersistPickedHandleAsMain: false,
    };
  }
  if (currentExtHasHandle) {
    return {
      hasSyncedMainFolder: true,
      folderName,
      scanStrategy: 'request_permission',
      showOtherFolderOption: true,
      shouldPersistPickedHandleAsMain: false,
    };
  }
  return {
    hasSyncedMainFolder: true,
    folderName,
    scanStrategy: 'pick_and_link_main',
    showOtherFolderOption: true,
    shouldPersistPickedHandleAsMain: true,
  };
}

function syncDupScannerFolderButtons() {
  const sync = resolveDupScannerFolderSyncState();
  const primaryLabel = sync.hasSyncedMainFolder
    ? t('dupScanMainBtn').replace('{name}', sync.folderName)
    : t('dupScanBtn');
  if (dupScanBtn) dupScanBtn.textContent = primaryLabel;
  if (dupHeroScanBtn) dupHeroScanBtn.textContent = primaryLabel;
  if (dupFullRescanBtn) dupFullRescanBtn.textContent = t('dupFullRescanBtn');
  if (dupScanOtherBtn) {
    dupScanOtherBtn.textContent = t('dupScanOtherBtn');
    dupScanOtherBtn.classList.toggle('hidden', !sync.showOtherFolderOption);
  }
  if (dupHeroOtherBtn) {
    dupHeroOtherBtn.textContent = t('dupScanOtherBtn');
    dupHeroOtherBtn.classList.toggle('hidden', !sync.showOtherFolderOption);
  }
  if (dupSyncedFolderBar && dupSyncedFolderText) {
    if (!sync.hasSyncedMainFolder) {
      dupSyncedFolderBar.classList.add('hidden');
      dupDefaultHint?.classList.remove('hidden');
    } else {
      dupSyncedFolderBar.classList.remove('hidden');
      dupDefaultHint?.classList.add('hidden');
      const isReady = sync.scanStrategy === 'reuse_granted';
      dupSyncedFolderBar.classList.toggle('warn', !isReady);
      const msgKey =
        sync.scanStrategy === 'reuse_granted'
          ? 'dupSyncReady'
          : sync.scanStrategy === 'request_permission'
            ? 'dupSyncReconfirm'
            : 'dupSyncFromDock';
      dupSyncedFolderText.textContent = t(msgKey).replace('{name}', sync.folderName);
    }
  }

  const loc = formatMainFolderLocationDisplay(currentDirectFolderMeta, {
    lang: getLang(),
    downloadMode: currentDownloadMode,
    baseFolder: currentBaseFolder,
    browserDownloadsRoot: detectedBrowserDownloadsRoot,
  });

  if (dupFolderLocationBar && dupFolderUrlCode) {
    if (loc.fullUrl) {
      const prefix =
        loc.source === 'verified_handle'
          ? t('dupVerifiedTag')
          : loc.source === 'manual_note'
            ? t('dupManualTag')
            : t('dupBrowserTag');
      dupFolderUrlCode.textContent = \`\${prefix}\${loc.fullUrl}\`;
      dupFolderUrlCode.title = loc.osPath;
      dupFolderUrlCode.dataset.copyUrl = loc.fullUrl;
      dupFolderLocationBar.classList.remove('hidden');
      if (dupCopyFolderUrlBtn) {
        dupCopyFolderUrlBtn.textContent = t('copyUrlBtn');
        dupCopyFolderUrlBtn.classList.remove('hidden');
      }
      if (dupRevealFolderBtn) {
        dupRevealFolderBtn.textContent = t('revealFolderBtn');
        dupRevealFolderBtn.dataset.downloadId = loc.verifiedDownloadId !== null ? String(loc.verifiedDownloadId) : '';
        dupRevealFolderBtn.classList.toggle('hidden', loc.verifiedDownloadId === null);
      }
    } else if (loc.source === 'handle_redacted' && sync.hasSyncedMainFolder) {
      dupFolderUrlCode.textContent = t('dupRedactedUrlHint').replace('{name}', sync.folderName);
      dupFolderUrlCode.title = sync.folderName;
      dupFolderUrlCode.dataset.copyUrl = '';
      dupFolderLocationBar.classList.remove('hidden');
      dupCopyFolderUrlBtn?.classList.add('hidden');
      dupRevealFolderBtn?.classList.add('hidden');
    } else {
      dupFolderUrlCode.textContent = '';
      dupFolderUrlCode.dataset.copyUrl = '';
      dupFolderLocationBar.classList.add('hidden');
      dupCopyFolderUrlBtn?.classList.add('hidden');
      dupRevealFolderBtn?.classList.add('hidden');
    }
  }

  if (dupFolderContentsBar && dupFolderContentsText) {
    if (loc.contentsSummary) {
      dupFolderContentsText.textContent = \`\${t('dupContentsPrefix')}\${loc.contentsSummary}\`;
      dupFolderContentsBar.classList.remove('hidden');
    } else {
      dupFolderContentsText.textContent = '';
      dupFolderContentsBar.classList.add('hidden');
    }
  }
}

async function restoreLastDupSnapshotForMainFolder() {
  const sync = resolveDupScannerFolderSyncState();
  if (!sync.hasSyncedMainFolder) {
    renderDupCacheBar();
    renderDupResults();
    return;
  }
  const folderKey = computeDupFolderScopeKey(sync.folderName, true);
  if (!folderKey) return;
  const [snapshot, dismissedPairs] = await Promise.all([
    loadDupFolderSnapshotOnly(folderKey),
    loadDismissedVisualPairs(folderKey),
  ]);
  if (!snapshot) {
    renderDupCacheBar();
    renderDupResults();
    return;
  }
  if (!dupState.folderName) {
    const isEn = getLang() === 'en';
    const exactGroups = Array.isArray(snapshot.exactGroups) ? snapshot.exactGroups : [];
    const snapResGroups = Array.isArray(snapshot.resolutionGroups) ? snapshot.resolutionGroups : [];
    const rawVisualPairs = Array.isArray(snapshot.visualPairs) ? snapshot.visualPairs : [];
    const filesByPath = new Map();
    for (const g of [...exactGroups, ...snapResGroups]) {
      for (const f of g.files || []) {
        if (f?.relativePath) filesByPath.set(f.relativePath, f);
      }
    }
    const dismissedCanonSet = getDismissedCanonSet(dismissedPairs);
    const resolutionGroups =
      rawVisualPairs.length > 0 && filesByPath.size > 0
        ? rebuildResolutionGroupsFromVisualPairs(filesByPath, rawVisualPairs, dismissedCanonSet)
        : snapResGroups.filter((g) => {
            const files = g.files || [];
            if (files.length < 2) return false;
            for (let i = 0; i < files.length; i++) {
              for (let j = i + 1; j < files.length; j++) {
                if (!dismissedCanonSet.has(buildCanonicalPathPairKey(files[i].relativePath, files[j].relativePath))) {
                  return true;
                }
              }
            }
            return false;
          });

    dupState = {
      folderKey,
      folderName: snapshot.folderName || sync.folderName,
      isMainSyncedFolder: true,
      isRestoredSnapshot: true,
      cacheMeta: snapshot,
      totalFilesScanned: snapshot.totalFilesScanned || 0,
      exactGroups,
      resolutionGroups,
      rawVisualPairs,
      filesByPath,
      dismissedPairs,
      lastUndoDismissPairKeys: [],
      activeTab:
        exactGroups.length > 0
          ? 'exact'
          : resolutionGroups.length > 0
            ? 'resolution'
            : dismissedPairs.length > 0
              ? 'dismissed'
              : 'exact',
      selectedIds: new Set(),
      visibleLimit: DUP_PAGE_SIZE,
      filterQuery: '',
      sortBy: 'savings',
    };
    if (dupStatusMsg && snapshot.scannedAt) {
      const ts = formatDupTimestamp(snapshot.scannedAt);
      dupStatusMsg.textContent = isEn
        ? \`Showing saved snapshot (\${ts}). Click Scan to quickly verify live files before deleting.\`
        : \`Menampilkan snapshot tersimpan (\${ts}). Klik Pindai untuk verifikasi cepat sebelum menghapus.\`;
    }
  }
  renderDupCacheBar();
  renderDupResults();
}

async function runDuplicateScanForHandle(dirHandle, opts = {}) {
  const isEn = getLang() === 'en';
  const forceFullRescan = Boolean(opts.forceFullRescan);
  const isMainSyncedFolder = Boolean(opts.isMainSyncedFolder);
  const folderKey = computeDupFolderScopeKey(dirHandle?.name || '', isMainSyncedFolder);
  const startedAt = performance.now();

  [dupScanBtn, dupHeroScanBtn, dupFullRescanBtn, dupScanOtherBtn, dupHeroOtherBtn, dupClearCacheBtn].forEach(
    (btn) => { if (btn) btn.disabled = true; }
  );
  dupNotice?.classList.add('hidden');
  dupConfirmBox?.classList.add('hidden');
  revokeDupPreviewUrls();
  setDupProgress(true, isEn ? 'Loading local index & listing media...' : 'Memuat indeks lokal & membaca file media...', 8);

  try {
    dupLastDirHandle = dirHandle;
    dupLastIsMainSyncedFolder = isMainSyncedFolder;

    const [{ cachedByPath, snapshot: priorSnapshot }, rawDismissedPairs] = await Promise.all([
      loadDupFolderCache(folderKey),
      loadDismissedVisualPairs(folderKey),
    ]);
    const files = [];
    await walkDirectoryForMedia(dirHandle, '', files, (count) => {
      setDupProgress(true, isEn ? \`Listing media files (\${count})...\` : \`Membaca file media (\${count})...\`, 18);
    });

    const livePathSet = new Set(files.map((f) => f.relativePath));
    const missingDismissedKeys = [];
    const dismissedPairs = [];
    for (const rec of rawDismissedPairs || []) {
      if (livePathSet.has(rec.pathA) && livePathSet.has(rec.pathB)) {
        dismissedPairs.push(rec);
      } else if (rec?.pairKey) {
        missingDismissedKeys.push(rec.pairKey);
      }
    }
    if (missingDismissedKeys.length > 0) {
      await deleteDismissedVisualPairs(missingDismissedKeys);
    }

    const cachePart = hydrateFilesFromDupCache(files, cachedByPath, forceFullRescan);

    // Stage 1-3: Size pre-filter -> SHA-256 (cached when metadata matches) -> Live byte-for-byte check
    const bySize = new Map();
    for (const f of files) {
      if (f.sizeBytes <= 0) continue;
      if (!bySize.has(f.sizeBytes)) bySize.set(f.sizeBytes, []);
      bySize.get(f.sizeBytes).push(f);
    }
    const sizeCands = [];
    for (const arr of bySize.values()) if (arr.length >= 2) sizeCands.push(...arr);

    const shaToCompute = sizeCands.filter((f) => !f.sha256);
    for (let i = 0; i < shaToCompute.length; i++) {
      const f = shaToCompute[i];
      setDupProgress(
        true,
        isEn
          ? \`Computing SHA-256 (\${i + 1}/\${shaToCompute.length})...\`
          : \`Menghitung SHA-256 (\${i + 1}/\${shaToCompute.length})...\`,
        20 + (i / Math.max(1, shaToCompute.length)) * 22
      );
      const bytes = new Uint8Array(await (await f.fileHandle.getFile()).arrayBuffer());
      f.sha256 = await computeSha256Hex(bytes);
    }

    const byHash = new Map();
    for (const f of sizeCands) {
      if (!f.sha256) continue;
      const key = \`\${f.sizeBytes}:\${f.sha256}\`;
      if (!byHash.has(key)) byHash.set(key, []);
      byHash.get(key).push(f);
    }

    const dupNameRe = /\\s*\\(\\d+\\)(?=\\.[^.]+$)|_\\d+(?=\\.[^.]+$)/;
    const exactGroups = [];
    const hashGroupsToVerify = Array.from(byHash.values()).filter((g) => g.length >= 2);
    for (let gi = 0; gi < hashGroupsToVerify.length; gi++) {
      const group = hashGroupsToVerify[gi];
      setDupProgress(
        true,
        isEn
          ? \`Verifying byte-for-byte (\${gi + 1}/\${hashGroupsToVerify.length})...\`
          : \`Verifikasi byte-per-byte (\${gi + 1}/\${hashGroupsToVerify.length})...\`,
        42 + (gi / Math.max(1, hashGroupsToVerify.length)) * 10
      );
      const buckets = [];
      for (const cand of group) {
        const cb = new Uint8Array(await (await cand.fileHandle.getFile()).arrayBuffer());
        let found = null;
        for (const b of buckets) {
          if (areByteArraysIdentical(b.anchorBytes, cb)) { found = b; break; }
        }
        if (found) found.files.push(cand);
        else buckets.push({ anchorBytes: cb, files: [cand] });
      }
      for (const b of buckets) {
        if (b.files.length < 2) continue;
        const sorted = [...b.files].sort((a, z) => {
          const da = dupNameRe.test(a.name) ? 1 : 0;
          const dz = dupNameRe.test(z.name) ? 1 : 0;
          if (da !== dz) return da - dz;
          return a.relativePath.length - z.relativePath.length;
        });
        exactGroups.push({
          sha256: sorted[0].sha256,
          sizeBytes: sorted[0].sizeBytes,
          keepFileId: sorted[0].id,
          files: sorted,
        });
      }
    }

    const exactRedundant = new Set();
    for (const g of exactGroups) for (const f of g.files) if (f.id !== g.keepFileId) exactRedundant.add(f.id);

    // Stage 4: Extract visual fingerprints ONLY for files missing fresh cached frames
    const uniqueForVisual = files.filter((f) => !exactRedundant.has(f.id));
    const toExtractVisual = uniqueForVisual.filter((f) => !f.width || !f.height || !f.frames?.length);
    for (let i = 0; i < toExtractVisual.length; i++) {
      setDupProgress(
        true,
        isEn
          ? \`Visual check dHash + RGB (\${i + 1}/\${toExtractVisual.length} new/changed)...\`
          : \`Verifikasi visual dHash + RGB (\${i + 1}/\${toExtractVisual.length} baru/berubah)...\`,
        54 + (i / Math.max(1, toExtractVisual.length)) * 36
      );
      await extractMediaVisual(toExtractVisual[i]);
    }

    for (const g of exactGroups) {
      const keep = g.files.find((f) => f.id === g.keepFileId);
      if (keep && keep.width && keep.height) {
        for (const f of g.files) {
          if (!f.width) {
            f.width = keep.width;
            f.height = keep.height;
            if (keep.durationSec) f.durationSec = keep.durationSec;
          }
        }
      }
    }

    // Stage 5: Incremental O(K*N) visual matching (100% equivalent to full O(N^2))
    setDupProgress(true, isEn ? 'Matching visual fingerprints...' : 'Mencocokkan sidik visual...', 92);
    const visualCands = uniqueForVisual.filter((f) => f.width && f.height && f.frames?.length);
    const visualCandByPath = new Map(visualCands.map((f) => [f.relativePath, f]));
    const visualMatchRes = computeIncrementalVisualPairMatches(
      visualCands,
      cachePart.changedOrNewPaths,
      priorSnapshot,
      verifyVisualDuplicatePair,
      forceFullRescan
    );

    const dismissedCanonSet = getDismissedCanonSet(dismissedPairs);
    const activeVisualPairs = filterVisualPairsByDismissed(visualMatchRes.matchedPairs, dismissedCanonSet);
    const skippedDismissedCount = Math.max(0, visualMatchRes.matchedPairs.length - activeVisualPairs.length);
    const resolutionGroups = rebuildResolutionGroupsFromVisualPairs(
      visualCandByPath,
      visualMatchRes.matchedPairs,
      dismissedCanonSet
    );

    // Stage 6: Persist incremental fingerprints & folder snapshot to IndexedDB
    setDupProgress(true, isEn ? 'Saving local index...' : 'Menyimpan indeks lokal...', 97);
    const nowTs = Date.now();
    const entriesToPut = [];
    for (const f of files) {
      const prev = forceFullRescan ? undefined : cachedByPath.get(f.relativePath);
      const hasNewSha = Boolean(f.sha256) && (!prev || prev.sha256 !== f.sha256);
      const hasNewVisual = Boolean(f.frames?.length) && (!prev || !hasValidCachedVisualFrames(prev, f.kind));
      const needsWrite = !prev || !isDupCacheMetadataFresh(prev, f) || hasNewSha || hasNewVisual;
      if (needsWrite) {
        entriesToPut.push({
          cacheKey: \`\${folderKey}::\${f.relativePath}\`,
          folderKey,
          relativePath: f.relativePath,
          name: f.name,
          kind: f.kind,
          sizeBytes: f.sizeBytes,
          lastModified: f.lastModified,
          schemaVersion: DUP_CACHE_SCHEMA_VERSION,
          sha256: f.sha256 || (prev && isDupCacheMetadataFresh(prev, f) ? prev.sha256 || null : null),
          width: f.width ?? null,
          height: f.height ?? null,
          durationSec: f.durationSec ?? null,
          frames: f.frames ?? null,
          updatedAt: nowTs,
        });
      }
    }

    const nextSnapshot = {
      folderKey,
      folderName: dirHandle.name,
      schemaVersion: DUP_CACHE_SCHEMA_VERSION,
      scannedAt: new Date().toISOString(),
      totalFilesScanned: files.length,
      cachedHitCount: cachePart.unchangedPaths.size,
      freshlyProcessedCount: cachePart.changedOrNewPaths.size,
      prunedCount: cachePart.removedPaths.length,
      visualCandidatePaths: visualCands.map((f) => f.relativePath),
      visualPairs: visualMatchRes.matchedPairs,
      exactGroups: serializeExactGroupsForSnapshot(exactGroups),
      resolutionGroups: serializeResolutionGroupsForSnapshot(resolutionGroups),
    };
    await saveDupFolderCache(folderKey, entriesToPut, cachePart.removedPaths, nextSnapshot);

    const elapsedSec = ((performance.now() - startedAt) / 1000).toFixed(1);
    const filesByPath = new Map(files.map((f) => [f.relativePath, f]));
    dupState = {
      folderKey,
      folderName: dirHandle.name,
      isMainSyncedFolder,
      isRestoredSnapshot: false,
      cacheMeta: nextSnapshot,
      totalFilesScanned: files.length,
      exactGroups,
      resolutionGroups,
      rawVisualPairs: visualMatchRes.matchedPairs,
      filesByPath,
      dismissedPairs,
      lastUndoDismissPairKeys: [],
      activeTab:
        exactGroups.length > 0
          ? 'exact'
          : resolutionGroups.length > 0
            ? 'resolution'
            : dismissedPairs.length > 0
              ? 'dismissed'
              : 'exact',
      selectedIds: new Set(),
      visibleLimit: DUP_PAGE_SIZE,
      filterQuery: '',
      sortBy: dupState.sortBy || 'savings',
    };
    setDupProgress(false, '', 100);
    syncUndoDismissButton();
    renderDupCacheBar();
    if (dupStatusMsg) {
      const prunedPart =
        cachePart.removedPaths.length > 0
          ? isEn
            ? \`, \${cachePart.removedPaths.length} pruned\`
            : \`, \${cachePart.removedPaths.length} dihapus dari indeks\`
          : '';
      const skippedPart =
        skippedDismissedCount > 0
          ? isEn
            ? \` · \${skippedDismissedCount} flagged false-positive skipped\`
            : \` · \${skippedDismissedCount} pasangan keliru dilewati\`
          : '';
      dupStatusMsg.textContent = forceFullRescan
        ? isEn
          ? \`Full rescan complete in \${elapsedSec}s (\${files.length} media re-verified & indexed)\${skippedPart}.\`
          : \`Pindai penuh selesai dalam \${elapsedSec} dtk (\${files.length} media diverifikasi ulang & diindeks)\${skippedPart}.\`
        : isEn
          ? \`Scan complete in \${elapsedSec}s · \${cachePart.unchangedPaths.size} reused from cache, \${cachePart.changedOrNewPaths.size} new/changed\${prunedPart}\${skippedPart}.\`
          : \`Pindai selesai dalam \${elapsedSec} dtk · \${cachePart.unchangedPaths.size} dari cache, \${cachePart.changedOrNewPaths.size} baru/berubah\${prunedPart}\${skippedPart}.\`;
    }
    renderDupResults();
  } catch (err) {
    setDupProgress(false, '', 0);
    if (dupNotice) {
      dupNotice.textContent = err?.message || String(err);
      dupNotice.classList.remove('hidden');
    }
  } finally {
    [dupScanBtn, dupHeroScanBtn, dupFullRescanBtn, dupScanOtherBtn, dupHeroOtherBtn, dupClearCacheBtn].forEach(
      (btn) => { if (btn) btn.disabled = false; }
    );
  }
}

async function resolveDirHandleForMainScan() {
  const sync = resolveDupScannerFolderSyncState();
  let dirHandle = null;
  let isMainSyncedFolder = sync.hasSyncedMainFolder;

  if (sync.scanStrategy === 'reuse_granted' || sync.scanStrategy === 'request_permission') {
    try {
      const savedHandle = await loadExtDirHandle();
      if (savedHandle) {
        let perm = await savedHandle.queryPermission?.({ mode: 'readwrite' });
        if (perm !== 'granted' && typeof savedHandle.requestPermission === 'function') {
          perm = await savedHandle.requestPermission({ mode: 'readwrite' });
        }
        if (perm === 'granted') {
          dirHandle = savedHandle;
          currentExtHasHandle = true;
          currentExtFolderGranted = true;
          try {
            const enriched = await inspectAndVerifyDirectFolderHandle(savedHandle, currentDirectFolderMeta);
            currentDirectFolderMeta = enriched;
            await chrome.storage.local.set({ [DIRECT_FOLDER_META_KEY]: enriched });
          } catch {}
          syncDupScannerFolderButtons();
        }
      }
    } catch {
      dirHandle = null;
    }
  }

  if (!dirHandle) {
    dirHandle = await window.showDirectoryPicker({
      id: 'rusty-squirrel-downloads',
      mode: 'readwrite',
    });
    if ((sync.shouldPersistPickedHandleAsMain || !sync.hasSyncedMainFolder) && dirHandle) {
      try {
        await saveExtDirHandle(dirHandle);
        const meta = await inspectAndVerifyDirectFolderHandle(dirHandle, currentDirectFolderMeta);
        currentDirectFolderMeta = meta;
        currentExtHasHandle = true;
        currentExtFolderGranted = true;
        isMainSyncedFolder = true;
        await chrome.storage.local.set({ [DIRECT_FOLDER_META_KEY]: meta });
        syncDupScannerFolderButtons();
      } catch {
        // Proceed scanning even if saving handle fails
      }
    }
  }

  return { dirHandle, isMainSyncedFolder };
}

async function handleMainScanClick() {
  dupNotice?.classList.add('hidden');
  dupConfirmBox?.classList.add('hidden');
  if (dupStatusMsg) dupStatusMsg.textContent = '';

  if (typeof window.showDirectoryPicker !== 'function') {
    if (dupNotice) {
      dupNotice.textContent = Boolean(navigator.brave) ? t('directNoticeBraveOff') : t('directNoticeUnsupported');
      dupNotice.classList.remove('hidden');
    }
    return;
  }

  let resolved;
  try {
    resolved = await resolveDirHandleForMainScan();
  } catch (err) {
    if (err?.name !== 'AbortError' && dupNotice) {
      dupNotice.textContent = err?.message || String(err);
      dupNotice.classList.remove('hidden');
    }
    return;
  }

  await runDuplicateScanForHandle(resolved.dirHandle, {
    forceFullRescan: false,
    isMainSyncedFolder: resolved.isMainSyncedFolder,
  });
}

async function handleOtherFolderClick() {
  dupNotice?.classList.add('hidden');
  dupConfirmBox?.classList.add('hidden');
  if (dupStatusMsg) dupStatusMsg.textContent = '';

  if (typeof window.showDirectoryPicker !== 'function') {
    if (dupNotice) {
      dupNotice.textContent = Boolean(navigator.brave) ? t('directNoticeBraveOff') : t('directNoticeUnsupported');
      dupNotice.classList.remove('hidden');
    }
    return;
  }

  let dirHandle;
  try {
    dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
  } catch (err) {
    if (err?.name !== 'AbortError' && dupNotice) {
      dupNotice.textContent = err?.message || String(err);
      dupNotice.classList.remove('hidden');
    }
    return;
  }

  await runDuplicateScanForHandle(dirHandle, {
    forceFullRescan: false,
    isMainSyncedFolder: false,
  });
}

// ============================================================================
// Event Bindings & Startup Sync
// ============================================================================
openSettingsBtn?.addEventListener('click', () => {
  if (chrome.runtime?.openOptionsPage) {
    chrome.runtime.openOptionsPage();
  } else {
    chrome.tabs?.create({ url: chrome.runtime.getURL('options.html') });
  }
});

dupCopyFolderUrlBtn?.addEventListener('click', async () => {
  const url = dupFolderUrlCode?.dataset?.copyUrl || '';
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
    dupCopyFolderUrlBtn.textContent = t('copiedUrlBtn');
    setTimeout(() => {
      if (dupCopyFolderUrlBtn) dupCopyFolderUrlBtn.textContent = t('copyUrlBtn');
    }, 1500);
  } catch {}
});

dupRevealFolderBtn?.addEventListener('click', () => {
  const idNum = Number(dupRevealFolderBtn.dataset.downloadId || '');
  if (Number.isFinite(idNum) && idNum > 0 && chrome.downloads?.show) {
    try {
      chrome.downloads.show(idNum);
    } catch {}
  }
});

langToggleBtn?.addEventListener('click', async () => {
  const nextLang = getLang() === 'en' ? 'id' : 'en';
  applyLanguage(nextLang);
  try {
    const stored = await chrome.storage.local.get('rustySquirrelConfig');
    const cfg = stored?.rustySquirrelConfig || {};
    await chrome.storage.local.set({ rustySquirrelConfig: { ...cfg, language: nextLang } });
  } catch {}
});

themeBtn?.addEventListener('click', async () => {
  const nextDark = !document.documentElement.classList.contains('dark');
  document.documentElement.classList.toggle('dark', nextDark);
  try {
    const stored = await chrome.storage.local.get('rustySquirrelConfig');
    const cfg = stored?.rustySquirrelConfig || {};
    await chrome.storage.local.set({ rustySquirrelConfig: { ...cfg, defaultDarkMode: nextDark } });
  } catch {}
});

dupScanBtn?.addEventListener('click', handleMainScanClick);
dupHeroScanBtn?.addEventListener('click', handleMainScanClick);
dupScanOtherBtn?.addEventListener('click', handleOtherFolderClick);
dupHeroOtherBtn?.addEventListener('click', handleOtherFolderClick);

dupFullRescanBtn?.addEventListener('click', async () => {
  dupNotice?.classList.add('hidden');
  dupConfirmBox?.classList.add('hidden');
  if (dupStatusMsg) dupStatusMsg.textContent = '';

  if (typeof window.showDirectoryPicker !== 'function') {
    if (dupNotice) {
      dupNotice.textContent = Boolean(navigator.brave) ? t('directNoticeBraveOff') : t('directNoticeUnsupported');
      dupNotice.classList.remove('hidden');
    }
    return;
  }

  let targetHandle = null;
  let targetIsMain = dupLastIsMainSyncedFolder;

  if (dupLastDirHandle) {
    try {
      let perm = await dupLastDirHandle.queryPermission?.({ mode: 'readwrite' });
      if (perm !== 'granted' && typeof dupLastDirHandle.requestPermission === 'function') {
        perm = await dupLastDirHandle.requestPermission({ mode: 'readwrite' });
      }
      if (perm === 'granted') targetHandle = dupLastDirHandle;
    } catch {
      targetHandle = null;
    }
  }

  if (!targetHandle) {
    try {
      const resolved = await resolveDirHandleForMainScan();
      targetHandle = resolved.dirHandle;
      targetIsMain = resolved.isMainSyncedFolder;
    } catch (err) {
      if (err?.name !== 'AbortError' && dupNotice) {
        dupNotice.textContent = err?.message || String(err);
        dupNotice.classList.remove('hidden');
      }
      return;
    }
  }

  await runDuplicateScanForHandle(targetHandle, {
    forceFullRescan: true,
    isMainSyncedFolder: targetIsMain,
  });
});

dupClearCacheBtn?.addEventListener('click', async () => {
  const sync = resolveDupScannerFolderSyncState();
  const targetKey = dupState.folderKey || (sync.hasSyncedMainFolder ? computeDupFolderScopeKey(sync.folderName, true) : '');
  if (!targetKey) return;
  await clearDupFolderCache(targetKey);
  dupState.cacheMeta = null;
  dupState.lastUndoDismissPairKeys = [];
  if (dupState.isRestoredSnapshot) {
    dupState = {
      folderKey: '',
      folderName: '',
      isMainSyncedFolder: false,
      isRestoredSnapshot: false,
      cacheMeta: null,
      totalFilesScanned: 0,
      exactGroups: [],
      resolutionGroups: [],
      rawVisualPairs: [],
      filesByPath: new Map(),
      dismissedPairs: dupState.dismissedPairs || [],
      lastUndoDismissPairKeys: [],
      activeTab: 'exact',
      selectedIds: new Set(),
      visibleLimit: DUP_PAGE_SIZE,
      filterQuery: '',
      sortBy: 'savings',
    };
  }
  syncUndoDismissButton();
  renderDupCacheBar();
  renderDupResults();
  if (dupStatusMsg) dupStatusMsg.textContent = t('dupCacheCleared');
});

dupFilterInput?.addEventListener('input', () => {
  dupState.filterQuery = dupFilterInput.value || '';
  dupState.visibleLimit = DUP_PAGE_SIZE;
  renderDupResults();
});
dupSortSelect?.addEventListener('change', () => {
  dupState.sortBy = dupSortSelect.value || 'savings';
  renderDupResults();
});
dupLoadMoreBtn?.addEventListener('click', () => {
  dupState.visibleLimit = (dupState.visibleLimit || DUP_PAGE_SIZE) + DUP_PAGE_SIZE;
  renderDupResults();
});
dupShowAllBtn?.addEventListener('click', () => {
  dupState.visibleLimit = 100000;
  renderDupResults();
});
dupTabExact?.addEventListener('click', () => {
  dupState.activeTab = 'exact';
  dupState.visibleLimit = DUP_PAGE_SIZE;
  renderDupResults();
});
dupTabRes?.addEventListener('click', () => {
  dupState.activeTab = 'resolution';
  dupState.visibleLimit = DUP_PAGE_SIZE;
  renderDupResults();
});
dupTabDismissed?.addEventListener('click', () => {
  dupState.activeTab = 'dismissed';
  dupState.visibleLimit = DUP_PAGE_SIZE;
  renderDupResults();
});
dupUndoDismissBtn?.addEventListener('click', () => {
  undoLastDismiss();
});
dupRestoreAllBtn?.addEventListener('click', () => {
  restoreAllDismissedPairs();
});
function getFilteredAndVisibleDupGroups(activeGroups) {
  const all = Array.isArray(activeGroups) ? activeGroups : [];
  const query = String(dupState.filterQuery || '').trim().toLowerCase();
  const filteredGroups = query
    ? all.filter((grp) => {
        if (grp.sha256 && grp.sha256.toLowerCase().includes(query)) return true;
        return (grp.files || []).some(
          (f) =>
            String(f.name || '').toLowerCase().includes(query) ||
            String(f.relativePath || '').toLowerCase().includes(query)
        );
      })
    : [...all];

  const sortBy = dupState.sortBy || 'savings';
  if (sortBy === 'copies') {
    filteredGroups.sort((a, b) => b.files.length - a.files.length || getGroupReclaimBytes(b) - getGroupReclaimBytes(a));
  } else if (sortBy === 'name') {
    filteredGroups.sort((a, b) => String(a.files[0]?.name || '').localeCompare(String(b.files[0]?.name || '')));
  } else {
    filteredGroups.sort((a, b) => getGroupReclaimBytes(b) - getGroupReclaimBytes(a) || b.files.length - a.files.length);
  }

  const limit = Math.max(DUP_PAGE_SIZE, dupState.visibleLimit || DUP_PAGE_SIZE);
  const visibleGroups = filteredGroups.slice(0, limit);
  const visibleRedundantCount = visibleGroups.reduce(
    (sum, grp) => sum + Math.max(0, (grp.files?.length || 0) - 1),
    0
  );
  return {
    filteredGroups,
    visibleGroups,
    visibleRedundantCount,
    isSubset: visibleGroups.length < all.length,
  };
}

dupSelectAutoBtn?.addEventListener('click', () => {
  if (dupState.isRestoredSnapshot || dupState.activeTab === 'dismissed') return;
  const activeGroups = dupState.activeTab === 'exact' ? dupState.exactGroups : dupState.resolutionGroups;
  const { visibleGroups } = getFilteredAndVisibleDupGroups(activeGroups);
  for (const grp of visibleGroups) {
    const keepId = grp.keepFileId || grp.files[0]?.id;
    for (const f of grp.files) {
      if (f.id === keepId) dupState.selectedIds.delete(f.id);
      else dupState.selectedIds.add(f.id);
    }
  }
  sanitizeDupSelection();
  dupConfirmBox?.classList.add('hidden');
  renderDupResults();
});
dupClearSelBtn?.addEventListener('click', () => {
  dupState.selectedIds.clear();
  closeDeleteConfirmOverlay();
  renderDupResults();
});
dupFabClearBtn?.addEventListener('click', () => {
  dupState.selectedIds.clear();
  closeDeleteConfirmOverlay();
  renderDupResults();
});
dupDeleteBtn?.addEventListener('click', openDeleteConfirmOverlay);
dupFabDeleteBtn?.addEventListener('click', openDeleteConfirmOverlay);
dupConfirmCancelBtn?.addEventListener('click', closeDeleteConfirmOverlay);
dupConfirmBox?.addEventListener('click', (ev) => {
  if (ev.target === dupConfirmBox) closeDeleteConfirmOverlay();
});
dupConfirmOkBtn?.addEventListener('click', async () => {
  if (dupState.isRestoredSnapshot) return;
  const isEn = getLang() === 'en';
  const fileMap = new Map();
  for (const g of getAllDupGroups()) for (const f of g.files) fileMap.set(f.id, f);
  const deleted = new Set();
  const deletedPaths = [];
  let freed = 0;
  for (const id of Array.from(dupState.selectedIds)) {
    const f = fileMap.get(id);
    if (!f?.parentDirHandle) continue;
    try {
      await f.parentDirHandle.removeEntry(f.name);
      deleted.add(id);
      if (f.relativePath) deletedPaths.push(f.relativePath);
      freed += f.sizeBytes;
    } catch {
      // Continue deleting remaining selected files
    }
  }
  for (const id of deleted) dupState.selectedIds.delete(id);
  dupState.exactGroups = dupState.exactGroups
    .map((g) => {
      const rem = g.files.filter((f) => !deleted.has(f.id));
      if (rem.length < 2) return null;
      return { ...g, keepFileId: rem.some((f) => f.id === g.keepFileId) ? g.keepFileId : rem[0].id, files: rem };
    })
    .filter(Boolean);
  dupState.resolutionGroups = dupState.resolutionGroups
    .map((g) => {
      const rem = g.files.filter((f) => !deleted.has(f.id));
      if (rem.length < 2) return null;
      return { ...g, keepFileId: rem.some((f) => f.id === g.keepFileId) ? g.keepFileId : rem[0].id, files: rem };
    })
    .filter(Boolean);
  dupState.totalFilesScanned = Math.max(0, dupState.totalFilesScanned - deleted.size);
  if (deletedPaths.length > 0) {
    const delSet = new Set(deletedPaths);
    for (const p of delSet) dupState.filesByPath.delete(p);
    dupState.rawVisualPairs = (dupState.rawVisualPairs || []).filter(
      (pair) => !delSet.has(pair.pathA) && !delSet.has(pair.pathB)
    );
    const prunedDismissed = pruneDismissedPairsForDeletedPaths(dupState.dismissedPairs, deletedPaths);
    dupState.dismissedPairs = prunedDismissed.remaining;
    if (prunedDismissed.removedPairKeys.length > 0) {
      await deleteDismissedVisualPairs(prunedDismissed.removedPairKeys);
    }
  }
  dupState.lastUndoDismissPairKeys = [];
  syncUndoDismissButton();

  if (dupState.folderKey && deletedPaths.length > 0 && dupState.cacheMeta) {
    const pruned = pruneDeletedPathsFromFolderSnapshot(dupState.cacheMeta, deletedPaths);
    const updatedSnap = {
      ...pruned,
      totalFilesScanned: dupState.totalFilesScanned,
      exactGroups: serializeExactGroupsForSnapshot(dupState.exactGroups),
      resolutionGroups: serializeResolutionGroupsForSnapshot(dupState.resolutionGroups),
    };
    dupState.cacheMeta = updatedSnap;
    await deleteDupCachePathsAndUpdateSnapshot(dupState.folderKey, deletedPaths, updatedSnap);
    renderDupCacheBar();
  }

  closeDeleteConfirmOverlay();
  if (deleted.size > 0 && dupLightbox && !dupLightbox.classList.contains('hidden')) {
    closeLightbox();
  }
  if (dupStatusMsg) {
    dupStatusMsg.textContent = isEn
      ? \`Deleted \${deleted.size} verified duplicate file(s) (\${dupFmtBytes(freed)} freed) and synced local index.\`
      : \`Berhasil menghapus \${deleted.size} file duplikat terverifikasi (\${dupFmtBytes(freed)} dibebaskan) & memperbarui indeks lokal.\`;
  }
  renderDupResults();
});

async function refreshDirectFolderState() {
  const [stored, extStatus] = await Promise.all([
    chrome.storage.local.get(DIRECT_FOLDER_META_KEY),
    loadExtDirHandleStatus(),
  ]);
  currentExtHasHandle = Boolean(extStatus.hasHandle);
  currentExtFolderGranted = Boolean(extStatus.granted);
  currentDirectFolderMeta = stored?.[DIRECT_FOLDER_META_KEY] || null;
  if (!currentDirectFolderMeta && extStatus.name) {
    currentDirectFolderMeta = { name: extStatus.name, source: 'extension', updatedAt: '' };
  }
  if (currentExtFolderGranted) {
    try {
      const handle = await loadExtDirHandle();
      if (handle) {
        const enriched = await inspectAndVerifyDirectFolderHandle(handle, currentDirectFolderMeta);
        const changed =
          !currentDirectFolderMeta ||
          currentDirectFolderMeta.verifiedOsPath !== enriched.verifiedOsPath ||
          currentDirectFolderMeta.subfolderCount !== enriched.subfolderCount ||
          currentDirectFolderMeta.fileCount !== enriched.fileCount ||
          JSON.stringify(currentDirectFolderMeta.sampleEntries || []) !== JSON.stringify(enriched.sampleEntries || []);
        currentDirectFolderMeta = enriched;
        if (changed) {
          await chrome.storage.local.set({ [DIRECT_FOLDER_META_KEY]: enriched });
        }
      }
    } catch {}
  } else if (!detectedBrowserDownloadsRoot) {
    const dlItems = await queryRecentDownloadItems();
    if (dlItems.length > 0) {
      detectedBrowserDownloadsRoot = extractDownloadsBaseDirFromPaths(dlItems.map((it) => it.filename).filter(Boolean));
    }
  }
  syncDupScannerFolderButtons();
}

async function initScannerPage() {
  try {
    const stored = await chrome.storage.local.get('rustySquirrelConfig');
    const cfg = stored?.rustySquirrelConfig || {};
    if (typeof cfg.defaultDarkMode === 'boolean') {
      document.documentElement.classList.toggle('dark', cfg.defaultDarkMode);
    }
    if (cfg.downloadMode) currentDownloadMode = cfg.downloadMode;
    if (cfg.baseFolder) currentBaseFolder = cfg.baseFolder;
    applyLanguage(cfg.language || activeLang);
  } catch {
    applyLanguage(activeLang);
  }
  await refreshDirectFolderState();
  await restoreLastDupSnapshotForMainFolder();
}

chrome.storage?.onChanged?.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (changes.rustySquirrelConfig?.newValue) {
    const cfg = changes.rustySquirrelConfig.newValue;
    if (typeof cfg.defaultDarkMode === 'boolean') {
      document.documentElement.classList.toggle('dark', cfg.defaultDarkMode);
    }
    if (cfg.downloadMode) currentDownloadMode = cfg.downloadMode;
    if (cfg.baseFolder) currentBaseFolder = cfg.baseFolder;
    if (cfg.language) applyLanguage(cfg.language);
    else syncDupScannerFolderButtons();
  }
  if (changes[DIRECT_FOLDER_META_KEY]) {
    refreshDirectFolderState().then(() => restoreLastDupSnapshotForMainFolder());
  }
});

initScannerPage();
`;

  return {
    scannerHtml,
    scannerCss,
    scannerJs,
  };
}
