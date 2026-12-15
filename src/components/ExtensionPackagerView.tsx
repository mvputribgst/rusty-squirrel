import { useMemo, useState } from 'react';
import { BookmarkCheck, CheckCircle2, Cpu, Download, FileArchive, ShieldCheck } from 'lucide-react';
import { generateExtensionFiles } from '../utils/extensionGenerator';
import { EXTENSION_BASE_VERSION } from '../utils/extensionVersion';
import { generateExtensionPngIcon, pngBytesToDataUrl } from '../utils/pngGenerator';
import type { AppLanguage, FolderSettings } from '../utils/rustEngine';

interface ExtensionPackagerViewProps {
  settings: FolderSettings;
  language: AppLanguage;
  lastBuildInfo: { filename: string; fileCount: number; timestamp: string } | null;
  onDownloadExtension: () => void;
  onInspectSource: (filePath: string) => void;
}

export function ExtensionPackagerView({
  settings,
  language,
  lastBuildInfo,
  onDownloadExtension,
  onInspectSource,
}: ExtensionPackagerViewProps) {
  const isEn = language === 'en';
  const [browserTab, setBrowserTab] = useState<'chrome' | 'brave'>('chrome');
  const files = useMemo(() => generateExtensionFiles(settings), [settings]);
  const iconPreviewUrl = useMemo(() => pngBytesToDataUrl(generateExtensionPngIcon(128)), []);

  const rustFilesCount = files.filter((f) => f.category === 'rust').length;
  const extensionFilesCount = files.filter((f) => f.category === 'extension').length;

  const installSteps = isEn
    ? browserTab === 'chrome'
      ? [
          'Click Download Extension Package (.zip) and extract the archive into a permanent folder on your computer.',
          'Open Google Chrome and navigate to chrome://extensions in the address bar.',
          'Enable Developer mode in the top-right corner.',
          'Click Load unpacked and select the extracted rusty-squirrel-extension folder.',
          'Visit instagram.com (posts, stories, highlights, reels, private profiles, or /saved/all-posts/) and Stash or Hoard media locally.',
        ]
      : [
          'Click Download Extension Package (.zip) and extract the archive into a permanent folder on your computer.',
          'Open Brave Browser and navigate to brave://extensions in the address bar.',
          'Enable Developer mode in the top-right corner — works smoothly alongside Brave Shields.',
          'Click Load unpacked and select the extracted rusty-squirrel-extension folder.',
          'Open instagram.com in Brave and use the Stash button, unified Profile/Saved/Story/Reels floating docks, or the extension popup.',
        ]
    : browserTab === 'chrome'
    ? [
        'Klik Unduh Paket Ekstensi (.zip) lalu ekstrak arsip ke folder permanen di komputer Anda.',
        'Buka Google Chrome dan ketik chrome://extensions di bilah alamat.',
        'Aktifkan Developer mode (Mode pengembang) di pojok kanan atas.',
        'Klik Load unpacked (Muat yang belum dikemas) lalu pilih folder rusty-squirrel-extension.',
        'Buka instagram.com (postingan, story, highlight, reels, profil privat, atau /saved/all-posts/) lalu mulai Stash atau Hoard secara lokal.',
      ]
    : [
        'Klik Unduh Paket Ekstensi (.zip) lalu ekstrak arsip ke folder permanen di komputer Anda.',
        'Buka Brave Browser dan ketik brave://extensions di bilah alamat.',
        'Aktifkan Developer mode di pojok kanan atas — berjalan mulus bersama Brave Shields.',
        'Klik Load unpacked lalu pilih folder rusty-squirrel-extension.',
        'Buka instagram.com di Brave lalu pakai tombol Stash, dock seragam Profil/Saved/Story/Reels, atau popup ekstensi.',
      ];

  return (
    <div className="space-y-6 pb-12">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div className="flex items-start gap-4 max-w-2xl">
          <img
            src={iconPreviewUrl}
            alt={isEn ? 'Rusty Squirrel extension icon' : 'Logo ekstensi Rusty Squirrel'}
            width={56}
            height={56}
            className="w-14 h-14 rounded-2xl shrink-0 shadow-lg ring-1 ring-black/10 dark:ring-white/15"
          />
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
              {isEn
                ? `Install Rusty Squirrel v${EXTENSION_BASE_VERSION} on Chrome & Brave`
                : `Pasang Rusty Squirrel v${EXTENSION_BASE_VERSION} di Chrome & Brave`}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {isEn
                ? 'Manifest V3 bundle with Stash, Hoard (default 30), and Forage keyboard triage on Saved & Profile pages (Y = Stash + Next, N = Skip), Keep Collections guard, compact 4-mode docks (Acorn mini icon), clean RustySquirrel/<username>/Posts|Reels|Stories|Highlights folders, Direct Folder & .zip modes, and the Rust/WASM crate.'
                : 'Bundel Manifest V3 lengkap dengan kontrol Stash, Hoard (default 30), dan Mode Forage (memilah satu per satu) di halaman Saved & Profil (Y = Stash + Next, N = Lewati), pelindung item Collection, dock 4 mode ringkas (ikon kecil buah ek), folder rapi RustySquirrel/<username>/Posts|Reels|Stories|Highlights, mode Folder Langsung & .zip, serta crate Rust/WASM.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDownloadExtension}
          className="ig-primary-btn h-11 px-5 rounded-full text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <Download className="w-4 h-4" />
          <span>{isEn ? 'Download Extension Package (.zip)' : 'Unduh Paket Ekstensi (.zip)'}</span>
        </button>
      </section>

      {lastBuildInfo && (
        <div
          role="status"
          data-testid="extension-build-status"
          className="liquid-glass rounded-2xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-700 dark:text-emerald-300"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>
              {isEn ? (
                <>
                  Archive <strong className="font-mono">{lastBuildInfo.filename}</strong> built ({lastBuildInfo.fileCount} files) at {lastBuildInfo.timestamp}.
                </>
              ) : (
                <>
                  Arsip <strong className="font-mono">{lastBuildInfo.filename}</strong> berhasil dibuat ({lastBuildInfo.fileCount} file) pada {lastBuildInfo.timestamp}.
                </>
              )}
            </span>
          </span>
          <span className="font-mono text-[11px] opacity-80">
            Downloads/{settings.baseFolder || 'RustySquirrel'}/
          </span>
        </div>
      )}

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="liquid-glass rounded-3xl p-5 space-y-2">
          <Cpu className="w-5 h-5 text-[#E1306C]" />
          <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
            {isEn ? 'Shortcode Decoding & Native HD Video' : 'Dekode Shortcode & Video HD Asli'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {isEn ? (
              <>
                Converts public (11-char) and private (38–39-char) shortcodes into <code className="font-mono text-[11px]">media_id</code> to download non-blob <code className="font-mono text-[11px]">MP4</code> Reels & full carousel slides.
              </>
            ) : (
              <>
                Mengonversi shortcode publik (11 karakter) maupun privat (38–39 karakter) ke <code className="font-mono text-[11px]">media_id</code> untuk mengambil video <code className="font-mono text-[11px]">MP4</code> HD non-blob & seluruh slide carousel.
              </>
            )}
          </p>
        </div>

        <div className="liquid-glass rounded-3xl p-5 space-y-2">
          <BookmarkCheck className="w-5 h-5 text-[#E1306C]" />
          <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
            {isEn ? 'Hoard, Forage (Y/N) & Collection Guard' : 'Hoard, Mode Forage (Y/N) & Pelindung Koleksi'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {isEn ? (
              <>
                On <code className="font-mono text-[11px]">/saved/</code> and profiles, bulk <strong>Hoard</strong> (default <strong>30</strong>) or sift post-by-post in <strong>Forage</strong> mode (press <strong>Y</strong> to Stash + Next, <strong>N</strong> to Skip), with auto-unsave and a Keep collections guard on Saved.
              </>
            ) : (
              <>
                Di <code className="font-mono text-[11px]">/saved/</code> dan halaman profil, jalankan <strong>Hoard</strong> (default <strong>30</strong>) atau <strong>Forage</strong> untuk memilah satu per satu (tekan <strong>Y</strong> = Stash + Next, <strong>N</strong> = Lewati), lengkap dengan auto-unsave dan pelindung Collection di Saved.
              </>
            )}
          </p>
        </div>

        <div className="liquid-glass rounded-3xl p-5 space-y-2">
          <ShieldCheck className="w-5 h-5 text-emerald-500" />
          <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
            {isEn ? 'Story/Highlight, Bilingual UI & 100% Local' : 'Story/Highlight, Dwibahasa & 100% Lokal'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {isEn ? (
              <>
                Includes crisp 16/48/128px PNG icons, Indonesian & English UI in popup/options/docks, Story/Highlight <code className="font-mono text-[11px]">reels_media</code>, and Instagram-only <code className="font-mono text-[11px]">host_permissions</code>.
              </>
            ) : (
              <>
                Menyertakan ikon tupai PNG 16/48/128px, antarmuka ID/EN di popup/pengaturan/dock, Story/Highlight <code className="font-mono text-[11px]">reels_media</code>, serta <code className="font-mono text-[11px]">host_permissions</code> khusus Instagram.
              </>
            )}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 liquid-glass rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              {isEn ? 'Installation Steps' : 'Langkah Pemasangan'}
            </h2>

            <div className="inline-flex items-center p-1 rounded-full liquid-glass-control gap-1">
              <button
                type="button"
                onClick={() => setBrowserTab('chrome')}
                className={`px-3.5 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                  browserTab === 'chrome'
                    ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                Chrome
              </button>
              <button
                type="button"
                onClick={() => setBrowserTab('brave')}
                className={`px-3.5 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap ${
                  browserTab === 'brave'
                    ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                Brave
              </button>
            </div>
          </div>

          <ol className="space-y-3.5 text-sm text-slate-700 dark:text-slate-300">
            {installSteps.map((step, index) => (
              <li key={step} className="flex items-start gap-3">
                <span className="font-mono tabular-nums text-xs font-semibold text-[#E1306C] mt-0.5 shrink-0">
                  0{index + 1}.
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>

          <div
            data-testid="packager-usage-tips"
            className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2"
          >
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {isEn
                ? 'Background Tabs & Direct Folder Tips'
                : 'Tips Unduh di Latar Belakang & Folder Langsung'}
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <li>
                {isEn ? (
                  <>
                    <strong>Background tabs:</strong> Downloads keep running when you switch tabs, provided the Instagram tab stays open and <code className="font-mono text-[11px]">instagram.com</code> is not put to sleep by browser <strong>Memory Saver</strong>. For big batches with <strong>Auto-Unsave</strong>, placing Instagram in a separate window keeps DOM unsave fastest.
                  </>
                ) : (
                  <>
                    <strong>Tab latar belakang:</strong> Unduhan tetap jalan meski Anda pindah tab, selama tab Instagram tidak ditutup atau ditidurkan <strong>Memory Saver</strong>. Untuk batch besar dengan <strong>Unsave otomatis</strong>, meletakkannya di jendela terpisah menjaga proses unsave tetap cepat.
                  </>
                )}
              </li>
              <li>
                {isEn ? (
                  <>
                    <strong>Direct Folder on Brave:</strong> Enable <code className="font-mono text-[11px]">brave://flags/#file-system-access-api</code> and relaunch to use Direct Folder Write, or use <strong>Single .zip Bundle</strong> with zero browser flags.
                  </>
                ) : (
                  <>
                    <strong>Tulis Langsung di Brave:</strong> Aktifkan <code className="font-mono text-[11px]">brave://flags/#file-system-access-api</code> lalu Relaunch, atau gunakan mode <strong>Bundel 1 File .zip</strong> tanpa ubah pengaturan browser.
                  </>
                )}
              </li>
            </ul>
          </div>

          <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {isEn
                ? 'Optional: Recompile Rust Core to WebAssembly'
                : 'Opsional: Kompilasi Ulang Inti Rust ke WASM'}
            </h3>
            <pre className="p-3.5 rounded-2xl bg-slate-950/90 text-slate-100 font-mono text-xs overflow-x-auto border border-white/10">
              <code>{`cd rusty-squirrel-extension/rust-core\nwasm-pack build --target web --release --out-dir ../wasm`}</code>
            </pre>
          </div>
        </section>

        <section className="lg:col-span-6 liquid-glass rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileArchive className="w-4 h-4 text-[#E1306C]" />
              <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                {isEn ? 'Extension Bundle Contents' : 'Isi Paket Ekstensi'}
              </h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {extensionFilesCount} MV3 · {rustFilesCount} Rust · {files.length} {isEn ? 'files' : 'file'}
            </span>
          </div>

          <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06] max-h-[430px] overflow-y-auto">
            {files.map((file) => (
              <div
                key={file.path}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
              >
                <div className="min-w-0">
                  <div className="font-mono text-xs font-medium text-slate-900 dark:text-white truncate">
                    {file.path}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {file.description}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onInspectSource(file.path)}
                  className="text-xs font-medium text-[#E1306C] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                >
                  {isEn ? 'View code' : 'Lihat kode'}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
