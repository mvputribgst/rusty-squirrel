import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileCode2, ShieldCheck } from 'lucide-react';
import { generateExtensionFiles } from '../utils/extensionGenerator';
import type { AppLanguage, FolderSettings } from '../utils/rustEngine';

interface RustSourceExplorerProps {
  settings: FolderSettings;
  language: AppLanguage;
  initialFilePath?: string | null;
}

export function RustSourceExplorer({
  settings,
  language,
  initialFilePath,
}: RustSourceExplorerProps) {
  const isEn = language === 'en';
  const files = useMemo(() => generateExtensionFiles(settings), [settings]);
  const [selectedPath, setSelectedPath] = useState<string>(
    initialFilePath || 'rust-core/src/lib.rs'
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialFilePath && files.some((f) => f.path === initialFilePath)) {
      setSelectedPath(initialFilePath);
    }
  }, [initialFilePath, files]);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <section className="space-y-2 max-w-2xl">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
          {isEn ? 'Rust Source Code & Privacy Audit' : 'Kode Sumber Rust & Audit Privasi'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          {isEn
            ? 'Inspect every Rust/WebAssembly module and Manifest V3 script before loading the extension into Chrome or Brave.'
            : 'Periksa seluruh kode Rust/WebAssembly dan skrip Manifest V3 sebelum memasang ekstensi di Chrome atau Brave.'}
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 liquid-glass rounded-3xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] text-xs font-semibold text-slate-700 dark:text-slate-200">
            {isEn ? `File Tree (${files.length})` : `Struktur File (${files.length})`}
          </div>
          <nav
            aria-label={isEn ? 'Source code files' : 'Daftar file kode sumber'}
            className="p-2 space-y-0.5 max-h-[520px] overflow-y-auto"
          >
            {files.map((file) => {
              const isSelected = file.path === activeFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-mono transition-colors ${
                    isSelected
                      ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950 font-medium'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <FileCode2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected ? 'text-[#E1306C]' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <span className="truncate">{file.path}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-black/[0.06] dark:border-white/[0.08] flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              {isEn ? (
                <>
                  Verified local-only: zero <code className="font-mono text-[11px]">fetch()</code> calls to third-party domains, zero outbound session sharing.
                </>
              ) : (
                <>
                  Terverifikasi lokal: tidak ada <code className="font-mono text-[11px]">fetch()</code> ke domain pihak ketiga, tidak ada penyimpanan sesi keluar.
                </>
              )}
            </span>
          </div>
        </aside>

        <section className="lg:col-span-8 liquid-glass rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-mono text-sm font-semibold text-slate-950 dark:text-white truncate">
                {activeFile.path}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeFile.description}
              </p>
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="h-8 px-3.5 rounded-full liquid-glass-control text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.1] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? (isEn ? 'Copied' : 'Disalin') : isEn ? 'Copy Code' : 'Salin Kode'}</span>
            </button>
          </div>

          <div className="bg-[#0A0B0F] text-slate-100 p-5 overflow-x-auto max-h-[540px] overflow-y-auto">
            <pre className="font-mono text-xs leading-relaxed">
              <code>{activeFile.content}</code>
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
}
