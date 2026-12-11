import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, FolderTree, RotateCcw, Save } from 'lucide-react';
import { SIMULATED_PROFILES } from '../data/mockProfiles';
import {
  DEFAULT_FOLDER_SETTINGS,
  buildAutoSavePath,
  validateFolderSettings,
  type ConflictAction,
  type FilenameTemplate,
  type FolderSettings,
} from '../utils/rustEngine';

interface FolderSettingsViewProps {
  settings: FolderSettings;
  onSaveSettings: (next: FolderSettings) => void;
}

export function FolderSettingsView({ settings, onSaveSettings }: FolderSettingsViewProps) {
  const [draft, setDraft] = useState<FolderSettings>(settings);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const sampleItems = useMemo(() => {
    const pub = SIMULATED_PROFILES[0].items;
    return [
      { label: 'Postingan Foto HD', item: pub.find((i) => i.category === 'post')! },
      { label: 'Story Vertikal', item: pub.find((i) => i.category === 'story')! },
      { label: 'Koleksi Highlight', item: pub.find((i) => i.category === 'highlight')! },
      { label: 'Video Reels 1080p', item: pub.find((i) => i.category === 'reel')! },
    ].filter((entry) => Boolean(entry.item));
  }, []);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const check = validateFolderSettings(draft);
    if (!check.valid) {
      setValidationError(check.error ?? 'Pengaturan folder tidak valid.');
      setSavedNotice(false);
      return;
    }
    setValidationError(null);
    onSaveSettings({ ...draft, baseFolder: draft.baseFolder.trim() });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const handleReset = () => {
    setDraft(DEFAULT_FOLDER_SETTINGS);
    setValidationError(null);
    onSaveSettings(DEFAULT_FOLDER_SETTINGS);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <div className="space-y-6 pb-12">
      <section className="space-y-2 max-w-2xl">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
          Folder Simpan Otomatis
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Tentukan folder tujuan di dalam direktori Unduhan Chrome & Brave. Konfigurasi ini langsung aktif di galeri pratinjau dan tersimpan ke paket ekstensi .zip Anda.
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
              Folder Utama (di dalam folder Downloads browser)
            </label>
            <input
              id="base-folder-input"
              type="text"
              value={draft.baseFolder}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, baseFolder: e.target.value }));
                if (validationError) setValidationError(null);
              }}
              placeholder="Contoh: Rusty Squirrel atau Arsip/Rusty Squirrel"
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
                Chrome & Brave menyimpan otomatis tanpa dialog pop-up ke subfolder ini.
              </p>
            )}
          </div>

          <fieldset className="space-y-3.5 pt-5 border-t border-black/[0.06] dark:border-white/[0.08]">
            <legend className="text-sm font-medium text-slate-900 dark:text-white mb-2">
              Pengelompokan Subfolder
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
                  Pisahkan berdasarkan nama pengguna (<code className="font-mono text-xs">/username</code>)
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Menjaga arsip setiap akun publik maupun profil privat tetap terpisah rapi.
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
                  Pisahkan jenis konten (postingan, story, highlight, reels)
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Sangat membantu saat mengunduh massal highlight dan reels.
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
                  Buat subfolder sesuai judul Highlight
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Mengelompokkan setiap album Highlight ke foldernya masing-masing.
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
                Format Nama File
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
                <option value="username_date_shortcode">Username + Tanggal + Shortcode</option>
                <option value="date_shortcode">Tanggal + Shortcode + Resolusi</option>
                <option value="username_shortcode">Username + Shortcode + Resolusi</option>
                <option value="shortcode_only">Shortcode + Resolusi saja</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="conflict-policy"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Jika Nama File Sudah Ada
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
                <option value="uniquify">Tambahkan nomor otomatis (aman)</option>
                <option value="overwrite">Timpa file lama</option>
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
                  Selalu pilih resolusi HD / asli tertinggi secara otomatis
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Mesin Rust membandingkan piksel & bitrate agar tidak mengunduh thumbnail kecil.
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
                  Gunakan Mode Gelap bawaan di popup ekstensi Chrome & Brave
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
                <span>Simpan Pengaturan</span>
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
                <span>Tersimpan lokal</span>
              </span>
            )}
          </div>
        </form>

        {/* Live Glass Path Preview */}
        <aside className="lg:col-span-5 liquid-glass rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FolderTree className="w-4 h-4 text-[#E1306C]" />
            <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              Pratinjau Jalur Simpan Otomatis
            </h2>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Lokasi otomatis tempat Chrome & Brave menyimpan setiap jenis konten Instagram.
          </p>

          <div className="space-y-3" data-testid="path-preview-list">
            {sampleItems.map(({ label, item }) => {
              const previewPath = buildAutoSavePath(item, draft);
              return (
                <div
                  key={label}
                  className="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] space-y-1"
                >
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    {label}
                  </div>
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 break-all">
                    Downloads/{previewPath}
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
