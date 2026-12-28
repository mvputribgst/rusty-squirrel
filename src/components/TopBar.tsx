import { useMemo, useState } from 'react';
import { Download, Menu, Moon, Sun, X } from 'lucide-react';
import { generateExtensionPngIcon, pngBytesToDataUrl } from '../utils/pngGenerator';
import type { AppLanguage } from '../utils/rustEngine';

export type WorkspaceTab = 'guide' | 'folder' | 'duplicates' | 'logs' | 'package' | 'source';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  darkMode: boolean;
  onToggleTheme: () => void;
  language: AppLanguage;
  onToggleLanguage: () => void;
  onDownloadExtension: () => void;
}

const NAV_LABELS: Record<AppLanguage, { id: WorkspaceTab; label: string }[]> = {
  id: [
    { id: 'guide', label: 'Cara Pakai' },
    { id: 'folder', label: 'Folder Otomatis' },
    { id: 'duplicates', label: 'Cek Duplikat' },
    { id: 'logs', label: 'Log Diagnostik' },
    { id: 'package', label: 'Pasang Ekstensi' },
    { id: 'source', label: 'Kode Rust' },
  ],
  en: [
    { id: 'guide', label: 'How It Works' },
    { id: 'folder', label: 'Auto Folders' },
    { id: 'duplicates', label: 'Duplicates' },
    { id: 'logs', label: 'Diagnostic Logs' },
    { id: 'package', label: 'Install Extension' },
    { id: 'source', label: 'Rust Source' },
  ],
};

export function TopBar({
  activeTab,
  onSelectTab,
  darkMode,
  onToggleTheme,
  language,
  onToggleLanguage,
  onDownloadExtension,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const brandIconUrl = useMemo(() => pngBytesToDataUrl(generateExtensionPngIcon(48)), []);
  const navLinks = NAV_LABELS[language];
  const isEn = language === 'en';

  return (
    <header className="sticky top-0 z-40 px-3 sm:px-6 pt-3">
      <div className="max-w-[1140px] mx-auto liquid-glass rounded-2xl h-14 px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3 lg:gap-4 xl:gap-6 min-w-0">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('guide')}
          className="inline-flex items-center gap-2 text-left whitespace-nowrap shrink-0 min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E1306C] rounded-lg"
        >
          <img
            src={brandIconUrl}
            alt=""
            width={28}
            height={28}
            className="w-7 h-7 rounded-[9px] shrink-0"
          />
          <span className="font-display text-[14px] sm:text-[16px] font-bold tracking-tight text-slate-900 dark:text-white">
            Rusty Squirrel
          </span>
        </button>

        {/* Zone 2: Clean Single-Line Navigation Links (lg+ so 768px-1023px never clips CTA) */}
        <nav
          aria-label={isEn ? 'Main navigation' : 'Navigasi utama'}
          className="hidden lg:flex items-center gap-4 xl:gap-6 min-w-0"
        >
          {navLinks.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E1306C] rounded-sm ${
                  active
                    ? 'text-slate-950 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] rounded-full bg-slate-950 dark:bg-white"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Language Switcher + Theme Toggle + Primary CTA */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLanguage}
            aria-label={isEn ? 'Switch language to Indonesian' : 'Ubah bahasa ke Inggris'}
            title={isEn ? 'Switch to Bahasa Indonesia' : 'Switch to English'}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full liquid-glass-control inline-flex items-center justify-center font-mono text-[11px] font-semibold tracking-tight text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E1306C]"
          >
            {isEn ? 'EN' : 'ID'}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              isEn
                ? darkMode
                  ? 'Switch to light mode'
                  : 'Switch to dark mode'
                : darkMode
                ? 'Aktifkan mode terang'
                : 'Aktifkan mode gelap'
            }
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full liquid-glass-control inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E1306C]"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onDownloadExtension}
            className="ig-primary-btn h-8 sm:h-9 px-2.5 sm:px-3.5 lg:px-4 rounded-full text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E1306C]"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            {isEn ? (
              <span>
                Get<span className="hidden sm:inline"> Extension</span>
              </span>
            ) : (
              <span>
                Unduh<span className="hidden sm:inline"> Ekstensi</span>
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={
              isEn
                ? mobileMenuOpen
                  ? 'Close navigation menu'
                  : 'Open navigation menu'
                : mobileMenuOpen
                ? 'Tutup menu navigasi'
                : 'Buka menu navigasi'
            }
            aria-expanded={mobileMenuOpen}
            className="lg:hidden w-8 h-8 sm:w-9 sm:h-9 rounded-full liquid-glass-control inline-flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Compact / Tablet / Mobile Liquid Glass Menu Sheet */}
      {mobileMenuOpen && (
        <nav
          aria-label={isEn ? 'Mobile navigation' : 'Navigasi mobile'}
          className="lg:hidden max-w-[1140px] mx-auto mt-2 liquid-glass-strong rounded-2xl p-2 flex flex-col gap-1"
        >
          {navLinks.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileMenuOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-slate-900/10 dark:bg-white/12 text-slate-950 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/5'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
