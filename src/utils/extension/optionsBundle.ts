import type { FolderSettings } from "../rustEngine.ts";

export interface BuildOptionsFilesParams {
  settings: FolderSettings;
  lang: "id" | "en";
  isEn: boolean;
  defaultConfigJson: string;
}

export interface OptionsFileBundle {
  optionsHtml: string;
  optionsCss: string;
  optionsJs: string;
}

export function buildOptionsFiles({
  settings,
  lang,
  isEn,
  defaultConfigJson,
}: BuildOptionsFilesParams): OptionsFileBundle {
  const optionsHtml = `<!doctype html>
<html lang="${lang}" class="${settings.defaultDarkMode ? 'dark' : ''}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${isEn ? 'Settings — Rusty Squirrel' : 'Pengaturan — Rusty Squirrel'}</title>
    <link rel="stylesheet" href="options.css" />
  </head>
  <body>
    <div class="shell">
      <header class="hero">
        <div class="hero-brand">
          <img src="icons/icon128.png" alt="Rusty Squirrel Logo" width="48" height="48" class="hero-icon" />
          <div>
            <h1 data-i18n="title">Pengaturan Rusty Squirrel</h1>
            <p data-i18n="subtitle">Atur bahasa, folder simpan otomatis, format nama file, dan opsi default Postingan Tersimpan secara 100% lokal di browser Anda.</p>
          </div>
        </div>
        <button id="themeBtn" type="button" class="btn-secondary" data-i18n="toggleTheme">Ubah Tema</button>
      </header>
      <p class="brand-glossary" data-i18n="brandGlossary">Stash = memungut (satuan) · Hoard = mengumpulkan (massal) · Forage = memilah satu per satu · Folder rapi: RustySquirrel / username / Posts, Reels, Stories, Highlights</p>

      <form id="settingsForm" class="card-stack">
        <section class="glass-card">
          <h2 data-i18n="langSection">Bahasa & Tampilan</h2>
          <div class="field">
            <label for="language" data-i18n="languageLabel">Bahasa Antarmuka (Popup, Pengaturan & Dock)</label>
            <select id="language" name="language">
              <option value="id">Bahasa Indonesia</option>
              <option value="en">English</option>
            </select>
          </div>
          <div class="toggle-grid">
            <label class="toggle-row">
              <span>
                <strong data-i18n="darkModeTitle">Mode gelap default</strong>
                <small data-i18n="darkModeDesc">Gunakan tampilan gelap di popup & halaman pengaturan</small>
              </span>
              <input id="defaultDarkMode" type="checkbox" />
            </label>
          </div>
        </section>

        <section class="glass-card">
          <h2 data-i18n="folderSection">Folder Simpan Otomatis</h2>
          <div class="field">
            <label for="baseFolder" data-i18n="baseFolderLabel">Folder utama di dalam Downloads</label>
            <input id="baseFolder" name="baseFolder" type="text" placeholder="RustySquirrel" autocomplete="off" />
            <small id="baseFolderError" class="error-text hidden"></small>
          </div>

          <div class="field">
            <label for="downloadMode" data-i18n="downloadModeLabel">Mode Unduhan (Opsional)</label>
            <select id="downloadMode" name="downloadMode">
              <option value="browser" data-i18n="modeBrowser">Standar Browser — Unduhan Chrome/Brave biasa (Default)</option>
              <option value="direct_folder" data-i18n="modeDirectFolder">Tulis Langsung ke Folder — Lewati dialog Save As sepenuhnya</option>
              <option value="zip_bundle" data-i18n="modeZipBundle">Bundel 1 File .zip — Gabungkan batch agar dialog muncul 1x saja</option>
            </select>
            <small id="downloadModeHint" class="hint-text"></small>
            <div id="directFolderPickerBox" class="direct-folder-card hidden">
              <div class="direct-folder-top">
                <div class="direct-folder-meta">
                  <span class="direct-folder-title-row">
                    <strong data-i18n="directFolderCardTitle">Folder Utama Langsung</strong>
                    <span id="directFolderBadge" class="direct-folder-badge"></span>
                  </span>
                  <small id="directFolderPathText" class="direct-folder-path"></small>
                </div>
                <div class="direct-folder-actions">
                  <button id="reconfirmDirectFolderBtn" type="button" class="btn-primary btn-sm hidden" data-i18n="directFolderReconfirmBtn">Izinkan Ulang</button>
                  <button id="pickDirectFolderBtn" type="button" class="btn-primary btn-sm" data-i18n="directFolderPickBtn">Pilih Folder</button>
                  <button id="resetDirectFolderBtn" type="button" class="btn-secondary btn-sm hidden" data-i18n="directFolderResetBtn">Reset</button>
                </div>
              </div>
              <div id="directFolderUrlBox" class="direct-folder-url-box hidden">
                <div class="direct-folder-url-row">
                  <code id="directFolderUrlCode" class="direct-folder-url-code"></code>
                  <div class="direct-folder-url-actions">
                    <button id="copyDirectFolderUrlBtn" type="button" class="btn-xs hidden">Salin URL</button>
                    <button id="revealDirectFolderBtn" type="button" class="btn-xs hidden">Buka di File Manager</button>
                    <button id="editDirectFolderPathBtn" type="button" class="btn-xs">Catat Path Lengkap</button>
                  </div>
                </div>
                <small id="directFolderContentsText" class="direct-folder-contents hidden"></small>
                <div id="directFolderManualRow" class="direct-folder-manual-row hidden">
                  <input id="directFolderManualInput" type="text" autocomplete="off" placeholder="C:\\Users\\Nama\\Downloads\\RustySquirrel atau /Users/nama/Downloads/RustySquirrel" />
                  <button id="saveDirectFolderManualBtn" type="button" class="btn-primary btn-xs">Simpan</button>
                  <button id="cancelDirectFolderManualBtn" type="button" class="btn-xs">Batal</button>
                </div>
                <small id="directFolderManualHint" class="direct-folder-contents hidden"></small>
              </div>
            </div>
            <div id="directFolderNotice" class="warn-box hidden"></div>
          </div>

          <div class="toggle-grid">
            <label class="toggle-row">
              <span>
                <strong data-i18n="groupUserTitle">Kelompokkan per username</strong>
                <small data-i18n="groupUserDesc">Buat subfolder berdasarkan nama akun Instagram</small>
              </span>
              <input id="groupByUsername" type="checkbox" />
            </label>
            <label class="toggle-row">
              <span>
                <strong data-i18n="groupCatTitle">Kelompokkan per kategori Instagram</strong>
                <small data-i18n="groupCatDesc">Pisahkan ke Posts, Reels, Stories, dan Highlights (konten Saved otomatis masuk kategori aslinya)</small>
              </span>
              <input id="groupByCategory" type="checkbox" />
            </label>
            <label class="toggle-row">
              <span>
                <strong data-i18n="groupHlTitle">Subfolder judul Highlight</strong>
                <small data-i18n="groupHlDesc">Simpan tiap koleksi Highlight di foldernya masing-masing</small>
              </span>
              <input id="groupHighlightSubfolder" type="checkbox" />
            </label>
          </div>
        </section>

        <section class="glass-card">
          <h2 data-i18n="namingSection">Penamaan & Kualitas File</h2>
          <div class="field-row">
            <div class="field">
              <label for="filenameTemplate" data-i18n="templateLabel">Format nama file</label>
              <select id="filenameTemplate" name="filenameTemplate">
                <option value="username_date_shortcode" data-i18n="tplUserDate">Username + Tanggal + Shortcode (Default)</option>
                <option value="date_shortcode" data-i18n="tplDateRes">Tanggal + Shortcode + Resolusi</option>
                <option value="username_shortcode" data-i18n="tplUserRes">Username + Shortcode + Resolusi</option>
                <option value="shortcode_only" data-i18n="tplShortRes">Shortcode + Resolusi</option>
              </select>
            </div>
            <div class="field">
              <label for="conflictAction" data-i18n="conflictLabel">Jika nama file sudah ada</label>
              <select id="conflictAction" name="conflictAction">
                <option value="uniquify" data-i18n="conflictUniquify">Tambah angka unik (Aman)</option>
                <option value="overwrite" data-i18n="conflictOverwrite">Timpa file lama</option>
              </select>
            </div>
          </div>

          <div class="toggle-grid">
            <label class="toggle-row">
              <span>
                <strong data-i18n="hdTitle">Selalu pilih resolusi HD tertinggi</strong>
                <small data-i18n="hdDesc">Otomatis memilih gambar & video MP4 non-blob resolusi asli</small>
              </span>
              <input id="alwaysSelectHighestHd" type="checkbox" />
            </label>
          </div>

          <div class="preview-box">
            <span class="preview-label" data-i18n="previewLabel">Pratinjau jalur simpan</span>
            <code id="pathPreview">Downloads/RustySquirrel/rusty.acorns/Posts/rusty.acorns_2026-12-11_DD9xK2pL8mQ.jpg</code>
            <div id="mainFolderUrlPreviewRow" class="preview-url-row hidden">
              <span id="mainFolderUrlPreviewLabel" class="preview-label">URL folder utama</span>
              <code id="mainFolderUrlPreview" class="preview-url"></code>
            </div>
          </div>
        </section>

        <section class="glass-card">
          <h2 data-i18n="savedSection">Default Hoard & Postingan Tersimpan (/saved/all-posts/)</h2>
          <div class="field">
            <label for="defaultSavedLimit" data-i18n="savedLimitLabel">Batas jumlah post Hoard default (0 = semua)</label>
            <input id="defaultSavedLimit" type="number" min="0" max="500" value="30" />
          </div>
          <div class="toggle-grid">
            <label class="toggle-row">
              <span>
                <strong data-i18n="autoUnsaveTitle">Aktifkan unsave otomatis di halaman Saved</strong>
                <small data-i18n="autoUnsaveDesc">Aktif secara default di /saved/ — hanya meng-unsave setelah semua slide selesai diunduh</small>
              </span>
              <input id="defaultAutoUnsave" type="checkbox" checked />
            </label>
            <label class="toggle-row">
              <span>
                <strong data-i18n="skipCollectionTitle">Pertahankan item di Collection (jangan di-unsave)</strong>
                <small data-i18n="skipCollectionDesc">Tetap mengunduh item yang masuk Collection, tapi membatalkan dialog konfirmasi 2 klik sehingga tidak ter-unsave</small>
              </span>
              <input id="skipCollectionUnsave" type="checkbox" />
            </label>
            <label class="toggle-row">
              <span>
                <strong data-i18n="skipVideoTitle">Lewati postingan video murni secara default</strong>
                <small data-i18n="skipVideoDesc">Melewati Reels & postingan yang isinya hanya video — carousel campuran foto + video tetap diunduh penuh dan postingan yang dilewati tidak akan di-unsave</small>
              </span>
              <input id="skipVideoOnlyPosts" type="checkbox" />
            </label>
            <label class="toggle-row">
              <span>
                <strong data-i18n="wheelSlideTitle">Geser slide carousel dengan scroll mouse &amp; swipe touchpad</strong>
                <small data-i18n="wheelSlideDesc">Saat kursor berada di atas media postingan multi-slide (Instagram, Threads, foto TikTok), scroll atas/bawah atau swipe 2 jari kiri/kanan di touchpad langsung menggeser slide. Scroll halaman tetap normal di slide pertama/terakhir.</small>
              </span>
              <input id="wheelSlideNavigation" type="checkbox" checked />
            </label>
          </div>
        </section>

        <div class="actions-bar">
          <span id="saveStatus" class="status-msg" role="status" aria-live="polite"></span>
          <div class="actions-btns">
            <button id="resetBtn" type="button" class="btn-secondary" data-i18n="resetBtn">Reset Default</button>
            <button id="saveBtn" type="submit" class="btn-primary" data-i18n="saveBtn">Simpan Pengaturan</button>
          </div>
        </div>
      </form>

      <div class="card-stack records-stack">
        <section class="glass-card" id="extraPlatformsCard">
          <h2 data-i18n="extraPlatformsSection">Platform Tambahan Opsional (Khusus Stash)</h2>
          <p class="section-sub" data-i18n="extraPlatformsSub" style="margin-bottom: 12px;">Aktifkan izin situs secara terpisah agar Rusty tetap 100% minimal untuk pengguna Instagram saja. Izin dapat dicabut kapan saja.</p>
          <div class="toggle-grid">
            <label class="toggle-row">
              <span>
                <strong data-i18n="waStatusTitle">WhatsApp Web Status (web.whatsapp.com)</strong>
                <small data-i18n="waStatusDesc">Tampilkan dock Rusty · WA Status saat membuka Status foto/video — tersimpan ke Downloads/RustySquirrel/WhatsApp/&lt;Kontak&gt;/Status/</small>
              </span>
              <input id="toggleWaStatus" type="checkbox" />
            </label>
            <label class="toggle-row">
              <span>
                <strong data-i18n="fbMediaTitle">Facebook Stories &amp; Reels (facebook.com)</strong>
                <small data-i18n="fbMediaDesc">Tampilkan dock Rusty · FB Story &amp; FB Reels untuk Stash foto/video asli — tersimpan ke Downloads/RustySquirrel/Facebook/&lt;Akun&gt;/Stories|Reels/</small>
              </span>
              <input id="toggleFbMedia" type="checkbox" />
            </label>
            <label class="toggle-row">
              <span>
                <strong data-i18n="threadsMediaTitle">Threads Posts &amp; Videos (threads.com / threads.net)</strong>
                <small data-i18n="threadsMediaDesc">Tambahkan tombol Stash di setiap postingan foto, video &amp; carousel Threads — tersimpan ke Downloads/RustySquirrel/Threads/&lt;Akun&gt;/Posts/</small>
              </span>
              <input id="toggleThreadsMedia" type="checkbox" />
            </label>
            <label class="toggle-row">
              <span>
                <strong data-i18n="xMediaTitle">Twitter / X Media (x.com / twitter.com)</strong>
                <small data-i18n="xMediaDesc">Tambahkan tombol Stash di setiap tweet foto asli (orig), video MP4 HD &amp; GIF — tersimpan ke Downloads/RustySquirrel/X/&lt;Akun&gt;/Posts/</small>
              </span>
              <input id="toggleXMedia" type="checkbox" />
            </label>
            <label class="toggle-row">
              <span>
                <strong data-i18n="ttMediaTitle">TikTok Posts &amp; Stories (tiktok.com)</strong>
                <small data-i18n="ttMediaDesc">Stash video TikTok tanpa watermark, slide foto (foto saja tanpa audio) &amp; Story web — tersimpan ke Downloads/RustySquirrel/TikTok/&lt;Akun&gt;/Posts|Stories/</small>
              </span>
              <input id="toggleTikTokMedia" type="checkbox" />
            </label>
          </div>
          <p id="extraPlatformsStatus" class="hint-text" role="status" aria-live="polite" style="margin-top: 10px;"></p>
        </section>

        <section class="glass-card" id="dupScannerCard">
          <div class="section-head">
            <div>
              <h2 data-i18n="dupSection">Pemindai & Penghapus Duplikat</h2>
              <p class="section-sub" data-i18n="dupSub">Kini hadir di halaman tab khusus yang luas: SHA-256 + byte-per-byte, visual dHash/RGB beda resolusi, indeks cache cepat, pratinjau penuh (lightbox), dan urutkan hemat ruang.</p>
            </div>
            <div class="mini-actions">
              <button id="openDupScannerPageBtn" type="button" class="btn-primary btn-sm" data-i18n="dupOpenPageBtn">Buka Pemindai Duplikat ↗</button>
            </div>
          </div>

          <div id="dupSyncedFolderBar" class="dup-sync-bar hidden">
            <span id="dupSyncedFolderText"></span>
            <code id="dupSyncedFolderUrl" class="dup-sync-url hidden"></code>
          </div>

          <div id="dupCacheBar" class="dup-cache-bar hidden">
            <span id="dupCacheInfoText"></span>
          </div>
        </section>

        <section class="glass-card">
          <div class="section-head">
            <div>
              <h2 data-i18n="statsSection">Statistik & Riwayat Unduhan Lokal</h2>
              <p class="section-sub" data-i18n="statsSub">Tersimpan 100% lokal di browser Anda (chrome.storage.local) sebagai arsip & dasar statistik.</p>
            </div>
            <div class="mini-actions">
              <button id="exportHistoryBtn" type="button" class="btn-secondary btn-sm" data-i18n="exportHistory">Ekspor JSON</button>
              <button id="clearHistoryBtn" type="button" class="btn-secondary btn-sm" data-i18n="clearHistory">Hapus Riwayat</button>
            </div>
          </div>

          <div class="stats-grid">
            <div class="stat-tile">
              <span class="stat-label" data-i18n="statTotal">Total File</span>
              <strong id="statTotalFiles" class="stat-value">0</strong>
            </div>
            <div class="stat-tile">
              <span class="stat-label" data-i18n="statPhotos">Foto</span>
              <strong id="statTotalPhotos" class="stat-value">0</strong>
            </div>
            <div class="stat-tile">
              <span class="stat-label" data-i18n="statVideos">Video</span>
              <strong id="statTotalVideos" class="stat-value">0</strong>
            </div>
            <div class="stat-tile">
              <span class="stat-label" data-i18n="statUnsaved">Ter-unsave</span>
              <strong id="statTotalUnsaved" class="stat-value">0</strong>
            </div>
          </div>

          <div id="historyList" class="history-list"></div>
        </section>

        <section class="glass-card">
          <div class="section-head">
            <div>
              <h2 data-i18n="diagSection">Log Diagnostik Tersimpan</h2>
              <p class="section-sub" data-i18n="diagSub">Log tetap tersimpan meskipun modal Instagram tertutup atau tab ditutup. Aman tanpa cookie/token.</p>
            </div>
            <div class="mini-actions">
              <button id="sendLogsBtn" type="button" class="btn-primary btn-sm" data-i18n="sendLogs">Kirim Log</button>
              <button id="testLogSendBtn" type="button" class="btn-secondary btn-sm" data-i18n="testLogSend">Uji Kirim</button>
              <button id="refreshLogsBtn" type="button" class="btn-secondary btn-sm" data-i18n="refreshLogs">Muat Ulang</button>
              <button id="copyLogsBtn" type="button" class="btn-secondary btn-sm" data-i18n="copyLogs">Salin Log</button>
              <button id="clearLogsBtn" type="button" class="btn-secondary btn-sm" data-i18n="clearLogs">Hapus Log</button>
            </div>
          </div>
          <label class="toggle-row" style="margin-bottom:10px;">
            <input id="autoReportErrors" type="checkbox" checked />
            <div>
              <strong data-i18n="autoReportTitle">Pelaporan Log Error Otomatis (Tersamarkan)</strong>
              <span data-i18n="autoReportDesc">Otomatis kirim cuplikan log saat terjadi error/peringatan. Cookie, token, path lokal, dan username asli disamarkan sebelum dikirim.</span>
            </div>
          </label>
          <p id="telemetryStatusNote" class="section-sub hidden" style="margin-bottom:10px;"></p>
          <div id="lastBatchBox" class="preview-box hidden">
            <span class="preview-label" data-i18n="lastBatchLabel">Ringkasan batch tersimpan terakhir</span>
            <code id="lastBatchSummary"></code>
          </div>
          <pre id="diagLogOutput" class="log-pre"></pre>
        </section>
      </div>
    </div>
    <script type="module" src="options.js"></script>
  </body>
</html>
`;

  const optionsCss = `:root {
  --bg: #f3f4f8;
  --surface: rgba(255, 255, 255, 0.84);
  --surface-strong: #ffffff;
  --border: rgba(15, 23, 42, 0.1);
  --text: #0f172a;
  --muted: #64748b;
  --accent: #e1306c;
}
html.dark {
  --bg: #07080b;
  --surface: rgba(22, 24, 31, 0.82);
  --surface-strong: rgba(15, 17, 24, 0.92);
  --border: rgba(255, 255, 255, 0.11);
  --text: #f8fafc;
  --muted: #94a3b8;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  min-height: 100vh;
  background:
    radial-gradient(620px circle at 10% 0%, rgba(225, 48, 108, 0.14), transparent 60%),
    radial-gradient(560px circle at 92% 8%, rgba(245, 96, 64, 0.12), transparent 55%),
    var(--bg);
  color: var(--text);
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 14px;
  line-height: 1.5;
}
.shell {
  max-width: 780px;
  margin: 0 auto;
  padding: 32px 20px 56px;
}
.hero {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
}
.brand-glossary {
  margin: 0 0 22px;
  padding: 9px 14px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--surface);
  font-size: 12px;
  color: var(--muted);
  line-height: 1.45;
}
.hero-brand {
  display: flex;
  align-items: center;
  gap: 14px;
}
.hero-icon {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  flex-shrink: 0;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.25);
}
h1 {
  margin: 0 0 4px;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.hero p {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  max-width: 520px;
}
h2 {
  margin: 0 0 14px;
  font-size: 15px;
  font-weight: 700;
}
.card-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.glass-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 22px;
  padding: 20px 22px;
  backdrop-filter: blur(20px);
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 14px;
}
.field:last-child { margin-bottom: 0; }
.field label {
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
.field input[type="text"],
.field input[type="number"],
.field select {
  height: 40px;
  padding: 0 14px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--surface-strong);
  color: var(--text);
  font-size: 13px;
  outline: none;
}
.field input:focus,
.field select:focus {
  border-color: var(--accent);
}
.field-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 14px;
  margin-bottom: 14px;
}
.toggle-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--surface-strong);
  cursor: pointer;
}
.toggle-row strong {
  display: block;
  font-size: 13px;
}
.toggle-row small {
  display: block;
  font-size: 12px;
  color: var(--muted);
}
.toggle-row input[type="checkbox"] {
  width: 18px;
  height: 18px;
  accent-color: var(--accent);
  flex-shrink: 0;
  cursor: pointer;
}
.inline-toggle { align-self: end; }
.preview-box {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px dashed var(--border);
  background: var(--surface-strong);
}
.preview-label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
  margin-bottom: 4px;
}
.preview-box code {
  display: block;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  word-break: break-all;
  color: var(--accent);
}
.error-text {
  color: #f43f5e;
  font-size: 12px;
}
.hint-text {
  color: var(--muted);
  font-size: 12px;
  line-height: 1.45;
}
.warn-box {
  margin-top: 6px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid rgba(245, 158, 11, 0.42);
  background: rgba(245, 158, 11, 0.12);
  color: #fde68a;
  font-size: 12px;
  line-height: 1.5;
}
html:not(.dark) .warn-box {
  color: #92400e;
  background: rgba(245, 158, 11, 0.12);
}
.warn-box.ok-box {
  border-color: rgba(16, 185, 129, 0.42);
  background: rgba(16, 185, 129, 0.1);
  color: #6ee7b7;
}
html:not(.dark) .warn-box.ok-box {
  color: #065f46;
}
.direct-folder-card {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid rgba(16, 185, 129, 0.35);
  background: rgba(16, 185, 129, 0.08);
}
.direct-folder-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}
.direct-folder-meta {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.direct-folder-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.direct-folder-title-row strong {
  font-size: 13px;
  color: var(--text);
}
.direct-folder-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
}
html:not(.dark) .direct-folder-badge {
  color: #065f46;
}
.direct-folder-badge.warn {
  background: rgba(245, 158, 11, 0.16);
  color: #fde68a;
}
html:not(.dark) .direct-folder-badge.warn {
  color: #92400e;
}
.direct-folder-path {
  font-size: 12px;
  color: var(--muted);
  word-break: break-word;
}
.direct-folder-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.direct-folder-url-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px dashed rgba(16, 185, 129, 0.28);
}
.direct-folder-url-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
.direct-folder-url-code {
  flex: 1 1 260px;
  min-width: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--text);
  background: rgba(15, 23, 42, 0.28);
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 8px;
  padding: 6px 9px;
  word-break: break-all;
  user-select: all;
}
html:not(.dark) .direct-folder-url-code {
  background: rgba(255, 255, 255, 0.72);
  border-color: rgba(15, 23, 42, 0.12);
}
.direct-folder-url-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.btn-xs {
  padding: 5px 10px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 600;
  border: 1px solid var(--border);
  background: rgba(148, 163, 184, 0.12);
  color: var(--text);
  cursor: pointer;
  white-space: nowrap;
}
.btn-xs:hover {
  background: rgba(148, 163, 184, 0.22);
}
.btn-primary.btn-xs {
  border-color: transparent;
  background: var(--accent);
  color: #fff;
}
.direct-folder-contents {
  font-size: 11.5px;
  color: var(--muted);
  line-height: 1.45;
  word-break: break-word;
}
.direct-folder-manual-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.direct-folder-manual-row input {
  flex: 1 1 240px;
  min-width: 0;
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
.preview-url-row {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--border);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.preview-url {
  font-size: 11.5px;
  word-break: break-all;
  user-select: all;
}
.dup-sync-url {
  display: block;
  margin-top: 5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11.5px;
  word-break: break-all;
  opacity: 0.92;
  user-select: all;
}
.hidden, [hidden] { display: none !important; }
.actions-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding-top: 4px;
}
.status-msg {
  font-size: 13px;
  font-weight: 500;
  color: #10b981;
  min-height: 20px;
}
.actions-btns {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
button {
  height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.btn-primary {
  background: linear-gradient(135deg, #e1306c, #c13584, #f56040);
  color: #ffffff;
  border: none;
}
.btn-secondary {
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--border);
}
.btn-sm {
  height: 32px;
  padding: 0 12px;
  font-size: 12px;
}
.records-stack {
  margin-top: 22px;
}
.section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}
.section-head h2 {
  margin-bottom: 2px;
}
.section-sub {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
.mini-actions {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 8px;
}
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 14px;
}
@media (max-width: 640px) {
  .stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.stat-tile {
  padding: 12px;
  border-radius: 14px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.stat-label {
  font-size: 11px;
  color: var(--muted);
}
.stat-value {
  font-size: 20px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.history-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 220px;
  overflow-y: auto;
}
.history-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
  font-size: 12px;
}
.history-main {
  min-width: 0;
  flex: 1;
}
.history-file {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.history-meta {
  font-size: 11px;
  color: var(--muted);
}
.history-empty {
  font-size: 12px;
  color: var(--muted);
  padding: 8px 2px;
}
.log-pre {
  margin: 12px 0 0;
  padding: 12px;
  border-radius: 12px;
  background: #05070b;
  color: #cbd5e1;
  border: 1px solid var(--border);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  line-height: 1.5;
  max-height: 260px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
}
.btn-danger {
  background: #dc2626;
  color: #ffffff;
  border: none;
  border-radius: 999px;
  font-weight: 600;
  cursor: pointer;
}
.btn-danger:hover { background: #b91c1c; }
.dup-sync-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  margin-bottom: 10px;
  border-radius: 10px;
  border: 1px solid rgba(16, 185, 129, 0.3);
  background: rgba(16, 185, 129, 0.08);
  color: #6ee7b7;
  font-size: 12px;
  line-height: 1.45;
}
html:not(.dark) .dup-sync-bar {
  color: #065f46;
}
.dup-sync-bar.warn {
  border-color: rgba(245, 158, 11, 0.36);
  background: rgba(245, 158, 11, 0.1);
  color: #fde68a;
}
html:not(.dark) .dup-sync-bar.warn {
  color: #92400e;
}
.dup-cache-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 7px 12px;
  margin-bottom: 10px;
  border-radius: 10px;
  border: 1px solid rgba(99, 102, 241, 0.28);
  background: rgba(99, 102, 241, 0.08);
  color: #c7d2fe;
  font-size: 12px;
  line-height: 1.45;
}
html:not(.dark) .dup-cache-bar {
  color: #3730a3;
}
.btn-xs {
  padding: 4px 10px;
  font-size: 11px;
  border-radius: 999px;
}
.mono-num { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
`;

  const optionsJs = `const DEFAULT_CONFIG = ${defaultConfigJson};

const OPTIONS_I18N = {
  id: {
    pageTitle: 'Pengaturan — Rusty Squirrel',
    title: 'Pengaturan Rusty Squirrel',
    subtitle: 'Atur bahasa, folder simpan otomatis, format nama file, dan opsi default Hoard secara 100% lokal di browser Anda.',
    brandGlossary: 'Stash = memungut (satuan) · Hoard = mengumpulkan (massal) · Forage = memilah satu per satu · Folder rapi: RustySquirrel / username / Posts, Reels, Stories, Highlights',
    toggleTheme: 'Ubah Tema',
    langSection: 'Bahasa & Tampilan',
    languageLabel: 'Bahasa Antarmuka (Popup, Pengaturan & Dock)',
    darkModeTitle: 'Mode gelap default',
    darkModeDesc: 'Gunakan tampilan gelap di popup & halaman pengaturan',
    folderSection: 'Folder Simpan Otomatis',
    baseFolderLabel: 'Folder utama di dalam Downloads',
    downloadModeLabel: 'Mode Unduhan (Opsional)',
    modeBrowser: 'Standar Browser — Unduhan Chrome/Brave biasa (Default)',
    modeDirectFolder: 'Tulis Langsung ke Folder — Lewati dialog Save As sepenuhnya',
    modeZipBundle: 'Bundel 1 File .zip — Gabungkan batch agar dialog muncul 1x saja',
    hintBrowser: 'Menyimpan file satu per satu melalui manajer unduhan browser ke subfolder Downloads.',
    hintDirectFolder: 'Pilih folder tujuan langsung di bawah ini atau lewat Dock di Instagram (File System Access API). Setelah diizinkan, semua file langsung ditulis tanpa dialog Save As sama sekali.',
    hintZipBundle: 'Menggabungkan banyak slide atau batch Hoard ke 1 arsip .zip (otomatis terpecah per ~40 MB jika sangat besar), sehingga dialog Save As hanya muncul sekali.',
    directNoticeBraveOff: 'Perhatian (Brave): File System Access API (showDirectoryPicker) nonaktif secara bawaan di Brave. Buka brave://flags/#file-system-access-api -> pilih Enabled -> Relaunch, ATAU pilih mode "Bundel 1 File .zip" yang langsung berfungsi tanpa ubah pengaturan browser.',
    directNoticeUnsupported: 'Perhatian: Browser ini tidak mendukung showDirectoryPicker (File System Access API). Gunakan mode "Bundel 1 File .zip" agar dialog Save As hanya muncul sekali per batch.',
    directNoticeReady: 'Browser Anda mendukung Tulis Langsung ke Folder! Cukup 1 izin folder di sini untuk Instagram, WhatsApp Web, Facebook & Pemindai Duplikat (pilih subfolder seperti Downloads/RustySquirrel).',
    directFolderCardTitle: 'Folder Utama Langsung (1 Izin Terpadu)',
    directFolderPickBtn: 'Pilih Folder',
    directFolderReconfirmBtn: 'Izinkan Ulang',
    directFolderChangeBtn: 'Ganti Folder',
    directFolderResetBtn: 'Reset',
    directFolderUnpicked: 'Belum dipilih — klik "Pilih Folder" sekali di sini untuk Instagram, WhatsApp Web, Facebook & Pemindai Duplikat.',
    directFolderReadyBadge: 'Siap dipakai',
    directFolderReconfirmBadge: 'Perlu izin ulang',
    directFolderUnpickedBadge: 'Belum dipilih',
    directFolderSyncedDock: 'Perlu disinkronkan 1× ke izin terpadu — klik "Pilih Folder" sekali di sini.',
    directFolderSyncedExt: '1 izin aktif untuk semua: Instagram, WhatsApp Web, Facebook & Pemindai Duplikat.',
    directFolderReconfirmNote: 'Setelah restart browser, klik "Izinkan Ulang" 1× untuk mengaktifkan kembali folder ini di semua platform.',
    directFolderReconfirmedNote: '✓ Izin folder utama "{name}" aktif kembali untuk Instagram, WhatsApp Web, Facebook & Pemindai Duplikat.',
    directFolderSavedNote: 'Folder utama "{name}" siap! 1 izin ini berlaku untuk Instagram, WhatsApp Web, Facebook & Pemindai Duplikat.',
    directFolderResetNote: 'Pilihan folder langsung direset.',
    directFolderCancelled: 'Pemilihan folder dibatalkan.',
    directFolderSystemErr: 'Browser memblokir folder sistem utama (mis. root Downloads). Buat/pilih subfolder seperti Downloads/RustySquirrel.',
    directFolderGenericErr: 'Gagal memilih folder ({error}).',
    groupUserTitle: 'Kelompokkan per username',
    groupUserDesc: 'Buat subfolder berdasarkan nama akun Instagram',
    groupCatTitle: 'Kelompokkan per kategori Instagram',
    groupCatDesc: 'Pisahkan ke Posts, Reels, Stories, dan Highlights (konten Saved otomatis masuk kategori aslinya)',
    groupHlTitle: 'Subfolder judul Highlight',
    groupHlDesc: 'Simpan tiap koleksi Highlight di foldernya masing-masing',
    namingSection: 'Penamaan & Kualitas File',
    templateLabel: 'Format nama file',
    tplUserDate: 'Username + Tanggal + Shortcode (Default)',
    tplDateRes: 'Tanggal + Shortcode + Resolusi',
    tplUserRes: 'Username + Shortcode + Resolusi',
    tplShortRes: 'Shortcode + Resolusi',
    conflictLabel: 'Jika nama file sudah ada',
    conflictUniquify: 'Tambah angka unik (Aman)',
    conflictOverwrite: 'Timpa file lama',
    hdTitle: 'Selalu pilih resolusi asli tertinggi',
    hdDesc: 'Otomatis memilih gambar & video MP4 non-blob kualitas terbaik tanpa perlu label tambahan',
    previewLabel: 'Pratinjau jalur simpan',
    savedSection: 'Default Hoard & Postingan Tersimpan (/saved/all-posts/)',
    savedLimitLabel: 'Batas jumlah post Hoard default (0 = semua)',
    autoUnsaveTitle: 'Aktifkan unsave otomatis di halaman Saved',
    autoUnsaveDesc: 'Aktif secara default di /saved/ — hanya meng-unsave setelah semua slide selesai diunduh',
    skipCollectionTitle: 'Pertahankan item di Collection (jangan di-unsave)',
    skipCollectionDesc: 'Tetap mengunduh item yang masuk Collection, tapi membatalkan dialog konfirmasi 2 klik sehingga tidak ter-unsave',
    skipVideoTitle: 'Lewati postingan video murni secara default',
    skipVideoDesc: 'Melewati Reels & postingan yang isinya hanya video — carousel campuran foto + video tetap diunduh penuh dan postingan yang dilewati tidak akan di-unsave',
    wheelSlideTitle: 'Geser slide carousel dengan scroll mouse & swipe touchpad',
    wheelSlideDesc: 'Saat kursor di atas media postingan multi-slide (Instagram, Threads, foto TikTok), scroll atas/bawah atau swipe 2 jari kiri/kanan di touchpad langsung menggeser slide. Di slide pertama/terakhir scroll halaman tetap berjalan normal.',
    resetBtn: 'Reset Default',
    saveBtn: 'Simpan Pengaturan',
    errEmpty: 'Nama folder utama tidak boleh kosong.',
    errTraversal: 'Gunakan jalur folder relatif yang aman tanpa ".." atau huruf drive.',
    savedMsg: 'Pengaturan berhasil disimpan secara lokal.',
    resetMsg: 'Pengaturan dikembalikan ke standar Rusty Squirrel.',
    statsSection: 'Statistik & Riwayat Unduhan Lokal',
    statsSub: 'Tersimpan 100% lokal di browser Anda (chrome.storage.local) sebagai arsip & dasar statistik.',
    exportHistory: 'Ekspor JSON',
    clearHistory: 'Hapus Riwayat',
    statTotal: 'Total File',
    statPhotos: 'Foto',
    statVideos: 'Video',
    statUnsaved: 'Ter-unsave',
    historyEmpty: 'Belum ada riwayat unduhan lokal tercatat.',
    unsavedTag: 'di-unsave',
    diagSection: 'Log Diagnostik Tersimpan',
    diagSub: 'Log tetap tersimpan meskipun modal Instagram tertutup atau tab ditutup. Aman tanpa cookie/token.',
    refreshLogs: 'Muat Ulang',
    sendLogs: 'Kirim Log',
    sendingLogs: 'Mengirim...',
    sentLogs: 'Log Terkirim!',
    testLogSend: 'Uji Kirim',
    autoReportTitle: 'Pelaporan Log Error Otomatis (Tersamarkan)',
    autoReportDesc: 'Otomatis kirim cuplikan log saat terjadi error/peringatan. Cookie, token, path lokal, dan username asli disamarkan sebelum dikirim.',
    telemetrySentOk: '✓ Log tersamarkan berhasil dikirim ke server diagnostik ({id}).',
    telemetryNotConfigured: 'Endpoint log belum tertanam pada paket ini. Unduh ulang paket ekstensi dari aplikasi web agar konfigurasi otomatis terpasang.',
    telemetrySendErr: 'Gagal mengirim log ({error}).',
    copyLogs: 'Salin Log',
    copiedLogs: 'Log Tersalin!',
    clearLogs: 'Hapus Log',
    lastBatchLabel: 'Ringkasan batch Hoard terakhir',
    diagEmpty: 'Belum ada log diagnostik tersimpan. Jalankan Hoard di Profil atau Saved untuk merekam log.',
    dupSection: 'Pemindai & Penghapus Duplikat',
    dupSub: 'Kini hadir di halaman tab khusus yang luas: SHA-256 + byte-per-byte, visual dHash/RGB beda resolusi, indeks cache cepat, pratinjau penuh (lightbox), dan urutkan hemat ruang.',
    dupOpenPageBtn: 'Buka Pemindai Duplikat ↗',
    dupSyncReady: '📁 Folder utama tersinkron: {name} — siap dipindai langsung di halaman Pemindai Duplikat.',
    dupSyncReconfirm: '📁 Folder utama tersinkron: {name} — buka halaman Pemindai untuk konfirmasi izin & pindai.',
    dupSyncFromDock: '📁 Folder utama dari Dock: {name} — buka halaman Pemindai untuk konfirmasi 1× & pindai.',
    extraPlatformsSection: 'Platform Tambahan Opsional (Khusus Stash)',
    extraPlatformsSub: 'Aktifkan izin situs secara terpisah agar Rusty tetap minimal untuk pengguna Instagram saja. Izin bisa dicabut kapan saja.',
    waStatusTitle: 'WhatsApp Web Status (web.whatsapp.com)',
    waStatusDesc: 'Tampilkan dock Rusty · WA Status saat membuka Status foto/video — tersimpan ke Downloads/RustySquirrel/WhatsApp/<Kontak>/Status/',
    fbMediaTitle: 'Facebook Stories & Reels (facebook.com)',
    fbMediaDesc: 'Tampilkan dock Rusty · FB Story & FB Reels untuk Stash foto/video asli — tersimpan ke Downloads/RustySquirrel/Facebook/<Akun>/Stories|Reels/',
    extraWaEnabled: '✓ WhatsApp Web Status aktif. Buka atau refresh tab web.whatsapp.com lalu klik Status untuk memunculkan dock Rusty · WA Status.',
    extraWaDisabled: 'Izin WhatsApp Web dicabut. Rusty tidak lagi berjalan di web.whatsapp.com.',
    extraFbEnabled: '✓ Facebook Stories & Reels aktif. Buka Story atau Reel di facebook.com untuk memunculkan dock Rusty · FB Story / FB Reels.',
    extraFbDisabled: 'Izin Facebook dicabut. Rusty tidak lagi berjalan di facebook.com.',
    threadsMediaTitle: 'Threads Posts & Videos (threads.com / threads.net)',
    threadsMediaDesc: 'Tambahkan tombol Stash di setiap postingan foto, video & carousel Threads — tersimpan ke Downloads/RustySquirrel/Threads/<Akun>/Posts/',
    xMediaTitle: 'Twitter / X Media (x.com / twitter.com)',
    xMediaDesc: 'Tambahkan tombol Stash di setiap tweet foto asli (orig), video MP4 HD & GIF — tersimpan ke Downloads/RustySquirrel/X/<Akun>/Posts/',
    extraThreadsEnabled: '✓ Threads Stash aktif. Buka atau muat ulang threads.com / threads.net untuk melihat tombol Stash di postingan media.',
    extraThreadsDisabled: 'Izin Threads dicabut. Rusty tidak lagi berjalan di threads.com / threads.net.',
    extraXEnabled: '✓ Twitter / X Stash aktif. Buka atau muat ulang x.com / twitter.com (agar indeks video siap) untuk melihat tombol Stash di tweet media.',
    extraXDisabled: 'Izin Twitter / X dicabut. Rusty tidak lagi berjalan di x.com / twitter.com.',
    ttMediaTitle: 'TikTok Posts & Stories (tiktok.com)',
    ttMediaDesc: 'Stash video TikTok tanpa watermark, slide foto (foto saja tanpa audio) & Story web — tersimpan ke Downloads/RustySquirrel/TikTok/<Akun>/Posts|Stories/',
    extraTikTokEnabled: '✓ TikTok Stash aktif. Buka atau muat ulang tiktok.com untuk melihat tombol Stash pada postingan, slide foto & Story.',
    extraTikTokDisabled: 'Izin TikTok dicabut. Rusty tidak lagi berjalan di tiktok.com.',
    extraDenied: 'Izin situs ditolak oleh browser — fitur tetap nonaktif.',
    extraUnsupported: 'API izin opsional tidak tersedia pada browser ini.',
    extraSyncFailed: 'Izin diberikan, tetapi gagal mendaftarkan skrip ({error}). Coba muat ulang ekstensi.',
  },
  en: {
    pageTitle: 'Settings — Rusty Squirrel',
    title: 'Rusty Squirrel Settings',
    subtitle: 'Configure language, auto-save folders, filename templates, and Hoard defaults 100% locally in your browser.',
    brandGlossary: 'Stash = single save · Hoard = bulk archive · Forage = sift one by one · Folders stay sorted: RustySquirrel / username / Posts, Reels, Stories, Highlights',
    toggleTheme: 'Toggle Theme',
    langSection: 'Language & Appearance',
    languageLabel: 'Interface Language (Popup, Settings & Docks)',
    darkModeTitle: 'Default Dark Mode',
    darkModeDesc: 'Use dark theme across popup & settings pages',
    folderSection: 'Automatic Save Folders',
    baseFolderLabel: 'Base folder inside Downloads',
    downloadModeLabel: 'Download Mode (Optional)',
    modeBrowser: 'Standard Browser — Normal Chrome/Brave downloads (Default)',
    modeDirectFolder: 'Direct Folder Write — Bypass Save As dialogs completely',
    modeZipBundle: 'Single .zip Bundle — Combine batches so Save As opens once',
    hintBrowser: 'Saves each file through Chrome/Brave download manager into your Downloads subfolder.',
    hintDirectFolder: 'Pick your target main folder right below or from any dock on Instagram (File System Access API). Once granted, files write directly with zero browser Save As popups.',
    hintZipBundle: 'Packs multi-slide or Hoard batches into a single .zip archive (auto-splits every ~40 MB if very large), so Save As only prompts once per batch.',
    directNoticeBraveOff: 'Heads-up (Brave): Brave disables the File System Access API (showDirectoryPicker) by default. Open brave://flags/#file-system-access-api -> set to Enabled -> Relaunch, OR choose "Single .zip Bundle" which works immediately with zero browser flags.',
    directNoticeUnsupported: 'Heads-up: This browser does not expose showDirectoryPicker (File System Access API). Use "Single .zip Bundle" mode instead so Save As only prompts once per batch.',
    directNoticeReady: 'Your browser supports Direct Folder Write! Grant 1 unified folder permission here for Instagram, WhatsApp Web, Facebook & Duplicate Scanner (pick a subfolder like Downloads/RustySquirrel).',
    directFolderCardTitle: 'Main Direct Folder (1 Unified Permission)',
    directFolderPickBtn: 'Pick Folder',
    directFolderReconfirmBtn: 'Re-confirm',
    directFolderChangeBtn: 'Change Folder',
    directFolderResetBtn: 'Reset',
    directFolderUnpicked: 'Not selected yet — click "Pick Folder" once here for Instagram, WhatsApp Web, Facebook & Duplicate Scanner.',
    directFolderReadyBadge: 'Ready',
    directFolderReconfirmBadge: 'Re-confirm needed',
    directFolderUnpickedBadge: 'Not set',
    directFolderSyncedDock: 'Migrate once to unified permission — click "Pick Folder" once here.',
    directFolderSyncedExt: '1 unified permission active for Instagram, WhatsApp Web, Facebook & Duplicate Scanner.',
    directFolderReconfirmNote: 'After browser restart, click "Re-confirm" once to restore direct writing across all platforms.',
    directFolderReconfirmedNote: '✓ Unified folder "{name}" permission renewed for Instagram, WhatsApp Web, Facebook & Duplicate Scanner.',
    directFolderSavedNote: 'Main folder "{name}" ready! This single permission covers Instagram, WhatsApp Web, Facebook & Duplicate Scanner.',
    directFolderResetNote: 'Direct folder selection cleared.',
    directFolderCancelled: 'Folder selection cancelled.',
    directFolderSystemErr: 'Browser blocked a protected root folder (e.g. Downloads root). Pick or create a subfolder like Downloads/RustySquirrel.',
    directFolderGenericErr: 'Could not select folder ({error}).',
    groupUserTitle: 'Group by username',
    groupUserDesc: 'Create a subfolder for each Instagram username',
    groupCatTitle: 'Group by Instagram category',
    groupCatDesc: 'Sort into Posts, Reels, Stories, and Highlights (Saved items route automatically to Posts or Reels)',
    groupHlTitle: 'Highlight title subfolder',
    groupHlDesc: 'Save each Highlight album into its own dedicated folder',
    namingSection: 'Filename & Quality',
    templateLabel: 'Filename template',
    tplUserDate: 'Username + Date + Shortcode (Default)',
    tplDateRes: 'Date + Shortcode + Resolution',
    tplUserRes: 'Username + Shortcode + Resolution',
    tplShortRes: 'Shortcode + Resolution',
    conflictLabel: 'When filename already exists',
    conflictUniquify: 'Append unique number (Safe)',
    conflictOverwrite: 'Overwrite existing file',
    hdTitle: 'Always pick highest native resolution',
    hdDesc: 'Automatically chooses original-resolution images & non-blob MP4 videos',
    previewLabel: 'Save path preview',
    savedSection: 'Hoard & Saved Posts Defaults (/saved/all-posts/)',
    savedLimitLabel: 'Default Hoard post limit (0 = all)',
    autoUnsaveTitle: 'Enable auto-unsave on Saved pages by default',
    autoUnsaveDesc: 'Enabled by default on /saved/ — only unsaves a post after every slide finishes downloading',
    skipCollectionTitle: 'Keep Collection items saved (do not unsave)',
    skipCollectionDesc: 'Still downloads posts inside an Instagram Collection, but cancels the 2-click confirmation modal so they remain saved',
    skipVideoTitle: 'Skip video-only posts by default',
    skipVideoDesc: 'Skips Reels & pure-video posts — mixed photo + video carousels are still downloaded in full and skipped posts are never auto-unsaved',
    wheelSlideTitle: 'Flip carousel slides with mouse wheel & touchpad swipe',
    wheelSlideDesc: 'When hovering over a multi-slide post (Instagram, Threads, TikTok photos), scroll up/down or two-finger swipe left/right on a touchpad to flip slides. Passes through smoothly at the first and last slide.',
    resetBtn: 'Reset Defaults',
    saveBtn: 'Save Settings',
    errEmpty: 'Base folder name cannot be empty.',
    errTraversal: 'Use a safe relative folder path without ".." or drive letters.',
    savedMsg: 'Settings saved locally.',
    resetMsg: 'Settings restored to Rusty Squirrel defaults.',
    statsSection: 'Local Download Stats & History',
    statsSub: 'Stored 100% locally in your browser (chrome.storage.local) for records & future analytics.',
    exportHistory: 'Export JSON',
    clearHistory: 'Clear History',
    statTotal: 'Total Files',
    statPhotos: 'Photos',
    statVideos: 'Videos',
    statUnsaved: 'Unsaved',
    historyEmpty: 'No local download history recorded yet.',
    unsavedTag: 'unsaved',
    diagSection: 'Saved Diagnostic Log',
    diagSub: 'Logs persist even after Instagram post modals close or tabs reload. Privacy-safe (no cookies/tokens).',
    refreshLogs: 'Refresh',
    sendLogs: 'Send Log',
    sendingLogs: 'Sending...',
    sentLogs: 'Log Sent!',
    testLogSend: 'Test Send',
    autoReportTitle: 'Automatic Redacted Error Reporting',
    autoReportDesc: 'Automatically send sanitized diagnostic snapshots when errors/warnings occur. Cookies, tokens, local paths, and usernames are stripped first.',
    telemetrySentOk: '✓ Redacted diagnostic log sent to server ({id}).',
    telemetryNotConfigured: 'Log endpoint is not embedded in this build. Re-download the extension ZIP from the web app for automatic zero-config setup.',
    telemetrySendErr: 'Failed to send diagnostic log ({error}).',
    copyLogs: 'Copy Log',
    copiedLogs: 'Log Copied!',
    clearLogs: 'Clear Log',
    lastBatchLabel: 'Latest Hoard batch summary',
    diagEmpty: 'No diagnostic logs recorded yet. Run a Profile or Saved Hoard to capture logs.',
    dupSection: 'Verified Local Duplicate Scanner',
    dupSub: 'Now has its own dedicated full-tab workspace: SHA-256 + byte-for-byte exact verification, visual dHash/RGB different-res detection, fast local index cache, lightbox preview, and space-savings sort.',
    dupOpenPageBtn: 'Open Duplicate Scanner ↗',
    dupSyncReady: '📁 Synced main folder: {name} — ready for instant 1-click scan on the Duplicate Scanner page.',
    dupSyncReconfirm: '📁 Synced main folder: {name} — open Duplicate Scanner to re-confirm browser permission & scan.',
    dupSyncFromDock: '📁 Main folder from Dock: {name} — open Duplicate Scanner to confirm once & scan.',
    extraPlatformsSection: 'Optional Extra Platforms (Stash Only)',
    extraPlatformsSub: 'Opt in per site so Rusty stays minimal for Instagram-only users. You can revoke site permissions anytime.',
    waStatusTitle: 'WhatsApp Web Status (web.whatsapp.com)',
    waStatusDesc: 'Show the Rusty · WA Status dock when viewing photo/video Statuses — saves to Downloads/RustySquirrel/WhatsApp/<Contact>/Status/',
    fbMediaTitle: 'Facebook Stories & Reels (facebook.com)',
    fbMediaDesc: 'Show the Rusty · FB Story & FB Reels dock to Stash original photos/videos — saves to Downloads/RustySquirrel/Facebook/<Author>/Stories|Reels/',
    extraWaEnabled: '✓ WhatsApp Web Status enabled. Open or reload web.whatsapp.com and view a Status to see the Rusty · WA Status dock.',
    extraWaDisabled: 'WhatsApp Web permission removed. Rusty no longer runs on web.whatsapp.com.',
    extraFbEnabled: '✓ Facebook Stories & Reels enabled. Open any Story or Reel on facebook.com to see the Rusty · FB Story / FB Reels dock.',
    extraFbDisabled: 'Facebook permission removed. Rusty no longer runs on facebook.com.',
    threadsMediaTitle: 'Threads Posts & Videos (threads.com / threads.net)',
    threadsMediaDesc: 'Add inline Stash buttons to Threads photo, video & carousel posts — saves to Downloads/RustySquirrel/Threads/<Author>/Posts/',
    xMediaTitle: 'Twitter / X Media (x.com / twitter.com)',
    xMediaDesc: 'Add inline Stash buttons to tweets for orig photos, HD MP4 videos & GIFs — saves to Downloads/RustySquirrel/X/<Author>/Posts/',
    extraThreadsEnabled: '✓ Threads Stash enabled. Open or reload threads.com / threads.net to see inline Stash buttons on media posts.',
    extraThreadsDisabled: 'Threads permission removed. Rusty no longer runs on threads.com / threads.net.',
    extraXEnabled: '✓ Twitter / X Stash enabled. Open or reload x.com / twitter.com (so video streams index cleanly) to see inline Stash buttons on media tweets.',
    extraXDisabled: 'Twitter / X permission removed. Rusty no longer runs on x.com / twitter.com.',
    ttMediaTitle: 'TikTok Posts & Stories (tiktok.com)',
    ttMediaDesc: 'Stash no-watermark TikTok videos, photo slides (photos only, no audio) & web Stories — saves to Downloads/RustySquirrel/TikTok/<Author>/Posts|Stories/',
    extraTikTokEnabled: '✓ TikTok Stash enabled. Open or reload tiktok.com to see Stash buttons on posts, photo slides & Stories.',
    extraTikTokDisabled: 'TikTok permission removed. Rusty no longer runs on tiktok.com.',
    extraDenied: 'Browser permission prompt was declined — feature remains off.',
    extraUnsupported: 'Optional permissions API is unavailable in this browser.',
    extraSyncFailed: 'Permission updated, but script registration failed ({error}). Try reloading the extension.',
  },
};

const form = document.getElementById('settingsForm');
const languageSelect = document.getElementById('language');
const baseFolderInput = document.getElementById('baseFolder');
const baseFolderError = document.getElementById('baseFolderError');
const downloadModeSelect = document.getElementById('downloadMode');
const downloadModeHint = document.getElementById('downloadModeHint');
const directFolderPickerBox = document.getElementById('directFolderPickerBox');
const directFolderBadge = document.getElementById('directFolderBadge');
const directFolderPathText = document.getElementById('directFolderPathText');
const directFolderUrlBox = document.getElementById('directFolderUrlBox');
const directFolderUrlCode = document.getElementById('directFolderUrlCode');
const copyDirectFolderUrlBtn = document.getElementById('copyDirectFolderUrlBtn');
const revealDirectFolderBtn = document.getElementById('revealDirectFolderBtn');
const editDirectFolderPathBtn = document.getElementById('editDirectFolderPathBtn');
const directFolderContentsText = document.getElementById('directFolderContentsText');
const directFolderManualRow = document.getElementById('directFolderManualRow');
const directFolderManualInput = document.getElementById('directFolderManualInput');
const saveDirectFolderManualBtn = document.getElementById('saveDirectFolderManualBtn');
const cancelDirectFolderManualBtn = document.getElementById('cancelDirectFolderManualBtn');
const directFolderManualHint = document.getElementById('directFolderManualHint');
const reconfirmDirectFolderBtn = document.getElementById('reconfirmDirectFolderBtn');
const pickDirectFolderBtn = document.getElementById('pickDirectFolderBtn');
const resetDirectFolderBtn = document.getElementById('resetDirectFolderBtn');
const directFolderNotice = document.getElementById('directFolderNotice');
const EXT_FS_DB_NAME = 'rusty_squirrel_ext_fs_v1';
const EXT_FS_STORE_NAME = 'handles';
const EXT_FS_HANDLE_KEY = 'targetDir';
const DIRECT_FOLDER_META_KEY = 'rustySquirrelDirectFolderMeta';
let currentDirectFolderMeta = null;
let currentExtHasHandle = false;
let currentExtFolderGranted = false;
let detectedBrowserDownloadsRoot = '';
let isEditingManualFolderPath = false;
const groupByUsernameInput = document.getElementById('groupByUsername');
const groupByCategoryInput = document.getElementById('groupByCategory');
const groupHighlightSubfolderInput = document.getElementById('groupHighlightSubfolder');
const filenameTemplateSelect = document.getElementById('filenameTemplate');
const conflictActionSelect = document.getElementById('conflictAction');
const alwaysSelectHighestHdInput = document.getElementById('alwaysSelectHighestHd');
const defaultDarkModeInput = document.getElementById('defaultDarkMode');
const defaultSavedLimitInput = document.getElementById('defaultSavedLimit');
const defaultAutoUnsaveInput = document.getElementById('defaultAutoUnsave');
const skipCollectionUnsaveInput = document.getElementById('skipCollectionUnsave');
const autoReportErrorsInput = document.getElementById('autoReportErrors');
const skipVideoOnlyPostsInput = document.getElementById('skipVideoOnlyPosts');
const wheelSlideNavigationInput = document.getElementById('wheelSlideNavigation');
const pathPreview = document.getElementById('pathPreview');
const mainFolderUrlPreviewRow = document.getElementById('mainFolderUrlPreviewRow');
const mainFolderUrlPreviewLabel = document.getElementById('mainFolderUrlPreviewLabel');
const mainFolderUrlPreview = document.getElementById('mainFolderUrlPreview');
const saveStatus = document.getElementById('saveStatus');
const resetBtn = document.getElementById('resetBtn');
const themeBtn = document.getElementById('themeBtn');

function getLang() {
  return languageSelect?.value === 'en' ? 'en' : 'id';
}

function t(key) {
  const dict = OPTIONS_I18N[getLang()] || OPTIONS_I18N.id;
  return dict[key] || OPTIONS_I18N.id[key] || key;
}

function applyLanguage(lang) {
  const normalized = lang === 'en' ? 'en' : 'id';
  if (languageSelect) languageSelect.value = normalized;
  document.documentElement.lang = normalized;
  const dict = OPTIONS_I18N[normalized];
  document.title = dict.pageTitle;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key && dict[key]) {
      el.textContent = dict[key];
    }
  });
}

function sanitizeFolderSegment(input) {
  return String(input || '')
    .replace(/\\.\\./g, '')
    .replace(/[<>:"/\\\\|?*\\x00-\\x1f]/g, '_')
    .replace(/\\s+/g, ' ')
    .replace(/^[\\s.]+|[\\s.]+$/g, '')
    .slice(0, 64);
}

function validateBaseFolder(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return t('errEmpty');
  if (trimmed.includes('..') || trimmed.startsWith('/') || trimmed.startsWith('\\\\') || /^[A-Za-z]:/.test(trimmed)) {
    return t('errTraversal');
  }
  return '';
}

function readFormConfig() {
  const limitRaw = parseInt(defaultSavedLimitInput.value || '0', 10);
  const rawMode = downloadModeSelect?.value || 'browser';
  const downloadMode =
    rawMode === 'direct_folder' || rawMode === 'zip_bundle' ? rawMode : 'browser';
  return {
    baseFolder: baseFolderInput.value.trim() || DEFAULT_CONFIG.baseFolder,
    downloadMode,
    groupByUsername: Boolean(groupByUsernameInput.checked),
    groupByCategory: Boolean(groupByCategoryInput.checked),
    groupHighlightSubfolder: Boolean(groupHighlightSubfolderInput.checked),
    filenameTemplate: filenameTemplateSelect.value || 'username_date_shortcode',
    conflictAction: conflictActionSelect.value || 'uniquify',
    alwaysSelectHighestHd: Boolean(alwaysSelectHighestHdInput.checked),
    skipVideoOnlyPosts: Boolean(skipVideoOnlyPostsInput?.checked),
    skipCollectionUnsave: Boolean(skipCollectionUnsaveInput?.checked),
    wheelSlideNavigation: wheelSlideNavigationInput ? Boolean(wheelSlideNavigationInput.checked) : true,
    defaultDarkMode: Boolean(defaultDarkModeInput.checked),
    defaultSavedLimit: Number.isFinite(limitRaw) && limitRaw >= 0 ? Math.min(500, limitRaw) : 30,
    defaultAutoUnsave: Boolean(defaultAutoUnsaveInput.checked),
    autoReportErrors: autoReportErrorsInput ? Boolean(autoReportErrorsInput.checked) : true,
    language: getLang(),
  };
}

function applyConfigToForm(cfg) {
  applyLanguage(cfg.language || DEFAULT_CONFIG.language || 'id');
  baseFolderInput.value = cfg.baseFolder || DEFAULT_CONFIG.baseFolder;
  if (downloadModeSelect) {
    downloadModeSelect.value =
      cfg.downloadMode === 'direct_folder' || cfg.downloadMode === 'zip_bundle'
        ? cfg.downloadMode
        : 'browser';
  }
  groupByUsernameInput.checked = Boolean(cfg.groupByUsername);
  groupByCategoryInput.checked = Boolean(cfg.groupByCategory);
  groupHighlightSubfolderInput.checked = Boolean(cfg.groupHighlightSubfolder);
  filenameTemplateSelect.value = cfg.filenameTemplate || 'username_date_shortcode';
  conflictActionSelect.value = cfg.conflictAction || 'uniquify';
  alwaysSelectHighestHdInput.checked = cfg.alwaysSelectHighestHd !== false;
  if (skipVideoOnlyPostsInput) skipVideoOnlyPostsInput.checked = Boolean(cfg.skipVideoOnlyPosts);
  if (skipCollectionUnsaveInput) skipCollectionUnsaveInput.checked = Boolean(cfg.skipCollectionUnsave);
  if (wheelSlideNavigationInput) wheelSlideNavigationInput.checked = cfg.wheelSlideNavigation !== false;
  if (autoReportErrorsInput) autoReportErrorsInput.checked = cfg.autoReportErrors !== false;
  defaultDarkModeInput.checked = Boolean(cfg.defaultDarkMode);
  defaultSavedLimitInput.value = String(typeof cfg.defaultSavedLimit === 'number' ? cfg.defaultSavedLimit : 30);
  defaultAutoUnsaveInput.checked = cfg.defaultAutoUnsave !== false;
  document.documentElement.classList.toggle('dark', Boolean(cfg.defaultDarkMode));
  updatePreview();
}

function openExtFsDbOptions() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(EXT_FS_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(EXT_FS_STORE_NAME)) {
        db.createObjectStore(EXT_FS_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB unavailable'));
  });
}

async function saveExtDirHandle(handle) {
  const db = await openExtFsDbOptions();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(EXT_FS_STORE_NAME, 'readwrite');
    if (handle) tx.objectStore(EXT_FS_STORE_NAME).put(handle, EXT_FS_HANDLE_KEY);
    else tx.objectStore(EXT_FS_STORE_NAME).delete(EXT_FS_HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadExtDirHandle() {
  try {
    const db = await openExtFsDbOptions();
    return await new Promise((resolve) => {
      const tx = db.transaction(EXT_FS_STORE_NAME, 'readonly');
      const req = tx.objectStore(EXT_FS_STORE_NAME).get(EXT_FS_HANDLE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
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
      // Candidate file does not exist inside this handle — keep checking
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

function renderDirectFolderPickerCard(cfg) {
  if (!directFolderPickerBox) return;
  const hasFsApi = typeof window.showDirectoryPicker === 'function';
  if (cfg.downloadMode !== 'direct_folder' || !hasFsApi) {
    directFolderPickerBox.classList.add('hidden');
    return;
  }
  directFolderPickerBox.classList.remove('hidden');
  const isEn = getLang() === 'en';
  const folderName = String(currentDirectFolderMeta?.name || '').trim();

  if (!folderName) {
    if (directFolderBadge) {
      directFolderBadge.textContent = t('directFolderUnpickedBadge');
      directFolderBadge.classList.add('warn');
    }
    if (directFolderPathText) directFolderPathText.textContent = t('directFolderUnpicked');
    directFolderUrlBox?.classList.add('hidden');
    reconfirmDirectFolderBtn?.classList.add('hidden');
    if (pickDirectFolderBtn) {
      pickDirectFolderBtn.textContent = t('directFolderPickBtn');
      pickDirectFolderBtn.className = 'btn-primary btn-sm';
    }
    resetDirectFolderBtn?.classList.add('hidden');
    return;
  }

  const needsReconfirm = !currentExtFolderGranted;
  if (directFolderBadge) {
    directFolderBadge.textContent = needsReconfirm
      ? t('directFolderReconfirmBadge')
      : t('directFolderReadyBadge');
    directFolderBadge.classList.toggle('warn', needsReconfirm);
  }
  if (directFolderPathText) {
    const subNote = needsReconfirm
      ? currentExtHasHandle
        ? t('directFolderReconfirmNote')
        : t('directFolderSyncedDock')
      : t('directFolderSyncedExt');
    directFolderPathText.textContent = \`📁 \${folderName} — \${subNote}\`;
  }

  const loc = formatMainFolderLocationDisplay(currentDirectFolderMeta, {
    lang: getLang(),
    downloadMode: 'direct_folder',
    baseFolder: cfg.baseFolder,
    browserDownloadsRoot: detectedBrowserDownloadsRoot,
  });

  if (directFolderUrlBox && directFolderUrlCode) {
    directFolderUrlBox.classList.remove('hidden');
    if (loc.fullUrl) {
      const tag = loc.source === 'verified_handle'
        ? isEn ? '✓ Verified: ' : '✓ Terverifikasi: '
        : isEn ? 'Saved path: ' : 'Path tersimpan: ';
      directFolderUrlCode.textContent = \`\${tag}\${loc.fullUrl}\`;
      directFolderUrlCode.title = loc.osPath;
    } else {
      directFolderUrlCode.textContent = isEn
        ? \`Folder "\${folderName}/" — Chrome hides the OS parent path for Direct Folder handles (browser security limit).\`
        : \`Folder "\${folderName}/" — Chrome menyembunyikan path induk OS pada izin folder langsung (batasan keamanan browser).\`;
      directFolderUrlCode.title = folderName;
    }
    if (copyDirectFolderUrlBtn) {
      copyDirectFolderUrlBtn.classList.toggle('hidden', !loc.fullUrl);
      copyDirectFolderUrlBtn.textContent = isEn ? 'Copy URL' : 'Salin URL';
    }
    if (revealDirectFolderBtn) {
      revealDirectFolderBtn.classList.toggle('hidden', loc.verifiedDownloadId === null);
      revealDirectFolderBtn.textContent = isEn ? 'Show in Explorer/Finder' : 'Buka di File Manager';
    }
    if (editDirectFolderPathBtn) {
      editDirectFolderPathBtn.textContent = loc.source === 'manual_note'
        ? isEn ? 'Edit Path' : 'Ubah Path'
        : isEn ? 'Set Full Path' : 'Catat Path Lengkap';
      editDirectFolderPathBtn.classList.toggle('hidden', loc.source === 'verified_handle');
    }
    if (directFolderContentsText) {
      if (loc.contentsSummary) {
        directFolderContentsText.textContent = isEn
          ? \`Live folder contents: \${loc.contentsSummary}\`
          : \`Isi folder aktif (bukti lokasi): \${loc.contentsSummary}\`;
        directFolderContentsText.classList.remove('hidden');
      } else {
        directFolderContentsText.classList.add('hidden');
      }
    }
    if (directFolderManualRow) {
      directFolderManualRow.classList.toggle('hidden', !isEditingManualFolderPath);
    }
    if (saveDirectFolderManualBtn) saveDirectFolderManualBtn.textContent = isEn ? 'Save' : 'Simpan';
    if (cancelDirectFolderManualBtn) cancelDirectFolderManualBtn.textContent = isEn ? 'Cancel' : 'Batal';
    if (directFolderManualHint) {
      directFolderManualHint.classList.toggle('hidden', !isEditingManualFolderPath);
      directFolderManualHint.textContent = isEn
        ? 'Paste the full folder path from Explorer/Finder (e.g. C:\\\\Users\\\\Name\\\\Downloads\\\\RustySquirrel or /Users/name/Downloads/RustySquirrel). Quotes are stripped automatically.'
        : 'Tempel path lengkap folder dari Explorer/Finder (mis. C:\\\\Users\\\\Nama\\\\Downloads\\\\RustySquirrel atau /Users/nama/Downloads/RustySquirrel). Tanda kutip otomatis dibersihkan.';
    }
  }

  const showReconfirm = needsReconfirm && currentExtHasHandle;
  reconfirmDirectFolderBtn?.classList.toggle('hidden', !showReconfirm);
  if (reconfirmDirectFolderBtn) {
    reconfirmDirectFolderBtn.textContent = t('directFolderReconfirmBtn');
  }
  if (pickDirectFolderBtn) {
    pickDirectFolderBtn.textContent = showReconfirm ? t('directFolderChangeBtn') : currentExtHasHandle ? t('directFolderChangeBtn') : t('directFolderPickBtn');
    pickDirectFolderBtn.className = showReconfirm ? 'btn-secondary btn-sm' : 'btn-primary btn-sm';
  }
  resetDirectFolderBtn?.classList.remove('hidden');
}

async function refreshDirectFolderState() {
  const [stored, extStatus, dlItems] = await Promise.all([
    chrome.storage.local.get(DIRECT_FOLDER_META_KEY),
    loadExtDirHandleStatus(),
    queryRecentDownloadItems(),
  ]);
  if (dlItems.length > 0) {
    detectedBrowserDownloadsRoot = extractDownloadsBaseDirFromPaths(dlItems.map((it) => it.filename).filter(Boolean));
  }
  currentExtHasHandle = Boolean(extStatus.hasHandle);
  currentExtFolderGranted = Boolean(extStatus.granted);
  currentDirectFolderMeta = stored?.[DIRECT_FOLDER_META_KEY] || null;
  if (!currentDirectFolderMeta && extStatus.name) {
    currentDirectFolderMeta = { name: extStatus.name, source: 'extension', updatedAt: '' };
  }
  if (currentExtHasHandle && currentExtFolderGranted) {
    try {
      const handle = await loadExtDirHandle();
      if (handle) {
        const enriched = await inspectAndVerifyDirectFolderHandle(handle, currentDirectFolderMeta);
        const changed =
          enriched.verifiedOsPath !== (currentDirectFolderMeta?.verifiedOsPath || '') ||
          JSON.stringify(enriched.sampleEntries) !== JSON.stringify(currentDirectFolderMeta?.sampleEntries || []) ||
          enriched.subfolderCount !== currentDirectFolderMeta?.subfolderCount ||
          enriched.fileCount !== currentDirectFolderMeta?.fileCount;
        currentDirectFolderMeta = enriched;
        if (changed) {
          await chrome.storage.local.set({ [DIRECT_FOLDER_META_KEY]: enriched });
        }
      }
    } catch {
      // Non-fatal inspection error
    }
  }
  updatePreview();
  if (typeof syncDupScannerFolderButtons === 'function') {
    syncDupScannerFolderButtons();
  }
}

function updatePreview() {
  const err = validateBaseFolder(baseFolderInput.value);
  baseFolderError.textContent = err;
  baseFolderError.classList.toggle('hidden', !err);

  const cfg = readFormConfig();
  const isEn = getLang() === 'en';
  if (downloadModeHint) {
    downloadModeHint.textContent =
      cfg.downloadMode === 'direct_folder'
        ? t('hintDirectFolder')
        : cfg.downloadMode === 'zip_bundle'
          ? t('hintZipBundle')
          : t('hintBrowser');
  }
  renderDirectFolderPickerCard(cfg);
  if (directFolderNotice) {
    if (cfg.downloadMode === 'direct_folder') {
      const hasFsApi = typeof window.showDirectoryPicker === 'function';
      const isBrave = Boolean(navigator.brave);
      directFolderNotice.classList.remove('hidden');
      directFolderNotice.classList.toggle('ok-box', hasFsApi);
      directFolderNotice.textContent = hasFsApi
        ? t('directNoticeReady')
        : isBrave
          ? t('directNoticeBraveOff')
          : t('directNoticeUnsupported');
    } else {
      directFolderNotice.classList.add('hidden');
    }
  }

  const folders = String(cfg.baseFolder)
    .split(/[\\\\/]/)
    .map(sanitizeFolderSegment)
    .filter(Boolean);
  if (folders.length === 0) folders.push('RustySquirrel');
  if (cfg.groupByUsername) folders.push('rusty.acorns');
  if (cfg.groupByCategory) folders.push('Posts');

  let filename = 'rusty.acorns_2026-12-11_DD9xK2pL8mQ.jpg';
  if (cfg.filenameTemplate === 'date_shortcode') {
    filename = '2026-12-11_DD9xK2pL8mQ_2048x1536.jpg';
  } else if (cfg.filenameTemplate === 'username_shortcode') {
    filename = 'rusty.acorns_DD9xK2pL8mQ_2048x1536.jpg';
  } else if (cfg.filenameTemplate === 'shortcode_only') {
    filename = 'DD9xK2pL8mQ_2048x1536.jpg';
  }

  const loc = formatMainFolderLocationDisplay(currentDirectFolderMeta, {
    lang: getLang(),
    downloadMode: cfg.downloadMode,
    baseFolder: cfg.baseFolder,
    browserDownloadsRoot: detectedBrowserDownloadsRoot,
  });

  if (cfg.downloadMode === 'direct_folder') {
    const pickedName = String(currentDirectFolderMeta?.name || '').trim();
    const chosenLabel = loc.fullUrl && loc.osPath
      ? loc.osPath
      : pickedName
        ? \`📁 \${pickedName}\`
        : isEn
          ? '[Chosen Folder]'
          : '[Folder Pilihan]';
    const subParts = !pickedName
      ? folders.slice(1)
      : folders.length > 0 && folders[0].toLowerCase() === pickedName.toLowerCase()
        ? folders.slice(1)
        : folders;
    const joinedPath = loc.fullUrl && loc.osPath
      ? joinOsPath(loc.osPath, [...subParts, filename])
      : subParts.length
        ? \`\${chosenLabel}/\${subParts.join('/')}/\${filename}\`
        : \`\${chosenLabel}/\${filename}\`;
    pathPreview.textContent = joinedPath;
  } else if (cfg.downloadMode === 'zip_bundle') {
    const baseOnly = folders[0] || 'RustySquirrel';
    const zipName = 'rusty_squirrel_saved_rusty.acorns_2026-12-11_5files.zip';
    pathPreview.textContent = detectedBrowserDownloadsRoot
      ? joinOsPath(detectedBrowserDownloadsRoot, [baseOnly, zipName])
      : \`Downloads/\${baseOnly}/\${zipName}\`;
  } else {
    pathPreview.textContent = detectedBrowserDownloadsRoot
      ? joinOsPath(detectedBrowserDownloadsRoot, [...folders, filename])
      : \`Downloads/\${folders.join('/')}/\${filename}\`;
  }

  if (mainFolderUrlPreviewRow && mainFolderUrlPreview) {
    if (loc.fullUrl) {
      mainFolderUrlPreviewRow.classList.remove('hidden');
      if (mainFolderUrlPreviewLabel) {
        mainFolderUrlPreviewLabel.textContent = isEn ? 'Main folder full URL' : 'URL lengkap folder utama';
      }
      mainFolderUrlPreview.textContent = loc.fullUrl;
      mainFolderUrlPreview.title = loc.osPath;
    } else {
      mainFolderUrlPreviewRow.classList.add('hidden');
    }
  }
}

copyDirectFolderUrlBtn?.addEventListener('click', async () => {
  const cfg = readFormConfig();
  const loc = formatMainFolderLocationDisplay(currentDirectFolderMeta, {
    lang: getLang(),
    downloadMode: cfg.downloadMode,
    baseFolder: cfg.baseFolder,
    browserDownloadsRoot: detectedBrowserDownloadsRoot,
  });
  if (!loc.fullUrl) return;
  try {
    await navigator.clipboard.writeText(loc.fullUrl);
    const prev = copyDirectFolderUrlBtn.textContent;
    copyDirectFolderUrlBtn.textContent = getLang() === 'en' ? 'Copied!' : 'Tersalin!';
    setTimeout(() => { copyDirectFolderUrlBtn.textContent = prev; }, 1600);
  } catch {
    saveStatus.textContent = loc.fullUrl;
  }
});

revealDirectFolderBtn?.addEventListener('click', () => {
  const dlId = currentDirectFolderMeta?.verifiedDownloadId;
  if (typeof dlId === 'number' && chrome.downloads?.show) {
    try { chrome.downloads.show(dlId); } catch {}
  }
});

editDirectFolderPathBtn?.addEventListener('click', () => {
  isEditingManualFolderPath = !isEditingManualFolderPath;
  if (isEditingManualFolderPath && directFolderManualInput) {
    directFolderManualInput.value = currentDirectFolderMeta?.manualFullPath || '';
  }
  updatePreview();
  if (isEditingManualFolderPath) directFolderManualInput?.focus();
});

cancelDirectFolderManualBtn?.addEventListener('click', () => {
  isEditingManualFolderPath = false;
  updatePreview();
});

saveDirectFolderManualBtn?.addEventListener('click', async () => {
  const rawVal = directFolderManualInput?.value || '';
  const isEn = getLang() === 'en';
  const normalized = normalizeLocalOsPath(rawVal);
  if (normalized && !osPathToFileUrl(normalized)) {
    saveStatus.textContent = isEn
      ? 'Please paste a full absolute path (e.g. C:\\\\Users\\\\...\\\\RustySquirrel or /Users/.../RustySquirrel).'
      : 'Tempel path absolut lengkap (mis. C:\\\\Users\\\\...\\\\RustySquirrel atau /Users/.../RustySquirrel).';
    return;
  }
  if (!currentDirectFolderMeta) return;
  const nextMeta = { ...currentDirectFolderMeta, manualFullPath: normalized, updatedAt: new Date().toISOString() };
  currentDirectFolderMeta = nextMeta;
  isEditingManualFolderPath = false;
  await chrome.storage.local.set({ [DIRECT_FOLDER_META_KEY]: nextMeta });
  updatePreview();
  if (typeof syncDupScannerFolderButtons === 'function') syncDupScannerFolderButtons();
  saveStatus.textContent = normalized
    ? isEn ? 'Saved full folder path URL locally.' : 'URL lengkap folder utama berhasil disimpan.'
    : isEn ? 'Cleared saved folder path note.' : 'Catatan path folder dibersihkan.';
});

reconfirmDirectFolderBtn?.addEventListener('click', async () => {
  try {
    const handle = await loadExtDirHandle();
    if (!handle || typeof handle.requestPermission !== 'function') {
      pickDirectFolderBtn?.click();
      return;
    }
    const perm = await handle.requestPermission({ mode: 'readwrite' });
    if (perm === 'granted') {
      const meta = await inspectAndVerifyDirectFolderHandle(handle, currentDirectFolderMeta);
      currentDirectFolderMeta = meta;
      currentExtHasHandle = true;
      currentExtFolderGranted = true;
      await chrome.storage.local.set({ [DIRECT_FOLDER_META_KEY]: meta });
      updatePreview();
      if (typeof syncDupScannerFolderButtons === 'function') {
        syncDupScannerFolderButtons();
      }
      saveStatus.textContent = t('directFolderReconfirmedNote').replace('{name}', meta.name);
    } else {
      saveStatus.textContent = t('directFolderCancelled');
    }
  } catch (err) {
    saveStatus.textContent = t('directFolderGenericErr').replace('{error}', err?.message || 'error');
  }
});

pickDirectFolderBtn?.addEventListener('click', async () => {
  if (typeof window.showDirectoryPicker !== 'function') {
    updatePreview();
    return;
  }
  try {
    const handle = await window.showDirectoryPicker({
      id: 'rusty-squirrel-downloads',
      mode: 'readwrite',
    });
    await saveExtDirHandle(handle);
    const meta = await inspectAndVerifyDirectFolderHandle(handle, currentDirectFolderMeta);
    currentDirectFolderMeta = meta;
    currentExtHasHandle = true;
    currentExtFolderGranted = true;
    isEditingManualFolderPath = false;
    await chrome.storage.local.set({ [DIRECT_FOLDER_META_KEY]: meta });
    // Also persist direct_folder mode if user selected it and hasn't clicked Save yet
    const nextConfig = readFormConfig();
    if (nextConfig.downloadMode === 'direct_folder') {
      await chrome.storage.local.set({ rustySquirrelConfig: nextConfig });
    }
    updatePreview();
    if (typeof syncDupScannerFolderButtons === 'function') {
      syncDupScannerFolderButtons();
    }
    saveStatus.textContent = t('directFolderSavedNote').replace('{name}', meta.name);
  } catch (err) {
    if (err?.name === 'AbortError') {
      saveStatus.textContent = t('directFolderCancelled');
      return;
    }
    const errText = String(err?.message || err || '');
    if (/system files|sensitive|cannot open|can't open|restricted/i.test(errText)) {
      saveStatus.textContent = t('directFolderSystemErr');
    } else {
      saveStatus.textContent = t('directFolderGenericErr').replace('{error}', errText || 'error');
    }
  }
});

resetDirectFolderBtn?.addEventListener('click', async () => {
  try {
    await saveExtDirHandle(null);
  } catch {
    // Ignore IDB clear error
  }
  currentDirectFolderMeta = null;
  currentExtHasHandle = false;
  currentExtFolderGranted = false;
  isEditingManualFolderPath = false;
  await chrome.storage.local.remove(DIRECT_FOLDER_META_KEY);
  updatePreview();
  if (typeof syncDupScannerFolderButtons === 'function') {
    syncDupScannerFolderButtons();
  }
  saveStatus.textContent = t('directFolderResetNote');
});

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
const toggleWaStatusInput = document.getElementById('toggleWaStatus');
const toggleFbMediaInput = document.getElementById('toggleFbMedia');
const toggleThreadsMediaInput = document.getElementById('toggleThreadsMedia');
const toggleXMediaInput = document.getElementById('toggleXMedia');
const toggleTikTokMediaInput = document.getElementById('toggleTikTokMedia');
const extraPlatformsStatus = document.getElementById('extraPlatformsStatus');

async function refreshExtraPlatformToggles() {
  if (!chrome.permissions?.contains) return;
  try {
    const [waGranted, fbGranted, thGranted, xGranted, ttGranted] = await Promise.all([
      chrome.permissions.contains({ origins: WA_HOST_ORIGINS }),
      chrome.permissions.contains({ origins: FB_HOST_ORIGINS }),
      chrome.permissions.contains({ origins: THREADS_HOST_ORIGINS }),
      chrome.permissions.contains({ origins: X_HOST_ORIGINS }),
      chrome.permissions.contains({ origins: TIKTOK_HOST_ORIGINS }),
    ]);
    if (toggleWaStatusInput) toggleWaStatusInput.checked = Boolean(waGranted);
    if (toggleFbMediaInput) toggleFbMediaInput.checked = Boolean(fbGranted);
    if (toggleThreadsMediaInput) toggleThreadsMediaInput.checked = Boolean(thGranted);
    if (toggleXMediaInput) toggleXMediaInput.checked = Boolean(xGranted);
    if (toggleTikTokMediaInput) toggleTikTokMediaInput.checked = Boolean(ttGranted);
  } catch {
    // Ignore permissions read errors
  }
}

function setExtraPlatformsMessage(text, tone = 'info') {
  if (!extraPlatformsStatus) return;
  extraPlatformsStatus.textContent = text || '';
  if (tone === 'error') {
    extraPlatformsStatus.style.color = '#f43f5e';
  } else if (tone === 'success') {
    extraPlatformsStatus.style.color = '#10b981';
  } else {
    extraPlatformsStatus.style.color = '';
  }
}

async function handleExtraPlatformToggle(inputEl, origins, platformKey) {
  if (!inputEl || inputEl.disabled) return;
  if (!chrome.permissions?.request || !chrome.permissions?.remove) {
    inputEl.checked = !inputEl.checked;
    setExtraPlatformsMessage(t('extraUnsupported'), 'error');
    return;
  }
  const wantEnable = Boolean(inputEl.checked);
  inputEl.disabled = true;
  try {
    if (wantEnable) {
      const granted = await chrome.permissions.request({ origins });
      if (!granted) {
        inputEl.checked = false;
        setExtraPlatformsMessage(t('extraDenied'), 'error');
        return;
      }
      const syncRes = await chrome.runtime.sendMessage({
        type: 'RUSTY_SQUIRREL_SYNC_EXTRA_PLATFORMS',
        injectExistingTabs: true,
        platform: platformKey,
      });
      if (!syncRes?.ok) {
        setExtraPlatformsMessage(
          t('extraSyncFailed').replace('{error}', syncRes?.error || 'sync_failed'),
          'error'
        );
        return;
      }
      const enabledMsg =
        platformKey === 'whatsapp'
          ? t('extraWaEnabled')
          : platformKey === 'facebook'
            ? t('extraFbEnabled')
            : platformKey === 'threads'
              ? t('extraThreadsEnabled')
              : platformKey === 'tiktok'
                ? t('extraTikTokEnabled')
                : t('extraXEnabled');
      setExtraPlatformsMessage(enabledMsg, 'success');
    } else {
      await chrome.permissions.remove({ origins });
      const syncRes = await chrome.runtime.sendMessage({
        type: 'RUSTY_SQUIRREL_SYNC_EXTRA_PLATFORMS',
        injectExistingTabs: false,
        platform: platformKey,
      });
      if (syncRes && syncRes.ok === false) {
        setExtraPlatformsMessage(
          t('extraSyncFailed').replace('{error}', syncRes?.error || 'sync_failed'),
          'error'
        );
        return;
      }
      const disabledMsg =
        platformKey === 'whatsapp'
          ? t('extraWaDisabled')
          : platformKey === 'facebook'
            ? t('extraFbDisabled')
            : platformKey === 'threads'
              ? t('extraThreadsDisabled')
              : platformKey === 'tiktok'
                ? t('extraTikTokDisabled')
                : t('extraXDisabled');
      setExtraPlatformsMessage(disabledMsg, 'info');
    }
  } catch (err) {
    await refreshExtraPlatformToggles();
    setExtraPlatformsMessage(err?.message || t('extraDenied'), 'error');
  } finally {
    inputEl.disabled = false;
  }
}

toggleWaStatusInput?.addEventListener('change', () => {
  handleExtraPlatformToggle(toggleWaStatusInput, WA_HOST_ORIGINS, 'whatsapp');
});

toggleFbMediaInput?.addEventListener('change', () => {
  handleExtraPlatformToggle(toggleFbMediaInput, FB_HOST_ORIGINS, 'facebook');
});

toggleThreadsMediaInput?.addEventListener('change', () => {
  handleExtraPlatformToggle(toggleThreadsMediaInput, THREADS_HOST_ORIGINS, 'threads');
});

toggleXMediaInput?.addEventListener('change', () => {
  handleExtraPlatformToggle(toggleXMediaInput, X_HOST_ORIGINS, 'x');
});

toggleTikTokMediaInput?.addEventListener('change', () => {
  handleExtraPlatformToggle(toggleTikTokMediaInput, TIKTOK_HOST_ORIGINS, 'tiktok');
});

function focusDirectFolderFromHash() {
  if (window.location.hash !== '#direct-folder') return;
  if (downloadModeSelect && downloadModeSelect.value !== 'direct_folder') {
    downloadModeSelect.value = 'direct_folder';
    updatePreview();
  }
  if (directFolderPickerBox) {
    directFolderPickerBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const prevShadow = directFolderPickerBox.style.boxShadow;
    directFolderPickerBox.style.boxShadow = '0 0 0 3px rgba(245,158,11,0.55)';
    setTimeout(() => {
      directFolderPickerBox.style.boxShadow = prevShadow;
    }, 2200);
  }
}

window.addEventListener('hashchange', focusDirectFolderFromHash);

async function init() {
  const stored = await chrome.storage.local.get('rustySquirrelConfig');
  const merged = { ...DEFAULT_CONFIG, ...(stored?.rustySquirrelConfig || {}) };
  applyConfigToForm(merged);
  await refreshDirectFolderState();
  await refreshExtraPlatformToggles();
  focusDirectFolderFromHash();
  if (typeof refreshDupLauncherCard === 'function') {
    await refreshDupLauncherCard();
  }
}

languageSelect?.addEventListener('change', () => {
  applyLanguage(languageSelect.value);
  updatePreview();
  if (typeof refreshDupLauncherCard === 'function') {
    refreshDupLauncherCard();
  }
});

form.addEventListener('input', () => {
  saveStatus.textContent = '';
  updatePreview();
});

defaultDarkModeInput.addEventListener('change', () => {
  document.documentElement.classList.toggle('dark', defaultDarkModeInput.checked);
});

themeBtn.addEventListener('click', () => {
  defaultDarkModeInput.checked = !defaultDarkModeInput.checked;
  document.documentElement.classList.toggle('dark', defaultDarkModeInput.checked);
});

form.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const err = validateBaseFolder(baseFolderInput.value);
  if (err) {
    baseFolderError.textContent = err;
    baseFolderError.classList.remove('hidden');
    saveStatus.textContent = '';
    return;
  }
  const nextConfig = readFormConfig();
  await chrome.storage.local.set({ rustySquirrelConfig: nextConfig });
  document.documentElement.classList.toggle('dark', nextConfig.defaultDarkMode);
  saveStatus.textContent = t('savedMsg');
});

resetBtn.addEventListener('click', async () => {
  await chrome.storage.local.set({ rustySquirrelConfig: DEFAULT_CONFIG });
  applyConfigToForm(DEFAULT_CONFIG);
  saveStatus.textContent = t('resetMsg');
});

const statTotalFiles = document.getElementById('statTotalFiles');
const statTotalPhotos = document.getElementById('statTotalPhotos');
const statTotalVideos = document.getElementById('statTotalVideos');
const statTotalUnsaved = document.getElementById('statTotalUnsaved');
const historyListEl = document.getElementById('historyList');
const exportHistoryBtn = document.getElementById('exportHistoryBtn');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');
const lastBatchBox = document.getElementById('lastBatchBox');
const lastBatchSummary = document.getElementById('lastBatchSummary');
const diagLogOutput = document.getElementById('diagLogOutput');
const refreshLogsBtn = document.getElementById('refreshLogsBtn');
const sendLogsBtn = document.getElementById('sendLogsBtn');
const testLogSendBtn = document.getElementById('testLogSendBtn');
const telemetryStatusNote = document.getElementById('telemetryStatusNote');
const copyLogsBtn = document.getElementById('copyLogsBtn');
const clearLogsBtn = document.getElementById('clearLogsBtn');

let cachedDiagLogs = [];

function formatBatchSummaryForOptions(batch) {
  if (!batch?.metrics) return batch?.status || '';
  const m = batch.metrics;
  const isEn = getLang() === 'en';
  const base = isEn
    ? \`Queued: \${m.targetPosts} posts (\${m.targetFiles} files) · Downloaded: \${m.doneFiles}/\${m.targetFiles} files (\${m.donePosts}/\${m.targetPosts} posts)\`
    : \`Akan diunduh: \${m.targetPosts} post (\${m.targetFiles} file) · Terunduh: \${m.doneFiles}/\${m.targetFiles} file (\${m.donePosts}/\${m.targetPosts} post)\`;
  const full = m.autoUnsave
    ? isEn
      ? \`\${base} · Unsaved: \${m.unsaved}/\${m.targetPosts} posts\`
      : \`\${base} · Ter-unsave: \${m.unsaved}/\${m.targetPosts} post\`
    : base;
  return batch.status ? \`\${full} — \${batch.status}\` : full;
}

async function loadLocalRecords() {
  const stored = await chrome.storage.local.get([
    'rustySquirrelStats',
    'rustySquirrelDownloadHistory',
    'rustySquirrelDiagLogs',
    'rustySquirrelLastSavedBatch',
  ]);

  const stats = stored?.rustySquirrelStats || {};
  const history = Array.isArray(stored?.rustySquirrelDownloadHistory)
    ? stored.rustySquirrelDownloadHistory
    : [];
  const logs = Array.isArray(stored?.rustySquirrelDiagLogs) ? stored.rustySquirrelDiagLogs : [];
  const lastBatch = stored?.rustySquirrelLastSavedBatch || null;
  cachedDiagLogs = logs;

  if (statTotalFiles) statTotalFiles.textContent = String(Number(stats.totalFiles) || 0);
  if (statTotalPhotos) statTotalPhotos.textContent = String(Number(stats.totalPhotos) || 0);
  if (statTotalVideos) statTotalVideos.textContent = String(Number(stats.totalVideos) || 0);
  if (statTotalUnsaved) statTotalUnsaved.textContent = String(Number(stats.totalUnsaved) || 0);

  if (historyListEl) {
    historyListEl.textContent = '';
    if (history.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'history-empty';
      empty.textContent = t('historyEmpty');
      historyListEl.appendChild(empty);
    } else {
      for (const item of history.slice(0, 25)) {
        const row = document.createElement('div');
        row.className = 'history-item';
        const main = document.createElement('div');
        main.className = 'history-main';
        const fileEl = document.createElement('div');
        fileEl.className = 'history-file';
        fileEl.textContent = item.filename || item.shortcode || item.id;
        const metaEl = document.createElement('div');
        metaEl.className = 'history-meta';
        const when = item.timestamp ? new Date(item.timestamp).toLocaleString() : '';
        metaEl.textContent = \`@\${item.username || 'instagram'} · \${item.category || 'media'} · \${(item.format || 'photo').toUpperCase()}\${item.unsaved ? ' · ' + t('unsavedTag') : ''} · \${when}\`;
        main.appendChild(fileEl);
        main.appendChild(metaEl);
        row.appendChild(main);
        historyListEl.appendChild(row);
      }
    }
  }

  const batchText = formatBatchSummaryForOptions(lastBatch);
  if (lastBatchBox && lastBatchSummary) {
    lastBatchSummary.textContent = batchText;
    lastBatchBox.classList.toggle('hidden', !batchText);
  }

  if (diagLogOutput) {
    diagLogOutput.textContent = logs.length > 0 ? logs.join('\\n') : t('diagEmpty');
  }
}

exportHistoryBtn?.addEventListener('click', async () => {
  const stored = await chrome.storage.local.get([
    'rustySquirrelStats',
    'rustySquirrelDownloadHistory',
  ]);
  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      stats: stored?.rustySquirrelStats || {},
      history: stored?.rustySquirrelDownloadHistory || [],
    },
    null,
    2
  );
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = \`rusty-squirrel-history-\${new Date().toISOString().slice(0, 10)}.json\`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

clearHistoryBtn?.addEventListener('click', async () => {
  await chrome.storage.local.set({
    rustySquirrelDownloadHistory: [],
    rustySquirrelStats: {
      totalFiles: 0,
      totalPhotos: 0,
      totalVideos: 0,
      totalUnsaved: 0,
      byCategory: {},
      byUsername: {},
      lastDownloadAt: null,
    },
  });
  await loadLocalRecords();
});

refreshLogsBtn?.addEventListener('click', () => {
  loadLocalRecords();
});

copyLogsBtn?.addEventListener('click', async () => {
  if (cachedDiagLogs.length === 0) return;
  const text = cachedDiagLogs.join('\\n');
  try {
    await navigator.clipboard.writeText(text);
    copyLogsBtn.textContent = t('copiedLogs');
    setTimeout(() => {
      copyLogsBtn.textContent = t('copyLogs');
    }, 1800);
  } catch {
    // Fallback copy via textarea
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    copyLogsBtn.textContent = t('copiedLogs');
    setTimeout(() => {
      copyLogsBtn.textContent = t('copyLogs');
    }, 1800);
  }
});

function showTelemetryStatus(msg, isError) {
  if (!telemetryStatusNote) return;
  telemetryStatusNote.textContent = msg;
  telemetryStatusNote.classList.remove('hidden');
  telemetryStatusNote.style.color = isError ? '#fb7185' : '#10b981';
}

autoReportErrorsInput?.addEventListener('change', async () => {
  const cfg = readFormConfig();
  await chrome.storage.local.set({ rustySquirrelConfig: cfg });
});

sendLogsBtn?.addEventListener('click', async () => {
  const entries = cachedDiagLogs.length > 0 ? cachedDiagLogs.slice(-35) : ['[INFO] [extension] Manual diagnostic log export from Settings'];
  sendLogsBtn.disabled = true;
  sendLogsBtn.textContent = t('sendingLogs');
  try {
    const res = await chrome.runtime.sendMessage({
      type: 'RUSTY_SQUIRREL_SEND_DEBUG_LOG',
      platform: 'extension',
      trigger: 'manual',
      pageRoute: 'extension/options',
      summary: entries[entries.length - 1],
      entries,
    });
    if (res?.ok) {
      sendLogsBtn.textContent = t('sentLogs');
      showTelemetryStatus(t('telemetrySentOk').replace('{id}', res.batchId || 'ok'), false);
    } else if (res?.error === 'telemetry_not_configured') {
      showTelemetryStatus(t('telemetryNotConfigured'), true);
    } else {
      showTelemetryStatus(t('telemetrySendErr').replace('{error}', res?.error || 'unknown'), true);
    }
  } catch (err) {
    showTelemetryStatus(t('telemetrySendErr').replace('{error}', err?.message || 'unknown'), true);
  } finally {
    setTimeout(() => {
      sendLogsBtn.disabled = false;
      sendLogsBtn.textContent = t('sendLogs');
    }, 1800);
  }
});

testLogSendBtn?.addEventListener('click', async () => {
  testLogSendBtn.disabled = true;
  try {
    const res = await chrome.runtime.sendMessage({
      type: 'RUSTY_SQUIRREL_SEND_DEBUG_LOG',
      platform: 'extension',
      trigger: 'test',
      pageRoute: 'extension/options/test',
      summary: '[INFO] [TEST_PING] Rusty Squirrel telemetry connectivity test',
      entries: ['[INFO] [TEST_PING] Rusty Squirrel telemetry connectivity test'],
    });
    if (res?.ok) {
      showTelemetryStatus(t('telemetrySentOk').replace('{id}', res.batchId || 'ok'), false);
    } else if (res?.error === 'telemetry_not_configured') {
      showTelemetryStatus(t('telemetryNotConfigured'), true);
    } else {
      showTelemetryStatus(t('telemetrySendErr').replace('{error}', res?.error || 'unknown'), true);
    }
  } catch (err) {
    showTelemetryStatus(t('telemetrySendErr').replace('{error}', err?.message || 'unknown'), true);
  } finally {
    setTimeout(() => {
      testLogSendBtn.disabled = false;
    }, 1400);
  }
});

clearLogsBtn?.addEventListener('click', async () => {
  await chrome.storage.local.set({
    rustySquirrelDiagLogs: [],
    rustySquirrelLastSavedBatch: null,
  });
  await loadLocalRecords();
});

chrome.storage?.onChanged?.addListener((changes, area) => {
  if (area !== 'local') return;
  if (
    changes.rustySquirrelStats ||
    changes.rustySquirrelDownloadHistory ||
    changes.rustySquirrelDiagLogs ||
    changes.rustySquirrelLastSavedBatch
  ) {
    loadLocalRecords();
  }
  if (Object.prototype.hasOwnProperty.call(changes, DIRECT_FOLDER_META_KEY)) {
    refreshDirectFolderState();
  }
});

languageSelect?.addEventListener('change', () => {
  loadLocalRecords();
});

// ============================================================================
// Duplicate Scanner Launcher (opens dedicated scanner.html workspace tab)
// ============================================================================
const openDupScannerPageBtn = document.getElementById('openDupScannerPageBtn');
const dupSyncedFolderBar = document.getElementById('dupSyncedFolderBar');
const dupSyncedFolderText = document.getElementById('dupSyncedFolderText');
const dupSyncedFolderUrl = document.getElementById('dupSyncedFolderUrl');
const dupCacheBar = document.getElementById('dupCacheBar');
const dupCacheInfoText = document.getElementById('dupCacheInfoText');

const DUP_CACHE_DB_NAME = 'rusty_squirrel_dup_cache_v1';
const DUP_CACHE_DB_VERSION = 2;
const DUP_CACHE_FILES_STORE = 'files';
const DUP_CACHE_FOLDERS_STORE = 'folders';
const DUP_CACHE_DISMISSED_STORE = 'false_positives';
const DUP_CACHE_SCHEMA_VERSION = 1;

function resolveDupScannerFolderSyncState(input) {
  const folderName = String(input?.mainFolderName || '').trim();
  if (!folderName) {
    return {
      hasSyncedMainFolder: false,
      folderName: '',
      scanStrategy: 'pick',
      showOtherFolderOption: false,
      shouldPersistPickedHandleAsMain: false,
    };
  }
  if (input?.hasExtensionHandle) {
    return {
      hasSyncedMainFolder: true,
      folderName,
      scanStrategy: input?.handleGranted ? 'reuse_granted' : 'request_permission',
      showOtherFolderOption: true,
      shouldPersistPickedHandleAsMain: false,
    };
  }
  return {
    hasSyncedMainFolder: true,
    folderName,
    scanStrategy: 'pick_confirm_main',
    showOtherFolderOption: true,
    shouldPersistPickedHandleAsMain: true,
  };
}

function getDupFolderSyncState() {
  return resolveDupScannerFolderSyncState({
    mainFolderName: currentDirectFolderMeta?.name || '',
    hasExtensionHandle: currentExtHasHandle,
    handleGranted: currentExtFolderGranted,
    source: currentDirectFolderMeta?.source || '',
  });
}

function computeDupFolderScopeKey(folderName, isMainSyncedFolder) {
  const cleaned = String(folderName || '').trim().toLowerCase().replace(/\\s+/g, ' ');
  if (!cleaned) return '';
  return \`\${isMainSyncedFolder ? 'main' : 'folder'}::\${cleaned}\`;
}

function loadDupFolderSnapshotOnly(folderKey) {
  return new Promise((resolve) => {
    if (!folderKey || typeof indexedDB === 'undefined') {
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
      req.onsuccess = () => {
        const db = req.result;
        try {
          if (!db.objectStoreNames.contains(DUP_CACHE_FOLDERS_STORE)) {
            db.close();
            resolve(null);
            return;
          }
          const storeNames = db.objectStoreNames.contains(DUP_CACHE_DISMISSED_STORE)
            ? [DUP_CACHE_FOLDERS_STORE, DUP_CACHE_DISMISSED_STORE]
            : [DUP_CACHE_FOLDERS_STORE];
          const tx = db.transaction(storeNames, 'readonly');
          let snapVal = null;
          let dismissedCount = 0;
          const getReq = tx.objectStore(DUP_CACHE_FOLDERS_STORE).get(folderKey);
          getReq.onsuccess = () => {
            snapVal = getReq.result || null;
          };
          if (storeNames.includes(DUP_CACHE_DISMISSED_STORE)) {
            try {
              const cntReq = tx.objectStore(DUP_CACHE_DISMISSED_STORE).index('byFolder').count(IDBKeyRange.only(folderKey));
              cntReq.onsuccess = () => {
                dismissedCount = Number(cntReq.result) || 0;
              };
            } catch {
              // Ignore index count errors
            }
          }
          tx.oncomplete = () => {
            db.close();
            resolve(snapVal ? { ...snapVal, dismissedCount } : null);
          };
          tx.onerror = () => {
            db.close();
            resolve(null);
          };
          tx.onabort = () => {
            db.close();
            resolve(null);
          };
        } catch {
          try { db.close(); } catch { /* ignore */ }
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function syncDupScannerFolderButtons() {
  const sync = getDupFolderSyncState();
  if (dupSyncedFolderBar && dupSyncedFolderText) {
    if (sync.hasSyncedMainFolder) {
      let msgKey = 'dupSyncFromDock';
      if (sync.scanStrategy === 'reuse_granted') msgKey = 'dupSyncReady';
      else if (sync.scanStrategy === 'request_permission') msgKey = 'dupSyncReconfirm';
      dupSyncedFolderText.textContent = t(msgKey).replace('{name}', sync.folderName);
      dupSyncedFolderBar.classList.toggle('warn', sync.scanStrategy !== 'reuse_granted');
      dupSyncedFolderBar.classList.remove('hidden');
      if (dupSyncedFolderUrl) {
        const loc = formatMainFolderLocationDisplay(currentDirectFolderMeta, {
          lang: getLang(),
          downloadMode: 'direct_folder',
        });
        if (loc.fullUrl) {
          dupSyncedFolderUrl.textContent = loc.fullUrl;
          dupSyncedFolderUrl.title = loc.osPath;
          dupSyncedFolderUrl.classList.remove('hidden');
        } else if (loc.contentsSummary) {
          dupSyncedFolderUrl.textContent = getLang() === 'en'
            ? \`Contents: \${loc.contentsSummary}\`
            : \`Isi: \${loc.contentsSummary}\`;
          dupSyncedFolderUrl.classList.remove('hidden');
        } else {
          dupSyncedFolderUrl.classList.add('hidden');
        }
      }
    } else {
      dupSyncedFolderBar.classList.add('hidden');
      dupSyncedFolderUrl?.classList.add('hidden');
    }
  }
}

async function refreshDupLauncherCard() {
  syncDupScannerFolderButtons();
  if (!dupCacheBar || !dupCacheInfoText) return;
  const sync = getDupFolderSyncState();
  if (!sync.hasSyncedMainFolder) {
    dupCacheBar.classList.add('hidden');
    return;
  }
  const folderKey = computeDupFolderScopeKey(sync.folderName, true);
  const snap = await loadDupFolderSnapshotOnly(folderKey);
  if (!snap || snap.schemaVersion !== DUP_CACHE_SCHEMA_VERSION) {
    dupCacheBar.classList.add('hidden');
    return;
  }
  const isEn = getLang() === 'en';
  const when = snap.scannedAt ? new Date(snap.scannedAt).toLocaleString() : '';
  const exactCnt = Array.isArray(snap.exactGroups) ? snap.exactGroups.length : 0;
  const resCnt = Array.isArray(snap.resolutionGroups) ? snap.resolutionGroups.length : 0;
  const totalCnt = Number(snap.totalFilesScanned) || 0;
  const dismissedCnt = Number(snap.dismissedCount) || 0;
  const dismissedPart = dismissedCnt > 0
    ? isEn ? \` · \${dismissedCnt} marked not duplicate\` : \` · \${dismissedCnt} ditandai keliru\`
    : '';
  dupCacheInfoText.textContent = isEn
    ? \`⚡ Local index ready (\${totalCnt} media · \${exactCnt} exact · \${resCnt} diff-res groups\${dismissedPart}\${when ? ' · last scan ' + when : ''})\`
    : \`⚡ Indeks lokal siap (\${totalCnt} media · \${exactCnt} grup identik · \${resCnt} beda resolusi\${dismissedPart}\${when ? ' · terakhir ' + when : ''})\`;
  dupCacheBar.classList.remove('hidden');
}

async function openDuplicateScannerTab() {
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
}

openDupScannerPageBtn?.addEventListener('click', () => {
  openDuplicateScannerTab();
});

window.addEventListener('focus', () => {
  refreshDupLauncherCard();
});

init().then(() => loadLocalRecords());
`;


  return { optionsHtml, optionsCss, optionsJs };
}
