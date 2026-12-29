import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, FolderTree, RotateCcw, Save } from 'lucide-react';
import { SIMULATED_PROFILES } from '../data/mockProfiles';
import {
  DEFAULT_FOLDER_SETTINGS,
  buildAutoSavePath,
  buildZipBundleFilename,
  normalizeRelativeFolderParts,
  validateFolderSettings,
  type AppLanguage,
  type ConflictAction,
  type DownloadMode,
  type FilenameTemplate,
  type FolderSettings,
} from '../utils/rustEngine';

interface FolderSettingsViewProps {
  settings: FolderSettings;
  language: AppLanguage;
  onSaveSettings: (next: FolderSettings) => void;
}

export function FolderSettingsView({
  settings,
  language,
  onSaveSettings,
}: FolderSettingsViewProps) {
  const isEn = language === 'en';
  const [draft, setDraft] = useState<FolderSettings>(settings);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft((prev) => ({ ...prev, language }));
    if (validationError) {
      const check = validateFolderSettings(draft, language);
      setValidationError(check.valid ? null : check.error ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  const sampleItems = useMemo(() => {
    const pub = SIMULATED_PROFILES[0].items;
    return [
      {
        label: isEn ? 'HD Photo Post' : 'Postingan Foto HD',
        item: pub.find((i) => i.category === 'post')!,
      },
      {
        label: isEn ? 'Vertical Story' : 'Story Vertikal',
        item: pub.find((i) => i.category === 'story')!,
      },
      {
        label: isEn ? 'Highlight Collection' : 'Koleksi Highlight',
        item: pub.find((i) => i.category === 'highlight')!,
      },
      {
        label: isEn ? '1080p Reels Video' : 'Video Reels 1080p',
        item: pub.find((i) => i.category === 'reel')!,
      },
    ].filter((entry) => Boolean(entry.item));
  }, [isEn]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const check = validateFolderSettings(draft, language);
    if (!check.valid) {
      setValidationError(
        check.error ?? (isEn ? 'Invalid folder settings.' : 'Pengaturan folder tidak valid.')
      );
      setSavedNotice(false);
      return;
    }
    setValidationError(null);
    onSaveSettings({ ...draft, baseFolder: draft.baseFolder.trim(), language });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const handleReset = () => {
    const resetValues: FolderSettings = { ...DEFAULT_FOLDER_SETTINGS, language };
    setDraft(resetValues);
    setValidationError(null);
    onSaveSettings(resetValues);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <div className="space-y-6 pb-12">
      <section className="space-y-2 max-w-2xl">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
          {isEn ? 'Automatic Save Folders' : 'Folder Simpan Otomatis'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          {isEn
            ? 'Configure your destination folder inside Chrome & Brave Downloads. These defaults update the live preview immediately and are bundled into your downloadable .zip extension.'
            : 'Tentukan folder tujuan di dalam direktori Unduhan Chrome & Brave. Konfigurasi ini langsung aktif di pratinjau dan tersimpan ke paket ekstensi .zip Anda.'}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {isEn
            ? 'Stash (single save) and Hoard (bulk archive) stay in the UI — your folders always stay cleanly organized as RustySquirrel / username / Posts, Reels, Stories, Highlights.'
            : 'Stash (memungut satuan) dan Hoard (mengumpulkan massal) dipakai di antarmuka — folder Anda tetap rapi: RustySquirrel / username / Posts, Reels, Stories, Highlights.'}
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-7 liquid-glass rounded-3xl p-6 space-y-6"
        >
          <div className="space-y-2">
            <label
              htmlFor="base-folder-input"
              className="block text-sm font-medium text-slate-900 dark:text-white"
            >
              {isEn
                ? 'Base Folder (inside browser Downloads directory)'
                : 'Folder Utama (di dalam folder Downloads browser)'}
            </label>
            <input
              id="base-folder-input"
              type="text"
              value={draft.baseFolder}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, baseFolder: e.target.value }));
                if (validationError) setValidationError(null);
              }}
              placeholder={
                isEn
                  ? 'e.g. RustySquirrel or Archive/RustySquirrel'
                  : 'Contoh: RustySquirrel atau Arsip/RustySquirrel'
              }
              aria-invalid={Boolean(validationError)}
              className="w-full h-11 px-4 rounded-2xl liquid-glass-control text-sm font-mono text-slate-950 dark:text-white focus-visible:outline-2 focus-visible:outline-[#E1306C]"
            />
            {validationError ? (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{validationError}</span>
              </p>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn
                  ? 'Chrome & Brave save files silently into this subfolder without Save-As popups.'
                  : 'Chrome & Brave menyimpan otomatis tanpa dialog pop-up ke subfolder ini.'}
              </p>
            )}
          </div>

          <div className="space-y-2 pt-5 border-t border-black/[0.06] dark:border-white/[0.08]">
            <label
              htmlFor="download-mode"
              className="block text-sm font-medium text-slate-900 dark:text-white"
            >
              {isEn ? 'Download Mode (Optional)' : 'Mode Unduhan (Opsional)'}
            </label>
            <select
              id="download-mode"
              value={draft.downloadMode || 'browser'}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  downloadMode: e.target.value as DownloadMode,
                }))
              }
              className="w-full h-11 px-4 rounded-2xl liquid-glass-control text-sm text-slate-900 dark:text-white bg-white dark:bg-[#171923] focus-visible:outline-2 focus-visible:outline-[#E1306C]"
            >
              <option value="browser">
                {isEn
                  ? 'Standard Browser — Normal Chrome/Brave downloads (Default)'
                  : 'Standar Browser — Unduhan Chrome/Brave biasa (Default)'}
              </option>
              <option value="direct_folder">
                {isEn
                  ? 'Direct Folder Write — Bypass Save As dialogs completely'
                  : 'Tulis Langsung ke Folder — Lewati dialog Save As sepenuhnya'}
              </option>
              <option value="zip_bundle">
                {isEn
                  ? 'Single .zip Bundle — Combine batches so Save As opens once'
                  : 'Bundel 1 File .zip — Gabungkan batch agar dialog muncul 1x saja'}
              </option>
            </select>
            <p
              data-testid="download-mode-hint"
              className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed"
            >
              {draft.downloadMode === 'direct_folder'
                ? isEn
                  ? 'Pick a dedicated subfolder once on Instagram (File System Access API). Afterward, HD files write straight to disk with zero browser Save As dialogs.'
                  : 'Pilih subfolder khusus sekali di Instagram (File System Access API). Setelah diizinkan, semua file HD langsung ditulis ke disk tanpa dialog Save As sama sekali.'
                : draft.downloadMode === 'zip_bundle'
                  ? isEn
                    ? 'Packs multi-slide posts or Saved batches into 1 .zip archive (auto-splitting every ~40 MB if very large) so Chrome/Brave only asks Save As once per batch.'
                    : 'Menggabungkan carousel atau batch Tersimpan ke 1 arsip .zip (otomatis terpecah per ~40 MB jika sangat besar) sehingga dialog Save As hanya muncul 1x per batch.'
                  : isEn
                    ? 'Default behavior: each file is saved via Chrome/Brave download manager into your configured Downloads subfolder.'
                    : 'Perilaku bawaan: setiap file disimpan melalui manajer unduhan Chrome/Brave ke subfolder Downloads pilihan Anda.'}
            </p>
            {draft.downloadMode === 'direct_folder' && (
              <p
                data-testid="direct-folder-brave-note"
                className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-2xl px-3.5 py-2.5 leading-relaxed"
              >
                {isEn
                  ? 'Brave note: Brave disables File System Access API by default. Enable brave://flags/#file-system-access-api and relaunch, or pick "Single .zip Bundle" which works immediately with zero flags.'
                  : 'Catatan Brave: Brave menonaktifkan File System Access API secara bawaan. Aktifkan brave://flags/#file-system-access-api lalu Relaunch, atau pakai mode "Bundel 1 File .zip" yang langsung jalan tanpa ubah flag.'}
              </p>
            )}
          </div>

          <fieldset className="space-y-3.5 pt-5 border-t border-black/[0.06] dark:border-white/[0.08]">
            <legend className="text-sm font-medium text-slate-900 dark:text-white mb-2">
              {isEn ? 'Subfolder Grouping' : 'Pengelompokan Subfolder'}
            </legend>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.groupByUsername}
                onChange={(e) => setDraft((prev) => ({ ...prev, groupByUsername: e.target.checked }))}
                className="mt-1 w-4 h-4 rounded accent-[#E1306C]"
              />
              <span>
                <span className="block text-sm text-slate-900 dark:text-slate-100 font-medium">
                  {isEn ? 'Group by username (' : 'Pisahkan berdasarkan nama pengguna ('}
                  <code className="font-mono text-xs">/username</code>)
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {isEn
                    ? 'Keeps archives from every public or private account neatly separated.'
                    : 'Menjaga arsip setiap akun publik maupun profil privat tetap terpisah rapi.'}
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.groupByCategory}
                onChange={(e) => setDraft((prev) => ({ ...prev, groupByCategory: e.target.checked }))}
                className="mt-1 w-4 h-4 rounded accent-[#E1306C]"
              />
              <span>
                <span className="block text-sm text-slate-900 dark:text-slate-100 font-medium">
                  {isEn
                    ? 'Group by Instagram category (Posts, Reels, Stories, Highlights)'
                    : 'Pisahkan kategori Instagram (Posts, Reels, Stories, Highlights)'}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {isEn
                    ? 'Items hoarded from Saved automatically route into Posts or Reels—no redundant saved folder.'
                    : 'Konten yang dikumpulkan dari Saved otomatis masuk ke Posts atau Reels—tanpa folder saved terpisah.'}
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.groupHighlightSubfolder}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, groupHighlightSubfolder: e.target.checked }))
                }
                className="mt-1 w-4 h-4 rounded accent-[#E1306C]"
              />
              <span>
                <span className="block text-sm text-slate-900 dark:text-slate-100 font-medium">
                  {isEn
                    ? 'Create subfolder per Highlight title'
                    : 'Buat subfolder sesuai judul Highlight'}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {isEn
                    ? 'Places each Highlight album into its own dedicated folder.'
                    : 'Mengelompokkan setiap album Highlight ke foldernya masing-masing.'}
                </span>
              </span>
            </label>
          </fieldset>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5 border-t border-black/[0.06] dark:border-white/[0.08]">
            <div className="space-y-1.5">
              <label
                htmlFor="filename-template"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {isEn ? 'Filename Template' : 'Format Nama File'}
              </label>
              <select
                id="filename-template"
                value={draft.filenameTemplate}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    filenameTemplate: e.target.value as FilenameTemplate,
                  }))
                }
                className="w-full h-10 px-3.5 rounded-2xl liquid-glass-control text-sm text-slate-900 dark:text-white bg-white dark:bg-[#171923] focus-visible:outline-2 focus-visible:outline-[#E1306C]"
              >
                <option value="username_date_shortcode">
                  {isEn ? 'Username + Date + Shortcode' : 'Username + Tanggal + Shortcode'}
                </option>
                <option value="date_shortcode">
                  {isEn ? 'Date + Shortcode + Resolution' : 'Tanggal + Shortcode + Resolusi'}
                </option>
                <option value="username_shortcode">
                  {isEn ? 'Username + Shortcode + Resolution' : 'Username + Shortcode + Resolusi'}
                </option>
                <option value="shortcode_only">
                  {isEn ? 'Shortcode + Resolution only' : 'Shortcode + Resolusi saja'}
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="conflict-policy"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {isEn ? 'When Filename Already Exists' : 'Jika Nama File Sudah Ada'}
              </label>
              <select
                id="conflict-policy"
                value={draft.conflictAction}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    conflictAction: e.target.value as ConflictAction,
                  }))
                }
                className="w-full h-10 px-3.5 rounded-2xl liquid-glass-control text-sm text-slate-900 dark:text-white bg-white dark:bg-[#171923] focus-visible:outline-2 focus-visible:outline-[#E1306C]"
              >
                <option value="uniquify">
                  {isEn ? 'Auto-append unique number (safe)' : 'Tambahkan nomor otomatis (aman)'}
                </option>
                <option value="overwrite">
                  {isEn ? 'Overwrite existing file' : 'Timpa file lama'}
                </option>
              </select>
            </div>
          </div>

          <div className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08] space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.alwaysSelectHighestHd}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, alwaysSelectHighestHd: e.target.checked }))
                }
                className="mt-1 w-4 h-4 rounded accent-[#E1306C]"
              />
              <span>
                <span className="block text-sm text-slate-900 dark:text-slate-100 font-medium">
                  {isEn
                    ? 'Always pick highest original HD resolution automatically'
                    : 'Selalu pilih resolusi HD / asli tertinggi secara otomatis'}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {isEn
                    ? 'The Rust engine ranks pixel area & bitrate so compressed thumbnails are never saved.'
                    : 'Mesin Rust membandingkan piksel & bitrate agar tidak mengunduh thumbnail kecil.'}
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(draft.skipCollectionUnsave)}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, skipCollectionUnsave: e.target.checked }))
                }
                className="mt-1 w-4 h-4 rounded accent-[#E1306C]"
              />
              <span>
                <span className="block text-sm text-slate-900 dark:text-slate-100 font-medium">
                  {isEn
                    ? 'Keep Collection items saved during auto-unsave (do not unsave)'
                    : 'Pertahankan item di Collection saat auto-unsave (jangan di-unsave)'}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {isEn
                    ? 'Still downloads posts inside an Instagram Collection, but cancels the 2-click unsave confirmation so they remain saved.'
                    : 'Tetap mengunduh item yang masuk Collection, tetapi membatalkan konfirmasi 2 klik sehingga tidak ter-unsave.'}
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(draft.skipVideoOnlyPosts)}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, skipVideoOnlyPosts: e.target.checked }))
                }
                className="mt-1 w-4 h-4 rounded accent-[#E1306C]"
              />
              <span>
                <span className="block text-sm text-slate-900 dark:text-slate-100 font-medium">
                  {isEn
                    ? 'Skip video-only posts by default (Reels & pure-video posts)'
                    : 'Lewati postingan video murni secara default (Reels & video saja)'}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {isEn
                    ? 'Mixed photo + video carousels are still downloaded in full. Skipped posts are never auto-unsaved.'
                    : 'Carousel campuran foto + video tetap diunduh lengkap. Postingan yang dilewati tidak akan di-unsave.'}
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.wheelSlideNavigation !== false}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, wheelSlideNavigation: e.target.checked }))
                }
                className="mt-1 w-4 h-4 rounded accent-[#E1306C]"
              />
              <span>
                <span className="block text-sm text-slate-900 dark:text-slate-100 font-medium">
                  {isEn
                    ? 'Flip carousel slides with mouse wheel & touchpad swipe'
                    : 'Geser slide postingan carousel dengan scroll mouse & swipe touchpad'}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {isEn
                    ? 'Hover over a multi-slide post (Instagram, Threads, TikTok photos) and scroll up/down or two-finger swipe left/right on a touchpad to flip slides. Passes through smoothly at the first and last slide.'
                    : 'Arahkan kursor ke media postingan multi-slide (Instagram, Threads, foto TikTok) lalu scroll atas/bawah atau swipe 2 jari kiri/kanan di touchpad untuk menggeser slide. Scroll halaman tetap normal di slide pertama dan terakhir.'}
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.defaultDarkMode}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, defaultDarkMode: e.target.checked }))
                }
                className="mt-1 w-4 h-4 rounded accent-[#E1306C]"
              />
              <span>
                <span className="block text-sm text-slate-900 dark:text-slate-100 font-medium">
                  {isEn
                    ? 'Use Dark Mode by default in Chrome & Brave extension popup'
                    : 'Gunakan Mode Gelap bawaan di popup ekstensi Chrome & Brave'}
                </span>
              </span>
            </label>
          </div>

          <div className="pt-5 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="submit"
                className="ig-primary-btn h-10 px-5 rounded-full text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                <span>{isEn ? 'Save Settings' : 'Simpan Pengaturan'}</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="h-10 px-4 rounded-full liquid-glass-control text-slate-700 dark:text-slate-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.1] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            {savedNotice && (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isEn ? 'Saved locally' : 'Tersimpan lokal'}</span>
              </span>
            )}
          </div>
        </form>

        {/* Live Glass Path Preview */}
        <aside className="lg:col-span-5 liquid-glass rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FolderTree className="w-4 h-4 text-[#E1306C]" />
            <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              {isEn ? 'Live Auto-Save Path Preview' : 'Pratinjau Jalur Simpan Otomatis'}
            </h2>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {draft.downloadMode === 'direct_folder'
              ? isEn
                ? 'Subfolder layout written directly inside the folder you authorize via File System Access API.'
                : 'Struktur subfolder yang langsung ditulis di dalam folder lokal pilihan Anda lewat File System Access API.'
              : draft.downloadMode === 'zip_bundle'
                ? isEn
                  ? 'Single-file downloads use the paths below; multi-slide & Saved batches are packed into 1 .zip archive.'
                  : 'Unduhan 1 file memakai jalur di bawah; carousel & batch Tersimpan digabung menjadi 1 arsip .zip.'
                : isEn
                  ? 'Exact destination paths Chrome & Brave will use for each Instagram media category.'
                  : 'Lokasi otomatis tempat Chrome & Brave menyimpan setiap jenis konten Instagram.'}
          </p>

          {draft.downloadMode === 'zip_bundle' && (
            <div
              data-testid="zip-bundle-preview"
              className="p-3.5 rounded-2xl bg-[#E1306C]/[0.07] dark:bg-[#E1306C]/[0.14] border border-[#E1306C]/25 space-y-1"
            >
              <div className="text-xs font-semibold text-[#E1306C] dark:text-pink-300">
                {isEn ? 'Batch / Carousel .zip Archive (1x Save As)' : 'Arsip .zip Batch / Carousel (1x Save As)'}
              </div>
              <div className="font-mono text-[11px] text-slate-700 dark:text-slate-200 break-all">
                Downloads/{(draft.baseFolder || 'RustySquirrel').trim()}/
                {buildZipBundleFilename('saved', 'rusty.acorns', 5, '2026-12-11')}
              </div>
            </div>
          )}

          <div className="space-y-3" data-testid="path-preview-list">
            {sampleItems.map(({ label, item }) => {
              const previewPath = buildAutoSavePath(item, draft);
              const normalized = normalizeRelativeFolderParts(
                previewPath,
                (draft.baseFolder || 'RustySquirrel').trim()
              );
              const directRelative = [...normalized.dirs, normalized.filename].join('/');
              const renderedPath =
                draft.downloadMode === 'direct_folder'
                  ? `${isEn ? '[Chosen Folder]' : '[Folder Pilihan]'}/${directRelative}`
                  : `Downloads/${previewPath}`;
              return (
                <div
                  key={label}
                  className="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] space-y-1"
                >
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    {label}
                  </div>
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 break-all">
                    {renderedPath}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
