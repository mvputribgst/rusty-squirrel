import { generateExtensionPngIcon, pngBytesToDataUrl } from './pngGenerator.ts';
import { getActiveExtensionVersion } from './extensionVersion.ts';
import { generateExtraPlatformScripts } from './extraPlatformsExtension.ts';
import { generateThreadsAndXScripts } from './threadsAndXExtension.ts';
import { generateTikTokScripts } from './tiktokExtension.ts';
import { generateDuplicateScannerPage } from './duplicateScannerPageGenerator.ts';
import {
  buildDefaultConfigJson,
  buildExtensionManifestJson,
} from './extension/manifestBuilder.ts';
import { buildRustCoreFiles } from './extension/rustCoreTemplates.ts';
import { buildBackgroundScript } from './extension/backgroundScript.ts';
import { buildIgHookScript } from './extension/igHookScript.ts';
import { buildIgContentScript } from './extension/igContentScript.ts';
import { buildPopupFiles } from './extension/popupBundle.ts';
import { buildOptionsFiles } from './extension/optionsBundle.ts';
import { buildExtensionReadme } from './extension/readmeTemplate.ts';
import type { TelemetryRuntimeConfig } from './logApiCore.ts';
import type { FolderSettings } from './rustEngine.ts';
import type { ZipFileEntry } from './zipBuilder.ts';

let cachedRustyIcon32DataUrl: string | null = null;
function getEmbeddedRustyIcon32DataUrl(): string {
  if (!cachedRustyIcon32DataUrl) {
    cachedRustyIcon32DataUrl = pngBytesToDataUrl(generateExtensionPngIcon(32));
  }
  return cachedRustyIcon32DataUrl;
}

export interface ExtensionSourceFile {
  path: string;
  language: 'json' | 'rust' | 'javascript' | 'html' | 'css' | 'toml' | 'bash' | 'markdown' | 'svg';
  category: 'extension' | 'rust' | 'docs';
  description: string;
  content: string;
}

export function generateExtensionFiles(
  settings: FolderSettings,
  versionOverride?: string,
  telemetryConfig?: TelemetryRuntimeConfig
): ExtensionSourceFile[] {
  const lang: 'id' | 'en' = settings.language === 'en' ? 'en' : 'id';
  const isEn = lang === 'en';
  const extensionVersion =
    (versionOverride && versionOverride.trim()) || getActiveExtensionVersion();
  const embeddedRustyIconDataUrl = getEmbeddedRustyIcon32DataUrl();
  const resolvedTelemetry: TelemetryRuntimeConfig = {
    endpointUrl: String(telemetryConfig?.endpointUrl || '').trim(),
    ingestToken: String(telemetryConfig?.ingestToken || '').trim(),
  };

  const defaultConfigJson = buildDefaultConfigJson(settings, lang);
  const manifestJson = buildExtensionManifestJson(extensionVersion);
  const rustCore = buildRustCoreFiles();
  const backgroundJs = buildBackgroundScript({
    defaultConfigJson,
    resolvedTelemetry,
    extensionVersion,
  });
  const igHookJs = buildIgHookScript();
  const contentJs = buildIgContentScript({
    embeddedRustyIconDataUrl,
    defaultConfigJson,
    lang,
    extensionVersion,
  });
  const popup = buildPopupFiles({ settings, lang, isEn });
  const options = buildOptionsFiles({ settings, lang, isEn, defaultConfigJson });

  const scannerPage = generateDuplicateScannerPage({
    lang,
    defaultDarkMode: Boolean(settings.defaultDarkMode),
    extensionVersion,
  });

  const extraScripts = generateExtraPlatformScripts({
    extensionVersion,
    embeddedRustyIconDataUrl,
    defaultConfigJson,
  });

  const threadsAndXScripts = generateThreadsAndXScripts({
    extensionVersion,
    embeddedRustyIconDataUrl,
    defaultConfigJson,
  });

  const tikTokScripts = generateTikTokScripts({
    extensionVersion,
    defaultConfigJson,
  });

  const readmeMd = buildExtensionReadme(extensionVersion, isEn);

  return [
    {
      path: 'manifest.json',
      language: 'json',
      category: 'extension',
      description: isEn
        ? 'Valid Manifest V3 with options_ui, PNG icons (16/48/128), and minimal Instagram-only permissions'
        : 'Manifest V3 valid dengan options_ui, ikon PNG (16/48/128), dan izin lokal minimal',
      content: manifestJson,
    },
    {
      path: 'rust-core/Cargo.toml',
      language: 'toml',
      category: 'rust',
      description: isEn
        ? 'Rust/WASM crate configured for compact release binaries (opt-level = "s", LTO)'
        : 'Crate Rust/WASM dengan optimasi ukuran biner (opt-level = "s", LTO)',
      content: rustCore.cargoToml,
    },
    {
      path: 'rust-core/src/shortcode.rs',
      language: 'rust',
      category: 'rust',
      description: isEn
        ? 'Base64 -> u128 media_id decoder for public (11-char) & private (38–39-char) shortcodes'
        : 'Dekoder Base64 -> u128 media_id untuk shortcode publik (11) & privat (38–39 karakter)',
      content: rustCore.rustShortcodeRs,
    },
    {
      path: 'rust-core/src/lib.rs',
      language: 'rust',
      category: 'rust',
      description: isEn
        ? 'wasm-bindgen entrypoints for shortcode decoding & HD bulk download planning'
        : 'Antarmuka wasm-bindgen untuk dekode shortcode & perencanaan unduh massal HD',
      content: rustCore.rustLibRs,
    },
    {
      path: 'rust-core/src/media_ranker.rs',
      language: 'rust',
      category: 'rust',
      description: isEn
        ? 'Ranks HD media candidates by pixel area, bitrate, and byte size'
        : 'Pemilih kandidat resolusi HD tertinggi berdasarkan piksel, bitrate, dan ukuran file',
      content: rustCore.rustMediaRankerRs,
    },
    {
      path: 'rust-core/src/path_builder.rs',
      language: 'rust',
      category: 'rust',
      description: isEn
        ? 'Safe path sanitization (anti path-traversal) & automatic subfolder path builder'
        : 'Sanitasi nama folder aman (anti path-traversal) & penyusun jalur simpan otomatis',
      content: rustCore.rustPathBuilderRs,
    },
    {
      path: 'rust-core/build-wasm.sh',
      language: 'bash',
      category: 'rust',
      description: isEn
        ? 'wasm-pack compilation script to build the WebAssembly module'
        : 'Skrip kompilasi wasm-pack untuk membangun modul WebAssembly',
      content: rustCore.buildWasmSh,
    },
    {
      path: 'background.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'MV3 Service Worker with 350ms rate-limit-safe queue & verified download completion'
        : 'Service Worker MV3 dengan antrean jeda 350ms ke folder simpan otomatis',
      content: backgroundJs,
    },
    {
      path: 'ig_hook.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'MAIN-world passive GraphQL/REST & React Fiber sniffer for Instagram Stories & Highlights'
        : 'Sniffer pasif MAIN-world GraphQL/REST & React Fiber untuk Instagram Stories & Highlights',
      content: igHookJs,
    },
    {
      path: 'content.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Bilingual ID/EN content script for Posts, Stories/Highlights, Fullscreen Reels & Saved Posts'
        : 'Skrip konten dwibahasa ID/EN untuk Postingan, Story/Highlight, Reels layar penuh & Tersimpan',
      content: contentJs,
    },
    {
      path: 'wa_hook.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Optional MAIN-world blob cache hook for WhatsApp Web Status media (opt-in)'
        : 'Hook cache blob MAIN-world opsional untuk media WhatsApp Web Status (opt-in)',
      content: extraScripts.waHookJs,
    },
    {
      path: 'wa_content.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Optional bilingual Rusty · WA Status floating Stash dock for web.whatsapp.com (opt-in)'
        : 'Dock Stash mengambang dwibahasa Rusty · WA Status opsional untuk web.whatsapp.com (opt-in)',
      content: extraScripts.waContentJs,
    },
    {
      path: 'fb_hook.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Optional MAIN-world GraphQL/SSR media sniffer for Facebook Stories & Reels (opt-in)'
        : 'Sniffer media GraphQL/SSR MAIN-world opsional untuk Facebook Stories & Reels (opt-in)',
      content: extraScripts.fbHookJs,
    },
    {
      path: 'fb_content.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Optional bilingual Rusty · FB Story & FB Reels floating Stash dock for facebook.com (opt-in)'
        : 'Dock Stash mengambang dwibahasa Rusty · FB Story & FB Reels opsional untuk facebook.com (opt-in)',
      content: extraScripts.fbContentJs,
    },
    {
      path: 'th_hook.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Optional MAIN-world GraphQL/SSR media sniffer for Threads posts & carousels (opt-in)'
        : 'Sniffer media GraphQL/SSR MAIN-world opsional untuk postingan & carousel Threads (opt-in)',
      content: threadsAndXScripts.thHookJs,
    },
    {
      path: 'th_content.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Optional bilingual inline Stash buttons & Rusty · Threads utility dock for threads.com/threads.net (opt-in)'
        : 'Tombol Stash inline & dock Rusty · Threads dwibahasa opsional untuk threads.com/threads.net (opt-in)',
      content: threadsAndXScripts.thContentJs,
    },
    {
      path: 'x_hook.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Optional MAIN-world GraphQL media sniffer for Twitter/X orig photos, MP4 videos & GIFs (opt-in)'
        : 'Sniffer media GraphQL MAIN-world opsional untuk foto asli, video MP4 & GIF Twitter/X (opt-in)',
      content: threadsAndXScripts.xHookJs,
    },
    {
      path: 'x_content.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Optional bilingual inline Stash buttons & Rusty · X utility dock for x.com/twitter.com (opt-in)'
        : 'Tombol Stash inline & dock Rusty · X dwibahasa opsional untuk x.com/twitter.com (opt-in)',
      content: threadsAndXScripts.xContentJs,
    },
    {
      path: 'tt_hook.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Optional MAIN-world hydration/API sniffer & session fetch bridge for TikTok videos, photo slides & Stories (opt-in)'
        : 'Sniffer hidrasi/API & jembatan fetch sesi MAIN-world opsional untuk video, slide foto & Story TikTok (opt-in)',
      content: tikTokScripts.ttHookJs,
    },
    {
      path: 'tt_content.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Optional bilingual inline Stash buttons & Rusty · TikTok dock for tiktok.com posts, photo slides (no audio) & Stories (opt-in)'
        : 'Tombol Stash inline & dock Rusty · TikTok dwibahasa opsional untuk postingan, slide foto (tanpa audio) & Story tiktok.com (opt-in)',
      content: tikTokScripts.ttContentJs,
    },
    {
      path: 'popup.html',
      language: 'html',
      category: 'extension',
      description: isEn
        ? 'Liquid Glass popup with Settings link, page scanner, profile auto-scroll & selective download'
        : 'Popup Liquid Glass dengan tombol Pengaturan, pindai halaman, auto-scroll profil & unduh selektif',
      content: popup.popupHtml,
    },
    {
      path: 'popup.css',
      language: 'css',
      category: 'extension',
      description: isEn
        ? 'Lightweight dark & light Liquid Glass stylesheet for the Chrome & Brave popup'
        : 'Gaya Liquid Glass gelap & terang ringan untuk popup Chrome & Brave',
      content: popup.popupCss,
    },
    {
      path: 'popup.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Bilingual popup controller for Settings navigation, selective preview, progress & bulk download'
        : 'Pengendali popup dwibahasa untuk tautan Pengaturan, pratinjau selektif, progres & unduh massal HD',
      content: popup.popupJs,
    },
    {
      path: 'options.html',
      language: 'html',
      category: 'extension',
      description: isEn
        ? 'Extension Settings page for ID/EN language, auto-save folders, naming template & Saved defaults'
        : 'Halaman pengaturan ekstensi untuk bahasa ID/EN, folder simpan, format nama file & default Tersimpan',
      content: options.optionsHtml,
    },
    {
      path: 'options.css',
      language: 'css',
      category: 'extension',
      description: isEn
        ? 'Dark & light Liquid Glass stylesheet for the extension Settings page'
        : 'Gaya Liquid Glass gelap & terang untuk halaman pengaturan ekstensi',
      content: options.optionsCss,
    },
    {
      path: 'options.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Live ID/EN language switcher, folder validation, path preview & chrome.storage.local persistence'
        : 'Pengalih bahasa ID/EN langsung, validasi folder, pratinjau jalur & penyimpanan chrome.storage.local',
      content: options.optionsJs,
    },
    {
      path: 'scanner.html',
      language: 'html',
      category: 'extension',
      description: isEn
        ? 'Dedicated full-tab Duplicate Scanner workspace with KPI summary, sticky review toolbar & Lightbox modal'
        : 'Halaman tab khusus Pemindai Duplikat dengan ringkasan KPI, bilah ulas mengambang & pratinjau Lightbox',
      content: scannerPage.scannerHtml,
    },
    {
      path: 'scanner.css',
      language: 'css',
      category: 'extension',
      description: isEn
        ? 'Spacious dark & light stylesheet for the dedicated Duplicate Scanner extension page'
        : 'Gaya gelap & terang lapang untuk halaman khusus Pemindai Duplikat ekstensi',
      content: scannerPage.scannerCss,
    },
    {
      path: 'scanner.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Standalone Duplicate Scanner controller with incremental IndexedDB cache, byte-for-byte & visual dHash/RGB verification, lazy thumbnails & Lightbox preview'
        : 'Pengendali Pemindai Duplikat mandiri dengan indeks cache IndexedDB inkremental, verifikasi byte-per-byte & visual dHash/RGB, thumbnail malas & pratinjau Lightbox',
      content: scannerPage.scannerJs,
    },
    {
      path: 'README.md',
      language: 'markdown',
      category: 'docs',
      description: isEn
        ? 'Chrome/Brave installation guide and optional Rust WASM compilation instructions'
        : 'Panduan instalasi di Chrome/Brave dan kompilasi Rust WASM',
      content: readmeMd,
    },
  ];
}

export function buildExtensionZipEntries(
  settings: FolderSettings,
  versionOverride?: string,
  telemetryConfig?: TelemetryRuntimeConfig
): ZipFileEntry[] {
  const textEntries: ZipFileEntry[] = generateExtensionFiles(
    settings,
    versionOverride,
    telemetryConfig
  ).map((file) => ({
    path: `rusty-squirrel-extension/${file.path}`,
    content: file.content,
  }));

  const iconEntries: ZipFileEntry[] = [
    { path: 'rusty-squirrel-extension/icons/icon16.png', content: generateExtensionPngIcon(16) },
    { path: 'rusty-squirrel-extension/icons/icon48.png', content: generateExtensionPngIcon(48) },
    { path: 'rusty-squirrel-extension/icons/icon128.png', content: generateExtensionPngIcon(128) },
  ];

  return [...textEntries, ...iconEntries];
}
