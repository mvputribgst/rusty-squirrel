import { useMemo, useState } from 'react';
import { CheckCircle2, Cpu, Download, FileArchive, Lock, ShieldCheck } from 'lucide-react';
import { generateExtensionFiles } from '../utils/extensionGenerator';
import type { FolderSettings } from '../utils/rustEngine';

interface ExtensionPackagerViewProps {
  settings: FolderSettings;
  lastBuildInfo: { filename: string; fileCount: number; timestamp: string } | null;
  onDownloadExtension: () => void;
  onInspectSource: (filePath: string) => void;
}

export function ExtensionPackagerView({
  settings,
  lastBuildInfo,
  onDownloadExtension,
  onInspectSource,
}: ExtensionPackagerViewProps) {
  const [browserTab, setBrowserTab] = useState<'chrome' | 'brave'>('chrome');
  const files = useMemo(() => generateExtensionFiles(settings), [settings]);

  const rustFilesCount = files.filter((f) => f.category === 'rust').length;
  const extensionFilesCount = files.filter((f) => f.category === 'extension').length;

  const installSteps =
    browserTab === 'chrome'
      ? [
          'Klik Unduh Paket Ekstensi (.zip) lalu ekstrak arsip ke folder permanen di komputer Anda.',
          'Buka Google Chrome dan ketik chrome://extensions di bilah alamat.',
          'Aktifkan Developer mode (Mode pengembang) di pojok kanan atas.',
          'Klik Load unpacked (Muat yang belum dikemas) lalu pilih folder rusty-squirrel-extension.',
          'Buka instagram.com (akun publik maupun privat yang sedang login) lalu nikmati unduh 1-klik HD & massal.',
        ]
      : [
          'Klik Unduh Paket Ekstensi (.zip) lalu ekstrak arsip ke folder permanen di komputer Anda.',
          'Buka Brave Browser dan ketik brave://extensions di bilah alamat.',
          'Aktifkan Developer mode di pojok kanan atas — berjalan mulus bersama Brave Shields.',
          'Klik Load unpacked lalu pilih folder rusty-squirrel-extension.',
          'Buka instagram.com di Brave lalu klik Unduh HD di postingan/story atau buka popup untuk unduh massal.',
        ];

  return (
    <div className="space-y-6 pb-12">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            Pasang Ekstensi di Chrome & Brave
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Bundel Manifest V3 siap pasang lengkap dengan pengaturan folder pilihan Anda, antarmuka mode gelap, dukungan profil privat, serta crate Rust/WebAssembly.
          </p>
        </div>

        <button
          type="button"
          onClick={onDownloadExtension}
          className="ig-primary-btn h-11 px-5 rounded-full text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <Download className="w-4 h-4" />
          <span>Unduh Paket Ekstensi (.zip)</span>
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
              Arsip <strong className="font-mono">{lastBuildInfo.filename}</strong> berhasil dibuat ({lastBuildInfo.fileCount} file) pada {lastBuildInfo.timestamp}.
            </span>
          </span>
          <span className="font-mono text-[11px] opacity-80">
            Downloads/{settings.baseFolder || 'Rusty Squirrel'}/
          </span>
        </div>
      )}

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="liquid-glass rounded-3xl p-5 space-y-2">
          <Cpu className="w-5 h-5 text-[#E1306C]" />
          <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
            Dekode Shortcode & Video HD Asli
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Mengonversi shortcode publik (11 karakter) maupun privat (38–39 karakter) ke <code className="font-mono text-[11px]">media_id</code> untuk mengambil video <code className="font-mono text-[11px]">MP4</code> HD non-blob & seluruh slide carousel.
          </p>
        </div>

        <div className="liquid-glass rounded-3xl p-5 space-y-2">
          <Lock className="w-5 h-5 text-[#E1306C]" />
          <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
            Story 3-Lapis, Privat & Dock Rapi
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Memuat seluruh slide Story & Highlight lewat <code className="font-mono text-[11px]">reels_media</code>, tombol HD sejajar Bookmark pada postingan, serta dock mengambang khusus Story & Reels.
          </p>
        </div>

        <div className="liquid-glass rounded-3xl p-5 space-y-2">
          <ShieldCheck className="w-5 h-5 text-emerald-500" />
          <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
            Ikon PNG Valid & 100% Lokal
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Bundel menyertakan ikon PNG 16/48/128px siap <em>Load unpacked</em> di Chrome/Brave dengan <code className="font-mono text-[11px]">host_permissions</code> terbatas pada Instagram saja.
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 liquid-glass rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              Langkah Pemasangan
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

          <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Opsional: Kompilasi Ulang Inti Rust ke WASM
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
                Isi Paket Ekstensi
              </h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {extensionFilesCount} MV3 · {rustFilesCount} Rust · {files.length} file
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
                  Lihat kode
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
