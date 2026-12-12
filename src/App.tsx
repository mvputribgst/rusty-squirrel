import { useEffect, useState } from 'react';
import { ExtensionGuideView } from './components/ExtensionGuideView';
import { ExtensionPackagerView } from './components/ExtensionPackagerView';
import { FolderSettingsView } from './components/FolderSettingsView';
import { RustSourceExplorer } from './components/RustSourceExplorer';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { buildExtensionZipEntries } from './utils/extensionGenerator';
import {
  DEFAULT_FOLDER_SETTINGS,
  type FolderSettings,
} from './utils/rustEngine';
import { createZipArchive, triggerBrowserDownload } from './utils/zipBuilder';

const STORAGE_SETTINGS_KEY = 'rusty_squirrel_folder_settings_v2';
const STORAGE_THEME_KEY = 'rusty_squirrel_theme_dark_v1';

function loadInitialSettings(): FolderSettings {
  try {
    const rawV2 = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<FolderSettings>;
      return { ...DEFAULT_FOLDER_SETTINGS, ...parsed };
    }
    const rawLegacy =
      localStorage.getItem('rusty_squirrel_folder_settings_v1') ??
      localStorage.getItem('rustgram_folder_settings_v1');
    if (!rawLegacy) return DEFAULT_FOLDER_SETTINGS;
    const parsed = JSON.parse(rawLegacy) as Partial<FolderSettings>;
    const merged = { ...DEFAULT_FOLDER_SETTINGS, ...parsed };
    if (merged.baseFolder === 'Instagram_HD') {
      merged.baseFolder = DEFAULT_FOLDER_SETTINGS.baseFolder;
    }
    if (merged.filenameTemplate === 'date_shortcode') {
      merged.filenameTemplate = DEFAULT_FOLDER_SETTINGS.filenameTemplate;
    }
    return merged;
  } catch {
    return DEFAULT_FOLDER_SETTINGS;
  }
}

function loadInitialDarkMode(): boolean {
  try {
    const raw =
      localStorage.getItem(STORAGE_THEME_KEY) ??
      localStorage.getItem('rustgram_theme_dark_v1');
    if (raw === 'light') return false;
    if (raw === 'dark') return true;
    return true;
  } catch {
    return true;
  }
}

function formatCurrentTime(): string {
  const now = new Date();
  return now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('guide');
  const [darkMode, setDarkMode] = useState<boolean>(loadInitialDarkMode);
  const [settings, setSettings] = useState<FolderSettings>(loadInitialSettings);
  const [inspectFilePath, setInspectFilePath] = useState<string | null>(null);
  const [lastBuildInfo, setLastBuildInfo] = useState<{
    filename: string;
    fileCount: number;
    timestamp: string;
  } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem(STORAGE_THEME_KEY, 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem(STORAGE_THEME_KEY, 'light');
    }
    const raf1 = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
      });
    });
    return () => cancelAnimationFrame(raf1);
  }, [darkMode]);

  const handleSelectTab = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveSettings = (next: FolderSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota restrictions
    }
  };

  const handleDownloadExtension = () => {
    const entries = buildExtensionZipEntries(settings);
    const zipBytes = createZipArchive(entries);
    const filename = 'rusty-squirrel-chrome-brave-extension.zip';
    triggerBrowserDownload(new Blob([zipBytes], { type: 'application/zip' }), filename);
    setLastBuildInfo({
      filename,
      fileCount: entries.length,
      timestamp: formatCurrentTime(),
    });
    handleSelectTab('package');
  };

  const handleInspectSource = (filePath: string) => {
    setInspectFilePath(filePath);
    handleSelectTab('source');
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F3F4F8] dark:bg-[#07080B] text-slate-900 dark:text-slate-100">
      {/* Subtle Ambient Liquid Glass Refraction Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-36 left-1/4 w-[540px] h-[540px] rounded-full bg-[#F56040]/[0.11] dark:bg-[#E1306C]/[0.14] blur-[130px]" />
        <div className="absolute top-1/3 -right-28 w-[480px] h-[480px] rounded-full bg-[#833AB4]/[0.10] dark:bg-[#5B4CE2]/[0.14] blur-[140px]" />
        <div className="absolute -bottom-36 left-10 w-[440px] h-[440px] rounded-full bg-[#FCAF45]/[0.10] dark:bg-[#F56040]/[0.09] blur-[130px]" />
      </div>

      <div className="relative z-10 flex flex-col min-h-screen">
        <TopBar
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((prev) => !prev)}
          onDownloadExtension={handleDownloadExtension}
        />

        <main className="flex-1 w-full max-w-[1140px] mx-auto px-3 sm:px-6 pt-6 sm:pt-8">
          {activeTab === 'guide' && (
            <ExtensionGuideView
              settings={settings}
              onDownloadExtension={handleDownloadExtension}
              onOpenFolderSettings={() => handleSelectTab('folder')}
              onOpenInstallGuide={() => handleSelectTab('package')}
            />
          )}

          {activeTab === 'folder' && (
            <FolderSettingsView settings={settings} onSaveSettings={handleSaveSettings} />
          )}

          {activeTab === 'package' && (
            <ExtensionPackagerView
              settings={settings}
              lastBuildInfo={lastBuildInfo}
              onDownloadExtension={handleDownloadExtension}
              onInspectSource={handleInspectSource}
            />
          )}

          {activeTab === 'source' && (
            <RustSourceExplorer settings={settings} initialFilePath={inspectFilePath} />
          )}
        </main>
      </div>
    </div>
  );
}
