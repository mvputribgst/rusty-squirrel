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
          </div>
        </div>

        <div id="dupConfirmBox" class="confirm-bar hidden" role="alertdialog" aria-live="assertive">
          <span id="dupConfirmText"></span>
          <div class="confirm-actions">
            <button id="dupConfirmCancelBtn" type="button" class="btn-secondary" data-i18n="dupCancel">${isEn ? 'Cancel' : 'Batal'}</button>
            <button id="dupConfirmOkBtn" type="button" class="btn-danger" data-i18n="dupConfirmOk">${isEn ? 'Confirm Delete' : 'Ya, Hapus Permanen'}</button>
          </div>
        </div>

        <div class="list-meta-bar">
          <span id="dupStatusMsg" class="status-msg" role="status" aria-live="polite"></span>
          <span id="dupPageSummary" class="page-summary mono-num"></span>
        </div>

        <div id="dupList" class="dup-list"></div>

        <div id="dupLoadMoreWrap" class="load-more-bar hidden">
          <button id="dupLoadMoreBtn" type="button" class="btn-secondary"></button>
          <button id="dupShowAllBtn" type="button" class="btn-ghost"></button>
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
          <div class="lightbox-titles">
            <strong id="dupLightboxTitle"></strong>
            <span id="dupLightboxMeta" class="mono-num"></span>
          </div>
          <button id="dupLightboxCloseBtn" type="button" class="btn-ghost" data-i18n="lightboxClose">${isEn ? 'Close' : 'Tutup'}</button>
        </div>
        <div id="dupLightboxMedia" class="lightbox-media"></div>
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
  padding: 20px 24px 48px;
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

.confirm-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  margin-bottom: 12px;
  border-radius: 12px;
  border: 1px solid var(--warn-border);
  background: var(--warn-bg);
  color: var(--warn);
  font-size: 13px;
  font-weight: 600;
}
.confirm-actions {
  display: flex;
  align-items: center;
  gap: 8px;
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
.status-msg {
  font-size: 12.5px;
  color: var(--keep);
  font-weight: 500;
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
  width: min(920px, 100%);
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface);
  overflow: hidden;
}
.lightbox-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--border);
}
.lightbox-titles {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.lightbox-titles strong {
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lightbox-titles span {
  font-size: 12px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lightbox-media {
  padding: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg);
  overflow: auto;
  min-height: 240px;
}
.lightbox-media img,
.lightbox-media video {
  max-width: 100%;
  max-height: 70vh;
  border-radius: 10px;
  display: block;
}

@media (max-width: 860px) {
  .topbar-inner { padding: 12px 16px; flex-wrap: wrap; gap: 12px; }
  .workspace { padding: 16px 16px 36px; }
  .empty-pillars { grid-template-columns: 1fr; }
  .kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .kpi-item:nth-child(2) { border-right: none; }
  .kpi-item:nth-child(1), .kpi-item:nth-child(2) { border-bottom: 1px solid var(--border); }
  .sticky-toolbar { position: static; }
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
    dupConfirmOk: 'Ya, Hapus Permanen',
    footerPrivacy: '100% lokal & privat — tidak ada file yang keluar dari browser Anda',
    lightboxClose: 'Tutup',
    lightboxNoHandle: 'Pratinjau penuh tersedia setelah pindai langsung selesai (bukan snapshot tersimpan).',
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
    dupConfirmOk: 'Confirm Delete',
    footerPrivacy: '100% local & private — zero files leave your browser',
    lightboxClose: 'Close',
    lightboxNoHandle: 'Full preview is available after running a live scan (not on restored snapshots).',
  },
};

const EXT_FS_DB_NAME = 'rusty_squirrel_ext_fs_v1';
const EXT_FS_STORE_NAME = 'handles';
const EXT_FS_HANDLE_KEY = 'targetDir';
const DIRECT_FOLDER_META_KEY = 'rustySquirrelDirectFolderMeta';

const DUP_CACHE_DB_NAME = 'rusty_squirrel_dup_cache_v1';
const DUP_CACHE_DB_VERSION = 1;
const DUP_CACHE_FILES_STORE = 'files';
const DUP_CACHE_FOLDERS_STORE = 'folders';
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
const dupFilterInput = document.getElementById('dupFilterInput');
const dupSortSelect = document.getElementById('dupSortSelect');
const dupSelectAutoBtn = document.getElementById('dupSelectAutoBtn');
const dupClearSelBtn = document.getElementById('dupClearSelBtn');
const dupDeleteBtn = document.getElementById('dupDeleteBtn');
const dupConfirmBox = document.getElementById('dupConfirmBox');
const dupConfirmText = document.getElementById('dupConfirmText');
const dupConfirmCancelBtn = document.getElementById('dupConfirmCancelBtn');
const dupConfirmOkBtn = document.getElementById('dupConfirmOkBtn');
const dupStatusMsg = document.getElementById('dupStatusMsg');
const dupPageSummary = document.getElementById('dupPageSummary');
const dupList = document.getElementById('dupList');
const dupLoadMoreWrap = document.getElementById('dupLoadMoreWrap');
const dupLoadMoreBtn = document.getElementById('dupLoadMoreBtn');
const dupShowAllBtn = document.getElementById('dupShowAllBtn');
const dupLightbox = document.getElementById('dupLightbox');
const dupLightboxTitle = document.getElementById('dupLightboxTitle');
const dupLightboxMeta = document.getElementById('dupLightboxMeta');
const dupLightboxMedia = document.getElementById('dupLightboxMedia');
const dupLightboxCloseBtn = document.getElementById('dupLightboxCloseBtn');

let activeLang = document.documentElement.lang === 'en' ? 'en' : 'id';
let currentDirectFolderMeta = null;
let currentExtHasHandle = false;
let currentExtFolderGranted = false;
let dupActiveObjectUrls = [];
let dupLightboxTempUrl = null;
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
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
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

function closeLightbox() {
  if (dupLightboxTempUrl) {
    try { URL.revokeObjectURL(dupLightboxTempUrl); } catch {}
    dupLightboxTempUrl = null;
  }
  if (dupLightboxMedia) dupLightboxMedia.textContent = '';
  dupLightbox?.classList.add('hidden');
}

async function openFileLightbox(file) {
  if (!dupLightbox || !dupLightboxTitle || !dupLightboxMeta || !dupLightboxMedia) return;
  closeLightbox();
  dupLightboxTitle.textContent = file.name || file.relativePath;
  const parts = [file.relativePath];
  if (file.width && file.height) parts.push(\`\${file.width}×\${file.height}\`);
  parts.push(dupFmtBytes(file.sizeBytes || 0));
  dupLightboxMeta.textContent = parts.join(' · ');
  dupLightbox.classList.remove('hidden');

  if (!file.fileHandle) {
    const note = document.createElement('p');
    note.className = 'meta-muted';
    note.textContent = t('lightboxNoHandle');
    dupLightboxMedia.appendChild(note);
    return;
  }
  try {
    const blob = await file.fileHandle.getFile();
    const url = URL.createObjectURL(blob);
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

dupLightboxCloseBtn?.addEventListener('click', closeLightbox);
dupLightbox?.addEventListener('click', (ev) => {
  if (ev.target === dupLightbox) closeLightbox();
});
window.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && !dupLightbox?.classList.contains('hidden')) {
    closeLightbox();
  }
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
  if (dupState.isRestoredSnapshot) parts.push(isEn ? 'Saved snapshot' : 'Snapshot tersimpan');
  if (dupCacheInfoText) dupCacheInfoText.textContent = parts.join(' · ');
}

function renderDupResults() {
  if (!dupResultsArea || !dupList) return;
  const hasWorkspaceData = Boolean(dupState.folderName);
  dupEmptyHero?.classList.toggle('hidden', hasWorkspaceData);
  dupResultsArea.classList.toggle('hidden', !hasWorkspaceData);
  if (!hasWorkspaceData) return;

  const isEn = getLang() === 'en';
  const isSnapshot = Boolean(dupState.isRestoredSnapshot);
  if (dupState.selectedIds.size === 0 || isSnapshot) {
    dupConfirmBox?.classList.add('hidden');
  }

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

  const activeGroups = dupState.activeTab === 'exact' ? dupState.exactGroups : dupState.resolutionGroups;
  const query = String(dupState.filterQuery || '').trim().toLowerCase();
  let filteredGroups = query
    ? activeGroups.filter((grp) => {
        if (grp.sha256 && grp.sha256.toLowerCase().includes(query)) return true;
        return grp.files.some(
          (f) =>
            String(f.name || '').toLowerCase().includes(query) ||
            String(f.relativePath || '').toLowerCase().includes(query)
        );
      })
    : [...activeGroups];

  const sortBy = dupState.sortBy || 'savings';
  if (sortBy === 'copies') {
    filteredGroups.sort((a, b) => b.files.length - a.files.length || getGroupReclaimBytes(b) - getGroupReclaimBytes(a));
  } else if (sortBy === 'name') {
    filteredGroups.sort((a, b) => String(a.files[0]?.name || '').localeCompare(String(b.files[0]?.name || '')));
  } else {
    filteredGroups.sort((a, b) => getGroupReclaimBytes(b) - getGroupReclaimBytes(a) || b.files.length - a.files.length);
  }

  if (dupSelectAutoBtn) {
    dupSelectAutoBtn.classList.toggle('hidden', activeGroups.length === 0 || isSnapshot);
    dupSelectAutoBtn.textContent =
      dupState.activeTab === 'exact'
        ? isEn ? 'Select Redundant Copies' : 'Pilih Salinan Duplikat'
        : isEn ? 'Select Lower-Res Copies' : 'Pilih Resolusi Lebih Rendah';
  }
  if (dupClearSelBtn) dupClearSelBtn.classList.toggle('hidden', dupState.selectedIds.size === 0 || isSnapshot);
  if (dupDeleteBtn) {
    dupDeleteBtn.classList.toggle('hidden', dupState.selectedIds.size === 0 || isSnapshot);
    dupDeleteBtn.textContent = isEn
      ? \`Delete (\${dupState.selectedIds.size} · \${dupFmtBytes(selBytes)})\`
      : \`Hapus (\${dupState.selectedIds.size} · \${dupFmtBytes(selBytes)})\`;
  }

  if (isSnapshot && dupStatusMsg && dupState.cacheMeta?.scannedAt) {
    const ts = formatDupTimestamp(dupState.cacheMeta.scannedAt);
    dupStatusMsg.textContent = isEn
      ? \`Showing saved snapshot (\${ts}). Click Scan to quickly verify live files before deleting.\`
      : \`Menampilkan snapshot tersimpan (\${ts}). Klik Pindai untuk verifikasi cepat sebelum menghapus.\`;
  }

  if (dupFilterInput) {
    dupFilterInput.placeholder = isEn
      ? 'Filter by filename, account, or folder...'
      : 'Cari nama file, akun, atau folder...';
    if (dupFilterInput.value !== (dupState.filterQuery || '')) {
      dupFilterInput.value = dupState.filterQuery || '';
    }
  }
  if (dupSortSelect && dupSortSelect.value !== sortBy) {
    dupSortSelect.value = sortBy;
  }

  const limit = Math.max(DUP_PAGE_SIZE, dupState.visibleLimit || DUP_PAGE_SIZE);
  const visibleGroups = filteredGroups.slice(0, limit);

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

  visibleGroups.forEach((grp, idx) => {
    const card = document.createElement('div');
    card.className = 'dup-group';

    const head = document.createElement('div');
    head.className = 'dup-group-head';
    const left = document.createElement('strong');
    const reclaimBytes = getGroupReclaimBytes(grp);
    left.textContent =
      dupState.activeTab === 'exact'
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
    const right = document.createElement('span');
    right.className = 'mono-num';
    right.textContent =
      dupState.activeTab === 'exact'
        ? \`\${dupFmtBytes(grp.sizeBytes)} each · save \${dupFmtBytes(reclaimBytes)} · SHA \${String(grp.sha256 || '').slice(0, 8)}\`
        : \`dHash \${grp.maxHammingDist}/64 · save \${dupFmtBytes(reclaimBytes)}\`;
    head.appendChild(left);
    head.appendChild(right);
    card.appendChild(head);

    for (const file of grp.files) {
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

      const thumbBtn = document.createElement('button');
      thumbBtn.type = 'button';
      thumbBtn.className = 'dup-thumb-btn';
      thumbBtn.title = isEn ? 'Inspect preview' : 'Lihat pratinjau penuh';
      thumbBtn.addEventListener('click', () => openFileLightbox(file));

      if (file.previewUrl) {
        const img = document.createElement('img');
        img.src = file.previewUrl;
        img.alt = file.name;
        img.loading = 'lazy';
        img.className = 'dup-thumb';
        thumbBtn.appendChild(img);
      } else {
        const fallback = document.createElement('span');
        fallback.className = 'dup-thumb-fallback';
        fallback.textContent = file.kind === 'video' ? 'VID' : 'IMG';
        thumbBtn.appendChild(fallback);
        if (file.fileHandle) {
          generateLazyDupThumb(file).then((url) => {
            if (!url || !fallback.isConnected) return;
            const img = document.createElement('img');
            img.src = url;
            img.alt = file.name;
            img.loading = 'lazy';
            img.className = 'dup-thumb';
            fallback.replaceWith(img);
          });
        }
      }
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
          : dupState.activeTab === 'resolution'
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

      if (!isKeep && !isSnapshot) {
        const actions = document.createElement('div');
        actions.className = 'dup-row-actions';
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
        row.appendChild(actions);
      }

      card.appendChild(row);
    }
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
  const snapshot = await loadDupFolderSnapshotOnly(folderKey);
  if (!snapshot) {
    renderDupCacheBar();
    renderDupResults();
    return;
  }
  if (!dupState.folderName) {
    const exactGroups = Array.isArray(snapshot.exactGroups) ? snapshot.exactGroups : [];
    const resolutionGroups = Array.isArray(snapshot.resolutionGroups) ? snapshot.resolutionGroups : [];
    dupState = {
      folderKey,
      folderName: snapshot.folderName || sync.folderName,
      isMainSyncedFolder: true,
      isRestoredSnapshot: true,
      cacheMeta: snapshot,
      totalFilesScanned: snapshot.totalFilesScanned || 0,
      exactGroups,
      resolutionGroups,
      activeTab: exactGroups.length > 0 ? 'exact' : resolutionGroups.length > 0 ? 'resolution' : 'exact',
      selectedIds: new Set(),
      visibleLimit: DUP_PAGE_SIZE,
      filterQuery: '',
      sortBy: 'savings',
    };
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

    const { cachedByPath, snapshot: priorSnapshot } = await loadDupFolderCache(folderKey);
    const files = [];
    await walkDirectoryForMedia(dirHandle, '', files, (count) => {
      setDupProgress(true, isEn ? \`Listing media files (\${count})...\` : \`Membaca file media (\${count})...\`, 18);
    });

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

    const parent = new Map(visualCands.map((f) => [f.id, f.id]));
    const findRoot = (id) => {
      let c = id;
      while (parent.get(c) !== c) c = parent.get(c);
      return c;
    };
    for (const pair of visualMatchRes.matchedPairs) {
      const a = visualCandByPath.get(pair.pathA);
      const b = visualCandByPath.get(pair.pathB);
      if (!a || !b) continue;
      const ra = findRoot(a.id);
      const rb = findRoot(b.id);
      if (ra !== rb) parent.set(rb, ra);
    }

    const clusters = new Map();
    for (const c of visualCands) {
      const r = findRoot(c.id);
      if (!clusters.has(r)) clusters.set(r, []);
      clusters.get(r).push(c);
    }
    const resolutionGroups = [];
    for (const list of clusters.values()) {
      if (list.length < 2) continue;
      const ordered = [...list].sort((a, b) => (b.width * b.height) - (a.width * a.height) || b.sizeBytes - a.sizeBytes);
      let simSum = 0;
      let cnt = 0;
      let worstH = 0;
      for (let i = 0; i < ordered.length; i++) {
        for (let j = i + 1; j < ordered.length; j++) {
          const st =
            visualMatchRes.pairStatsByIdKey.get(\`\${ordered[i].id}::\${ordered[j].id}\`) ||
            visualMatchRes.pairStatsByIdKey.get(\`\${ordered[j].id}::\${ordered[i].id}\`);
          if (st) { simSum += st.similarityPct; cnt++; worstH = Math.max(worstH, st.maxHammingDist); }
        }
      }
      const resSet = new Set(ordered.map((f) => \`\${f.width}x\${f.height}\`));
      resolutionGroups.push({
        keepFileId: ordered[0].id,
        hasDifferentResolutions: resSet.size > 1,
        highestRes: \`\${ordered[0].width}×\${ordered[0].height}\`,
        matchSimilarityPct: cnt > 0 ? Number((simSum / cnt).toFixed(1)) : 99.0,
        maxHammingDist: worstH,
        files: ordered,
      });
    }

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
    dupState = {
      folderKey,
      folderName: dirHandle.name,
      isMainSyncedFolder,
      isRestoredSnapshot: false,
      cacheMeta: nextSnapshot,
      totalFilesScanned: files.length,
      exactGroups,
      resolutionGroups,
      activeTab: exactGroups.length > 0 ? 'exact' : resolutionGroups.length > 0 ? 'resolution' : 'exact',
      selectedIds: new Set(),
      visibleLimit: DUP_PAGE_SIZE,
      filterQuery: '',
      sortBy: dupState.sortBy || 'savings',
    };
    setDupProgress(false, '', 100);
    renderDupCacheBar();
    if (dupStatusMsg) {
      const prunedPart =
        cachePart.removedPaths.length > 0
          ? isEn
            ? \`, \${cachePart.removedPaths.length} pruned\`
            : \`, \${cachePart.removedPaths.length} dihapus dari indeks\`
          : '';
      dupStatusMsg.textContent = forceFullRescan
        ? isEn
          ? \`Full rescan complete in \${elapsedSec}s (\${files.length} media re-verified & indexed).\`
          : \`Pindai penuh selesai dalam \${elapsedSec} dtk (\${files.length} media diverifikasi ulang & diindeks).\`
        : isEn
          ? \`Scan complete in \${elapsedSec}s · \${cachePart.unchangedPaths.size} reused from cache, \${cachePart.changedOrNewPaths.size} new/changed\${prunedPart}.\`
          : \`Pindai selesai dalam \${elapsedSec} dtk · \${cachePart.unchangedPaths.size} dari cache, \${cachePart.changedOrNewPaths.size} baru/berubah\${prunedPart}.\`;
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
        const meta = {
          name: dirHandle.name || sync.folderName || 'RustySquirrel',
          source: 'extension',
          updatedAt: new Date().toISOString(),
        };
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
      activeTab: 'exact',
      selectedIds: new Set(),
      visibleLimit: DUP_PAGE_SIZE,
      filterQuery: '',
      sortBy: 'savings',
    };
  }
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
dupSelectAutoBtn?.addEventListener('click', () => {
  if (dupState.isRestoredSnapshot) return;
  const activeGroups = dupState.activeTab === 'exact' ? dupState.exactGroups : dupState.resolutionGroups;
  for (const grp of activeGroups) {
    for (const f of grp.files) {
      if (f.id === grp.keepFileId) dupState.selectedIds.delete(f.id);
      else dupState.selectedIds.add(f.id);
    }
  }
  sanitizeDupSelection();
  dupConfirmBox?.classList.add('hidden');
  renderDupResults();
});
dupClearSelBtn?.addEventListener('click', () => {
  dupState.selectedIds.clear();
  dupConfirmBox?.classList.add('hidden');
  renderDupResults();
});
dupDeleteBtn?.addEventListener('click', () => {
  if (dupState.isRestoredSnapshot) return;
  if (dupState.selectedIds.size === 0 || !dupConfirmBox || !dupConfirmText) return;
  const isEn = getLang() === 'en';
  dupConfirmText.textContent = isEn
    ? \`Permanently delete \${dupState.selectedIds.size} verified duplicate file(s) from "\${dupState.folderName}"?\`
    : \`Hapus permanen \${dupState.selectedIds.size} file duplikat terverifikasi dari "\${dupState.folderName}"?\`;
  dupConfirmBox.classList.remove('hidden');
});
dupConfirmCancelBtn?.addEventListener('click', () => {
  dupConfirmBox?.classList.add('hidden');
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

  dupConfirmBox?.classList.add('hidden');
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
  syncDupScannerFolderButtons();
}

async function initScannerPage() {
  try {
    const stored = await chrome.storage.local.get('rustySquirrelConfig');
    const cfg = stored?.rustySquirrelConfig || {};
    if (typeof cfg.defaultDarkMode === 'boolean') {
      document.documentElement.classList.toggle('dark', cfg.defaultDarkMode);
    }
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
    if (cfg.language) applyLanguage(cfg.language);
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
