import { useEffect, useState } from 'react';
import { ExtensionPackagerView } from './components/ExtensionPackagerView';
import { FolderSettingsView } from './components/FolderSettingsView';
import { MediaWorkbench, type DownloadLogEntry } from './components/MediaWorkbench';
import { RustSourceExplorer } from './components/RustSourceExplorer';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { buildExtensionZipEntries } from './utils/extensionGenerator';
import {
  DEFAULT_FOLDER_SETTINGS,
  buildAutoSavePath,
  formatBytes,
  selectHighestResolution,
  type FolderSettings,
  type InstagramMediaItem,
  type MediaCandidate,
} from './utils/rustEngine';
import { createZipArchive, triggerBrowserDownload, type ZipFileEntry } from './utils/zipBuilder';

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
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('workbench');
  const [darkMode, setDarkMode] = useState<boolean>(loadInitialDarkMode);
  const [settings, setSettings] = useState<FolderSettings>(loadInitialSettings);
  const [downloadLogs, setDownloadLogs] = useState<DownloadLogEntry[]>([]);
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

  const handleDownloadSingle = async (item: InstagramMediaItem, candidate?: MediaCandidate) => {
    const chosen = candidate ?? selectHighestResolution(item.candidates);
    const targetPath = buildAutoSavePath(item, settings, chosen ?? undefined);
    const flatDownloadName = targetPath.replace(/\//g, '__');

    try {
      const response = await fetch(chosen?.url ?? item.thumbnailUrl);
      const blob = await response.blob();
      triggerBrowserDownload(blob, flatDownloadName);
    } catch {
      const fallbackBlob = new Blob(
        [`Rusty Squirrel HD Media Reference\nShortcode: ${item.shortcode}\nPath: ${targetPath}\n`],
        { type: 'text/plain;charset=utf-8' }
      );
      triggerBrowserDownload(fallbackBlob, `${item.shortcode}.txt`);
    }

    setDownloadLogs((prev) => [
      {
        id: `${item.id}-${Date.now()}`,
        timestamp: formatCurrentTime(),
        mode: '1-Klik HD',
        summary: `@${item.username} · ${item.shortcode} (${chosen ? `${chosen.width}×${chosen.height}` : 'HD'})`,
        targetPath: `Downloads/${targetPath}`,
        totalSizeLabel: chosen ? formatBytes(chosen.sizeBytes) : 'HD',
      },
      ...prev,
    ]);
  };

  const handleDownloadBulk = async (items: InstagramMediaItem[]) => {
    const entries: ZipFileEntry[] = [];
    let totalBytes = 0;

    for (const item of items) {
      const best = selectHighestResolution(item.candidates);
      const targetPath = buildAutoSavePath(item, settings, best ?? undefined);
      totalBytes += best?.sizeBytes ?? 0;

      try {
        const res = await fetch(best?.url ?? item.thumbnailUrl);
        const buffer = await res.arrayBuffer();
        entries.push({
          path: targetPath,
          content: new Uint8Array(buffer),
        });
      } catch {
        entries.push({
          path: `${targetPath}.txt`,
          content: `Rusty Squirrel Media: ${item.shortcode}`,
        });
      }
    }

    const zipBytes = createZipArchive(entries);
    const archiveName = `${settings.baseFolder.replace(/[^a-zA-Z0-9_-]/g, '_') || 'Rusty_Squirrel'}_massal_${items.length}_file.zip`;
    triggerBrowserDownload(new Blob([zipBytes], { type: 'application/zip' }), archiveName);

    setDownloadLogs((prev) => [
      {
        id: `bulk-${Date.now()}`,
        timestamp: formatCurrentTime(),
        mode: 'Unduh Massal (.zip)',
        summary: `${items.length} media HD (@${items[0]?.username ?? 'instagram'})`,
        targetPath: `Downloads/${settings.baseFolder || 'Rusty Squirrel'}/ (${items.length} file terstruktur)`,
        totalSizeLabel: formatBytes(totalBytes),
      },
      ...prev,
    ]);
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
          {activeTab === 'workbench' && (
            <MediaWorkbench
              settings={settings}
              downloadLogs={downloadLogs}
              onDownloadSingle={handleDownloadSingle}
              onDownloadBulk={handleDownloadBulk}
              onClearLogs={() => setDownloadLogs([])}
              onOpenFolderSettings={() => handleSelectTab('folder')}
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
