import { generateExtensionPngIcon, pngBytesToDataUrl } from './pngGenerator.ts';
import { getActiveExtensionVersion } from './extensionVersion.ts';
import { generateExtraPlatformScripts } from './extraPlatformsExtension.ts';
import { generateThreadsAndXScripts } from './threadsAndXExtension.ts';
import { generateTikTokScripts } from './tiktokExtension.ts';
import { generateDuplicateScannerPage } from './duplicateScannerPageGenerator.ts';
import { buildExtensionRedactorSnippet } from './logRedactor.ts';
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
  const lang = settings.language === 'en' ? 'en' : 'id';
  const isEn = lang === 'en';
  const extensionVersion =
    (versionOverride && versionOverride.trim()) || getActiveExtensionVersion();
  const embeddedRustyIconDataUrl = getEmbeddedRustyIcon32DataUrl();
  const resolvedTelemetry: TelemetryRuntimeConfig = {
    endpointUrl: String(telemetryConfig?.endpointUrl || '').trim(),
    ingestToken: String(telemetryConfig?.ingestToken || '').trim(),
  };

  const defaultConfigJson = JSON.stringify(
    {
      baseFolder: settings.baseFolder.trim() || 'RustySquirrel',
      groupByUsername: settings.groupByUsername,
      groupByCategory: settings.groupByCategory,
      groupHighlightSubfolder: settings.groupHighlightSubfolder,
      filenameTemplate: settings.filenameTemplate,
      conflictAction: settings.conflictAction,
      downloadMode: settings.downloadMode || 'browser',
      alwaysSelectHighestHd: settings.alwaysSelectHighestHd,
      skipVideoOnlyPosts: Boolean(settings.skipVideoOnlyPosts),
      skipCollectionUnsave: Boolean(settings.skipCollectionUnsave),
      wheelSlideNavigation: settings.wheelSlideNavigation !== false,
      defaultDarkMode: settings.defaultDarkMode,
      defaultSavedLimit: 30,
      defaultAutoUnsave: true,
      autoReportErrors: true,
      language: lang,
    },
    null,
    2
  );

  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: 'Rusty Squirrel',
      short_name: 'Rusty Squirrel',
      version: extensionVersion,
      description:
        'Stash & Hoard Instagram photos, Reels, Stories, Highlights, and Saved posts locally in original quality.',
      permissions: ['downloads', 'storage', 'activeTab', 'scripting'],
      host_permissions: [
        'https://www.instagram.com/*',
        'https://*.cdninstagram.com/*',
        'https://*.fbcdn.net/*',
      ],
      optional_host_permissions: [
        'https://web.whatsapp.com/*',
        'https://*.facebook.com/*',
        'https://*.threads.com/*',
        'https://*.threads.net/*',
        'https://*.x.com/*',
        'https://*.twitter.com/*',
        'https://*.twimg.com/*',
        'https://*.tiktok.com/*',
        'https://*.tiktokcdn.com/*',
        'https://*.tiktokcdn-us.com/*',
        'https://*.tiktokcdn-eu.com/*',
        'https://*.tiktokv.com/*',
        'https://*.tiktokv.us/*',
      ],
      action: {
        default_popup: 'popup.html',
        default_title: 'Rusty Squirrel',
        default_icon: {
          '16': 'icons/icon16.png',
          '48': 'icons/icon48.png',
          '128': 'icons/icon128.png',
        },
      },
      options_ui: {
        page: 'options.html',
        open_in_tab: true,
      },
      background: {
        service_worker: 'background.js',
        type: 'module',
      },
      content_scripts: [
        {
          matches: ['https://www.instagram.com/*'],
          js: ['ig_hook.js'],
          run_at: 'document_start',
          world: 'MAIN',
        },
        {
          matches: ['https://www.instagram.com/*'],
          js: ['content.js'],
          run_at: 'document_idle',
        },
      ],
      web_accessible_resources: [
        {
          resources: ['icons/*.png'],
          matches: ['https://www.instagram.com/*'],
        },
      ],
      content_security_policy: {
        extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
      },
      icons: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png',
      },
    },
    null,
    2
  );

  const cargoToml = `[package]
name = "rusty-squirrel-core"
version = "1.1.0"
edition = "2021"
description = "Mesin Rust/WebAssembly berkinerja tinggi untuk dekode shortcode privat Instagram, pemilihan resolusi HD, dan penyusunan folder otomatis"

[lib]
crate-type = ["cdylib", "rlib"]

[dependencies]
wasm-bindgen = "0.2"
serde = { version = "1.0", features = ["derive"] }
serde-wasm-bindgen = "0.6"

[profile.release]
opt-level = "s"
lto = true
codegen-units = 1
panic = "abort"
`;

  const rustShortcodeRs = `const IG_ALPHABET: &[u8; 64] =
    b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/// Mengonversi shortcode Instagram (publik 11 karakter maupun privat 38-39 karakter)
/// menjadi numeric media_id untuk endpoint lokal /api/v1/media/<media_id>/info/.
/// Pada postingan akun privat, hanya 11 karakter pertama yang menyimpan media_id.
pub fn shortcode_to_media_id(shortcode: &str) -> Option<String> {
    let trimmed = shortcode.trim();
    if trimmed.is_empty() {
        return None;
    }

    let prefix: String = trimmed.chars().take(11).collect();
    let mut id: u128 = 0;

    for byte in prefix.bytes() {
        let pos = IG_ALPHABET.iter().position(|&c| c == byte)? as u128;
        id = id.checked_mul(64)?.checked_add(pos)?;
    }

    Some(id.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_long_private_shortcode_using_first_11_chars() {
        let short_id = shortcode_to_media_id("B7LaD4mh67T").unwrap();
        let private_long_id =
            shortcode_to_media_id("B7LaD4mh67T-L6pTEaP7s7Dsl-PfulSxnza_iQ0").unwrap();
        assert_eq!(short_id, private_long_id);
        assert_eq!(short_id, "2218981857553788627");
    }
}
`;

  const rustLibRs = `mod media_ranker;
mod path_builder;
mod shortcode;

use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

pub use media_ranker::{select_highest_resolution, MediaCandidate};
pub use path_builder::{build_relative_path, sanitize_segment, FolderConfig};
pub use shortcode::shortcode_to_media_id;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchPlanItem {
    pub id: String,
    pub best_url: String,
    pub width: u32,
    pub height: u32,
    pub relative_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaItemInput {
    pub id: String,
    pub shortcode: String,
    pub username: String,
    pub category: String,
    pub highlight_name: Option<String>,
    pub format: String,
    pub taken_at: String,
    pub candidates: Vec<MediaCandidate>,
}

/// Mengonversi shortcode Instagram publik/privat menjadi media_id numerik di WebAssembly.
#[wasm_bindgen]
pub fn decode_shortcode_media_id(shortcode: &str) -> Option<String> {
    shortcode_to_media_id(shortcode)
}

/// Memilih kandidat resolusi HD tertinggi dan membangun jalur folder otomatis
/// secara efisien tanpa alokasi berlebih di WebAssembly.
#[wasm_bindgen]
pub fn plan_bulk_downloads(items_js: JsValue, config_js: JsValue) -> Result<JsValue, JsValue> {
    let items: Vec<MediaItemInput> = serde_wasm_bindgen::from_value(items_js)
        .map_err(|e| JsValue::from_str(&format!("Gagal membaca daftar media: {}", e)))?;
    let config: FolderConfig = serde_wasm_bindgen::from_value(config_js)
        .map_err(|e| JsValue::from_str(&format!("Gagal membaca pengaturan folder: {}", e)))?;

    let mut plan = Vec::with_capacity(items.len());

    for item in items {
        if let Some(best) = select_highest_resolution(&item.candidates) {
            let relative_path = build_relative_path(
                &config,
                &item.username,
                &item.category,
                item.highlight_name.as_deref(),
                &item.shortcode,
                &item.taken_at,
                &item.format,
                best.width,
                best.height,
            );

            plan.push(BatchPlanItem {
                id: item.id,
                best_url: best.url.clone(),
                width: best.width,
                height: best.height,
                relative_path,
            });
        }
    }

    serde_wasm_bindgen::to_value(&plan)
        .map_err(|e| JsValue::from_str(&format!("Gagal serialisasi rencana unduhan: {}", e)))
}

#[wasm_bindgen]
pub fn sanitize_folder_name(raw: &str) -> String {
    sanitize_segment(raw)
}
`;

  const rustMediaRankerRs = `use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct MediaCandidate {
    pub url: String,
    pub width: u32,
    pub height: u32,
    pub bitrate_kbps: Option<u32>,
    pub size_bytes: Option<u64>,
}

/// Memilih kandidat media dengan jumlah piksel tertinggi (resolusi asli/HD).
/// Jika piksel setara, prioritaskan bitrate lebih tinggi lalu ukuran file terbesar.
pub fn select_highest_resolution(candidates: &[MediaCandidate]) -> Option<&MediaCandidate> {
    candidates.iter().max_by_key(|c| {
        let pixels = (c.width as u64).saturating_mul(c.height as u64);
        let bitrate = c.bitrate_kbps.unwrap_or(0) as u64;
        let size = c.size_bytes.unwrap_or(0);
        (pixels, bitrate, size)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_hd_candidate_over_thumbnail() {
        let candidates = vec![
            MediaCandidate {
                url: "https://cdn.example/thumb.jpg".into(),
                width: 640,
                height: 640,
                bitrate_kbps: None,
                size_bytes: Some(90_000),
            },
            MediaCandidate {
                url: "https://cdn.example/original_hd.jpg".into(),
                width: 2048,
                height: 1536,
                bitrate_kbps: None,
                size_bytes: Some(2_400_000),
            },
        ];
        let best = select_highest_resolution(&candidates).unwrap();
        assert_eq!(best.width, 2048);
        assert_eq!(best.url, "https://cdn.example/original_hd.jpg");
    }
}
`;

  const rustPathBuilderRs = `use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderConfig {
    pub base_folder: String,
    pub group_by_username: bool,
    pub group_by_category: bool,
    pub group_highlight_subfolder: bool,
    pub filename_template: String,
}

/// Membersihkan segmen nama folder/file agar aman untuk Chrome & Brave Downloads API
/// serta mencegah karakter terlarang OS maupun path traversal ("..").
pub fn sanitize_segment(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len().min(64));
    let mut prev_underscore = false;

    for ch in raw.replace("..", "").chars() {
        let mapped = match ch {
            '<' | '>' | ':' | '"' | '/' | '\\\\' | '|' | '?' | '*' => '_',
            c if c.is_control() || c.is_whitespace() => '_',
            c => c,
        };

        if mapped == '_' {
            if !prev_underscore && !out.is_empty() {
                out.push('_');
                prev_underscore = true;
            }
        } else {
            out.push(mapped);
            prev_underscore = false;
        }

        if out.len() >= 64 {
            break;
        }
    }

    out.trim_matches(|c| c == '_' || c == '.').to_string()
}

/// Membersihkan segmen nama folder sambil mempertahankan spasi tunggal (mis. "Rusty Squirrel").
pub fn sanitize_folder_segment(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len().min(64));
    let mut prev_space = false;

    for ch in raw.replace("..", "").chars() {
        let mapped = match ch {
            '<' | '>' | ':' | '"' | '/' | '\\\\' | '|' | '?' | '*' => '_',
            c if c.is_control() => '_',
            c if c.is_whitespace() => ' ',
            c => c,
        };

        if mapped == ' ' {
            if !prev_space && !out.is_empty() {
                out.push(' ');
                prev_space = true;
            }
        } else {
            out.push(mapped);
            prev_space = false;
        }

        if out.len() >= 64 {
            break;
        }
    }

    out.trim_matches(|c| c == ' ' || c == '.').to_string()
}

pub fn build_relative_path(
    config: &FolderConfig,
    username: &str,
    category: &str,
    highlight_name: Option<&str>,
    shortcode: &str,
    taken_at: &str,
    format: &str,
    width: u32,
    height: u32,
) -> String {
    let mut parts: Vec<String> = config
        .base_folder
        .split(|c| c == '/' || c == '\\\\')
        .map(sanitize_folder_segment)
        .filter(|s| !s.is_empty())
        .collect();

    if parts.is_empty() {
        parts.push("RustySquirrel".to_string());
    }

    if config.group_by_username {
        let user = sanitize_segment(username);
        parts.push(if user.is_empty() { "instagram_user".into() } else { user });
    }

    if config.group_by_category {
        let cat_folder = match category {
            "post" | "posts" => "Posts",
            "story" | "stories" => "Stories",
            "highlight" | "highlights" => "Highlights",
            "reel" | "reels" => "Reels",
            "saved" => if format == "video" { "Reels" } else { "Posts" },
            _ => "Posts",
        };
        parts.push(sanitize_segment(cat_folder));
    }

    if category == "highlight" && config.group_highlight_subfolder {
        if let Some(hl) = highlight_name {
            let clean_hl = sanitize_segment(hl);
            if !clean_hl.is_empty() {
                parts.push(clean_hl);
            }
        }
    }

    let ext = if format == "video" { "mp4" } else { "jpg" };
    let sc = sanitize_segment(shortcode);
    let user = sanitize_segment(username);
    let date = sanitize_segment(taken_at);
    let res = format!("{}x{}", width, height);

    let filename = match config.filename_template.as_str() {
        "date_shortcode" => format!("{}_{}_{}.{}", date, sc, res, ext),
        "username_shortcode" => format!("{}_{}_{}.{}", user, sc, res, ext),
        "shortcode_only" => format!("{}_{}.{}", sc, res, ext),
        _ => format!("{}_{}_{}.{}", user, date, sc, ext),
    };

    parts.push(filename);
    parts.join("/")
}
`;

  const buildWasmSh = `#!/usr/bin/env bash
set -euo pipefail

# Kompilasi mesin Rust ke WebAssembly untuk Chrome & Brave Manifest V3
if ! command -v wasm-pack >/dev/null 2>&1; then
  echo "Instal wasm-pack terlebih dahulu: cargo install wasm-pack"
  exit 1
fi

wasm-pack build --target web --release --out-dir ../wasm
echo "Selesai! Artefak WASM siap di folder ../wasm/"
`;

  const backgroundJs = `// Rusty Squirrel Manifest V3 Service Worker
// 100% lokal: hanya menggunakan chrome.downloads & chrome.storage.local.
// Antrean berjeda 350ms untuk keamanan rate-limit anti HTTP 429.

const DEFAULT_CONFIG = ${defaultConfigJson};
const WA_HOST_ORIGINS = ['https://web.whatsapp.com/*'];
const FB_HOST_ORIGINS = ['https://*.facebook.com/*'];
const THREADS_HOST_ORIGINS = ['https://*.threads.com/*', 'https://*.threads.net/*'];
const X_PAGE_ORIGINS = ['https://*.x.com/*', 'https://*.twitter.com/*'];
const X_HOST_ORIGINS = ['https://*.x.com/*', 'https://*.twitter.com/*', 'https://*.twimg.com/*'];
const TIKTOK_PAGE_ORIGINS = ['https://*.tiktok.com/*'];
const TIKTOK_HOST_ORIGINS = [
  'https://*.tiktok.com/*',
  'https://*.tiktokcdn.com/*',
  'https://*.tiktokcdn-us.com/*',
  'https://*.tiktokcdn-eu.com/*',
  'https://*.tiktokv.com/*',
  'https://*.tiktokv.us/*',
];
const BG_DIAG_LOG_KEY = 'rustySquirrelDiagLogs';
const MAX_BG_DIAG_LOGS = 1500;
const TELEMETRY_RUNTIME = ${JSON.stringify(resolvedTelemetry)};
const EXTENSION_VERSION = ${JSON.stringify(extensionVersion)};
let extraPlatformSyncChain = Promise.resolve();
const rsTelemetrySessionId = 'sess_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
const rsTelemetryCooldownMap = new Map();
let bgAutoReportTimer = null;

${buildExtensionRedactorSnippet()}

function detectBrowserMajor() {
  try {
    const ua = String(navigator?.userAgent || '');
    const edg = ua.match(/Edg\\/(\\d+)/i);
    if (edg) return 'Edge/' + edg[1];
    const chr = ua.match(/Chrome\\/(\\d+)/i);
    if (chr) return 'Chrome/' + chr[1];
    const ff = ua.match(/Firefox\\/(\\d+)/i);
    if (ff) return 'Firefox/' + ff[1];
    return 'Chromium';
  } catch {
    return 'Chromium';
  }
}

async function sendDiagnosticLogBatch(payload) {
  try {
    const endpoint = String(TELEMETRY_RUNTIME?.endpointUrl || '').trim();
    const token = String(TELEMETRY_RUNTIME?.ingestToken || '').trim();
    if (!endpoint || !token) {
      return { ok: false, error: 'telemetry_not_configured' };
    }
    const stored = await chrome.storage.local.get('rustySquirrelConfig');
    const cfg = stored?.rustySquirrelConfig || DEFAULT_CONFIG;
    const trigger = ['auto_error', 'manual', 'test'].includes(String(payload?.trigger || ''))
      ? String(payload.trigger)
      : 'manual';
    if (trigger === 'auto_error' && cfg?.autoReportErrors === false) {
      return { ok: false, skipped: true, reason: 'auto_report_disabled' };
    }
    const platform = String(payload?.platform || 'extension').toLowerCase().trim() || 'extension';
    const rawEntries = Array.isArray(payload?.entries) ? payload.entries : [];
    const redactedEntries = rawEntries
      .slice(-40)
      .map((line) => rsRedactText(typeof line === 'string' ? line : JSON.stringify(line), rsTelemetrySessionId))
      .filter(Boolean);
    if (redactedEntries.length === 0) {
      redactedEntries.push('[INFO] [' + platform + '] ' + (trigger === 'test' ? 'Diagnostic connectivity test ping' : 'Manual diagnostic snapshot'));
    }
    const summaryText = rsRedactText(
      String(payload?.summary || redactedEntries[redactedEntries.length - 1] || (platform + ' diagnostic log')),
      rsTelemetrySessionId
    ).slice(0, 500);

    if (trigger === 'auto_error') {
      const sig = platform + ':' + rsShortHash(summaryText, 'dedup');
      const prevTs = rsTelemetryCooldownMap.get(sig) || 0;
      const now = Date.now();
      if (now - prevTs < 30000) {
        return { ok: false, skipped: true, reason: 'cooldown_active' };
      }
      rsTelemetryCooldownMap.set(sig, now);
      if (rsTelemetryCooldownMap.size > 60) {
        for (const [k, v] of rsTelemetryCooldownMap.entries()) {
          if (now - v > 120000) rsTelemetryCooldownMap.delete(k);
        }
      }
    }

    const rawMode = String(cfg?.downloadMode || 'browser');
    const downloadMode = rawMode === 'direct_folder' ? 'direct' : rawMode === 'browser' ? 'browser' : 'unknown';
    const hasErr = redactedEntries.some((l) => /\\[(?:ERR|ERROR|FAIL)\\]/i.test(l));
    const hasWarn = redactedEntries.some((l) => /\\[(?:WARN|WARNING)\\]/i.test(l));
    const severity = hasErr ? 'error' : hasWarn ? 'warn' : (payload?.severity === 'error' || payload?.severity === 'warn' ? payload.severity : 'info');

    const body = {
      platform,
      extensionVersion: EXTENSION_VERSION,
      browser: detectBrowserMajor(),
      downloadMode,
      severity,
      trigger,
      sessionId: rsTelemetrySessionId,
      pageRoute: rsRedactUrl(String(payload?.pageRoute || (platform + '.local/')), rsTelemetrySessionId),
      summary: summaryText,
      entries: redactedEntries,
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Rusty-Ingest-Token': token,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: json?.error || ('HTTP ' + res.status) };
      }
      return { ok: true, batchId: json?.batchId || '', entryCount: redactedEntries.length };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return { ok: false, error: err?.name === 'AbortError' ? 'timeout' : (err?.message || 'network_error') };
  }
}

function isTabMatchingExtraPlatform(tabUrl, platform) {
  try {
    const parsed = new URL(String(tabUrl || ''));
    const host = parsed.hostname.toLowerCase();
    if (platform === 'whatsapp') return host === 'web.whatsapp.com';
    if (platform === 'facebook') return host === 'facebook.com' || host.endsWith('.facebook.com');
    if (platform === 'threads') {
      return (
        host === 'threads.com' ||
        host.endsWith('.threads.com') ||
        host === 'threads.net' ||
        host.endsWith('.threads.net')
      );
    }
    if (platform === 'x') {
      return (
        host === 'x.com' ||
        host.endsWith('.x.com') ||
        host === 'twitter.com' ||
        host.endsWith('.twitter.com')
      );
    }
    if (platform === 'tiktok') {
      return host === 'tiktok.com' || host.endsWith('.tiktok.com');
    }
    return false;
  } catch {
    return false;
  }
}

async function appendExtraDiagLog(platform, level, code, detail) {
  try {
    const tag = String(platform || 'EXT').toUpperCase().slice(0, 12);
    const lvl = String(level || 'INFO').toUpperCase().slice(0, 8);
    const errCode = String(code || 'event').replace(/\\s+/g, '_').slice(0, 40);
    const msg = String(detail || '').replace(/\\s+/g, ' ').trim().slice(0, 220);
    const time = new Date().toTimeString().slice(0, 8);
    const line = \`[\${time}] [\${lvl}] [\${tag}:\${errCode}]\${msg ? ' ' + msg : ''}\`;
    const stored = await chrome.storage.local.get(BG_DIAG_LOG_KEY);
    const prev = Array.isArray(stored?.[BG_DIAG_LOG_KEY]) ? stored[BG_DIAG_LOG_KEY] : [];
    const next = [...prev, line].slice(-MAX_BG_DIAG_LOGS);
    await chrome.storage.local.set({ [BG_DIAG_LOG_KEY]: next });
    if (/^(ERR|ERROR|FAIL|WARN)$/.test(lvl)) {
      clearTimeout(bgAutoReportTimer);
      bgAutoReportTimer = setTimeout(() => {
        sendDiagnosticLogBatch({
          platform: String(platform || 'extension').toLowerCase(),
          trigger: 'auto_error',
          pageRoute: String(platform || 'extension').toLowerCase() + '.background/',
          summary: line,
          entries: next.slice(-15),
        }).catch(() => {});
      }, 3000);
    }
  } catch {
    // Never break downloads or UI on diagnostic storage errors
  }
}

async function hasOriginsPermission(origins) {
  try {
    if (!chrome.permissions?.contains) return false;
    return await chrome.permissions.contains({ origins });
  } catch {
    return false;
  }
}

async function injectScriptsIntoMatchingTabs(origins, hookFile, contentFile, platform) {
  if (!chrome.tabs?.query || !chrome.scripting?.executeScript) return 0;
  let injected = 0;
  try {
    const tabMap = new Map();
    try {
      const queried = await chrome.tabs.query({ url: origins });
      for (const tab of queried || []) {
        if (typeof tab?.id === 'number') tabMap.set(tab.id, tab);
      }
    } catch {
      // Fall through to general tabs scan
    }
    try {
      const allTabs = await chrome.tabs.query({});
      for (const tab of allTabs || []) {
        if (typeof tab?.id === 'number' && !tabMap.has(tab.id) && isTabMatchingExtraPlatform(tab.url, platform)) {
          tabMap.set(tab.id, tab);
        }
      }
    } catch {
      // Ignore fallback scan errors
    }

    const diagTag =
      platform === 'whatsapp'
        ? 'WA'
        : platform === 'facebook'
          ? 'FB'
          : platform === 'threads'
            ? 'TH'
            : platform === 'x'
              ? 'X'
              : platform === 'tiktok'
                ? 'TT'
                : 'EXT';
    for (const tab of tabMap.values()) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: [hookFile],
          world: 'MAIN',
        });
      } catch (err) {
        await appendExtraDiagLog(diagTag, 'WARN', 'inject_hook_failed', err?.message || 'hook_failed');
      }
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: [contentFile],
          world: 'ISOLATED',
        });
        injected++;
        chrome.tabs.sendMessage(tab.id, { type: 'RUSTY_SQUIRREL_PING_DOCK' }).catch?.(() => {});
      } catch (err) {
        await appendExtraDiagLog(diagTag, 'WARN', 'inject_content_failed', err?.message || 'content_failed');
      }
    }
  } catch {
    // Ignore tabs query errors
  }
  return injected;
}

function sameMatchesList(scriptEntry, desiredMatches) {
  const current = Array.isArray(scriptEntry?.matches) ? [...scriptEntry.matches].sort() : [];
  const target = Array.isArray(desiredMatches) ? [...desiredMatches].sort() : [];
  if (current.length !== target.length) return false;
  return current.every((item, idx) => item === target[idx]);
}

async function syncExtraPlatformScriptsInternal(options = {}) {
  const waGranted = await hasOriginsPermission(WA_HOST_ORIGINS);
  const fbGranted = await hasOriginsPermission(FB_HOST_ORIGINS);
  const thGranted = await hasOriginsPermission(THREADS_HOST_ORIGINS);
  const xGranted = await hasOriginsPermission(X_HOST_ORIGINS);
  const ttGranted = await hasOriginsPermission(TIKTOK_HOST_ORIGINS);

  if (!chrome.scripting?.registerContentScripts) {
    await appendExtraDiagLog('SYS', 'ERR', 'scripting_unavailable', 'chrome.scripting API unavailable');
    return { ok: false, waGranted, fbGranted, thGranted, xGranted, ttGranted, error: 'scripting_unavailable' };
  }

  const managedIds = [
    'rusty-wa-hook',
    'rusty-wa-content',
    'rusty-fb-hook',
    'rusty-fb-content',
    'rusty-th-hook',
    'rusty-th-content',
    'rusty-x-hook',
    'rusty-x-content',
    'rusty-tt-hook',
    'rusty-tt-content',
  ];

  try {
    const existing = await chrome.scripting.getRegisteredContentScripts({ ids: managedIds });
    const existingMap = new Map((existing || []).map((s) => [s.id, s]));
    const toUnregister = [];
    const toRegister = [];

    const ensureScript = (enabled, def) => {
      const current = existingMap.get(def.id);
      if (enabled) {
        if (!current) {
          toRegister.push(def);
        } else if (!sameMatchesList(current, def.matches)) {
          toUnregister.push(def.id);
          toRegister.push(def);
        }
      } else if (current) {
        toUnregister.push(def.id);
      }
    };

    ensureScript(waGranted, {
      id: 'rusty-wa-hook',
      matches: WA_HOST_ORIGINS,
      js: ['wa_hook.js'],
      runAt: 'document_start',
      world: 'MAIN',
      persistAcrossSessions: true,
    });
    ensureScript(waGranted, {
      id: 'rusty-wa-content',
      matches: WA_HOST_ORIGINS,
      js: ['wa_content.js'],
      runAt: 'document_idle',
      world: 'ISOLATED',
      persistAcrossSessions: true,
    });
    ensureScript(fbGranted, {
      id: 'rusty-fb-hook',
      matches: FB_HOST_ORIGINS,
      js: ['fb_hook.js'],
      runAt: 'document_start',
      world: 'MAIN',
      persistAcrossSessions: true,
    });
    ensureScript(fbGranted, {
      id: 'rusty-fb-content',
      matches: FB_HOST_ORIGINS,
      js: ['fb_content.js'],
      runAt: 'document_idle',
      world: 'ISOLATED',
      persistAcrossSessions: true,
    });
    ensureScript(thGranted, {
      id: 'rusty-th-hook',
      matches: THREADS_HOST_ORIGINS,
      js: ['th_hook.js'],
      runAt: 'document_start',
      world: 'MAIN',
      persistAcrossSessions: true,
    });
    ensureScript(thGranted, {
      id: 'rusty-th-content',
      matches: THREADS_HOST_ORIGINS,
      js: ['th_content.js'],
      runAt: 'document_idle',
      world: 'ISOLATED',
      persistAcrossSessions: true,
    });
    ensureScript(xGranted, {
      id: 'rusty-x-hook',
      matches: X_PAGE_ORIGINS,
      js: ['x_hook.js'],
      runAt: 'document_start',
      world: 'MAIN',
      persistAcrossSessions: true,
    });
    ensureScript(xGranted, {
      id: 'rusty-x-content',
      matches: X_PAGE_ORIGINS,
      js: ['x_content.js'],
      runAt: 'document_idle',
      world: 'ISOLATED',
      persistAcrossSessions: true,
    });
    ensureScript(ttGranted, {
      id: 'rusty-tt-hook',
      matches: TIKTOK_PAGE_ORIGINS,
      js: ['tt_hook.js'],
      runAt: 'document_start',
      world: 'MAIN',
      persistAcrossSessions: true,
    });
    ensureScript(ttGranted, {
      id: 'rusty-tt-content',
      matches: TIKTOK_PAGE_ORIGINS,
      js: ['tt_content.js'],
      runAt: 'document_idle',
      world: 'ISOLATED',
      persistAcrossSessions: true,
    });

    if (toUnregister.length > 0) {
      await chrome.scripting.unregisterContentScripts({ ids: toUnregister });
    }
    if (toRegister.length > 0) {
      await chrome.scripting.registerContentScripts(toRegister);
    }

    let injectedTabs = 0;
    if (options.injectExistingTabs) {
      if (waGranted && (!options.platform || options.platform === 'whatsapp')) {
        injectedTabs += await injectScriptsIntoMatchingTabs(
          WA_HOST_ORIGINS,
          'wa_hook.js',
          'wa_content.js',
          'whatsapp'
        );
      }
      if (fbGranted && (!options.platform || options.platform === 'facebook')) {
        injectedTabs += await injectScriptsIntoMatchingTabs(
          FB_HOST_ORIGINS,
          'fb_hook.js',
          'fb_content.js',
          'facebook'
        );
      }
      if (thGranted && (!options.platform || options.platform === 'threads')) {
        injectedTabs += await injectScriptsIntoMatchingTabs(
          THREADS_HOST_ORIGINS,
          'th_hook.js',
          'th_content.js',
          'threads'
        );
      }
      if (xGranted && (!options.platform || options.platform === 'x')) {
        injectedTabs += await injectScriptsIntoMatchingTabs(
          X_PAGE_ORIGINS,
          'x_hook.js',
          'x_content.js',
          'x'
        );
      }
      if (ttGranted && (!options.platform || options.platform === 'tiktok')) {
        injectedTabs += await injectScriptsIntoMatchingTabs(
          TIKTOK_PAGE_ORIGINS,
          'tt_hook.js',
          'tt_content.js',
          'tiktok'
        );
      }
    }

    return { ok: true, waGranted, fbGranted, thGranted, xGranted, ttGranted, injectedTabs };
  } catch (err) {
    const errMsg = err?.message || 'sync_failed';
    await appendExtraDiagLog('SYS', 'ERR', 'script_sync', errMsg);
    return { ok: false, waGranted, fbGranted, thGranted, xGranted, ttGranted, error: errMsg };
  }
}

function syncExtraPlatformScripts(options = {}) {
  const run = extraPlatformSyncChain.then(() => syncExtraPlatformScriptsInternal(options));
  extraPlatformSyncChain = run.catch(() => {});
  return run;
}

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const existing = await chrome.storage.local.get('rustySquirrelConfig');
    if (!existing.rustySquirrelConfig) {
      await chrome.storage.local.set({ rustySquirrelConfig: DEFAULT_CONFIG });
    } else if (existing.rustySquirrelConfig.baseFolder === 'Rusty Squirrel') {
      await chrome.storage.local.set({
        rustySquirrelConfig: { ...existing.rustySquirrelConfig, baseFolder: 'RustySquirrel' },
      });
    }
  } catch (err) {
    await appendExtraDiagLog('SYS', 'ERR', 'init_config', err?.message || 'config_init_failed');
  }
  await syncExtraPlatformScripts({ injectExistingTabs: true });
});

chrome.runtime.onStartup?.addListener(() => {
  syncExtraPlatformScripts().catch(() => {});
});

chrome.permissions?.onAdded?.addListener(() => {
  syncExtraPlatformScripts({ injectExistingTabs: true }).catch(() => {});
});

chrome.permissions?.onRemoved?.addListener(() => {
  syncExtraPlatformScripts().catch(() => {});
});

function sanitizeSegment(input) {
  return String(input || '')
    .replace(/\\.\\./g, '')
    .replace(/[<>:"/\\\\|?*\\x00-\\x1f]/g, '_')
    .replace(/\\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+|[._]+$/g, '')
    .slice(0, 64);
}

function sanitizeFolderSegment(input) {
  return String(input || '')
    .replace(/\\.\\./g, '')
    .replace(/[<>:"/\\\\|?*\\x00-\\x1f]/g, '_')
    .replace(/\\s+/g, ' ')
    .replace(/^[\\s.]+|[\\s.]+$/g, '')
    .slice(0, 64);
}

function resolveCategoryFolder(category, format) {
  const cat = String(category || '').toLowerCase();
  if (cat === 'profile_photo' || cat === 'profile') return 'ProfilePhotos';
  if (cat === 'status') return 'Status';
  if (cat === 'reel' || cat === 'reels') return 'Reels';
  if (cat === 'story' || cat === 'stories') return 'Stories';
  if (cat === 'highlight' || cat === 'highlights') return 'Highlights';
  if (cat === 'saved') return String(format || '').toLowerCase() === 'video' ? 'Reels' : 'Posts';
  return 'Posts';
}

function buildPath(item, config) {
  const folders = String(config.baseFolder || 'RustySquirrel')
    .split(/[\\\\/]/)
    .map(sanitizeFolderSegment)
    .filter(Boolean);

  if (folders.length === 0) folders.push('RustySquirrel');

  const platform = String(item.platform || '').toLowerCase();
  if (platform === 'whatsapp') folders.push('WhatsApp');
  else if (platform === 'facebook') folders.push('Facebook');
  else if (platform === 'threads') folders.push('Threads');
  else if (platform === 'x') folders.push('X');
  else if (platform === 'tiktok') folders.push('TikTok');

  const fallbackUser =
    platform === 'whatsapp'
      ? 'whatsapp_contact'
      : platform === 'facebook'
        ? 'facebook_user'
        : platform === 'threads'
          ? 'threads_user'
          : platform === 'x'
            ? 'x_user'
            : platform === 'tiktok'
              ? 'tiktok_user'
              : 'instagram_user';

  if (config.groupByUsername) folders.push(sanitizeSegment(item.username) || fallbackUser);
  if (config.groupByCategory) folders.push(resolveCategoryFolder(item.category, item.format));
  if (item.category === 'highlight' && config.groupHighlightSubfolder && item.highlightName) {
    const cleanHl = sanitizeSegment(item.highlightName);
    if (cleanHl) folders.push(cleanHl);
  }

  const rawExt = String(item.ext || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ext = rawExt || (item.format === 'video' ? 'mp4' : 'jpg');
  const date = sanitizeSegment(item.takenAt || new Date().toISOString().slice(0, 10));
  const code = sanitizeSegment(item.shortcode || item.id || 'media');
  const slideSuffix = item.slideIndex ? \`_\${String(item.slideIndex).padStart(2, '0')}\` : '';
  const userPrefixFallback =
    platform === 'whatsapp'
      ? 'wa'
      : platform === 'facebook'
        ? 'fb'
        : platform === 'threads'
          ? 'th'
          : platform === 'x'
            ? 'x'
            : platform === 'tiktok'
              ? 'tt'
              : 'ig';
  const user = sanitizeSegment(item.username || userPrefixFallback);
  const res = item.width && item.height ? \`\${item.width}x\${item.height}\` : 'HD';

  let filename = \`\${user}_\${date}_\${code}\${slideSuffix}.\${ext}\`;
  if (config.filenameTemplate === 'date_shortcode') {
    filename = \`\${date}_\${code}\${slideSuffix}_\${res}.\${ext}\`;
  } else if (config.filenameTemplate === 'username_shortcode') {
    filename = \`\${user}_\${code}\${slideSuffix}_\${res}.\${ext}\`;
  } else if (config.filenameTemplate === 'shortcode_only') {
    filename = \`\${code}\${slideSuffix}_\${res}.\${ext}\`;
  }

  return \`\${folders.join('/')}/\${filename}\`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function emitFileProgress(tabId, payload) {
  const msg = { type: 'RUSTY_SQUIRREL_FILE_PROGRESS', ...payload };
  if (typeof tabId === 'number' && tabId >= 0) {
    try {
      chrome.tabs?.sendMessage?.(tabId, msg, () => {
        // Swallow lastError if tab navigated or closed
        void chrome.runtime.lastError;
      });
    } catch {
      // Ignore tab messaging errors
    }
  }
  if (payload?.source === 'popup' || typeof tabId !== 'number' || tabId < 0) {
    try {
      chrome.runtime?.sendMessage?.(msg, () => {
        void chrome.runtime.lastError;
      });
    } catch {
      // Ignore runtime messaging errors when popup is closed
    }
  }
}

function waitForDownloadComplete(downloadId, timeoutMs = 45000, onProgress = null) {
  return new Promise((resolve) => {
    let settled = false;
    let lastBytes = -1;
    let lastTotal = -1;
    const finish = (ok, bytesReceived = 0, totalBytes = 0) => {
      if (settled) return;
      settled = true;
      chrome.downloads.onChanged.removeListener(onChanged);
      clearTimeout(timer);
      clearInterval(poller);
      resolve({ ok, bytesReceived, totalBytes });
    };
    const checkState = () => {
      chrome.downloads.search({ id: downloadId }, (found) => {
        const dl = found?.[0];
        if (!dl) return;
        const br = Number(dl.bytesReceived) || 0;
        const tb = Number(dl.totalBytes) > 0 ? Number(dl.totalBytes) : 0;
        if (typeof onProgress === 'function' && (br !== lastBytes || tb !== lastTotal)) {
          lastBytes = br;
          lastTotal = tb;
          try {
            onProgress({ bytesReceived: br, totalBytes: tb, state: dl.state });
          } catch {
            // Ignore
          }
        }
        if (dl.state === 'complete') finish(true, br || tb, tb || br);
        else if (dl.state === 'interrupted') finish(false, br, tb);
      });
    };
    const onChanged = (delta) => {
      if (delta.id !== downloadId || !delta.state) return;
      if (delta.state.current === 'complete' || delta.state.current === 'interrupted') {
        checkState();
      }
    };
    const timer = setTimeout(() => finish(false, Math.max(0, lastBytes), Math.max(0, lastTotal)), timeoutMs);
    const poller = setInterval(checkState, 280);
    chrome.downloads.onChanged.addListener(onChanged);
    checkState();
  });
}

const HISTORY_KEY = 'rustySquirrelDownloadHistory';
const STATS_KEY = 'rustySquirrelStats';
const MAX_HISTORY_ENTRIES = 2000;

async function recordDownloadHistoryAndStats(additions) {
  if (!Array.isArray(additions) || additions.length === 0) return;
  try {
    const stored = await chrome.storage.local.get([HISTORY_KEY, STATS_KEY]);
    const existing = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : [];
    const prevStats = stored[STATS_KEY] || {};

    const seen = new Set();
    const merged = [];
    for (const item of [...additions, ...existing]) {
      if (!item || !item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
      if (merged.length >= MAX_HISTORY_ENTRIES) break;
    }

    const nextStats = {
      totalFiles: Number(prevStats.totalFiles) || 0,
      totalPhotos: Number(prevStats.totalPhotos) || 0,
      totalVideos: Number(prevStats.totalVideos) || 0,
      totalUnsaved: Number(prevStats.totalUnsaved) || 0,
      byCategory: { ...(prevStats.byCategory || {}) },
      byUsername: { ...(prevStats.byUsername || {}) },
      lastDownloadAt: prevStats.lastDownloadAt || null,
    };

    for (const entry of additions) {
      nextStats.totalFiles += 1;
      if (entry.format === 'video') nextStats.totalVideos += 1;
      else nextStats.totalPhotos += 1;
      if (entry.unsaved) nextStats.totalUnsaved += 1;
      const cat = entry.category || 'media';
      nextStats.byCategory[cat] = (nextStats.byCategory[cat] || 0) + 1;
      const user = entry.username || 'instagram';
      nextStats.byUsername[user] = (nextStats.byUsername[user] || 0) + 1;
      if (!nextStats.lastDownloadAt || entry.timestamp > nextStats.lastDownloadAt) {
        nextStats.lastDownloadAt = entry.timestamp;
      }
    }

    await chrome.storage.local.set({
      [HISTORY_KEY]: merged,
      [STATS_KEY]: nextStats,
    });
  } catch {
    // Ignore local storage quota errors
  }
}

async function recordUnsaveInHistory(parentMediaId, shortcode) {
  try {
    const stored = await chrome.storage.local.get([HISTORY_KEY, STATS_KEY]);
    const existing = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : [];
    const prevStats = stored[STATS_KEY] || {
      totalFiles: 0,
      totalPhotos: 0,
      totalVideos: 0,
      totalUnsaved: 0,
      byCategory: {},
      byUsername: {},
      lastDownloadAt: null,
    };

    const pid = String(parentMediaId || '').trim();
    const sc = String(shortcode || '').trim();
    let updated = false;
    const nextHistory = existing.map((entry) => {
      if (
        !entry.unsaved &&
        ((pid && entry.parentMediaId === pid) || (sc && entry.shortcode === sc))
      ) {
        updated = true;
        return { ...entry, unsaved: true };
      }
      return entry;
    });

    const nextStats = {
      ...prevStats,
      totalUnsaved: (Number(prevStats.totalUnsaved) || 0) + 1,
    };

    await chrome.storage.local.set({
      ...(updated ? { [HISTORY_KEY]: nextHistory } : {}),
      [STATS_KEY]: nextStats,
    });
  } catch {
    // Ignore local storage errors
  }
}

const MAX_ZIP_PART_BYTES = 40 * 1024 * 1024;

const ZIP_CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32Bytes(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = ZIP_CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function uint8ToBase64(bytes) {
  const chunkSize = 0x8000;
  const chunks = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    chunks.push(String.fromCharCode.apply(null, slice));
  }
  return btoa(chunks.join(''));
}

function buildZipArchiveBytes(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  const usedNames = new Set();
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    (Math.floor(now.getSeconds() / 2) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    let cleanPath = String(entry.path || 'media.jpg').replace(/\\\\/g, '/').replace(/^\\/+/, '');
    if (usedNames.has(cleanPath)) {
      const dotIdx = cleanPath.lastIndexOf('.');
      const stem = dotIdx > 0 ? cleanPath.slice(0, dotIdx) : cleanPath;
      const ext = dotIdx > 0 ? cleanPath.slice(dotIdx) : '';
      let n = 2;
      while (usedNames.has(\`\${stem}_\${n}\${ext}\`)) n++;
      cleanPath = \`\${stem}_\${n}\${ext}\`;
    }
    usedNames.add(cleanPath);

    const nameBytes = encoder.encode(cleanPath);
    const dataBytes = entry.bytes instanceof Uint8Array ? entry.bytes : new Uint8Array(entry.bytes || 0);
    const checksum = crc32Bytes(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralDirectorySize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const centralDirectoryOffset = offset;
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, centralParts.length, true);
  ev.setUint16(10, centralParts.length, true);
  ev.setUint32(12, centralDirectorySize, true);
  ev.setUint32(16, centralDirectoryOffset, true);
  ev.setUint16(20, 0, true);

  const output = new Uint8Array(offset + centralDirectorySize + eocd.length);
  let cursor = 0;
  for (const part of localParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  output.set(eocd, cursor);
  return output;
}

function buildZipBundleFilename(source, username, itemCount, dateStr, partIndex = 1, totalParts = 1) {
  const safeSource = sanitizeSegment(source || 'batch') || 'batch';
  const safeUser = sanitizeSegment(username || 'instagram') || 'instagram';
  const safeDate = sanitizeSegment(dateStr || new Date().toISOString().slice(0, 10)) || '2026-12-12';
  const count = Math.max(1, Math.floor(itemCount || 1));
  const partSuffix = totalParts > 1 ? \`_part\${partIndex}\` : '';
  return \`rusty_squirrel_\${safeSource}_\${safeUser}_\${safeDate}_\${count}files\${partSuffix}.zip\`;
}

function isTikTokCdnUrl(rawUrl) {
  try {
    const host = new URL(String(rawUrl || '')).hostname.toLowerCase();
    return /(?:^|\\.)(?:tiktok\\.com|tiktokcdn(?:-us|-eu)?\\.com|tiktokv\\.(?:com|us))$/.test(host);
  } catch {
    return false;
  }
}

async function fetchMediaAsBytes(url, onProgress = null) {
  const CONNECT_TIMEOUT_MS = 25000;
  const STALL_TIMEOUT_MS = 20000;
  const TOTAL_TIMEOUT_MS = 90000;
  const controller = new AbortController();
  let abortReason = '';
  let connectTimer = null;
  let stallTimer = null;
  let totalTimer = null;

  const armAbort = (reason, ms) =>
    setTimeout(() => {
      abortReason = reason;
      try {
        controller.abort();
      } catch {
        // Ignore abort errors
      }
    }, ms);

  const resetStallTimer = () => {
    if (stallTimer) clearTimeout(stallTimer);
    stallTimer = armAbort('Stream stalled while downloading media', STALL_TIMEOUT_MS);
  };

  connectTimer = armAbort('Connection timed out while fetching media', CONNECT_TIMEOUT_MS);
  totalTimer = armAbort('Download exceeded maximum timeout', TOTAL_TIMEOUT_MS);

  try {
    const creds = isTikTokCdnUrl(url) ? 'include' : 'omit';
    const res = await fetch(url, { credentials: creds, signal: controller.signal });
    if (connectTimer) {
      clearTimeout(connectTimer);
      connectTimer = null;
    }
    if (!res.ok) {
      throw new Error(\`HTTP \${res.status}\`);
    }
    const contentLen = parseInt(res.headers.get('content-length') || '0', 10) || 0;
    if (typeof onProgress === 'function' && res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks = [];
      let loaded = 0;
      let lastEmit = 0;
      onProgress(0, contentLen);
      resetStallTimer();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        resetStallTimer();
        if (value && value.byteLength > 0) {
          chunks.push(value);
          loaded += value.byteLength;
          const now = Date.now();
          if (now - lastEmit >= 140) {
            lastEmit = now;
            onProgress(loaded, contentLen);
          }
        }
      }
      const merged = new Uint8Array(loaded);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      onProgress(loaded, contentLen || loaded);
      return merged;
    }
    resetStallTimer();
    const buf = await res.arrayBuffer();
    const out = new Uint8Array(buf);
    if (typeof onProgress === 'function') {
      onProgress(out.byteLength, contentLen || out.byteLength);
    }
    return out;
  } catch (err) {
    if (abortReason) {
      throw new Error(\`timeout: \${abortReason}\`);
    }
    throw err;
  } finally {
    if (connectTimer) clearTimeout(connectTimer);
    if (stallTimer) clearTimeout(stallTimer);
    if (totalTimer) clearTimeout(totalTimer);
  }
}

async function downloadMediaAsZipBundle(items, config, options = {}, tabId = null) {
  const verifyCompletion = Boolean(options.verifyCompletion);
  const source = String(options.source || 'batch');
  const validItems = (items || []).filter((item) => item?.url && !item.url.startsWith('blob:'));
  const parentTotals = new Map();
  const parentSuccess = new Map();
  const liveParentSuccess = new Map();
  const liveCompletedParents = new Set();

  for (const item of validItems) {
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    if (pid) parentTotals.set(pid, (parentTotals.get(pid) || 0) + 1);
  }

  const fetched = [];
  const results = [];
  const baseFolders = String(config.baseFolder || 'RustySquirrel')
    .split(/[\\\\/]/)
    .map(sanitizeFolderSegment)
    .filter(Boolean);
  const basePrefix = (baseFolders.length > 0 ? baseFolders : ['RustySquirrel']).join('/');
  let completedCount = 0;
  let processedCount = 0;

  for (let i = 0; i < validItems.length; i++) {
    const item = validItems[i];
    const relPath = buildPath(item, config);
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    try {
      const bytes = await fetchMediaAsBytesWithRetry(
        item.url,
        (loaded, total) => {
          emitFileProgress(tabId, {
            source,
            phase: 'zip_fetch',
            fileIndex: i + 1,
            totalFiles: validItems.length,
            completedCount,
            processedCount,
            completedParentsCount: liveCompletedParents.size,
            parentMediaId: pid,
            filename: relPath,
            bytesReceived: loaded,
            totalBytes: total,
          });
        },
        item.backupUrls
      );
      fetched.push({ item, pid, relPath, bytes });
      completedCount++;
      processedCount++;
      let parentCompleted = false;
      if (pid) {
        const nextParentDone = (liveParentSuccess.get(pid) || 0) + 1;
        liveParentSuccess.set(pid, nextParentDone);
        if (nextParentDone === (parentTotals.get(pid) || 0)) {
          liveCompletedParents.add(pid);
          parentCompleted = true;
        }
      }
      emitFileProgress(tabId, {
        source,
        phase: 'complete',
        fileIndex: i + 1,
        totalFiles: validItems.length,
        completedCount,
        processedCount,
        completedParentsCount: liveCompletedParents.size,
        parentMediaId: pid,
        parentCompleted,
        filename: relPath,
        bytesReceived: bytes.byteLength,
        totalBytes: bytes.byteLength,
      });
    } catch (err) {
      processedCount++;
      results.push({ id: item.id, parentMediaId: pid, filename: relPath, completed: false, error: err?.message });
      emitFileProgress(tabId, {
        source,
        phase: 'error',
        fileIndex: i + 1,
        totalFiles: validItems.length,
        completedCount,
        processedCount,
        completedParentsCount: liveCompletedParents.size,
        parentMediaId: pid,
        parentCompleted: false,
        filename: relPath,
        bytesReceived: 0,
        totalBytes: 0,
        error: err?.message || 'fetch error',
      });
    }
    if (i < validItems.length - 1) {
      await sleep(120);
    }
  }

  // Split into ~40 MB ZIP chunks so huge video batches stay safely within MV3 data-URL limits
  const chunks = [];
  let currentChunk = [];
  let currentBytes = 0;
  for (const entry of fetched) {
    if (currentChunk.length > 0 && currentBytes + entry.bytes.length > MAX_ZIP_PART_BYTES) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentBytes = 0;
    }
    currentChunk.push(entry);
    currentBytes += entry.bytes.length;
  }
  if (currentChunk.length > 0) chunks.push(currentChunk);

  const completedHistoryEntries = [];
  const zipFiles = [];
  const todayStr = new Date().toISOString().slice(0, 10);
  const uniqueUsers = new Set(fetched.map((f) => f.item.username).filter(Boolean));
  const bundleUser = uniqueUsers.size === 1 ? [...uniqueUsers][0] : 'multi_akun';

  for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
    const chunk = chunks[cIdx];
    const zipEntries = chunk.map((entry) => {
      let innerPath = entry.relPath;
      if (innerPath.toLowerCase().startsWith(basePrefix.toLowerCase() + '/')) {
        innerPath = innerPath.slice(basePrefix.length + 1);
      }
      return { path: innerPath || entry.relPath, bytes: entry.bytes };
    });

    const zipName = buildZipBundleFilename(
      source,
      bundleUser,
      chunk.length,
      todayStr,
      cIdx + 1,
      chunks.length
    );
    const zipRelativePath = \`\${basePrefix}/\${zipName}\`;

    try {
      emitFileProgress(tabId, {
        source,
        phase: 'zip_pack',
        fileIndex: validItems.length,
        totalFiles: validItems.length,
        completedCount,
        processedCount,
        completedParentsCount: liveCompletedParents.size,
        filename: zipName,
        bytesReceived: 0,
        totalBytes: 0,
      });
      const zipBytes = buildZipArchiveBytes(zipEntries);
      const dataUrl = \`data:application/zip;base64,\${uint8ToBase64(zipBytes)}\`;
      const downloadId = await chrome.downloads.download({
        url: dataUrl,
        filename: zipRelativePath,
        conflictAction: config.conflictAction || 'uniquify',
        saveAs: false,
      });
      const waitRes = verifyCompletion ? await waitForDownloadComplete(downloadId, 60000) : { ok: true };
      const completed = Boolean(waitRes?.ok);
      if (completed) zipFiles.push(zipRelativePath);

      for (let k = 0; k < chunk.length; k++) {
        const entry = chunk[k];
        results.push({
          id: entry.item.id,
          parentMediaId: entry.pid,
          downloadId,
          filename: \`\${zipName} -> \${entry.relPath}\`,
          completed,
        });
        if (completed) {
          if (entry.pid) parentSuccess.set(entry.pid, (parentSuccess.get(entry.pid) || 0) + 1);
          completedHistoryEntries.push({
            id: \`\${Date.now()}_\${downloadId}_\${cIdx}_\${k}\`,
            timestamp: new Date().toISOString(),
            username: String(entry.item.username || 'instagram'),
            category: String(entry.item.category || 'media'),
            shortcode: String(entry.item.shortcode || ''),
            parentMediaId: String(entry.pid),
            format: entry.item.format === 'video' ? 'video' : 'photo',
            filename: \`\${zipRelativePath} (\${entry.relPath})\`,
            source: \`\${source}:zip\`,
            unsaved: false,
          });
        }
      }
    } catch (err) {
      for (const entry of chunk) {
        results.push({
          id: entry.item.id,
          parentMediaId: entry.pid,
          filename: zipRelativePath,
          completed: false,
          error: err?.message,
        });
      }
    }
  }

  if (completedHistoryEntries.length > 0) {
    await recordDownloadHistoryAndStats(completedHistoryEntries);
  }

  const completedParentIds = [];
  for (const [pid, total] of parentTotals.entries()) {
    if ((parentSuccess.get(pid) || 0) === total) {
      completedParentIds.push(pid);
    }
  }

  const succeededCount = results.filter((r) => r.completed).length;
  return {
    results,
    succeededCount,
    failedCount: results.length - succeededCount,
    completedParentIds,
    mode: 'zip_bundle',
    zipFiles,
  };
}

async function downloadMediaList(items, options = {}, tabId = null) {
  const stored = await chrome.storage.local.get('rustySquirrelConfig');
  const config = { ...DEFAULT_CONFIG, ...(stored.rustySquirrelConfig || {}) };
  const effectiveMode = options.downloadMode || config.downloadMode || 'browser';
  const validCount = (items || []).filter((it) => it?.url && !it.url.startsWith('blob:')).length;

  // Opsi 3: Bundel 1 file .zip saat batch berisi >1 file (atau forceZip pada batch Tersimpan)
  if (effectiveMode === 'zip_bundle' && (validCount > 1 || Boolean(options.forceZip))) {
    return downloadMediaAsZipBundle(items, config, options, tabId);
  }

  const verifyCompletion = Boolean(options.verifyCompletion);
  const trackProgress = verifyCompletion || Boolean(options.trackProgress);
  const fileOffset = Math.max(0, Number(options.fileOffset) || 0);
  const batchTotalFiles = Math.max(validCount, Number(options.batchTotalFiles) || validCount);
  const source = String(options.source || 'extension');
  const results = [];
  const completedHistoryEntries = [];
  const parentTotals = new Map();
  const parentSuccess = new Map();
  const completedParentSet = new Set();

  for (const item of items) {
    if (!item?.url || item.url.startsWith('blob:')) continue;
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    if (pid) parentTotals.set(pid, (parentTotals.get(pid) || 0) + 1);
  }

  let validIdx = 0;
  let completedCount = 0;
  let processedCount = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item?.url || item.url.startsWith('blob:')) continue;
    validIdx++;
    const globalFileIdx = fileOffset + validIdx;
    const filename = buildPath(item, config);
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    emitFileProgress(tabId, {
      source,
      phase: 'downloading',
      fileIndex: globalFileIdx,
      totalFiles: batchTotalFiles,
      completedCount,
      processedCount,
      completedParentsCount: completedParentSet.size,
      parentMediaId: pid,
      filename,
      bytesReceived: 0,
      totalBytes: 0,
    });
    try {
      const downloadId = await chrome.downloads.download({
        url: item.url,
        filename,
        conflictAction: config.conflictAction || 'uniquify',
        saveAs: false,
      });
      const waitRes = trackProgress
        ? await waitForDownloadComplete(downloadId, 45000, (prog) => {
            emitFileProgress(tabId, {
              source,
              phase: 'downloading',
              fileIndex: globalFileIdx,
              totalFiles: batchTotalFiles,
              completedCount,
              processedCount,
              completedParentsCount: completedParentSet.size,
              parentMediaId: pid,
              filename,
              bytesReceived: prog.bytesReceived,
              totalBytes: prog.totalBytes,
            });
          })
        : { ok: true, bytesReceived: 0, totalBytes: 0 };
      const completed = Boolean(waitRes?.ok);
      processedCount++;
      let parentCompleted = false;
      results.push({ id: item.id, parentMediaId: pid, downloadId, filename, completed });
      if (completed) {
        completedCount++;
        if (pid) {
          const nextParentDone = (parentSuccess.get(pid) || 0) + 1;
          parentSuccess.set(pid, nextParentDone);
          if (nextParentDone === (parentTotals.get(pid) || 0)) {
            completedParentSet.add(pid);
            parentCompleted = true;
          }
        }
        completedHistoryEntries.push({
          id: \`\${Date.now()}_\${downloadId}_\${i}\`,
          timestamp: new Date().toISOString(),
          username: String(item.username || 'instagram'),
          category: String(item.category || 'media'),
          shortcode: String(item.shortcode || ''),
          parentMediaId: String(pid),
          format: item.format === 'video' ? 'video' : 'photo',
          filename,
          source,
          unsaved: false,
        });
      }
      emitFileProgress(tabId, {
        source,
        phase: completed ? 'complete' : 'error',
        fileIndex: globalFileIdx,
        totalFiles: batchTotalFiles,
        completedCount,
        processedCount,
        completedParentsCount: completedParentSet.size,
        parentMediaId: pid,
        parentCompleted,
        filename,
        bytesReceived: waitRes?.bytesReceived || 0,
        totalBytes: waitRes?.totalBytes || waitRes?.bytesReceived || 0,
      });
    } catch (err) {
      processedCount++;
      emitFileProgress(tabId, {
        source,
        phase: 'error',
        fileIndex: globalFileIdx,
        totalFiles: batchTotalFiles,
        completedCount,
        processedCount,
        completedParentsCount: completedParentSet.size,
        parentMediaId: pid,
        parentCompleted: false,
        filename,
        bytesReceived: 0,
        totalBytes: 0,
        error: err?.message || 'download error',
      });
      results.push({ id: item.id, parentMediaId: pid, filename, completed: false, error: err?.message });
    }
    if (i < items.length - 1) {
      await sleep(350);
    }
  }

  if (completedHistoryEntries.length > 0) {
    await recordDownloadHistoryAndStats(completedHistoryEntries);
  }

  // Hanya tandai parentMediaId siap di-unsave jika SELURUH slide postingannya benar-benar selesai diunduh
  const completedParentIds = [];
  for (const [pid, total] of parentTotals.entries()) {
    if ((parentSuccess.get(pid) || 0) === total) {
      completedParentIds.push(pid);
    }
  }

  const succeededCount = results.filter((r) => r.completed).length;
  return {
    results,
    succeededCount,
    failedCount: results.length - succeededCount,
    completedParentIds,
    mode: 'browser',
  };
}

const EXT_FS_DB_NAME = 'rusty_squirrel_ext_fs_v1';
const EXT_FS_STORE_NAME = 'handles';
const EXT_FS_HANDLE_KEY = 'targetDir';
const DIRECT_FOLDER_META_KEY = 'rustySquirrelDirectFolderMeta';

function openExtFsDb() {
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

async function loadExtensionDirHandle() {
  try {
    const db = await openExtFsDb();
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

async function checkExtensionDirectFolderStatus() {
  try {
    const handle = await loadExtensionDirHandle();
    if (!handle) return { ok: true, granted: false, name: '' };
    const perm = await handle.queryPermission?.({ mode: 'readwrite' });
    return { ok: true, granted: perm === 'granted', name: handle.name || '' };
  } catch (err) {
    return { ok: false, granted: false, name: '', error: err?.message || 'handle check failed' };
  }
}

function normalizeRelativeFolderPartsBg(fullRelativePath, chosenFolderName) {
  const parts = String(fullRelativePath || '')
    .split(/[\\\\/]/)
    .map((seg) => seg.trim())
    .filter((seg) => Boolean(seg) && seg !== '.' && seg !== '..');
  if (parts.length === 0) return { dirs: [], filename: 'media.jpg' };
  const filename = parts.pop();
  const dirs = [...parts];
  if (
    chosenFolderName &&
    dirs.length > 0 &&
    dirs[0].toLowerCase() === String(chosenFolderName).trim().toLowerCase()
  ) {
    dirs.shift();
  }
  return { dirs, filename };
}

async function resolveUniqueFileHandleBg(dirHandle, filename, conflictAction) {
  if (conflictAction === 'overwrite') {
    return {
      fileHandle: await dirHandle.getFileHandle(filename, { create: true }),
      finalName: filename,
    };
  }
  const dotIdx = filename.lastIndexOf('.');
  const stem = dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
  const ext = dotIdx > 0 ? filename.slice(dotIdx) : '';
  let candidate = filename;
  for (let attempt = 0; attempt < 200; attempt++) {
    try {
      await dirHandle.getFileHandle(candidate, { create: false });
      candidate = \`\${stem}_\${attempt + 1}\${ext}\`;
    } catch {
      break;
    }
  }
  return {
    fileHandle: await dirHandle.getFileHandle(candidate, { create: true }),
    finalName: candidate,
  };
}

async function fetchMediaAsBytesWithRetry(url, onProgress = null, backupUrls = []) {
  const candidates = [
    url,
    ...(Array.isArray(backupUrls)
      ? backupUrls.filter((u) => typeof u === 'string' && u && u !== url && !u.startsWith('blob:'))
      : []),
  ];
  let lastErr = null;
  for (let c = 0; c < candidates.length; c++) {
    const targetUrl = candidates[c];
    const maxAttempts = c === 0 ? 2 : 1;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fetchMediaAsBytes(targetUrl, onProgress);
      } catch (err) {
        lastErr = err;
        if (attempt < maxAttempts) await sleep(650);
      }
    }
  }
  throw lastErr || new Error('media fetch failed');
}

async function writeItemsToExtensionDirHandle(items, options = {}, tabId = null) {
  const handle = await loadExtensionDirHandle();
  if (!handle) {
    return { ok: false, needsPermission: true, error: 'No direct folder configured in Settings' };
  }
  const perm = await handle.queryPermission?.({ mode: 'readwrite' });
  if (perm !== 'granted') {
    return { ok: false, needsPermission: true, folderName: handle.name || '', error: 'Direct folder permission expired' };
  }

  const stored = await chrome.storage.local.get('rustySquirrelConfig');
  const config = { ...DEFAULT_CONFIG, ...(stored.rustySquirrelConfig || {}) };
  const source = options.source || 'direct';
  const validItems = (items || []).filter((it) => it?.url && !it.url.startsWith('blob:'));
  const fileOffset = Math.max(0, Number(options.fileOffset) || 0);
  const batchTotalFiles = Math.max(
    fileOffset + validItems.length,
    Number(options.batchTotalFiles) || validItems.length
  );

  const parentTotals = new Map();
  const parentSuccess = new Map();
  const completedParentSet = new Set();
  for (const item of validItems) {
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    if (pid) parentTotals.set(pid, (parentTotals.get(pid) || 0) + 1);
  }

  const results = [];
  const historyEntries = [];
  let completedCount = 0;
  let processedCount = 0;

  for (let i = 0; i < validItems.length; i++) {
    const item = validItems[i];
    const globalIdx = fileOffset + i + 1;
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    const relPath = buildPath(item, config);
    const { dirs, filename } = normalizeRelativeFolderPartsBg(relPath, handle.name);

    emitFileProgress(tabId, {
      source,
      phase: 'downloading',
      fileIndex: globalIdx,
      totalFiles: batchTotalFiles,
      completedCount,
      processedCount,
      completedParentsCount: completedParentSet.size,
      parentMediaId: pid,
      filename,
      bytesReceived: 0,
      totalBytes: 0,
    });

    try {
      const bytes = await fetchMediaAsBytesWithRetry(
        item.url,
        (loaded, total) => {
          emitFileProgress(tabId, {
            source,
            phase: 'downloading',
            fileIndex: globalIdx,
            totalFiles: batchTotalFiles,
            completedCount,
            processedCount,
            completedParentsCount: completedParentSet.size,
            parentMediaId: pid,
            filename,
            bytesReceived: loaded,
            totalBytes: total,
          });
        },
        item.backupUrls
      );

      let curDir = handle;
      for (const seg of dirs) {
        curDir = await curDir.getDirectoryHandle(seg, { create: true });
      }
      const { fileHandle, finalName } = await resolveUniqueFileHandleBg(
        curDir,
        filename,
        config.conflictAction || 'uniquify'
      );
      const writable = await fileHandle.createWritable();
      await writable.write(bytes);
      await writable.close();

      const displayPath = [handle.name, ...dirs, finalName].filter(Boolean).join('/');
      results.push({ id: item.id, parentMediaId: pid, filename: displayPath, completed: true });
      completedCount++;
      processedCount++;
      let parentCompleted = false;
      if (pid) {
        const nextParentDone = (parentSuccess.get(pid) || 0) + 1;
        parentSuccess.set(pid, nextParentDone);
        if (nextParentDone === (parentTotals.get(pid) || 0)) {
          completedParentSet.add(pid);
          parentCompleted = true;
        }
      }
      historyEntries.push({
        id: \`extdirect_\${Date.now()}_\${i}\`,
        timestamp: new Date().toISOString(),
        username: String(item.username || 'instagram'),
        category: String(item.category || 'media'),
        shortcode: String(item.shortcode || ''),
        parentMediaId: String(pid),
        format: item.format === 'video' ? 'video' : 'photo',
        filename: displayPath,
        source: \`\${source}:direct\`,
        unsaved: false,
      });
      emitFileProgress(tabId, {
        source,
        phase: 'complete',
        fileIndex: globalIdx,
        totalFiles: batchTotalFiles,
        completedCount,
        processedCount,
        completedParentsCount: completedParentSet.size,
        parentMediaId: pid,
        parentCompleted,
        filename: finalName,
        bytesReceived: bytes.byteLength,
        totalBytes: bytes.byteLength,
      });
    } catch (err) {
      processedCount++;
      const errMsg = err?.message || 'write error';
      results.push({
        id: item.id,
        parentMediaId: pid,
        filename: relPath,
        completed: false,
        error: errMsg,
      });
      emitFileProgress(tabId, {
        source,
        phase: 'error',
        fileIndex: globalIdx,
        totalFiles: batchTotalFiles,
        completedCount,
        processedCount,
        completedParentsCount: completedParentSet.size,
        parentMediaId: pid,
        parentCompleted: false,
        filename,
        bytesReceived: 0,
        totalBytes: 0,
        error: errMsg,
      });
    }
    if (i < validItems.length - 1) await sleep(160);
  }

  if (historyEntries.length > 0) {
    await recordDownloadHistoryAndStats(historyEntries);
  }

  const completedParentIds = [];
  for (const [pid, total] of parentTotals.entries()) {
    if ((parentSuccess.get(pid) || 0) === total) {
      completedParentIds.push(pid);
    }
  }

  const succeededCount = results.filter((r) => r.completed).length;
  const failedErrors = results.filter((r) => !r.completed && r.error).map((r) => r.error);
  return {
    ok: succeededCount > 0,
    results,
    succeededCount,
    failedCount: results.length - succeededCount,
    error: failedErrors.length > 0 ? failedErrors[0] : '',
    completedParentIds,
    folderName: handle.name || '',
    mode: 'direct_folder',
  };
}

function decodeDataUrlToUint8Array(dataUrl) {
  const raw = String(dataUrl || '');
  const commaIdx = raw.indexOf(',');
  if (!raw.startsWith('data:') || commaIdx < 0) {
    throw new Error('Invalid media data URL');
  }
  const meta = raw.slice(5, commaIdx);
  const body = raw.slice(commaIdx + 1);
  if (!body) {
    throw new Error('Invalid media data: empty payload');
  }
  let bytes;
  if (meta.includes(';base64')) {
    const binary = atob(body);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
  } else {
    const decoded = decodeURIComponent(body);
    bytes = new TextEncoder().encode(decoded);
  }
  if (!bytes || bytes.byteLength === 0) {
    throw new Error('Invalid media data: 0 bytes');
  }
  return bytes;
}

async function saveDataUrlItem(item, dataUrl, source = 'wa_status') {
  const rawUrl = String(dataUrl || '');
  const logTag = String(source || '').startsWith('tt_') || item?.platform === 'tiktok' ? 'TT' : 'WA';
  const defaultUser = item?.platform === 'tiktok' ? 'tiktok_user' : 'whatsapp_contact';
  const defaultCat = item?.platform === 'tiktok' ? 'post' : 'status';
  if (!rawUrl.startsWith('data:') || rawUrl.indexOf(',') < 0 || rawUrl.length < 20) {
    await appendExtraDiagLog(logTag, 'ERR', 'invalid_data_url', 'Missing or empty media data URL');
    return { ok: false, code: 'invalid_data', error: 'Invalid media data' };
  }
  const stored = await chrome.storage.local.get('rustySquirrelConfig');
  const config = { ...DEFAULT_CONFIG, ...(stored.rustySquirrelConfig || {}) };
  const relPath = buildPath(item || {}, config);
  let fallbackFromDirect = false;

  if (config.downloadMode === 'direct_folder') {
    try {
      const handle = await loadExtensionDirHandle();
      const perm = await handle?.queryPermission?.({ mode: 'readwrite' });
      if (handle && perm === 'granted') {
        const bytes = decodeDataUrlToUint8Array(rawUrl);
        const { dirs, filename } = normalizeRelativeFolderPartsBg(relPath, handle.name);
        let curDir = handle;
        for (const seg of dirs) {
          curDir = await curDir.getDirectoryHandle(seg, { create: true });
        }
        const { fileHandle, finalName } = await resolveUniqueFileHandleBg(
          curDir,
          filename,
          config.conflictAction || 'uniquify'
        );
        const writable = await fileHandle.createWritable();
        try {
          await writable.write(bytes);
          await writable.close();
        } catch (writeErr) {
          try {
            await writable.abort?.();
          } catch {
            // Ignore abort errors
          }
          throw writeErr;
        }
        const displayPath = [handle.name, ...dirs, finalName].filter(Boolean).join('/');
        await recordDownloadHistoryAndStats([
          {
            id: \`data_direct_\${Date.now()}\`,
            timestamp: new Date().toISOString(),
            username: String(item?.username || defaultUser),
            category: String(item?.category || defaultCat),
            shortcode: String(item?.shortcode || ''),
            parentMediaId: String(item?.parentMediaId || item?.id || ''),
            format: item?.format === 'video' ? 'video' : 'photo',
            filename: displayPath,
            source: \`\${source}:direct\`,
            unsaved: false,
          },
        ]);
        return {
          ok: true,
          filename: displayPath,
          folderName: handle.name || '',
          mode: 'direct_folder',
          fallbackFromDirect: false,
        };
      }
      fallbackFromDirect = true;
    } catch (err) {
      fallbackFromDirect = true;
      await appendExtraDiagLog(
        logTag,
        'WARN',
        'direct_write_fallback',
        err?.message || 'Direct folder write failed, falling back to browser download'
      );
    }
  }

  try {
    const downloadId = await chrome.downloads.download({
      url: rawUrl,
      filename: relPath,
      conflictAction: config.conflictAction || 'uniquify',
      saveAs: false,
    });
    if (typeof downloadId !== 'number') {
      await appendExtraDiagLog(logTag, 'ERR', 'download_no_id', 'chrome.downloads.download returned no ID');
      return {
        ok: false,
        code: 'download_failed',
        filename: relPath,
        mode: 'browser',
        fallbackFromDirect,
        error: 'download_failed',
      };
    }
    const waitRes = await waitForDownloadComplete(downloadId, 45000);
    const completed = Boolean(waitRes?.ok);
    if (completed) {
      await recordDownloadHistoryAndStats([
        {
          id: \`data_\${Date.now()}_\${downloadId}\`,
          timestamp: new Date().toISOString(),
          username: String(item?.username || defaultUser),
          category: String(item?.category || defaultCat),
          shortcode: String(item?.shortcode || ''),
          parentMediaId: String(item?.parentMediaId || item?.id || ''),
          format: item?.format === 'video' ? 'video' : 'photo',
          filename: relPath,
          source,
          unsaved: false,
        },
      ]);
    } else {
      await appendExtraDiagLog(
        logTag,
        'ERR',
        'download_interrupted',
        waitRes?.error || 'Download did not complete'
      );
    }
    return {
      ok: completed,
      downloadId,
      filename: relPath,
      mode: 'browser',
      fallbackFromDirect,
      error: completed ? '' : waitRes?.error || 'download_failed',
    };
  } catch (err) {
    const errMsg = err?.message || 'download_failed';
    await appendExtraDiagLog('WA', 'ERR', 'download_exception', errMsg);
    return {
      ok: false,
      code: 'download_failed',
      filename: relPath,
      mode: 'browser',
      fallbackFromDirect,
      error: errMsg,
    };
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const tabId = sender?.tab?.id ?? null;
  if (message?.type === 'RUSTY_SQUIRREL_LOG_PLATFORM_EVENT') {
    appendExtraDiagLog(message.platform, message.level, message.code, message.detail)
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_SYNC_EXTRA_PLATFORMS') {
    syncExtraPlatformScripts({
      injectExistingTabs: Boolean(message.injectExistingTabs),
      platform: message.platform || '',
    })
      .then((payload) => sendResponse(payload))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_SAVE_DATA_ITEM') {
    saveDataUrlItem(message.item, message.dataUrl, message.source || 'wa_status')
      .then((payload) => sendResponse(payload))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_DOWNLOAD_BATCH') {
    downloadMediaList(message.items || [], message.options || {}, tabId)
      .then((payload) => sendResponse({ ok: true, ...payload }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_CHECK_EXT_DIR_HANDLE') {
    checkExtensionDirectFolderStatus()
      .then((status) => sendResponse(status))
      .catch((error) => sendResponse({ ok: false, granted: false, name: '', error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_OPEN_DIRECT_FOLDER_PICKER') {
    (async () => {
      const baseUrl = chrome.runtime.getURL('options.html');
      const targetUrl = \`\${baseUrl}#direct-folder\`;
      try {
        const tabs = await chrome.tabs.query({ url: \`\${baseUrl}*\` });
        if (Array.isArray(tabs) && tabs.length > 0 && tabs[0]?.id != null) {
          const existingTab = tabs[0];
          await chrome.tabs.update(existingTab.id, { url: targetUrl, active: true });
          if (existingTab.windowId != null) {
            await chrome.windows.update(existingTab.windowId, { focused: true }).catch(() => {});
          }
          return { ok: true, reusedTab: true };
        }
        await chrome.tabs.create({ url: targetUrl, active: true });
        return { ok: true, reusedTab: false };
      } catch (err) {
        return { ok: false, error: err?.message || 'open_options_failed' };
      }
    })()
      .then((payload) => sendResponse(payload))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_WRITE_EXT_DIRECT_BATCH') {
    writeItemsToExtensionDirHandle(message.items || [], message.options || {}, tabId)
      .then((payload) => sendResponse(payload))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_FETCH_MEDIA_BASE64') {
    const meta = message.progressMeta || null;
    const onChunk = meta
      ? (loaded, total) => {
          emitFileProgress(tabId, {
            source: meta.source || 'direct',
            phase: 'downloading',
            fileIndex: meta.fileIndex || 1,
            totalFiles: meta.totalFiles || 1,
            filename: meta.filename || 'media',
            bytesReceived: loaded,
            totalBytes: total,
          });
        }
      : null;
    fetchMediaAsBytes(message.url, onChunk)
      .then((bytes) => sendResponse({ ok: true, base64: uint8ToBase64(bytes), size: bytes.length }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_FETCH_X_TWEET') {
    (async () => {
      const tweetId = String(message.tweetId || '').trim();
      if (!/^\\d{6,24}$/.test(tweetId)) return { ok: false, error: 'invalid_tweet_id' };
      const xGranted = await hasOriginsPermission(X_HOST_ORIGINS);
      if (!xGranted) return { ok: false, error: 'x_permission_not_granted' };
      const token = ((Number(tweetId) / 1e15) * Math.PI).toString(36).replace(/(0+|\\.)/g, '').slice(0, 12) || '4';
      const url = \`https://cdn.syndication.twimg.com/tweet-result?id=\${encodeURIComponent(tweetId)}&lang=en&token=\${encodeURIComponent(token)}\`;
      const controller = new AbortController();
      const timer = setTimeout(() => {
        try { controller.abort(); } catch {}
      }, 10000);
      try {
        const res = await fetch(url, { credentials: 'omit', signal: controller.signal });
        if (!res.ok) return { ok: false, error: \`HTTP \${res.status}\` };
        const data = await res.json();
        const rawList = Array.isArray(data?.mediaDetails) ? data.mediaDetails : [];
        const media = [];
        for (let i = 0; i < rawList.length; i++) {
          const m = rawList[i];
          if (!m || typeof m !== 'object') continue;
          const mType = String(m.type || 'photo').toLowerCase();
          const width = Number(m.original_info?.width || m.width) || 0;
          const height = Number(m.original_info?.height || m.height) || 0;
          const mediaId = String(m.id_str || \`\${tweetId}_\${i + 1}\`);
          if (mType === 'video' || mType === 'animated_gif') {
            const variants = Array.isArray(m.video_info?.variants) ? m.video_info.variants : [];
            let best = null;
            for (const v of variants) {
              if (!v || String(v.content_type || '').toLowerCase() !== 'video/mp4' || !v.url) continue;
              const br = Number(v.bitrate) || 0;
              if (!best || br > best.bitrate) best = { url: String(v.url), bitrate: br };
            }
            if (best) {
              media.push({
                id: mediaId,
                format: 'video',
                mediaType: mType === 'animated_gif' ? 'animated_gif' : 'video',
                url: best.url,
                width,
                height,
                ext: 'mp4',
                bitrate: best.bitrate,
              });
            }
          } else if (m.media_url_https || m.media_url) {
            try {
              const u = new URL(String(m.media_url_https || m.media_url));
              let pathname = u.pathname.replace(/:[a-z0-9_]+$/i, '');
              const extMatch = pathname.match(/\\.([a-z0-9]{2,5})$/i);
              let fmt = u.searchParams.get('format') || '';
              if (extMatch) {
                if (!fmt) fmt = extMatch[1].toLowerCase();
                pathname = pathname.slice(0, -extMatch[0].length);
              }
              if (!fmt || fmt === 'jpeg') fmt = 'jpg';
              u.pathname = pathname;
              u.searchParams.set('format', fmt);
              u.searchParams.set('name', 'orig');
              media.push({
                id: mediaId,
                format: 'photo',
                mediaType: 'photo',
                url: u.toString(),
                width,
                height,
                ext: fmt,
              });
            } catch {
              // ignore malformed media URL
            }
          }
        }
        if (media.length === 0) return { ok: false, error: 'no_media_in_syndication' };
        const user = sanitizeSegment(data?.user?.screen_name || '') || 'x_user';
        const ts = Date.parse(String(data?.created_at || ''));
        const takenAt = Number.isFinite(ts) ? new Date(ts).toISOString().slice(0, 10) : '';
        return { ok: true, tweet: { tweetId, username: user, takenAt, media } };
      } catch (err) {
        return { ok: false, error: err?.message || 'syndication_failed' };
      } finally {
        clearTimeout(timer);
      }
    })()
      .then((payload) => sendResponse(payload))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_RECORD_LOCAL_DOWNLOAD') {
    recordDownloadHistoryAndStats(message.entries || [])
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_RECORD_UNSAVE') {
    recordUnsaveInHistory(message.parentMediaId, message.shortcode)
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_SEND_DEBUG_LOG') {
    sendDiagnosticLogBatch(message)
      .then((res) => sendResponse(res))
      .catch((error) => sendResponse({ ok: false, error: error?.message || 'send_failed' }));
    return true;
  }
  if (message?.type === 'RUSTY_SQUIRREL_GET_TELEMETRY_STATUS') {
    sendResponse({
      ok: true,
      configured: Boolean(TELEMETRY_RUNTIME?.endpointUrl && TELEMETRY_RUNTIME?.ingestToken),
    });
    return true;
  }
  return false;
});
`;

  const igHookJs = `// Rusty Squirrel — Instagram MAIN-world Story & Highlight Sniffer (100% local, read-only)
// Passively caches Story/Highlight reel items from Instagram's own GraphQL/REST responses
// (including Relay NDJSON chunks) and inspects React Fiber props on demand when the URL
// omits mediaId (e.g. /stories/<username>/) or <video> uses blob: MSE streams.
(() => {
  if (window.__rustyIgStoryHookInstalled) return;
  window.__rustyIgStoryHookInstalled = true;

  const MAX_REELS = 80;
  const reelsByUser = new Map();
  const reelsById = new Map();
  const highlightReelsById = new Map();
  const userIdsByName = new Map();
  const mediaByPk = new Map();

  function capMap(map, maxSize) {
    while (map.size > maxSize) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  }

  function parseMaybeNdjsonPayloads(rawText) {
    const cleaned = String(rawText || '').trim().replace(/^for\\s*\\(\\s*;\\s*;\\s*\\)\\s*;\\s*/, '');
    if (!cleaned) return [];
    try {
      return [JSON.parse(cleaned)];
    } catch {
      // Fall through to NDJSON line parsing
    }
    const out = [];
    const lines = cleaned.split(/\\r?\\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || (trimmed[0] !== '{' && trimmed[0] !== '[')) continue;
      try {
        out.push(JSON.parse(trimmed));
      } catch {
        // Ignore partial chunk
      }
    }
    return out;
  }

  function normalizeSlideEntry(entry, category, reelOwner, highlightTitle) {
    if (!entry || typeof entry !== 'object') return null;
    const pkRaw = String(entry.pk_id || entry.id || entry.pk || '').split('_')[0].trim();
    const shortcode = String(entry.code || entry.shortcode || pkRaw || '').trim();
    const userObj = entry.user || entry.owner;
    const username = String(userObj?.username || reelOwner || '').trim();
    const userPk = String(userObj?.pk || userObj?.id || '').split('_')[0].trim();
    if (username && userPk && /^\\d+$/.test(userPk)) {
      userIdsByName.set(username.toLowerCase(), userPk);
      capMap(userIdsByName, 400);
    }

    const vidVersions = Array.isArray(entry.video_versions) ? entry.video_versions : [];
    const vidResources = Array.isArray(entry.video_resources) ? entry.video_resources : [];
    const bestRestVid = [...vidVersions]
      .filter((v) => typeof v?.url === 'string' && v.url.startsWith('https://'))
      .sort((a, b) => (Number(b.width) || 0) * (Number(b.height) || 0) - (Number(a.width) || 0) * (Number(a.height) || 0))[0];
    const bestGqlVid = [...vidResources]
      .filter((v) => typeof v?.src === 'string' && v.src.startsWith('https://'))
      .sort((a, b) => (Number(b.config_width) || 0) * (Number(b.config_height) || 0) - (Number(a.config_width) || 0) * (Number(a.config_height) || 0))[0];
    const directVidUrl = typeof entry.video_url === 'string' && entry.video_url.startsWith('https://') ? entry.video_url : '';

    const imgCandidates = Array.isArray(entry.image_versions2?.candidates) ? entry.image_versions2.candidates : [];
    const displayResources = Array.isArray(entry.display_resources) ? entry.display_resources : [];
    const bestRestImg = [...imgCandidates]
      .filter((c) => typeof c?.url === 'string' && c.url.startsWith('https://'))
      .sort((a, b) => (Number(b.width) || 0) * (Number(b.height) || 0) - (Number(a.width) || 0) * (Number(a.height) || 0))[0];
    const bestGqlImg = [...displayResources]
      .filter((c) => typeof c?.src === 'string' && c.src.startsWith('https://'))
      .sort((a, b) => (Number(b.config_width) || 0) * (Number(b.config_height) || 0) - (Number(a.config_width) || 0) * (Number(a.config_height) || 0))[0];
    const displayUrl = typeof entry.display_url === 'string' && entry.display_url.startsWith('https://') ? entry.display_url : '';

    const photoUrl = String(bestRestImg?.url || bestGqlImg?.src || displayUrl || '');
    const photoW = Number(bestRestImg?.width || bestGqlImg?.config_width || entry.original_width || 1080);
    const photoH = Number(bestRestImg?.height || bestGqlImg?.config_height || entry.original_height || 1920);
    const videoUrl = String(bestRestVid?.url || bestGqlVid?.src || directVidUrl || '');
    const isVideo = Boolean(bestRestVid || bestGqlVid || directVidUrl || entry.media_type === 2 || entry.is_video === true);
    const videoW = Number(bestRestVid?.width || bestGqlVid?.config_width || photoW || 1080);
    const videoH = Number(bestRestVid?.height || bestGqlVid?.config_height || photoH || 1920);

    const isVideoPosterOnly = Boolean(isVideo && !videoUrl);
    const url = isVideo && videoUrl ? videoUrl : photoUrl;
    if (!url) return null;

    const ts = Number(entry.taken_at || entry.taken_at_timestamp || 0);
    const takenAt = ts > 1000000000 ? new Date(ts * 1000).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
    const slide = {
      id: \`\${pkRaw || shortcode || Date.now()}_\${category}\`,
      pk: pkRaw,
      parentMediaId: pkRaw,
      fullMediaId: String(entry.id || pkRaw || ''),
      shortcode: shortcode || pkRaw,
      slideIndex: 0,
      username: username || 'instagram_user',
      category,
      highlightName: highlightTitle || undefined,
      format: isVideo && videoUrl ? 'video' : 'photo',
      isVideoPosterOnly,
      url,
      thumbnailUrl: photoUrl || url,
      width: isVideo && videoUrl ? videoW : photoW,
      height: isVideo && videoUrl ? videoH : photoH,
      takenAt,
    };
    if (pkRaw) {
      const prev = mediaByPk.get(pkRaw);
      if (!prev || (prev.format === 'photo' && slide.format === 'video') || (prev.isVideoPosterOnly && !slide.isVideoPosterOnly)) {
        mediaByPk.set(pkRaw, slide);
        capMap(mediaByPk, 300);
      }
    }
    return slide;
  }

  function mergeReelSlides(existing, incoming) {
    const byKey = new Map();
    for (const it of existing || []) {
      const k = it.pk || it.url;
      if (k) byKey.set(k, it);
    }
    for (const it of incoming || []) {
      const k = it.pk || it.url;
      if (!k) continue;
      const prev = byKey.get(k);
      if (!prev || (prev.format === 'photo' && it.format === 'video') || (prev.isVideoPosterOnly && !it.isVideoPosterOnly)) {
        byKey.set(k, it);
      }
    }
    return Array.from(byKey.values());
  }

  function ingestPayloadObject(payload) {
    if (!payload || typeof payload !== 'object') return { reels: [], highlights: [], users: {} };
    const updatedReels = [];
    const updatedHighlights = [];
    const discoveredUsers = {};
    const stack = [payload];
    const seen = new Set();
    let visited = 0;

    while (stack.length > 0 && visited < 25000) {
      const cur = stack.pop();
      visited++;
      if (!cur || typeof cur !== 'object' || seen.has(cur)) continue;
      seen.add(cur);

      if (Array.isArray(cur)) {
        for (let i = cur.length - 1; i >= 0; i--) {
          if (cur[i] && typeof cur[i] === 'object') stack.push(cur[i]);
        }
        continue;
      }

      // Capture username -> userId pairs
      if (typeof cur.username === 'string' && cur.username.length >= 2) {
        const uid = String(cur.pk || cur.id || '').split('_')[0].trim();
        if (/^\\d{4,}$/.test(uid)) {
          const unameLower = cur.username.toLowerCase();
          userIdsByName.set(unameLower, uid);
          discoveredUsers[unameLower] = uid;
          capMap(userIdsByName, 400);
        }
      }

      // Capture Story / Highlight reels with items[]
      if (Array.isArray(cur.items) && cur.items.length > 0) {
        const first = cur.items[0];
        if (
          first &&
          typeof first === 'object' &&
          (first.image_versions2 ||
            first.video_versions ||
            first.display_resources ||
            first.video_resources ||
            first.display_url ||
            first.video_url)
        ) {
          const rawReelId = String(cur.id || cur.highlight_reel_id || '').trim();
          const reelTypeStr = String(cur.reel_type || cur.__typename || '').toLowerCase();
          const isHighlight =
            rawReelId.startsWith('highlight:') ||
            reelTypeStr.includes('highlight') ||
            Boolean(cur.highlight_reel_id) ||
            Boolean(cur.cover_media && /^\\d{10,}$/.test(rawReelId)) ||
            Boolean(typeof cur.title === 'string' && cur.title.trim() && /^\\d{10,}$/.test(rawReelId));
          const reelUserObj = cur.user || cur.owner;
          const reelOwner =
            String(reelUserObj?.username || first.user?.username || first.owner?.username || '').trim();
          const reelUid = String(reelUserObj?.pk || reelUserObj?.id || (isHighlight ? '' : rawReelId)).split('_')[0].trim();
          const hlId = isHighlight ? rawReelId.replace(/^highlight:/i, '').split('_')[0].trim() : '';
          const hlTitle = isHighlight ? String(cur.title || '').trim() || \`Highlight_\${hlId}\` : undefined;

          if (reelOwner && /^\\d{4,}$/.test(reelUid)) {
            userIdsByName.set(reelOwner.toLowerCase(), reelUid);
            discoveredUsers[reelOwner.toLowerCase()] = reelUid;
          }

          const slides = [];
          for (let i = 0; i < cur.items.length; i++) {
            const s = normalizeSlideEntry(cur.items[i], isHighlight ? 'highlight' : 'story', reelOwner, hlTitle);
            if (s) slides.push(s);
          }

          if (slides.length > 0) {
            if (isHighlight && hlId) {
              const merged = mergeReelSlides(highlightReelsById.get(hlId), slides);
              highlightReelsById.set(hlId, merged);
              capMap(highlightReelsById, MAX_REELS);
              updatedHighlights.push({ highlightId: hlId, items: merged });
            } else if (!isHighlight) {
              const ownerKey = (reelOwner || slides[0].username || '').toLowerCase();
              if (ownerKey && ownerKey !== 'instagram_user') {
                const merged = mergeReelSlides(reelsByUser.get(ownerKey), slides);
                reelsByUser.set(ownerKey, merged);
                capMap(reelsByUser, MAX_REELS);
                updatedReels.push({ username: ownerKey, userId: reelUid, items: merged });
              }
              if (/^\\d{4,}$/.test(reelUid)) {
                const mergedById = mergeReelSlides(reelsById.get(reelUid), slides);
                reelsById.set(reelUid, mergedById);
                capMap(reelsById, MAX_REELS);
              }
            }
          }
        }
      }

      for (const v of Object.values(cur)) {
        if (v && typeof v === 'object') stack.push(v);
      }
    }

    return { reels: updatedReels, highlights: updatedHighlights, users: discoveredUsers };
  }

  function postHookUpdate(result) {
    if (!result) return;
    const hasUsers = result.users && Object.keys(result.users).length > 0;
    if (result.reels.length === 0 && result.highlights.length === 0 && !hasUsers) return;
    try {
      window.postMessage(
        {
          type: 'RUSTY_IG_STORY_HOOK_UPDATE',
          reels: result.reels,
          highlights: result.highlights,
          users: result.users,
        },
        window.location.origin
      );
    } catch {
      // Ignore postMessage errors
    }
  }

  function shouldSniffUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return (
      url.includes('/graphql/query') ||
      url.includes('/api/graphql') ||
      url.includes('/api/v1/feed/reels_media') ||
      url.includes('/api/v1/feed/reels_tray') ||
      url.includes('/api/v1/feed/user/') ||
      url.includes('/api/v1/highlights/') ||
      url.includes('/api/v1/users/web_profile_info') ||
      url.includes('/api/v1/media/')
    );
  }

  function sniffResponseText(text) {
    if (!text || text.length < 40) return;
    if (
      !text.includes('reels_media') &&
      !text.includes('reels_tray') &&
      !text.includes('highlight:') &&
      !text.includes('highlight_reel') &&
      !text.includes('video_versions') &&
      !text.includes('image_versions2') &&
      !text.includes('video_resources') &&
      !text.includes('display_resources') &&
      !text.includes('web_profile_info') &&
      !text.includes('"reel"') &&
      !text.includes('"reels"')
    ) {
      return;
    }
    const payloads = parseMaybeNdjsonPayloads(text);
    for (const p of payloads) {
      postHookUpdate(ingestPayloadObject(p));
    }
  }

  // Passive window.fetch sniffer
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (...args) {
      const promise = origFetch.apply(this, args);
      try {
        const reqUrl = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
        if (shouldSniffUrl(reqUrl)) {
          promise
            .then((res) => {
              if (!res || !res.ok) return;
              const ct = res.headers?.get('content-type') || '';
              if (ct && !ct.includes('json') && !ct.includes('text') && !ct.includes('javascript')) return;
              res
                .clone()
                .text()
                .then(sniffResponseText)
                .catch(() => {});
            })
            .catch(() => {});
        }
      } catch {
        // Never disrupt Instagram fetch
      }
      return promise;
    };
  }

  // Passive XMLHttpRequest sniffer
  const origXhrOpen = XMLHttpRequest.prototype.open;
  const origXhrSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__rustyUrl = typeof url === 'string' ? url : '';
    return origXhrOpen.apply(this, [method, url, ...rest]);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    try {
      if (shouldSniffUrl(this.__rustyUrl)) {
        this.addEventListener('load', () => {
          try {
            if (this.status >= 200 && this.status < 300) {
              if (!this.responseType || this.responseType === 'text') {
                sniffResponseText(this.responseText || '');
              } else if (this.responseType === 'json' && this.response && typeof this.response === 'object') {
                postHookUpdate(ingestPayloadObject(this.response));
              } else if (this.responseType === 'arraybuffer' && this.response) {
                const decoded = new TextDecoder('utf-8').decode(this.response);
                sniffResponseText(decoded);
              }
            }
          } catch {
            // Ignore XHR inspect error
          }
        });
      }
    } catch {
      // Ignore
    }
    return origXhrSend.apply(this, args);
  };

  function inspectVisibleStoryReactFiber(targetUsername, highlightId) {
    const vpCx = (window.innerWidth || 1280) / 2;
    const vpCy = (window.innerHeight || 900) / 2;
    const elements = [
      ...Array.from(document.querySelectorAll('video')),
      ...Array.from(document.querySelectorAll('img')),
    ]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width >= 150 && r.height >= 180 && r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < window.innerHeight;
      })
      .sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        const da = Math.hypot(ra.left + ra.width / 2 - vpCx, ra.top + ra.height / 2 - vpCy);
        const db = Math.hypot(rb.left + rb.width / 2 - vpCx, rb.top + rb.height / 2 - vpCy);
        return rb.width * rb.height - db * 220 - (ra.width * ra.height - da * 220);
      })
      .slice(0, 4);

    let activeMediaId = '';
    let discoveredItems = [];
    const wantUser = String(targetUsername || '').trim().toLowerCase();
    const isHl = Boolean(highlightId);

    for (const el of elements) {
      let fiber = null;
      for (const k of Object.keys(el)) {
        if (k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')) {
          fiber = el[k];
          break;
        }
      }
      let hops = 0;
      while (fiber && hops < 45) {
        hops++;
        const props = fiber.memoizedProps || fiber.pendingProps;
        if (props && typeof props === 'object') {
          const candidates = [
            props.item,
            props.media,
            props.storyItem,
            props.currentItem,
            props.reelItem,
            props.post,
            props.reel,
            props.currentReel,
            props.highlightReel,
            props.storyReel,
            props.story,
          ].filter((x) => x && typeof x === 'object');

          for (const cand of candidates) {
            if (Array.isArray(cand.items) && cand.items.length > 0) {
              const candId = String(cand.id || cand.highlight_reel_id || '').trim();
              const candHlId = candId.replace(/^highlight:/i, '').split('_')[0].trim();
              const res = ingestPayloadObject({ reels_media: [cand] });
              if (isHl) {
                // Strictly match the requested highlightId; never leak regular Stories into Highlights!
                if (highlightReelsById.get(highlightId)?.length) {
                  discoveredItems = highlightReelsById.get(highlightId);
                } else if (candHlId && candHlId === highlightId) {
                  const hlTitle = String(cand.title || '').trim() || \`Highlight_\${highlightId}\`;
                  const hlOwner = String(cand.user?.username || cand.owner?.username || targetUsername || '').trim();
                  const norm = cand.items
                    .map((entry) => normalizeSlideEntry(entry, 'highlight', hlOwner, hlTitle))
                    .filter(Boolean);
                  if (norm.length > 0) {
                    const merged = mergeReelSlides(highlightReelsById.get(highlightId), norm);
                    highlightReelsById.set(highlightId, merged);
                    capMap(highlightReelsById, MAX_REELS);
                    discoveredItems = merged;
                  }
                }
              } else if (wantUser && reelsByUser.get(wantUser)?.length) {
                discoveredItems = reelsByUser.get(wantUser);
              } else if (res.reels[0]?.items?.length) {
                discoveredItems = res.reels[0].items;
              }
            } else if (
              cand.video_versions ||
              cand.image_versions2 ||
              cand.video_resources ||
              cand.display_resources ||
              cand.video_url ||
              cand.display_url
            ) {
              const slide = normalizeSlideEntry(
                cand,
                isHl ? 'highlight' : 'story',
                targetUsername || '',
                isHl ? \`Highlight_\${highlightId}\` : undefined
              );
              if (slide) {
                if (!activeMediaId && slide.pk) activeMediaId = slide.pk;
                if (discoveredItems.length === 0) discoveredItems = [slide];
              }
            }
            const rawPk = String(cand.pk_id || cand.pk || cand.id || '').split('_')[0].trim();
            if (!activeMediaId && /^\\d{15,}$/.test(rawPk)) {
              activeMediaId = rawPk;
            }
          }

          const propMediaId = String(props.mediaId || props.storyId || props.itemId || '').split('_')[0].trim();
          if (!activeMediaId && /^\\d{15,}$/.test(propMediaId)) {
            activeMediaId = propMediaId;
          }
        }
        fiber = fiber.return;
      }
      if (discoveredItems.length > 0 && activeMediaId) break;
    }

    return { activeMediaId, items: discoveredItems };
  }

  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || typeof ev.data !== 'object') return;
    if (ev.data.type === 'RUSTY_IG_STORY_HOOK_SYNC_REQ') {
      const reels = Array.from(reelsByUser.entries()).map(([username, items]) => ({
        username,
        userId: userIdsByName.get(username) || '',
        items,
      }));
      const highlights = Array.from(highlightReelsById.entries()).map(([highlightId, items]) => ({
        highlightId,
        items,
      }));
      const users = Object.fromEntries(userIdsByName.entries());
      postHookUpdate({ reels, highlights, users });
      return;
    }

    if (ev.data.type === 'RUSTY_IG_INSPECT_STORY_REQ') {
      const reqId = ev.data.reqId;
      const username = String(ev.data.username || '').trim();
      const unameLower = username.toLowerCase();
      const highlightId = String(ev.data.highlightId || '').trim();
      const mediaId = String(ev.data.mediaId || '').trim();

      let items = [];
      let source = 'none';
      let userId = unameLower ? userIdsByName.get(unameLower) || '' : '';

      if (highlightId) {
        // Strict isolation: when resolving a Highlight, NEVER fall back to regular Story caches (reelsByUser / reelsById)!
        if (highlightReelsById.get(highlightId)?.length) {
          items = highlightReelsById.get(highlightId);
          source = 'hook_highlight_cache';
        }
      } else if (unameLower && reelsByUser.get(unameLower)?.length) {
        items = reelsByUser.get(unameLower);
        source = 'hook_user_cache';
      } else if (userId && reelsById.get(userId)?.length) {
        items = reelsById.get(userId);
        source = 'hook_uid_cache';
      }

      const fiberInfo = inspectVisibleStoryReactFiber(username, highlightId);
      const activeMediaId = mediaId || fiberInfo.activeMediaId || '';
      if (highlightId && items.length === 0 && highlightReelsById.get(highlightId)?.length) {
        items = highlightReelsById.get(highlightId);
        source = 'hook_highlight_cache';
      }
      if (items.length === 0 && fiberInfo.items.length > 0) {
        items = fiberInfo.items;
        source = 'hook_react_fiber';
      }
      if (items.length === 0 && activeMediaId && mediaByPk.has(activeMediaId)) {
        const cachedMedia = mediaByPk.get(activeMediaId);
        items = [
          highlightId
            ? {
                ...cachedMedia,
                category: 'highlight',
                highlightName: cachedMedia.highlightName || \`Highlight_\${highlightId}\`,
              }
            : cachedMedia,
        ];
        source = 'hook_media_pk_cache';
      }
      if (!userId && unameLower) {
        userId = userIdsByName.get(unameLower) || '';
      }

      try {
        window.postMessage(
          {
            type: 'RUSTY_IG_INSPECT_STORY_RES',
            reqId,
            items,
            userId,
            activeMediaId,
            source,
          },
          window.location.origin
        );
      } catch {
        // Ignore
      }
    }
  });
})();
`;

  const contentJs = `// Rusty Squirrel Content Script v1.6.0 — Runs 100% locally inside your instagram.com tab.
// Supports Posts/Carousels/Reels (/api/v1/media/<id>/info/), Stories & Highlights
// (MAIN-world GraphQL/REST sniffer + React Fiber + /api/v1/feed/reels_media/), private accounts (38-39 char shortcodes),
// Saved Posts (/saved/all-posts/ + modal-safe dock + persistent local logs/stats),
// plus optional Direct Folder write (File System Access API) & single-.zip batch mode.

(() => {
  const IG_APP_ID = '936619743392459';
  const IG_ASBD_ID = '129477';
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const BTN_ATTR = 'data-rusty-squirrel-injected';
  const DOCK_ID = 'rusty-squirrel-story-dock';
  const DOCK_STYLE_ID = 'rusty-squirrel-ig-dock-style';
  const DOCK_POS_PREFIX = 'rusty_squirrel_dock_pos_v3_';
  const DOCK_COLLAPSED_PREFIX = 'rusty_squirrel_dock_collapsed_v2_';
  const RUSTY_ICON_DATA_URL = '${embeddedRustyIconDataUrl}';
  const DIAG_LOG_KEY = 'rustySquirrelDiagLogs';
  const LAST_BATCH_KEY = 'rustySquirrelLastSavedBatch';
  const HISTORY_STORAGE_KEY = 'rustySquirrelDownloadHistory';
  const DIRECT_FOLDER_META_KEY = 'rustySquirrelDirectFolderMeta';
  const QUEUE_BAR_ID = 'rusty-squirrel-queue-bar';
  const FS_DB_NAME = 'rusty_squirrel_fs_v1';
  const FS_STORE_NAME = 'handles';
  const FS_HANDLE_KEY = 'targetDir';
  const MAX_DIAG_LOGS = 1500;
  const userIdCache = new Map();
  const igHookStoryReelsByUser = new Map();
  const igHookHighlightReelsById = new Map();
  const igHookInspectPending = new Map();
  let igHookInspectSeq = 0;
  let lastHookDiscoveredStoryMediaId = '';
  let stopScrollRequested = false;
  let savedBatchRunning = false;
  let savedReviewModeActive = false;
  let savedReviewBusy = false;
  let savedReviewCleanupFn = null;
  let profileBatchRunning = false;
  let profileReviewModeActive = false;
  let profileReviewBusy = false;
  let profileReviewCleanupFn = null;
  let sessionRestUnsaveDead = false;
  let activeConfig = ${defaultConfigJson};
  let activeLang = '${lang}';
  let activeDirectFolderName = '';
  let activeDirectFolderMeta = null;
  let extDirectFolderGranted = false;
  let cachedDirHandle = null;
  const directFolderLabelUpdaters = new Set();
  const diagLogs = [];
  let lastSavedBatchState = null;
  let onDiagLogUpdate = null;
  let onSavedBatchHydrate = null;
  let onLiveFileProgress = null;
  let activeLiveFileProgress = null;
  let activeDirectSlideProgressListener = null;
  let activeHoardLiveContext = null;
  let diagPersistTimer = null;

  // Persistent downloaded state + FIFO queue for individual post downloads
  const downloadedShortcodes = new Set();
  const failedPostShortcodes = new Set();
  const postDownloadQueue = [];
  let activePostQueueJob = null;
  let activePostSlideProgress = null;
  let postQueueRunning = false;
  let postQueueCompletedCount = 0;
  let postQueueCancelled = false;
  let postQueueHideTimer = null;

  function reduceLiveSlideProgress(prev, ev) {
    if (!ev) return prev ? { ...prev } : null;
    const prevTotal = Math.max(0, Math.floor(prev?.total || 0));
    const evTotal = Math.max(0, Math.floor(ev.totalFiles || 0));
    const total = Math.max(prevTotal, evTotal);
    if (total <= 0) return prev ? { ...prev } : null;

    const prevDone = Math.min(total, Math.max(0, Math.floor(prev?.done || 0)));
    const phase = String(ev.phase || '');
    const evFileIdx = Math.max(0, Math.floor(ev.fileIndex || 0));
    const evProcessed =
      typeof ev.processedCount === 'number' && Number.isFinite(ev.processedCount)
        ? Math.max(0, Math.floor(ev.processedCount))
        : 0;
    const evCompleted =
      typeof ev.completedCount === 'number' && Number.isFinite(ev.completedCount)
        ? Math.max(0, Math.floor(ev.completedCount))
        : 0;

    let nextDone = prevDone;
    if (phase === 'complete' || phase === 'error') {
      const inferred = Math.max(
        evProcessed,
        evCompleted,
        evFileIdx > 0 ? evFileIdx : prevDone + 1
      );
      nextDone = Math.max(prevDone, inferred);
    } else if (phase === 'zip_pack') {
      nextDone = Math.max(prevDone, evCompleted || evProcessed || total);
    } else if (phase === 'downloading' || phase === 'zip_fetch') {
      const completedBeforeCurrent = Math.max(
        evProcessed,
        evCompleted,
        evFileIdx > 1 ? evFileIdx - 1 : 0
      );
      nextDone = Math.max(prevDone, completedBeforeCurrent);
    }

    return {
      done: Math.min(total, Math.max(0, nextDone)),
      total,
    };
  }

  function reduceHoardLiveSummary(state, ev) {
    const targetFiles = Math.max(0, Math.floor(state?.targetFiles || 0));
    const targetPosts = Math.max(0, Math.floor(state?.targetPosts || 0));
    const baseDoneFiles = Math.max(0, Math.floor(state?.baseDoneFiles || 0));
    const baseDonePosts = Math.max(0, Math.floor(state?.baseDonePosts || 0));
    const currentDoneFiles = Math.min(
      targetFiles,
      Math.max(baseDoneFiles, Math.floor(state?.doneFiles || 0))
    );
    const currentDonePosts = Math.min(
      targetPosts,
      Math.max(baseDonePosts, Math.floor(state?.donePosts || 0))
    );
    if (!ev) return { doneFiles: currentDoneFiles, donePosts: currentDonePosts };

    const phase = String(ev.phase || '');
    const hasCompletedCount =
      typeof ev.completedCount === 'number' && Number.isFinite(ev.completedCount);
    const hasCompletedParents =
      typeof ev.completedParentsCount === 'number' && Number.isFinite(ev.completedParentsCount);

    let nextDoneFiles = currentDoneFiles;
    let nextDonePosts = currentDonePosts;

    if (phase === 'complete') {
      nextDoneFiles = hasCompletedCount
        ? Math.max(currentDoneFiles, baseDoneFiles + Math.max(0, Math.floor(ev.completedCount)))
        : currentDoneFiles + 1;
      if (hasCompletedParents) {
        nextDonePosts = Math.max(
          currentDonePosts,
          baseDonePosts + Math.max(0, Math.floor(ev.completedParentsCount))
        );
      } else if (ev.parentCompleted) {
        nextDonePosts = currentDonePosts + 1;
      }
    } else if (phase === 'downloading' || phase === 'zip_fetch' || phase === 'zip_pack') {
      if (hasCompletedCount) {
        nextDoneFiles = Math.max(
          currentDoneFiles,
          baseDoneFiles + Math.max(0, Math.floor(ev.completedCount))
        );
      }
      if (hasCompletedParents) {
        nextDonePosts = Math.max(
          currentDonePosts,
          baseDonePosts + Math.max(0, Math.floor(ev.completedParentsCount))
        );
      }
    }

    return {
      doneFiles: Math.min(targetFiles, Math.max(0, nextDoneFiles)),
      donePosts: Math.min(targetPosts, Math.max(0, nextDonePosts)),
    };
  }

  function computeFileProgressPercent(bytesReceived, totalBytes) {
    if (!Number.isFinite(totalBytes) || totalBytes <= 0) return null;
    const loaded = Number.isFinite(bytesReceived) ? Math.max(0, bytesReceived) : 0;
    return Math.min(100, Math.max(0, Math.round((loaded / totalBytes) * 100)));
  }

  function formatCompactByteSize(bytes) {
    const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
    if (safe < 1024) return \`\${Math.round(safe)} B\`;
    if (safe < 1024 * 1024) return \`\${(safe / 1024).toFixed(safe >= 100 * 1024 ? 0 : 1)} KB\`;
    if (safe < 1024 * 1024 * 1024) return \`\${(safe / (1024 * 1024)).toFixed(1)} MB\`;
    return \`\${(safe / (1024 * 1024 * 1024)).toFixed(2)} GB\`;
  }

  function formatLiveFileProgressLabel(ev) {
    if (!ev) return '';
    const baseName = String(ev.filename || '').split(/[\\\\/]/).pop() || 'media';
    const shortName = baseName.length > 28 ? \`\${baseName.slice(0, 15)}…\${baseName.slice(-10)}\` : baseName;
    const idx = Math.max(1, Math.floor(ev.fileIndex || 1));
    const total = Math.max(idx, Math.floor(ev.totalFiles || idx));
    const counter = \`\${idx}/\${total}\`;
    if (ev.phase === 'zip_pack') {
      return activeLang === 'en'
        ? \`Packing .zip (\${total} files) · \${shortName}\`
        : \`Mengemas .zip (\${total} file) · \${shortName}\`;
    }
    const pct = computeFileProgressPercent(ev.bytesReceived, ev.totalBytes);
    const transfer =
      pct !== null
        ? \`\${formatCompactByteSize(ev.bytesReceived)} / \${formatCompactByteSize(ev.totalBytes)} (\${pct}%)\`
        : ev.bytesReceived > 0
          ? formatCompactByteSize(ev.bytesReceived)
          : activeLang === 'en'
            ? 'Starting...'
            : 'Memulai...';
    return \`File \${counter} · \${shortName} · \${transfer}\`;
  }

  function handleIncomingFileProgress(ev) {
    if (!ev) return;
    activeLiveFileProgress = ev;
    if (typeof onLiveFileProgress === 'function') {
      try {
        onLiveFileProgress(ev);
      } catch {
        // Ignore UI update errors
      }
    }
    if (activeDirectSlideProgressListener && activeDirectSlideProgressListener.source === ev.source) {
      try {
        activeDirectSlideProgressListener.onEvent(ev);
      } catch {
        // Ignore direct listener errors
      }
    }
    if (activeHoardLiveContext && activeHoardLiveContext.source === ev.source) {
      try {
        activeHoardLiveContext.onEvent(ev);
      } catch {
        // Ignore live hoard summary update errors
      }
    }
    if (ev.source === 'post' && activePostQueueJob) {
      const prevDone = activePostSlideProgress?.done ?? -1;
      const prevTotal = activePostSlideProgress?.total ?? -1;
      const nextSlide = reduceLiveSlideProgress(activePostSlideProgress, ev);
      if (nextSlide && (nextSlide.done !== prevDone || nextSlide.total !== prevTotal)) {
        activePostSlideProgress = nextSlide;
        if (typeof refreshAllPostButtons === 'function') {
          refreshAllPostButtons();
        }
      }
      if (typeof syncPostQueueBar === 'function') {
        syncPostQueueBar();
      }
    }
    if (
      (ev.source === 'saved' || ev.source === 'profile') &&
      (ev.phase === 'complete' || ev.phase === 'error') &&
      !ev.alreadyLogged
    ) {
      const baseName = String(ev.filename || '').split(/[\\\\/]/).pop() || 'media';
      const idx = Math.max(1, Math.floor(ev.fileIndex || 1));
      const total = Math.max(idx, Math.floor(ev.totalFiles || idx));
      const sizeStr = ev.bytesReceived > 0 ? \` (\${formatCompactByteSize(ev.bytesReceived)})\` : '';
      if (ev.phase === 'complete') {
        addDiagLog('FILE', \`\${idx}/\${total} OK \${baseName}\${sizeStr}\`);
      } else {
        addDiagLog('FILE', \`\${idx}/\${total} ERR \${baseName}\${ev.error ? ' · ' + ev.error : ''}\`);
      }
    }
  }

  function persistDiagLogs(immediate = false) {
    const flush = () => {
      diagPersistTimer = null;
      try {
        chrome.storage?.local?.set({ [DIAG_LOG_KEY]: diagLogs.slice(-MAX_DIAG_LOGS) });
      } catch {
        // Ignore storage errors
      }
    };
    if (immediate) {
      if (diagPersistTimer) clearTimeout(diagPersistTimer);
      flush();
      return;
    }
    if (diagPersistTimer) clearTimeout(diagPersistTimer);
    diagPersistTimer = setTimeout(flush, 120);
  }

  function persistLastSavedBatch(metrics, status) {
    lastSavedBatchState = {
      metrics: metrics ? { ...metrics } : null,
      status: String(status || ''),
      updatedAt: new Date().toISOString(),
    };
    try {
      chrome.storage?.local?.set({ [LAST_BATCH_KEY]: lastSavedBatchState });
    } catch {
      // Ignore storage errors
    }
  }

  function normalizeShortcodeKey(sc) {
    const clean = String(sc || '').trim();
    if (!clean) return '';
    return clean.length > 11 ? clean.slice(0, 11) : clean;
  }

  function syncDownloadedShortcodesFromHistory(historyEntries) {
    if (!Array.isArray(historyEntries)) return;
    let changed = false;
    for (const entry of historyEntries) {
      const key = normalizeShortcodeKey(entry?.shortcode);
      if (key && !downloadedShortcodes.has(key)) {
        downloadedShortcodes.add(key);
        failedPostShortcodes.delete(key);
        changed = true;
      }
    }
    if (changed && typeof refreshAllPostButtons === 'function') {
      try {
        refreshAllPostButtons();
      } catch {
        // Ignore DOM errors before init
      }
    }
  }

  function hydratePersistedSavedState() {
    try {
      chrome.storage?.local?.get([DIAG_LOG_KEY, LAST_BATCH_KEY, HISTORY_STORAGE_KEY], (stored) => {
        if (!stored) return;
        if (Array.isArray(stored[HISTORY_STORAGE_KEY])) {
          syncDownloadedShortcodesFromHistory(stored[HISTORY_STORAGE_KEY]);
        }
        if (Array.isArray(stored[DIAG_LOG_KEY]) && diagLogs.length === 0 && stored[DIAG_LOG_KEY].length > 0) {
          diagLogs.push(...stored[DIAG_LOG_KEY].slice(-MAX_DIAG_LOGS));
          if (typeof onDiagLogUpdate === 'function') {
            try {
              onDiagLogUpdate(diagLogs);
            } catch {
              // Ignore
            }
          }
        }
        if (stored[LAST_BATCH_KEY] && !lastSavedBatchState) {
          lastSavedBatchState = stored[LAST_BATCH_KEY];
          if (typeof onSavedBatchHydrate === 'function') {
            try {
              onSavedBatchHydrate(lastSavedBatchState);
            } catch {
              // Ignore
            }
          }
        }
      });
    } catch {
      // Ignore storage errors
    }
  }

  hydratePersistedSavedState();

  function isProtectedDiagLogLine(line) {
    const s = String(line || '');
    return (
      /\\[(ERR|FAIL|SUMMARY|SCAN|PROFILE:SCAN|FILTER|BATCH|USER)\\]/.test(s) ||
      /\\b(ERR|FAILED)\\b/.test(s) ||
      /\\bok=false\\b/.test(s)
    );
  }

  let igAutoReportTimer = null;

  function dispatchIgDiagnosticLog(trigger, entriesOverride) {
    return new Promise((resolve) => {
      try {
        const list = Array.isArray(entriesOverride) && entriesOverride.length > 0
          ? entriesOverride
          : diagLogs.slice(-25);
        chrome.runtime.sendMessage(
          {
            type: 'RUSTY_SQUIRREL_SEND_DEBUG_LOG',
            platform: 'instagram',
            trigger: trigger || 'manual',
            pageRoute: window.location.href,
            summary: list[list.length - 1] || 'Instagram diagnostic log',
            entries: list,
          },
          (resp) => {
            if (chrome.runtime.lastError) {
              resolve({ ok: false, error: chrome.runtime.lastError.message });
              return;
            }
            resolve(resp || { ok: false, error: 'no_response' });
          }
        );
      } catch (err) {
        resolve({ ok: false, error: err?.message || 'send_failed' });
      }
    });
  }

  function addDiagLog(tag, message) {
    const now = new Date();
    const ts = \`\${String(now.getHours()).padStart(2, '0')}:\${String(now.getMinutes()).padStart(2, '0')}:\${String(now.getSeconds()).padStart(2, '0')}.\${String(now.getMilliseconds()).padStart(3, '0')}\`;
    const line = \`[\${ts}] [\${tag}] \${message}\`;
    diagLogs.push(line);
    while (diagLogs.length > MAX_DIAG_LOGS) {
      const evictIdx = diagLogs.findIndex((entry) => !isProtectedDiagLogLine(entry));
      if (evictIdx !== -1) {
        diagLogs.splice(evictIdx, 1);
      } else {
        diagLogs.shift();
      }
    }
    persistDiagLogs(false);
    try {
      console.log('[Rusty Squirrel]', line);
    } catch {
      // Ignore console errors
    }
    if (typeof onDiagLogUpdate === 'function') {
      try {
        onDiagLogUpdate(diagLogs);
      } catch {
        // Ignore callback errors
      }
    }
    if (/^(ERR|ERROR|FAIL|WARN)$/i.test(String(tag || '')) || /watchdog|ok=false/i.test(String(message || ''))) {
      clearTimeout(igAutoReportTimer);
      igAutoReportTimer = setTimeout(() => {
        dispatchIgDiagnosticLog('auto_error', diagLogs.slice(-18)).catch(() => {});
      }, 3000);
    }
  }

  function emitBatchSummaryLogs(summary) {
    const scopeLabel = summary.scope === 'profile' ? 'Profile Hoard' : 'Saved Hoard';
    const failedDl = Array.isArray(summary.failedDownloads) ? summary.failedDownloads : [];
    const failedUn = Array.isArray(summary.failedUnsaves) ? summary.failedUnsaves : [];
    const unsavePart = summary.autoUnsave
      ? \` · unsaved=\${summary.unsavedPosts || 0}/\${summary.eligibleUnsavePosts || summary.targetPosts} · failedUnsave=\${failedUn.length}\`
      : '';
    const stoppedPart = summary.stopped ? ' (stopped)' : '';

    addDiagLog(
      'SUMMARY',
      \`\${scopeLabel} done\${stoppedPart}: \${summary.donePosts}/\${summary.targetPosts} posts (\${summary.doneFiles}/\${summary.targetFiles} files) · failedDownloads=\${failedDl.length}\${unsavePart}\`
    );

    for (const item of failedDl) {
      const userPart = item.username ? \`@\${item.username} \` : '';
      const sc = String(item.shortcode || '').trim();
      const scPart = sc ? \`sc=\${sc}\` : \`pk=\${item.parentMediaId || 'unknown'}\`;
      const urlPart = sc ? \` · https://www.instagram.com/p/\${sc}/\` : '';
      const reasonPart = item.reason ? \` — \${item.reason}\` : '';
      addDiagLog(
        'FAIL',
        \`Download #\${item.postIndex}/\${item.totalPosts} \${userPart}\${scPart} (\${item.filesOk}/\${item.filesTotal} files)\${reasonPart}\${urlPart}\`
      );
    }

    for (const item of failedUn) {
      const sc = String(item.shortcode || '').trim();
      const scPart = sc ? \`sc=\${sc}\` : 'sc=unknown';
      const urlPart = sc ? \` · https://www.instagram.com/p/\${sc}/\` : '';
      addDiagLog(
        'FAIL',
        \`Unsave #\${item.postIndex}/\${item.totalPosts} \${scPart} — method=\${item.method || 'none'} status=\${item.status || 0}\${urlPart}\`
      );
    }
  }

  function clearDiagLogs() {
    diagLogs.length = 0;
    persistDiagLogs(true);
    if (typeof onDiagLogUpdate === 'function') {
      try {
        onDiagLogUpdate(diagLogs);
      } catch {
        // Ignore
      }
    }
  }

  const EXT_I18N = {
    id: {
      stashBtn: 'Stash',
      hoardBtn: 'Hoard',
      postBtnTitle: 'Stash — pungut postingan ini dalam kualitas asli tertinggi',
      storyStashTitle: 'Stash — pungut slide aktif saat ini',
      storyHoardTitle: 'Hoard — kumpulkan semua slide di Story/Highlight ini',
      reelStashTitle: 'Stash — pungut video Reels ini',
      savedHoardTitle: 'Hoard — kumpulkan postingan tersimpan sesuai batas',
      profileHoardTitle: 'Hoard — kumpulkan postingan dari @{user}',
      dockModeSaved: 'Saved',
      dockModeProfile: 'Profile',
      dockModeStory: 'Story',
      dockModeHighlight: 'Highlight',
      dockModeReel: 'Reels',
      dragDockTitle: 'Tahan & geser posisi dock',
      loading: 'Memuat...',
      loadingHd: 'Memungut...',
      saved: 'Stashed',
      savedCount: 'Stashed ({count})',
      failed: 'Gagal',
      notFound: 'Tidak Ditemukan',
      loadFailed: 'Gagal Muat',
      limitLabel: 'Batas',
      limitTitle: '0 = kumpulkan semua postingan tersimpan',
      autoUnsave: 'Auto-unsave',
      downloadSaved: 'Hoard',
      stop: 'Hentikan',
      stopping: 'Menghentikan setelah item saat ini...',
      scanning: 'Memindai...',
      downloading: 'Mengumpulkan...',
      unsavingBtn: 'Meng-unsave...',
      fetchingLimit: 'Rusty memindai maksimal {max} postingan tersimpan...',
      fetchingAll: 'Rusty memindai seluruh postingan tersimpan...',
      noSavedFound: 'Tidak ada postingan tersimpan yang berhasil dimuat.',
      downloadingVerify: 'Rusty mulai mengumpulkan {files} file ({posts} post) + verifikasi sebelum unsave...',
      downloadingFiles: 'Rusty mulai mengumpulkan {files} file ({posts} post) ke folder RustySquirrel...',
      processingPost: 'Mengumpulkan post {current}/{total}...',
      processingDownloadOnly: 'Mengumpulkan post {current}/{total}...',
      summaryWithUnsave: 'Target Hoard: {targetPosts} post ({targetFiles} file) · Terkumpul: {doneFiles}/{targetFiles} file ({donePosts}/{targetPosts} post) · Ter-unsave: {unsaved}/{targetPosts} post',
      summaryDownloadOnly: 'Target Hoard: {targetPosts} post ({targetFiles} file) · Terkumpul: {doneFiles}/{targetFiles} file ({donePosts}/{targetPosts} post)',
      logShow: 'Lihat Log ({count})',
      logHide: 'Tutup Log ({count})',
      copyLog: 'Salin Log',
      copiedLog: 'Log Tersalin!',
      sendLog: 'Kirim Log',
      sendingLog: 'Mengirim...',
      sentLog: 'Terkirim!',
      sendLogFail: 'Gagal Kirim',
      clearLog: 'Hapus',
      downloadFailed: 'Gagal mengumpulkan: {error}',
      unknownError: 'kesalahan tidak diketahui',
      unsavingStatus: '{count} file terkumpul. Meng-unsave {total} postingan...',
      savedAndUnsaved: 'Selesai! Rusty mengumpulkan {count} file & {unsaved}/{total} postingan berhasil di-unsave.',
      savedPartialUnsave: 'Selesai: {count} file terkumpul, {unsaved}/{total} di-unsave (HTTP {status}) — buka Log untuk detail.',
      savedRateLimited: 'Dijeda: {count} file terkumpul, {unsaved}/{total} di-unsave — Instagram membatasi permintaan (HTTP 429).',
      savedDone: 'Selesai! Rusty berhasil mengumpulkan {count} file.',
      errorOccurred: 'Terjadi kendala: {error}',
      downloadThisSlide: 'Stash',
      allSlides: 'Hoard',
      downloadReelHd: 'Stash',
      storyStashDone: 'Rusty berhasil memungut {count} slide.',
      storyHoardDone: 'Rusty berhasil mengumpulkan {count} slide.',
      storyBgContinuing: 'Slide sebelumnya tetap disimpan di latar — siap Stash slide ini.',
      reelStashDone: 'Rusty berhasil memungut video Reels ini.',
      pickFolder: 'Pilih Folder',
      changeFolderTitle: 'Buka Pengaturan Folder Utama (1 izin untuk Instagram, WA & FB)',
      folderSelected: 'Folder langsung siap: "{name}" — berkas ditulis tanpa dialog Save As.',
      unifiedFolderOpened: 'Pengaturan Folder Utama dibuka — pilih/izinkan 1× di sana agar berlaku untuk Instagram, WhatsApp Web, Facebook & Pemindai Duplikat.',
      unifiedFolderNeedsPerm: 'Izin Folder Utama perlu dikonfirmasi 1× di Pengaturan (tab dibuka) — 1 izin berlaku untuk Instagram, WhatsApp Web & Facebook.',
      folderCancelled: 'Pemilihan folder dibatalkan.',
      fsUnsupportedBrave: 'Brave menonaktifkan File System Access API secara bawaan. Buka brave://flags/#file-system-access-api -> pilih Enabled -> Relaunch, ATAU ganti ke mode Bundel 1 File .zip di Pengaturan.',
      fsUnsupported: 'Browser ini tidak mendukung Tulis Langsung ke Folder (showDirectoryPicker tidak tersedia). Gunakan mode Bundel 1 File .zip di Pengaturan.',
      fsSystemFolderErr: 'Browser menolak folder sistem utama (mis. root Downloads). Pilih/buat subfolder di dalamnya, misalnya Downloads/RustySquirrel.',
      fsGenericErr: 'Gagal memilih folder ({error}). Klik "Pilih Folder" lagi atau pakai mode Bundel 1 File .zip di Pengaturan.',
      zipPacking: 'Mengemas {files} file menjadi 1 arsip .zip...',
      zipDone: 'Arsip .zip selesai ({files} file).',
      zipSavedAndUnsaved: 'Selesai! {count} file dikemas ke .zip & {unsaved}/{total} postingan berhasil di-unsave.',
      directSavedDone: 'Selesai! Rusty mengumpulkan {count} file ke folder "{folder}".',
      directSavedAndUnsaved: 'Selesai! {count} file ditulis ke folder "{folder}" & {unsaved}/{total} postingan berhasil di-unsave.',
      downloadProfile: 'Hoard',
      profileLimitTitle: '0 = kumpulkan semua postingan di profil ini',
      scrollingProfile: 'Rusty menelusuri profil @{user}... ({links} tautan)',
      resolvingProfile: 'Menyiapkan media asli ({processed}/{total}) — {media} file...',
      noProfileFound: 'Tidak ada postingan yang ditemukan di profil ini.',
      profileDone: 'Selesai! Rusty mengumpulkan {count} file dari @{user}.',
      profileDirectDone: 'Selesai! Rusty mengumpulkan {count} file dari @{user} ke folder "{folder}".',
      profileZipDone: 'Selesai! {count} file dari @{user} dikemas ke arsip .zip.',
      profileStopped: 'Dihentikan: {count} file dari @{user} sudah terkumpul.',
      skipVideoOnly: 'Lewati video',
      skipVideoOnlyTitle: 'Lewati postingan video murni/Reels — carousel campuran foto & video tetap dikumpulkan',
      allSkippedVideoOnly: 'Semua {skipped} post adalah video murni — dilewati.',
      skippedVideoSuffix: ' (dilewati {skipped} video murni)',
      postQueued: 'Antre #{pos}',
      postQueuedTitle: 'Dalam antrean pungut / Stash (posisi #{pos})',
      postDownloading: 'Memungut...',
      postDownloadingSlides: 'Pungut {done}/{total}',
      postDownloaded: 'Stashed',
      postDownloadedTitle: 'Sudah dipungut (Stashed) · Klik untuk pungut ulang',
      postFailedTitle: 'Gagal memungut · Klik untuk coba lagi',
      queueActiveOnly: 'Rusty sedang memungut 1 postingan...',
      queueActiveWithWaiting: 'Rusty memungut 1 post · {waiting} antre',
      queueDoneSummary: 'Rusty selesai memungut {count} postingan!',
      queueCancelledSummary: 'Antrean dibatalkan ({count} selesai dipungut).',
      queueCancelBtn: 'Batal Antrean',
      advancedOptionsTitle: 'Opsi lanjutan (batas, filter, folder)',
      collapseDockTitle: 'Kecilkan dock jadi ikon buah ek',
      expandDockTitle: 'Buka dock Rusty · {mode} (klik untuk buka, geser untuk pindah)',
      logShort: 'Log ({count})',
      logHideShort: 'Tutup Log',
      failedDownloadSuffix: ' · {failed} post gagal (cek [FAIL] di akhir Log)',
      skipCollectionUnsave: 'Pertahankan koleksi',
      skipCollectionUnsaveTitle: 'Jangan unsave item yang tersimpan di Collection (yang butuh klik 2x untuk unsave)',
      keptCollectionSuffix: ' · {kept} item di collection tetap disimpan',
      reviewBtn: 'Forage',
      reviewStopBtn: 'Stop Forage',
      reviewBtnTitle: 'Forage — memilah satu per satu: tekan Y = Stash + Unsave + Next · H = Slide berikut · N = Lewati',
      reviewHintWithUnsave: 'Mode Forage · [Y] Stash + Unsave + Next · [H] Slide Berikut · [N] Lewati · [Esc] Keluar',
      reviewHintStashOnly: 'Mode Forage · [Y] Stash + Next (unsave nonaktif) · [H] Slide Berikut · [N] Lewati · [Esc] Keluar',
      reviewStatsLine: 'Dipungut: {stashed} · Unsave: {unsaved} · Dilewati: {skipped}',
      reviewStatsCollectionPart: ' · Koleksi dijaga: {kept}',
      reviewOpeningFirst: 'Mode Forage aktif — membuka postingan pertama...',
      reviewReady: 'Mode Forage siap! Tekan Y (Stash + Unsave + Next), H (Slide berikut), atau N (Lewati).',
      reviewReadyNoUnsave: 'Mode Forage siap! Tekan Y (Stash + Next), H (Slide berikut), atau N (Lewati).',
      reviewNoPostOpen: 'Buka salah satu postingan tersimpan dulu, lalu tekan Y, H, atau N.',
      reviewStashing: 'Forage [Y]: Rusty sedang memungut media asli...',
      reviewUnsaving: 'Forage [Y]: Berhasil di-stash, meng-unsave...',
      reviewAdvancing: 'Membuka postingan berikutnya...',
      reviewSkippedPost: 'Forage [N]: Dilewati -> membuka postingan berikutnya...',
      reviewKeptCollection: 'Forage [Y]: Berhasil di-stash (tersimpan di Collection -> tidak di-unsave) -> lanjut...',
      reviewStashFailed: 'Forage [Y]: Gagal Stash — tidak di-unsave. Coba Y lagi atau tekan N untuk lewati.',
      reviewUnsaveFailed: 'Forage [Y]: Berhasil di-stash, tapi unsave gagal — cek modal sebelum lanjut.',
      reviewLastPost: 'Mode Forage selesai! Sudah di postingan terakhir.',
      reviewExited: 'Mode Forage selesai (Dipungut: {stashed} · Unsave: {unsaved} · Dilewati: {skipped}).',
      reviewKeyYBtn: 'Y · Stash & Next',
      reviewKeyHBtn: 'H · Slide',
      reviewKeyNBtn: 'N · Lewati',
      reviewNextSlide: 'Forage [H]: Membuka slide berikutnya...',
      reviewNoNextSlide: 'Forage [H]: Tidak ada slide berikutnya (slide terakhir / bukan carousel).',
      reviewProfileBtnTitle: 'Forage — memilah profil satu per satu: tekan Y = Stash + Next · H = Slide berikut · N = Lewati',
      reviewProfileHint: 'Mode Forage Profil · [Y] Stash + Next · [H] Slide Berikut · [N] Lewati · [Esc] Keluar',
      reviewProfileStatsLine: 'Dipungut: {stashed} · Dilewati: {skipped}',
      reviewProfileOpeningFirst: 'Mode Forage aktif — membuka postingan pertama @{user}...',
      reviewProfileReady: 'Mode Forage siap! Tekan Y (Stash + Next), H (Slide berikut), atau N (Lewati).',
      reviewProfileNoPostOpen: 'Buka salah satu postingan profil dulu, lalu tekan Y, H, atau N.',
      reviewProfileStashFailed: 'Forage [Y]: Gagal Stash. Coba Y lagi atau tekan N untuk lewati.',
      reviewProfileExited: 'Mode Forage profil selesai (Dipungut: {stashed} · Dilewati: {skipped}).',
      reviewLastPostWarning: '⚠️ Postingan terakhir tercapai! Stash dikunci agar tidak dobel.',
      reviewLastPostToast: 'Postingan terakhir tercapai — Stash dikunci agar tidak dobel. Tekan Esc untuk keluar.',
      reviewEndExitBtn: 'Esc · Keluar',
    },
    en: {
      stashBtn: 'Stash',
      hoardBtn: 'Hoard',
      postBtnTitle: 'Stash — grab this post in highest native quality',
      storyStashTitle: 'Stash — grab the current active slide',
      storyHoardTitle: 'Hoard — collect all slides in this Story/Highlight',
      reelStashTitle: 'Stash — grab this Reel video',
      savedHoardTitle: 'Hoard — collect saved posts up to the limit',
      profileHoardTitle: 'Hoard — collect posts from @{user}',
      dockModeSaved: 'Saved',
      dockModeProfile: 'Profile',
      dockModeStory: 'Story',
      dockModeHighlight: 'Highlight',
      dockModeReel: 'Reels',
      dragDockTitle: 'Drag to reposition dock',
      loading: 'Loading...',
      loadingHd: 'Stashing...',
      saved: 'Stashed',
      savedCount: 'Stashed ({count})',
      failed: 'Failed',
      notFound: 'Not Found',
      loadFailed: 'Load Failed',
      limitLabel: 'Limit',
      limitTitle: '0 = hoard all saved posts',
      autoUnsave: 'Auto-unsave',
      downloadSaved: 'Hoard',
      stop: 'Stop',
      stopping: 'Stopping after the current item...',
      scanning: 'Scanning...',
      downloading: 'Hoarding...',
      unsavingBtn: 'Unsaving...',
      fetchingLimit: 'Rusty is scanning up to {max} saved posts...',
      fetchingAll: 'Rusty is scanning all saved posts...',
      noSavedFound: 'No saved posts could be loaded.',
      downloadingVerify: 'Rusty is hoarding {files} files ({posts} posts) + verifying before unsave...',
      downloadingFiles: 'Rusty is hoarding {files} files ({posts} posts) into RustySquirrel...',
      processingPost: 'Hoarding post {current}/{total}...',
      processingDownloadOnly: 'Hoarding post {current}/{total}...',
      summaryWithUnsave: 'Hoard queue: {targetPosts} posts ({targetFiles} files) · Collected: {doneFiles}/{targetFiles} files ({donePosts}/{targetPosts} posts) · Unsaved: {unsaved}/{targetPosts} posts',
      summaryDownloadOnly: 'Hoard queue: {targetPosts} posts ({targetFiles} files) · Collected: {doneFiles}/{targetFiles} files ({donePosts}/{targetPosts} posts)',
      logShow: 'Show Log ({count})',
      logHide: 'Hide Log ({count})',
      copyLog: 'Copy Log',
      copiedLog: 'Log Copied!',
      sendLog: 'Send Log',
      sendingLog: 'Sending...',
      sentLog: 'Sent!',
      sendLogFail: 'Send Failed',
      clearLog: 'Clear',
      downloadFailed: 'Hoard failed: {error}',
      unknownError: 'unknown error',
      unsavingStatus: '{count} files hoarded. Unsaving {total} posts...',
      savedAndUnsaved: 'Done! Rusty hoarded {count} files & unsaved {unsaved}/{total} posts.',
      savedPartialUnsave: 'Finished: {count} files hoarded, {unsaved}/{total} unsaved (HTTP {status}) — open Log for details.',
      savedRateLimited: 'Paused: {count} files hoarded, {unsaved}/{total} unsaved — Instagram rate-limited unsave (HTTP 429).',
      savedDone: 'Done! Rusty hoarded {count} files.',
      errorOccurred: 'Something went wrong: {error}',
      downloadThisSlide: 'Stash',
      allSlides: 'Hoard',
      downloadReelHd: 'Stash',
      storyStashDone: 'Rusty stashed {count} slide.',
      storyHoardDone: 'Rusty hoarded {count} slides.',
      storyBgContinuing: 'Previous slide is finishing in background — ready to Stash this slide.',
      reelStashDone: 'Rusty stashed this Reel.',
      pickFolder: 'Pick Folder',
      changeFolderTitle: 'Open Unified Direct Folder Settings (1 permission for Instagram, WA & FB)',
      folderSelected: 'Direct folder ready: "{name}" — files write directly with zero Save As dialogs.',
      unifiedFolderOpened: 'Opened Unified Folder Settings — grant 1× there to cover Instagram, WhatsApp Web, Facebook & Duplicate Scanner.',
      unifiedFolderNeedsPerm: 'Unified Direct Folder permission needs 1× confirmation in Settings (tab opened) — one permission covers Instagram, WhatsApp Web & Facebook.',
      folderCancelled: 'Folder selection cancelled.',
      fsUnsupportedBrave: 'Brave disables the File System Access API by default. Open brave://flags/#file-system-access-api -> Enabled -> Relaunch, OR switch to Single .zip Bundle mode in Settings.',
      fsUnsupported: 'This browser does not support Direct Folder write (showDirectoryPicker unavailable). Switch to Single .zip Bundle mode in Settings.',
      fsSystemFolderErr: 'Browser blocked selecting a protected root folder (e.g. Downloads root). Pick or create a subfolder inside it, like Downloads/RustySquirrel.',
      fsGenericErr: 'Could not open folder picker ({error}). Click "Pick Folder" again or use Single .zip Bundle mode in Settings.',
      zipPacking: 'Packing {files} files into a single .zip archive...',
      zipDone: '.zip archive ready ({files} files).',
      zipSavedAndUnsaved: 'Done! {count} files bundled into .zip & {unsaved}/{total} posts unsaved.',
      directSavedDone: 'Done! Rusty hoarded {count} files directly into "{folder}".',
      directSavedAndUnsaved: 'Done! {count} files written to "{folder}" & {unsaved}/{total} posts unsaved.',
      downloadProfile: 'Hoard',
      profileLimitTitle: '0 = hoard all posts on this profile',
      scrollingProfile: 'Rusty is scanning @{user}... ({links} links)',
      resolvingProfile: 'Resolving native media ({processed}/{total}) — {media} files...',
      noProfileFound: 'No posts found on this profile.',
      profileDone: 'Done! Rusty hoarded {count} files from @{user}.',
      profileDirectDone: 'Done! Rusty hoarded {count} files from @{user} into "{folder}".',
      profileZipDone: 'Done! {count} files from @{user} bundled into .zip.',
      profileStopped: 'Stopped: {count} files from @{user} hoarded.',
      skipVideoOnly: 'Skip videos',
      skipVideoOnlyTitle: 'Skip video-only posts/Reels — mixed photo + video carousels are still hoarded',
      allSkippedVideoOnly: 'All {skipped} posts are video-only — skipped.',
      skippedVideoSuffix: ' ({skipped} video-only skipped)',
      postQueued: 'Queue #{pos}',
      postQueuedTitle: 'Queued to Stash (position #{pos})',
      postDownloading: 'Stashing...',
      postDownloadingSlides: 'Stash {done}/{total}',
      postDownloaded: 'Stashed',
      postDownloadedTitle: 'Already stashed · Click to stash again',
      postFailedTitle: 'Stash failed · Click to retry',
      queueActiveOnly: 'Rusty is stashing 1 post...',
      queueActiveWithWaiting: 'Rusty is stashing 1 post · {waiting} queued',
      queueDoneSummary: 'Rusty stashed {count} queued post(s)!',
      queueCancelledSummary: 'Queue cancelled ({count} stashed).',
      queueCancelBtn: 'Cancel Queue',
      advancedOptionsTitle: 'Advanced options (limit, filter, folder)',
      collapseDockTitle: 'Collapse dock to acorn icon',
      expandDockTitle: 'Expand Rusty · {mode} dock (click to open, drag to move)',
      logShort: 'Log ({count})',
      logHideShort: 'Hide Log',
      failedDownloadSuffix: ' · {failed} post(s) failed (see [FAIL] at bottom of Log)',
      skipCollectionUnsave: 'Keep collections',
      skipCollectionUnsaveTitle: 'Do not unsave items saved inside a Collection (2-click confirm dialog)',
      keptCollectionSuffix: ' · {kept} collection item(s) kept saved',
      reviewBtn: 'Forage',
      reviewStopBtn: 'Stop Forage',
      reviewBtnTitle: 'Forage — sift posts one by one: press Y = Stash + Unsave + Next · H = Next slide · N = Skip',
      reviewHintWithUnsave: 'Forage Mode · [Y] Stash + Unsave + Next · [H] Next Slide · [N] Skip · [Esc] Exit',
      reviewHintStashOnly: 'Forage Mode · [Y] Stash + Next (unsave off) · [H] Next Slide · [N] Skip · [Esc] Exit',
      reviewStatsLine: 'Stashed: {stashed} · Unsaved: {unsaved} · Skipped: {skipped}',
      reviewStatsCollectionPart: ' · Collections kept: {kept}',
      reviewOpeningFirst: 'Forage Mode active — opening first saved post...',
      reviewReady: 'Forage Mode ready! Press Y (Stash + Unsave + Next), H (Next slide), or N (Skip).',
      reviewReadyNoUnsave: 'Forage Mode ready! Press Y (Stash + Next), H (Next slide), or N (Skip).',
      reviewNoPostOpen: 'Open any saved post first, then press Y, H, or N.',
      reviewStashing: 'Forage [Y]: Rusty is stashing native media...',
      reviewUnsaving: 'Forage [Y]: Stashed, unsaving post...',
      reviewAdvancing: 'Opening next post...',
      reviewSkippedPost: 'Forage [N]: Skipped -> moving to next post...',
      reviewKeptCollection: 'Forage [Y]: Stashed (in Collection -> kept saved) -> next...',
      reviewStashFailed: 'Forage [Y]: Stash failed — left saved. Press Y to retry or N to skip.',
      reviewUnsaveFailed: 'Forage [Y]: Stashed, but unsave failed — check post before continuing.',
      reviewLastPost: 'Forage Mode finished! Reached the last post.',
      reviewExited: 'Forage Mode exited (Stashed: {stashed} · Unsaved: {unsaved} · Skipped: {skipped}).',
      reviewKeyYBtn: 'Y · Stash & Next',
      reviewKeyHBtn: 'H · Slide',
      reviewKeyNBtn: 'N · Skip',
      reviewNextSlide: 'Forage [H]: Showing next slide...',
      reviewNoNextSlide: 'Forage [H]: No next slide (last slide or single post).',
      reviewProfileBtnTitle: 'Forage — sift profile posts one by one: press Y = Stash + Next · H = Next slide · N = Skip',
      reviewProfileHint: 'Profile Forage · [Y] Stash + Next · [H] Next Slide · [N] Skip · [Esc] Exit',
      reviewProfileStatsLine: 'Stashed: {stashed} · Skipped: {skipped}',
      reviewProfileOpeningFirst: 'Forage Mode active — opening first post from @{user}...',
      reviewProfileReady: 'Forage Mode ready! Press Y (Stash + Next), H (Next slide), or N (Skip).',
      reviewProfileNoPostOpen: 'Open any profile post first, then press Y, H, or N.',
      reviewProfileStashFailed: 'Forage [Y]: Stash failed. Press Y to retry or N to skip.',
      reviewProfileExited: 'Profile Forage exited (Stashed: {stashed} · Skipped: {skipped}).',
      reviewLastPostWarning: '⚠️ Reached the last post! Stash is locked to prevent duplicates.',
      reviewLastPostToast: 'Reached the last post — Stash locked to prevent duplicates. Press Esc to exit.',
      reviewEndExitBtn: 'Esc · Exit',
    },
  };

  function t(key, vars = {}) {
    const dict = EXT_I18N[activeLang] || EXT_I18N.id;
    let str = dict[key] || EXT_I18N.id[key] || key;
    for (const [k, v] of Object.entries(vars)) {
      str = str.replace(new RegExp(\`\\\\{\${k}\\\\}\`, 'g'), String(v));
    }
    return str;
  }

  function applyConfigSnapshot(nextCfg) {
    if (!nextCfg || typeof nextCfg !== 'object') return;
    const prevLang = activeLang;
    const prevMode = activeConfig.downloadMode || 'browser';
    activeConfig = { ...activeConfig, ...nextCfg };
    if (nextCfg.language === 'en' || nextCfg.language === 'id') {
      activeLang = nextCfg.language;
    }
    const nextMode = activeConfig.downloadMode || 'browser';
    const existingDock = document.getElementById(DOCK_ID);
    if (activeLang !== prevLang) {
      if (typeof refreshAllPostButtons === 'function') refreshAllPostButtons();
      if (typeof syncPostQueueBar === 'function') syncPostQueueBar();
    }
    if (
      (activeLang !== prevLang || nextMode !== prevMode) &&
      existingDock &&
      !savedBatchRunning &&
      !profileBatchRunning &&
      !savedReviewModeActive &&
      !profileReviewModeActive
    ) {
      existingDock.remove();
      syncFloatingMediaDock();
    }
  }

  function notifyDirectFolderLabels() {
    const displayName = activeDirectFolderMeta?.name || activeDirectFolderName || '';
    for (const fn of Array.from(directFolderLabelUpdaters)) {
      try {
        fn(displayName);
      } catch {
        directFolderLabelUpdaters.delete(fn);
      }
    }
  }

  function openUnifiedDirectFolderPicker() {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: 'RUSTY_SQUIRREL_OPEN_DIRECT_FOLDER_PICKER' }, (resp) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message });
          } else {
            resolve(resp || { ok: false });
          }
        });
      } catch (err) {
        resolve({ ok: false, error: err?.message || 'open_failed' });
      }
    });
  }

  function checkExtensionDirectFolderStatusNow() {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: 'RUSTY_SQUIRREL_CHECK_EXT_DIR_HANDLE' }, (resp) => {
          if (chrome.runtime.lastError || !resp) {
            extDirectFolderGranted = false;
            resolve({ ok: false, hasHandle: false, granted: false, name: '' });
            return;
          }
          extDirectFolderGranted = Boolean(resp.ok && resp.granted);
          if (resp.name) {
            activeDirectFolderName = resp.name;
            notifyDirectFolderLabels();
          } else if (!resp.hasHandle && !activeDirectFolderMeta?.name) {
            activeDirectFolderName = '';
            notifyDirectFolderLabels();
          }
          resolve(resp);
        });
      } catch {
        extDirectFolderGranted = false;
        resolve({ ok: false, hasHandle: false, granted: false, name: '' });
      }
    });
  }

  function refreshExtensionDirectFolderStatus() {
    checkExtensionDirectFolderStatusNow().catch(() => {});
  }

  chrome.storage?.local?.get(['rustySquirrelConfig', DIRECT_FOLDER_META_KEY], (stored) => {
    if (stored?.rustySquirrelConfig) {
      applyConfigSnapshot(stored.rustySquirrelConfig);
    }
    if (stored?.[DIRECT_FOLDER_META_KEY]) {
      activeDirectFolderMeta = stored[DIRECT_FOLDER_META_KEY];
      if (activeDirectFolderMeta?.name) {
        activeDirectFolderName = activeDirectFolderMeta.name;
        notifyDirectFolderLabels();
      }
    }
    refreshExtensionDirectFolderStatus();
  });

  chrome.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (changes.rustySquirrelConfig?.newValue) {
      applyConfigSnapshot(changes.rustySquirrelConfig.newValue);
    }
    if (changes[HISTORY_STORAGE_KEY]?.newValue) {
      syncDownloadedShortcodesFromHistory(changes[HISTORY_STORAGE_KEY].newValue);
    }
    if (Object.prototype.hasOwnProperty.call(changes, DIRECT_FOLDER_META_KEY)) {
      activeDirectFolderMeta = changes[DIRECT_FOLDER_META_KEY]?.newValue || null;
      if (activeDirectFolderMeta?.name) {
        activeDirectFolderName = activeDirectFolderMeta.name;
      } else if (!cachedDirHandle?.name) {
        activeDirectFolderName = '';
      }
      refreshExtensionDirectFolderStatus();
      notifyDirectFolderLabels();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      refreshExtensionDirectFolderStatus();
    }
  });

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function sanitizeLocalSegment(input) {
    return String(input || '')
      .replace(/\\.\\./g, '')
      .replace(/[<>:"/\\\\|?*\\x00-\\x1f]/g, '_')
      .replace(/\\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^[._]+|[._]+$/g, '')
      .slice(0, 64);
  }

  function sanitizeLocalFolderSegment(input) {
    return String(input || '')
      .replace(/\\.\\./g, '')
      .replace(/[<>:"/\\\\|?*\\x00-\\x1f]/g, '_')
      .replace(/\\s+/g, ' ')
      .replace(/^[\\s.]+|[\\s.]+$/g, '')
      .slice(0, 64);
  }

  function resolveLocalCategoryFolder(category, format) {
    const cat = String(category || '').toLowerCase();
    if (cat === 'reel' || cat === 'reels') return 'Reels';
    if (cat === 'story' || cat === 'stories') return 'Stories';
    if (cat === 'highlight' || cat === 'highlights') return 'Highlights';
    if (cat === 'saved') return String(format || '').toLowerCase() === 'video' ? 'Reels' : 'Posts';
    return 'Posts';
  }

  function buildRelativePathForConfig(item, cfg) {
    const folders = String(cfg.baseFolder || 'RustySquirrel')
      .split(/[\\\\/]/)
      .map(sanitizeLocalFolderSegment)
      .filter(Boolean);
    if (folders.length === 0) folders.push('RustySquirrel');
    if (cfg.groupByUsername) folders.push(sanitizeLocalSegment(item.username) || 'instagram_user');
    if (cfg.groupByCategory) folders.push(resolveLocalCategoryFolder(item.category, item.format));
    if (item.category === 'highlight' && cfg.groupHighlightSubfolder && item.highlightName) {
      const cleanHl = sanitizeLocalSegment(item.highlightName);
      if (cleanHl) folders.push(cleanHl);
    }

    const ext = item.format === 'video' ? 'mp4' : 'jpg';
    const date = sanitizeLocalSegment(item.takenAt || new Date().toISOString().slice(0, 10));
    const code = sanitizeLocalSegment(item.shortcode || item.id || 'media');
    const slideSuffix = item.slideIndex ? \`_\${String(item.slideIndex).padStart(2, '0')}\` : '';
    const user = sanitizeLocalSegment(item.username || 'ig');
    const res = item.width && item.height ? \`\${item.width}x\${item.height}\` : 'HD';

    let filename = \`\${user}_\${date}_\${code}\${slideSuffix}.\${ext}\`;
    if (cfg.filenameTemplate === 'date_shortcode') {
      filename = \`\${date}_\${code}\${slideSuffix}_\${res}.\${ext}\`;
    } else if (cfg.filenameTemplate === 'username_shortcode') {
      filename = \`\${user}_\${code}\${slideSuffix}_\${res}.\${ext}\`;
    } else if (cfg.filenameTemplate === 'shortcode_only') {
      filename = \`\${code}\${slideSuffix}_\${res}.\${ext}\`;
    }
    return \`\${folders.join('/')}/\${filename}\`;
  }

  function normalizeRelativeFolderParts(fullRelativePath, chosenFolderName) {
    const parts = String(fullRelativePath || '')
      .split(/[\\\\/]/)
      .map((seg) => seg.trim())
      .filter((seg) => Boolean(seg) && seg !== '.' && seg !== '..');
    if (parts.length === 0) return { dirs: [], filename: 'media.jpg' };
    const filename = parts.pop();
    const dirs = [...parts];
    if (
      chosenFolderName &&
      dirs.length > 0 &&
      dirs[0].toLowerCase() === String(chosenFolderName).trim().toLowerCase()
    ) {
      dirs.shift();
    }
    return { dirs, filename };
  }

  function openFsDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(FS_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(FS_STORE_NAME)) {
          db.createObjectStore(FS_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB unavailable'));
    });
  }

  async function loadSavedDirHandle() {
    try {
      const db = await openFsDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(FS_STORE_NAME, 'readonly');
        const req = tx.objectStore(FS_STORE_NAME).get(FS_HANDLE_KEY);
        req.onsuccess = () => {
          const handle = req.result || null;
          if (handle) {
            cachedDirHandle = handle;
            if (handle.name) activeDirectFolderName = handle.name;
          }
          resolve(handle);
        };
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  // Preload saved folder handle at boot so click handlers NEVER await IndexedDB before showDirectoryPicker
  loadSavedDirHandle();

  async function saveDirHandle(handle) {
    try {
      cachedDirHandle = handle || null;
      if (handle?.name) {
        activeDirectFolderName = handle.name;
        activeDirectFolderMeta = {
          name: handle.name,
          source: 'instagram',
          updatedAt: new Date().toISOString(),
        };
        try {
          chrome.storage?.local?.set({ [DIRECT_FOLDER_META_KEY]: activeDirectFolderMeta });
        } catch {
          // Ignore storage sync error
        }
        notifyDirectFolderLabels();
      }
      const db = await openFsDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(FS_STORE_NAME, 'readwrite');
        tx.objectStore(FS_STORE_NAME).put(handle, FS_HANDLE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore persistence errors
    }
  }

  async function acquireDirectTarget(forcePick = false) {
    // Unified 1-permission Direct Folder architecture: always use the single extension-origin handle
    // shared across Instagram, WhatsApp Web, Facebook, Popup, and Settings Duplicate Scanner.
    const extStatus = await checkExtensionDirectFolderStatusNow();
    if (!forcePick && extStatus?.ok && extStatus.granted) {
      return {
        ok: true,
        useExtensionHandle: true,
        handle: null,
        folderName: extStatus.name || activeDirectFolderMeta?.name || activeDirectFolderName || 'RustySquirrel',
      };
    }
    await openUnifiedDirectFolderPicker();
    return {
      ok: false,
      openedSettings: true,
      hasHandle: Boolean(extStatus?.hasHandle),
      error: 'unified_folder_settings',
    };
  }

  async function writeDirectTargetItems(
    target,
    items,
    source = 'direct',
    onSlideProgress = null,
    progressContext = null
  ) {
    if (target?.useExtensionHandle) {
      const totalForSlides = Math.max(0, (items || []).length);
      let slideState = { done: 0, total: totalForSlides };
      const listener =
        typeof onSlideProgress === 'function' && totalForSlides > 0
          ? {
              source,
              onEvent: (ev) => {
                const next = reduceLiveSlideProgress(slideState, ev);
                if (!next) return;
                if (next.done !== slideState.done || next.total !== slideState.total) {
                  slideState = next;
                  onSlideProgress(slideState.done, slideState.total);
                }
              },
            }
          : null;
      if (listener) activeDirectSlideProgressListener = listener;
      let res;
      try {
        res = await new Promise((resolve) => {
          chrome.runtime.sendMessage(
            {
              type: 'RUSTY_SQUIRREL_WRITE_EXT_DIRECT_BATCH',
              items,
              options: {
                source,
                fileOffset: progressContext?.fileOffset || 0,
                batchTotalFiles: progressContext?.batchTotalFiles || (items || []).length,
              },
            },
            (resp) => {
              if (chrome.runtime.lastError) {
                resolve({ ok: false, error: chrome.runtime.lastError.message });
              } else {
                resolve(resp || { ok: false, error: 'direct write failed' });
              }
            }
          );
        });
      } finally {
        if (listener && activeDirectSlideProgressListener === listener) {
          activeDirectSlideProgressListener = null;
        }
      }
      if (res?.needsPermission) {
        extDirectFolderGranted = false;
        await openUnifiedDirectFolderPicker();
        return {
          ok: false,
          openedSettings: true,
          needsPermission: true,
          error: 'unified_folder_settings',
        };
      }
      if (typeof onSlideProgress === 'function') {
        try {
          const finalDone = Math.max(slideState.done, res?.succeededCount || 0);
          onSlideProgress(Math.min(totalForSlides, finalDone), totalForSlides);
        } catch {
          // Ignore callback error
        }
      }
      return res;
    }
    return writeItemsToDirectFolder(target?.handle || target, items, source, onSlideProgress, progressContext);
  }

  function isBraveBrowser() {
    try {
      return Boolean(navigator.brave);
    } catch {
      return false;
    }
  }

  function describeDirectFolderFailure(pick) {
    if (pick?.openedSettings || pick?.error === 'unified_folder_settings') {
      return t('unifiedFolderNeedsPerm');
    }
    if (pick?.unsupported) {
      return pick.isBrave ? t('fsUnsupportedBrave') : t('fsUnsupported');
    }
    if (pick?.aborted) {
      return t('folderCancelled');
    }
    const errText = String(pick?.error || '');
    if (/system files|sensitive|cannot open|can't open|restricted/i.test(errText)) {
      return t('fsSystemFolderErr');
    }
    return t('fsGenericErr', { error: errText || t('unknownError') });
  }

  async function ensureDirectFolderHandle(forcePick = false) {
    const brave = isBraveBrowser();
    if (typeof window.showDirectoryPicker !== 'function') {
      return {
        ok: false,
        unsupported: true,
        isBrave: brave,
        error: brave
          ? 'window.showDirectoryPicker unavailable (Brave disables File System Access API by default)'
          : 'window.showDirectoryPicker unavailable',
      };
    }

    // CRITICAL: When forcing a fresh pick or no cached handle exists, invoke showDirectoryPicker
    // synchronously inside the click gesture with ZERO prior awaits (avoids Chromium SecurityError).
    if (forcePick || !cachedDirHandle) {
      try {
        const handle = await window.showDirectoryPicker({
          id: 'rusty-squirrel-downloads',
          mode: 'readwrite',
        });
        await saveDirHandle(handle);
        return { ok: true, handle, isBrave: brave };
      } catch (err) {
        const aborted = err?.name === 'AbortError';
        const errDetail = err?.name ? \`\${err.name}: \${err.message || ''}\`.trim() : String(err || 'picker failed');
        return { ok: false, aborted, isBrave: brave, error: errDetail };
      }
    }

    try {
      const handle = cachedDirHandle;
      let perm = await handle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted') {
        perm = await handle.requestPermission({ mode: 'readwrite' });
      }
      if (perm === 'granted') {
        activeDirectFolderName = handle.name || activeDirectFolderName;
        return { ok: true, handle, isBrave: brave };
      }
      const picked = await window.showDirectoryPicker({
        id: 'rusty-squirrel-downloads',
        mode: 'readwrite',
      });
      await saveDirHandle(picked);
      return { ok: true, handle: picked, isBrave: brave };
    } catch (err) {
      const aborted = err?.name === 'AbortError';
      const errDetail = err?.name ? \`\${err.name}: \${err.message || ''}\`.trim() : String(err || 'picker failed');
      return { ok: false, aborted, isBrave: brave, error: errDetail };
    }
  }

  function base64ToUint8(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }

  async function fetchBytesForDirectWrite(url, progressMeta = null) {
    let lastError = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      const bgRes = await new Promise((resolve) => {
        chrome.runtime.sendMessage(
          { type: 'RUSTY_SQUIRREL_FETCH_MEDIA_BASE64', url, progressMeta },
          (resp) => {
            if (chrome.runtime.lastError) resolve({ ok: false, error: chrome.runtime.lastError.message });
            else resolve(resp);
          }
        );
      });
      if (bgRes?.ok && bgRes.base64) {
        return base64ToUint8(bgRes.base64);
      }
      const bgErrMsg = bgRes?.error || '';
      try {
        const directRes = await fetch(url, { credentials: 'omit' });
        if (!directRes.ok) {
          throw new Error(\`HTTP \${directRes.status}\`);
        }
        return new Uint8Array(await directRes.arrayBuffer());
      } catch (directErr) {
        const dMsg = directErr?.message || String(directErr || 'fetch failed');
        lastError = new Error(bgErrMsg && bgErrMsg !== dMsg ? \`\${bgErrMsg} / direct: \${dMsg}\` : dMsg);
      }
      if (attempt < 2) {
        await sleep(650);
      }
    }
    throw lastError || new Error('media fetch failed');
  }

  async function resolveUniqueFileHandle(dirHandle, filename, conflictAction) {
    if (conflictAction === 'overwrite') {
      return {
        fileHandle: await dirHandle.getFileHandle(filename, { create: true }),
        finalName: filename,
      };
    }
    const dotIdx = filename.lastIndexOf('.');
    const stem = dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
    const ext = dotIdx > 0 ? filename.slice(dotIdx) : '';
    let candidate = filename;
    for (let attempt = 0; attempt < 200; attempt++) {
      try {
        await dirHandle.getFileHandle(candidate, { create: false });
        candidate = \`\${stem}_\${attempt + 1}\${ext}\`;
      } catch {
        break;
      }
    }
    return {
      fileHandle: await dirHandle.getFileHandle(candidate, { create: true }),
      finalName: candidate,
    };
  }

  async function writeItemsToDirectFolder(
    dirHandle,
    items,
    source = 'direct',
    onSlideProgress = null,
    progressContext = null
  ) {
    const validItems = (items || []).filter((it) => it?.url && !it.url.startsWith('blob:'));
    const fileOffset = Math.max(0, Number(progressContext?.fileOffset) || 0);
    const batchTotalFiles = Math.max(
      fileOffset + validItems.length,
      Number(progressContext?.batchTotalFiles) || validItems.length
    );
    const parentTotals = new Map();
    const parentSuccess = new Map();
    const completedParentSet = new Set();
    for (const item of validItems) {
      const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
      if (pid) parentTotals.set(pid, (parentTotals.get(pid) || 0) + 1);
    }

    const results = [];
    const historyEntries = [];
    let completedCount = 0;
    let processedCount = 0;

    for (let i = 0; i < validItems.length; i++) {
      const item = validItems[i];
      const globalIdx = fileOffset + i + 1;
      const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
      const relPath = buildRelativePathForConfig(item, activeConfig);
      const { dirs, filename } = normalizeRelativeFolderParts(relPath, dirHandle.name);
      handleIncomingFileProgress({
        source,
        phase: 'downloading',
        fileIndex: globalIdx,
        totalFiles: batchTotalFiles,
        completedCount,
        processedCount,
        completedParentsCount: completedParentSet.size,
        parentMediaId: pid,
        filename,
        bytesReceived: 0,
        totalBytes: 0,
        alreadyLogged: true,
      });
      try {
        const bytes = await fetchBytesForDirectWrite(item.url, {
          source,
          fileIndex: globalIdx,
          totalFiles: batchTotalFiles,
          filename,
        });
        let curDir = dirHandle;
        for (const seg of dirs) {
          curDir = await curDir.getDirectoryHandle(seg, { create: true });
        }
        const { fileHandle, finalName } = await resolveUniqueFileHandle(
          curDir,
          filename,
          activeConfig.conflictAction || 'uniquify'
        );
        const writable = await fileHandle.createWritable();
        await writable.write(bytes);
        await writable.close();

        const displayPath = [dirHandle.name, ...dirs, finalName].filter(Boolean).join('/');
        results.push({ id: item.id, parentMediaId: pid, filename: displayPath, completed: true });
        completedCount++;
        processedCount++;
        let parentCompleted = false;
        if (pid) {
          const nextParentDone = (parentSuccess.get(pid) || 0) + 1;
          parentSuccess.set(pid, nextParentDone);
          if (nextParentDone === (parentTotals.get(pid) || 0)) {
            completedParentSet.add(pid);
            parentCompleted = true;
          }
        }
        historyEntries.push({
          id: \`direct_\${Date.now()}_\${i}\`,
          timestamp: new Date().toISOString(),
          username: String(item.username || 'instagram'),
          category: String(item.category || 'media'),
          shortcode: String(item.shortcode || ''),
          parentMediaId: String(pid),
          format: item.format === 'video' ? 'video' : 'photo',
          filename: displayPath,
          source: \`\${source}:direct\`,
          unsaved: false,
        });
        handleIncomingFileProgress({
          source,
          phase: 'complete',
          fileIndex: globalIdx,
          totalFiles: batchTotalFiles,
          completedCount,
          processedCount,
          completedParentsCount: completedParentSet.size,
          parentMediaId: pid,
          parentCompleted,
          filename: finalName,
          bytesReceived: bytes.byteLength,
          totalBytes: bytes.byteLength,
          alreadyLogged: true,
        });
        if (source === 'saved' || source === 'profile') {
          addDiagLog('FILE', \`\${globalIdx}/\${batchTotalFiles} OK \${finalName} (\${formatCompactByteSize(bytes.byteLength)})\`);
        }
      } catch (err) {
        processedCount++;
        results.push({
          id: item.id,
          parentMediaId: pid,
          filename: relPath,
          completed: false,
          error: err?.message || 'write error',
        });
        handleIncomingFileProgress({
          source,
          phase: 'error',
          fileIndex: globalIdx,
          totalFiles: batchTotalFiles,
          completedCount,
          processedCount,
          completedParentsCount: completedParentSet.size,
          parentMediaId: pid,
          parentCompleted: false,
          filename,
          bytesReceived: 0,
          totalBytes: 0,
          error: err?.message || 'write error',
          alreadyLogged: true,
        });
        if (source === 'saved' || source === 'profile') {
          addDiagLog('FILE', \`\${globalIdx}/\${batchTotalFiles} ERR \${filename} · \${err?.message || 'write error'}\`);
        }
      }
      if (typeof onSlideProgress === 'function') {
        try {
          onSlideProgress(i + 1, validItems.length);
        } catch {
          // Ignore callback error
        }
      }
      if (i < validItems.length - 1) await sleep(160);
    }

    if (historyEntries.length > 0) {
      try {
        chrome.runtime.sendMessage({
          type: 'RUSTY_SQUIRREL_RECORD_LOCAL_DOWNLOAD',
          entries: historyEntries,
        });
      } catch {
        // Ignore history logging errors
      }
    }

    const completedParentIds = [];
    for (const [pid, total] of parentTotals.entries()) {
      if ((parentSuccess.get(pid) || 0) === total) {
        completedParentIds.push(pid);
      }
    }

    const succeededCount = results.filter((r) => r.completed).length;
    const failedErrors = results
      .filter((r) => !r.completed && r.error)
      .map((r) => r.error);
    return {
      ok: succeededCount > 0,
      results,
      succeededCount,
      failedCount: results.length - succeededCount,
      error: failedErrors.length > 0 ? failedErrors[0] : '',
      completedParentIds,
      folderName: dirHandle.name || '',
      mode: 'direct_folder',
    };
  }

  // Hydrate saved Direct Folder name in background (no permission prompt)
  loadSavedDirHandle();

  function getCsrfToken() {
    const fromCookie = document.cookie.match(/(?:^|;\\s*)csrftoken=([^;]+)/)?.[1];
    if (fromCookie) return decodeURIComponent(fromCookie);
    try {
      for (const script of document.querySelectorAll('script')) {
        const txt = script.textContent || '';
        const match = txt.match(/"csrf_token"\\s*:\\s*"([^"]+)"/);
        if (match?.[1]) return match[1];
      }
    } catch {
      // Ignore DOM scan failures
    }
    return '';
  }

  function getWwwClaim() {
    try {
      return (
        window.sessionStorage?.getItem('www-claim-v2') ||
        window.localStorage?.getItem('www-claim-v2') ||
        '0'
      );
    } catch {
      return '0';
    }
  }

  let cachedRolloutHash = '';
  function getRolloutHash() {
    if (cachedRolloutHash) return cachedRolloutHash;
    try {
      for (const script of document.querySelectorAll('script')) {
        const txt = script.textContent || '';
        const m = txt.match(/"rollout_hash"\\s*:\\s*"([^"]+)"/) || txt.match(/"rev"\\s*:\\s*(\\d+)/);
        if (m?.[1]) {
          cachedRolloutHash = m[1];
          return cachedRolloutHash;
        }
      }
    } catch {
      // Ignore
    }
    return '';
  }

  function igHeaders() {
    return {
      'x-ig-app-id': IG_APP_ID,
      'x-csrftoken': getCsrfToken(),
      'x-ig-www-claim': getWwwClaim(),
      'x-requested-with': 'XMLHttpRequest',
    };
  }

  function igPostHeaders() {
    const headers = {
      ...igHeaders(),
      'x-asbd-id': IG_ASBD_ID,
      'content-type': 'application/x-www-form-urlencoded',
    };
    const ajaxHash = getRolloutHash();
    if (ajaxHash) headers['x-instagram-ajax'] = ajaxHash;
    return headers;
  }

  // Dekode shortcode publik (11 karakter) & privat (38-39 karakter -> selalu potong 11 karakter awal)
  function shortcodeToMediaId(shortcode) {
    const clean = String(shortcode || '').trim().slice(0, 11);
    if (!clean) return '';
    let id = 0n;
    for (const ch of clean) {
      const idx = ALPHABET.indexOf(ch);
      if (idx === -1) return '';
      id = id * 64n + BigInt(idx);
    }
    return id.toString();
  }

  function pickHighestCandidate(list) {
    if (!Array.isArray(list) || list.length === 0) return null;
    return list.reduce((best, cur) => {
      const bestPx = (best.width || 0) * (best.height || 0);
      const curPx = (cur.width || 0) * (cur.height || 0);
      return curPx > bestPx ? cur : best;
    });
  }

  // Hindari pembulatan float64 IEEE-754 pada JSON number 19-digit (item.pk > Number.MAX_SAFE_INTEGER)
  function resolveExactMediaPk(raw) {
    if (!raw) return '';
    if (typeof raw.id === 'string') {
      const prefix = raw.id.trim().split('_')[0];
      if (/^\\d+$/.test(prefix)) return prefix;
    }
    if (typeof raw.pk_id === 'string' && /^\\d+$/.test(raw.pk_id.trim())) {
      return raw.pk_id.trim();
    }
    const sc = String(raw.shortcode || raw.code || '').trim();
    if (sc && !/^\\d+$/.test(sc)) {
      const decoded = shortcodeToMediaId(sc);
      if (decoded) return decoded;
    }
    if (typeof raw.pk === 'string' && /^\\d+$/.test(raw.pk.trim())) {
      return raw.pk.trim();
    }
    if (raw.pk !== undefined && raw.pk !== null && String(raw.pk).trim()) {
      return String(raw.pk).trim();
    }
    return '';
  }

  function normalizeIgMediaPayload(item, fallbackCategory, highlightName, fallbackUsername) {
    if (!item) return [];
    const username = item.user?.username || fallbackUsername || detectActiveUsername();
    const rawCode = (item.code || item.pk || 'media').toString();
    const shortcode = !/^\\d+$/.test(rawCode) && rawCode.length > 16 ? rawCode.slice(0, 11) : rawCode;
    const itemPk = resolveExactMediaPk({
      id: item.id,
      pk_id: item.pk_id,
      pk: item.pk,
      shortcode: item.code || shortcode,
    });
    const takenAt = item.taken_at
      ? new Date(item.taken_at * 1000).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    const savedCollectionIds = Array.isArray(item.saved_collection_ids)
      ? item.saved_collection_ids.map((x) => String(x ?? '').trim()).filter(Boolean)
      : [];
    const inCollection = savedCollectionIds.length > 0;

    const mediaNodes = Array.isArray(item.carousel_media) && item.carousel_media.length > 0
      ? item.carousel_media
      : [item];

    const out = [];
    for (let i = 0; i < mediaNodes.length; i++) {
      const m = mediaNodes[i];
      const bestVideo = pickHighestCandidate(m.video_versions);
      const bestImage = pickHighestCandidate(m.image_versions2?.candidates);
      const isVideo = Boolean(bestVideo?.url);
      const url = isVideo ? bestVideo.url : bestImage?.url;
      if (!url) continue;

      const category =
        fallbackCategory ||
        (item.product_type === 'clips' ? 'reel' : 'post');
      const slidePk = resolveExactMediaPk({
        id: m.id,
        pk_id: m.pk_id,
        pk: m.pk,
        shortcode: m.code || '',
      }) || itemPk;

      out.push({
        id: \`\${slidePk || shortcode}_\${i + 1}\`,
        pk: slidePk,
        parentMediaId: itemPk,
        fullMediaId: String(item.id || itemPk || ''),
        shortcode,
        slideIndex: mediaNodes.length > 1 ? i + 1 : 0,
        username,
        category,
        highlightName: highlightName || undefined,
        format: isVideo ? 'video' : 'photo',
        url,
        thumbnailUrl: bestImage?.url || url,
        width: (isVideo ? bestVideo.width : bestImage?.width) || 1080,
        height: (isVideo ? bestVideo.height : bestImage?.height) || 1080,
        takenAt,
        savedCollectionIds,
        inCollection,
      });
    }
    return out;
  }

  async function fetchMediaInfoById(mediaId, fallbackCategory, fallbackUsername) {
    if (!mediaId) return [];
    const res = await fetch(\`https://www.instagram.com/api/v1/media/\${mediaId}/info/\`, {
      credentials: 'include',
      headers: igHeaders(),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const item = data?.items?.[0];
    if (item?.user?.username && item?.user?.pk) {
      userIdCache.set(item.user.username.toLowerCase(), String(item.user.pk));
    }
    return normalizeIgMediaPayload(item, fallbackCategory, undefined, fallbackUsername);
  }

  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || typeof ev.data !== 'object') return;
    if (ev.data.type === 'RUSTY_IG_STORY_HOOK_UPDATE') {
      if (ev.data.users && typeof ev.data.users === 'object') {
        for (const [uname, uid] of Object.entries(ev.data.users)) {
          if (uname && uid) userIdCache.set(String(uname).toLowerCase(), String(uid));
        }
      }
      if (Array.isArray(ev.data.reels)) {
        for (const entry of ev.data.reels) {
          const uname = String(entry?.username || '').trim().toLowerCase();
          if (uname && Array.isArray(entry?.items) && entry.items.length > 0) {
            igHookStoryReelsByUser.set(uname, entry.items);
          }
          if (uname && entry?.userId) {
            userIdCache.set(uname, String(entry.userId));
          }
        }
      }
      if (Array.isArray(ev.data.highlights)) {
        for (const entry of ev.data.highlights) {
          const hid = String(entry?.highlightId || '').trim();
          if (hid && Array.isArray(entry?.items) && entry.items.length > 0) {
            igHookHighlightReelsById.set(hid, entry.items);
          }
        }
      }
      return;
    }
    if (ev.data.type === 'RUSTY_IG_INSPECT_STORY_RES') {
      const resolver = igHookInspectPending.get(ev.data.reqId);
      if (resolver) {
        igHookInspectPending.delete(ev.data.reqId);
        resolver(ev.data);
      }
    }
  });

  try {
    window.postMessage({ type: 'RUSTY_IG_STORY_HOOK_SYNC_REQ' }, window.location.origin);
  } catch {
    // Ignore early postMessage error
  }

  function inspectActiveStoryViaHook({ username = '', highlightId = '', mediaId = '' } = {}) {
    return new Promise((resolve) => {
      const reqId = ++igHookInspectSeq;
      const timer = setTimeout(() => {
        if (igHookInspectPending.has(reqId)) {
          igHookInspectPending.delete(reqId);
          resolve({ items: [], userId: '', activeMediaId: '', source: 'timeout' });
        }
      }, 450);
      igHookInspectPending.set(reqId, (res) => {
        clearTimeout(timer);
        resolve(res || { items: [], userId: '', activeMediaId: '', source: 'empty' });
      });
      try {
        window.postMessage(
          {
            type: 'RUSTY_IG_INSPECT_STORY_REQ',
            reqId,
            username,
            highlightId,
            mediaId,
          },
          window.location.origin
        );
      } catch {
        clearTimeout(timer);
        igHookInspectPending.delete(reqId);
        resolve({ items: [], userId: '', activeMediaId: '', source: 'error' });
      }
    });
  }

  function extractStoryReelPayloadItems(payload, { username = '', userId = '', mediaId = '' } = {}) {
    if (!payload || typeof payload !== 'object') return [];
    const targetUser = String(username || '').trim().toLowerCase();
    const targetUid = String(userId || '').trim();
    const targetMediaId = String(mediaId || '').trim();

    const candidateReels = [];
    const stack = [payload];
    const seen = new Set();
    let visited = 0;

    while (stack.length > 0 && visited < 4000) {
      const cur = stack.pop();
      visited++;
      if (!cur || typeof cur !== 'object' || seen.has(cur)) continue;
      seen.add(cur);

      if (Array.isArray(cur)) {
        for (let i = cur.length - 1; i >= 0; i--) {
          if (cur[i] && typeof cur[i] === 'object') stack.push(cur[i]);
        }
        continue;
      }

      if (Array.isArray(cur.items) && cur.items.length > 0 && !String(cur.id || '').startsWith('highlight:')) {
        const first = cur.items[0];
        if (
          first &&
          typeof first === 'object' &&
          (first.image_versions2 ||
            first.video_versions ||
            first.display_resources ||
            first.video_resources ||
            first.display_url ||
            first.video_url)
        ) {
          candidateReels.push(cur);
        }
      }

      for (const val of Object.values(cur)) {
        if (val && typeof val === 'object') stack.push(val);
      }
    }

    if (candidateReels.length === 0) return [];

    const getReelUsername = (reel) => {
      const direct = String(reel.user?.username || reel.owner?.username || '').trim();
      if (direct) return direct;
      for (const it of reel.items || []) {
        const u = String(it?.user?.username || it?.owner?.username || '').trim();
        if (u) return u;
      }
      return '';
    };
    const getReelUid = (reel) => {
      const raw = String(reel.user?.pk || reel.user?.id || reel.owner?.pk || reel.owner?.id || reel.id || '').trim();
      if (!raw || raw.startsWith('highlight:')) return '';
      return raw.split('_')[0];
    };

    const matched = candidateReels.filter((reel) => {
      if (!targetUser && !targetUid && !targetMediaId) return true;
      const rUser = getReelUsername(reel).toLowerCase();
      const rUid = getReelUid(reel);
      if (targetUser && rUser && rUser === targetUser) return true;
      if (targetUid && rUid && rUid === targetUid) return true;
      if (targetMediaId && Array.isArray(reel.items)) {
        return reel.items.some((it) => String(it?.pk_id || it?.id || it?.pk || '').split('_')[0] === targetMediaId);
      }
      return false;
    });

    const selected =
      matched.sort((a, b) => (b.items?.length || 0) - (a.items?.length || 0))[0] ||
      (!targetUser && !targetUid && !targetMediaId ? candidateReels[0] : null);
    if (!selected || !Array.isArray(selected.items)) return [];

    const ownerName = getReelUsername(selected) || username || 'instagram_user';
    const ownerUid = getReelUid(selected);
    if (ownerName && /^\\d{4,}$/.test(ownerUid)) {
      userIdCache.set(ownerName.toLowerCase(), ownerUid);
    }

    const restNorm = selected.items.flatMap((entry) =>
      normalizeIgMediaPayload(entry, 'story', undefined, ownerName)
    );
    if (restNorm.length > 0) return restNorm;

    const out = [];
    for (let idx = 0; idx < selected.items.length; idx++) {
      const entry = selected.items[idx];
      if (!entry || typeof entry !== 'object') continue;
      const pk = String(entry.pk_id || entry.id || entry.pk || \`story_\${idx + 1}\`).split('_')[0];
      const shortcode = String(entry.code || entry.shortcode || pk);
      const user = entry.user?.username || entry.owner?.username || ownerName;
      const ts = Number(entry.taken_at || entry.taken_at_timestamp || 0);
      const takenAt = ts > 1000000000 ? new Date(ts * 1000).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);

      const bestVid = Array.isArray(entry.video_resources)
        ? [...entry.video_resources]
            .filter((v) => typeof v?.src === 'string' && v.src.startsWith('https://'))
            .sort((a, b) => (b.config_width || 0) * (b.config_height || 0) - (a.config_width || 0) * (a.config_height || 0))[0]
        : null;
      const bestImg = Array.isArray(entry.display_resources)
        ? [...entry.display_resources]
            .filter((c) => typeof c?.src === 'string' && c.src.startsWith('https://'))
            .sort((a, b) => (b.config_width || 0) * (b.config_height || 0) - (a.config_width || 0) * (a.config_height || 0))[0]
        : null;
      const photoUrl = bestImg?.src || entry.display_url || '';
      const videoUrl = bestVid?.src || entry.video_url || '';
      const isVid = Boolean(videoUrl || entry.is_video === true);
      const url = isVid && videoUrl ? videoUrl : photoUrl;
      if (!url) continue;

      out.push({
        id: \`\${pk}_story_\${idx + 1}\`,
        pk,
        parentMediaId: pk,
        fullMediaId: String(entry.id || pk || ''),
        shortcode,
        slideIndex: idx,
        username: user,
        category: 'story',
        format: isVid && videoUrl ? 'video' : 'photo',
        url,
        thumbnailUrl: photoUrl || url,
        width: isVid && videoUrl ? (bestVid?.config_width || 1080) : (bestImg?.config_width || 1080),
        height: isVid && videoUrl ? (bestVid?.config_height || 1920) : (bestImg?.config_height || 1920),
        takenAt,
      });
    }
    return out;
  }

  function scanInlineScriptsForStory(username, userId = '', mediaId = '') {
    const key = String(username || '').trim().toLowerCase();
    const scripts = document.querySelectorAll('script[type="application/json"]');
    for (const sc of scripts) {
      const txt = sc.textContent || '';
      if (!txt || txt.length < 60) continue;
      if (key && !txt.toLowerCase().includes(key) && (!mediaId || !txt.includes(mediaId))) continue;
      if (!txt.includes('reels_media') && !txt.includes('reels_tray') && !txt.includes('video_versions') && !txt.includes('image_versions2')) {
        continue;
      }
      try {
        const parsed = JSON.parse(txt);
        const extracted = extractStoryReelPayloadItems(parsed, { username, userId, mediaId });
        if (extracted.length > 0) return extracted;
      } catch {
        // Ignore malformed inline script
      }
    }
    return [];
  }

  async function fetchReelsTrayAndMatch(username) {
    const key = String(username || '').trim().toLowerCase();
    try {
      const res = await fetch('https://www.instagram.com/api/v1/feed/reels_tray/', {
        credentials: 'include',
        headers: igHeaders(),
      });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('json')) {
        addDiagLog('STORY', \`Tray lookup -> HTTP \${res.status}\`);
        return { userId: null, items: [] };
      }
      const data = await res.json();
      const tray = Array.isArray(data?.tray) ? data.tray : [];
      let matchedUid = null;
      for (const entry of tray) {
        const uname = String(entry?.user?.username || '').trim().toLowerCase();
        const uid = String(entry?.user?.pk || entry?.user?.id || entry?.id || '').split('_')[0].trim();
        if (uname && /^\\d{4,}$/.test(uid)) {
          userIdCache.set(uname, uid);
          if (uname === key) matchedUid = uid;
        }
      }
      const items = extractStoryReelPayloadItems(data, { username, userId: matchedUid || '' });
      return { userId: matchedUid, items };
    } catch {
      return { userId: null, items: [] };
    }
  }

  async function resolveUserIdByUsername(username) {
    const key = String(username || '').trim().toLowerCase();
    if (!key) return null;
    if (userIdCache.has(key)) return userIdCache.get(key);

    // Jalur 1: web_profile_info (paling akurat untuk publik & privat yang diikuti)
    try {
      const res = await fetch(
        \`https://www.instagram.com/api/v1/users/web_profile_info/?username=\${encodeURIComponent(key)}\`,
        { credentials: 'include', headers: igHeaders() }
      );
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('json')) {
        const data = await res.json();
        const uid = data?.data?.user?.id;
        if (uid) {
          userIdCache.set(key, String(uid));
          return String(uid);
        }
      } else {
        addDiagLog('STORY', \`web_profile_info @\${key} -> HTTP \${res.status}\`);
      }
    } catch {
      // Lanjut ke jalur cadangan
    }

    // Jalur 2: topsearch lokal dengan sesi aktif
    try {
      const res = await fetch(
        \`https://www.instagram.com/web/search/topsearch/?context=blended&query=\${encodeURIComponent(key)}\`,
        { credentials: 'include', headers: igHeaders() }
      );
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('json')) {
        const data = await res.json();
        const exact = (data?.users || []).find(
          (entry) => entry?.user?.username?.toLowerCase() === key
        );
        const uid = exact?.user?.pk || exact?.user?.id;
        if (uid) {
          userIdCache.set(key, String(uid));
          return String(uid);
        }
      }
    } catch {
      // Abaikan jika gagal
    }

    return null;
  }

  function canShortCircuitStoryHook(items, source, effectiveMediaId, downloadAll) {
    if (!Array.isArray(items) || items.length === 0) return false;
    const isSingleFallbackSource = source === 'hook_react_fiber' || source === 'hook_media_pk_cache';
    if (downloadAll && isSingleFallbackSource) {
      return false;
    }
    const hasVisibleVideo = Boolean(findVisibleStoryVideo());
    if (effectiveMediaId) {
      const matched = items.find(
        (it) => it.pk === effectiveMediaId || String(it.id || '').startsWith(effectiveMediaId)
      );
      if (!matched) return false;
      if (matched.isVideoPosterOnly) return false;
      if (matched.format === 'photo' && hasVisibleVideo) return false;
      return true;
    }
    if (items.length === 1 && items[0].isVideoPosterOnly) return false;
    if (!downloadAll && items.length === 1 && items[0].format === 'photo' && hasVisibleVideo) {
      return false;
    }
    return true;
  }

  async function fetchStoriesByUsername(username, activeStoryId, { downloadAll = false } = {}) {
    const key = String(username || '').trim().toLowerCase();
    lastHookDiscoveredStoryMediaId = '';

    // Tier 0: Live MAIN-world GraphQL/REST sniffer cache + React Fiber inspector
    const hookRes = await inspectActiveStoryViaHook({
      username,
      mediaId: activeStoryId || '',
    });
    if (hookRes?.activeMediaId) {
      lastHookDiscoveredStoryMediaId = String(hookRes.activeMediaId);
    }
    if (hookRes?.userId && key) {
      userIdCache.set(key, String(hookRes.userId));
    }
    const effectiveMediaId = activeStoryId || lastHookDiscoveredStoryMediaId || '';
    const cachedHookItems =
      (Array.isArray(hookRes?.items) && hookRes.items.length > 0 ? hookRes.items : null) ||
      (key ? igHookStoryReelsByUser.get(key) : null);
    const hookSource = hookRes?.source || 'cache';
    let fallbackHookItems = [];
    if (cachedHookItems && cachedHookItems.length > 0) {
      if (canShortCircuitStoryHook(cachedHookItems, hookSource, effectiveMediaId, downloadAll)) {
        addDiagLog(
          'STORY',
          \`Tier0 hook (\${hookSource}) -> items=\${cachedHookItems.length}\${lastHookDiscoveredStoryMediaId ? ' activePk=' + lastHookDiscoveredStoryMediaId : ''}\`
        );
        return cachedHookItems;
      }
      fallbackHookItems = cachedHookItems;
      addDiagLog(
        'STORY',
        \`Tier0 hook (\${hookSource}, items=\${cachedHookItems.length}) incomplete for \${downloadAll ? 'HoardAll' : 'slide'}; continuing to API tiers\`
      );
    }

    // Tier 1: Inline SSR / Relay JSON scripts embedded in the page
    const inlineItems = scanInlineScriptsForStory(username, userIdCache.get(key) || '', effectiveMediaId);
    if (inlineItems.length > 0) {
      addDiagLog('STORY', \`Tier1 inline SSR JSON -> items=\${inlineItems.length}\`);
      return inlineItems;
    }

    let userId = await resolveUserIdByUsername(username);
    let directSlide = [];

    // Tier 2: /api/v1/feed/reels_tray/ (resolves userId and often returns active story items directly)
    if (!userId) {
      const trayRes = await fetchReelsTrayAndMatch(username);
      if (trayRes.items.length > 0) {
        addDiagLog('STORY', \`Tier2 reels_tray -> items=\${trayRes.items.length}\`);
        return trayRes.items;
      }
      if (trayRes.userId) userId = trayRes.userId;
    }

    // Jika URL atau React Fiber sudah punya media_id dan user_id belum ketemu, ambil lewat /media/<id>/info/
    if (!userId && effectiveMediaId) {
      directSlide = await fetchMediaInfoById(effectiveMediaId, 'story', username);
      userId = userIdCache.get(key) || null;
    }

    // Tier 3: Primary REST /api/v1/feed/reels_media/?reel_ids=<user_id> & /api/v1/feed/user/<user_id>/story/
    if (userId) {
      try {
        const res = await fetch(
          \`https://www.instagram.com/api/v1/feed/reels_media/?reel_ids=\${encodeURIComponent(userId)}\`,
          { credentials: 'include', headers: igHeaders() }
        );
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('json')) {
          const data = await res.json();
          const normalized = extractStoryReelPayloadItems(data, {
            username,
            userId,
            mediaId: effectiveMediaId,
          });
          addDiagLog('STORY', \`Tier3a REST reels_media -> HTTP \${res.status}, items=\${normalized.length}\`);
          if (normalized.length > 0) return normalized;
        } else {
          addDiagLog('STORY', \`Tier3a REST reels_media -> HTTP \${res.status}\`);
        }
      } catch (err) {
        addDiagLog('STORY', \`Tier3a REST error: \${err?.message || 'network'}\`);
      }

      try {
        const res = await fetch(
          \`https://www.instagram.com/api/v1/feed/user/\${encodeURIComponent(userId)}/story/\`,
          { credentials: 'include', headers: igHeaders() }
        );
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('json')) {
          const data = await res.json();
          const normalized = extractStoryReelPayloadItems(data, {
            username,
            userId,
            mediaId: effectiveMediaId,
          });
          addDiagLog('STORY', \`Tier3b REST user/story -> HTTP \${res.status}, items=\${normalized.length}\`);
          if (normalized.length > 0) return normalized;
        } else {
          addDiagLog('STORY', \`Tier3b REST user/story -> HTTP \${res.status}\`);
        }
      } catch (err) {
        addDiagLog('STORY', \`Tier3b REST error: \${err?.message || 'network'}\`);
      }

      // Tier 4: GraphQL /graphql/query/ reel_ids
      try {
        const gqlVars = JSON.stringify({
          reel_ids: [String(userId)],
          tag_names: [],
          location_ids: [],
          highlight_reel_ids: [],
          precomposed_overlay: false,
          show_story_viewer_list: false,
        });
        const gqlUrl = \`https://www.instagram.com/graphql/query/?query_hash=de8017ee0a7c9c45ec4260735c814e57&variables=\${encodeURIComponent(gqlVars)}\`;
        const res = await fetch(gqlUrl, {
          credentials: 'include',
          headers: igHeaders(),
        });
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('json')) {
          const data = await res.json();
          const normalized = extractStoryReelPayloadItems(data, {
            username,
            userId,
            mediaId: effectiveMediaId,
          });
          addDiagLog('STORY', \`Tier4 GraphQL reels_media -> HTTP \${res.status}, items=\${normalized.length}\`);
          if (normalized.length > 0) return normalized;
        } else {
          addDiagLog('STORY', \`Tier4 GraphQL reels_media -> HTTP \${res.status}\`);
        }
      } catch (err) {
        addDiagLog('STORY', \`Tier4 GraphQL error: \${err?.message || 'network'}\`);
      }
    } else {
      addDiagLog('STORY', \`Unable to resolve userId for @\${username}\`);
    }

    // Tier 5: Direct media info if mediaId came from URL or React Fiber
    if (directSlide.length > 0) return directSlide;
    if (effectiveMediaId) {
      const fallback = await fetchMediaInfoById(effectiveMediaId, 'story', username);
      addDiagLog('STORY', \`Tier5 media/\${effectiveMediaId}/info -> items=\${fallback.length}\`);
      if (fallback.length > 0) return fallback;
    }

    // Tier 5b: Fallback to partial Tier0 hook cache if network tiers failed
    if (fallbackHookItems.length > 0) {
      addDiagLog('STORY', \`Tier5b fallback hook -> items=\${fallbackHookItems.length}\`);
      return fallbackHookItems;
    }

    // Tier 6 (DOM fallback): direct non-blob <video> or centered HD <img>
    return captureVisibleStoryDomFallback('story', username, effectiveMediaId);
  }

  function findVisibleStoryImage() {
    const vpCx = (window.innerWidth || 1280) / 2;
    const vpCy = (window.innerHeight || 900) / 2;
    const imgs = Array.from(document.querySelectorAll('img')).filter((img) => {
      if (img.closest('#rusty-squirrel-media-dock')) return false;
      const rect = img.getBoundingClientRect();
      const src = img.currentSrc || img.src || '';
      if (rect.width < 180 || rect.height < 220) return false;
      if (rect.right <= 0 || rect.left >= window.innerWidth || rect.bottom <= 0 || rect.top >= window.innerHeight) {
        return false;
      }
      if (!src.startsWith('https://') || src.startsWith('blob:')) return false;
      const style = window.getComputedStyle(img);
      if (style.visibility === 'hidden' || Number(style.opacity || '1') < 0.25) return false;
      return true;
    });
    if (imgs.length === 0) return null;
    return imgs.sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      const da = Math.hypot(ra.left + ra.width / 2 - vpCx, ra.top + ra.height / 2 - vpCy);
      const db = Math.hypot(rb.left + rb.width / 2 - vpCx, rb.top + rb.height / 2 - vpCy);
      const sa = ra.width * ra.height - da * 220 + (a.naturalWidth * a.naturalHeight) * 0.05;
      const sb = rb.width * rb.height - db * 220 + (b.naturalWidth * b.naturalHeight) * 0.05;
      return sb - sa;
    })[0];
  }

  function findVisibleStoryVideo() {
    const vpCx = (window.innerWidth || 1280) / 2;
    const vpCy = (window.innerHeight || 900) / 2;
    const videos = Array.from(document.querySelectorAll('video')).filter((v) => {
      if (v.closest('#rusty-squirrel-media-dock')) return false;
      const rect = v.getBoundingClientRect();
      if (rect.width < 150 || rect.height < 180) return false;
      if (rect.right <= 0 || rect.left >= window.innerWidth || rect.bottom <= 0 || rect.top >= window.innerHeight) {
        return false;
      }
      return true;
    });
    if (videos.length === 0) return null;
    return videos.sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      const da = Math.hypot(ra.left + ra.width / 2 - vpCx, ra.top + ra.height / 2 - vpCy);
      const db = Math.hypot(rb.left + rb.width / 2 - vpCx, rb.top + rb.height / 2 - vpCy);
      const sa = ra.width * ra.height - da * 220 + (!a.paused ? 50000 : 0);
      const sb = rb.width * rb.height - db * 220 + (!b.paused ? 50000 : 0);
      return sb - sa;
    })[0];
  }

  function detectHighlightOwnerFromDom(fallback = 'instagram_user') {
    const links = Array.from(document.querySelectorAll('a[href^="/"]'));
    const reserved = new Set([
      'stories', 'explore', 'reels', 'reel', 'direct', 'p', 'accounts',
      'notifications', 'create', 'saved', 'tv', 'tags', 'audio', 'about', 'legal',
    ]);
    const vpCx = (window.innerWidth || 1280) / 2;
    let best = '';
    let bestDist = Infinity;
    for (const a of links) {
      if (a.closest('#rusty-squirrel-media-dock')) continue;
      const r = a.getBoundingClientRect();
      if (r.width < 10 || r.height < 10 || r.top < 0 || r.top > window.innerHeight * 0.35) continue;
      const href = a.getAttribute('href') || '';
      const m = href.match(/^\\/([A-Za-z0-9._]{2,32})\\/?(?:[?#].*)?$/);
      if (!m?.[1] || reserved.has(m[1].toLowerCase())) continue;
      const dist = Math.abs(r.left + r.width / 2 - vpCx);
      if (dist < bestDist) {
        bestDist = dist;
        best = m[1];
      }
    }
    return best || fallback;
  }

  function captureVisibleStoryDomFallback(category, fallbackUsername, activeId, highlightTitle) {
    const visibleVideo = findVisibleStoryVideo();
    const vidSrc = visibleVideo?.currentSrc || visibleVideo?.src || '';
    if (visibleVideo && vidSrc.startsWith('https://') && !vidSrc.startsWith('blob:')) {
      addDiagLog(category.toUpperCase(), \`DOM fallback matched direct <video> src (\${visibleVideo.videoWidth || 0}x\${visibleVideo.videoHeight || 0})\`);
      return [
        {
          id: \`\${category}_dom_vid_\${Date.now()}\`,
          pk: activeId || '',
          parentMediaId: activeId || '',
          shortcode: activeId || \`\${category}_\${Date.now().toString().slice(-6)}\`,
          slideIndex: 0,
          username: fallbackUsername || detectHighlightOwnerFromDom(detectActiveUsername()),
          category,
          highlightName: highlightTitle || undefined,
          format: 'video',
          url: vidSrc,
          thumbnailUrl: visibleVideo.poster || vidSrc,
          width: visibleVideo.videoWidth || 1080,
          height: visibleVideo.videoHeight || 1920,
          takenAt: new Date().toISOString().slice(0, 10),
        },
      ];
    }

    const visibleImg = findVisibleStoryImage();
    if (!visibleImg) {
      addDiagLog(
        category.toUpperCase(),
        \`DOM fallback found 0 usable media (video=\${visibleVideo ? (vidSrc.startsWith('blob:') ? 'blob-only' : 'empty-src') : 'none'}, img=none)\`
      );
      return [];
    }
    addDiagLog(category.toUpperCase(), \`DOM fallback matched centered <img> (\${visibleImg.naturalWidth || 0}x\${visibleImg.naturalHeight || 0})\`);
    return [
      {
        id: \`\${category}_dom_\${Date.now()}\`,
        pk: activeId || '',
        parentMediaId: activeId || '',
        shortcode: activeId || \`\${category}_\${Date.now().toString().slice(-6)}\`,
        slideIndex: 0,
        username: fallbackUsername || detectHighlightOwnerFromDom(detectActiveUsername()),
        category,
        highlightName: highlightTitle || undefined,
        format: 'photo',
        url: visibleImg.currentSrc || visibleImg.src,
        thumbnailUrl: visibleImg.currentSrc || visibleImg.src,
        width: visibleImg.naturalWidth || 1080,
        height: visibleImg.naturalHeight || 1920,
        takenAt: new Date().toISOString().slice(0, 10),
      },
    ];
  }

  function extractHighlightReelPayloadItems(payload, highlightId, fallbackUsername) {
    if (!payload || typeof payload !== 'object') return [];
    const dataObj = payload.data && typeof payload.data === 'object' ? payload.data : payload;
    const targetId = String(highlightId || '').trim();
    const reelKey = \`highlight:\${targetId}\`;

    const matchesHighlightId = (rawId) => {
      const s = String(rawId || '').trim();
      if (!s) return false;
      const clean = s.replace(/^highlight:/i, '').split('_')[0].trim();
      return s === reelKey || s === targetId || clean === targetId;
    };

    const pickMatchingReelFromList = (list) => {
      if (!Array.isArray(list) || list.length === 0) return null;
      const exact = list.find(
        (r) => matchesHighlightId(r?.id) || matchesHighlightId(r?.highlight_reel_id)
      );
      if (exact) return exact;
      if (list.length === 1) {
        const only = list[0];
        const onlyId = String(only?.id || only?.highlight_reel_id || '').trim();
        if (!onlyId || matchesHighlightId(onlyId)) return only;
      }
      return null;
    };

    let reel = null;
    if (dataObj.reels && typeof dataObj.reels === 'object') {
      const entries = Object.entries(dataObj.reels).filter(([, v]) => v && typeof v === 'object');
      reel =
        dataObj.reels[reelKey] ||
        dataObj.reels[targetId] ||
        entries.find(([k, v]) => matchesHighlightId(k) || matchesHighlightId(v?.id))?.[1] ||
        (entries.length === 1 && (!entries[0][1]?.id || matchesHighlightId(entries[0][1]?.id))
          ? entries[0][1]
          : null);
    }
    if (!reel && Array.isArray(dataObj.reels_media) && dataObj.reels_media.length > 0) {
      reel = pickMatchingReelFromList(dataObj.reels_media);
    }
    if (!reel && Array.isArray(dataObj.xdt_api__v1__feed__reels_media?.reels_media)) {
      reel = pickMatchingReelFromList(dataObj.xdt_api__v1__feed__reels_media.reels_media);
    }
    if (!reel && Array.isArray(dataObj.xdt_api__v1__feed__reels_media__connection?.edges)) {
      const nodes = dataObj.xdt_api__v1__feed__reels_media__connection.edges
        .map((e) => e?.node)
        .filter((n) => n && typeof n === 'object');
      reel = pickMatchingReelFromList(nodes);
    }
    if (!reel || !Array.isArray(reel.items) || reel.items.length === 0) return [];

    const title = String(reel.title || '').trim() || \`Highlight_\${targetId}\`;
    const reelOwner = reel.user?.username || reel.owner?.username || fallbackUsername || 'instagram_user';

    // Try standard REST normalizer first
    const restNormalized = reel.items.flatMap((entry) =>
      normalizeIgMediaPayload(entry, 'highlight', title, reelOwner)
    );
    if (restNormalized.length > 0) return restNormalized;

    // GraphQL item schema fallback (display_resources / display_url / video_resources)
    const out = [];
    for (let idx = 0; idx < reel.items.length; idx++) {
      const entry = reel.items[idx];
      if (!entry || typeof entry !== 'object') continue;
      const pk = String(entry.pk_id || entry.pk || entry.id || \`\${targetId}_\${idx + 1}\`).split('_')[0];
      const shortcode = String(entry.code || entry.shortcode || pk);
      const user = entry.user?.username || entry.owner?.username || reelOwner;
      const ts = Number(entry.taken_at || entry.taken_at_timestamp || 0);
      const takenAt = ts > 1000000000 ? new Date(ts * 1000).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);

      const bestVid = Array.isArray(entry.video_resources)
        ? [...entry.video_resources]
            .filter((v) => typeof v?.src === 'string' && v.src.startsWith('https://'))
            .sort((a, b) => (b.config_width || 0) * (b.config_height || 0) - (a.config_width || 0) * (a.config_height || 0))[0]
        : null;
      const bestImg = Array.isArray(entry.display_resources)
        ? [...entry.display_resources]
            .filter((c) => typeof c?.src === 'string' && c.src.startsWith('https://'))
            .sort((a, b) => (b.config_width || 0) * (b.config_height || 0) - (a.config_width || 0) * (a.config_height || 0))[0]
        : null;

      const photoUrl = bestImg?.src || entry.display_url || '';
      const videoUrl = bestVid?.src || entry.video_url || '';
      const isVid = Boolean(videoUrl || entry.is_video === true);
      const url = isVid && videoUrl ? videoUrl : photoUrl;
      if (!url) continue;

      out.push({
        id: \`\${pk}_hl_\${idx}\`,
        pk,
        parentMediaId: pk,
        fullMediaId: String(entry.id || pk || ''),
        shortcode,
        slideIndex: idx,
        username: user,
        category: 'highlight',
        highlightName: title,
        format: isVid && videoUrl ? 'video' : 'photo',
        url,
        thumbnailUrl: photoUrl || url,
        width: isVid && videoUrl ? (bestVid?.config_width || 1080) : (bestImg?.config_width || 1080),
        height: isVid && videoUrl ? (bestVid?.config_height || 1920) : (bestImg?.config_height || 1920),
        takenAt,
      });
    }
    return out;
  }

  function scanInlineScriptsForHighlight(highlightId, fallbackUsername) {
    const targetId = String(highlightId || '').trim();
    const reelKey = \`highlight:\${targetId}\`;
    const scripts = document.querySelectorAll('script[type="application/json"]');
    for (const sc of scripts) {
      const txt = sc.textContent || '';
      if (!txt || (!txt.includes(reelKey) && !txt.includes(targetId))) continue;
      try {
        const parsed = JSON.parse(txt);
        const stack = [parsed];
        const seen = new Set();
        let visited = 0;
        while (stack.length > 0 && visited < 25000) {
          const cur = stack.pop();
          visited++;
          if (!cur || typeof cur !== 'object' || seen.has(cur)) continue;
          seen.add(cur);
          if (Array.isArray(cur)) {
            for (let i = cur.length - 1; i >= 0; i--) {
              if (cur[i] && typeof cur[i] === 'object') stack.push(cur[i]);
            }
            continue;
          }
          if (
            cur.reels ||
            cur.reels_media ||
            cur.xdt_api__v1__feed__reels_media ||
            cur.xdt_api__v1__feed__reels_media__connection ||
            (Array.isArray(cur.items) &&
              (String(cur.id || '').includes(targetId) ||
                String(cur.id || '') === reelKey ||
                String(cur.highlight_reel_id || '') === targetId))
          ) {
            const candidate = Array.isArray(cur.items) ? { reels_media: [cur] } : cur;
            const extracted = extractHighlightReelPayloadItems(candidate, targetId, fallbackUsername);
            if (extracted.length > 0) return extracted;
          }
          for (const v of Object.values(cur)) {
            if (v && typeof v === 'object') stack.push(v);
          }
        }
      } catch {
        // Ignore malformed inline script
      }
    }
    return [];
  }

  async function fetchHighlightById(highlightId, activeMediaId = null, { downloadAll = false } = {}) {
    const targetId = String(highlightId || '').trim();
    const reelKey = \`highlight:\${targetId}\`;
    const domOwner = detectHighlightOwnerFromDom(detectActiveUsername());
    lastHookDiscoveredStoryMediaId = '';
    addDiagLog('HIGHLIGHT', \`Resolving highlight:\${targetId} (mediaId=\${activeMediaId || 'none'}, owner=\${domOwner})\`);

    // Tier 0: MAIN-world GraphQL/REST sniffer cache + React Fiber inspector (strictly Highlight-isolated)
    const hookRes = await inspectActiveStoryViaHook({
      username: domOwner,
      highlightId: targetId,
      mediaId: activeMediaId || '',
    });
    if (hookRes?.activeMediaId) {
      lastHookDiscoveredStoryMediaId = String(hookRes.activeMediaId);
    }
    const effectiveMediaId = activeMediaId || lastHookDiscoveredStoryMediaId || null;
    const rawCachedHl =
      (Array.isArray(hookRes?.items) && hookRes.items.length > 0 ? hookRes.items : null) ||
      igHookHighlightReelsById.get(targetId);
    const cachedHl = Array.isArray(rawCachedHl)
      ? rawCachedHl.map((it) => ({
          ...it,
          category: 'highlight',
          highlightName: it.highlightName || \`Highlight_\${targetId}\`,
        }))
      : null;
    const hookSource = hookRes?.source || 'cache';
    let fallbackHookItems = [];
    if (cachedHl && cachedHl.length > 0) {
      if (canShortCircuitStoryHook(cachedHl, hookSource, effectiveMediaId, downloadAll)) {
        addDiagLog(
          'HIGHLIGHT',
          \`Tier0 hook (\${hookSource}) -> items=\${cachedHl.length}\${lastHookDiscoveredStoryMediaId ? ' activePk=' + lastHookDiscoveredStoryMediaId : ''}\`
        );
        return cachedHl;
      }
      fallbackHookItems = cachedHl;
      addDiagLog(
        'HIGHLIGHT',
        \`Tier0 hook (\${hookSource}, items=\${cachedHl.length}) incomplete for \${downloadAll ? 'HoardAll' : 'slide'}; continuing to API tiers\`
      );
    }

    // Tier 1: Primary REST /api/v1/feed/reels_media/
    try {
      const res = await fetch(
        \`https://www.instagram.com/api/v1/feed/reels_media/?reel_ids=\${encodeURIComponent(reelKey)}\`,
        {
          credentials: 'include',
          headers: igHeaders(),
        }
      );
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('json')) {
        const data = await res.json();
        const normalized = extractHighlightReelPayloadItems(data, targetId, domOwner);
        addDiagLog('HIGHLIGHT', \`Tier1 REST reels_media -> HTTP \${res.status}, items=\${normalized.length}\`);
        if (normalized.length > 0) return normalized;
      } else {
        addDiagLog('HIGHLIGHT', \`Tier1 REST reels_media -> HTTP \${res.status} (ct=\${ct.slice(0, 32) || 'none'})\`);
      }
    } catch (err) {
      addDiagLog('HIGHLIGHT', \`Tier1 REST error: \${err?.message || 'network'}\`);
    }

    // Tier 2: GraphQL /graphql/query/ highlight_reel_ids
    try {
      const gqlVars = JSON.stringify({
        reel_ids: [],
        tag_names: [],
        location_ids: [],
        highlight_reel_ids: [targetId],
        precomposed_overlay: false,
        show_story_viewer_list: false,
      });
      const gqlUrl = \`https://www.instagram.com/graphql/query/?query_hash=de8017ee0a7c9c45ec4260735c814e57&variables=\${encodeURIComponent(gqlVars)}\`;
      const res = await fetch(gqlUrl, {
        credentials: 'include',
        headers: igHeaders(),
      });
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('json')) {
        const data = await res.json();
        const normalized = extractHighlightReelPayloadItems(data, targetId, domOwner);
        addDiagLog('HIGHLIGHT', \`Tier2 GraphQL reels_media -> HTTP \${res.status}, items=\${normalized.length}\`);
        if (normalized.length > 0) return normalized;
      } else {
        addDiagLog('HIGHLIGHT', \`Tier2 GraphQL reels_media -> HTTP \${res.status} (ct=\${ct.slice(0, 32) || 'none'})\`);
      }
    } catch (err) {
      addDiagLog('HIGHLIGHT', \`Tier2 GraphQL error: \${err?.message || 'network'}\`);
    }

    // Tier 3: Inline SSR/Relay JSON scripts already embedded in page (preserves full slide list & real title)
    const inlineItems = scanInlineScriptsForHighlight(targetId, domOwner);
    let fallbackSsrItems = [];
    if (inlineItems.length > 0) {
      const ssrMatchesActive =
        downloadAll ||
        !effectiveMediaId ||
        inlineItems.some((it) => it.pk === effectiveMediaId || String(it.id || '').startsWith(effectiveMediaId));
      if (ssrMatchesActive) {
        addDiagLog('HIGHLIGHT', \`Tier3 inline SSR JSON -> items=\${inlineItems.length}\`);
        return inlineItems;
      }
      fallbackSsrItems = inlineItems;
    }

    const knownTitle =
      fallbackSsrItems[0]?.highlightName ||
      fallbackHookItems[0]?.highlightName ||
      \`Highlight_\${targetId}\`;

    // Tier 4: Direct /api/v1/media/<effectiveMediaId>/info/ (from URL or React Fiber activeMediaId)
    if (effectiveMediaId) {
      try {
        const directItems = await fetchMediaInfoById(effectiveMediaId, 'highlight', domOwner);
        addDiagLog('HIGHLIGHT', \`Tier4 media/\${effectiveMediaId}/info -> items=\${directItems.length}\`);
        if (directItems.length > 0) {
          return directItems.map((it) => ({
            ...it,
            category: 'highlight',
            highlightName: it.highlightName || knownTitle,
          }));
        }
      } catch (err) {
        addDiagLog('HIGHLIGHT', \`Tier4 media info error: \${err?.message || 'network'}\`);
      }
    }

    if (fallbackSsrItems.length > 0) {
      addDiagLog('HIGHLIGHT', \`Tier4b fallback SSR -> items=\${fallbackSsrItems.length}\`);
      return fallbackSsrItems;
    }

    if (fallbackHookItems.length > 0) {
      addDiagLog('HIGHLIGHT', \`Tier4c fallback hook -> items=\${fallbackHookItems.length}\`);
      return fallbackHookItems;
    }

    // Tier 5: Centered DOM fallback (direct non-blob <video> or centered <img>)
    return captureVisibleStoryDomFallback(
      'highlight',
      domOwner,
      effectiveMediaId || targetId,
      knownTitle
    );
  }

  function detectActiveUsername() {
    const parts = window.location.pathname.split('/').filter(Boolean);
    if (parts[0] === 'stories' && parts[1] && parts[1] !== 'highlights') {
      return parts[1];
    }
    if (parts[0] && !['p', 'reel', 'reels', 'stories', 'explore', 'direct'].includes(parts[0])) {
      return parts[0];
    }
    const headerLink = document.querySelector('article header a[href^="/"], section header a[href^="/"]');
    return headerLink ? headerLink.getAttribute('href').replace(/\\//g, '') : 'instagram_user';
  }

  function parseStoryUrl(href) {
    const hlMatch = href.match(/\\/stories\\/highlights\\/(\\d+)(?:\\/(\\d+))?/);
    if (hlMatch?.[1]) {
      return { kind: 'highlight', highlightId: hlMatch[1], mediaId: hlMatch[2] || null };
    }
    const storyMatch = href.match(/\\/stories\\/(?!highlights\\/)([^/?#]+)(?:\\/(\\d+))?/);
    if (storyMatch?.[1]) {
      return { kind: 'story', username: storyMatch[1], mediaId: storyMatch[2] || null };
    }
    return null;
  }

  function extractCdnFilenameToken(url) {
    if (!url) return '';
    try {
      const cleanPath = new URL(url).pathname;
      const seg = cleanPath.split('/').filter(Boolean).pop() || '';
      return seg.toLowerCase();
    } catch {
      return '';
    }
  }

  function resolveActiveSlideIndexFromRatios(ratios) {
    if (!Array.isArray(ratios) || ratios.length === 0) return -1;
    for (let i = 0; i < ratios.length; i++) {
      const r = ratios[i];
      if (r > 0.01 && r < 0.995) return i;
    }
    let completed = 0;
    for (let i = 0; i < ratios.length; i++) {
      if (ratios[i] >= 0.995) completed++;
      else break;
    }
    return Math.min(completed, ratios.length - 1);
  }

  // Mendeteksi indeks slide aktif Story/Highlight dari progress bar di bagian atas pemutar Instagram Web
  function detectActiveSlideIndexFromDom(expectedCount) {
    if (!expectedCount || expectedCount <= 1) return 0;
    const maxTop = Math.max(180, window.innerHeight * 0.28);
    const candidates = Array.from(document.querySelectorAll('section div, div[role="dialog"] div, main div'));

    for (const container of candidates) {
      if (container.children.length !== expectedCount) continue;
      const rect = container.getBoundingClientRect();
      if (rect.top < 0 || rect.top > maxTop || rect.width < 120 || rect.height <= 0 || rect.height > 24) {
        continue;
      }

      const tracks = Array.from(container.children);
      let validTracks = true;
      const ratios = [];

      for (const track of tracks) {
        const tRect = track.getBoundingClientRect();
        if (tRect.width < 4 || tRect.height <= 0 || tRect.height > 14) {
          validTracks = false;
          break;
        }
        const inner = track.firstElementChild;
        if (!inner) {
          ratios.push(0);
          continue;
        }
        const iRect = inner.getBoundingClientRect();
        const visLeft = Math.max(tRect.left, Math.min(tRect.right, iRect.left));
        const visRight = Math.max(tRect.left, Math.min(tRect.right, iRect.right));
        const ratio = Math.max(0, Math.min(1, (visRight - visLeft) / tRect.width));
        ratios.push(ratio);
      }

      if (!validTracks) continue;
      if (ratios.some((r) => r > 0.01)) {
        return resolveActiveSlideIndexFromRatios(ratios);
      }
    }

    return -1;
  }

  function pickCurrentStorySlide(items, activeMediaId) {
    if (!items || items.length === 0) return [];

    // 1. Cocokkan media_id persis dari URL (Story dengan angka ID)
    if (activeMediaId) {
      const exact = items.find(
        (it) => it.pk === activeMediaId || String(it.id).startsWith(activeMediaId)
      );
      if (exact) return [exact];
    }

    // 2. Cocokkan token nama file CDN gambar/poster yang sedang tampil di layar Highlight/Story
    const visibleImg = findVisibleStoryImage();
    const visibleToken = extractCdnFilenameToken(visibleImg?.currentSrc || visibleImg?.src || '');
    if (visibleToken) {
      const matchedByDom = items.find((it) => {
        const thumbToken = extractCdnFilenameToken(it.thumbnailUrl);
        const mediaToken = extractCdnFilenameToken(it.url);
        return (thumbToken && thumbToken === visibleToken) || (mediaToken && mediaToken === visibleToken);
      });
      if (matchedByDom) return [matchedByDom];
    }

    // 3. Deteksi indeks slide aktif dari progress bar atas (akurat untuk Highlight video/foto)
    const activeIndex = detectActiveSlideIndexFromDom(items.length);
    if (activeIndex >= 0 && activeIndex < items.length) {
      return [items[activeIndex]];
    }

    return [items[0]];
  }

  function parseSavedPageUrl(href) {
    const colMatch = href.match(/instagram\\.com\\/([^/?#]+)\\/saved\\/(?!all-posts\\/?$)[^/?#]+\\/(\\d+)/i);
    if (colMatch?.[1] && colMatch?.[2]) {
      return { username: colMatch[1], collectionId: colMatch[2], isAllPosts: false };
    }
    const allMatch = href.match(/instagram\\.com\\/([^/?#]+)\\/saved(?:\\/all-posts)?\\/?(?:[?#]|$)/i);
    if (allMatch?.[1]) {
      return { username: allMatch[1], collectionId: null, isAllPosts: true };
    }
    return null;
  }

  async function fetchSavedPosts(savedTarget, maxPosts = 20, onProgress = null) {
    stopScrollRequested = false;
    const limit = Number(maxPosts) > 0 ? Number(maxPosts) : Infinity;
    const collectedMedia = [];
    let postCount = 0;
    let nextMaxId = '';
    let moreAvailable = true;

    const baseEndpoint = savedTarget?.collectionId
      ? \`https://www.instagram.com/api/v1/feed/collection/\${encodeURIComponent(savedTarget.collectionId)}/posts/\`
      : 'https://www.instagram.com/api/v1/feed/saved/posts/';

    while (!stopScrollRequested && moreAvailable && postCount < limit) {
      const url = nextMaxId
        ? \`\${baseEndpoint}?max_id=\${encodeURIComponent(nextMaxId)}\`
        : baseEndpoint;
      try {
        const res = await fetch(url, { credentials: 'include', headers: igHeaders() });
        if (!res.ok) break;
        const data = await res.json();
        const batch = Array.isArray(data?.items) ? data.items : [];
        if (batch.length === 0) break;

        for (const entry of batch) {
          if (postCount >= limit || stopScrollRequested) break;
          const rawMedia = entry?.media || entry;
          // Keep real Instagram content category ('post' or 'reel'), never a separate 'saved' folder
          const normalized = normalizeIgMediaPayload(rawMedia, null);
          if (normalized.length > 0) {
            collectedMedia.push(...normalized);
            postCount++;
          }
        }

        const scanPayload = {
          phase: 'saved',
          postsFound: postCount,
          mediaFound: collectedMedia.length,
          limit: Number.isFinite(limit) ? limit : 0,
        };
        if (typeof onProgress === 'function') {
          try {
            onProgress(scanPayload);
          } catch {
            // Ignore progress UI callback errors
          }
        }
        chrome.runtime.sendMessage({
          type: 'RUSTY_SQUIRREL_SCAN_PROGRESS',
          ...scanPayload,
        });

        moreAvailable = Boolean(data?.more_available && data?.next_max_id);
        nextMaxId = data?.next_max_id || '';
        if (moreAvailable && postCount < limit) await sleep(600);
      } catch {
        break;
      }
    }

    if (collectedMedia.length > 0) {
      return {
        username: savedTarget?.username || detectActiveUsername(),
        postCount,
        items: collectedMedia,
      };
    }

    // Cadangan DOM auto-scroll bila endpoint feed/saved/posts dibatasi
    return autoScrollCollectProfile(Number.isFinite(limit) ? limit : 0, null, onProgress);
  }

  function hasSavedCollectionMembership(savedCollectionIds, activeCollectionId) {
    if (String(activeCollectionId || '').trim().length > 0) return true;
    if (!Array.isArray(savedCollectionIds)) return false;
    return savedCollectionIds.some((id) => String(id ?? '').trim().length > 0);
  }

  function groupItemsByParentPost(items) {
    const map = new Map();
    for (const item of items || []) {
      const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
      if (!pid) continue;
      const existing = map.get(pid);
      const itemInCollection = Boolean(
        item.inCollection || hasSavedCollectionMembership(item.savedCollectionIds, null)
      );
      if (existing) {
        existing.items.push(item);
        if (!existing.shortcode && item.shortcode) existing.shortcode = item.shortcode;
        if (!existing.fullMediaId && item.fullMediaId) existing.fullMediaId = item.fullMediaId;
        if (itemInCollection) existing.inCollection = true;
      } else {
        map.set(pid, {
          parentMediaId: pid,
          fullMediaId: String(item.fullMediaId || pid),
          shortcode: String(item.shortcode || ''),
          inCollection: itemInCollection,
          items: [item],
        });
      }
    }
    return Array.from(map.values());
  }

  function isVideoOnlyPostGroup(items) {
    if (!Array.isArray(items) || items.length === 0) return false;
    return items.every((item) => String(item?.format || '').toLowerCase() === 'video');
  }

  function partitionVideoOnlyGroups(groups, skipVideoOnly) {
    const safeGroups = Array.isArray(groups) ? groups : [];
    if (!skipVideoOnly) {
      return {
        keptGroups: [...safeGroups],
        skippedGroups: [],
        keptItems: safeGroups.flatMap((g) => g.items),
        skippedPostsCount: 0,
        skippedFilesCount: 0,
      };
    }
    const keptGroups = [];
    const skippedGroups = [];
    const keptItems = [];
    let skippedFilesCount = 0;
    for (const group of safeGroups) {
      if (isVideoOnlyPostGroup(group.items)) {
        skippedGroups.push(group);
        skippedFilesCount += group.items.length;
      } else {
        keptGroups.push(group);
        keptItems.push(...group.items);
      }
    }
    return {
      keptGroups,
      skippedGroups,
      keptItems,
      skippedPostsCount: skippedGroups.length,
      skippedFilesCount,
    };
  }

  function isUnsaveApiResponseOk(status, contentType, bodyText) {
    if (status < 200 || status >= 300) return false;
    if (String(contentType || '').toLowerCase().includes('text/html')) return false;
    const trimmed = String(bodyText || '').trim();
    if (!trimmed) return true;
    if (trimmed.startsWith('<')) return false;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed?.status === 'ok') return true;
      if (parsed?.status === 'fail') return false;
      if (Array.isArray(parsed?.errors) && parsed.errors.length > 0) return false;
      return Boolean(parsed?.data);
    } catch {
      return false;
    }
  }

  function getSvgAccessibleLabel(svg) {
    if (!svg) return '';
    const direct = svg.getAttribute('aria-label') || '';
    if (direct) return direct.trim();
    const titleEl = svg.querySelector('title');
    return (titleEl?.textContent || '').trim();
  }

  function isBookmarkSvgGeometry(svg) {
    if (!svg) return false;
    const poly = svg.querySelector('polygon');
    if (poly) {
      const pts = String(poly.getAttribute('points') || '');
      if (pts.includes('13.44') || (pts.includes('20 21') && pts.includes('4 21'))) {
        return true;
      }
    }
    const pathEl = svg.querySelector('path');
    if (pathEl) {
      const d = String(pathEl.getAttribute('d') || '');
      if (
        d.startsWith('M20 22') ||
        d.includes('14.815') ||
        d.includes('14.82') ||
        d.includes('13.44') ||
        (d.includes('20 21') && d.includes('4 21'))
      ) {
        return true;
      }
    }
    return false;
  }

  function hasBookmarkLabel(svg) {
    const label = getSvgAccessibleLabel(svg).toLowerCase();
    return /^(remove|hapus|unsave|unsaved|save|simpan|bookmark|tersimpan|hapus dari tersimpan|hapus dari yang disimpan|remove from saved|save to collection|simpan ke koleksi|batalkan simpan)$/.test(
      label
    );
  }

  function isBookmarkSavedControl(btn) {
    const svg = btn?.querySelector?.('svg');
    if (!svg) return false;
    const label = getSvgAccessibleLabel(svg).toLowerCase();
    if (
      /^(remove|hapus|unsave|unsaved|tersimpan|hapus dari tersimpan|hapus dari yang disimpan|remove from saved|batalkan simpan)$/.test(
        label
      )
    ) {
      return true;
    }
    if (/^(save|simpan|save to collection|simpan ke koleksi)$/.test(label)) {
      return false;
    }
    // Geometric check on Instagram Bookmark SVG: unsaved uses <polygon fill="none">, saved uses filled <path>
    const hasHollowPolygon = Boolean(svg.querySelector('polygon[fill="none"]'));
    if (hasHollowPolygon) return false;
    const pathEl = svg.querySelector('path');
    if (pathEl && pathEl.getAttribute('fill') !== 'none') return true;
    return false;
  }

  function describeSvgControl(btn) {
    const svg = btn?.querySelector?.('svg');
    const label = getSvgAccessibleLabel(svg) || '(no-label)';
    const poly = svg?.querySelector('polygon');
    const pathEl = svg?.querySelector('path');
    const shape = poly
      ? \`polygon(fill=\${poly.getAttribute('fill') || 'def'})\`
      : pathEl
      ? \`path(fill=\${pathEl.getAttribute('fill') || 'def'},d=\${String(pathEl.getAttribute('d') || '').slice(0, 14)})\`
      : 'other';
    const x = Math.round(btn.getBoundingClientRect().left);
    return \`"\${label}"[\${shape}@x=\${x}]\`;
  }

  function findActivePostDialog() {
    const dialogs = Array.from(document.querySelectorAll('div[role="dialog"]')).filter((d) => {
      const r = d.getBoundingClientRect();
      if (r.width < 300 || r.height < 260) return false;
      // Exclude small confirmation modals ("Remove From Saved and Collections?") that lack post media/action sections
      const hasPostStructure = Boolean(
        d.querySelector('article, section, img, video') ||
          Array.from(d.querySelectorAll('svg')).some((svg) => isBookmarkSvgGeometry(svg))
      );
      return hasPostStructure;
    });
    if (dialogs.length === 0) return null;
    // Pick the topmost/latest post modal dialog
    return dialogs[dialogs.length - 1];
  }

  function pickUnsaveConfirmButtonIndex(labels) {
    const normalized = (labels || []).map((l) =>
      String(l || '').trim().replace(/\\s+/g, ' ').toLowerCase()
    );
    const cancelRe = /^(cancel|batal|close|tutup|kembali|back)$/;
    const fullRemoveRe =
      /^(remove|hapus|unsave|remove from saved|remove from all|remove from saved and collections|hapus dari tersimpan|hapus dari yang disimpan|hapus dari semua)$/;
    const collectionOnlyRe = /^(remove from collection|hapus dari koleksi)$/;

    // Priority 1: Full unsave ("Remove" / "Hapus") removes from Saved AND all Collections
    for (let i = 0; i < normalized.length; i++) {
      const txt = normalized[i];
      if (!txt || cancelRe.test(txt)) continue;
      if (fullRemoveRe.test(txt)) return i;
    }

    // Priority 2: Collection-only removal ONLY if no full-unsave button is present
    for (let i = 0; i < normalized.length; i++) {
      const txt = normalized[i];
      if (!txt || cancelRe.test(txt)) continue;
      if (collectionOnlyRe.test(txt)) return i;
    }

    return -1;
  }

  function decideUnsaveConfirmAction(labels, skipCollectionUnsave) {
    const normalized = (labels || []).map((l) =>
      String(l || '').trim().replace(/\\s+/g, ' ').toLowerCase()
    );
    const cancelRe = /^(cancel|batal|close|tutup|kembali|back)$/;
    if (skipCollectionUnsave) {
      const cancelIdx = normalized.findIndex((txt) => cancelRe.test(txt));
      return { action: 'cancel_keep_saved', buttonIndex: cancelIdx };
    }
    const confirmIdx = pickUnsaveConfirmButtonIndex(labels);
    if (confirmIdx >= 0) {
      return { action: 'confirm', buttonIndex: confirmIdx };
    }
    return { action: 'none', buttonIndex: -1 };
  }

  function findUnsaveConfirmDialog(postDialog) {
    const dialogs = Array.from(document.querySelectorAll('div[role="dialog"]')).filter((d) => {
      if (postDialog && (d === postDialog || d.contains(postDialog))) return false;
      const r = d.getBoundingClientRect();
      return r.width >= 200 && r.height >= 90;
    });

    for (let i = dialogs.length - 1; i >= 0; i--) {
      const d = dialogs[i];
      const rawButtons = Array.from(d.querySelectorAll('button, [role="button"]')).filter((b) => {
        const r = b.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return false;
        const txt = String(b.textContent || '').trim();
        return txt.length > 0 && txt.length <= 60;
      });
      // Keep innermost clickable controls so nested wrappers don't duplicate labels
      const buttons = rawButtons.filter(
        (b) => !rawButtons.some((other) => other !== b && b.contains(other))
      );
      if (buttons.length === 0) continue;

      const labels = buttons.map((b) => String(b.textContent || '').trim().replace(/\\s+/g, ' '));
      const pickedIdx = pickUnsaveConfirmButtonIndex(labels);
      if (pickedIdx < 0) continue;

      const dialogText = String(d.textContent || '').toLowerCase();
      const hasCancel = labels.some((l) => /^(cancel|batal)$/i.test(l));
      const looksLikeSavedConfirm =
        hasCancel ||
        /saved|collection|tersimpan|koleksi|remove from|hapus dari/.test(dialogText);
      if (!looksLikeSavedConfirm) continue;

      const cancelIdx = labels.findIndex((l) => /^(cancel|batal|close|tutup|kembali|back)$/i.test(l));
      return {
        dialog: d,
        button: buttons[pickedIdx],
        cancelButton: cancelIdx >= 0 ? buttons[cancelIdx] : null,
        buttons,
        label: labels[pickedIdx],
        allLabels: labels,
      };
    }

    return null;
  }

  async function dismissUnsaveConfirmDialog(confirm, postDialog) {
    if (!confirm) return;
    if (confirm.cancelButton) {
      triggerSingleReactClick(confirm.cancelButton);
    } else {
      dispatchEscapeKey();
    }
    const deadline = Date.now() + 1400;
    let checks = 0;
    while (checks < 2 || Date.now() < deadline) {
      await sleep(110);
      checks++;
      if (!findUnsaveConfirmDialog(postDialog || null)) return;
    }
    dispatchEscapeKey();
    await sleep(160);
  }

  function sortInnermostControls(list) {
    return [...list].sort((a, b) => {
      const descDiff = a.querySelectorAll('*').length - b.querySelectorAll('*').length;
      if (descDiff !== 0) return descDiff;
      const aIsBtn = a.tagName === 'BUTTON' ? 0 : 1;
      const bIsBtn = b.tagName === 'BUTTON' ? 0 : 1;
      return aIsBtn - bIsBtn;
    });
  }

  // Locates ONLY the exact 4-icon Action Bar <section> (Like / Comment / Share / Bookmark)
  // and returns matching Bookmark controls ordered INNERMOST-first so nested wrappers never swallow the click.
  function findBookmarkCandidatesInDialog(dialog, shouldLog = false) {
    if (!dialog) return [];

    const actionNeighborRegex = /^(like|unlike|suka|batal suka|comment|komentari|komentar|share|share post|bagikan|bagikan postingan)$/i;

    // 1. Find innermost <section> that has 3..9 native SVGs, NO <form>/<textarea>, and contains Like/Comment/Share or Bookmark SVG
    const candidateSections = Array.from(dialog.querySelectorAll('section'))
      .filter((sec) => {
        if (sec.querySelector('form, textarea')) return false;
        const svgs = Array.from(sec.querySelectorAll('svg')).filter(
          (svg) => !svg.closest('[data-rusty-squirrel-btn="1"]')
        );
        if (svgs.length < 3 || svgs.length > 9) return false;
        return svgs.some(
          (svg) => actionNeighborRegex.test(getSvgAccessibleLabel(svg)) || isBookmarkSvgGeometry(svg)
        );
      })
      .sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length);

    const actionSection = candidateSections[0] || null;
    if (actionSection) {
      const controls = Array.from(actionSection.querySelectorAll('button, [role="button"]')).filter(
        (b) => !b.dataset?.rustySquirrelBtn && b.querySelector('svg') && b.getBoundingClientRect().width > 0
      );

      if (shouldLog) {
        addDiagLog(
          'UNSAVE:DOM',
          \`ActionSection found (candidates=\${candidateSections.length}, controls=\${controls.length}): \${controls.map((c) => \`\${c.tagName}:\${describeSvgControl(c)}\`).join(' | ')}\`
        );
      }

      // Priority A: unmistakable Instagram Bookmark ribbon geometry (all nested controls, innermost first)
      const byGeom = sortInnermostControls(
        controls.filter((b) => isBookmarkSvgGeometry(b.querySelector('svg')))
      );
      if (byGeom.length > 0) return byGeom;

      // Priority B: explicit Bookmark aria-label inside the Action Bar (innermost first)
      const byLabel = sortInnermostControls(
        controls.filter((b) => hasBookmarkLabel(b.querySelector('svg')))
      );
      if (byLabel.length > 0) return byLabel;

      // Priority C: rightmost icon inside the exact Action Bar row
      if (controls.length >= 3) {
        const sortedByRight = [...controls].sort(
          (a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right
        );
        return [sortedByRight[0]];
      }
    }

    // 2. Fallback across dialog ONLY if unmistakable Bookmark SVG geometry is found (never guesses random buttons!)
    const dialogBtns = Array.from(dialog.querySelectorAll('button, [role="button"]')).filter(
      (b) => !b.dataset?.rustySquirrelBtn && b.querySelector('svg') && !b.closest('form')
    );
    const geomMatches = sortInnermostControls(
      dialogBtns.filter((b) => isBookmarkSvgGeometry(b.querySelector('svg')))
    );
    if (shouldLog) {
      addDiagLog(
        'UNSAVE:DOM',
        \`Fallback dialog scan (actionSection=\${Boolean(actionSection)}, totalBtns=\${dialogBtns.length}, geomMatches=\${geomMatches.length})\`
      );
    }
    return geomMatches;
  }

  function findBookmarkButtonInDialog(dialog, shouldLog = false) {
    const candidates = findBookmarkCandidatesInDialog(dialog, shouldLog);
    return candidates[0] || null;
  }

  // Fires pointer + mouse down/up followed by ONE native click() so React 18 handlers trigger without double-toggling
  function triggerSingleReactClick(el) {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const clientX = Math.round(rect.left + rect.width / 2);
    const clientY = Math.round(rect.top + rect.height / 2);
    const common = { bubbles: true, cancelable: true, view: window, clientX, clientY, button: 0 };
    try {
      el.focus?.({ preventScroll: true });
    } catch {
      // Ignore focus errors
    }
    try {
      el.dispatchEvent(new PointerEvent('pointerdown', { ...common, pointerId: 1, pointerType: 'mouse' }));
      el.dispatchEvent(new MouseEvent('mousedown', common));
      el.dispatchEvent(new PointerEvent('pointerup', { ...common, pointerId: 1, pointerType: 'mouse' }));
      el.dispatchEvent(new MouseEvent('mouseup', common));
    } catch {
      // Ignore PointerEvent fallback issues
    }
    el.click();
  }

  function countVisibleDialogs() {
    return Array.from(document.querySelectorAll('div[role="dialog"]')).filter((d) => {
      if (d.id === DOCK_ID || d.closest(\`#\${DOCK_ID}\`)) return false;
      const r = d.getBoundingClientRect();
      return r.width >= 100 && r.height >= 60;
    }).length;
  }

  function findVisibleCloseButton() {
    const svgs = Array.from(document.querySelectorAll('svg'));
    for (const svg of svgs) {
      if (svg.closest(\`#\${DOCK_ID}\`)) continue;
      const label = getSvgAccessibleLabel(svg).toLowerCase();
      if (label !== 'close' && label !== 'tutup') continue;
      const btn = svg.closest('button, [role="button"]') || svg.parentElement;
      if (!btn) continue;
      const r = btn.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const inDialog = Boolean(btn.closest('div[role="dialog"]'));
      const isBackdropCornerX =
        r.top >= 0 && r.top <= 130 && r.right >= Math.max(200, window.innerWidth - 160);
      if (inDialog || isBackdropCornerX) {
        return btn;
      }
    }
    return null;
  }

  function hasStrayModalOverlay(startedUrl) {
    if (findActivePostDialog()) return true;
    if (countVisibleDialogs() > 0) return true;
    if (findVisibleCloseButton()) return true;
    if (startedUrl && window.location.href !== startedUrl) return true;
    return false;
  }

  function dispatchEscapeKey() {
    const evtInit = { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true };
    try {
      document.dispatchEvent(new KeyboardEvent('keydown', evtInit));
      window.dispatchEvent(new KeyboardEvent('keydown', evtInit));
      document.dispatchEvent(new KeyboardEvent('keyup', evtInit));
    } catch {
      // Ignore KeyboardEvent errors
    }
  }

  async function closeNativePostModal(startedUrl) {
    // 1. Dismiss any confirmation dialog first if still visible
    const strayConfirm = findUnsaveConfirmDialog(null);
    if (strayConfirm) {
      const cancelBtn = Array.from(
        strayConfirm.dialog.querySelectorAll('button, [role="button"]')
      ).find((b) => /^(cancel|batal)$/i.test(String(b.textContent || '').trim()));
      if (cancelBtn) triggerSingleReactClick(cancelBtn);
      else dispatchEscapeKey();
      await sleep(160);
    }

    if (!hasStrayModalOverlay(startedUrl)) return;

    // 2. Click Close/Tutup button (works for both standard modals and Ad/Sponsored Reel overlays) or press Escape
    const closeBtn = findVisibleCloseButton();
    if (closeBtn) {
      triggerSingleReactClick(closeBtn);
    } else {
      dispatchEscapeKey();
    }

    // 3. Wall-clock deadline wait (never hangs for 15s when browser throttles background tab timers)
    const closeDeadline = Date.now() + 1400;
    let polls = 0;
    while (polls < 2 || Date.now() < closeDeadline) {
      await sleep(120);
      polls++;
      if (!hasStrayModalOverlay(startedUrl)) return;
    }

    // 4. Hard recovery: send Escape + history.back() if overlay or URL drift still remains
    dispatchEscapeKey();
    const stillCloseBtn = findVisibleCloseButton();
    if (stillCloseBtn) {
      triggerSingleReactClick(stillCloseBtn);
    }
    if (startedUrl && window.location.href !== startedUrl) {
      window.history.back();
    }
    const recoveryDeadline = Date.now() + 1200;
    let recoveryPolls = 0;
    while (recoveryPolls < 2 || Date.now() < recoveryDeadline) {
      await sleep(140);
      recoveryPolls++;
      if (!hasStrayModalOverlay(startedUrl)) return;
    }

    addDiagLog(
      'UNSAVE:DOM',
      \`Overlay cleanup finished (dialogs=\${countVisibleDialogs()}, closeBtn=\${Boolean(findVisibleCloseButton())}, path="\${window.location.pathname}")\`
    );
  }

  function markSavedTileUnsaved(shortcode) {
    if (!shortcode) return;
    const safePrefix = String(shortcode).slice(0, 11);
    const links = Array.from(document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]'));
    for (const link of links) {
      if (link.href.includes(\`/\${safePrefix}\`)) {
        link.style.opacity = '0.35';
        link.style.transition = 'opacity 0.25s ease';
      }
    }
  }

  function querySavedTileLink(safePrefix) {
    return (
      Array.from(document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]')).find((a) =>
        a.href.includes(\`/\${safePrefix}\`)
      ) || null
    );
  }

  // Auto-scrolls Instagram's /saved/ infinite grid when batching >30 posts so tiles 31..100+ render into DOM
  async function findOrScrollToSavedTile(shortcode) {
    const safePrefix = String(shortcode || '').slice(0, 11);
    if (!safePrefix) return { tile: null, scrolled: false };

    const immediate = querySavedTileLink(safePrefix);
    if (immediate) return { tile: immediate, scrolled: false, scrollSteps: 0 };

    const maxSteps = 14;
    const maxStagnant = 3;
    let stagnantSteps = 0;

    for (let step = 1; step <= maxSteps; step++) {
      if (stopScrollRequested) break;
      const beforeHeight = document.body.scrollHeight;
      const beforeLinks = document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]').length;

      window.scrollBy(0, Math.max(window.innerHeight * 0.9, 850));
      await sleep(750);

      const found = querySavedTileLink(safePrefix);
      if (found) {
        return { tile: found, scrolled: true, scrollSteps: step };
      }

      const afterHeight = document.body.scrollHeight;
      const afterLinks = document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]').length;
      if (afterHeight <= beforeHeight && afterLinks <= beforeLinks) {
        stagnantSteps++;
        if (stagnantSteps >= maxStagnant) break;
      } else {
        stagnantSteps = 0;
      }
    }

    return { tile: null, scrolled: true, scrollSteps: maxSteps };
  }

  // Layer 3 Fallback: triggers Instagram's own live Polaris GraphQL mutation via native post modal Bookmark click
  async function unsaveViaNativePostModal(shortcode, opts = {}) {
    if (!shortcode) return { ok: false, skippedCollection: false, detail: 'empty shortcode' };
    const safePrefix = String(shortcode).slice(0, 11);
    const skipCollectionUnsave = Boolean(opts?.skipCollectionUnsave);

    // Pre-flight cleanup: if a previous post (e.g. Sponsored/Ad Reel or background tab) left a stray overlay or drifted URL, clear it first
    if (!parseSavedPageUrl(window.location.href) && /^\\/(?:[^/]+\\/)?(?:p|reel)\\//.test(window.location.pathname)) {
      addDiagLog('UNSAVE:DOM', \`Pre-flight: restoring Saved page from drifted route "\${window.location.pathname}"\`);
      window.history.back();
      const backDeadline = Date.now() + 1500;
      while (Date.now() < backDeadline && !parseSavedPageUrl(window.location.href)) {
        await sleep(150);
      }
    }
    if (hasStrayModalOverlay('')) {
      addDiagLog('UNSAVE:DOM', 'Pre-flight: clearing stray overlay before next post');
      await closeNativePostModal('');
    }

    const { tile: tileLink, scrolled, scrollSteps } = await findOrScrollToSavedTile(safePrefix);
    if (!tileLink) {
      addDiagLog('UNSAVE:DOM', \`FAILED sc=\${safePrefix}: Tile link not in DOM even after scrolling grid\`);
      return { ok: false, skippedCollection: false, detail: 'tile not in DOM' };
    }

    const startedUrl = window.location.href;
    const savedScrollY = window.scrollY;
    try {
      tileLink.scrollIntoView({ block: 'center', behavior: 'instant' });
    } catch {
      // Ignore scrollIntoView errors
    }
    tileLink.click();

    // Wall-clock deadline (max ~4.5s even when browser throttles background tabs to 1s/tick)
    let dialog = null;
    let bookmarkBtn = null;
    const openDeadline = Date.now() + 4500;
    let openAttempts = 0;
    while (openAttempts < 3 || Date.now() < openDeadline) {
      await sleep(130);
      openAttempts++;
      dialog = findActivePostDialog();
      if (dialog) {
        bookmarkBtn = findBookmarkButtonInDialog(dialog, false);
        if (bookmarkBtn) break;
      }
      if (stopScrollRequested) break;
    }

    if (!dialog) {
      addDiagLog(
        'UNSAVE:DOM',
        \`FAILED sc=\${safePrefix}: Modal dialog did not appear (dialogs=\${countVisibleDialogs()}, closeBtn=\${Boolean(findVisibleCloseButton())}, path="\${window.location.pathname}", hidden=\${document.hidden})\`
      );
      await closeNativePostModal(startedUrl);
      if (!scrolled) window.scrollTo(0, savedScrollY);
      return { ok: false, skippedCollection: false, detail: 'modal did not open' };
    }

    // Wait briefly for modal animation & React hydration to settle before clicking
    await sleep(320);

    // Keep logs compact on success; only dump full Action Bar controls if Bookmark lookup or verification fails
    const candidates = findBookmarkCandidatesInDialog(dialog, false);
    bookmarkBtn = candidates[0] || null;

    if (!bookmarkBtn) {
      findBookmarkCandidatesInDialog(dialog, true);
      addDiagLog('UNSAVE:DOM', \`FAILED sc=\${safePrefix}: No safe Bookmark button found in modal — aborted click safely\`);
      await closeNativePostModal(startedUrl);
      if (!scrolled) window.scrollTo(0, savedScrollY);
      return { ok: false, skippedCollection: false, detail: 'bookmark button missing' };
    }

    const savedBefore = isBookmarkSavedControl(bookmarkBtn);

    // If already unsaved, count as success without accidentally re-saving it
    if (!savedBefore) {
      await closeNativePostModal(startedUrl);
      if (!scrolled) window.scrollTo(0, savedScrollY);
      return { ok: true, skippedCollection: false, detail: 'already-unsaved' };
    }

    let verifiedUnsaved = false;
    let skippedCollection = false;
    let confirmClicked = false;
    let lastConfirmLabel = '';
    let verifiedMs = 0;
    const tryTargets = candidates.slice(0, 2);

    for (let tIdx = 0; tIdx < tryTargets.length && !verifiedUnsaved && !confirmClicked && !skippedCollection; tIdx++) {
      const targetEl = tryTargets[tIdx];
      const clickStartedAt = Date.now();
      triggerSingleReactClick(targetEl);

      let verifyDeadline = Date.now() + (tIdx === 0 ? 1800 : 2200);
      let checkCount = 0;
      while (checkCount < 2 || Date.now() < verifyDeadline) {
        await sleep(140);
        checkCount++;

        // Handle Instagram's 2-click "Remove From Saved and Collections?" confirmation modal
        if (!confirmClicked && !skippedCollection) {
          const confirm = findUnsaveConfirmDialog(dialog);
          if (confirm) {
            const decision = decideUnsaveConfirmAction(confirm.allLabels, skipCollectionUnsave);
            if (decision.action === 'cancel_keep_saved') {
              skippedCollection = true;
              await dismissUnsaveConfirmDialog(confirm, dialog);
              break;
            }
            confirmClicked = true;
            lastConfirmLabel = confirm.label;
            const confirmTargetBtn =
              decision.buttonIndex >= 0 && confirm.buttons?.[decision.buttonIndex]
                ? confirm.buttons[decision.buttonIndex]
                : confirm.button;
            triggerSingleReactClick(confirmTargetBtn);
            // Extend wall-clock deadline so Instagram can close confirm modal and flip Bookmark -> Save
            verifyDeadline = Math.max(verifyDeadline, Date.now() + 2600);
            continue;
          }
        }

        const activeDialog = findActivePostDialog();
        if (confirmClicked && !activeDialog && !findUnsaveConfirmDialog(null)) {
          await sleep(140);
          if (!findActivePostDialog()) {
            verifiedUnsaved = true;
            verifiedMs = Date.now() - clickStartedAt;
            break;
          }
        }

        const currentBtn = findBookmarkButtonInDialog(activeDialog || dialog, false) || targetEl;
        if (!isBookmarkSavedControl(currentBtn)) {
          verifiedUnsaved = true;
          verifiedMs = Date.now() - clickStartedAt;
          break;
        }
      }
    }

    if (!verifiedUnsaved && !skippedCollection) {
      findBookmarkCandidatesInDialog(dialog, true);
      const activeDialog = findActivePostDialog();
      const afterBtn = findBookmarkButtonInDialog(activeDialog || dialog, false) || bookmarkBtn;
      addDiagLog(
        'UNSAVE:DOM',
        \`FAILED sc=\${safePrefix}: Bookmark did NOT flip after click -> after=\${describeSvgControl(afterBtn)} savedAfter=\${isBookmarkSavedControl(afterBtn)} confirmClicked=\${confirmClicked}\`
      );
    }

    await closeNativePostModal(startedUrl);
    if (!scrolled) window.scrollTo(0, savedScrollY);
    if (skippedCollection) {
      return { ok: false, skippedCollection: true, detail: 'in-collection (2-click confirm cancelled)' };
    }
    const notes = [];
    if (scrollSteps > 0) notes.push(\`scroll \${scrollSteps}x\`);
    if (confirmClicked && lastConfirmLabel) notes.push(\`confirm "\${lastConfirmLabel}"\`);
    if (verifiedMs > 0) notes.push(\`\${verifiedMs}ms\`);
    return { ok: verifiedUnsaved, skippedCollection: false, detail: notes.join(', ') };
  }

  // In-place modal unsave for Controlled Cleanup Mode (Y key) — keeps the post modal open so Next can be clicked immediately
  async function unsaveActivePostModalInPlace(dialog, opts = {}) {
    if (!dialog) return { ok: false, skippedCollection: false, detail: 'no open modal' };
    const skipCollectionUnsave = Boolean(opts?.skipCollectionUnsave);
    if (skipCollectionUnsave && opts?.inCollection) {
      return { ok: false, skippedCollection: true, detail: 'in-collection (metadata)' };
    }

    const candidates = findBookmarkCandidatesInDialog(dialog, false);
    const bookmarkBtn = candidates[0] || null;
    if (!bookmarkBtn) {
      return { ok: false, skippedCollection: false, detail: 'bookmark button missing' };
    }
    if (!isBookmarkSavedControl(bookmarkBtn)) {
      return { ok: true, skippedCollection: false, detail: 'already-unsaved' };
    }

    let verifiedUnsaved = false;
    let skippedCollection = false;
    let confirmClicked = false;
    let lastConfirmLabel = '';
    const tryTargets = candidates.slice(0, 2);

    for (let tIdx = 0; tIdx < tryTargets.length && !verifiedUnsaved && !confirmClicked && !skippedCollection; tIdx++) {
      const targetEl = tryTargets[tIdx];
      triggerSingleReactClick(targetEl);
      let verifyDeadline = Date.now() + (tIdx === 0 ? 1800 : 2200);
      let checks = 0;
      while (checks < 2 || Date.now() < verifyDeadline) {
        await sleep(120);
        checks++;
        if (!confirmClicked && !skippedCollection) {
          const confirm = findUnsaveConfirmDialog(dialog);
          if (confirm) {
            const decision = decideUnsaveConfirmAction(confirm.allLabels, skipCollectionUnsave);
            if (decision.action === 'cancel_keep_saved') {
              skippedCollection = true;
              await dismissUnsaveConfirmDialog(confirm, dialog);
              break;
            }
            confirmClicked = true;
            lastConfirmLabel = confirm.label;
            const confirmTargetBtn =
              decision.buttonIndex >= 0 && confirm.buttons?.[decision.buttonIndex]
                ? confirm.buttons[decision.buttonIndex]
                : confirm.button;
            triggerSingleReactClick(confirmTargetBtn);
            verifyDeadline = Math.max(verifyDeadline, Date.now() + 2400);
            continue;
          }
        }
        const activeDialog = findActivePostDialog();
        if (confirmClicked && !activeDialog && !findUnsaveConfirmDialog(null)) {
          verifiedUnsaved = true;
          break;
        }
        const currentBtn = findBookmarkButtonInDialog(activeDialog || dialog, false) || targetEl;
        if (!isBookmarkSavedControl(currentBtn)) {
          verifiedUnsaved = true;
          break;
        }
      }
    }

    if (skippedCollection) {
      return { ok: false, skippedCollection: true, detail: 'in-collection (kept saved)' };
    }
    if (verifiedUnsaved && opts?.shortcode) {
      markSavedTileUnsaved(opts.shortcode);
    }
    return {
      ok: verifiedUnsaved,
      skippedCollection: false,
      detail: confirmClicked && lastConfirmLabel ? \`confirm "\${lastConfirmLabel}"\` : 'modal-direct',
    };
  }

  function classifySavedReviewKeyEvent(input) {
    if (!input.reviewActive || input.batchRunning || input.hasModifier || input.isRepeat) {
      return 'ignore';
    }
    const normalizedKey = String(input.key || '').trim().toLowerCase();
    if (normalizedKey === 'escape') return 'exit';
    if (input.isEditableTarget || input.busy) return 'ignore';
    if (input.reachedEnd && (normalizedKey === 'y' || normalizedKey === 'n')) return 'end_reached';
    if (!input.hasOpenPostDialog) return 'ignore';
    if (normalizedKey === 'h') return 'next_slide';
    if (normalizedKey === 'y') return 'stash_unsave_next';
    if (normalizedKey === 'n') return 'skip_next';
    return 'ignore';
  }

  function classifyProfileReviewKeyEvent(input) {
    const action = classifySavedReviewKeyEvent(input);
    return action === 'stash_unsave_next' ? 'stash_next' : action;
  }

  function pickModalNextPostButtonIndex(candidates, dialogRect, viewportWidth) {
    if (!Array.isArray(candidates) || candidates.length === 0) return -1;
    const nextLabelRe = /^(next|berikutnya|selanjutnya|next post|postingan berikutnya)$/i;
    const prevLabelRe = /(previous|prev|sebelumnya|go back|back|kembali)/i;
    let bestIdx = -1;
    let bestScore = -Infinity;
    const isWideSplitModal = dialogRect.width >= 680;

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const cleanLabel = String(c.label || '').trim();
      if (!nextLabelRe.test(cleanLabel) || prevLabelRe.test(cleanLabel)) continue;
      if (c.insideMediaFrame) continue;
      const nearViewportRight = c.centerX >= Math.max(dialogRect.right - 64, viewportWidth - 140);
      if (!c.isOutsidePostCard && isWideSplitModal && !nearViewportRight) continue;
      const score = (c.isOutsidePostCard ? 10000 : 0) + (nearViewportRight ? 5000 : 0) + c.centerX;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function pickModalNextSlideButtonIndex(candidates, dialogRect, viewportWidth) {
    if (!Array.isArray(candidates) || candidates.length === 0) return -1;
    const nextSlideLabelRe =
      /^(next|berikutnya|selanjutnya|next slide|slide berikutnya|go forward|forward|maju)$/i;
    const prevOrPostRe =
      /(previous|prev|sebelumnya|go back|back|kembali|next post|postingan berikutnya)/i;
    let bestIdx = -1;
    let bestScore = -Infinity;
    const isWideSplitModal = dialogRect.width >= 680;
    const outerRightThreshold = Math.max(dialogRect.right - 64, viewportWidth - 140);

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const cleanLabel = String(c.label || '').trim();
      if (!nextSlideLabelRe.test(cleanLabel) || prevOrPostRe.test(cleanLabel)) continue;
      if (c.isOutsidePostCard) continue;
      const nearViewportRight = c.centerX >= outerRightThreshold;
      if (!c.insideMediaFrame) {
        if (nearViewportRight) continue;
        if (isWideSplitModal && c.centerX >= dialogRect.left + dialogRect.width * 0.78) continue;
      } else if (isWideSplitModal && nearViewportRight) {
        continue;
      }
      const score = (c.insideMediaFrame ? 10000 : 0) + c.centerX;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function isInsideCarouselMediaFrame(el, postCard) {
    if (!el || !postCard || !postCard.contains(el)) return false;
    if (el.closest('ul')) return true;
    const closestMediaWrap = el.closest('div[role="presentation"]');
    if (
      closestMediaWrap &&
      closestMediaWrap.querySelector('img, video') &&
      !closestMediaWrap.querySelector('section')
    ) {
      return true;
    }
    let node = el.parentElement;
    for (let depth = 0; depth < 4 && node && node !== postCard && node !== document.body; depth++) {
      const hasMedia = Boolean(node.querySelector('ul, img, video'));
      const hasSidebar = Boolean(node.querySelector('section, form'));
      if (hasMedia && !hasSidebar) return true;
      node = node.parentElement;
    }
    return false;
  }

  function findModalNextPostButton(dialog) {
    if (!dialog) return null;
    const dialogRect = dialog.getBoundingClientRect();
    const postCard = dialog.querySelector('article') || dialog;
    const allControls = Array.from(document.querySelectorAll('button, [role="button"], a')).filter((el) => {
      if (el.closest(\`#\${DOCK_ID}\`) || el.closest('form') || el.closest('header')) return false;
      if (el.dataset?.rustySquirrelBtn === '1') return false;
      const r = el.getBoundingClientRect();
      if (r.width < 14 || r.height < 14 || r.width > 120 || r.height > 120) return false;
      return r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < window.innerHeight;
    });

    const candidates = [];
    const elements = [];
    for (const el of allControls) {
      const svg = el.querySelector('svg');
      const label = String(
        el.getAttribute('aria-label') ||
          el.getAttribute('title') ||
          (svg ? getSvgAccessibleLabel(svg) : '') ||
          ''
      ).trim();
      if (!label) continue;
      const r = el.getBoundingClientRect();
      const isOutsidePostCard = !postCard.contains(el);
      const insideMediaFrame = !isOutsidePostCard && isInsideCarouselMediaFrame(el, postCard);
      candidates.push({
        label,
        centerX: r.left + r.width / 2,
        centerY: r.top + r.height / 2,
        isOutsidePostCard,
        insideMediaFrame,
      });
      elements.push(el);
    }

    const bestIdx = pickModalNextPostButtonIndex(candidates, dialogRect, window.innerWidth);
    return bestIdx >= 0 ? elements[bestIdx] : null;
  }

  function findModalNextSlideButton(dialog) {
    if (!dialog) return null;
    const dialogRect = dialog.getBoundingClientRect();
    const postCard = dialog.querySelector('article') || dialog;
    const modalNextPostBtn = findModalNextPostButton(dialog);
    const controls = Array.from(postCard.querySelectorAll('button, [role="button"]')).filter((el) => {
      if (el === modalNextPostBtn) return false;
      if (el.closest(\`#\${DOCK_ID}\`) || el.closest('form') || el.closest('header') || el.closest('section')) {
        return false;
      }
      if (el.dataset?.rustySquirrelBtn === '1') return false;
      const r = el.getBoundingClientRect();
      if (r.width < 14 || r.height < 14 || r.width > 120 || r.height > 120) return false;
      return r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < window.innerHeight;
    });

    const candidates = [];
    const elements = [];
    for (const el of controls) {
      const svg = el.querySelector('svg');
      const label = String(
        el.getAttribute('aria-label') ||
          el.getAttribute('title') ||
          (svg ? getSvgAccessibleLabel(svg) : '') ||
          ''
      ).trim();
      if (!label) continue;
      const r = el.getBoundingClientRect();
      const insideMediaFrame = isInsideCarouselMediaFrame(el, postCard);
      candidates.push({
        label,
        centerX: r.left + r.width / 2,
        centerY: r.top + r.height / 2,
        isOutsidePostCard: false,
        insideMediaFrame,
      });
      elements.push(el);
    }

    const bestIdx = pickModalNextSlideButtonIndex(candidates, dialogRect, window.innerWidth);
    return bestIdx >= 0 ? elements[bestIdx] : null;
  }

  function advanceToNextSlideInModal(dialog) {
    const slideBtn = findModalNextSlideButton(dialog);
    if (!slideBtn) return { moved: false, reason: 'no_next_slide' };
    triggerSingleReactClick(slideBtn);
    return { moved: true };
  }

  async function advanceToNextPostModal(dialog, prevShortcode) {
    const nextBtn = findModalNextPostButton(dialog);
    if (!nextBtn) return { moved: false, reason: 'last_post' };
    const prevHref = window.location.href;
    triggerSingleReactClick(nextBtn);
    const deadline = Date.now() + 2400;
    let polls = 0;
    while (polls < 2 || Date.now() < deadline) {
      await sleep(110);
      polls++;
      const curDialog = findActivePostDialog();
      const curInfo = curDialog ? extractPostInfoFromArticle(curDialog) : { shortcode: '' };
      if (
        (curInfo.shortcode && curInfo.shortcode !== prevShortcode) ||
        window.location.href !== prevHref
      ) {
        await sleep(160);
        return { moved: true, shortcode: curInfo.shortcode || '' };
      }
    }
    const finalDialog = findActivePostDialog();
    const finalInfo = finalDialog ? extractPostInfoFromArticle(finalDialog) : { shortcode: '' };
    const stayedSame =
      window.location.href === prevHref &&
      (!finalInfo.shortcode || !prevShortcode || finalInfo.shortcode === prevShortcode);
    if (stayedSame) {
      return { moved: false, reason: 'last_post' };
    }
    return { moved: true, shortcode: finalInfo.shortcode || '' };
  }

  const FORAGE_END_TOAST_ID = 'rusty-squirrel-forage-end-toast';
  let forageEndToastPulseTimer = null;

  function removeForageEndToast() {
    if (forageEndToastPulseTimer) {
      clearTimeout(forageEndToastPulseTimer);
      forageEndToastPulseTimer = null;
    }
    const existing = document.getElementById(FORAGE_END_TOAST_ID);
    if (existing) existing.remove();
  }

  function showForageEndToast(message, exitLabel, onExit, pulse = false) {
    let toast = document.getElementById(FORAGE_END_TOAST_ID);
    if (!toast) {
      toast = document.createElement('div');
      toast.id = FORAGE_END_TOAST_ID;
      toast.dataset.rustyForageEndToast = '1';
      toast.setAttribute('role', 'alert');
      toast.style.cssText =
        'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483645;display:flex;align-items:center;gap:10px;padding:11px 15px;border-radius:14px;background:rgba(120,53,15,0.96);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:2px solid #fbbf24;box-shadow:0 16px 40px rgba(0,0,0,0.6),0 0 0 3px rgba(251,191,36,0.28);color:#fef3c7;font-family:system-ui,-apple-system,sans-serif;font-size:13px;font-weight:700;line-height:1.35;max-width:min(540px,calc(100vw - 24px));box-sizing:border-box;transition:transform 0.16s ease,box-shadow 0.16s ease,border-color 0.16s ease;';

      const iconSpan = document.createElement('span');
      iconSpan.textContent = '⚠️';
      iconSpan.style.cssText = 'font-size:17px;line-height:1;flex-shrink:0;';

      const textSpan = document.createElement('span');
      textSpan.dataset.rustyForageToastText = '1';
      textSpan.style.cssText = 'flex:1;min-width:0;';

      const exitBtn = document.createElement('button');
      exitBtn.type = 'button';
      exitBtn.dataset.rustyForageToastExit = '1';
      exitBtn.style.cssText =
        'height:28px;padding:0 11px;border-radius:999px;border:none;background:#fbbf24;color:#111827;font-size:11.5px;font-weight:800;cursor:pointer;white-space:nowrap;flex-shrink:0;';

      toast.appendChild(iconSpan);
      toast.appendChild(textSpan);
      toast.appendChild(exitBtn);
      document.body.appendChild(toast);
    }

    const textEl = toast.querySelector('[data-rusty-forage-toast-text="1"]');
    if (textEl) textEl.textContent = message;
    const exitEl = toast.querySelector('[data-rusty-forage-toast-exit="1"]');
    if (exitEl) {
      exitEl.textContent = exitLabel;
      exitEl.onclick = () => {
        if (typeof onExit === 'function') onExit();
      };
    }

    if (pulse) {
      toast.style.transform = 'translateX(-50%) scale(1.04)';
      toast.style.borderColor = '#fef08a';
      toast.style.boxShadow = '0 18px 44px rgba(0,0,0,0.68),0 0 0 5px rgba(251,191,36,0.5)';
      if (forageEndToastPulseTimer) clearTimeout(forageEndToastPulseTimer);
      forageEndToastPulseTimer = setTimeout(() => {
        const el = document.getElementById(FORAGE_END_TOAST_ID);
        if (el) {
          el.style.transform = 'translateX(-50%)';
          el.style.borderColor = '#fbbf24';
          el.style.boxShadow = '0 16px 40px rgba(0,0,0,0.6),0 0 0 3px rgba(251,191,36,0.28)';
        }
      }, 260);
    }
  }

  // 3-Layer Resilient Unsave:
  // Layer 1: /api/v1/web/save/<exact_64bit_pk>/unsave/ (Instagram Web native endpoint with exact string/BigInt PK)
  // Layer 2: /api/v1/media/<exact_64bit_pk>/unsave/ & /web/save/<exact_64bit_pk>/unsave/
  // Layer 3: Native Instagram Polaris modal Bookmark click (innermost-first button + settle wait + 2-click collection guard)
  async function unsaveSinglePost(target) {
    const rawInfo =
      typeof target === 'string'
        ? { mediaId: target, fullMediaId: target, shortcode: '', inCollection: false, skipCollectionUnsave: false }
        : {
            mediaId: String(target?.parentMediaId || target?.mediaId || '').trim(),
            fullMediaId: String(target?.fullMediaId || target?.parentMediaId || target?.mediaId || '').trim(),
            shortcode: String(target?.shortcode || '').trim(),
            collectionId: target?.collectionId || null,
            inCollection: Boolean(target?.inCollection),
            skipCollectionUnsave: Boolean(target?.skipCollectionUnsave),
          };

    // Instant zero-click guard when user opted to keep Collection items saved and metadata already confirms collection membership
    if (rawInfo.skipCollectionUnsave && (rawInfo.inCollection || Boolean(rawInfo.collectionId))) {
      return {
        ok: false,
        skippedCollection: true,
        method: 'meta',
        detail: 'in-collection (kept saved)',
        lastStatus: 0,
        rateLimited: false,
      };
    }

    // Always resolve exact 64-bit numeric PK (never float64-rounded pk!)
    const exactPk = resolveExactMediaPk({
      id: rawInfo.fullMediaId,
      pk: rawInfo.mediaId,
      shortcode: rawInfo.shortcode,
    });
    const info = {
      ...rawInfo,
      mediaId: exactPk || rawInfo.mediaId,
    };

    if (!info.mediaId && !info.shortcode) {
      addDiagLog('UNSAVE', 'Skipped: empty mediaId & shortcode');
      return { ok: false, skippedCollection: false, method: 'none', lastStatus: 0, rateLimited: false };
    }

    const endpoints = [];
    if (info.mediaId) {
      const encPk = encodeURIComponent(info.mediaId);
      endpoints.push(\`https://www.instagram.com/api/v1/web/save/\${encPk}/unsave/\`);
      endpoints.push(\`https://www.instagram.com/api/v1/media/\${encPk}/unsave/\`);
      endpoints.push(\`https://www.instagram.com/web/save/\${encPk}/unsave/\`);
    }
    if (info.fullMediaId && info.fullMediaId !== info.mediaId) {
      endpoints.push(\`https://www.instagram.com/api/v1/media/\${encodeURIComponent(info.fullMediaId)}/unsave/\`);
    }

    let lastStatus = 0;
    // When skipCollectionUnsave is ON, bypass blind REST unsave so the native modal's 2-click collection prompt can be safely detected & cancelled
    if (!sessionRestUnsaveDead && !info.skipCollectionUnsave) {
      let allHtml404 = endpoints.length > 0;
      for (const endpoint of endpoints) {
        const shortPath = endpoint.replace('https://www.instagram.com', '');
        try {
          const body =
            info.collectionId && endpoint.includes('/api/v1/media/')
              ? \`removed_collection_ids=\${encodeURIComponent(JSON.stringify([String(info.collectionId)]))}\`
              : '';
          const res = await fetch(endpoint, {
            method: 'POST',
            credentials: 'include',
            headers: igPostHeaders(),
            body,
          });
          lastStatus = res.status;
          const ct = res.headers.get('content-type') || '';
          const text = await res.text();
          const snippet = text.replace(/\\s+/g, ' ').trim().slice(0, 120);
          const ok = isUnsaveApiResponseOk(res.status, ct, text);
          if (!(res.status === 404 && ct.toLowerCase().includes('text/html'))) {
            allHtml404 = false;
          }
          addDiagLog(
            'UNSAVE:API',
            \`POST \${shortPath} -> HTTP \${res.status} ok=\${ok} ct="\${ct.split(';')[0]}" body="\${snippet}"\`
          );
          if (res.status === 429) {
            return { ok: false, skippedCollection: false, method: 'api', lastStatus: 429, rateLimited: true };
          }
          if (ok) {
            markSavedTileUnsaved(info.shortcode);
            return { ok: true, skippedCollection: false, method: 'api', lastStatus: res.status, rateLimited: false };
          }
        } catch (err) {
          allHtml404 = false;
          addDiagLog('UNSAVE:API', \`POST \${shortPath} -> ERR \${err?.message || 'network'}\`);
        }
      }
      if (allHtml404 && info.shortcode) {
        sessionRestUnsaveDead = true;
        addDiagLog('UNSAVE:API', 'Legacy REST unsave endpoints returned HTTP 404 HTML — fast-pathing remaining posts via native modal');
      }
    }

    // Layer 3: Native Polaris modal Bookmark click
    if (info.shortcode) {
      try {
        const domRes = await unsaveViaNativePostModal(info.shortcode, {
          skipCollectionUnsave: info.skipCollectionUnsave,
        });
        if (domRes?.skippedCollection) {
          return {
            ok: false,
            skippedCollection: true,
            method: 'dom',
            detail: domRes.detail || 'in-collection (kept saved)',
            lastStatus: 200,
            rateLimited: false,
          };
        }
        if (domRes?.ok) {
          markSavedTileUnsaved(info.shortcode);
          return {
            ok: true,
            skippedCollection: false,
            method: 'dom',
            detail: domRes.detail || '',
            lastStatus: 200,
            rateLimited: false,
          };
        }
      } catch (err) {
        addDiagLog('UNSAVE:DOM', \`ERR \${err?.message || 'dom fallback failed'}\`);
      }
    }

    return { ok: false, skippedCollection: false, method: 'none', detail: '', lastStatus, rateLimited: false };
  }

  async function unsaveMediaList(rawTargets) {
    const normalizedTargets = [];
    const seen = new Set();
    for (const entry of rawTargets || []) {
      const obj =
        typeof entry === 'string'
          ? { parentMediaId: entry, fullMediaId: entry, shortcode: '' }
          : entry;
      const key = String(obj?.parentMediaId || obj?.mediaId || obj?.shortcode || '').trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      normalizedTargets.push(obj);
    }

    let unsavedCount = 0;
    let skippedCollectionCount = 0;
    let rateLimited = false;
    let lastStatus = 0;
    const failedIds = [];

    for (let i = 0; i < normalizedTargets.length; i++) {
      if (stopScrollRequested) break;
      const target = normalizedTargets[i];
      const res = await unsaveSinglePost({
        ...target,
        skipCollectionUnsave:
          typeof target?.skipCollectionUnsave === 'boolean'
            ? target.skipCollectionUnsave
            : Boolean(activeConfig.skipCollectionUnsave),
      });
      if (res.lastStatus) lastStatus = res.lastStatus;
      if (res.ok) {
        unsavedCount++;
      } else if (res.skippedCollection) {
        skippedCollectionCount++;
      } else {
        failedIds.push(target.parentMediaId || target.shortcode || '');
      }

      chrome.runtime.sendMessage({
        type: 'RUSTY_SQUIRREL_SCAN_PROGRESS',
        phase: 'unsave',
        processed: i + 1,
        total: normalizedTargets.length,
        unsavedCount,
      });

      if (res.rateLimited) {
        rateLimited = true;
        break;
      }

      if (i < normalizedTargets.length - 1) await sleep(700);
    }

    return {
      unsavedCount,
      skippedCollectionCount,
      totalRequested: normalizedTargets.length,
      failedIds,
      rateLimited,
      lastStatus,
    };
  }

  function pickMostVisibleMediaIndex(boxes, viewportHeight) {
    if (!Array.isArray(boxes) || boxes.length === 0 || viewportHeight <= 0) return -1;
    const viewportCenter = viewportHeight / 2;
    let bestIndex = -1;
    let bestScore = -Infinity;

    for (let i = 0; i < boxes.length; i++) {
      const { top, bottom, playing } = boxes[i];
      const height = bottom - top;
      if (height <= 0) continue;
      const visibleHeight = Math.min(viewportHeight, bottom) - Math.max(0, top);
      if (visibleHeight <= 0) continue;

      const visibleRatio = visibleHeight / Math.min(height, viewportHeight);
      const center = (top + bottom) / 2;
      const centerCloseness = 1 - Math.min(1, Math.abs(center - viewportCenter) / viewportHeight);
      const score = visibleRatio * 2 + centerCloseness + (playing ? 0.65 : 0);

      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }
    return bestIndex;
  }

  function extractReelShortcodeFromUrl(url) {
    const match = String(url || '').match(/\\/(?:reel|reels|p)\\/([^/?#]+)/);
    const sc = match?.[1] || '';
    if (!sc || ['audio', 'videos', 'all-posts'].includes(sc.toLowerCase())) return '';
    return sc;
  }

  function findActiveVideoElement() {
    const videos = Array.from(document.querySelectorAll('video')).filter((v) => {
      const r = v.getBoundingClientRect();
      return r.width >= 160 && r.height >= 200;
    });
    if (videos.length === 0) return null;
    const boxes = videos.map((v) => {
      const r = v.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, playing: !v.paused && v.readyState >= 2 };
    });
    const idx = pickMostVisibleMediaIndex(boxes, window.innerHeight || 900);
    return idx >= 0 ? videos[idx] : videos[0];
  }

  // Mendeteksi shortcode Reel yang sedang aktif (baik dari URL, kartu video di tengah layar, maupun tautan terlihat)
  function findActiveReelShortcode() {
    const fromUrl = extractReelShortcodeFromUrl(window.location.href);
    if (fromUrl) return fromUrl;

    const activeVideo = findActiveVideoElement();
    if (activeVideo) {
      let node = activeVideo.parentElement;
      for (let depth = 0; depth < 10 && node && node !== document.body; depth++) {
        const anchors = Array.from(
          node.querySelectorAll('a[href*="/reel/"], a[href*="/reels/"], a[href*="/p/"]')
        );
        for (const a of anchors) {
          const sc = extractReelShortcodeFromUrl(a.href);
          if (sc) return sc;
        }
        node = node.parentElement;
      }
    }

    const visibleLinks = Array.from(
      document.querySelectorAll('a[href*="/reel/"], a[href*="/reels/"]')
    ).filter((a) => {
      const sc = extractReelShortcodeFromUrl(a.href);
      const r = a.getBoundingClientRect();
      return Boolean(sc) && r.width > 0 && r.height > 0;
    });
    if (visibleLinks.length > 0) {
      const boxes = visibleLinks.map((a) => {
        const r = a.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom };
      });
      const idx = pickMostVisibleMediaIndex(boxes, window.innerHeight || 900);
      if (idx >= 0) return extractReelShortcodeFromUrl(visibleLinks[idx].href);
    }

    return '';
  }

  async function fetchActiveReelItems() {
    const sc = findActiveReelShortcode();
    if (sc) {
      const items = await fetchMediaInfoById(shortcodeToMediaId(sc), 'reel');
      if (items.length > 0) return items;
    }

    // Cadangan langsung bila video non-blob terpasang di elemen <video> aktif
    const activeVideo = findActiveVideoElement();
    const directSrc = activeVideo?.currentSrc || activeVideo?.src || '';
    if (directSrc.startsWith('https://') && !directSrc.startsWith('blob:')) {
      return [
        {
          id: \`reel_dom_\${Date.now()}\`,
          pk: '',
          parentMediaId: '',
          shortcode: sc || \`reel_\${Date.now().toString().slice(-6)}\`,
          slideIndex: 0,
          username: detectActiveUsername(),
          category: 'reel',
          format: 'video',
          url: directSrc,
          thumbnailUrl: activeVideo.poster || directSrc,
          width: activeVideo.videoWidth || 1080,
          height: activeVideo.videoHeight || 1920,
          takenAt: new Date().toISOString().slice(0, 10),
        },
      ];
    }

    return [];
  }

  function collectVisiblePostLinks(limit = 18) {
    const seen = new Set();
    document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]').forEach((a) => {
      const clean = a.href.split('?')[0];
      if (clean && seen.size < limit) seen.add(clean);
    });
    return [...seen];
  }

  async function scanCurrentView(options = {}) {
    const href = window.location.href;
    const path = window.location.pathname;
    const username = detectActiveUsername();
    const maxPosts = Number(options.maxPosts) >= 0 ? Number(options.maxPosts) : 20;

    // 1. Halaman Postingan Tersimpan (/<username>/saved/all-posts/ atau koleksi /saved/<nama>/<id>/)
    const savedTarget = parseSavedPageUrl(href);
    if (savedTarget) {
      return fetchSavedPosts(savedTarget, maxPosts);
    }

    // 2. Highlight atau Story (baik URL dengan <media_id> maupun tanpa <media_id>)
    const storyTarget = parseStoryUrl(href);
    if (storyTarget?.kind === 'highlight') {
      const items = await fetchHighlightById(storyTarget.highlightId, storyTarget.mediaId);
      if (items.length > 0) return { username: items[0].username || username, items };
    }
    if (storyTarget?.kind === 'story') {
      const items = await fetchStoriesByUsername(storyTarget.username, storyTarget.mediaId);
      if (items.length > 0) return { username: items[0].username || storyTarget.username, items };
    }

    // 3. Postingan atau Reel tunggal (/p/<sc>/, /reel/<sc>/, atau feed layar penuh /reels/)
    const postMatch = href.match(/\\/(?:p|reel|reels)\\/([^/?#]+)/);
    if (postMatch?.[1] && !['audio', 'videos'].includes(postMatch[1].toLowerCase())) {
      const mediaId = shortcodeToMediaId(postMatch[1]);
      const category = href.includes('/reel') ? 'reel' : 'post';
      const items = await fetchMediaInfoById(mediaId, category);
      if (items.length > 0) return { username: items[0].username || username, items };
    }
    if (path === '/reels' || path.startsWith('/reels/') || path.startsWith('/reel/')) {
      const reelItems = await fetchActiveReelItems();
      if (reelItems.length > 0) return { username: reelItems[0].username || username, items: reelItems };
    }

    // 4. Halaman profil / tab Reels (resolusi tautan awal sesuai batas post via /api/v1/media/<id>/info/)
    const linkCap = maxPosts > 0 ? Math.min(maxPosts, 30) : 12;
    const links = collectVisiblePostLinks(linkCap);
    const results = [];
    for (let i = 0; i < links.length; i++) {
      const sc = links[i].match(/\\/(?:p|reel)\\/([^/?#]+)/)?.[1];
      if (!sc) continue;
      const cat = links[i].includes('/reel/') ? 'reel' : 'post';
      const items = await fetchMediaInfoById(shortcodeToMediaId(sc), cat);
      results.push(...items);
      if (i < links.length - 1) await sleep(350);
    }

    return { username, items: results };
  }

  // Kolektor Auto-Scroll terverifikasi untuk profil virtual-scroll & saved posts (publik & privat)
  async function autoScrollCollectProfile(maxPosts = 0, forcedCategory = null, onProgress = null) {
    stopScrollRequested = false;
    const limit = Number(maxPosts) > 0 ? Number(maxPosts) : Infinity;
    const links = new Set();
    const collect = () => {
      document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]').forEach((a) => {
        if (links.size < limit) links.add(a.href.split('?')[0]);
      });
    };

    const emitProgress = (payload) => {
      if (typeof onProgress === 'function') {
        try {
          onProgress(payload);
        } catch {
          // Ignore callback error
        }
      }
      try {
        chrome.runtime.sendMessage({
          type: 'RUSTY_SQUIRREL_SCAN_PROGRESS',
          ...payload,
        });
      } catch {
        // Ignore when popup is closed
      }
    };

    let sameHeightCount = 0;
    let lastCount = 0;

    while (!stopScrollRequested && sameHeightCount < 5 && links.size < limit) {
      collect();
      emitProgress({ phase: 'scroll', collectedLinks: links.size });
      if (links.size >= limit) break;
      window.scrollBy(0, window.innerHeight * 0.8);
      await sleep(1200);

      const atBottom =
        window.innerHeight + window.scrollY >= document.body.offsetHeight - 200;
      if (links.size === lastCount && atBottom) {
        sameHeightCount++;
      } else {
        sameHeightCount = 0;
      }
      lastCount = links.size;
    }

    collect();
    const urls = [...links].slice(0, Number.isFinite(limit) ? limit : undefined);
    const resolved = [];

    for (let i = 0; i < urls.length; i++) {
      if (stopScrollRequested) break;
      const sc = urls[i].match(/\\/(?:p|reel)\\/([^/?#]+)/)?.[1];
      if (!sc) continue;
      const cat = forcedCategory || (urls[i].includes('/reel/') ? 'reel' : 'post');
      try {
        const items = await fetchMediaInfoById(shortcodeToMediaId(sc), cat);
        resolved.push(...items);
      } catch {
        // Lewati item gagal agar batch tetap berjalan
      }
      emitProgress({
        phase: 'resolve',
        processed: i + 1,
        total: urls.length,
        mediaFound: resolved.length,
      });
      if (i < urls.length - 1) await sleep(800);
    }

    return { username: detectActiveUsername(), postCount: urls.length, items: resolved };
  }

  function createDownloadSvg() {
    return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0;"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>';
  }

  function createCheckSvg() {
    return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0;"><path d="M20 6 9 17l-5-5"/></svg>';
  }

  function createClockSvg() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0;"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  }

  function createAlertSvg() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0;"><circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16.5h.01"/></svg>';
  }

  function createAcornSvg(size = 20) {
    return \`<svg width="\${size}" height="\${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true" style="display:block;flex-shrink:0;"><path d="M12 2.2c.85 0 1.45.45 1.85 1.15" stroke="#fbbf24" stroke-width="1.9" stroke-linecap="round"/><path d="M5.5 9.2C5.5 6.4 8.4 4.5 12 4.5s6.5 1.9 6.5 4.7c0 .8-.55 1.3-1.35 1.3H6.85c-.8 0-1.35-.5-1.35-1.3Z" fill="#b45309" stroke="#fde68a" stroke-width="1.2"/><path d="M7.2 10.5h9.6v1.8c0 4.3-2.4 7.7-4.8 9.2-2.4-1.5-4.8-4.9-4.8-9.2v-1.8Z" fill="url(#rsAcornBody)" stroke="#fde68a" stroke-width="1.2"/><path d="M9.6 12.6c0 2.3.8 4.4 2 5.9" stroke="rgba(255,255,255,0.45)" stroke-width="1.2" stroke-linecap="round"/><defs><linearGradient id="rsAcornBody" x1="7" y1="10.5" x2="17" y2="21.5" gradientUnits="userSpaceOnUse"><stop stop-color="#f59e0b"/><stop offset="1" stop-color="#e1306c"/></linearGradient></defs></svg>\`;
  }

  function createOptionsSvg() {
    return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0;"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="9" cy="7" r="2.2" fill="#0f1118"/><circle cx="15" cy="17" r="2.2" fill="#0f1118"/></svg>';
  }

  function createCollapseSvg() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0;"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
  }

  function extractPostInfoFromArticle(container) {
    const parseHref = (raw) => {
      const href = String(raw || '');
      const m = href.match(/\\/(?:p|reel|reels)\\/([^/?#]+)/);
      if (m?.[1]) {
        return { shortcode: m[1], category: href.includes('/reel') ? 'reel' : 'post' };
      }
      return null;
    };

    const isDialog = Boolean(
      container &&
        (container.getAttribute?.('role') === 'dialog' || container.closest?.('div[role="dialog"]'))
    );
    const fromLoc = parseHref(window.location.href);
    // Inside a post modal (e.g. opened from /saved/ or profile), window.location.href always reflects
    // the exact open post even when comments link to other posts or user clicks Next/Prev arrows.
    if (isDialog && fromLoc) return fromLoc;

    const links = container
      ? Array.from(container.querySelectorAll('a[href*="/p/"], a[href*="/reel/"], a[href*="/reels/"]'))
      : [];
    for (const a of links) {
      const parsed = parseHref(a?.href);
      if (parsed) return parsed;
    }
    if (fromLoc) return fromLoc;
    return { shortcode: '', category: 'post' };
  }

  function computePostButtonVisualState(shortcode) {
    const key = normalizeShortcodeKey(shortcode);
    if (!key) return { state: 'idle', queuePosition: 0 };
    if (activePostQueueJob && normalizeShortcodeKey(activePostQueueJob.shortcode) === key) {
      return { state: 'downloading', queuePosition: 0 };
    }
    const qIdx = postDownloadQueue.findIndex((item) => normalizeShortcodeKey(item.shortcode) === key);
    if (qIdx !== -1) {
      return { state: 'queued', queuePosition: qIdx + 1 };
    }
    if (downloadedShortcodes.has(key)) {
      return { state: 'downloaded', queuePosition: 0 };
    }
    if (failedPostShortcodes.has(key)) {
      return { state: 'failed', queuePosition: 0 };
    }
    return { state: 'idle', queuePosition: 0 };
  }

  function getPostButtonIconSvg(iconKey) {
    if (iconKey === 'check') return createCheckSvg();
    if (iconKey === 'clock') return createClockSvg();
    if (iconKey === 'alert') return createAlertSvg();
    return createDownloadSvg();
  }

  function ensurePostButtonSlots(btn) {
    let iconWrap = btn.querySelector('[data-rs-icon="1"]');
    let labelEl = btn.querySelector('[data-rs-label="1"]');
    if (!iconWrap || !labelEl) {
      btn.textContent = '';
      iconWrap = document.createElement('span');
      iconWrap.dataset.rsIcon = '1';
      iconWrap.style.cssText = 'display:inline-flex;align-items:center;pointer-events:none;';
      labelEl = document.createElement('span');
      labelEl.dataset.rsLabel = '1';
      labelEl.style.pointerEvents = 'none';
      btn.appendChild(iconWrap);
      btn.appendChild(labelEl);
    }
    return { iconWrap, labelEl };
  }

  function applyPostButtonVisualState(btn, hoveredArg) {
    if (!btn) return;
    if (typeof hoveredArg === 'boolean') {
      btn.dataset.rsHover = hoveredArg ? '1' : '0';
    }
    const hovered = btn.dataset.rsHover === '1';
    const isDark =
      document.documentElement.classList.contains('_aa4d') ||
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const sc = String(btn.dataset.shortcode || '').trim();
    const { state, queuePosition } = computePostButtonVisualState(sc);
    btn.dataset.rsState = state;

    let iconKey = 'download';
    let labelText = t('stashBtn');
    let titleText = t('postBtnTitle');
    let bg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)';
    let border = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)';
    let color = isDark ? '#f8fafc' : '#0f172a';
    let cursor = 'pointer';

    if (state === 'downloaded') {
      iconKey = 'check';
      labelText = t('postDownloaded');
      titleText = t('postDownloadedTitle');
      bg = hovered ? '#059669' : 'rgba(16,185,129,0.20)';
      border = hovered ? '#10b981' : 'rgba(16,185,129,0.55)';
      color = hovered ? '#ffffff' : isDark ? '#6ee7b7' : '#047857';
    } else if (state === 'downloading') {
      iconKey = 'download';
      labelText =
        activePostSlideProgress && activePostSlideProgress.total > 1
          ? t('postDownloadingSlides', activePostSlideProgress)
          : t('postDownloading');
      titleText = labelText;
      bg = 'linear-gradient(135deg,#e1306c,#c13584,#f56040)';
      border = 'transparent';
      color = '#ffffff';
      cursor = 'progress';
    } else if (state === 'queued') {
      iconKey = 'clock';
      labelText = t('postQueued', { pos: queuePosition });
      titleText = t('postQueuedTitle', { pos: queuePosition });
      bg = isDark ? 'rgba(245,158,11,0.20)' : 'rgba(245,158,11,0.16)';
      border = 'rgba(245,158,11,0.55)';
      color = isDark ? '#fcd34d' : '#b45309';
      cursor = 'default';
    } else if (state === 'failed') {
      iconKey = 'alert';
      labelText = t('failed');
      titleText = t('postFailedTitle');
      bg = hovered ? '#dc2626' : 'rgba(239,68,68,0.18)';
      border = 'rgba(239,68,68,0.55)';
      color = hovered ? '#ffffff' : isDark ? '#fca5a5' : '#b91c1c';
    } else if (hovered) {
      bg = 'linear-gradient(135deg,#e1306c,#c13584,#f56040)';
      border = 'transparent';
      color = '#ffffff';
    }

    const styleKey = \`\${state}:\${hovered ? 1 : 0}:\${isDark ? 1 : 0}\`;
    const { iconWrap, labelEl } = ensurePostButtonSlots(btn);
    if (btn.dataset.rsIconKey !== iconKey) {
      btn.dataset.rsIconKey = iconKey;
      iconWrap.innerHTML = getPostButtonIconSvg(iconKey);
    }
    if (labelEl.textContent !== labelText) {
      labelEl.textContent = labelText;
    }
    if (btn.title !== titleText) {
      btn.title = titleText;
    }
    if (btn.dataset.rsStyleKey !== styleKey) {
      btn.dataset.rsStyleKey = styleKey;
      btn.style.background = bg;
      btn.style.borderColor = border;
      btn.style.color = color;
      btn.style.cursor = cursor;
    }
  }

  function refreshAllPostButtons() {
    document.querySelectorAll('button[data-rusty-squirrel-btn="1"]').forEach((btn) => {
      if (!btn.dataset.shortcode) {
        const art = btn.closest('article') || btn.closest('div[role="dialog"]');
        const info = extractPostInfoFromArticle(art);
        if (info.shortcode) {
          btn.dataset.shortcode = info.shortcode;
          btn.dataset.category = info.category;
        }
      }
      applyPostButtonVisualState(btn);
    });
  }

  function syncPostQueueBar(summaryMessage = '') {
    let bar = document.getElementById(QUEUE_BAR_ID);
    const hasWork = Boolean(activePostQueueJob) || postDownloadQueue.length > 0;

    if (!hasWork && !summaryMessage) {
      if (bar) bar.remove();
      return;
    }

    if (postQueueHideTimer) {
      clearTimeout(postQueueHideTimer);
      postQueueHideTimer = null;
    }

    const isDark =
      document.documentElement.classList.contains('_aa4d') ||
      window.matchMedia('(prefers-color-scheme: dark)').matches;

    if (!bar) {
      bar = document.createElement('div');
      bar.id = QUEUE_BAR_ID;
      bar.setAttribute('role', 'status');
      bar.setAttribute('aria-live', 'polite');
      bar.style.cssText = isDark
        ? 'position:fixed;left:20px;bottom:20px;z-index:2147483645;display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;padding:9px 14px;border-radius:16px;background:rgba(15,17,24,0.90);border:1px solid rgba(255,255,255,0.16);backdrop-filter:blur(18px);box-shadow:0 12px 32px rgba(0,0,0,0.45);color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;font-size:12px;font-weight:600;max-width:calc(100vw - 40px);box-sizing:border-box;overflow:hidden;'
        : 'position:fixed;left:20px;bottom:20px;z-index:2147483645;display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;padding:9px 14px;border-radius:16px;background:rgba(255,255,255,0.94);border:1px solid rgba(15,23,42,0.12);backdrop-filter:blur(18px);box-shadow:0 12px 30px rgba(15,23,42,0.16);color:#0f172a;font-family:system-ui,-apple-system,sans-serif;font-size:12px;font-weight:600;max-width:calc(100vw - 40px);box-sizing:border-box;overflow:hidden;';

      const dot = document.createElement('span');
      dot.dataset.rsQueueDot = '1';
      bar.appendChild(dot);

      const textEl = document.createElement('span');
      textEl.dataset.rsQueueText = '1';
      textEl.style.cssText = 'font-variant-numeric:tabular-nums;min-width:0;flex:1 1 auto;overflow-wrap:anywhere;word-break:break-word;';
      bar.appendChild(textEl);

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.dataset.rsQueueCancel = '1';
      cancelBtn.style.cssText = isDark
        ? 'margin-left:auto;padding:4px 9px;border-radius:999px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.08);color:#fda4af;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;flex-shrink:0;box-sizing:border-box;'
        : 'margin-left:auto;padding:4px 9px;border-radius:999px;border:1px solid rgba(225,29,72,0.25);background:rgba(225,29,72,0.08);color:#be123c;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;flex-shrink:0;box-sizing:border-box;';
      cancelBtn.addEventListener('click', () => {
        postQueueCancelled = true;
        postDownloadQueue.length = 0;
        refreshAllPostButtons();
        syncPostQueueBar(t('queueCancelledSummary', { count: postQueueCompletedCount }));
      });
      bar.appendChild(cancelBtn);

      document.body.appendChild(bar);
    }

    const dot = bar.querySelector('[data-rs-queue-dot="1"]');
    const textEl = bar.querySelector('[data-rs-queue-text="1"]');
    const cancelBtn = bar.querySelector('[data-rs-queue-cancel="1"]');

    if (dot) {
      dot.style.cssText = hasWork
        ? 'width:8px;height:8px;border-radius:999px;background:#e1306c;flex-shrink:0;box-shadow:0 0 0 3px rgba(225,48,108,0.22);'
        : 'width:8px;height:8px;border-radius:999px;background:#10b981;flex-shrink:0;box-shadow:0 0 0 3px rgba(16,185,129,0.22);';
    }

    if (textEl) {
      if (hasWork) {
        const waiting = postDownloadQueue.length;
        const base =
          waiting > 0
            ? t('queueActiveWithWaiting', { waiting })
            : t('queueActiveOnly');
        let fileNote = '';
        if (activeLiveFileProgress && activeLiveFileProgress.source === 'post') {
          if (activeLiveFileProgress.phase === 'zip_pack') {
            fileNote = activeLang === 'en' ? ' · Packing .zip...' : ' · Mengemas .zip...';
          } else {
            const pct = computeFileProgressPercent(
              activeLiveFileProgress.bytesReceived,
              activeLiveFileProgress.totalBytes
            );
            if (pct !== null) {
              fileNote = \` · \${formatCompactByteSize(activeLiveFileProgress.bytesReceived)} / \${formatCompactByteSize(activeLiveFileProgress.totalBytes)} (\${pct}%)\`;
            } else if (activeLiveFileProgress.bytesReceived > 0) {
              fileNote = \` · \${formatCompactByteSize(activeLiveFileProgress.bytesReceived)}\`;
            }
          }
        }
        const slideNote =
          activePostSlideProgress && activePostSlideProgress.total > 1
            ? \` (\${activePostSlideProgress.done}/\${activePostSlideProgress.total})\`
            : '';
        textEl.textContent = base + slideNote + fileNote;
      } else {
        textEl.textContent = summaryMessage;
      }
    }

    if (cancelBtn) {
      cancelBtn.textContent = t('queueCancelBtn');
      cancelBtn.style.display = hasWork ? 'inline-flex' : 'none';
    }

    if (!hasWork && summaryMessage) {
      postQueueHideTimer = setTimeout(() => {
        const el = document.getElementById(QUEUE_BAR_ID);
        if (el && !activePostQueueJob && postDownloadQueue.length === 0) {
          el.remove();
        }
      }, 2600);
    }
  }

  function sendBatchDownloadAndVerify(items, options = {}) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(
        {
          type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
          items,
          options: { verifyCompletion: true, ...options },
        },
        (response) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message });
          } else {
            resolve(response || { ok: false, error: 'Empty response' });
          }
        }
      );
    });
  }

  async function processPostDownloadQueue() {
    if (postQueueRunning) return;
    postQueueRunning = true;
    postQueueCompletedCount = 0;
    postQueueCancelled = false;

    try {
      while (postDownloadQueue.length > 0 && !postQueueCancelled) {
        const job = postDownloadQueue.shift();
        const jobKey = normalizeShortcodeKey(job.shortcode);
        activePostQueueJob = job;
        activePostSlideProgress = null;
        failedPostShortcodes.delete(jobKey);
        refreshAllPostButtons();
        syncPostQueueBar();

        let jobSucceeded = false;
        try {
          const items = await fetchMediaInfoById(
            shortcodeToMediaId(job.shortcode),
            job.category || 'post'
          );

          if (items.length > 0) {
            const effectiveMode = activeConfig.downloadMode || 'browser';
            let directTarget = job.directTarget || null;
            if (!directTarget && effectiveMode === 'direct_folder') {
              if (activeDirectFolderMeta?.source === 'extension' && extDirectFolderGranted) {
                directTarget = {
                  useExtensionHandle: true,
                  handle: null,
                  folderName: activeDirectFolderMeta.name || activeDirectFolderName || 'RustySquirrel',
                };
              } else if (cachedDirHandle) {
                const perm = await cachedDirHandle.queryPermission?.({ mode: 'readwrite' });
                if (perm === 'granted') {
                  directTarget = {
                    useExtensionHandle: false,
                    handle: cachedDirHandle,
                    folderName: cachedDirHandle.name || activeDirectFolderName || 'RustySquirrel',
                  };
                }
              }
            }

            activePostSlideProgress = { done: 0, total: items.length };
            refreshAllPostButtons();
            syncPostQueueBar();

            if (directTarget) {
              const wr = await writeDirectTargetItems(directTarget, items, 'post', (done, total) => {
                activePostSlideProgress = { done, total };
                refreshAllPostButtons();
                syncPostQueueBar();
              });
              jobSucceeded = (wr?.succeededCount || 0) > 0;
            } else if (effectiveMode === 'zip_bundle') {
              const zr = await sendBatchDownloadAndVerify(items, {
                source: 'post',
                trackProgress: true,
                downloadMode: 'zip_bundle',
                forceZip: items.length > 1,
              });
              jobSucceeded = Boolean(zr?.ok) && (zr?.succeededCount || 0) > 0;
            } else {
              const br = await sendBatchDownloadAndVerify(items, {
                source: 'post',
                trackProgress: true,
                downloadMode: 'browser',
              });
              jobSucceeded = Boolean(br?.ok) && (br?.succeededCount || 0) > 0;
            }
          }
        } catch {
          jobSucceeded = false;
        }

        if (jobSucceeded) {
          downloadedShortcodes.add(jobKey);
          failedPostShortcodes.delete(jobKey);
          postQueueCompletedCount++;
        } else {
          failedPostShortcodes.add(jobKey);
        }

        activePostQueueJob = null;
        activePostSlideProgress = null;
        activeLiveFileProgress = null;
        refreshAllPostButtons();
        syncPostQueueBar();

        // Rate-limit-safe pause before starting next queued post
        if (postDownloadQueue.length > 0 && !postQueueCancelled) {
          await sleep(750);
        }
      }
    } finally {
      activePostQueueJob = null;
      activePostSlideProgress = null;
      activeLiveFileProgress = null;
      postQueueRunning = false;
      refreshAllPostButtons();
      if (postQueueCancelled) {
        syncPostQueueBar(t('queueCancelledSummary', { count: postQueueCompletedCount }));
      } else if (postQueueCompletedCount > 0) {
        syncPostQueueBar(t('queueDoneSummary', { count: postQueueCompletedCount }));
      } else {
        syncPostQueueBar('');
      }
    }
  }

  function enqueuePostDownloadJob(job) {
    const sc = String(job?.shortcode || '').trim();
    const key = normalizeShortcodeKey(sc);
    if (!key) return { added: false, position: 0 };
    if (activePostQueueJob && normalizeShortcodeKey(activePostQueueJob.shortcode) === key) {
      return { added: false, position: 0 };
    }
    const existingIdx = postDownloadQueue.findIndex((item) => normalizeShortcodeKey(item.shortcode) === key);
    if (existingIdx !== -1) {
      return { added: false, position: existingIdx + 1 };
    }
    postDownloadQueue.push({
      shortcode: sc,
      category: job.category === 'reel' ? 'reel' : 'post',
      directTarget: job.directTarget || null,
    });
    failedPostShortcodes.delete(key);
    refreshAllPostButtons();
    syncPostQueueBar();
    processPostDownloadQueue();
    return { added: true, position: postDownloadQueue.length };
  }

  function createCompactPostButton(initialShortcode = '', initialCategory = 'post') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.rustySquirrelBtn = '1';
    if (initialShortcode) btn.dataset.shortcode = initialShortcode;
    btn.dataset.category = initialCategory || 'post';
    btn.style.cssText =
      'display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 10px;border-radius:999px;border:1px solid transparent;backdrop-filter:blur(10px);font-family:system-ui,-apple-system,sans-serif;font-size:12px;font-weight:600;line-height:1;cursor:pointer;flex-shrink:0;white-space:nowrap;transition:background .15s,border-color .15s,color .15s,transform .15s;';

    applyPostButtonVisualState(btn, false);

    btn.addEventListener('mouseenter', () => applyPostButtonVisualState(btn, true));
    btn.addEventListener('mouseleave', () => applyPostButtonVisualState(btn, false));
    return btn;
  }

  // Temukan slot tepat di sebelah ikon Bookmark (Simpan) agar sejajar 1 baris tanpa memecah CSS Grid Instagram.
  // Bekerja pada <article> (feed/halaman post) MAUPUN div[role="dialog"] (modal dari Saved/Profil).
  function findPostButtonSlot(container) {
    if (!container) return null;
    const actionNeighborRegex =
      /^(like|unlike|suka|batal suka|comment|komentari|komentar|repost|share|share post|bagikan|bagikan postingan)$/i;

    const sections = Array.from(container.querySelectorAll('section')).filter((sec) => {
      if (sec.querySelector('form, textarea')) return false;
      const nativeSvgs = Array.from(sec.querySelectorAll('svg')).filter(
        (svg) => !svg.closest('[data-rusty-squirrel-btn="1"]')
      );
      return nativeSvgs.length >= 3 && nativeSvgs.length <= 9;
    });

    const scoredSections = [...sections].sort((a, b) => {
      const aMatch = Array.from(a.querySelectorAll('svg'))
        .filter((svg) => !svg.closest('[data-rusty-squirrel-btn="1"]'))
        .some((svg) => actionNeighborRegex.test(getSvgAccessibleLabel(svg)) || isBookmarkSvgGeometry(svg));
      const bMatch = Array.from(b.querySelectorAll('svg'))
        .filter((svg) => !svg.closest('[data-rusty-squirrel-btn="1"]'))
        .some((svg) => actionNeighborRegex.test(getSvgAccessibleLabel(svg)) || isBookmarkSvgGeometry(svg));
      if (aMatch !== bMatch) return aMatch ? -1 : 1;
      return a.querySelectorAll('*').length - b.querySelectorAll('*').length;
    });

    const resolveBookmarkSlotFromControl = (bookmarkControl, stopParent) => {
      let slot = bookmarkControl;
      while (
        slot.parentElement &&
        slot.parentElement !== stopParent &&
        Array.from(slot.parentElement.querySelectorAll('svg')).filter(
          (svg) => !svg.closest('[data-rusty-squirrel-btn="1"]')
        ).length === 1
      ) {
        slot = slot.parentElement;
      }
      if (slot && slot.parentElement) {
        return { container: slot, mode: 'before-bookmark' };
      }
      return null;
    };

    const actionSection = scoredSections[0] || null;
    if (actionSection) {
      const iconControls = Array.from(actionSection.querySelectorAll('button, [role="button"]')).filter(
        (el) => !el.dataset?.rustySquirrelBtn && el.querySelector('svg') && el.getBoundingClientRect().width > 0
      );
      let bookmarkControl =
        iconControls.find((el) => isBookmarkSvgGeometry(el.querySelector('svg'))) ||
        iconControls.find((el) => hasBookmarkLabel(el.querySelector('svg'))) ||
        iconControls[iconControls.length - 1];
      if (bookmarkControl) {
        const slotTarget = resolveBookmarkSlotFromControl(bookmarkControl, actionSection);
        if (slotTarget) return slotTarget;
      }
    }

    // Cadangan action bar non-<section>: beberapa layout modal Instagram memakai <div> untuk baris Like/Comment/Bookmark
    const looseBookmarkBtn = Array.from(container.querySelectorAll('button, [role="button"]')).find((el) => {
      if (el.dataset?.rustySquirrelBtn) return false;
      if (el.closest('header, form')) return false;
      const svg = el.querySelector('svg');
      if (!svg || el.getBoundingClientRect().width <= 0) return false;
      return isBookmarkSvgGeometry(svg) || hasBookmarkLabel(svg);
    });
    if (looseBookmarkBtn) {
      const slotTarget = resolveBookmarkSlotFromControl(looseBookmarkBtn, container);
      if (slotTarget) return slotTarget;
    }

    // Cadangan rapi: HANYA di kanan <header> tepat sebelum tombol titik tiga (•••),
    // JANGAN PERNAH menempel di sebelah tombol Follow / username!
    const header = container.querySelector('header');
    if (header) {
      const moreOptRegex = /^(more options|opsi lainnya|lainnya|more)$/i;
      const isMoreOptionsIconBtn = (el) => {
        if (!el || el.dataset?.rustySquirrelBtn) return false;
        const svg = el.querySelector('svg');
        if (!svg || el.getBoundingClientRect().width <= 0) return false;
        const label = String(
          el.getAttribute('aria-label') || getSvgAccessibleLabel(svg) || ''
        ).trim();
        if (moreOptRegex.test(label)) return true;
        // Instagram's "•••" icon renders 3 <circle> dots inside the SVG
        return svg.querySelectorAll('circle').length >= 3;
      };
      const moreBtn = Array.from(header.querySelectorAll('button, [role="button"]'))
        .filter(isMoreOptionsIconBtn)
        .pop();
      if (moreBtn && moreBtn.parentElement) {
        return { container: moreBtn.parentElement, anchor: moreBtn, mode: 'header-before-more' };
      }
    }

    return null;
  }

  function collectPostButtonContainers() {
    const containers = [];
    const articles = Array.from(document.querySelectorAll('article'));
    for (const article of articles) {
      containers.push(article);
    }
    // Modern Instagram renders Saved & Profile post modals in div[role="dialog"] without an <article> wrapper
    const dialogs = Array.from(document.querySelectorAll('div[role="dialog"]'));
    for (const dialog of dialogs) {
      if (dialog.id === DOCK_ID || dialog.closest(\`#\${DOCK_ID}\`)) continue;
      const rect = dialog.getBoundingClientRect();
      if (rect.width < 280 || rect.height < 220) continue;
      // Skip if this dialog already wraps an <article> that owns the post's action section
      const innerArticle = dialog.querySelector('article');
      if (innerArticle && findPostButtonSlot(innerArticle)) continue;
      if (dialog.querySelector('section, header')) {
        containers.push(dialog);
      }
    }
    return containers;
  }

  function mountPostButtonIntoTarget(btn, target) {
    btn.dataset.rustySlotMode = target.mode;
    if (target.mode === 'before-bookmark') {
      btn.style.marginRight = '0px';
      target.container.style.display = 'inline-flex';
      target.container.style.alignItems = 'center';
      target.container.style.justifyContent = 'flex-end';
      target.container.style.gap = '10px';
      target.container.insertBefore(btn, target.container.firstChild);
    } else if (target.anchor) {
      btn.style.marginRight = '8px';
      target.container.insertBefore(btn, target.anchor);
    }
  }

  function injectOneClickButtons() {
    collectPostButtonContainers().forEach((container) => {
      const existingBtn = container.querySelector('button[data-rusty-squirrel-btn="1"]');
      if (existingBtn) {
        // Jika tombol sempat terpasang di header saat action bar belum termuat, pindahkan ke sebelah Bookmark begitu muncul
        if (existingBtn.dataset.rustySlotMode === 'header-before-more') {
          const upgradedTarget = findPostButtonSlot(container);
          if (upgradedTarget && upgradedTarget.mode === 'before-bookmark') {
            mountPostButtonIntoTarget(existingBtn, upgradedTarget);
          }
        }
        // Keep button synced when shortcode appears late or user navigates Next/Prev inside a Saved modal
        const info = extractPostInfoFromArticle(container);
        if (info.shortcode && existingBtn.dataset.shortcode !== info.shortcode) {
          existingBtn.dataset.shortcode = info.shortcode;
          existingBtn.dataset.category = info.category;
          applyPostButtonVisualState(existingBtn);
        }
        return;
      }

      const target = findPostButtonSlot(container);
      if (!target) return;
      container.setAttribute(BTN_ATTR, '1');

      const initialInfo = extractPostInfoFromArticle(container);
      const btn = createCompactPostButton(initialInfo.shortcode, initialInfo.category);

      btn.addEventListener('click', async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (btn.dataset.rsClicking === '1') return;

        const resolved = extractPostInfoFromArticle(container);
        const sc = resolved.shortcode || btn.dataset.shortcode || '';
        const cat = resolved.category || btn.dataset.category || 'post';
        if (sc) {
          btn.dataset.shortcode = sc;
          btn.dataset.category = cat;
        }

        if (!sc) {
          const { iconWrap, labelEl } = ensurePostButtonSlots(btn);
          btn.dataset.rsIconKey = 'alert';
          iconWrap.innerHTML = createAlertSvg();
          labelEl.textContent = t('failed');
          setTimeout(() => applyPostButtonVisualState(btn), 1800);
          return;
        }

        // Ignore duplicate click if already active or queued
        const currentState = computePostButtonVisualState(sc).state;
        if (currentState === 'downloading' || currentState === 'queued') {
          return;
        }

        // In Direct Folder mode, fast-path synchronously when unified folder handle is already granted
        // so queuing a second/third post while a batch is active registers on the very first click.
        let directTarget = null;
        if (activeConfig.downloadMode === 'direct_folder') {
          const knownFolderName = activeDirectFolderMeta?.name || activeDirectFolderName || '';
          if (extDirectFolderGranted && knownFolderName) {
            directTarget = {
              ok: true,
              useExtensionHandle: true,
              handle: null,
              folderName: knownFolderName,
            };
          } else {
            btn.dataset.rsClicking = '1';
            try {
              const pick = await acquireDirectTarget(false);
              if (!pick.ok) return;
              directTarget = pick;
            } finally {
              delete btn.dataset.rsClicking;
            }
          }
        }

        enqueuePostDownloadJob({ shortcode: sc, category: cat, directTarget });
      });

      mountPostButtonIntoTarget(btn, target);
    });
  }

  function computeFloatingDockPlacement(mode, viewportWidth) {
    if (viewportWidth < 768) {
      return { anchor: 'bottom-bar', bottom: '68px', left: '12px', right: '12px' };
    }
    // Saved page anchors cleanly at top-center in Instagram's open header space
    if (mode === 'saved') {
      return { anchor: 'top-center', top: '14px', left: '50%', transform: 'translateX(-50%)' };
    }
    // Stories overlay has a top-right Close (X) button and no bottom-right Messages widget
    if (mode === 'story') {
      return { anchor: 'bottom-right', bottom: '20px', right: '20px' };
    }
    // Profile & Reels have Instagram's floating bottom-right Messages widget -> anchor top-right cleanly
    return { anchor: 'top-right', top: '16px', right: '20px' };
  }

  function getDockCapabilityFlags(mode, downloadMode = 'browser') {
    return {
      hasAdvancedOptions: mode === 'saved' || mode === 'profile' || downloadMode === 'direct_folder',
      canCollapseToAcorn: true,
      defaultCollapsed: true,
      defaultAdvancedOpen: false,
    };
  }

  function ensureDockResetStyle() {
    if (document.getElementById(DOCK_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = DOCK_STYLE_ID;
    style.textContent =
      \`#\${DOCK_ID},#\${DOCK_ID} *,#\${DOCK_ID} *::before,#\${DOCK_ID} *::after{box-sizing:border-box !important;}#\${DOCK_ID} *{max-width:100%;}\`;
    (document.head || document.documentElement).appendChild(style);
  }

  function clampDockCoordinates(left, top, width, height, viewportWidth, viewportHeight, margin = 8) {
    const safeW = Math.max(36, Number.isFinite(width) ? width : 36);
    const safeH = Math.max(36, Number.isFinite(height) ? height : 36);
    const maxLeft = Math.max(margin, viewportWidth - safeW - margin);
    const maxTop = Math.max(margin, viewportHeight - safeH - margin);
    return {
      left: Math.round(Math.min(Math.max(margin, left), maxLeft)),
      top: Math.round(Math.min(Math.max(margin, top), maxTop)),
    };
  }

  function keepDockWithinViewport(dock) {
    if (!dock || dock.dataset.customPos !== '1') return;
    const rect = dock.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const clamped = clampDockCoordinates(
      rect.left,
      rect.top,
      rect.width,
      rect.height,
      window.innerWidth || 1280,
      window.innerHeight || 800
    );
    dock.style.left = \`\${clamped.left}px\`;
    dock.style.top = \`\${clamped.top}px\`;
    dock.style.right = 'auto';
    dock.style.bottom = 'auto';
    dock.style.transform = 'none';
  }

  function readDockCollapsedPref(mode) {
    try {
      const stored = window.sessionStorage?.getItem(DOCK_COLLAPSED_PREFIX + mode);
      if (stored === '0') return false;
      if (stored === '1') return true;
      return true;
    } catch {
      return true;
    }
  }

  function saveDockCollapsedPref(mode, collapsed) {
    try {
      window.sessionStorage?.setItem(DOCK_COLLAPSED_PREFIX + mode, collapsed ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }

  function applyDockPosition(dock, mode) {
    try {
      const raw = window.sessionStorage?.getItem(DOCK_POS_PREFIX + mode);
      if (raw) {
        const saved = JSON.parse(raw);
        if (typeof saved?.left === 'number' && typeof saved?.top === 'number') {
          const isBadge = dock.dataset.collapsed === '1';
          const clamped = clampDockCoordinates(
            saved.left,
            saved.top,
            dock.offsetWidth || (isBadge ? 38 : 260),
            dock.offsetHeight || (isBadge ? 38 : 44),
            window.innerWidth || 1280,
            window.innerHeight || 800
          );
          dock.style.left = \`\${clamped.left}px\`;
          dock.style.top = \`\${clamped.top}px\`;
          dock.style.right = 'auto';
          dock.style.bottom = 'auto';
          dock.style.transform = 'none';
          dock.dataset.customPos = '1';
          return;
        }
      }
    } catch {
      // Ignore storage errors
    }

    const placement = computeFloatingDockPlacement(mode, window.innerWidth || 1280);
    const collapseMobileBar = dock.dataset.collapsed === '1' && placement.anchor === 'bottom-bar';
    dock.dataset.customPos = '0';
    dock.style.top = placement.top || 'auto';
    dock.style.bottom = placement.bottom || 'auto';
    dock.style.left = collapseMobileBar ? 'auto' : placement.left || 'auto';
    dock.style.right = placement.right || 'auto';
    dock.style.transform = placement.transform || 'none';
  }

  function attachDockDragBehavior(handle, dock, mode, options = {}) {
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let offsetX = 0;
    let offsetY = 0;

    handle.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      const rect = dock.getBoundingClientRect();
      dragging = true;
      moved = false;
      startX = ev.clientX;
      startY = ev.clientY;
      offsetX = ev.clientX - rect.left;
      offsetY = ev.clientY - rect.top;
      handle.style.cursor = 'grabbing';
      handle.setPointerCapture?.(ev.pointerId);
      dock.style.transform = 'none';
      dock.style.left = \`\${rect.left}px\`;
      dock.style.top = \`\${rect.top}px\`;
      dock.style.right = 'auto';
      dock.style.bottom = 'auto';
    });

    handle.addEventListener('pointermove', (ev) => {
      if (!dragging) return;
      if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) >= 5) {
        moved = true;
        dock.dataset.customPos = '1';
      }
      if (!moved) return;
      const rect = dock.getBoundingClientRect();
      const clamped = clampDockCoordinates(
        ev.clientX - offsetX,
        ev.clientY - offsetY,
        rect.width,
        rect.height,
        window.innerWidth || 1280,
        window.innerHeight || 800
      );
      dock.style.left = \`\${clamped.left}px\`;
      dock.style.top = \`\${clamped.top}px\`;
    });

    const stopDrag = (ev) => {
      if (!dragging) return;
      dragging = false;
      handle.style.cursor = options.idleCursor || 'grab';
      handle.releasePointerCapture?.(ev.pointerId);
      if (moved) {
        try {
          const rect = dock.getBoundingClientRect();
          window.sessionStorage?.setItem(
            DOCK_POS_PREFIX + mode,
            JSON.stringify({ left: Math.round(rect.left), top: Math.round(rect.top) })
          );
        } catch {
          // Ignore
        }
      } else {
        if (dock.dataset.customPos !== '1') {
          applyDockPosition(dock, mode);
        }
        if (typeof options.onTap === 'function') {
          options.onTap();
        }
      }
    };

    handle.addEventListener('pointerup', stopDrag);
    handle.addEventListener('pointercancel', stopDrag);
  }

  function createDragHandle(dock, mode) {
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.title = t('dragDockTitle');
    handle.setAttribute('aria-label', t('dragDockTitle'));
    handle.innerHTML =
      '<svg width="10" height="14" viewBox="0 0 12 14" fill="currentColor" aria-hidden="true"><circle cx="3.5" cy="2.5" r="1.2"/><circle cx="8.5" cy="2.5" r="1.2"/><circle cx="3.5" cy="7" r="1.2"/><circle cx="8.5" cy="7" r="1.2"/><circle cx="3.5" cy="11.5" r="1.2"/><circle cx="8.5" cy="11.5" r="1.2"/></svg>';
    handle.style.cssText =
      'display:inline-flex;align-items:center;justify-content:center;width:16px;height:28px;padding:0;border:none;border-radius:6px;background:transparent;color:rgba(248,250,252,0.48);cursor:grab;flex-shrink:0;touch-action:none;';
    attachDockDragBehavior(handle, dock, mode, { idleCursor: 'grab' });
    return handle;
  }

  const RESERVED_IG_TOP_ROUTES = new Set([
    '', 'p', 'reel', 'reels', 'stories', 'explore', 'direct', 'accounts', 'saved',
    'tv', 'create', 'about', 'legal', 'developer', 'emails', 'nametag', 'session',
    'challenge', 'your_activity', 'archive', 'notifications', 'api', 'graphql',
    'static', 'web', 'lite', 'oauth', 'privacy', 'terms', 'directory', 'locations',
    'tags', 'audio', 'popular', 'channels', 'broadcast', 'press', 'blog',
  ]);

  function parseProfilePageUrl(href) {
    if (!href) return null;
    let pathname = '';
    try {
      const parsed = new URL(href);
      if (!/(^|\\.)instagram\\.com$/i.test(parsed.hostname)) return null;
      pathname = parsed.pathname;
    } catch {
      return null;
    }
    const segments = pathname.split('/').filter(Boolean);
    if (segments.length === 0 || segments.length > 2) return null;
    const username = segments[0];
    if (!/^[A-Za-z0-9._]{1,30}$/.test(username)) return null;
    if (RESERVED_IG_TOP_ROUTES.has(username.toLowerCase())) return null;
    if (segments.length === 1) return { username, tab: 'posts' };
    const sub = segments[1].toLowerCase();
    if (sub === 'reels') return { username, tab: 'reels' };
    if (sub === 'tagged') return { username, tab: 'tagged' };
    if (sub === 'channel') return { username, tab: 'posts' };
    return null;
  }

  function shouldPreserveFloatingDock(
    existingMode,
    nextMode,
    isSavedRunning,
    isProfileRunning,
    hasDialog,
    pathname,
    isSavedReviewActive,
    isProfileReviewActive
  ) {
    if (existingMode === 'saved') {
      if (isSavedRunning || isSavedReviewActive) return true;
      if (hasDialog && /^\\/(?:[^/]+\\/)?(?:p|reel)\\//.test(pathname || '')) return true;
      return false;
    }
    if (existingMode === 'profile') {
      if (isProfileRunning || isProfileReviewActive) return true;
      if (hasDialog && /^\\/(?:[^/]+\\/)?(?:p|reel)\\//.test(pathname || '')) return true;
      return false;
    }
    return false;
  }

  // Dock Liquid Glass mengambang bebas tabrakan (kanan atas pada /saved/, /reels/, & halaman profil
  // agar tidak menimpa Messages, kanan bawah pada Story/Highlight, serta bisa digeser bebas dengan drag handle)
  function syncFloatingMediaDock() {
    const href = window.location.href;
    const path = window.location.pathname;
    const isSavedPage = Boolean(parseSavedPageUrl(href));
    const isStoryOrHighlight = path.startsWith('/stories/');
    const hasInjectedArticleBtn = Boolean(document.querySelector(\`article[\${BTN_ATTR}="1"]\`));
    const isFullscreenReel =
      path === '/reels' ||
      path.startsWith('/reels/') ||
      (path.startsWith('/reel/') && !hasInjectedArticleBtn);
    const profileTarget =
      !isSavedPage && !isStoryOrHighlight && !isFullscreenReel ? parseProfilePageUrl(href) : null;
    const existing = document.getElementById(DOCK_ID);
    const nextMode = isSavedPage
      ? 'saved'
      : isStoryOrHighlight
        ? 'story'
        : isFullscreenReel
          ? 'reel'
          : profileTarget
            ? 'profile'
            : null;
    const nextProfileUser = profileTarget?.username || '';

    // Jangan pernah menghancurkan atau me-reset dock Saved/Profil saat modal postingan (/p/... atau /reel/...)
    // terbuka sementara, saat batch sedang berjalan, atau saat Mode Pilah sedang aktif!
    if (
      existing &&
      shouldPreserveFloatingDock(
        existing.dataset.mode || null,
        nextMode,
        savedBatchRunning,
        profileBatchRunning,
        Boolean(findActivePostDialog()),
        path,
        savedReviewModeActive,
        profileReviewModeActive
      )
    ) {
      return;
    }

    if (!nextMode) {
      if (typeof savedReviewCleanupFn === 'function') savedReviewCleanupFn();
      if (typeof profileReviewCleanupFn === 'function') profileReviewCleanupFn();
      if (existing) existing.remove();
      return;
    }

    const mode = nextMode;
    const dlMode = activeConfig.downloadMode || 'browser';
    const nextStorySubmode = mode === 'story' ? (path.includes('/stories/highlights/') ? 'highlight' : 'story') : '';
    if (
      existing &&
      existing.dataset.mode === mode &&
      existing.dataset.lang === activeLang &&
      existing.dataset.dlMode === dlMode &&
      (mode !== 'profile' || existing.dataset.profileUser === nextProfileUser)
    ) {
      if (mode === 'story' && existing.dataset.storySubmode !== nextStorySubmode) {
        existing.dataset.storySubmode = nextStorySubmode;
        const nextLabel = nextStorySubmode === 'highlight' ? t('dockModeHighlight') : t('dockModeStory');
        const metaEl = existing.querySelector('[data-rusty-dock-brand-meta="1"]');
        if (metaEl) metaEl.textContent = \`Rusty · \${nextLabel}\`;
        const acornEl = existing.querySelector('[data-rusty-dock-acorn="1"]');
        if (acornEl) {
          acornEl.title = t('expandDockTitle', { mode: nextLabel });
          acornEl.setAttribute('aria-label', t('expandDockTitle', { mode: nextLabel }));
        }
      }
      return;
    }
    if (typeof savedReviewCleanupFn === 'function') savedReviewCleanupFn();
    if (typeof profileReviewCleanupFn === 'function') profileReviewCleanupFn();
    if (existing) existing.remove();

    ensureDockResetStyle();
    const dock = document.createElement('div');
    dock.id = DOCK_ID;
    dock.dataset.mode = mode;
    dock.dataset.lang = activeLang;
    dock.dataset.dlMode = dlMode;
    if (mode === 'story') dock.dataset.storySubmode = nextStorySubmode;
    if (mode === 'profile') dock.dataset.profileUser = nextProfileUser;

    const capabilities = getDockCapabilityFlags(mode, dlMode);
    let isCollapsed = readDockCollapsedPref(mode);
    let isOptionsOpen = capabilities.defaultAdvancedOpen;

    const EXPANDED_DOCK_CSS =
      'position:fixed;z-index:2147483640;display:flex;flex-direction:column;gap:6px;padding:6px 8px;border-radius:16px;background:rgba(15,17,24,0.90);backdrop-filter:blur(20px) saturate(180%);-webkit-backdrop-filter:blur(20px) saturate(180%);border:1px solid rgba(255,255,255,0.16);box-shadow:0 12px 32px rgba(0,0,0,0.48);font-family:system-ui,-apple-system,sans-serif;color:#f8fafc;max-width:min(490px,calc(100vw - 20px));max-height:calc(100vh - 20px);overflow:hidden;box-sizing:border-box;';
    const COLLAPSED_DOCK_CSS =
      'position:fixed;z-index:2147483640;display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;padding:0;border-radius:999px;background:rgba(15,17,24,0.92);backdrop-filter:blur(20px) saturate(180%);-webkit-backdrop-filter:blur(20px) saturate(180%);border:1px solid rgba(251,191,36,0.38);box-shadow:0 10px 26px rgba(0,0,0,0.50);font-family:system-ui,-apple-system,sans-serif;color:#f8fafc;overflow:hidden;box-sizing:border-box;';

    dock.style.cssText = isCollapsed ? COLLAPSED_DOCK_CSS : EXPANDED_DOCK_CSS;

    const isHighlightPage = mode === 'story' && window.location.pathname.includes('/stories/highlights/');
    const modeLabelText =
      mode === 'saved'
        ? t('dockModeSaved')
        : mode === 'profile'
          ? t('dockModeProfile')
          : mode === 'story'
            ? isHighlightPage
              ? t('dockModeHighlight')
              : t('dockModeStory')
            : t('dockModeReel');

    // Compact 38x38 Acorn (buah ek) mini trigger when dock is collapsed
    const acornBtn = document.createElement('button');
    acornBtn.type = 'button';
    acornBtn.dataset.rustyDockAcorn = '1';
    acornBtn.title = t('expandDockTitle', { mode: modeLabelText });
    acornBtn.setAttribute('aria-label', t('expandDockTitle', { mode: modeLabelText }));
    acornBtn.style.cssText =
      'position:relative;display:none;align-items:center;justify-content:center;width:38px;height:38px;padding:0;border:none;border-radius:999px;background:transparent;cursor:pointer;touch-action:none;flex-shrink:0;';
    acornBtn.innerHTML = createAcornSvg(20);

    const acornActivityDot = document.createElement('span');
    acornActivityDot.style.cssText =
      'position:absolute;top:4px;right:4px;width:8px;height:8px;border-radius:999px;background:#e1306c;box-shadow:0 0 0 2px rgba(15,17,24,0.95);display:none;';
    acornBtn.appendChild(acornActivityDot);

    const setAcornBusy = (busy) => {
      acornActivityDot.style.display = busy ? 'block' : 'none';
    };

    // Expanded container: single sleek main row + optional collapsible Advanced Options drawer + on-demand status tray
    const expandedWrap = document.createElement('div');
    expandedWrap.dataset.rustyDockExpanded = '1';
    expandedWrap.style.cssText =
      'display:flex;flex-direction:column;gap:6px;width:100%;min-width:0;max-width:100%;max-height:calc(100vh - 34px);overflow-y:auto;overflow-x:hidden;box-sizing:border-box;';

    const mainBar = document.createElement('div');
    mainBar.dataset.rustyDockMainBar = '1';
    mainBar.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;width:100%;min-width:0;max-width:100%;box-sizing:border-box;';

    const leftCluster = document.createElement('div');
    leftCluster.style.cssText = 'display:inline-flex;align-items:center;gap:5px;min-width:0;max-width:100%;flex-shrink:1;';
    leftCluster.appendChild(createDragHandle(dock, mode));

    const dockBrand = document.createElement('div');
    dockBrand.dataset.rustyDockHeader = '1';
    dockBrand.style.cssText =
      'display:inline-flex;align-items:center;gap:6px;padding-right:7px;margin-right:1px;border-right:1px solid rgba(255,255,255,0.13);white-space:nowrap;user-select:none;min-width:0;max-width:100%;overflow:hidden;';

    const iconImg = document.createElement('img');
    iconImg.src = RUSTY_ICON_DATA_URL;
    iconImg.alt = 'Rusty Squirrel';
    iconImg.width = 18;
    iconImg.height = 18;
    iconImg.style.cssText = 'width:18px;height:18px;border-radius:5px;display:block;flex-shrink:0;';
    dockBrand.appendChild(iconImg);

    const brandMeta = document.createElement('span');
    brandMeta.dataset.rustyDockBrandMeta = '1';
    brandMeta.style.cssText =
      'font-size:11.5px;font-weight:600;color:#e2e8f0;letter-spacing:0.01em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    brandMeta.textContent = \`Rusty · \${modeLabelText}\`;
    dockBrand.appendChild(brandMeta);
    leftCluster.appendChild(dockBrand);

    const actionCluster = document.createElement('div');
    actionCluster.style.cssText =
      'display:inline-flex;align-items:center;flex-wrap:wrap;gap:5px;min-width:0;max-width:100%;flex:1 1 auto;';

    const utilityCluster = document.createElement('div');
    utilityCluster.style.cssText =
      'display:inline-flex;align-items:center;gap:4px;flex-shrink:0;margin-left:auto;';

    const makeIconControlBtn = (svgHtml, titleText, active = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = titleText;
      b.setAttribute('aria-label', titleText);
      b.innerHTML = svgHtml;
      b.style.cssText = active
        ? 'display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border-radius:999px;border:1px solid rgba(225,48,108,0.55);background:rgba(225,48,108,0.18);color:#fda4af;cursor:pointer;flex-shrink:0;box-sizing:border-box;'
        : 'display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border-radius:999px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#cbd5e1;cursor:pointer;flex-shrink:0;box-sizing:border-box;';
      return b;
    };

    const optionsDrawer = document.createElement('div');
    optionsDrawer.dataset.rustyDockOptions = '1';
    optionsDrawer.style.cssText =
      'display:none;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:7px 4px 2px;border-top:1px solid rgba(255,255,255,0.10);width:100%;min-width:0;max-width:100%;overflow:hidden;box-sizing:border-box;';

    let optionsToggleBtn = null;
    if (capabilities.hasAdvancedOptions) {
      optionsToggleBtn = makeIconControlBtn(createOptionsSvg(), t('advancedOptionsTitle'), false);
      optionsToggleBtn.dataset.rustyDockOptionsBtn = '1';
      optionsToggleBtn.setAttribute('aria-expanded', 'false');
      optionsToggleBtn.addEventListener('click', () => {
        isOptionsOpen = !isOptionsOpen;
        optionsDrawer.style.display = isOptionsOpen ? 'flex' : 'none';
        optionsToggleBtn.setAttribute('aria-expanded', isOptionsOpen ? 'true' : 'false');
        optionsToggleBtn.style.border = isOptionsOpen
          ? '1px solid rgba(225,48,108,0.55)'
          : '1px solid rgba(255,255,255,0.14)';
        optionsToggleBtn.style.background = isOptionsOpen
          ? 'rgba(225,48,108,0.18)'
          : 'rgba(255,255,255,0.06)';
        optionsToggleBtn.style.color = isOptionsOpen ? '#fda4af' : '#cbd5e1';
        requestAnimationFrame(() => keepDockWithinViewport(dock));
      });
      utilityCluster.appendChild(optionsToggleBtn);
    }

    const collapseBtn = makeIconControlBtn(createCollapseSvg(), t('collapseDockTitle'), false);
    collapseBtn.dataset.rustyDockCollapse = '1';
    utilityCluster.appendChild(collapseBtn);

    const applyCollapsedVisualState = (nextCollapsed, persist = true) => {
      isCollapsed = Boolean(nextCollapsed);
      dock.dataset.collapsed = isCollapsed ? '1' : '0';
      if (persist) saveDockCollapsedPref(mode, isCollapsed);
      const keepCustomLeft = dock.dataset.customPos === '1' ? dock.style.left : '';
      const keepCustomTop = dock.dataset.customPos === '1' ? dock.style.top : '';
      dock.style.cssText = isCollapsed ? COLLAPSED_DOCK_CSS : EXPANDED_DOCK_CSS;
      if (dock.dataset.customPos === '1' && keepCustomLeft && keepCustomTop) {
        dock.style.left = keepCustomLeft;
        dock.style.top = keepCustomTop;
        dock.style.right = 'auto';
        dock.style.bottom = 'auto';
        dock.style.transform = 'none';
      } else {
        applyDockPosition(dock, mode);
      }
      expandedWrap.style.display = isCollapsed ? 'none' : 'flex';
      acornBtn.style.display = isCollapsed ? 'inline-flex' : 'none';
      requestAnimationFrame(() => keepDockWithinViewport(dock));
    };

    collapseBtn.addEventListener('click', () => applyCollapsedVisualState(true, true));
    attachDockDragBehavior(acornBtn, dock, mode, {
      idleCursor: 'pointer',
      onTap: () => applyCollapsedVisualState(false, true),
    });

    mainBar.appendChild(leftCluster);
    mainBar.appendChild(actionCluster);
    mainBar.appendChild(utilityCluster);
    expandedWrap.appendChild(mainBar);
    if (capabilities.hasAdvancedOptions) {
      expandedWrap.appendChild(optionsDrawer);
    }
    dock.appendChild(expandedWrap);
    dock.appendChild(acornBtn);

    const makeDockBtn = (text, primary, tooltip = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = \`\${createDownloadSvg()}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">\${text}</span>\`;
      if (tooltip) b.title = tooltip;
      b.style.cssText = primary
        ? 'display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 11px;border-radius:999px;border:none;background:linear-gradient(135deg,#e1306c,#c13584,#f56040);color:#ffffff;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;max-width:100%;overflow:hidden;box-sizing:border-box;flex-shrink:0;'
        : 'display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 10px;border-radius:999px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.08);color:#f8fafc;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;max-width:100%;overflow:hidden;box-sizing:border-box;flex-shrink:0;';
      return b;
    };

    const createDirectFolderDockBtn = (onFolderStatus) => {
      if (dlMode !== 'direct_folder') return null;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.title = t('changeFolderTitle');
      btn.style.cssText =
        'display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 10px;border-radius:999px;border:1px solid rgba(16,185,129,0.42);background:rgba(16,185,129,0.14);color:#6ee7b7;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;max-width:min(170px,100%);overflow:hidden;text-overflow:ellipsis;box-sizing:border-box;';
      const renderLabel = (name) => {
        if (!btn.isConnected && directFolderLabelUpdaters.has(renderLabel)) {
          directFolderLabelUpdaters.delete(renderLabel);
          return;
        }
        btn.textContent = name ? \`📁 \${name}\` : \`📁 \${t('pickFolder')}\`;
      };
      renderLabel(activeDirectFolderMeta?.name || activeDirectFolderName);
      directFolderLabelUpdaters.add(renderLabel);
      refreshExtensionDirectFolderStatus();
      btn.addEventListener('click', async () => {
        await openUnifiedDirectFolderPicker();
        addDiagLog('FS', 'Opened unified Direct Folder Settings (#direct-folder)');
        onFolderStatus?.(t('unifiedFolderOpened'));
      });
      return btn;
    };

    const createCompactFileProgress = (allowedSources) => {
      const wrap = document.createElement('div');
      wrap.style.cssText =
        'width:100%;min-width:0;max-width:100%;display:none;flex-direction:column;gap:4px;padding:5px 7px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.09);overflow:hidden;box-sizing:border-box;';
      const label = document.createElement('div');
      label.style.cssText =
        'width:100%;min-width:0;font-size:10.5px;font-weight:600;color:#cbd5e1;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      const track = document.createElement('div');
      track.style.cssText =
        'width:100%;height:3px;border-radius:999px;background:rgba(255,255,255,0.12);overflow:hidden;';
      const fill = document.createElement('div');
      fill.style.cssText =
        'width:0%;height:100%;border-radius:999px;background:linear-gradient(90deg,#e1306c,#f56040);transition:width .16s ease;';
      track.appendChild(fill);
      wrap.appendChild(label);
      wrap.appendChild(track);

      const update = (ev) => {
        if (!ev) {
          wrap.style.display = 'none';
          fill.style.width = '0%';
          label.textContent = '';
          return;
        }
        if (!allowedSources.includes(ev.source)) return;
        wrap.style.display = 'flex';
        label.textContent = formatLiveFileProgressLabel(ev);
        const pct = computeFileProgressPercent(ev.bytesReceived, ev.totalBytes);
        if (ev.phase === 'complete') {
          fill.style.width = '100%';
        } else if (pct !== null) {
          fill.style.width = \`\${pct}%\`;
        } else {
          const fallbackPct = Math.min(95, Math.round((Math.max(1, ev.fileIndex || 1) / Math.max(1, ev.totalFiles || 1)) * 100));
          fill.style.width = \`\${fallbackPct}%\`;
        }
      };
      return { wrap, update };
    };

    const createCompactDockLogPanel = () => {
      const statusRow = document.createElement('div');
      statusRow.style.cssText =
        'width:100%;min-width:0;max-width:100%;display:none;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;padding:3px 2px 0;border-top:1px solid rgba(255,255,255,0.08);box-sizing:border-box;';

      const statusText = document.createElement('div');
      statusText.style.cssText =
        'flex:1 1 160px;min-width:0;max-width:100%;font-size:11px;color:#cbd5e1;line-height:1.35;overflow-wrap:anywhere;word-break:break-word;';

      const logActions = document.createElement('div');
      logActions.style.cssText = 'display:inline-flex;align-items:center;gap:4px;flex-shrink:0;margin-left:auto;';

      const toggleLogBtn = document.createElement('button');
      toggleLogBtn.type = 'button';
      toggleLogBtn.style.cssText =
        'display:none;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.07);color:#cbd5e1;font-size:10.5px;font-weight:600;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.textContent = '×';
      dismissBtn.title = t('clearLog');
      dismissBtn.setAttribute('aria-label', t('clearLog'));
      dismissBtn.style.cssText =
        'display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border-radius:999px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.05);color:#94a3b8;font-size:12px;line-height:1;cursor:pointer;flex-shrink:0;box-sizing:border-box;';

      logActions.appendChild(toggleLogBtn);
      logActions.appendChild(dismissBtn);
      statusRow.appendChild(statusText);
      statusRow.appendChild(logActions);

      const logDrawerWrap = document.createElement('div');
      logDrawerWrap.style.cssText =
        'width:100%;min-width:0;max-width:100%;display:none;flex-direction:column;gap:5px;padding-top:4px;box-sizing:border-box;';

      const logHeaderRow = document.createElement('div');
      logHeaderRow.style.cssText =
        'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;width:100%;min-width:0;box-sizing:border-box;';

      const logHeaderTitle = document.createElement('span');
      logHeaderTitle.textContent = t('diagLogTitle');
      logHeaderTitle.style.cssText = 'font-size:10.5px;font-weight:700;color:#94a3b8;';

      const logHeaderBtns = document.createElement('div');
      logHeaderBtns.style.cssText = 'display:inline-flex;align-items:center;flex-wrap:wrap;gap:4px;';

      const copyLogBtn = document.createElement('button');
      copyLogBtn.type = 'button';
      copyLogBtn.textContent = t('copyLog');
      copyLogBtn.style.cssText =
        'height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(56,189,248,0.38);background:rgba(56,189,248,0.14);color:#7dd3fc;font-size:10.5px;font-weight:700;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

      const sendLogBtn = document.createElement('button');
      sendLogBtn.type = 'button';
      sendLogBtn.textContent = t('sendLog');
      sendLogBtn.style.cssText =
        'height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(52,211,153,0.42);background:rgba(16,185,129,0.16);color:#6ee7b7;font-size:10.5px;font-weight:700;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

      const clearLogBtn = document.createElement('button');
      clearLogBtn.type = 'button';
      clearLogBtn.textContent = t('clearLog');
      clearLogBtn.style.cssText =
        'height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#cbd5e1;font-size:10.5px;font-weight:600;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

      const logBox = document.createElement('pre');
      logBox.style.cssText =
        'width:100%;max-width:100%;max-height:145px;overflow:auto;margin:0;padding:7px 8px;border-radius:10px;background:rgba(5,7,11,0.92);border:1px solid rgba(255,255,255,0.12);color:#cbd5e1;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;box-sizing:border-box;';

      sendLogBtn.addEventListener('click', async () => {
        if (diagLogs.length === 0) return;
        sendLogBtn.disabled = true;
        sendLogBtn.textContent = t('sendingLog');
        const res = await dispatchIgDiagnosticLog('manual', diagLogs.slice(-30));
        sendLogBtn.textContent = res?.ok ? t('sentLog') : t('sendLogFail');
        setTimeout(() => {
          sendLogBtn.disabled = false;
          sendLogBtn.textContent = t('sendLog');
        }, 2200);
      });

      logHeaderBtns.appendChild(sendLogBtn);
      logHeaderBtns.appendChild(copyLogBtn);
      logHeaderBtns.appendChild(clearLogBtn);
      logHeaderRow.appendChild(logHeaderTitle);
      logHeaderRow.appendChild(logHeaderBtns);
      logDrawerWrap.appendChild(logHeaderRow);
      logDrawerWrap.appendChild(logBox);

      let logVisible = false;
      let currentMsg = '';
      let currentTone = 'ok';

      const renderLogs = (lines) => {
        const count = lines.length;
        toggleLogBtn.style.display = count > 0 ? 'inline-flex' : 'none';
        toggleLogBtn.textContent = logVisible ? t('logHideShort') : t('logShort', { count });
        const hasErr = lines.some((l) => /\\[(ERR|FAIL)\\]/.test(l));
        toggleLogBtn.style.borderColor = hasErr ? 'rgba(251,113,133,0.48)' : 'rgba(255,255,255,0.16)';
        toggleLogBtn.style.color = hasErr ? '#fda4af' : '#cbd5e1';
        logBox.textContent = lines.join('\\n');
        logDrawerWrap.style.display = logVisible && count > 0 ? 'flex' : 'none';
        statusRow.style.display = currentMsg || count > 0 ? 'flex' : 'none';
        if (logVisible) logBox.scrollTop = logBox.scrollHeight;
      };
      onDiagLogUpdate = renderLogs;

      const setStatus = (msg, tone = 'ok') => {
        currentMsg = String(msg || '');
        currentTone = tone;
        statusText.textContent = currentMsg;
        statusText.style.color =
          currentTone === 'error' ? '#fda4af' : currentTone === 'warn' ? '#fcd34d' : '#cbd5e1';
        renderLogs(diagLogs);
      };

      toggleLogBtn.addEventListener('click', () => {
        logVisible = !logVisible;
        renderLogs(diagLogs);
      });

      copyLogBtn.addEventListener('click', async () => {
        const payload = diagLogs.join('\\n');
        if (!payload) return;
        let copied = false;
        try {
          await navigator.clipboard.writeText(payload);
          copied = true;
        } catch {
          try {
            const ta = document.createElement('textarea');
            ta.value = payload;
            ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
            document.body.appendChild(ta);
            ta.select();
            copied = document.execCommand('copy');
            ta.remove();
          } catch {
            copied = false;
          }
        }
        if (copied) {
          copyLogBtn.textContent = t('copiedLog');
          setTimeout(() => {
            copyLogBtn.textContent = t('copyLog');
          }, 1800);
        }
      });

      const clearAll = () => {
        logVisible = false;
        currentMsg = '';
        statusText.textContent = '';
        clearDiagLogs();
        renderLogs(diagLogs);
      };

      clearLogBtn.addEventListener('click', clearAll);
      dismissBtn.addEventListener('click', clearAll);

      if (diagLogs.length > 0) renderLogs(diagLogs);
      return { statusRow, logDrawerWrap, setStatus };
    };

    if (mode === 'saved') {
      const limitLabel = document.createElement('label');
      limitLabel.style.cssText =
        'display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#cbd5e1;max-width:100%;box-sizing:border-box;';
      limitLabel.innerHTML =
        \`<span>\${t('limitLabel')}</span><input type="number" min="0" max="500" value="30" title="\${t('limitTitle')}" style="width:58px;height:28px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.1);color:#fff;font-size:12px;font-weight:600;text-align:center;outline:none;box-sizing:border-box;" />\`;
      const limitInput = limitLabel.querySelector('input');

      const unsaveLabel = document.createElement('label');
      unsaveLabel.style.cssText =
        'display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#e2e8f0;cursor:pointer;line-height:1.3;max-width:100%;user-select:none;box-sizing:border-box;';
      unsaveLabel.innerHTML =
        \`<input type="checkbox" checked style="accent-color:#e1306c;width:14px;height:14px;flex-shrink:0;cursor:pointer;" /><span>\${t('autoUnsave')}</span>\`;
      const unsaveCheck = unsaveLabel.querySelector('input');

      const skipCollectionLabel = document.createElement('label');
      skipCollectionLabel.title = t('skipCollectionUnsaveTitle');
      skipCollectionLabel.style.cssText =
        'display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#e2e8f0;cursor:pointer;line-height:1.3;max-width:100%;user-select:none;transition:opacity .15s;box-sizing:border-box;';
      skipCollectionLabel.innerHTML =
        \`<input type="checkbox" style="accent-color:#e1306c;width:14px;height:14px;flex-shrink:0;cursor:pointer;" /><span>\${t('skipCollectionUnsave')}</span>\`;
      const skipCollectionCheck = skipCollectionLabel.querySelector('input');
      skipCollectionCheck.checked = Boolean(activeConfig.skipCollectionUnsave);

      const syncSkipCollectionState = () => {
        skipCollectionLabel.style.opacity = unsaveCheck.checked ? '1' : '0.52';
      };
      unsaveCheck.addEventListener('change', syncSkipCollectionState);
      syncSkipCollectionState();

      const skipVideoLabel = document.createElement('label');
      skipVideoLabel.title = t('skipVideoOnlyTitle');
      skipVideoLabel.style.cssText =
        'display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#e2e8f0;cursor:pointer;line-height:1.3;max-width:100%;user-select:none;box-sizing:border-box;';
      skipVideoLabel.innerHTML =
        \`<input type="checkbox" style="accent-color:#e1306c;width:14px;height:14px;flex-shrink:0;cursor:pointer;" /><span>\${t('skipVideoOnly')}</span>\`;
      const skipVideoCheck = skipVideoLabel.querySelector('input');
      skipVideoCheck.checked = Boolean(activeConfig.skipVideoOnlyPosts);

      chrome.storage?.local?.get('rustySquirrelConfig', (stored) => {
        const cfg = stored?.rustySquirrelConfig;
        if (!cfg) return;
        if (typeof cfg.defaultSavedLimit === 'number' && cfg.defaultSavedLimit >= 0) {
          limitInput.value = String(cfg.defaultSavedLimit);
        }
        if (typeof cfg.defaultAutoUnsave === 'boolean') {
          unsaveCheck.checked = cfg.defaultAutoUnsave;
        }
        if (typeof cfg.skipCollectionUnsave === 'boolean') {
          skipCollectionCheck.checked = cfg.skipCollectionUnsave;
        }
        if (typeof cfg.skipVideoOnlyPosts === 'boolean') {
          skipVideoCheck.checked = cfg.skipVideoOnlyPosts;
        }
        syncSkipCollectionState();
      });

      const startBtn = makeDockBtn(t('downloadSaved'), true, t('savedHoardTitle'));
      const reviewBtn = makeDockBtn(t('reviewBtn'), false, t('reviewBtnTitle'));
      const stopBtn = makeDockBtn(t('stop'), false);
      stopBtn.style.display = 'none';

      let folderBtn = null;
      if (dlMode === 'direct_folder') {
        folderBtn = createDirectFolderDockBtn((msg) => setStatus(msg, false));
      }

      const summaryBar = document.createElement('div');
      summaryBar.style.cssText =
        'width:100%;max-width:100%;font-size:11px;font-weight:600;color:#e2e8f0;line-height:1.45;display:none;padding:6px 8px;border-radius:10px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);font-variant-numeric:tabular-nums;overflow-wrap:anywhere;word-break:break-word;box-sizing:border-box;';

      const fileProgressWrap = document.createElement('div');
      fileProgressWrap.style.cssText =
        'width:100%;min-width:0;max-width:100%;display:none;flex-direction:column;gap:4px;padding:6px 8px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.09);overflow:hidden;box-sizing:border-box;';
      const fileProgressLabel = document.createElement('div');
      fileProgressLabel.style.cssText =
        'width:100%;min-width:0;font-size:10.5px;font-weight:600;color:#cbd5e1;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      const fileProgressTrack = document.createElement('div');
      fileProgressTrack.style.cssText =
        'width:100%;height:4px;border-radius:999px;background:rgba(255,255,255,0.12);overflow:hidden;';
      const fileProgressFill = document.createElement('div');
      fileProgressFill.style.cssText =
        'width:0%;height:100%;border-radius:999px;background:linear-gradient(90deg,#e1306c,#f56040);transition:width .16s ease;';
      fileProgressTrack.appendChild(fileProgressFill);
      fileProgressWrap.appendChild(fileProgressLabel);
      fileProgressWrap.appendChild(fileProgressTrack);

      const updateSavedFileProgress = (ev) => {
        if (!ev) {
          fileProgressWrap.style.display = 'none';
          fileProgressFill.style.width = '0%';
          fileProgressLabel.textContent = '';
          return;
        }
        if (ev.source !== 'saved') return;
        fileProgressWrap.style.display = 'flex';
        fileProgressLabel.textContent = formatLiveFileProgressLabel(ev);
        const pct = computeFileProgressPercent(ev.bytesReceived, ev.totalBytes);
        if (ev.phase === 'complete') {
          fileProgressFill.style.width = '100%';
        } else if (pct !== null) {
          fileProgressFill.style.width = \`\${pct}%\`;
        } else {
          const fallbackPct = Math.min(95, Math.round((Math.max(1, ev.fileIndex || 1) / Math.max(1, ev.totalFiles || 1)) * 100));
          fileProgressFill.style.width = \`\${fallbackPct}%\`;
        }
      };
      onLiveFileProgress = updateSavedFileProgress;

      const statusRow = document.createElement('div');
      statusRow.style.cssText =
        'width:100%;min-width:0;max-width:100%;display:none;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 8px;padding:0 2px;box-sizing:border-box;';

      const statusNote = document.createElement('div');
      statusNote.style.cssText =
        'font-size:11px;color:#cbd5e1;line-height:1.4;flex:1 1 160px;min-width:0;max-width:100%;overflow-wrap:anywhere;word-break:break-word;';

      const logActions = document.createElement('div');
      logActions.style.cssText = 'display:none;align-items:center;gap:6px;flex-shrink:0;margin-left:auto;';

      const toggleLogBtn = document.createElement('button');
      toggleLogBtn.type = 'button';
      toggleLogBtn.style.cssText =
        'height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.08);color:#e2e8f0;font-size:10px;font-weight:600;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

      const logDrawerWrap = document.createElement('div');
      logDrawerWrap.style.cssText =
        'width:100%;min-width:0;max-width:100%;display:none;flex-direction:column;gap:5px;box-sizing:border-box;';

      const logHeaderRow = document.createElement('div');
      logHeaderRow.style.cssText =
        'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;padding:0 2px;width:100%;min-width:0;box-sizing:border-box;';
      const logHeaderTitle = document.createElement('span');
      logHeaderTitle.style.cssText = 'font-size:10px;font-weight:600;color:#94a3b8;';
      logHeaderTitle.textContent = 'Diagnostic Log';

      const logHeaderBtns = document.createElement('div');
      logHeaderBtns.style.cssText = 'display:inline-flex;align-items:center;flex-wrap:wrap;gap:5px;';

      const copyLogBtn = document.createElement('button');
      copyLogBtn.type = 'button';
      copyLogBtn.textContent = t('copyLog');
      copyLogBtn.style.cssText =
        'height:20px;padding:0 7px;border-radius:999px;border:1px solid rgba(225,48,108,0.45);background:rgba(225,48,108,0.16);color:#fda4af;font-size:10px;font-weight:600;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

      const sendLogBtn = document.createElement('button');
      sendLogBtn.type = 'button';
      sendLogBtn.textContent = t('sendLog');
      sendLogBtn.style.cssText =
        'height:20px;padding:0 7px;border-radius:999px;border:1px solid rgba(52,211,153,0.45);background:rgba(16,185,129,0.16);color:#6ee7b7;font-size:10px;font-weight:600;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

      const clearLogBtn = document.createElement('button');
      clearLogBtn.type = 'button';
      clearLogBtn.textContent = t('clearLog');
      clearLogBtn.style.cssText =
        'height:20px;padding:0 7px;border-radius:999px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.05);color:#94a3b8;font-size:10px;font-weight:600;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

      const logBox = document.createElement('pre');
      logBox.style.cssText =
        'width:100%;max-width:100%;max-height:150px;overflow:auto;margin:0;padding:7px 8px;border-radius:10px;background:rgba(5,7,11,0.92);border:1px solid rgba(255,255,255,0.12);color:#cbd5e1;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;box-sizing:border-box;';

      sendLogBtn.addEventListener('click', async () => {
        if (diagLogs.length === 0) return;
        sendLogBtn.disabled = true;
        sendLogBtn.textContent = t('sendingLog');
        const res = await dispatchIgDiagnosticLog('manual', diagLogs.slice(-30));
        sendLogBtn.textContent = res?.ok ? t('sentLog') : t('sendLogFail');
        setTimeout(() => {
          sendLogBtn.disabled = false;
          sendLogBtn.textContent = t('sendLog');
        }, 2200);
      });

      logHeaderBtns.appendChild(sendLogBtn);
      logHeaderBtns.appendChild(copyLogBtn);
      logHeaderBtns.appendChild(clearLogBtn);
      logHeaderRow.appendChild(logHeaderTitle);
      logHeaderRow.appendChild(logHeaderBtns);
      logDrawerWrap.appendChild(logHeaderRow);
      logDrawerWrap.appendChild(logBox);

      const dismissStatusBtn = document.createElement('button');
      dismissStatusBtn.type = 'button';
      dismissStatusBtn.textContent = '×';
      dismissStatusBtn.title = t('clearLog');
      dismissStatusBtn.setAttribute('aria-label', t('clearLog'));
      dismissStatusBtn.style.cssText =
        'display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border-radius:999px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.05);color:#94a3b8;font-size:12px;line-height:1;cursor:pointer;flex-shrink:0;';

      let logVisible = false;
      let currentSummaryMetrics = null;
      let currentStatusText = '';

      const renderDiagLogs = (lines) => {
        const count = lines.length;
        logActions.style.display = count > 0 || currentStatusText ? 'inline-flex' : 'none';
        toggleLogBtn.style.display = count > 0 ? 'inline-flex' : 'none';
        toggleLogBtn.textContent = logVisible
          ? t('logHideShort')
          : t('logShort', { count });
        logBox.textContent = lines.join('\\n');
        logDrawerWrap.style.display = logVisible && count > 0 ? 'flex' : 'none';
        statusRow.style.display = currentStatusText || count > 0 ? 'flex' : 'none';
        if (logVisible) logBox.scrollTop = logBox.scrollHeight;
      };
      onDiagLogUpdate = renderDiagLogs;

      toggleLogBtn.addEventListener('click', () => {
        logVisible = !logVisible;
        renderDiagLogs(diagLogs);
      });

      copyLogBtn.addEventListener('click', async () => {
        const payload = diagLogs.join('\\n');
        if (!payload) return;
        let copied = false;
        try {
          await navigator.clipboard.writeText(payload);
          copied = true;
        } catch {
          try {
            const ta = document.createElement('textarea');
            ta.value = payload;
            ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
            document.body.appendChild(ta);
            ta.select();
            copied = document.execCommand('copy');
            ta.remove();
          } catch {
            copied = false;
          }
        }
        if (copied) {
          copyLogBtn.textContent = t('copiedLog');
          setTimeout(() => {
            copyLogBtn.textContent = t('copyLog');
          }, 1800);
        }
      });

      const clearSavedBatchUi = () => {
        logVisible = false;
        clearDiagLogs();
        currentSummaryMetrics = null;
        currentStatusText = '';
        summaryBar.style.display = 'none';
        summaryBar.textContent = '';
        statusNote.textContent = '';
        statusRow.style.display = 'none';
        logDrawerWrap.style.display = 'none';
        persistLastSavedBatch(null, '');
      };
      clearLogBtn.addEventListener('click', clearSavedBatchUi);
      dismissStatusBtn.addEventListener('click', clearSavedBatchUi);

      logActions.appendChild(toggleLogBtn);
      logActions.appendChild(dismissStatusBtn);
      statusRow.appendChild(statusNote);
      statusRow.appendChild(logActions);

      const setSummary = (metrics, persist = true) => {
        currentSummaryMetrics = metrics ? { ...metrics } : null;
        if (!metrics) {
          summaryBar.style.display = 'none';
          summaryBar.textContent = '';
          if (persist) persistLastSavedBatch(null, currentStatusText);
          return;
        }
        summaryBar.textContent = metrics.autoUnsave
          ? t('summaryWithUnsave', {
              targetPosts: metrics.targetPosts,
              targetFiles: metrics.targetFiles,
              doneFiles: metrics.doneFiles,
              donePosts: metrics.donePosts,
              unsaved: metrics.unsaved,
            })
          : t('summaryDownloadOnly', {
              targetPosts: metrics.targetPosts,
              targetFiles: metrics.targetFiles,
              doneFiles: metrics.doneFiles,
              donePosts: metrics.donePosts,
            });
        summaryBar.style.display = 'block';
        if (persist) persistLastSavedBatch(currentSummaryMetrics, currentStatusText);
      };

      const setStatus = (msg, persist = true) => {
        currentStatusText = String(msg || '');
        statusNote.textContent = currentStatusText;
        statusRow.style.display = currentStatusText || diagLogs.length > 0 ? 'flex' : 'none';
        if (persist) persistLastSavedBatch(currentSummaryMetrics, currentStatusText);
      };

      const applyHydratedBatch = (savedState) => {
        if (!savedState) return;
        if (savedState.metrics) setSummary(savedState.metrics, false);
        if (savedState.status) setStatus(savedState.status, false);
      };
      onSavedBatchHydrate = applyHydratedBatch;

      // Segera tampilkan ringkasan & log terakhir yang tersimpan di lokal agar tidak hilang saat refresh/modal
      if (lastSavedBatchState) applyHydratedBatch(lastSavedBatchState);
      if (diagLogs.length > 0) renderDiagLogs(diagLogs);
      hydratePersistedSavedState();

      // Controlled Cleanup Mode (Mode Pilah: Y = Stash + Unsave + Next, N = Skip -> Next, Esc = Exit)
      const reviewBanner = document.createElement('div');
      reviewBanner.dataset.rustyReviewBanner = '1';
      reviewBanner.style.cssText =
        'width:100%;min-width:0;max-width:100%;display:none;flex-direction:column;gap:5px;padding:7px 9px;border-radius:10px;background:rgba(225,48,108,0.12);border:1px solid rgba(244,114,182,0.34);overflow:hidden;box-sizing:border-box;';
      const reviewHintRow = document.createElement('div');
      reviewHintRow.style.cssText =
        'font-size:11px;font-weight:700;color:#fbcfe8;line-height:1.35;overflow-wrap:anywhere;word-break:break-word;';
      const reviewBottomRow = document.createElement('div');
      reviewBottomRow.style.cssText =
        'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;width:100%;min-width:0;box-sizing:border-box;';
      const reviewStatsEl = document.createElement('span');
      reviewStatsEl.style.cssText =
        'font-size:10.5px;font-weight:600;color:#e2e8f0;font-variant-numeric:tabular-nums;min-width:0;overflow-wrap:anywhere;';
      const reviewQuickBtns = document.createElement('div');
      reviewQuickBtns.style.cssText = 'display:inline-flex;align-items:center;flex-wrap:wrap;gap:5px;max-width:100%;';

      const reviewKeyYBtn = document.createElement('button');
      reviewKeyYBtn.type = 'button';
      reviewKeyYBtn.textContent = t('reviewKeyYBtn');
      reviewKeyYBtn.style.cssText =
        'height:22px;padding:0 8px;border-radius:999px;border:none;background:linear-gradient(135deg,#e1306c,#f56040);color:#fff;font-size:10.5px;font-weight:700;cursor:pointer;white-space:nowrap;';

      const reviewKeyHBtn = document.createElement('button');
      reviewKeyHBtn.type = 'button';
      reviewKeyHBtn.textContent = t('reviewKeyHBtn');
      reviewKeyHBtn.style.cssText =
        'height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.1);color:#f8fafc;font-size:10.5px;font-weight:600;cursor:pointer;white-space:nowrap;';

      const reviewKeyNBtn = document.createElement('button');
      reviewKeyNBtn.type = 'button';
      reviewKeyNBtn.textContent = t('reviewKeyNBtn');
      reviewKeyNBtn.style.cssText =
        'height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.1);color:#f8fafc;font-size:10.5px;font-weight:600;cursor:pointer;white-space:nowrap;';

      const reviewEndExitBtn = document.createElement('button');
      reviewEndExitBtn.type = 'button';
      reviewEndExitBtn.textContent = t('reviewEndExitBtn');
      reviewEndExitBtn.style.cssText =
        'display:none;height:24px;padding:0 10px;border-radius:999px;border:none;background:#fbbf24;color:#111827;font-size:11px;font-weight:800;cursor:pointer;white-space:nowrap;';

      reviewQuickBtns.appendChild(reviewKeyYBtn);
      reviewQuickBtns.appendChild(reviewKeyHBtn);
      reviewQuickBtns.appendChild(reviewKeyNBtn);
      reviewQuickBtns.appendChild(reviewEndExitBtn);
      reviewBottomRow.appendChild(reviewStatsEl);
      reviewBottomRow.appendChild(reviewQuickBtns);
      reviewBanner.appendChild(reviewHintRow);
      reviewBanner.appendChild(reviewBottomRow);

      let reviewDirectTarget = null;
      let reviewReachedEnd = false;
      let reviewBannerPulseTimer = null;
      let reviewStats = { stashed: 0, unsaved: 0, skipped: 0, keptCollection: 0 };

      const pulseSavedEndWarning = () => {
        reviewBanner.style.boxShadow = '0 0 0 3px rgba(251,191,36,0.55)';
        if (reviewBannerPulseTimer) clearTimeout(reviewBannerPulseTimer);
        reviewBannerPulseTimer = setTimeout(() => {
          if (reviewReachedEnd) {
            reviewBanner.style.boxShadow = '0 0 0 2px rgba(251,191,36,0.25)';
          }
        }, 260);
        showForageEndToast(t('reviewLastPostToast'), t('reviewEndExitBtn'), () => exitReviewMode(true), true);
      };

      const markSavedReviewEndReached = () => {
        reviewReachedEnd = true;
        renderReviewBanner();
        reviewBtn.style.background = 'rgba(245,158,11,0.28)';
        reviewBtn.style.borderColor = 'rgba(251,191,36,0.75)';
        reviewBtn.style.color = '#fde68a';
        setStatus(t('reviewLastPostWarning'), false);
        showForageEndToast(t('reviewLastPostToast'), t('reviewEndExitBtn'), () => exitReviewMode(true), true);
      };

      const renderReviewBanner = () => {
        if (reviewReachedEnd) {
          reviewBanner.style.background = 'rgba(245,158,11,0.22)';
          reviewBanner.style.border = '1.5px solid rgba(251,191,36,0.88)';
          reviewBanner.style.boxShadow = '0 0 0 2px rgba(251,191,36,0.25)';
          reviewHintRow.style.color = '#fde68a';
          reviewHintRow.style.fontSize = '11.5px';
          reviewHintRow.textContent = t('reviewLastPostWarning');
        } else {
          reviewBanner.style.background = 'rgba(225,48,108,0.12)';
          reviewBanner.style.border = '1px solid rgba(244,114,182,0.34)';
          reviewBanner.style.boxShadow = 'none';
          reviewHintRow.style.color = '#fbcfe8';
          reviewHintRow.style.fontSize = '11px';
          reviewHintRow.textContent = unsaveCheck.checked
            ? t('reviewHintWithUnsave')
            : t('reviewHintStashOnly');
        }
        const baseStats = t('reviewStatsLine', {
          stashed: reviewStats.stashed,
          unsaved: reviewStats.unsaved,
          skipped: reviewStats.skipped,
        });
        const colPart =
          reviewStats.keptCollection > 0
            ? t('reviewStatsCollectionPart', { kept: reviewStats.keptCollection })
            : '';
        reviewStatsEl.textContent = baseStats + colPart;
        reviewKeyYBtn.disabled = savedReviewBusy || reviewReachedEnd;
        reviewKeyHBtn.disabled = savedReviewBusy;
        reviewKeyNBtn.disabled = savedReviewBusy || reviewReachedEnd;
        reviewKeyYBtn.style.display = reviewReachedEnd ? 'none' : 'inline-flex';
        reviewKeyHBtn.style.display = reviewReachedEnd ? 'none' : 'inline-flex';
        reviewKeyNBtn.style.display = reviewReachedEnd ? 'none' : 'inline-flex';
        reviewEndExitBtn.style.display = reviewReachedEnd ? 'inline-flex' : 'none';
        reviewKeyYBtn.style.opacity = savedReviewBusy ? '0.6' : '1';
        reviewKeyHBtn.style.opacity = savedReviewBusy ? '0.6' : '1';
        reviewKeyNBtn.style.opacity = savedReviewBusy ? '0.6' : '1';
      };

      unsaveCheck.addEventListener('change', () => {
        if (savedReviewModeActive) renderReviewBanner();
      });

      const handleReviewKeyY = async () => {
        if (!savedReviewModeActive || savedReviewBusy || savedBatchRunning) return;
        if (reviewReachedEnd) {
          pulseSavedEndWarning();
          return;
        }
        const dialog = findActivePostDialog();
        if (!dialog) {
          setStatus(t('reviewNoPostOpen'), false);
          return;
        }
        const postInfo = extractPostInfoFromArticle(dialog);
        const sc = postInfo?.shortcode || '';
        const cat = postInfo?.category === 'reel' ? 'reel' : 'post';
        if (!sc) {
          setStatus(t('reviewNoPostOpen'), false);
          return;
        }

        savedReviewBusy = true;
        setAcornBusy(true);
        renderReviewBanner();
        setStatus(t('reviewStashing'), false);

        try {
          const mediaId = shortcodeToMediaId(sc);
          const items = mediaId ? await fetchMediaInfoById(mediaId, cat) : [];
          if (!items || items.length === 0) {
            setStatus(t('reviewStashFailed'), false);
            return;
          }

          const shouldUnsave = Boolean(unsaveCheck.checked);
          const skipCol = Boolean(skipCollectionCheck.checked);
          const effectiveMode = activeConfig.downloadMode || 'browser';
          const parentId = String(items[0]?.parentMediaId || mediaId || sc);
          const itemInCollection = items.some((it) => Boolean(it?.inCollection));
          const savedTarget = parseSavedPageUrl(window.location.href);

          const dlRes = reviewDirectTarget
            ? await writeDirectTargetItems(reviewDirectTarget, items, 'saved')
            : await new Promise((resolve) => {
                chrome.runtime.sendMessage(
                  {
                    type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
                    items,
                    options: {
                      verifyCompletion: shouldUnsave,
                      source: 'saved',
                      downloadMode: effectiveMode === 'zip_bundle' ? 'zip_bundle' : 'browser',
                      forceZip: effectiveMode === 'zip_bundle',
                    },
                  },
                  (response) => {
                    if (chrome.runtime.lastError) {
                      resolve({ ok: false, error: chrome.runtime.lastError.message });
                    } else {
                      resolve(response);
                    }
                  }
                );
              });

          const filesOk = dlRes?.ok ? dlRes.succeededCount || 0 : 0;
          const completedIds = Array.isArray(dlRes?.completedParentIds) ? dlRes.completedParentIds : [];
          const postCompleted = Boolean(
            dlRes?.ok && (completedIds.includes(parentId) || (!shouldUnsave && filesOk >= items.length))
          );

          if (!postCompleted) {
            setStatus(t('reviewStashFailed'), false);
            return;
          }

          reviewStats.stashed++;
          const normKey = normalizeShortcodeKey(sc);
          if (normKey) {
            downloadedShortcodes.add(normKey);
            if (typeof refreshAllPostButtons === 'function') refreshAllPostButtons();
          }

          let keptCollectionNow = false;
          if (shouldUnsave) {
            setStatus(t('reviewUnsaving'), false);
            const curDialog = findActivePostDialog() || dialog;
            const unsaveRes = await unsaveActivePostModalInPlace(curDialog, {
              shortcode: sc,
              inCollection: itemInCollection || Boolean(savedTarget?.collectionId),
              skipCollectionUnsave: skipCol,
            });
            if (unsaveRes.ok) {
              reviewStats.unsaved++;
              try {
                chrome.runtime.sendMessage({
                  type: 'RUSTY_SQUIRREL_RECORD_UNSAVE',
                  parentMediaId: parentId,
                  shortcode: sc,
                });
              } catch {
                // Ignore
              }
            } else if (unsaveRes.skippedCollection) {
              keptCollectionNow = true;
              reviewStats.keptCollection++;
            } else {
              renderReviewBanner();
              setStatus(t('reviewUnsaveFailed'), false);
              return;
            }
          }

          renderReviewBanner();
          setStatus(keptCollectionNow ? t('reviewKeptCollection') : t('reviewAdvancing'), false);
          const activeDlgAfter = findActivePostDialog() || dialog;
          const adv = await advanceToNextPostModal(activeDlgAfter, sc);
          if (!adv.moved && adv.reason === 'last_post') {
            markSavedReviewEndReached();
          } else {
            setStatus(shouldUnsave ? t('reviewReady') : t('reviewReadyNoUnsave'), false);
          }
        } catch (err) {
          setStatus(t('errorOccurred', { error: err?.message || t('failed') }), false);
        } finally {
          savedReviewBusy = false;
          setAcornBusy(false);
          if (savedReviewModeActive) renderReviewBanner();
        }
      };

      const handleReviewKeyN = async () => {
        if (!savedReviewModeActive || savedReviewBusy || savedBatchRunning) return;
        if (reviewReachedEnd) {
          pulseSavedEndWarning();
          return;
        }
        const dialog = findActivePostDialog();
        if (!dialog) {
          setStatus(t('reviewNoPostOpen'), false);
          return;
        }
        const postInfo = extractPostInfoFromArticle(dialog);
        const sc = postInfo?.shortcode || '';

        savedReviewBusy = true;
        renderReviewBanner();
        setStatus(t('reviewSkippedPost'), false);
        try {
          reviewStats.skipped++;
          renderReviewBanner();
          const adv = await advanceToNextPostModal(dialog, sc);
          if (!adv.moved && adv.reason === 'last_post') {
            markSavedReviewEndReached();
          } else {
            setStatus(unsaveCheck.checked ? t('reviewReady') : t('reviewReadyNoUnsave'), false);
          }
        } finally {
          savedReviewBusy = false;
          if (savedReviewModeActive) renderReviewBanner();
        }
      };

      const handleReviewKeyH = () => {
        if (!savedReviewModeActive || savedReviewBusy || savedBatchRunning) return;
        const dialog = findActivePostDialog();
        if (!dialog) {
          setStatus(t('reviewNoPostOpen'), false);
          return;
        }
        const res = advanceToNextSlideInModal(dialog);
        setStatus(res.moved ? t('reviewNextSlide') : t('reviewNoNextSlide'), false);
      };

      const onReviewKeyDown = (e) => {
        const targetEl = e.target;
        const tag = String(targetEl?.tagName || '').toUpperCase();
        const isEditableTarget = Boolean(
          tag === 'INPUT' ||
            tag === 'TEXTAREA' ||
            tag === 'SELECT' ||
            targetEl?.isContentEditable ||
            targetEl?.closest?.('[contenteditable="true"]')
        );
        const action = classifySavedReviewKeyEvent({
          key: e.key,
          hasModifier: Boolean(e.ctrlKey || e.metaKey || e.altKey),
          isRepeat: Boolean(e.repeat),
          isEditableTarget,
          reviewActive: savedReviewModeActive,
          busy: savedReviewBusy,
          batchRunning: savedBatchRunning,
          hasOpenPostDialog: Boolean(findActivePostDialog()),
          reachedEnd: reviewReachedEnd,
        });
        if (action === 'ignore') return;
        e.preventDefault();
        e.stopPropagation();
        if (action === 'exit') {
          exitReviewMode(true);
        } else if (action === 'end_reached') {
          pulseSavedEndWarning();
        } else if (action === 'next_slide') {
          handleReviewKeyH();
        } else if (action === 'stash_unsave_next') {
          void handleReviewKeyY();
        } else if (action === 'skip_next') {
          void handleReviewKeyN();
        }
      };

      const exitReviewMode = (announce = true) => {
        const wasActive = savedReviewModeActive;
        savedReviewModeActive = false;
        savedReviewBusy = false;
        reviewReachedEnd = false;
        reviewDirectTarget = null;
        if (reviewBannerPulseTimer) {
          clearTimeout(reviewBannerPulseTimer);
          reviewBannerPulseTimer = null;
        }
        removeForageEndToast();
        window.removeEventListener('keydown', onReviewKeyDown, true);
        if (savedReviewCleanupFn === cleanupReviewSession) {
          savedReviewCleanupFn = null;
        }
        reviewBanner.style.display = 'none';
        const rSpan = reviewBtn.querySelector('span');
        if (rSpan) rSpan.textContent = t('reviewBtn');
        reviewBtn.style.background = 'rgba(255,255,255,0.12)';
        reviewBtn.style.borderColor = 'rgba(255,255,255,0.18)';
        reviewBtn.style.color = '#f8fafc';
        setAcornBusy(false);
        if (wasActive && announce) {
          setStatus(
            t('reviewExited', {
              stashed: reviewStats.stashed,
              unsaved: reviewStats.unsaved,
              skipped: reviewStats.skipped,
            }),
            false
          );
        }
      };

      const cleanupReviewSession = () => exitReviewMode(false);

      const enterReviewMode = async () => {
        if (savedBatchRunning) return;
        const effectiveMode = activeConfig.downloadMode || 'browser';
        reviewDirectTarget = null;
        if (effectiveMode === 'direct_folder') {
          const pick = await acquireDirectTarget(false);
          if (pick.ok) {
            reviewDirectTarget = pick;
            if (folderBtn) folderBtn.textContent = \`📁 \${pick.folderName}\`;
          } else {
            setStatus(describeDirectFolderFailure(pick), false);
            return;
          }
        }

        reviewStats = { stashed: 0, unsaved: 0, skipped: 0, keptCollection: 0 };
        reviewReachedEnd = false;
        removeForageEndToast();
        savedReviewModeActive = true;
        savedReviewBusy = false;
        savedReviewCleanupFn = cleanupReviewSession;
        window.addEventListener('keydown', onReviewKeyDown, true);

        const rSpan = reviewBtn.querySelector('span');
        if (rSpan) rSpan.textContent = t('reviewStopBtn');
        reviewBtn.style.background = 'rgba(225,48,108,0.28)';
        reviewBtn.style.borderColor = 'rgba(244,114,182,0.55)';
        reviewBtn.style.color = '#fbcfe8';
        reviewBanner.style.display = 'flex';
        renderReviewBanner();

        if (!findActivePostDialog()) {
          const firstPostLink = Array.from(
            document.querySelectorAll('main a[href*="/p/"], main a[href*="/reel/"], a[href*="/p/"], a[href*="/reel/"]')
          ).find((a) => {
            if (a.closest(\`#\${DOCK_ID}\`)) return false;
            const r = a.getBoundingClientRect();
            return r.width >= 60 && r.height >= 60;
          });
          if (firstPostLink) {
            setStatus(t('reviewOpeningFirst'), false);
            triggerSingleReactClick(firstPostLink);
            const openDeadline = Date.now() + 3500;
            while (Date.now() < openDeadline && savedReviewModeActive) {
              if (findActivePostDialog()) break;
              await sleep(120);
            }
          }
        }

        if (!savedReviewModeActive) return;
        if (findActivePostDialog()) {
          setStatus(unsaveCheck.checked ? t('reviewReady') : t('reviewReadyNoUnsave'), false);
        } else {
          setStatus(t('reviewNoPostOpen'), false);
        }
      };

      reviewBtn.addEventListener('click', () => {
        if (savedReviewModeActive) {
          exitReviewMode(true);
        } else {
          void enterReviewMode();
        }
      });
      reviewKeyYBtn.addEventListener('click', () => void handleReviewKeyY());
      reviewKeyHBtn.addEventListener('click', () => handleReviewKeyH());
      reviewKeyNBtn.addEventListener('click', () => void handleReviewKeyN());
      reviewEndExitBtn.addEventListener('click', () => exitReviewMode(true));

      stopBtn.addEventListener('click', () => {
        stopScrollRequested = true;
        addDiagLog('USER', 'Stop requested by user');
        setStatus(t('stopping'));
      });

      startBtn.addEventListener('click', async () => {
        if (savedReviewModeActive) exitReviewMode(false);
        const maxPosts = Math.max(0, parseInt(limitInput.value || '0', 10) || 0);
        const shouldUnsave = Boolean(unsaveCheck.checked);
        const skipCollectionUnsave = Boolean(skipCollectionCheck.checked);
        const skipVideoOnly = Boolean(skipVideoCheck.checked);
        const effectiveMode = activeConfig.downloadMode || 'browser';
        const span = startBtn.querySelector('span');

        // IMPORTANT: Acquire File System Access handle SYNCHRONOUSLY inside click gesture BEFORE network awaits!
        let directTarget = null;
        if (effectiveMode === 'direct_folder') {
          const pick = await acquireDirectTarget(false);
          if (pick.ok) {
            directTarget = pick;
            if (folderBtn) folderBtn.textContent = \`📁 \${directTarget.folderName}\`;
          } else {
            addDiagLog(
              'FS',
              \`Direct folder unavailable before batch: unsupported=\${Boolean(pick.unsupported)} brave=\${Boolean(pick.isBrave)} aborted=\${Boolean(pick.aborted)} err=\${pick.error || 'none'}\`
            );
            setStatus(describeDirectFolderFailure(pick), false);
            return;
          }
        }

        savedBatchRunning = true;
        setAcornBusy(true);
        stopScrollRequested = false;
        clearDiagLogs();
        setSummary(null);
        startBtn.disabled = true;
        reviewBtn.disabled = true;
        stopBtn.style.display = 'inline-flex';
        if (span) span.textContent = t('scanning');
        addDiagLog(
          'ENV',
          \`v${extensionVersion} mode=\${directTarget ? 'direct_folder(' + directTarget.folderName + (directTarget.useExtensionHandle ? ':settings' : ':dock') + ')' : effectiveMode} fsApi=\${typeof window.showDirectoryPicker === 'function'} brave=\${isBraveBrowser()} path="\${window.location.pathname}" limit=\${maxPosts} autoUnsave=\${shouldUnsave} skipCollectionUnsave=\${skipCollectionUnsave} skipVideoOnly=\${skipVideoOnly} csrf=\${Boolean(getCsrfToken())} claim=\${getWwwClaim() !== '0'} ajax=\${Boolean(getRolloutHash())}\`
        );
        setStatus(
          maxPosts > 0
            ? t('fetchingLimit', { max: maxPosts })
            : t('fetchingAll')
        );

        try {
          const savedTarget = parseSavedPageUrl(window.location.href);
          const scanResult = await fetchSavedPosts(savedTarget, maxPosts, (prog) => {
            if (prog?.phase === 'saved') {
              const limitPart = prog.limit > 0 ? \`/\${prog.limit}\` : '';
              setStatus(
                activeLang === 'en'
                  ? \`Scanning Saved: \${prog.postsFound || 0}\${limitPart} posts (\${prog.mediaFound || 0} files)...\`
                  : \`Memindai Tersimpan: \${prog.postsFound || 0}\${limitPart} post (\${prog.mediaFound || 0} file)...\`,
                false
              );
            } else if (prog?.phase === 'resolve') {
              setStatus(
                t('resolvingProfile', {
                  processed: prog.processed || 0,
                  total: prog.total || 0,
                  media: prog.mediaFound || 0,
                }),
                false
              );
            }
          });
          const items = scanResult.items || [];

          if (items.length === 0) {
            addDiagLog('SCAN', '0 saved posts found');
            setStatus(t('noSavedFound'));
          } else {
            const allPostGroups = groupItemsByParentPost(items);
            const filtered = partitionVideoOnlyGroups(allPostGroups, skipVideoOnly);
            const postGroups = filtered.keptGroups;
            const keptItems = filtered.keptItems;
            const skippedVideoPosts = filtered.skippedPostsCount;
            const skippedVideoFiles = filtered.skippedFilesCount;
            const skippedSuffix =
              skippedVideoPosts > 0 ? t('skippedVideoSuffix', { skipped: skippedVideoPosts }) : '';

            addDiagLog(
              'SCAN',
              \`Found \${allPostGroups.length} posts (\${items.length} HD files), collectionId=\${savedTarget?.collectionId || 'all-posts'}\`
            );
            if (skippedVideoPosts > 0) {
              addDiagLog(
                'FILTER',
                \`Skipped \${skippedVideoPosts} video-only post(s) (\${skippedVideoFiles} files); keeping \${postGroups.length} post(s) (\${keptItems.length} files)\`
              );
            }

            if (postGroups.length === 0) {
              setStatus(t('allSkippedVideoOnly', { skipped: skippedVideoPosts }));
            } else {
            const targetPosts = postGroups.length;
            const targetFiles = keptItems.length;
            let totalFilesSaved = 0;
            let totalPostsSaved = 0;
            let totalUnsaved = 0;
            let totalEligibleUnsave = 0;
            let totalSkippedCollection = 0;
            let lastErrorStatus = 0;
            let hitRateLimit = false;
            const failedDownloads = [];
            const failedUnsaves = [];

            const savedLiveState = {
              targetPosts,
              targetFiles,
              baseDoneFiles: 0,
              baseDonePosts: 0,
              doneFiles: 0,
              donePosts: 0,
            };
            const syncSavedLiveBaseline = (filesBase, postsBase) => {
              savedLiveState.baseDoneFiles = filesBase;
              savedLiveState.baseDonePosts = postsBase;
              savedLiveState.doneFiles = Math.max(savedLiveState.doneFiles, filesBase);
              savedLiveState.donePosts = Math.max(savedLiveState.donePosts, postsBase);
            };
            activeHoardLiveContext = {
              source: 'saved',
              onEvent: (ev) => {
                const next = reduceHoardLiveSummary(savedLiveState, ev);
                if (
                  next.doneFiles !== savedLiveState.doneFiles ||
                  next.donePosts !== savedLiveState.donePosts
                ) {
                  savedLiveState.doneFiles = next.doneFiles;
                  savedLiveState.donePosts = next.donePosts;
                  setSummary(
                    {
                      targetPosts,
                      targetFiles,
                      doneFiles: savedLiveState.doneFiles,
                      donePosts: savedLiveState.donePosts,
                      unsaved: totalUnsaved,
                      autoUnsave: shouldUnsave,
                    },
                    false
                  );
                }
              },
            };

            setSummary({
              targetPosts,
              targetFiles,
              doneFiles: 0,
              donePosts: 0,
              unsaved: 0,
              autoUnsave: shouldUnsave,
            });

            if (span) span.textContent = t('downloading');

            if (effectiveMode === 'zip_bundle' && !directTarget) {
              // Opsi 3: Gabungkan seluruh file batch ke 1 file .zip (auto-split 40 MB) sehingga dialog browser hanya muncul 1x
              syncSavedLiveBaseline(0, 0);
              setStatus(t('zipPacking', { files: targetFiles }));
              const zipRes = await new Promise((resolve) => {
                chrome.runtime.sendMessage(
                  {
                    type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
                    items: keptItems,
                    options: {
                      verifyCompletion: shouldUnsave,
                      source: 'saved',
                      downloadMode: 'zip_bundle',
                      forceZip: true,
                    },
                  },
                  (response) => {
                    if (chrome.runtime.lastError) {
                      resolve({ ok: false, error: chrome.runtime.lastError.message });
                    } else {
                      resolve(response);
                    }
                  }
                );
              });

              const completedSet = new Set(zipRes?.completedParentIds || []);
              totalFilesSaved = zipRes?.ok ? zipRes.succeededCount || 0 : 0;
              totalPostsSaved = postGroups.filter((g) => completedSet.has(g.parentMediaId)).length;
              for (let idx = 0; idx < postGroups.length; idx++) {
                const g = postGroups[idx];
                if (!completedSet.has(g.parentMediaId)) {
                  failedDownloads.push({
                    postIndex: idx + 1,
                    totalPosts: targetPosts,
                    username: g.items?.[0]?.username || '',
                    shortcode: g.shortcode,
                    parentMediaId: g.parentMediaId,
                    filesOk: 0,
                    filesTotal: g.items.length,
                    reason: zipRes?.error || 'incomplete in zip bundle',
                  });
                }
              }
              addDiagLog(
                'ZIP',
                \`Bundled \${totalFilesSaved}/\${targetFiles} files into \${(zipRes?.zipFiles || []).length} zip(s), completedParents=\${totalPostsSaved}/\${targetPosts}\${zipRes?.error ? ' err=' + zipRes.error : ''}\`
              );

              setSummary({
                targetPosts,
                targetFiles,
                doneFiles: totalFilesSaved,
                donePosts: totalPostsSaved,
                unsaved: totalUnsaved,
                autoUnsave: shouldUnsave,
              });

              if (shouldUnsave && completedSet.size > 0 && !stopScrollRequested) {
                if (span) span.textContent = t('unsavingBtn');
                setStatus(t('unsavingStatus', { count: totalFilesSaved, total: completedSet.size }));
                for (let idx = 0; idx < postGroups.length; idx++) {
                  if (stopScrollRequested) break;
                  const group = postGroups[idx];
                  if (!completedSet.has(group.parentMediaId)) continue;
                  totalEligibleUnsave++;
                  const unsaveRes = await unsaveSinglePost({
                    parentMediaId: group.parentMediaId,
                    fullMediaId: group.fullMediaId,
                    shortcode: group.shortcode,
                    collectionId: savedTarget?.collectionId || null,
                    inCollection: Boolean(group.inCollection || savedTarget?.collectionId),
                    skipCollectionUnsave,
                  });
                  if (unsaveRes.ok) {
                    totalUnsaved++;
                    addDiagLog(
                      'UNSAVE',
                      \`Post \${idx + 1}/\${targetPosts} OK via \${unsaveRes.method}\${unsaveRes.detail ? ' (' + unsaveRes.detail + ')' : ''}\`
                    );
                    try {
                      chrome.runtime.sendMessage({
                        type: 'RUSTY_SQUIRREL_RECORD_UNSAVE',
                        parentMediaId: group.parentMediaId,
                        shortcode: group.shortcode,
                      });
                    } catch {
                      // Ignore
                    }
                  } else if (unsaveRes.skippedCollection) {
                    totalEligibleUnsave = Math.max(0, totalEligibleUnsave - 1);
                    totalSkippedCollection++;
                    addDiagLog(
                      'UNSAVE',
                      \`Post \${idx + 1}/\${targetPosts} SKIPPED sc=\${group.shortcode} (in collection — kept saved)\`
                    );
                  } else {
                    if (unsaveRes.lastStatus) lastErrorStatus = unsaveRes.lastStatus;
                    failedUnsaves.push({
                      postIndex: idx + 1,
                      totalPosts: targetPosts,
                      shortcode: group.shortcode,
                      method: unsaveRes.method,
                      status: unsaveRes.lastStatus || 0,
                    });
                    addDiagLog(
                      'UNSAVE',
                      \`Post \${idx + 1}/\${targetPosts} FAILED sc=\${group.shortcode} method=\${unsaveRes.method} lastHTTP=\${unsaveRes.lastStatus}\`
                    );
                  }
                  setSummary({
                    targetPosts,
                    targetFiles,
                    doneFiles: totalFilesSaved,
                    donePosts: totalPostsSaved,
                    unsaved: totalUnsaved,
                    autoUnsave: shouldUnsave,
                  });
                  if (unsaveRes.rateLimited) {
                    hitRateLimit = true;
                    break;
                  }
                  if (idx < postGroups.length - 1 && !stopScrollRequested) await sleep(600);
                }
              }
            } else {
              // Mode Standar Browser (default) atau Opsi 2: Tulis Langsung ke Folder (0 dialog browser!)
              setStatus(
                shouldUnsave
                  ? t('downloadingVerify', { files: targetFiles, posts: targetPosts })
                  : t('downloadingFiles', { files: targetFiles, posts: targetPosts })
              );

              let savedFileOffset = 0;
              for (let idx = 0; idx < postGroups.length; idx++) {
                if (stopScrollRequested) break;
                const group = postGroups[idx];

                setStatus(
                  shouldUnsave
                    ? t('processingPost', { current: idx + 1, total: targetPosts })
                    : t('processingDownloadOnly', { current: idx + 1, total: targetPosts })
                );
                syncSavedLiveBaseline(totalFilesSaved, totalPostsSaved);

                const dlRes = directTarget
                  ? await writeDirectTargetItems(directTarget, group.items, 'saved', null, {
                      fileOffset: savedFileOffset,
                      batchTotalFiles: targetFiles,
                    })
                  : await new Promise((resolve) => {
                      chrome.runtime.sendMessage(
                        {
                          type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
                          items: group.items,
                          options: {
                            verifyCompletion: shouldUnsave,
                            trackProgress: true,
                            fileOffset: savedFileOffset,
                            batchTotalFiles: targetFiles,
                            source: 'saved',
                            downloadMode: 'browser',
                          },
                        },
                        (response) => {
                          if (chrome.runtime.lastError) {
                            resolve({ ok: false, error: chrome.runtime.lastError.message });
                          } else {
                            resolve(response);
                          }
                        }
                      );
                    });
                savedFileOffset += group.items.length;

                const postFilesOk = dlRes?.ok ? dlRes.succeededCount || 0 : 0;
                const postCompleted = Boolean(
                  dlRes?.ok && (dlRes.completedParentIds || []).includes(group.parentMediaId)
                );

                addDiagLog(
                  directTarget ? 'DIRECT' : 'DL',
                  \`Post \${idx + 1}/\${targetPosts} pk=\${group.parentMediaId} sc=\${group.shortcode} slides=\${group.items.length} -> ok=\${Boolean(dlRes?.ok)} filesOk=\${postFilesOk} completedParent=\${postCompleted}\${dlRes?.error ? ' err=' + dlRes.error : ''}\`
                );

                if (!postCompleted || postFilesOk < group.items.length) {
                  const firstErr =
                    dlRes?.error ||
                    (Array.isArray(dlRes?.results)
                      ? (dlRes.results.find((r) => !r.completed && r.error) || {}).error
                      : '') ||
                    (postFilesOk === 0 ? 'download failed' : 'partial slides failed');
                  failedDownloads.push({
                    postIndex: idx + 1,
                    totalPosts: targetPosts,
                    username: group.items?.[0]?.username || '',
                    shortcode: group.shortcode,
                    parentMediaId: group.parentMediaId,
                    filesOk: postFilesOk,
                    filesTotal: group.items.length,
                    reason: firstErr,
                  });
                }

                if (dlRes?.ok) {
                  totalFilesSaved += postFilesOk;
                  if (postCompleted || postFilesOk > 0) totalPostsSaved++;

                  setSummary({
                    targetPosts,
                    targetFiles,
                    doneFiles: totalFilesSaved,
                    donePosts: totalPostsSaved,
                    unsaved: totalUnsaved,
                    autoUnsave: shouldUnsave,
                  });

                  if (shouldUnsave && postCompleted && !stopScrollRequested) {
                    totalEligibleUnsave++;
                    if (span) span.textContent = t('unsavingBtn');
                    const unsaveRes = await unsaveSinglePost({
                      parentMediaId: group.parentMediaId,
                      fullMediaId: group.fullMediaId,
                      shortcode: group.shortcode,
                      collectionId: savedTarget?.collectionId || null,
                      inCollection: Boolean(group.inCollection || savedTarget?.collectionId),
                      skipCollectionUnsave,
                    });
                    if (unsaveRes.ok) {
                      totalUnsaved++;
                      addDiagLog(
                        'UNSAVE',
                        \`Post \${idx + 1}/\${targetPosts} OK via \${unsaveRes.method}\${unsaveRes.detail ? ' (' + unsaveRes.detail + ')' : ''}\`
                      );
                      try {
                        chrome.runtime.sendMessage({
                          type: 'RUSTY_SQUIRREL_RECORD_UNSAVE',
                          parentMediaId: group.parentMediaId,
                          shortcode: group.shortcode,
                        });
                      } catch {
                        // Ignore
                      }
                    } else if (unsaveRes.skippedCollection) {
                      totalEligibleUnsave = Math.max(0, totalEligibleUnsave - 1);
                      totalSkippedCollection++;
                      addDiagLog(
                        'UNSAVE',
                        \`Post \${idx + 1}/\${targetPosts} SKIPPED sc=\${group.shortcode} (in collection — kept saved)\`
                      );
                    } else {
                      if (unsaveRes.lastStatus) lastErrorStatus = unsaveRes.lastStatus;
                      failedUnsaves.push({
                        postIndex: idx + 1,
                        totalPosts: targetPosts,
                        shortcode: group.shortcode,
                        method: unsaveRes.method,
                        status: unsaveRes.lastStatus || 0,
                      });
                      addDiagLog(
                        'UNSAVE',
                        \`Post \${idx + 1}/\${targetPosts} FAILED sc=\${group.shortcode} method=\${unsaveRes.method} lastHTTP=\${unsaveRes.lastStatus}\`
                      );
                    }
                    if (unsaveRes.rateLimited) {
                      hitRateLimit = true;
                    }
                  }
                }

                setSummary({
                  targetPosts,
                  targetFiles,
                  doneFiles: totalFilesSaved,
                  donePosts: totalPostsSaved,
                  unsaved: totalUnsaved,
                  autoUnsave: shouldUnsave,
                });

                if (hitRateLimit) break;
                if (idx < postGroups.length - 1 && !stopScrollRequested) {
                  await sleep(shouldUnsave ? 700 : 350);
                }
              }
            }

            emitBatchSummaryLogs({
              scope: 'saved',
              targetPosts,
              targetFiles,
              donePosts: totalPostsSaved,
              doneFiles: totalFilesSaved,
              autoUnsave: shouldUnsave,
              unsavedPosts: totalUnsaved,
              eligibleUnsavePosts: totalEligibleUnsave,
              stopped: stopScrollRequested,
              failedDownloads,
              failedUnsaves,
            });

            const keptCollectionSuffix =
              totalSkippedCollection > 0
                ? t('keptCollectionSuffix', { kept: totalSkippedCollection })
                : '';
            const failedDlSuffix =
              failedDownloads.length > 0
                ? t('failedDownloadSuffix', { failed: failedDownloads.length })
                : '';

            if (shouldUnsave) {
              if (hitRateLimit) {
                setStatus(
                  t('savedRateLimited', {
                    count: totalFilesSaved,
                    unsaved: totalUnsaved,
                    total: totalEligibleUnsave,
                  }) +
                    keptCollectionSuffix +
                    skippedSuffix +
                    failedDlSuffix
                );
              } else if (totalUnsaved < totalEligibleUnsave) {
                setStatus(
                  t('savedPartialUnsave', {
                    count: totalFilesSaved,
                    unsaved: totalUnsaved,
                    total: totalEligibleUnsave,
                    status: lastErrorStatus || 'DOM',
                  }) +
                    keptCollectionSuffix +
                    skippedSuffix +
                    failedDlSuffix
                );
              } else if (directTarget) {
                setStatus(
                  t('directSavedAndUnsaved', {
                    count: totalFilesSaved,
                    folder: directTarget.folderName,
                    unsaved: totalUnsaved,
                    total: totalEligibleUnsave,
                  }) +
                    keptCollectionSuffix +
                    skippedSuffix +
                    failedDlSuffix
                );
              } else if (effectiveMode === 'zip_bundle') {
                setStatus(
                  t('zipSavedAndUnsaved', {
                    count: totalFilesSaved,
                    unsaved: totalUnsaved,
                    total: totalEligibleUnsave,
                  }) +
                    keptCollectionSuffix +
                    skippedSuffix +
                    failedDlSuffix
                );
              } else {
                setStatus(
                  t('savedAndUnsaved', {
                    count: totalFilesSaved,
                    unsaved: totalUnsaved,
                    total: totalEligibleUnsave,
                  }) +
                    keptCollectionSuffix +
                    skippedSuffix +
                    failedDlSuffix
                );
              }
            } else if (directTarget) {
              setStatus(
                t('directSavedDone', { count: totalFilesSaved, folder: directTarget.folderName }) +
                  skippedSuffix +
                  failedDlSuffix
              );
            } else if (effectiveMode === 'zip_bundle') {
              setStatus(t('zipDone', { files: totalFilesSaved }) + skippedSuffix + failedDlSuffix);
            } else {
              setStatus(t('savedDone', { count: totalFilesSaved }) + skippedSuffix + failedDlSuffix);
            }
            }
          }
        } catch (err) {
          addDiagLog('ERR', err?.message || String(err));
          setStatus(t('errorOccurred', { error: err?.message || t('failed') }));
        } finally {
          savedBatchRunning = false;
          if (activeHoardLiveContext?.source === 'saved') activeHoardLiveContext = null;
          setAcornBusy(false);
          updateSavedFileProgress(null);
          persistDiagLogs(true);
          startBtn.disabled = false;
          reviewBtn.disabled = false;
          stopBtn.style.display = 'none';
          if (span) span.textContent = t('downloadSaved');
        }
      });

      actionCluster.appendChild(startBtn);
      actionCluster.appendChild(reviewBtn);
      actionCluster.appendChild(stopBtn);
      optionsDrawer.appendChild(limitLabel);
      optionsDrawer.appendChild(unsaveLabel);
      optionsDrawer.appendChild(skipCollectionLabel);
      optionsDrawer.appendChild(skipVideoLabel);
      if (folderBtn) optionsDrawer.appendChild(folderBtn);
      expandedWrap.appendChild(reviewBanner);
      expandedWrap.appendChild(summaryBar);
      expandedWrap.appendChild(fileProgressWrap);
      expandedWrap.appendChild(statusRow);
      expandedWrap.appendChild(logDrawerWrap);
    } else if (mode === 'profile') {
      const profileUser = nextProfileUser || detectActiveUsername();
      const limitLabel = document.createElement('label');
      limitLabel.style.cssText =
        'display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#cbd5e1;max-width:100%;box-sizing:border-box;';
      limitLabel.innerHTML =
        \`<span>\${t('limitLabel')}</span><input type="number" min="0" max="500" value="30" title="\${t('profileLimitTitle')}" style="width:58px;height:28px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.1);color:#fff;font-size:12px;font-weight:600;text-align:center;outline:none;box-sizing:border-box;" />\`;
      const limitInput = limitLabel.querySelector('input');

      const skipVideoLabel = document.createElement('label');
      skipVideoLabel.title = t('skipVideoOnlyTitle');
      skipVideoLabel.style.cssText =
        'display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#e2e8f0;cursor:pointer;line-height:1.3;max-width:100%;user-select:none;box-sizing:border-box;';
      skipVideoLabel.innerHTML =
        \`<input type="checkbox" style="accent-color:#e1306c;width:14px;height:14px;flex-shrink:0;cursor:pointer;" /><span>\${t('skipVideoOnly')}</span>\`;
      const skipVideoCheck = skipVideoLabel.querySelector('input');
      skipVideoCheck.checked = Boolean(activeConfig.skipVideoOnlyPosts);

      chrome.storage?.local?.get('rustySquirrelConfig', (stored) => {
        const cfg = stored?.rustySquirrelConfig;
        if (!cfg) return;
        if (typeof cfg.defaultSavedLimit === 'number' && cfg.defaultSavedLimit >= 0) {
          limitInput.value = String(cfg.defaultSavedLimit);
        }
        if (typeof cfg.skipVideoOnlyPosts === 'boolean') {
          skipVideoCheck.checked = cfg.skipVideoOnlyPosts;
        }
      });

      const startBtn = makeDockBtn(t('downloadProfile'), true, t('profileHoardTitle', { user: profileUser }));
      const reviewBtn = makeDockBtn(t('reviewBtn'), false, t('reviewProfileBtnTitle'));
      const stopBtn = makeDockBtn(t('stop'), false);
      stopBtn.style.display = 'none';

      const summaryBar = document.createElement('div');
      summaryBar.style.cssText =
        'width:100%;max-width:100%;font-size:11px;font-weight:600;color:#e2e8f0;line-height:1.45;display:none;padding:6px 8px;border-radius:10px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);font-variant-numeric:tabular-nums;overflow-wrap:anywhere;word-break:break-word;box-sizing:border-box;';

      const profileFileProgressWrap = document.createElement('div');
      profileFileProgressWrap.style.cssText =
        'width:100%;min-width:0;max-width:100%;display:none;flex-direction:column;gap:4px;padding:6px 8px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.09);overflow:hidden;box-sizing:border-box;';
      const profileFileProgressLabel = document.createElement('div');
      profileFileProgressLabel.style.cssText =
        'width:100%;min-width:0;font-size:10.5px;font-weight:600;color:#cbd5e1;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      const profileFileProgressTrack = document.createElement('div');
      profileFileProgressTrack.style.cssText =
        'width:100%;height:4px;border-radius:999px;background:rgba(255,255,255,0.12);overflow:hidden;';
      const profileFileProgressFill = document.createElement('div');
      profileFileProgressFill.style.cssText =
        'width:0%;height:100%;border-radius:999px;background:linear-gradient(90deg,#e1306c,#f56040);transition:width .16s ease;';
      profileFileProgressTrack.appendChild(profileFileProgressFill);
      profileFileProgressWrap.appendChild(profileFileProgressLabel);
      profileFileProgressWrap.appendChild(profileFileProgressTrack);

      const updateProfileFileProgress = (ev) => {
        if (!ev) {
          profileFileProgressWrap.style.display = 'none';
          profileFileProgressFill.style.width = '0%';
          profileFileProgressLabel.textContent = '';
          return;
        }
        if (ev.source !== 'profile') return;
        profileFileProgressWrap.style.display = 'flex';
        profileFileProgressLabel.textContent = formatLiveFileProgressLabel(ev);
        const pct = computeFileProgressPercent(ev.bytesReceived, ev.totalBytes);
        if (ev.phase === 'complete') {
          profileFileProgressFill.style.width = '100%';
        } else if (pct !== null) {
          profileFileProgressFill.style.width = \`\${pct}%\`;
        } else {
          const fallbackPct = Math.min(95, Math.round((Math.max(1, ev.fileIndex || 1) / Math.max(1, ev.totalFiles || 1)) * 100));
          profileFileProgressFill.style.width = \`\${fallbackPct}%\`;
        }
      };
      onLiveFileProgress = updateProfileFileProgress;

      const statusRow = document.createElement('div');
      statusRow.style.cssText =
        'width:100%;min-width:0;max-width:100%;display:none;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 8px;padding:0 2px;box-sizing:border-box;';

      const statusNote = document.createElement('div');
      statusNote.style.cssText =
        'font-size:11px;color:#cbd5e1;line-height:1.4;flex:1 1 160px;min-width:0;max-width:100%;overflow-wrap:anywhere;word-break:break-word;';

      const logActions = document.createElement('div');
      logActions.style.cssText = 'display:none;align-items:center;gap:6px;flex-shrink:0;margin-left:auto;';

      const toggleLogBtn = document.createElement('button');
      toggleLogBtn.type = 'button';
      toggleLogBtn.style.cssText =
        'height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.08);color:#e2e8f0;font-size:10px;font-weight:600;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

      const logDrawerWrap = document.createElement('div');
      logDrawerWrap.style.cssText =
        'width:100%;min-width:0;max-width:100%;display:none;flex-direction:column;gap:5px;box-sizing:border-box;';

      const logHeaderRow = document.createElement('div');
      logHeaderRow.style.cssText =
        'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;padding:0 2px;width:100%;min-width:0;box-sizing:border-box;';
      const logHeaderTitle = document.createElement('span');
      logHeaderTitle.style.cssText = 'font-size:10px;font-weight:600;color:#94a3b8;';
      logHeaderTitle.textContent = 'Diagnostic Log';

      const logHeaderBtns = document.createElement('div');
      logHeaderBtns.style.cssText = 'display:inline-flex;align-items:center;flex-wrap:wrap;gap:5px;';

      const copyLogBtn = document.createElement('button');
      copyLogBtn.type = 'button';
      copyLogBtn.textContent = t('copyLog');
      copyLogBtn.style.cssText =
        'height:20px;padding:0 7px;border-radius:999px;border:1px solid rgba(225,48,108,0.45);background:rgba(225,48,108,0.16);color:#fda4af;font-size:10px;font-weight:600;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

      const sendLogBtn = document.createElement('button');
      sendLogBtn.type = 'button';
      sendLogBtn.textContent = t('sendLog');
      sendLogBtn.style.cssText =
        'height:20px;padding:0 7px;border-radius:999px;border:1px solid rgba(52,211,153,0.45);background:rgba(16,185,129,0.16);color:#6ee7b7;font-size:10px;font-weight:600;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

      const clearLogBtn = document.createElement('button');
      clearLogBtn.type = 'button';
      clearLogBtn.textContent = t('clearLog');
      clearLogBtn.style.cssText =
        'height:20px;padding:0 7px;border-radius:999px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.05);color:#94a3b8;font-size:10px;font-weight:600;cursor:pointer;white-space:nowrap;box-sizing:border-box;';

      const logBox = document.createElement('pre');
      logBox.style.cssText =
        'width:100%;max-width:100%;max-height:150px;overflow:auto;margin:0;padding:7px 8px;border-radius:10px;background:rgba(5,7,11,0.92);border:1px solid rgba(255,255,255,0.12);color:#cbd5e1;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;box-sizing:border-box;';

      sendLogBtn.addEventListener('click', async () => {
        if (diagLogs.length === 0) return;
        sendLogBtn.disabled = true;
        sendLogBtn.textContent = t('sendingLog');
        const res = await dispatchIgDiagnosticLog('manual', diagLogs.slice(-30));
        sendLogBtn.textContent = res?.ok ? t('sentLog') : t('sendLogFail');
        setTimeout(() => {
          sendLogBtn.disabled = false;
          sendLogBtn.textContent = t('sendLog');
        }, 2200);
      });

      logHeaderBtns.appendChild(sendLogBtn);
      logHeaderBtns.appendChild(copyLogBtn);
      logHeaderBtns.appendChild(clearLogBtn);
      logHeaderRow.appendChild(logHeaderTitle);
      logHeaderRow.appendChild(logHeaderBtns);
      logDrawerWrap.appendChild(logHeaderRow);
      logDrawerWrap.appendChild(logBox);

      const dismissProfileStatusBtn = document.createElement('button');
      dismissProfileStatusBtn.type = 'button';
      dismissProfileStatusBtn.textContent = '×';
      dismissProfileStatusBtn.title = t('clearLog');
      dismissProfileStatusBtn.setAttribute('aria-label', t('clearLog'));
      dismissProfileStatusBtn.style.cssText =
        'display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border-radius:999px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.05);color:#94a3b8;font-size:12px;line-height:1;cursor:pointer;flex-shrink:0;';

      let profileLogVisible = false;
      let currentProfileStatusText = '';

      const renderProfileLogs = (lines) => {
        const count = lines.length;
        logActions.style.display = count > 0 || currentProfileStatusText ? 'inline-flex' : 'none';
        toggleLogBtn.style.display = count > 0 ? 'inline-flex' : 'none';
        toggleLogBtn.textContent = profileLogVisible
          ? t('logHideShort')
          : t('logShort', { count });
        logBox.textContent = lines.join('\\n');
        logDrawerWrap.style.display = profileLogVisible && count > 0 ? 'flex' : 'none';
        statusRow.style.display = currentProfileStatusText || count > 0 ? 'flex' : 'none';
        if (profileLogVisible) logBox.scrollTop = logBox.scrollHeight;
      };
      onDiagLogUpdate = renderProfileLogs;

      toggleLogBtn.addEventListener('click', () => {
        profileLogVisible = !profileLogVisible;
        renderProfileLogs(diagLogs);
      });

      copyLogBtn.addEventListener('click', async () => {
        const payload = diagLogs.join('\\n');
        if (!payload) return;
        let copied = false;
        try {
          await navigator.clipboard.writeText(payload);
          copied = true;
        } catch {
          try {
            const ta = document.createElement('textarea');
            ta.value = payload;
            ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
            document.body.appendChild(ta);
            ta.select();
            copied = document.execCommand('copy');
            ta.remove();
          } catch {
            copied = false;
          }
        }
        if (copied) {
          copyLogBtn.textContent = t('copiedLog');
          setTimeout(() => {
            copyLogBtn.textContent = t('copyLog');
          }, 1800);
        }
      });

      const clearProfileBatchUi = () => {
        profileLogVisible = false;
        clearDiagLogs();
        currentProfileStatusText = '';
        summaryBar.style.display = 'none';
        summaryBar.textContent = '';
        statusNote.textContent = '';
        statusRow.style.display = 'none';
        logDrawerWrap.style.display = 'none';
        updateProfileFileProgress(null);
      };
      clearLogBtn.addEventListener('click', clearProfileBatchUi);
      dismissProfileStatusBtn.addEventListener('click', clearProfileBatchUi);

      logActions.appendChild(toggleLogBtn);
      logActions.appendChild(dismissProfileStatusBtn);
      statusRow.appendChild(statusNote);
      statusRow.appendChild(logActions);

      const setProfileStatus = (msg) => {
        currentProfileStatusText = String(msg || '');
        statusNote.textContent = currentProfileStatusText;
        statusRow.style.display = currentProfileStatusText || diagLogs.length > 0 ? 'flex' : 'none';
      };

      const setProfileSummary = (metrics) => {
        if (!metrics) {
          summaryBar.style.display = 'none';
          summaryBar.textContent = '';
          return;
        }
        summaryBar.textContent = t('summaryDownloadOnly', {
          targetPosts: metrics.targetPosts,
          targetFiles: metrics.targetFiles,
          doneFiles: metrics.doneFiles,
          donePosts: metrics.donePosts,
        });
        summaryBar.style.display = 'block';
      };

      if (diagLogs.length > 0) renderProfileLogs(diagLogs);

      let folderBtn = null;
      if (dlMode === 'direct_folder') {
        folderBtn = document.createElement('button');
        folderBtn.type = 'button';
        folderBtn.title = t('changeFolderTitle');
        folderBtn.style.cssText =
          'display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 10px;border-radius:999px;border:1px solid rgba(16,185,129,0.42);background:rgba(16,185,129,0.14);color:#6ee7b7;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;max-width:min(160px,100%);overflow:hidden;text-overflow:ellipsis;box-sizing:border-box;';
        const renderFolderBtnLabel = (name) => {
          if (!folderBtn.isConnected && directFolderLabelUpdaters.has(renderFolderBtnLabel)) {
            directFolderLabelUpdaters.delete(renderFolderBtnLabel);
            return;
          }
          folderBtn.textContent = name ? \`📁 \${name}\` : \`📁 \${t('pickFolder')}\`;
        };
        renderFolderBtnLabel(activeDirectFolderMeta?.name || activeDirectFolderName);
        directFolderLabelUpdaters.add(renderFolderBtnLabel);
        refreshExtensionDirectFolderStatus();
        folderBtn.addEventListener('click', async () => {
          await openUnifiedDirectFolderPicker();
          addDiagLog('FS', 'Opened unified Direct Folder Settings (#direct-folder)');
          setProfileStatus(t('unifiedFolderOpened'));
        });
      }

      // Profile Review Mode (Mode Pilah Profil: Y = Stash + Next, N = Skip -> Next, Esc = Exit)
      const profileReviewBanner = document.createElement('div');
      profileReviewBanner.dataset.rustyProfileReviewBanner = '1';
      profileReviewBanner.style.cssText =
        'width:100%;min-width:0;max-width:100%;display:none;flex-direction:column;gap:5px;padding:7px 9px;border-radius:10px;background:rgba(225,48,108,0.12);border:1px solid rgba(244,114,182,0.34);overflow:hidden;box-sizing:border-box;';
      const profileReviewHintRow = document.createElement('div');
      profileReviewHintRow.style.cssText =
        'font-size:11px;font-weight:700;color:#fbcfe8;line-height:1.35;overflow-wrap:anywhere;word-break:break-word;';
      const profileReviewBottomRow = document.createElement('div');
      profileReviewBottomRow.style.cssText =
        'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;width:100%;min-width:0;box-sizing:border-box;';
      const profileReviewStatsEl = document.createElement('span');
      profileReviewStatsEl.style.cssText =
        'font-size:10.5px;font-weight:600;color:#e2e8f0;font-variant-numeric:tabular-nums;min-width:0;overflow-wrap:anywhere;';
      const profileReviewQuickBtns = document.createElement('div');
      profileReviewQuickBtns.style.cssText = 'display:inline-flex;align-items:center;flex-wrap:wrap;gap:5px;max-width:100%;';

      const profileReviewKeyYBtn = document.createElement('button');
      profileReviewKeyYBtn.type = 'button';
      profileReviewKeyYBtn.textContent = t('reviewKeyYBtn');
      profileReviewKeyYBtn.style.cssText =
        'height:22px;padding:0 8px;border-radius:999px;border:none;background:linear-gradient(135deg,#e1306c,#f56040);color:#fff;font-size:10.5px;font-weight:700;cursor:pointer;white-space:nowrap;';

      const profileReviewKeyHBtn = document.createElement('button');
      profileReviewKeyHBtn.type = 'button';
      profileReviewKeyHBtn.textContent = t('reviewKeyHBtn');
      profileReviewKeyHBtn.style.cssText =
        'height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.1);color:#f8fafc;font-size:10.5px;font-weight:600;cursor:pointer;white-space:nowrap;';

      const profileReviewKeyNBtn = document.createElement('button');
      profileReviewKeyNBtn.type = 'button';
      profileReviewKeyNBtn.textContent = t('reviewKeyNBtn');
      profileReviewKeyNBtn.style.cssText =
        'height:22px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.1);color:#f8fafc;font-size:10.5px;font-weight:600;cursor:pointer;white-space:nowrap;';

      const profileReviewEndExitBtn = document.createElement('button');
      profileReviewEndExitBtn.type = 'button';
      profileReviewEndExitBtn.textContent = t('reviewEndExitBtn');
      profileReviewEndExitBtn.style.cssText =
        'display:none;height:24px;padding:0 10px;border-radius:999px;border:none;background:#fbbf24;color:#111827;font-size:11px;font-weight:800;cursor:pointer;white-space:nowrap;';

      profileReviewQuickBtns.appendChild(profileReviewKeyYBtn);
      profileReviewQuickBtns.appendChild(profileReviewKeyHBtn);
      profileReviewQuickBtns.appendChild(profileReviewKeyNBtn);
      profileReviewQuickBtns.appendChild(profileReviewEndExitBtn);
      profileReviewBottomRow.appendChild(profileReviewStatsEl);
      profileReviewBottomRow.appendChild(profileReviewQuickBtns);
      profileReviewBanner.appendChild(profileReviewHintRow);
      profileReviewBanner.appendChild(profileReviewBottomRow);

      let profileReviewDirectTarget = null;
      let profileReviewReachedEnd = false;
      let profileBannerPulseTimer = null;
      let profileReviewStats = { stashed: 0, skipped: 0 };

      const pulseProfileEndWarning = () => {
        profileReviewBanner.style.boxShadow = '0 0 0 3px rgba(251,191,36,0.55)';
        if (profileBannerPulseTimer) clearTimeout(profileBannerPulseTimer);
        profileBannerPulseTimer = setTimeout(() => {
          if (profileReviewReachedEnd) {
            profileReviewBanner.style.boxShadow = '0 0 0 2px rgba(251,191,36,0.25)';
          }
        }, 260);
        showForageEndToast(t('reviewLastPostToast'), t('reviewEndExitBtn'), () => exitProfileReviewMode(true), true);
      };

      const markProfileReviewEndReached = () => {
        profileReviewReachedEnd = true;
        renderProfileReviewBanner();
        reviewBtn.style.background = 'rgba(245,158,11,0.28)';
        reviewBtn.style.borderColor = 'rgba(251,191,36,0.75)';
        reviewBtn.style.color = '#fde68a';
        setProfileStatus(t('reviewLastPostWarning'));
        showForageEndToast(t('reviewLastPostToast'), t('reviewEndExitBtn'), () => exitProfileReviewMode(true), true);
      };

      const renderProfileReviewBanner = () => {
        if (profileReviewReachedEnd) {
          profileReviewBanner.style.background = 'rgba(245,158,11,0.22)';
          profileReviewBanner.style.border = '1.5px solid rgba(251,191,36,0.88)';
          profileReviewBanner.style.boxShadow = '0 0 0 2px rgba(251,191,36,0.25)';
          profileReviewHintRow.style.color = '#fde68a';
          profileReviewHintRow.style.fontSize = '11.5px';
          profileReviewHintRow.textContent = t('reviewLastPostWarning');
        } else {
          profileReviewBanner.style.background = 'rgba(225,48,108,0.12)';
          profileReviewBanner.style.border = '1px solid rgba(244,114,182,0.34)';
          profileReviewBanner.style.boxShadow = 'none';
          profileReviewHintRow.style.color = '#fbcfe8';
          profileReviewHintRow.style.fontSize = '11px';
          profileReviewHintRow.textContent = t('reviewProfileHint');
        }
        profileReviewStatsEl.textContent = t('reviewProfileStatsLine', {
          stashed: profileReviewStats.stashed,
          skipped: profileReviewStats.skipped,
        });
        profileReviewKeyYBtn.disabled = profileReviewBusy || profileReviewReachedEnd;
        profileReviewKeyHBtn.disabled = profileReviewBusy;
        profileReviewKeyNBtn.disabled = profileReviewBusy || profileReviewReachedEnd;
        profileReviewKeyYBtn.style.display = profileReviewReachedEnd ? 'none' : 'inline-flex';
        profileReviewKeyHBtn.style.display = profileReviewReachedEnd ? 'none' : 'inline-flex';
        profileReviewKeyNBtn.style.display = profileReviewReachedEnd ? 'none' : 'inline-flex';
        profileReviewEndExitBtn.style.display = profileReviewReachedEnd ? 'inline-flex' : 'none';
        profileReviewKeyYBtn.style.opacity = profileReviewBusy ? '0.6' : '1';
        profileReviewKeyHBtn.style.opacity = profileReviewBusy ? '0.6' : '1';
        profileReviewKeyNBtn.style.opacity = profileReviewBusy ? '0.6' : '1';
      };

      const handleProfileReviewKeyY = async () => {
        if (!profileReviewModeActive || profileReviewBusy || profileBatchRunning) return;
        if (profileReviewReachedEnd) {
          pulseProfileEndWarning();
          return;
        }
        const dialog = findActivePostDialog();
        if (!dialog) {
          setProfileStatus(t('reviewProfileNoPostOpen'));
          return;
        }
        const postInfo = extractPostInfoFromArticle(dialog);
        const sc = postInfo?.shortcode || '';
        const cat = postInfo?.category === 'reel' ? 'reel' : 'post';
        if (!sc) {
          setProfileStatus(t('reviewProfileNoPostOpen'));
          return;
        }

        profileReviewBusy = true;
        setAcornBusy(true);
        renderProfileReviewBanner();
        setProfileStatus(t('reviewStashing'));

        try {
          const mediaId = shortcodeToMediaId(sc);
          const items = mediaId ? await fetchMediaInfoById(mediaId, cat) : [];
          if (!items || items.length === 0) {
            setProfileStatus(t('reviewProfileStashFailed'));
            return;
          }

          const effectiveMode = activeConfig.downloadMode || 'browser';
          const parentId = String(items[0]?.parentMediaId || mediaId || sc);

          const dlRes = profileReviewDirectTarget
            ? await writeDirectTargetItems(profileReviewDirectTarget, items, 'profile')
            : await new Promise((resolve) => {
                chrome.runtime.sendMessage(
                  {
                    type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
                    items,
                    options: {
                      verifyCompletion: false,
                      source: 'profile',
                      downloadMode: effectiveMode === 'zip_bundle' ? 'zip_bundle' : 'browser',
                      forceZip: effectiveMode === 'zip_bundle',
                    },
                  },
                  (response) => {
                    if (chrome.runtime.lastError) {
                      resolve({ ok: false, error: chrome.runtime.lastError.message });
                    } else {
                      resolve(response);
                    }
                  }
                );
              });

          const filesOk = dlRes?.ok ? dlRes.succeededCount || 0 : 0;
          const completedIds = Array.isArray(dlRes?.completedParentIds) ? dlRes.completedParentIds : [];
          const postCompleted = Boolean(
            dlRes?.ok && (completedIds.includes(parentId) || filesOk >= items.length)
          );

          if (!postCompleted) {
            setProfileStatus(t('reviewProfileStashFailed'));
            return;
          }

          profileReviewStats.stashed++;
          const normKey = normalizeShortcodeKey(sc);
          if (normKey) {
            downloadedShortcodes.add(normKey);
            if (typeof refreshAllPostButtons === 'function') refreshAllPostButtons();
          }

          renderProfileReviewBanner();
          setProfileStatus(t('reviewAdvancing'));
          const activeDlgAfter = findActivePostDialog() || dialog;
          const adv = await advanceToNextPostModal(activeDlgAfter, sc);
          if (!adv.moved && adv.reason === 'last_post') {
            markProfileReviewEndReached();
          } else {
            setProfileStatus(t('reviewProfileReady'));
          }
        } catch (err) {
          setProfileStatus(t('errorOccurred', { error: err?.message || t('failed') }));
        } finally {
          profileReviewBusy = false;
          setAcornBusy(false);
          if (profileReviewModeActive) renderProfileReviewBanner();
        }
      };

      const handleProfileReviewKeyN = async () => {
        if (!profileReviewModeActive || profileReviewBusy || profileBatchRunning) return;
        if (profileReviewReachedEnd) {
          pulseProfileEndWarning();
          return;
        }
        const dialog = findActivePostDialog();
        if (!dialog) {
          setProfileStatus(t('reviewProfileNoPostOpen'));
          return;
        }
        const postInfo = extractPostInfoFromArticle(dialog);
        const sc = postInfo?.shortcode || '';

        profileReviewBusy = true;
        renderProfileReviewBanner();
        setProfileStatus(t('reviewSkippedPost'));
        try {
          profileReviewStats.skipped++;
          renderProfileReviewBanner();
          const adv = await advanceToNextPostModal(dialog, sc);
          if (!adv.moved && adv.reason === 'last_post') {
            markProfileReviewEndReached();
          } else {
            setProfileStatus(t('reviewProfileReady'));
          }
        } finally {
          profileReviewBusy = false;
          if (profileReviewModeActive) renderProfileReviewBanner();
        }
      };

      const handleProfileReviewKeyH = () => {
        if (!profileReviewModeActive || profileReviewBusy || profileBatchRunning) return;
        const dialog = findActivePostDialog();
        if (!dialog) {
          setProfileStatus(t('reviewProfileNoPostOpen'));
          return;
        }
        const res = advanceToNextSlideInModal(dialog);
        setProfileStatus(res.moved ? t('reviewNextSlide') : t('reviewNoNextSlide'));
      };

      const onProfileReviewKeyDown = (e) => {
        const targetEl = e.target;
        const tag = String(targetEl?.tagName || '').toUpperCase();
        const isEditableTarget = Boolean(
          tag === 'INPUT' ||
            tag === 'TEXTAREA' ||
            tag === 'SELECT' ||
            targetEl?.isContentEditable ||
            targetEl?.closest?.('[contenteditable="true"]')
        );
        const action = classifyProfileReviewKeyEvent({
          key: e.key,
          hasModifier: Boolean(e.ctrlKey || e.metaKey || e.altKey),
          isRepeat: Boolean(e.repeat),
          isEditableTarget,
          reviewActive: profileReviewModeActive,
          busy: profileReviewBusy,
          batchRunning: profileBatchRunning,
          hasOpenPostDialog: Boolean(findActivePostDialog()),
          reachedEnd: profileReviewReachedEnd,
        });
        if (action === 'ignore') return;
        e.preventDefault();
        e.stopPropagation();
        if (action === 'exit') {
          exitProfileReviewMode(true);
        } else if (action === 'end_reached') {
          pulseProfileEndWarning();
        } else if (action === 'next_slide') {
          handleProfileReviewKeyH();
        } else if (action === 'stash_next') {
          void handleProfileReviewKeyY();
        } else if (action === 'skip_next') {
          void handleProfileReviewKeyN();
        }
      };

      const exitProfileReviewMode = (announce = true) => {
        const wasActive = profileReviewModeActive;
        profileReviewModeActive = false;
        profileReviewBusy = false;
        profileReviewReachedEnd = false;
        profileReviewDirectTarget = null;
        if (profileBannerPulseTimer) {
          clearTimeout(profileBannerPulseTimer);
          profileBannerPulseTimer = null;
        }
        removeForageEndToast();
        window.removeEventListener('keydown', onProfileReviewKeyDown, true);
        if (profileReviewCleanupFn === cleanupProfileReviewSession) {
          profileReviewCleanupFn = null;
        }
        profileReviewBanner.style.display = 'none';
        const rSpan = reviewBtn.querySelector('span');
        if (rSpan) rSpan.textContent = t('reviewBtn');
        reviewBtn.style.background = 'rgba(255,255,255,0.12)';
        reviewBtn.style.borderColor = 'rgba(255,255,255,0.18)';
        reviewBtn.style.color = '#f8fafc';
        setAcornBusy(false);
        if (wasActive && announce) {
          setProfileStatus(
            t('reviewProfileExited', {
              stashed: profileReviewStats.stashed,
              skipped: profileReviewStats.skipped,
            })
          );
        }
      };

      const cleanupProfileReviewSession = () => exitProfileReviewMode(false);

      const enterProfileReviewMode = async () => {
        if (profileBatchRunning) return;
        const effectiveMode = activeConfig.downloadMode || 'browser';
        profileReviewDirectTarget = null;
        if (effectiveMode === 'direct_folder') {
          const pick = await acquireDirectTarget(false);
          if (pick.ok) {
            profileReviewDirectTarget = pick;
            if (folderBtn) folderBtn.textContent = \`📁 \${pick.folderName}\`;
          } else {
            setProfileStatus(describeDirectFolderFailure(pick));
            return;
          }
        }

        profileReviewStats = { stashed: 0, skipped: 0 };
        profileReviewReachedEnd = false;
        removeForageEndToast();
        profileReviewModeActive = true;
        profileReviewBusy = false;
        profileReviewCleanupFn = cleanupProfileReviewSession;
        window.addEventListener('keydown', onProfileReviewKeyDown, true);

        const rSpan = reviewBtn.querySelector('span');
        if (rSpan) rSpan.textContent = t('reviewStopBtn');
        reviewBtn.style.background = 'rgba(225,48,108,0.28)';
        reviewBtn.style.borderColor = 'rgba(244,114,182,0.55)';
        reviewBtn.style.color = '#fbcfe8';
        profileReviewBanner.style.display = 'flex';
        renderProfileReviewBanner();

        if (!findActivePostDialog()) {
          const firstPostLink = Array.from(
            document.querySelectorAll('main a[href*="/p/"], main a[href*="/reel/"], a[href*="/p/"], a[href*="/reel/"]')
          ).find((a) => {
            if (a.closest(\`#\${DOCK_ID}\`)) return false;
            const r = a.getBoundingClientRect();
            return r.width >= 60 && r.height >= 60;
          });
          if (firstPostLink) {
            setProfileStatus(t('reviewProfileOpeningFirst', { user: profileUser }));
            triggerSingleReactClick(firstPostLink);
            const openDeadline = Date.now() + 3500;
            while (Date.now() < openDeadline && profileReviewModeActive) {
              if (findActivePostDialog()) break;
              await sleep(120);
            }
          }
        }

        if (!profileReviewModeActive) return;
        if (findActivePostDialog()) {
          setProfileStatus(t('reviewProfileReady'));
        } else {
          setProfileStatus(t('reviewProfileNoPostOpen'));
        }
      };

      reviewBtn.addEventListener('click', () => {
        if (profileReviewModeActive) {
          exitProfileReviewMode(true);
        } else {
          void enterProfileReviewMode();
        }
      });
      profileReviewKeyYBtn.addEventListener('click', () => void handleProfileReviewKeyY());
      profileReviewKeyHBtn.addEventListener('click', () => handleProfileReviewKeyH());
      profileReviewKeyNBtn.addEventListener('click', () => void handleProfileReviewKeyN());
      profileReviewEndExitBtn.addEventListener('click', () => exitProfileReviewMode(true));

      stopBtn.addEventListener('click', () => {
        stopScrollRequested = true;
        addDiagLog('USER', 'Stop requested by user');
        setProfileStatus(t('stopping'));
      });

      startBtn.addEventListener('click', async () => {
        if (profileReviewModeActive) exitProfileReviewMode(false);
        const maxPosts = Math.max(0, parseInt(limitInput.value || '0', 10) || 0);
        const skipVideoOnly = Boolean(skipVideoCheck.checked);
        const effectiveMode = activeConfig.downloadMode || 'browser';
        const span = startBtn.querySelector('span');

        // IMPORTANT: Acquire File System Access handle SYNCHRONOUSLY inside click gesture BEFORE network awaits!
        let directTarget = null;
        if (effectiveMode === 'direct_folder') {
          const pick = await acquireDirectTarget(false);
          if (pick.ok) {
            directTarget = pick;
            if (folderBtn) folderBtn.textContent = \`📁 \${directTarget.folderName}\`;
          } else {
            addDiagLog(
              'FS',
              \`Direct folder unavailable before profile batch: unsupported=\${Boolean(pick.unsupported)} brave=\${Boolean(pick.isBrave)} aborted=\${Boolean(pick.aborted)} err=\${pick.error || 'none'}\`
            );
            setProfileStatus(describeDirectFolderFailure(pick));
            return;
          }
        }

        profileBatchRunning = true;
        setAcornBusy(true);
        stopScrollRequested = false;
        clearDiagLogs();
        updateProfileFileProgress(null);
        setProfileSummary(null);
        startBtn.disabled = true;
        stopBtn.style.display = 'inline-flex';
        if (span) span.textContent = t('scanning');
        addDiagLog(
          'ENV',
          \`v${extensionVersion} scope=profile(@\${profileUser}) mode=\${directTarget ? 'direct_folder(' + directTarget.folderName + (directTarget.useExtensionHandle ? ':settings' : ':dock') + ')' : effectiveMode} fsApi=\${typeof window.showDirectoryPicker === 'function'} brave=\${isBraveBrowser()} path="\${window.location.pathname}" limit=\${maxPosts} skipVideoOnly=\${skipVideoOnly}\`
        );
        setProfileStatus(t('scrollingProfile', { user: profileUser, links: 0 }));

        try {
          const scanResult = await autoScrollCollectProfile(maxPosts, null, (prog) => {
            if (prog.phase === 'scroll') {
              setProfileStatus(t('scrollingProfile', { user: profileUser, links: prog.collectedLinks || 0 }));
            } else if (prog.phase === 'resolve') {
              setProfileStatus(
                t('resolvingProfile', {
                  processed: prog.processed || 0,
                  total: prog.total || 0,
                  media: prog.mediaFound || 0,
                })
              );
            }
          });

          const items = scanResult.items || [];
          const resolvedUser = scanResult.username || profileUser;

          if (items.length === 0) {
            addDiagLog('PROFILE:SCAN', \`0 posts found for @\${resolvedUser}\`);
            setProfileStatus(t('noProfileFound'));
          } else {
            const allPostGroups = groupItemsByParentPost(items);
            const filtered = partitionVideoOnlyGroups(allPostGroups, skipVideoOnly);
            const postGroups = filtered.keptGroups;
            const keptItems = filtered.keptItems;
            const skippedVideoPosts = filtered.skippedPostsCount;
            const skippedSuffix =
              skippedVideoPosts > 0 ? t('skippedVideoSuffix', { skipped: skippedVideoPosts }) : '';

            addDiagLog(
              'PROFILE:SCAN',
              \`Found \${allPostGroups.length} posts (\${items.length} HD files) for @\${resolvedUser}\${skippedVideoPosts > 0 ? ', skippedVideoOnly=' + skippedVideoPosts + ' posts (' + filtered.skippedFilesCount + ' files)' : ''}\`
            );

            if (postGroups.length === 0) {
              setProfileStatus(t('allSkippedVideoOnly', { skipped: skippedVideoPosts }));
            } else {
            const targetPosts = postGroups.length;
            const targetFiles = keptItems.length;
            let totalFilesSaved = 0;
            let totalPostsSaved = 0;
            const failedDownloads = [];

            const profileLiveState = {
              targetPosts,
              targetFiles,
              baseDoneFiles: 0,
              baseDonePosts: 0,
              doneFiles: 0,
              donePosts: 0,
            };
            const syncProfileLiveBaseline = (filesBase, postsBase) => {
              profileLiveState.baseDoneFiles = filesBase;
              profileLiveState.baseDonePosts = postsBase;
              profileLiveState.doneFiles = Math.max(profileLiveState.doneFiles, filesBase);
              profileLiveState.donePosts = Math.max(profileLiveState.donePosts, postsBase);
            };
            activeHoardLiveContext = {
              source: 'profile',
              onEvent: (ev) => {
                const next = reduceHoardLiveSummary(profileLiveState, ev);
                if (
                  next.doneFiles !== profileLiveState.doneFiles ||
                  next.donePosts !== profileLiveState.donePosts
                ) {
                  profileLiveState.doneFiles = next.doneFiles;
                  profileLiveState.donePosts = next.donePosts;
                  setProfileSummary({
                    targetPosts,
                    targetFiles,
                    doneFiles: profileLiveState.doneFiles,
                    donePosts: profileLiveState.donePosts,
                  });
                }
              },
            };

            setProfileSummary({
              targetPosts,
              targetFiles,
              doneFiles: 0,
              donePosts: 0,
            });
            if (span) span.textContent = t('downloading');

            if (effectiveMode === 'zip_bundle' && !directTarget) {
              syncProfileLiveBaseline(0, 0);
              setProfileStatus(t('zipPacking', { files: targetFiles }));
              const zipRes = await new Promise((resolve) => {
                chrome.runtime.sendMessage(
                  {
                    type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
                    items: keptItems,
                    options: {
                      verifyCompletion: false,
                      trackProgress: true,
                      source: 'profile',
                      downloadMode: 'zip_bundle',
                      forceZip: true,
                    },
                  },
                  (response) => {
                    if (chrome.runtime.lastError) {
                      resolve({ ok: false, error: chrome.runtime.lastError.message });
                    } else {
                      resolve(response);
                    }
                  }
                );
              });
              const completedSet = new Set(zipRes?.completedParentIds || []);
              totalFilesSaved = zipRes?.ok ? zipRes.succeededCount || 0 : 0;
              totalPostsSaved =
                completedSet.size > 0
                  ? postGroups.filter((g) => completedSet.has(g.parentMediaId)).length
                  : zipRes?.ok
                  ? targetPosts
                  : 0;
              if (!zipRes?.ok || (completedSet.size > 0 && completedSet.size < postGroups.length)) {
                for (let idx = 0; idx < postGroups.length; idx++) {
                  const g = postGroups[idx];
                  if (!zipRes?.ok || !completedSet.has(g.parentMediaId)) {
                    failedDownloads.push({
                      postIndex: idx + 1,
                      totalPosts: targetPosts,
                      username: g.items?.[0]?.username || resolvedUser,
                      shortcode: g.shortcode,
                      parentMediaId: g.parentMediaId,
                      filesOk: 0,
                      filesTotal: g.items.length,
                      reason: zipRes?.error || 'incomplete in zip bundle',
                    });
                  }
                }
              }
              addDiagLog(
                'ZIP',
                \`Bundled \${totalFilesSaved}/\${targetFiles} files into \${(zipRes?.zipFiles || []).length} zip(s)\${zipRes?.error ? ' err=' + zipRes.error : ''}\`
              );
              emitBatchSummaryLogs({
                scope: 'profile',
                targetPosts,
                targetFiles,
                donePosts: totalPostsSaved,
                doneFiles: totalFilesSaved,
                autoUnsave: false,
                stopped: stopScrollRequested,
                failedDownloads,
              });
              const failedDlSuffix =
                failedDownloads.length > 0
                  ? t('failedDownloadSuffix', { failed: failedDownloads.length })
                  : '';
              setProfileSummary({
                targetPosts,
                targetFiles,
                doneFiles: totalFilesSaved,
                donePosts: totalPostsSaved,
              });
              if (zipRes?.ok) {
                setProfileStatus(
                  t('profileZipDone', { count: totalFilesSaved, user: resolvedUser }) +
                    skippedSuffix +
                    failedDlSuffix
                );
              } else {
                setProfileStatus(t('downloadFailed', { error: zipRes?.error || t('unknownError') }));
              }
            } else {
              let profileFileOffset = 0;
              for (let idx = 0; idx < postGroups.length; idx++) {
                if (stopScrollRequested) break;
                const group = postGroups[idx];
                setProfileStatus(t('processingDownloadOnly', { current: idx + 1, total: targetPosts }));
                syncProfileLiveBaseline(totalFilesSaved, totalPostsSaved);

                const dlRes = directTarget
                  ? await writeDirectTargetItems(directTarget, group.items, 'profile', null, {
                      fileOffset: profileFileOffset,
                      batchTotalFiles: targetFiles,
                    })
                  : await new Promise((resolve) => {
                      chrome.runtime.sendMessage(
                        {
                          type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
                          items: group.items,
                          options: {
                            verifyCompletion: false,
                            trackProgress: true,
                            fileOffset: profileFileOffset,
                            batchTotalFiles: targetFiles,
                            source: 'profile',
                            downloadMode: 'browser',
                          },
                        },
                        (response) => {
                          if (chrome.runtime.lastError) {
                            resolve({ ok: false, error: chrome.runtime.lastError.message });
                          } else {
                            resolve(response);
                          }
                        }
                      );
                    });
                profileFileOffset += group.items.length;

                const postFilesOk = dlRes?.ok ? dlRes.succeededCount || 0 : 0;
                addDiagLog(
                  directTarget ? 'DIRECT' : 'DL',
                  \`Post \${idx + 1}/\${targetPosts} pk=\${group.parentMediaId} sc=\${group.shortcode} slides=\${group.items.length} -> ok=\${Boolean(dlRes?.ok)} filesOk=\${postFilesOk}\${dlRes?.error ? ' err=' + dlRes.error : ''}\`
                );
                if (!dlRes?.ok || postFilesOk < group.items.length) {
                  const firstErr =
                    dlRes?.error ||
                    (Array.isArray(dlRes?.results)
                      ? (dlRes.results.find((r) => !r.completed && r.error) || {}).error
                      : '') ||
                    (postFilesOk === 0 ? 'download failed' : 'partial slides failed');
                  failedDownloads.push({
                    postIndex: idx + 1,
                    totalPosts: targetPosts,
                    username: group.items?.[0]?.username || resolvedUser,
                    shortcode: group.shortcode,
                    parentMediaId: group.parentMediaId,
                    filesOk: postFilesOk,
                    filesTotal: group.items.length,
                    reason: firstErr,
                  });
                }
                if (dlRes?.ok) {
                  totalFilesSaved += postFilesOk;
                  if (postFilesOk > 0) totalPostsSaved++;
                  setProfileSummary({
                    targetPosts,
                    targetFiles,
                    doneFiles: totalFilesSaved,
                    donePosts: totalPostsSaved,
                  });
                }

                if (idx < postGroups.length - 1 && !stopScrollRequested) {
                  await sleep(350);
                }
              }

              emitBatchSummaryLogs({
                scope: 'profile',
                targetPosts,
                targetFiles,
                donePosts: totalPostsSaved,
                doneFiles: totalFilesSaved,
                autoUnsave: false,
                stopped: stopScrollRequested,
                failedDownloads,
              });
              const failedDlSuffix =
                failedDownloads.length > 0
                  ? t('failedDownloadSuffix', { failed: failedDownloads.length })
                  : '';

              if (stopScrollRequested) {
                setProfileStatus(
                  t('profileStopped', { count: totalFilesSaved, user: resolvedUser }) +
                    skippedSuffix +
                    failedDlSuffix
                );
              } else if (directTarget) {
                setProfileStatus(
                  t('profileDirectDone', {
                    count: totalFilesSaved,
                    user: resolvedUser,
                    folder: directTarget.folderName,
                  }) + skippedSuffix + failedDlSuffix
                );
              } else {
                setProfileStatus(
                  t('profileDone', { count: totalFilesSaved, user: resolvedUser }) +
                    skippedSuffix +
                    failedDlSuffix
                );
              }
            }
            }
          }
        } catch (err) {
          addDiagLog('ERR', err?.message || String(err));
          setProfileStatus(t('errorOccurred', { error: err?.message || t('failed') }));
        } finally {
          profileBatchRunning = false;
          if (activeHoardLiveContext?.source === 'profile') activeHoardLiveContext = null;
          setAcornBusy(false);
          updateProfileFileProgress(null);
          persistDiagLogs(true);
          startBtn.disabled = false;
          stopBtn.style.display = 'none';
          if (span) span.textContent = t('downloadProfile');
        }
      });

      actionCluster.appendChild(startBtn);
      actionCluster.appendChild(reviewBtn);
      actionCluster.appendChild(stopBtn);
      optionsDrawer.appendChild(limitLabel);
      optionsDrawer.appendChild(skipVideoLabel);
      if (folderBtn) optionsDrawer.appendChild(folderBtn);
      expandedWrap.appendChild(profileReviewBanner);
      expandedWrap.appendChild(summaryBar);
      expandedWrap.appendChild(profileFileProgressWrap);
      expandedWrap.appendChild(statusRow);
      expandedWrap.appendChild(logDrawerWrap);
    } else if (mode === 'story') {
      const singleBtn = makeDockBtn(t('downloadThisSlide'), true, t('storyStashTitle'));
      const allBtn = makeDockBtn(t('allSlides'), false, t('storyHoardTitle'));
      const storyProgress = createCompactFileProgress(['story', 'highlight']);
      onLiveFileProgress = storyProgress.update;

      const storyLogPanel = createCompactDockLogPanel();
      const setStoryNote = (msg, tone = 'ok') => storyLogPanel.setStatus(msg, tone);
      const storyFolderBtn = createDirectFolderDockBtn((msg) => setStoryNote(msg, 'ok'));

      let storyRunSeq = 0;
      let activeStoryRunId = 0;
      let activeStoryRunPath = '';
      let activeStoryRunPhase = '';
      let activeStoryRunIsAll = false;
      let activeStoryWatchdog = null;

      const clearStoryWatchdog = () => {
        if (activeStoryWatchdog) {
          clearTimeout(activeStoryWatchdog);
          activeStoryWatchdog = null;
        }
      };

      const resetStoryButtonsToIdle = (noteMsg = '', tone = 'ok') => {
        clearStoryWatchdog();
        activeStoryRunPhase = '';
        activeStoryRunPath = '';
        activeStoryRunIsAll = false;
        storyProgress.update(null);
        setAcornBusy(false);
        singleBtn.disabled = false;
        allBtn.disabled = false;
        const singleSpan = singleBtn.querySelector('span');
        const allSpan = allBtn.querySelector('span');
        if (singleSpan) singleSpan.textContent = t('downloadThisSlide');
        if (allSpan) allSpan.textContent = t('allSlides');
        if (noteMsg) setStoryNote(noteMsg, tone);
      };

      // Expose slide-change unlock hook on the Story dock so advancing to the next slide/profile
      // during a slow background download NEVER leaves the button stuck on "Loading HD..."!
      dock.__rustyOnStoryRouteChange = (nextPath) => {
        if (!activeStoryRunPhase || activeStoryRunIsAll) return;
        if (activeStoryRunPhase === 'downloading' && activeStoryRunPath && nextPath !== activeStoryRunPath) {
          addDiagLog('STORY', \`Slide changed (\${activeStoryRunPath} -> \${nextPath}) while saving; unlocking UI\`);
          activeStoryRunId = ++storyRunSeq;
          resetStoryButtonsToIdle(t('storyBgContinuing'), 'ok');
        }
      };

      const triggerStoryDownload = async (button, downloadAll) => {
        if (singleBtn.disabled || allBtn.disabled) return;
        const runId = ++storyRunSeq;
        activeStoryRunId = runId;
        activeStoryRunPath = window.location.pathname;
        activeStoryRunPhase = 'resolving';
        activeStoryRunIsAll = Boolean(downloadAll);
        const span = button.querySelector('span');
        const originalKey = downloadAll ? 'allSlides' : 'downloadThisSlide';
        if (span) span.textContent = downloadAll ? t('downloading') : t('loadingHd');
        singleBtn.disabled = true;
        allBtn.disabled = true;
        setAcornBusy(true);

        clearStoryWatchdog();
        activeStoryWatchdog = setTimeout(() => {
          if (activeStoryRunId !== runId) return;
          addDiagLog('WARN', 'STORY watchdog unlocked stuck Stash button after 55s');
          activeStoryRunId = ++storyRunSeq;
          resetStoryButtonsToIdle(t('storyBgContinuing'), 'warn');
        }, downloadAll ? 180000 : 55000);

        const isCurrentRun = () => activeStoryRunId === runId && document.body.contains(dock);

        try {
          const target = parseStoryUrl(window.location.href);
          const tag = target?.kind === 'highlight' ? 'HIGHLIGHT' : 'STORY';
          const actionName = downloadAll ? 'Hoard' : 'Stash';
          addDiagLog(
            tag,
            \`\${actionName} start · mode=\${activeConfig.downloadMode || 'browser'} · url=\${window.location.pathname}\`
          );

          let directTarget = null;
          if (activeConfig.downloadMode === 'direct_folder') {
            const pick = await acquireDirectTarget(false);
            if (!pick.ok) {
              const reason = describeDirectFolderFailure(pick);
              addDiagLog('FS', \`Direct Folder blocked: \${pick.error || 'not_ready'}\`);
              if (isCurrentRun()) {
                setStoryNote(reason, 'warn');
                if (span) span.textContent = t(originalKey);
              }
              return;
            }
            directTarget = pick;
          }

          let items = [];
          if (target?.kind === 'highlight') {
            items = await fetchHighlightById(target.highlightId, target.mediaId, { downloadAll });
          } else if (target?.kind === 'story') {
            addDiagLog('STORY', \`Resolving stories for @\${target.username} (mediaId=\${target.mediaId || 'none'})\`);
            items = await fetchStoriesByUsername(target.username, target.mediaId, { downloadAll });
            addDiagLog('STORY', \`Fetched \${items.length} story slide(s)\`);
          } else {
            addDiagLog('ERR', \`Unrecognized Story/Highlight URL: \${window.location.pathname}\`);
          }

          const toDownload = downloadAll
            ? items
            : pickCurrentStorySlide(items, target?.mediaId || lastHookDiscoveredStoryMediaId || null);

          if (toDownload.length > 0) {
            if (isCurrentRun()) {
              activeStoryRunPhase = 'downloading';
              // If the Story already advanced while resolving metadata, unlock immediately for the new slide
              if (!downloadAll && activeStoryRunPath && window.location.pathname !== activeStoryRunPath) {
                addDiagLog('STORY', \`Slide changed during resolve (\${activeStoryRunPath} -> \${window.location.pathname}); continuing save in background\`);
                activeStoryRunId = ++storyRunSeq;
                resetStoryButtonsToIdle(t('storyBgContinuing'), 'ok');
              }
            }
            const first = toDownload[0];
            addDiagLog(
              tag,
              \`Selected \${toDownload.length}/\${items.length} slide(s) · first=\${first.format} @\${first.username} pk=\${first.pk || first.shortcode || 'n/a'}\`
            );
            const src = target?.kind === 'highlight' ? 'highlight' : 'story';
            let storySlideState = downloadAll && toDownload.length > 1
              ? { done: 0, total: toDownload.length }
              : null;
            const renderStorySlideLabel = (done, total) => {
              if (isCurrentRun() && span && downloadAll && total > 1) {
                span.textContent = \`\${t('allSlides')} \${done}/\${total}\`;
              }
            };
            if (storySlideState) {
              renderStorySlideLabel(0, storySlideState.total);
            }
            const storyLiveListener = storySlideState
              ? {
                  source: src,
                  onEvent: (ev) => {
                    const next = reduceLiveSlideProgress(storySlideState, ev);
                    if (!next) return;
                    if (next.done !== storySlideState.done || next.total !== storySlideState.total) {
                      storySlideState = next;
                      renderStorySlideLabel(storySlideState.done, storySlideState.total);
                    }
                  },
                }
              : null;

            if (directTarget) {
              const wr = await writeDirectTargetItems(
                directTarget,
                toDownload,
                src,
                storySlideState ? (done, total) => renderStorySlideLabel(done, total) : null,
                {
                  fileOffset: 0,
                  batchTotalFiles: toDownload.length,
                }
              );
              const okCount = wr?.succeededCount || 0;
              if (okCount > 0) {
                addDiagLog(tag, \`Direct write OK (\${okCount}/\${toDownload.length}) -> "\${directTarget.folderName}"\`);
                if (isCurrentRun()) {
                  if (span) span.textContent = t('savedCount', { count: okCount });
                  setStoryNote(t(downloadAll ? 'storyHoardDone' : 'storyStashDone', { count: okCount }), 'ok');
                } else if (!activeStoryRunPhase && document.body.contains(dock)) {
                  setStoryNote(t(downloadAll ? 'storyHoardDone' : 'storyStashDone', { count: okCount }), 'ok');
                }
              } else {
                const errMsg = wr?.openedSettings
                  ? describeDirectFolderFailure(wr)
                  : wr?.results?.[0]?.error || wr?.error || 'direct_write_failed';
                addDiagLog('ERR', \`\${tag} direct write failed: \${errMsg}\`);
                if (isCurrentRun()) {
                  if (span) span.textContent = t('loadFailed');
                  setStoryNote(wr?.openedSettings ? errMsg : t('errorOccurred', { error: errMsg }), 'error');
                }
              }
            } else {
              const effectiveMode = activeConfig.downloadMode || 'browser';
              if (storyLiveListener) activeDirectSlideProgressListener = storyLiveListener;
              let res;
              try {
                res = await sendBatchDownloadAndVerify(toDownload, {
                  verifyCompletion: !downloadAll,
                  trackProgress: true,
                  source: src,
                  downloadMode: effectiveMode,
                  forceZip: effectiveMode === 'zip_bundle' && toDownload.length > 1,
                });
              } finally {
                if (storyLiveListener && activeDirectSlideProgressListener === storyLiveListener) {
                  activeDirectSlideProgressListener = null;
                }
              }
              const okCount = res?.ok ? res.succeededCount || toDownload.length : 0;
              if (okCount > 0) {
                addDiagLog(tag, \`Download OK (\${okCount}/\${toDownload.length}) mode=\${effectiveMode}\`);
                if (isCurrentRun()) {
                  if (span) span.textContent = t('savedCount', { count: okCount });
                  setStoryNote(t(downloadAll ? 'storyHoardDone' : 'storyStashDone', { count: okCount }), 'ok');
                } else if (!activeStoryRunPhase && document.body.contains(dock)) {
                  setStoryNote(t(downloadAll ? 'storyHoardDone' : 'storyStashDone', { count: okCount }), 'ok');
                }
              } else {
                const errMsg = res?.results?.[0]?.error || res?.error || 'download_failed';
                addDiagLog('ERR', \`\${tag} download failed: \${errMsg}\`);
                if (isCurrentRun()) {
                  if (span) span.textContent = t('loadFailed');
                  setStoryNote(t('errorOccurred', { error: errMsg }), 'error');
                }
              }
            }
          } else {
            addDiagLog('ERR', \`\${tag} 0 media slides resolved for \${window.location.pathname}\`);
            if (isCurrentRun()) {
              if (span) span.textContent = t('notFound');
              setStoryNote(t('notFound'), 'error');
            }
          }
        } catch (err) {
          const errMsg = err?.message || String(err || 'unknown');
          addDiagLog('ERR', \`Story/Highlight exception: \${errMsg}\`);
          if (isCurrentRun()) {
            if (span) span.textContent = t('loadFailed');
            setStoryNote(t('errorOccurred', { error: errMsg }), 'error');
          }
        } finally {
          persistDiagLogs(true);
          if (isCurrentRun()) {
            clearStoryWatchdog();
            activeStoryRunPhase = '';
            activeStoryRunPath = '';
            activeStoryRunIsAll = false;
            storyProgress.update(null);
            setAcornBusy(false);
            singleBtn.disabled = false;
            allBtn.disabled = false;
            setTimeout(() => {
              if (activeStoryRunId === runId && !activeStoryRunPhase && span) {
                span.textContent = t(originalKey);
              }
            }, 2400);
          }
        }
      };

      singleBtn.addEventListener('click', () => triggerStoryDownload(singleBtn, false));
      allBtn.addEventListener('click', () => triggerStoryDownload(allBtn, true));
      actionCluster.appendChild(singleBtn);
      actionCluster.appendChild(allBtn);
      if (storyFolderBtn) optionsDrawer.appendChild(storyFolderBtn);
      expandedWrap.appendChild(storyProgress.wrap);
      expandedWrap.appendChild(storyLogPanel.statusRow);
      expandedWrap.appendChild(storyLogPanel.logDrawerWrap);
    } else {
      const reelBtn = makeDockBtn(t('downloadReelHd'), true, t('reelStashTitle'));
      const reelProgress = createCompactFileProgress(['reel']);
      onLiveFileProgress = reelProgress.update;

      const reelLogPanel = createCompactDockLogPanel();
      const setReelNote = (msg, tone = 'ok') => reelLogPanel.setStatus(msg, tone);
      const reelFolderBtn = createDirectFolderDockBtn((msg) => setReelNote(msg, 'ok'));

      reelBtn.addEventListener('click', async () => {
        const span = reelBtn.querySelector('span');
        if (span) span.textContent = t('loadingHd');
        reelBtn.disabled = true;
        setAcornBusy(true);
        try {
          addDiagLog('REEL', \`Stash start · mode=\${activeConfig.downloadMode || 'browser'} · url=\${window.location.pathname}\`);
          let directTarget = null;
          if (activeConfig.downloadMode === 'direct_folder') {
            const pick = await acquireDirectTarget(false);
            if (!pick.ok) {
              const reason = describeDirectFolderFailure(pick);
              addDiagLog('FS', \`Direct Folder blocked: \${pick.error || 'not_ready'}\`);
              setReelNote(reason, 'warn');
              if (span) span.textContent = t('downloadReelHd');
              return;
            }
            directTarget = pick;
          }

          const items = await fetchActiveReelItems();
          addDiagLog('REEL', \`Resolved \${items.length} reel item(s)\`);
          if (items.length > 0) {
            if (directTarget) {
              const wr = await writeDirectTargetItems(directTarget, items, 'reel', null, {
                fileOffset: 0,
                batchTotalFiles: items.length,
              });
              if (wr?.succeededCount > 0) {
                addDiagLog('REEL', \`Direct write OK -> "\${directTarget.folderName}"\`);
                if (span) span.textContent = t('saved');
                setReelNote(t('reelStashDone'), 'ok');
              } else {
                const errMsg = wr?.openedSettings
                  ? describeDirectFolderFailure(wr)
                  : wr?.results?.[0]?.error || wr?.error || 'direct_write_failed';
                addDiagLog('ERR', \`REEL direct write failed: \${errMsg}\`);
                if (span) span.textContent = t('loadFailed');
                setReelNote(wr?.openedSettings ? errMsg : t('errorOccurred', { error: errMsg }), 'error');
              }
            } else {
              const effectiveMode = activeConfig.downloadMode || 'browser';
              const res = await sendBatchDownloadAndVerify(items, {
                verifyCompletion: true,
                trackProgress: true,
                source: 'reel',
                downloadMode: effectiveMode,
              });
              if (res?.ok) {
                addDiagLog('REEL', \`Download OK mode=\${effectiveMode}\`);
                if (span) span.textContent = t('saved');
                setReelNote(t('reelStashDone'), 'ok');
              } else {
                const errMsg = res?.results?.[0]?.error || res?.error || 'download_failed';
                addDiagLog('ERR', \`REEL download failed: \${errMsg}\`);
                if (span) span.textContent = t('loadFailed');
                setReelNote(t('errorOccurred', { error: errMsg }), 'error');
              }
            }
          } else {
            addDiagLog('ERR', \`REEL 0 media items resolved for \${window.location.pathname}\`);
            if (span) span.textContent = t('loadFailed');
            setReelNote(t('notFound'), 'error');
          }
        } catch (err) {
          const errMsg = err?.message || String(err || 'unknown');
          addDiagLog('ERR', \`REEL exception: \${errMsg}\`);
          if (span) span.textContent = t('loadFailed');
          setReelNote(t('errorOccurred', { error: errMsg }), 'error');
        } finally {
          persistDiagLogs(true);
          reelProgress.update(null);
          setAcornBusy(false);
          reelBtn.disabled = false;
        }
        setTimeout(() => {
          if (span) span.textContent = t('downloadReelHd');
        }, 2200);
      });
      actionCluster.appendChild(reelBtn);
      if (reelFolderBtn) optionsDrawer.appendChild(reelFolderBtn);
      expandedWrap.appendChild(reelProgress.wrap);
      expandedWrap.appendChild(reelLogPanel.statusRow);
      expandedWrap.appendChild(reelLogPanel.logDrawerWrap);
    }

    applyDockPosition(dock, mode);
    applyCollapsedVisualState(isCollapsed, false);
    document.body.appendChild(dock);
  }

  let lastUrl = window.location.href;
  const runInjectors = () => {
    const urlChanged = window.location.href !== lastUrl;
    if (urlChanged) {
      lastUrl = window.location.href;
    }
    injectOneClickButtons();
    syncFloatingMediaDock();
    if (urlChanged) {
      const dockEl = document.getElementById(DOCK_ID);
      if (dockEl && typeof dockEl.__rustyOnStoryRouteChange === 'function') {
        dockEl.__rustyOnStoryRouteChange(window.location.pathname);
      }
    }
  };

  window.addEventListener('resize', () => {
    const dock = document.getElementById(DOCK_ID);
    if (!dock) return;
    if (dock.dataset.customPos !== '1' && dock.dataset.mode) {
      applyDockPosition(dock, dock.dataset.mode);
    } else {
      keepDockWithinViewport(dock);
    }
  });

  // --- Mouse-Wheel & Two-Finger Touchpad Swipe Carousel Navigation (Instagram Posts) ---
  function decideCarouselWheelNavigation(input) {
    if (
      !input.enabled ||
      input.hasModifier ||
      !input.insideMediaStage ||
      input.insideScrollableOverlay
    ) {
      return { action: 'passthrough', preventDefault: false, axis: null };
    }
    if (!input.hasNextButton && !input.hasPrevButton) {
      return { action: 'passthrough', preventDefault: false, axis: null };
    }
    const rawY = Number(input.deltaY) || 0;
    const rawX = Number(input.deltaX) || 0;
    const absY = Math.abs(rawY);
    const absX = Math.abs(rawX);
    const isHorizontal = absX > absY;

    if (isHorizontal) {
      if (absX < 2) {
        return { action: 'passthrough', preventDefault: false, axis: 'x' };
      }
      const rawSum = Number(input.horizontalDeltaSum);
      const effectiveDelta = Number.isFinite(rawSum) && rawSum !== 0 ? rawSum : rawX;
      const effectiveMag = Math.max(absX, Math.abs(effectiveDelta));
      const direction = effectiveDelta > 0 ? 'next' : 'prev';
      const canMove = direction === 'next' ? input.hasNextButton : input.hasPrevButton;
      const horizCooldownMs = Math.max(160, Number(input.horizontalCooldownMs) || 380);
      const elapsed = input.nowMs - input.lastStepAtMs;
      if (elapsed >= 0 && elapsed < horizCooldownMs) {
        if (input.lastDirection === direction && (canMove || elapsed < 300)) {
          return { action: 'absorb_cooldown', preventDefault: true, axis: 'x' };
        }
        if (!canMove) {
          return { action: 'passthrough', preventDefault: false, axis: 'x' };
        }
        return { action: 'absorb_cooldown', preventDefault: true, axis: 'x' };
      }
      if (!canMove) {
        return { action: 'passthrough', preventDefault: false, axis: 'x' };
      }
      if (effectiveMag < 16) {
        return { action: 'absorb_cooldown', preventDefault: true, axis: 'x' };
      }
      return { action: direction, preventDefault: true, axis: 'x' };
    }

    if (absY < 6) {
      return { action: 'passthrough', preventDefault: false, axis: 'y' };
    }
    const direction = rawY > 0 ? 'next' : 'prev';
    const canMove = direction === 'next' ? input.hasNextButton : input.hasPrevButton;
    const cooldownMs = Math.max(80, Number(input.cooldownMs) || 240);
    const elapsed = input.nowMs - input.lastStepAtMs;
    if (elapsed >= 0 && elapsed < cooldownMs) {
      if (input.lastDirection === direction && (canMove || elapsed < 140)) {
        return { action: 'absorb_cooldown', preventDefault: true, axis: 'y' };
      }
      if (!canMove) {
        return { action: 'passthrough', preventDefault: false, axis: 'y' };
      }
      return { action: 'absorb_cooldown', preventDefault: true, axis: 'y' };
    }
    if (!canMove) {
      return { action: 'passthrough', preventDefault: false, axis: 'y' };
    }
    return { action: direction, preventDefault: true, axis: 'y' };
  }

  function pickCarouselSlideButtonIndex(candidates, direction, containerRect, viewportWidth) {
    if (!Array.isArray(candidates) || candidates.length === 0) return -1;
    const nextLabelRe =
      /^(next|berikutnya|selanjutnya|next slide|slide berikutnya|go forward|forward|maju|right)$/i;
    const prevLabelRe =
      /^(go back|previous|prev|back|kembali|sebelumnya|previous slide|slide sebelumnya|mundur|left)$/i;
    const outerPostRe =
      /(next post|postingan berikutnya|previous post|postingan sebelumnya|close|tutup)/i;
    const isWideSplit = containerRect.width >= 680;
    const outerRightThreshold = Math.max(containerRect.right - 64, viewportWidth - 140);
    const outerLeftThreshold = Math.min(containerRect.left + 64, 140);
    let bestIdx = -1;
    let bestScore = -Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (c.isOutsidePostCard) continue;
      const cleanLabel = String(c.label || '').trim();
      if (cleanLabel && outerPostRe.test(cleanLabel)) continue;
      const matchesDir =
        direction === 'next'
          ? nextLabelRe.test(cleanLabel) && !prevLabelRe.test(cleanLabel)
          : prevLabelRe.test(cleanLabel) && !nextLabelRe.test(cleanLabel);
      if (!matchesDir && !c.isChevronHint) continue;
      if (!matchesDir && c.isChevronHint) {
        const midX = containerRect.left + containerRect.width * 0.5;
        if (direction === 'next' && c.centerX < midX) continue;
        if (direction === 'prev' && c.centerX > midX) continue;
      }
      if (direction === 'next') {
        const nearViewportRight = c.centerX >= outerRightThreshold;
        if (!c.insideMediaFrame) {
          if (nearViewportRight) continue;
          if (isWideSplit && c.centerX >= containerRect.left + containerRect.width * 0.78) continue;
        } else if (isWideSplit && nearViewportRight) {
          continue;
        }
        const score = (c.insideMediaFrame ? 10000 : 0) + (matchesDir ? 2000 : 0) + c.centerX;
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      } else {
        const nearViewportLeft = c.centerX <= outerLeftThreshold;
        if (!c.insideMediaFrame && nearViewportLeft && isWideSplit) continue;
        if (isWideSplit && c.centerX >= containerRect.left + containerRect.width * 0.72) continue;
        const score = (c.insideMediaFrame ? 10000 : 0) + (matchesDir ? 2000 : 0) - c.centerX;
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
    }
    return bestIdx;
  }

  function findCarouselSlideButtonInPost(postCard, direction, modalDialog) {
    if (!postCard) return null;
    const containerRect = (modalDialog || postCard).getBoundingClientRect();
    const modalNextPostBtn = modalDialog ? findModalNextPostButton(modalDialog) : null;
    const controls = Array.from(postCard.querySelectorAll('button, [role="button"]')).filter((el) => {
      if (el === modalNextPostBtn) return false;
      if (
        el.disabled ||
        el.getAttribute('aria-disabled') === 'true' ||
        el.closest(\`#\${DOCK_ID}\`) ||
        el.closest('form') ||
        el.closest('header') ||
        el.closest('section')
      ) {
        return false;
      }
      if (el.dataset?.rustySquirrelBtn === '1') return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        return false;
      }
      const r = el.getBoundingClientRect();
      if (r.width < 14 || r.height < 14 || r.width > 120 || r.height > 120) return false;
      return r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < window.innerHeight;
    });

    const candidates = [];
    const elements = [];
    for (const el of controls) {
      const svg = el.querySelector('svg');
      const label = String(
        el.getAttribute('aria-label') ||
          el.getAttribute('title') ||
          (svg ? getSvgAccessibleLabel(svg) : '') ||
          ''
      ).trim();
      const cls = String(el.className || '') + ' ' + String(el.querySelector('div, span')?.className || '');
      const isChevronHint =
        direction === 'next'
          ? /coreSpriteRightChevron|RightChevron/i.test(cls)
          : /coreSpriteLeftChevron|LeftChevron/i.test(cls);
      if (!label && !isChevronHint) continue;
      const r = el.getBoundingClientRect();
      candidates.push({
        label,
        centerX: r.left + r.width / 2,
        centerY: r.top + r.height / 2,
        isOutsidePostCard: false,
        insideMediaFrame: isInsideCarouselMediaFrame(el, postCard),
        isChevronHint,
      });
      elements.push(el);
    }

    const bestIdx = pickCarouselSlideButtonIndex(
      candidates,
      direction,
      containerRect,
      window.innerWidth
    );
    return bestIdx >= 0 ? elements[bestIdx] : null;
  }

  function isTargetInsideScrollableNonMedia(targetEl, stopAt) {
    let node = targetEl && targetEl.nodeType === 1 ? targetEl : targetEl?.parentElement || null;
    while (node && node !== stopAt && node !== document.body) {
      const tag = String(node.tagName || '').toUpperCase();
      if (tag === 'FORM' || tag === 'HEADER' || tag === 'SECTION' || tag === 'TEXTAREA' || tag === 'INPUT') {
        return true;
      }
      if (node.id === DOCK_ID || node.dataset?.rustySquirrelBtn === '1') {
        return true;
      }
      try {
        const style = window.getComputedStyle(node);
        const oy = style.overflowY;
        if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 10) {
          const hasLargeMedia = Array.from(node.querySelectorAll('img, video')).some((m) => {
            const mr = m.getBoundingClientRect();
            return mr.width >= 180 && mr.height >= 140;
          });
          if (!hasLargeMedia) return true;
        }
      } catch {
        // Ignore style lookup errors
      }
      node = node.parentElement;
    }
    return false;
  }

  function isPointerOverPostMediaStage(targetEl, postCard, clientX, clientY) {
    if (!targetEl || !postCard || !postCard.contains(targetEl)) return false;
    const el = targetEl.nodeType === 1 ? targetEl : targetEl.parentElement;
    if (!el) return false;
    if (el.closest('header, form, section, nav')) return false;

    const mediaEls = Array.from(postCard.querySelectorAll('img, video')).filter((m) => {
      if (m.closest('header, form, section')) return false;
      const r = m.getBoundingClientRect();
      return r.width >= 160 && r.height >= 140 && r.bottom > 0 && r.top < window.innerHeight;
    });
    if (mediaEls.length === 0) return false;

    let minL = Infinity;
    let minT = Infinity;
    let maxR = -Infinity;
    let maxB = -Infinity;
    for (const m of mediaEls) {
      const r = m.getBoundingClientRect();
      if (r.left < minL) minL = r.left;
      if (r.top < minT) minT = r.top;
      if (r.right > maxR) maxR = r.right;
      if (r.bottom > maxB) maxB = r.bottom;
    }

    if (
      clientX >= minL - 8 &&
      clientX <= maxR + 8 &&
      clientY >= minT - 8 &&
      clientY <= maxB + 8
    ) {
      return true;
    }
    return isInsideCarouselMediaFrame(el, postCard);
  }

  function installCarouselWheelNavigator() {
    if (window.__rustyIgCarouselWheelInstalled) return;
    window.__rustyIgCarouselWheelInstalled = true;

    let lastStepAtMs = 0;
    let lastDirection = null;
    let lastPostCard = null;
    let pendingDeltaX = 0;
    let lastHorizEventAtMs = 0;

    window.addEventListener(
      'wheel',
      (e) => {
        if (activeConfig.wheelSlideNavigation === false) return;
        const path = String(window.location.pathname || '');
        if (/^\\/(stories|reels|direct)\\b/i.test(path)) return;

        const targetEl = e.target && e.target.nodeType === 1 ? e.target : e.target?.parentElement || null;
        if (!targetEl) return;
        if (targetEl.closest(\`#\${DOCK_ID}\`) || targetEl.closest('[data-rusty-squirrel-btn="1"]')) {
          return;
        }

        const modalDialog = targetEl.closest('[role="dialog"]');
        let postCard = targetEl.closest('article');
        if (!postCard && modalDialog) {
          postCard = modalDialog.querySelector('article') || modalDialog;
        }
        if (!postCard && /^\\/p\\/[^/]+/i.test(path)) {
          postCard = targetEl.closest('main');
        }
        if (!postCard) return;

        const insideScrollableOverlay = isTargetInsideScrollableNonMedia(targetEl, postCard);
        const insideMediaStage =
          !insideScrollableOverlay &&
          isPointerOverPostMediaStage(targetEl, postCard, e.clientX, e.clientY);
        if (!insideMediaStage) return;

        const nextBtn = findCarouselSlideButtonInPost(postCard, 'next', modalDialog);
        const prevBtn = findCarouselSlideButtonInPost(postCard, 'prev', modalDialog);

        const nowMs = Date.now();
        if (postCard !== lastPostCard) {
          lastStepAtMs = 0;
          lastDirection = null;
          pendingDeltaX = 0;
          lastHorizEventAtMs = 0;
          lastPostCard = postCard;
        }

        const absX = Math.abs(Number(e.deltaX) || 0);
        const absY = Math.abs(Number(e.deltaY) || 0);
        if (absX > absY) {
          if (
            nowMs - lastHorizEventAtMs > 160 ||
            (pendingDeltaX !== 0 && Math.sign(pendingDeltaX) !== Math.sign(e.deltaX))
          ) {
            pendingDeltaX = 0;
          }
          pendingDeltaX += Number(e.deltaX) || 0;
          lastHorizEventAtMs = nowMs;
        } else {
          pendingDeltaX = 0;
        }

        const decision = decideCarouselWheelNavigation({
          enabled: activeConfig.wheelSlideNavigation !== false,
          deltaY: e.deltaY,
          deltaX: e.deltaX,
          horizontalDeltaSum: pendingDeltaX,
          hasModifier: Boolean(e.ctrlKey || e.metaKey || e.altKey),
          insideMediaStage,
          insideScrollableOverlay,
          hasNextButton: Boolean(nextBtn),
          hasPrevButton: Boolean(prevBtn),
          nowMs,
          lastStepAtMs,
          lastDirection,
          cooldownMs: 240,
          horizontalCooldownMs: 380,
        });

        if (decision.preventDefault) {
          e.preventDefault();
          e.stopPropagation();
        }
        if (decision.action === 'next' && nextBtn) {
          lastStepAtMs = nowMs;
          lastDirection = 'next';
          pendingDeltaX = 0;
          triggerSingleReactClick(nextBtn);
        } else if (decision.action === 'prev' && prevBtn) {
          lastStepAtMs = nowMs;
          lastDirection = 'prev';
          pendingDeltaX = 0;
          triggerSingleReactClick(prevBtn);
        }
      },
      { passive: false, capture: true }
    );
  }

  installCarouselWheelNavigator();

  const observer = new MutationObserver(runInjectors);
  observer.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('popstate', runInjectors);
  setInterval(() => {
    if (window.location.href !== lastUrl) runInjectors();
  }, 800);
  runInjectors();

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'RUSTY_SQUIRREL_FILE_PROGRESS') {
      handleIncomingFileProgress(message);
      return false;
    }
    if (message?.type === 'RUSTY_SQUIRREL_SCAN_PAGE') {
      scanCurrentView(message.options || {})
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err) => sendResponse({ ok: false, error: err.message }));
      return true;
    }
    if (message?.type === 'RUSTY_SQUIRREL_AUTO_SCROLL_COLLECT') {
      autoScrollCollectProfile(message.options?.maxPosts || 0)
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err) => sendResponse({ ok: false, error: err.message }));
      return true;
    }
    if (message?.type === 'RUSTY_SQUIRREL_UNSAVE_MEDIA') {
      unsaveMediaList(message.targets || message.parentIds || [])
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err) => sendResponse({ ok: false, error: err.message }));
      return true;
    }
    if (message?.type === 'RUSTY_SQUIRREL_DIRECT_WRITE_IF_GRANTED') {
      (async () => {
        const handle = await loadSavedDirHandle();
        if (!handle) return { ok: false, needsGesture: true };
        const perm = await handle.queryPermission({ mode: 'readwrite' });
        if (perm !== 'granted') return { ok: false, needsGesture: true };
        return writeItemsToDirectFolder(handle, message.items || [], message.source || 'popup');
      })()
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: err.message }));
      return true;
    }
    if (message?.type === 'RUSTY_SQUIRREL_STOP_SCROLL') {
      stopScrollRequested = true;
      sendResponse({ ok: true });
      return false;
    }
    return false;
  });
})();
`;

  const popupHtml = `<!doctype html>
<html lang="${lang}" class="${settings.defaultDarkMode ? 'dark' : ''}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Rusty Squirrel</title>
    <link rel="stylesheet" href="popup.css" />
  </head>
  <body>
    <header class="topbar">
      <div class="brand-wrap">
        <img src="icons/icon48.png" alt="Rusty Squirrel" class="brand-icon" width="22" height="22" />
        <span class="brand">Rusty Squirrel</span>
      </div>
      <div class="topbar-actions">
        <button id="openScannerBtn" type="button" class="icon-btn" title="${isEn ? 'Open Duplicate Scanner page' : 'Buka halaman Pemindai Duplikat'}" aria-label="${isEn ? 'Duplicate Scanner' : 'Pemindai Duplikat'}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
          <span id="scannerLabel">${isEn ? 'Duplicates' : 'Duplikat'}</span>
        </button>
        <button id="openOptionsBtn" type="button" class="icon-btn" title="${isEn ? 'Open extension settings' : 'Buka halaman pengaturan ekstensi'}" aria-label="${isEn ? 'Extension settings' : 'Pengaturan ekstensi'}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
          <span id="optionsLabel">${isEn ? 'Settings' : 'Pengaturan'}</span>
        </button>
        <button id="themeToggle" type="button" class="icon-btn" aria-label="${isEn ? 'Toggle theme' : 'Ubah tema'}">${isEn ? 'Theme' : 'Tema'}</button>
      </div>
    </header>
    <div id="brandHint" class="brand-hint">${isEn ? 'Stash = single save · Hoard = bulk archive · Forage = sift one by one' : 'Stash = memungut · Hoard = mengumpulkan · Forage = memilah satu per satu'}</div>
    <main class="content">
      <section id="extraPlatformCard" class="extra-card hidden">
        <div class="extra-card-head">
          <strong id="extraPlatformTitle">Facebook Stories &amp; Reels</strong>
          <span id="extraPlatformBadge" class="extra-badge">Opt-in</span>
        </div>
        <p id="extraPlatformDesc" class="extra-card-desc"></p>
        <div class="extra-card-actions">
          <button id="extraPlatformActionBtn" type="button" class="btn-primary compact"></button>
        </div>
      </section>
      <div class="toolbar">
        <button id="scanBtn" type="button" class="btn-primary">${isEn ? 'Scan This Page' : 'Pindai Halaman Ini'}</button>
        <button id="autoScrollBtn" type="button" class="btn-secondary">${isEn ? 'Auto-Scroll Profile' : 'Auto-Scroll Profil'}</button>
      </div>
      <div class="options-bar">
        <label class="opt-field">
          <span id="limitLabelText">${isEn ? 'Hoard limit' : 'Batas Hoard'}</span>
          <input id="limitInput" type="number" min="0" max="500" value="30" title="${isEn ? '0 = hoard all' : '0 = kumpulkan semua'}" />
        </label>
        <label id="skipVideoWrap" class="opt-check" title="${isEn ? 'Skip video-only posts/Reels — mixed photo + video carousels are still downloaded' : 'Lewati postingan video murni/Reels — carousel campuran foto & video tetap diunduh'}">
          <input id="skipVideoToggle" type="checkbox" />
          <span id="skipVideoLabelText">${isEn ? 'Skip video-only' : 'Lewati video murni'}</span>
        </label>
        <label id="unsaveWrap" class="opt-check hidden">
          <input id="unsaveToggle" type="checkbox" checked />
          <span id="unsaveLabelText">${isEn ? 'Auto-unsave after hoard' : 'Unsave setelah dikumpulkan'}</span>
        </label>
      </div>
      <div class="subbar">
        <button id="selectAllBtn" type="button" class="link-btn">${isEn ? 'Select All' : 'Pilih Semua'}</button>
        <button id="stopScrollBtn" type="button" class="link-btn hidden">${isEn ? 'Stop' : 'Hentikan'}</button>
        <button id="downloadSelectedBtn" type="button" class="btn-primary compact" disabled>Hoard (0)</button>
      </div>
      <div id="statusText" class="status">${isEn ? 'Open a post, story, highlight, reel, profile, or Saved Posts (/saved/all-posts/), then click Scan to hoard.' : 'Buka postingan, story, highlight, reels, profil, atau Tersimpan (/saved/all-posts/), lalu pindai untuk mulai mengumpulkan.'}</div>
      <div id="mediaGrid" class="grid"></div>
    </main>
    <script type="module" src="popup.js"></script>
  </body>
</html>
`;

  const popupCss = `:root {
  --bg: #f3f4f8;
  --surface: rgba(255, 255, 255, 0.82);
  --border: rgba(15, 23, 42, 0.1);
  --text: #0f172a;
  --muted: #64748b;
}
html.dark {
  --bg: #07080b;
  --surface: rgba(22, 24, 31, 0.82);
  --border: rgba(255, 255, 255, 0.12);
  --text: #f8fafc;
  --muted: #94a3b8;
}
* { box-sizing: border-box; }
body {
  width: 400px;
  min-height: 480px;
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 13px;
}
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  backdrop-filter: blur(20px);
}
.brand-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.brand-icon {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  display: block;
  flex-shrink: 0;
}
.brand { font-weight: 700; font-size: 14px; white-space: nowrap; }
.topbar-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.brand-hint {
  padding: 6px 14px;
  font-size: 11px;
  line-height: 1.35;
  color: var(--muted);
  border-bottom: 1px solid var(--border);
  background: var(--bg);
}
.content { padding: 12px 16px 14px; }
.toolbar, .subbar { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
.subbar { justify-content: space-between; }
.options-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 10px;
  margin-bottom: 10px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--surface);
  font-size: 12px;
}
.opt-field, .opt-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text);
  white-space: nowrap;
}
.opt-field input {
  width: 56px;
  height: 26px;
  padding: 0 6px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
  text-align: center;
}
.opt-check { cursor: pointer; }
.opt-check input { accent-color: #e1306c; cursor: pointer; }
button {
  border-radius: 999px;
  padding: 8px 13px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.btn-primary {
  background: linear-gradient(135deg, #e1306c, #c13584, #f56040);
  color: #ffffff;
  border: none;
  flex: 1;
}
.btn-primary.compact { flex: 0 0 auto; padding: 6px 14px; }
.btn-secondary, .icon-btn {
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--border);
}
.icon-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 10px;
  font-size: 11px;
  line-height: 1;
}
.icon-btn:hover {
  border-color: rgba(225, 48, 108, 0.55);
}
.link-btn {
  background: transparent;
  border: none;
  color: var(--muted);
  padding: 4px 6px;
}
.link-btn:hover { color: var(--text); }
.hidden, [hidden] { display: none !important; }
button:disabled { opacity: 0.42; cursor: not-allowed; }
.status { color: var(--muted); font-size: 12px; margin-bottom: 12px; line-height: 1.45; }
.grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  max-height: 320px;
  overflow-y: auto;
}
.card {
  border: 1px solid var(--border);
  background: var(--surface);
  border-radius: 14px;
  overflow: hidden;
  padding: 8px;
}
.card img {
  width: 100%;
  height: 120px;
  object-fit: cover;
  border-radius: 10px;
  margin-bottom: 6px;
}
.card-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
  color: var(--muted);
}
.extra-card {
  border: 1px solid rgba(245, 158, 11, 0.45);
  background: rgba(245, 158, 11, 0.1);
  border-radius: 14px;
  padding: 10px 12px;
  margin-bottom: 12px;
}
.extra-card.active {
  border-color: rgba(16, 185, 129, 0.45);
  background: rgba(16, 185, 129, 0.1);
}
.extra-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
  font-size: 12.5px;
}
.extra-badge {
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.2);
  color: #d97706;
}
html.dark .extra-badge { color: #fbbf24; }
.extra-card.active .extra-badge {
  background: rgba(16, 185, 129, 0.2);
  color: #059669;
}
html.dark .extra-card.active .extra-badge { color: #34d399; }
.extra-card-desc {
  margin: 0 0 8px;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--text);
}
.extra-card-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
`;

  const popupJs = `const scanBtn = document.getElementById('scanBtn');
const autoScrollBtn = document.getElementById('autoScrollBtn');
const stopScrollBtn = document.getElementById('stopScrollBtn');
const selectAllBtn = document.getElementById('selectAllBtn');
const downloadBtn = document.getElementById('downloadSelectedBtn');
const openScannerBtn = document.getElementById('openScannerBtn');
const scannerLabel = document.getElementById('scannerLabel');
const openOptionsBtn = document.getElementById('openOptionsBtn');
const optionsLabel = document.getElementById('optionsLabel');
const themeToggle = document.getElementById('themeToggle');
const limitLabelText = document.getElementById('limitLabelText');
const limitInput = document.getElementById('limitInput');
const unsaveWrap = document.getElementById('unsaveWrap');
const unsaveToggle = document.getElementById('unsaveToggle');
const unsaveLabelText = document.getElementById('unsaveLabelText');
const skipVideoWrap = document.getElementById('skipVideoWrap');
const skipVideoToggle = document.getElementById('skipVideoToggle');
const skipVideoLabelText = document.getElementById('skipVideoLabelText');
const statusText = document.getElementById('statusText');
const brandHint = document.getElementById('brandHint');
const mediaGrid = document.getElementById('mediaGrid');
const extraPlatformCard = document.getElementById('extraPlatformCard');
const extraPlatformTitle = document.getElementById('extraPlatformTitle');
const extraPlatformBadge = document.getElementById('extraPlatformBadge');
const extraPlatformDesc = document.getElementById('extraPlatformDesc');
const extraPlatformActionBtn = document.getElementById('extraPlatformActionBtn');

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
let activeExtraPlatform = null; // 'facebook' | 'whatsapp' | 'threads' | 'x' | 'tiktok' | null

const POPUP_I18N = {
  id: {
    brandHint: 'Stash = memungut · Hoard = mengumpulkan · Forage = memilah satu per satu',
    scanner: 'Duplikat',
    scannerTitle: 'Buka halaman Pemindai Duplikat',
    options: 'Pengaturan',
    optionsTitle: 'Buka halaman pengaturan ekstensi',
    theme: 'Tema',
    themeAria: 'Ubah tema',
    scan: 'Pindai Halaman Ini',
    autoScroll: 'Auto-Scroll Profil',
    limitLabel: 'Batas Hoard',
    limitTitle: '0 = kumpulkan semua',
    unsaveLabel: 'Unsave setelah dikumpulkan',
    skipVideoLabel: 'Lewati video murni',
    skipVideoTitle: 'Lewati postingan video murni/Reels — carousel campuran foto & video tetap diunduh',
    allSkippedVideoOnly: 'Semua {skipped} post terpilih adalah video murni — dilewati.',
    skippedVideoSuffix: ' (dilewati {skipped} video murni)',
    selectAll: 'Pilih Semua',
    stop: 'Hentikan',
    downloadCount: 'Hoard ({count})',
    idleStatus: 'Buka postingan, story, highlight, reels, profil, atau Tersimpan (/saved/all-posts/), lalu pindai untuk mulai mengumpulkan.',
    openIgFirst: 'Buka halaman instagram.com terlebih dahulu.',
    scanning: 'Rusty sedang memindai media kualitas asli dari sesi aktif...',
    reloadTab: 'Muat ulang tab Instagram Anda lalu coba pindai lagi.',
    foundItems: 'Ditemukan {count} file dari @{username} — siap dikumpulkan.',
    startAutoScroll: 'Rusty mulai menggulir profil / tab Reels (anti rate-limit)...',
    autoScrollFailed: 'Gagal memindai profil. Pastikan Anda berada di halaman profil Instagram.',
    autoScrollDone: 'Selesai! {count} file siap dipilih untuk dikumpulkan dari @{username}.',
    progressSaved: 'Memindai Tersimpan: {posts}{limit} postingan ({media} file)...',
    progressScroll: 'Menggulir profil otomatis... {links} tautan terkumpul.',
    progressResolve: 'Mengambil URL kualitas asli ({processed}/{total}) — {media} media ditemukan...',
    progressUnsave: 'Meng-unsave otomatis ({processed}/{total}) — {unsaved} berhasil...',
    downloadingVerify: 'Rusty sedang mengumpulkan {count} file & memverifikasi selesai sebelum unsave...',
    downloadingBatch: 'Rusty sedang mengumpulkan {count} file berjeda aman ke folder RustySquirrel...',
    zipPacking: 'Rusty sedang mengemas {count} file ke 1 arsip .zip...',
    directWriting: 'Rusty sedang mengumpulkan {count} file langsung ke folder pilihan...',
    downloadFailed: 'Gagal mengumpulkan: {error}',
    unknownError: 'kesalahan tidak diketahui',
    unsavingPosts: '{count} file berhasil dikumpulkan. Meng-unsave {total} postingan...',
    doneWithUnsave: 'Selesai! Rusty mengumpulkan {count} file & meng-unsave {unsaved}/{total} postingan.',
    unsaveFailed: '{count} file berhasil dikumpulkan, tetapi unsave otomatis gagal. Pastikan tab Instagram masih terbuka.',
    doneSimple: 'Selesai! Rusty berhasil mengumpulkan {count} file ke folder RustySquirrel.',
    doneZip: 'Selesai! Rusty mengemas {count} file ke {zips} arsip .zip.',
    doneDirect: 'Selesai! Rusty mengumpulkan {count} file langsung ke folder "{folder}".',
    extraOffBadge: 'Belum aktif',
    extraOnBadge: 'Aktif',
    fbTitle: 'Facebook Stories & Reels',
    fbNeedEnable: 'Izin Facebook bersifat opsional dan belum diaktifkan. Klik tombol di bawah untuk langsung mengaktifkan dock Rusty · FB Story & FB Reels di tab ini (termasuk web.facebook.com).',
    fbEnableBtn: 'Aktifkan di Facebook',
    fbActiveMedia: '✓ Rusty aktif di halaman Story/Reel ini. Gunakan dock mengambang Rusty · FB Story / FB Reels untuk 1-klik Stash.',
    fbActiveBrowse: '✓ Rusty aktif di Facebook. Buka Story (/stories/...) atau Reel (/reel/...) mana saja agar dock Stash muncul.',
    fbRefreshBtn: 'Segarkan Dock',
    waTitle: 'WhatsApp Web Status',
    waNeedEnable: 'Izin WhatsApp Web bersifat opsional (khusus situs web.whatsapp.com) dan belum diaktifkan. Klik tombol di bawah untuk memberi izin & mengaktifkan dock Rusty · WA Status.',
    waEnableBtn: 'Aktifkan di WhatsApp Web',
    waActive: '✓ Izin WhatsApp Web aktif. Buka Status foto/video agar dock Rusty · WA Status muncul, atau klik tombol di bawah untuk memunculkan dock langsung.',
    waShowDockBtn: 'Tampilkan / Segarkan Dock',
    waDockShown: '✓ Dock Rusty · WA Status aktif di tab ini.',
    waDockNeedReload: 'Izin aktif, tetapi tab WhatsApp belum terhubung — muat ulang tab web.whatsapp.com (F5) lalu coba lagi.',
    thTitle: 'Threads Stash (threads.com / threads.net)',
    thNeedEnable: 'Izin Threads bersifat opsional dan belum aktif. Klik tombol di bawah untuk mengaktifkan tombol Stash pada postingan foto/video Threads.',
    thEnableBtn: 'Aktifkan di Threads',
    thActive: '✓ Rusty aktif di Threads. Klik tombol Stash di bawah postingan foto/video atau buka dock Rusty · Threads.',
    thRefreshBtn: 'Segarkan Tombol & Dock',
    xTitle: 'Twitter / X Stash (x.com / twitter.com)',
    xNeedEnable: 'Izin Twitter/X bersifat opsional dan belum aktif. Klik tombol di bawah untuk mengaktifkan tombol Stash foto asli, video & GIF di X.',
    xEnableBtn: 'Aktifkan di Twitter / X',
    xActive: '✓ Rusty aktif di Twitter/X. Klik tombol Stash di bilah bawah tweet media atau buka dock Rusty · X. (Muat ulang tab bila video belum terindeks).',
    xRefreshBtn: 'Segarkan Tombol & Dock',
    ttTitle: 'TikTok Posts & Stories (tiktok.com)',
    ttNeedEnable: 'Izin TikTok bersifat opsional dan belum aktif. Klik tombol di bawah untuk mengaktifkan tombol Stash video tanpa watermark, slide foto (foto saja) & Story web TikTok.',
    ttEnableBtn: 'Aktifkan di TikTok',
    ttActive: '✓ Rusty aktif di TikTok. Klik tombol Stash pada postingan/Story atau buka dock Rusty · TikTok.',
    ttRefreshBtn: 'Segarkan Tombol & Dock',
    extraEnabling: 'Mengaktifkan izin...',
    extraDenied: 'Izin ditolak browser — fitur tetap nonaktif.',
    extraRefreshed: '✓ Dock disegarkan pada tab aktif.',
  },
  en: {
    brandHint: 'Stash = single save · Hoard = bulk archive · Forage = sift one by one',
    scanner: 'Duplicates',
    scannerTitle: 'Open Duplicate Scanner page',
    options: 'Settings',
    optionsTitle: 'Open extension settings',
    theme: 'Theme',
    themeAria: 'Toggle theme',
    scan: 'Scan This Page',
    autoScroll: 'Auto-Scroll Profile',
    limitLabel: 'Hoard limit',
    limitTitle: '0 = hoard all',
    unsaveLabel: 'Auto-unsave after hoard',
    skipVideoLabel: 'Skip video-only',
    skipVideoTitle: 'Skip video-only posts/Reels — mixed photo + video carousels are still downloaded',
    allSkippedVideoOnly: 'All {skipped} selected posts are video-only — skipped.',
    skippedVideoSuffix: ' ({skipped} video-only skipped)',
    selectAll: 'Select All',
    stop: 'Stop',
    downloadCount: 'Hoard ({count})',
    idleStatus: 'Open a post, story, highlight, reel, profile, or Saved Posts (/saved/all-posts/), then click Scan to hoard.',
    openIgFirst: 'Please open an instagram.com tab first.',
    scanning: 'Rusty is scanning original-quality media using your active session...',
    reloadTab: 'Reload your Instagram tab and try scanning again.',
    foundItems: 'Found {count} files from @{username} — ready to hoard.',
    startAutoScroll: 'Rusty is starting rate-limit-safe profile / Reels auto-scroll...',
    autoScrollFailed: 'Profile scan failed. Make sure you are on an Instagram profile page.',
    autoScrollDone: 'Done! {count} files ready to hoard from @{username}.',
    progressSaved: 'Scanning Saved: {posts}{limit} posts ({media} files)...',
    progressScroll: 'Auto-scrolling profile... {links} links collected.',
    progressResolve: 'Resolving original URLs ({processed}/{total}) — {media} media found...',
    progressUnsave: 'Auto-unsaving ({processed}/{total}) — {unsaved} done...',
    downloadingVerify: 'Rusty is hoarding {count} files & verifying completion before unsave...',
    downloadingBatch: 'Rusty is hoarding {count} files with safe pacing to RustySquirrel...',
    zipPacking: 'Rusty is bundling {count} files into 1 .zip archive...',
    directWriting: 'Rusty is hoarding {count} files directly to your chosen folder...',
    downloadFailed: 'Hoard failed: {error}',
    unknownError: 'unknown error',
    unsavingPosts: '{count} files hoarded. Unsaving {total} posts...',
    doneWithUnsave: 'Done! Rusty hoarded {count} files & unsaved {unsaved}/{total} posts.',
    unsaveFailed: '{count} files hoarded, but auto-unsave failed. Keep the Instagram tab open.',
    doneSimple: 'Done! Rusty hoarded {count} files to your RustySquirrel folder.',
    doneZip: 'Done! Rusty bundled {count} files into {zips} .zip archive(s).',
    doneDirect: 'Done! Rusty hoarded {count} files directly into "{folder}".',
    extraOffBadge: 'Off',
    extraOnBadge: 'Active',
    fbTitle: 'Facebook Stories & Reels',
    fbNeedEnable: 'Facebook support is opt-in and not enabled yet. Click below to enable the Rusty · FB Story & FB Reels dock right on this tab (including web.facebook.com).',
    fbEnableBtn: 'Enable on Facebook',
    fbActiveMedia: '✓ Rusty is active on this Story/Reel. Use the floating Rusty · FB Story / FB Reels dock on the page for 1-click Stash.',
    fbActiveBrowse: '✓ Rusty is active on Facebook. Open any Story (/stories/...) or Reel (/reel/...) to show the floating Stash dock.',
    fbRefreshBtn: 'Refresh Dock',
    waTitle: 'WhatsApp Web Status',
    waNeedEnable: 'WhatsApp Web requires an optional site permission (web.whatsapp.com) and is off by default. Click below to grant it and enable the Rusty · WA Status dock.',
    waEnableBtn: 'Enable on WhatsApp Web',
    waActive: '✓ WhatsApp Web permission is active. Open any photo/video Status to show the dock, or click below to display it immediately.',
    waShowDockBtn: 'Show / Refresh Dock',
    waDockShown: '✓ Rusty · WA Status dock is now visible on this tab.',
    waDockNeedReload: 'Permission is active, but the WhatsApp tab is not connected yet — reload web.whatsapp.com (F5) and try again.',
    thTitle: 'Threads Stash (threads.com / threads.net)',
    thNeedEnable: 'Threads support is opt-in and not enabled yet. Click below to enable inline Stash buttons on Threads photo/video posts.',
    thEnableBtn: 'Enable on Threads',
    thActive: '✓ Rusty is active on Threads. Click the Stash button under any photo/video post or expand the Rusty · Threads dock.',
    thRefreshBtn: 'Refresh Buttons & Dock',
    xTitle: 'Twitter / X Stash (x.com / twitter.com)',
    xNeedEnable: 'Twitter/X support is opt-in and not enabled yet. Click below to enable inline Stash buttons for orig photos, videos & GIFs on X.',
    xEnableBtn: 'Enable on Twitter / X',
    xActive: '✓ Rusty is active on Twitter/X. Click the Stash button on any media tweet or expand the Rusty · X dock. (Reload tab once if a video was loaded earlier).',
    xRefreshBtn: 'Refresh Buttons & Dock',
    ttTitle: 'TikTok Posts & Stories (tiktok.com)',
    ttNeedEnable: 'TikTok support is opt-in and not enabled yet. Click below to enable Stash for no-watermark videos, photo slides (photos only) & web Stories.',
    ttEnableBtn: 'Enable on TikTok',
    ttActive: '✓ Rusty is active on TikTok. Click inline Stash on any post/Story or expand the Rusty · TikTok dock.',
    ttRefreshBtn: 'Refresh Buttons & Dock',
    extraEnabling: 'Requesting permission...',
    extraDenied: 'Permission declined — feature remains off.',
    extraRefreshed: '✓ Dock refreshed on this tab.',
  },
};

let activeLang = '${lang}';
let activeDownloadMode = '${settings.downloadMode || 'browser'}';
let hasCustomStatus = false;
let isOnSavedPage = false;
let configuredDefaultAutoUnsave = true;

function isVideoOnlyPostGroup(items) {
  if (!Array.isArray(items) || items.length === 0) return false;
  return items.every((item) => String(item?.format || '').toLowerCase() === 'video');
}

function isSavedPageUrl(url) {
  if (!url) return false;
  return /instagram\\.com\\/[^/?#]+\\/saved(?:\\/|$)/i.test(String(url));
}

function detectExtraPlatformTab(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ''));
    const host = parsed.hostname.toLowerCase();
    if (host === 'web.whatsapp.com') return { platform: 'whatsapp', onMediaRoute: false };
    if (host === 'facebook.com' || host.endsWith('.facebook.com')) {
      const p = parsed.pathname.toLowerCase();
      const onMediaRoute = /^\\/(?:stories(?:\\.php)?\\b|reel\\/|reels(?:\\/|$)|share\\/r\\/|watch\\/reels)/.test(p);
      return { platform: 'facebook', onMediaRoute };
    }
    if (
      host === 'threads.com' ||
      host.endsWith('.threads.com') ||
      host === 'threads.net' ||
      host.endsWith('.threads.net')
    ) {
      return { platform: 'threads', onMediaRoute: false };
    }
    if (
      host === 'x.com' ||
      host.endsWith('.x.com') ||
      host === 'twitter.com' ||
      host.endsWith('.twitter.com')
    ) {
      return { platform: 'x', onMediaRoute: false };
    }
    if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
      return { platform: 'tiktok', onMediaRoute: false };
    }
  } catch {
    // Ignore non-URL tabs
  }
  return null;
}

function getExtraPlatformOrigins(platform) {
  if (platform === 'facebook') return FB_HOST_ORIGINS;
  if (platform === 'threads') return THREADS_HOST_ORIGINS;
  if (platform === 'x') return X_HOST_ORIGINS;
  if (platform === 'tiktok') return TIKTOK_HOST_ORIGINS;
  return WA_HOST_ORIGINS;
}

async function syncPopupPageContext() {
  let activeTab = null;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTab = tab || null;
    isOnSavedPage = Boolean(tab?.url && isSavedPageUrl(tab.url));
  } catch {
    isOnSavedPage = false;
  }
  if (unsaveWrap) {
    unsaveWrap.classList.toggle('hidden', !isOnSavedPage);
  }
  if (unsaveToggle) {
    unsaveToggle.checked = isOnSavedPage ? configuredDefaultAutoUnsave : false;
  }

  const extra = detectExtraPlatformTab(activeTab?.url);
  activeExtraPlatform = extra?.platform || null;
  if (!extraPlatformCard || !extra) {
    extraPlatformCard?.classList.add('hidden');
    return;
  }

  const origins = getExtraPlatformOrigins(extra.platform);
  let granted = false;
  try {
    granted = Boolean(await chrome.permissions?.contains?.({ origins }));
  } catch {
    granted = false;
  }

  extraPlatformCard.classList.remove('hidden');
  extraPlatformCard.classList.toggle('active', granted);
  if (extraPlatformTitle) {
    extraPlatformTitle.textContent =
      extra.platform === 'facebook'
        ? t('fbTitle')
        : extra.platform === 'threads'
          ? t('thTitle')
          : extra.platform === 'x'
            ? t('xTitle')
            : extra.platform === 'tiktok'
              ? t('ttTitle')
              : t('waTitle');
  }
  if (extraPlatformBadge) {
    extraPlatformBadge.textContent = granted ? t('extraOnBadge') : t('extraOffBadge');
  }
  if (extraPlatformDesc) {
    if (extra.platform === 'facebook') {
      extraPlatformDesc.textContent = !granted
        ? t('fbNeedEnable')
        : extra.onMediaRoute
          ? t('fbActiveMedia')
          : t('fbActiveBrowse');
    } else if (extra.platform === 'threads') {
      extraPlatformDesc.textContent = !granted ? t('thNeedEnable') : t('thActive');
    } else if (extra.platform === 'x') {
      extraPlatformDesc.textContent = !granted ? t('xNeedEnable') : t('xActive');
    } else if (extra.platform === 'tiktok') {
      extraPlatformDesc.textContent = !granted ? t('ttNeedEnable') : t('ttActive');
    } else {
      extraPlatformDesc.textContent = !granted ? t('waNeedEnable') : t('waActive');
    }
  }
  if (extraPlatformActionBtn) {
    extraPlatformActionBtn.disabled = false;
    extraPlatformActionBtn.dataset.mode = granted ? 'refresh' : 'enable';
    extraPlatformActionBtn.textContent = granted
      ? extra.platform === 'whatsapp'
        ? t('waShowDockBtn')
        : extra.platform === 'threads'
          ? t('thRefreshBtn')
          : extra.platform === 'x'
            ? t('xRefreshBtn')
            : extra.platform === 'tiktok'
              ? t('ttRefreshBtn')
              : t('fbRefreshBtn')
      : extra.platform === 'facebook'
        ? t('fbEnableBtn')
        : extra.platform === 'threads'
          ? t('thEnableBtn')
          : extra.platform === 'x'
            ? t('xEnableBtn')
            : extra.platform === 'tiktok'
              ? t('ttEnableBtn')
              : t('waEnableBtn');
  }
}

extraPlatformActionBtn?.addEventListener('click', async () => {
  if (!activeExtraPlatform || extraPlatformActionBtn.disabled) return;
  const platform = activeExtraPlatform;
  const origins = getExtraPlatformOrigins(platform);
  const mode = extraPlatformActionBtn.dataset.mode || 'enable';
  extraPlatformActionBtn.disabled = true;
  try {
    if (mode === 'enable') {
      extraPlatformActionBtn.textContent = t('extraEnabling');
      const granted = await chrome.permissions.request({ origins });
      if (!granted) {
        setStatus(t('extraDenied'));
        await syncPopupPageContext();
        return;
      }
    }
    await chrome.runtime.sendMessage({
      type: 'RUSTY_SQUIRREL_SYNC_EXTRA_PLATFORMS',
      injectExistingTabs: true,
      platform,
    });
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    let pingRes = null;
    if (tab?.id) {
      try {
        pingRes = await chrome.tabs.sendMessage(tab.id, {
          type: 'RUSTY_SQUIRREL_PING_DOCK',
          forceShow: platform === 'whatsapp',
        });
      } catch {
        pingRes = null;
      }
    }
    if (platform === 'whatsapp') {
      setStatus(pingRes?.dockVisible ? t('waDockShown') : t('waDockNeedReload'));
    } else {
      setStatus(t('extraRefreshed'));
    }
  } catch (err) {
    setStatus(err?.message || t('extraDenied'));
  } finally {
    await syncPopupPageContext();
  }
});

function t(key, vars = {}) {
  const dict = POPUP_I18N[activeLang] || POPUP_I18N.id;
  let str = dict[key] || POPUP_I18N.id[key] || key;
  for (const [k, v] of Object.entries(vars)) {
    str = str.replace(new RegExp(\`\\\\{\${k}\\\\}\`, 'g'), String(v));
  }
  return str;
}

function applyPopupLanguage(lang) {
  activeLang = lang === 'en' ? 'en' : 'id';
  document.documentElement.lang = activeLang;
  if (brandHint) brandHint.textContent = t('brandHint');
  if (scannerLabel) scannerLabel.textContent = t('scanner');
  if (openScannerBtn) {
    openScannerBtn.title = t('scannerTitle');
    openScannerBtn.setAttribute('aria-label', t('scanner'));
  }
  if (optionsLabel) optionsLabel.textContent = t('options');
  if (openOptionsBtn) {
    openOptionsBtn.title = t('optionsTitle');
    openOptionsBtn.setAttribute('aria-label', t('options'));
  }
  if (themeToggle) {
    themeToggle.textContent = t('theme');
    themeToggle.setAttribute('aria-label', t('themeAria'));
  }
  if (scanBtn) scanBtn.textContent = t('scan');
  if (autoScrollBtn) autoScrollBtn.textContent = t('autoScroll');
  if (limitLabelText) limitLabelText.textContent = t('limitLabel');
  if (limitInput) limitInput.title = t('limitTitle');
  if (unsaveLabelText) unsaveLabelText.textContent = t('unsaveLabel');
  if (skipVideoLabelText) skipVideoLabelText.textContent = t('skipVideoLabel');
  if (skipVideoWrap) skipVideoWrap.title = t('skipVideoTitle');
  if (selectAllBtn) selectAllBtn.textContent = t('selectAll');
  if (stopScrollBtn) stopScrollBtn.textContent = t('stop');
  if (!hasCustomStatus && statusText) {
    statusText.textContent = t('idleStatus');
  }
  updateDownloadButton();
}

async function hydratePopupDefaults() {
  try {
    const stored = await chrome.storage.local.get('rustySquirrelConfig');
    const cfg = stored?.rustySquirrelConfig;
    if (!cfg) {
      applyPopupLanguage(activeLang);
      await syncPopupPageContext();
      return;
    }
    if (typeof cfg.defaultDarkMode === 'boolean') {
      document.documentElement.classList.toggle('dark', cfg.defaultDarkMode);
    }
    if (limitInput && typeof cfg.defaultSavedLimit === 'number' && cfg.defaultSavedLimit >= 0) {
      limitInput.value = String(cfg.defaultSavedLimit);
    }
    if (typeof cfg.defaultAutoUnsave === 'boolean') {
      configuredDefaultAutoUnsave = cfg.defaultAutoUnsave;
    }
    if (skipVideoToggle && typeof cfg.skipVideoOnlyPosts === 'boolean') {
      skipVideoToggle.checked = cfg.skipVideoOnlyPosts;
    }
    if (cfg.downloadMode === 'direct_folder' || cfg.downloadMode === 'zip_bundle' || cfg.downloadMode === 'browser') {
      activeDownloadMode = cfg.downloadMode;
    }
    applyPopupLanguage(cfg.language || activeLang);
  } catch {
    applyPopupLanguage(activeLang);
  }
  await syncPopupPageContext();
}

hydratePopupDefaults();

chrome.storage?.onChanged?.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes.rustySquirrelConfig?.newValue) return;
  const cfg = changes.rustySquirrelConfig.newValue;
  if (cfg.downloadMode === 'direct_folder' || cfg.downloadMode === 'zip_bundle' || cfg.downloadMode === 'browser') {
    activeDownloadMode = cfg.downloadMode;
  }
  if (skipVideoToggle && typeof cfg.skipVideoOnlyPosts === 'boolean') {
    skipVideoToggle.checked = cfg.skipVideoOnlyPosts;
  }
  if (cfg.language) applyPopupLanguage(cfg.language);
});

openScannerBtn?.addEventListener('click', async () => {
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
});

openOptionsBtn?.addEventListener('click', () => {
  if (chrome.runtime.openOptionsPage) {
    chrome.runtime.openOptionsPage();
  } else {
    chrome.tabs.create({ url: chrome.runtime.getURL('options.html') });
  }
});

let scannedItems = [];
const selectedIds = new Set();

function setStatus(message) {
  hasCustomStatus = true;
  statusText.textContent = message;
}

function getMaxPostsOption() {
  const val = parseInt(limitInput?.value || '0', 10);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function renderGrid() {
  mediaGrid.innerHTML = '';
  for (const item of scannedItems) {
    const card = document.createElement('label');
    card.className = 'card';
    card.innerHTML = \`
      <img src="\${item.thumbnailUrl || item.url}" alt="Preview \${item.shortcode}" />
      <div class="card-meta">
        <span><input type="checkbox" \${selectedIds.has(item.id) ? 'checked' : ''} data-id="\${item.id}" /> \${item.width}x\${item.height}</span>
        <span>\${item.format === 'video' ? 'MP4' : 'JPG'}</span>
      </div>
    \`;
    const checkbox = card.querySelector('input');
    checkbox.addEventListener('change', (e) => {
      if (e.target.checked) selectedIds.add(item.id);
      else selectedIds.delete(item.id);
      updateDownloadButton();
    });
    mediaGrid.appendChild(card);
  }
  updateDownloadButton();
}

function updateDownloadButton() {
  downloadBtn.textContent = t('downloadCount', { count: selectedIds.size });
  downloadBtn.disabled = selectedIds.size === 0;
}

async function getActiveInstagramTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.includes('instagram.com')) {
    setStatus(t('openIgFirst'));
    return null;
  }
  return tab;
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'RUSTY_SQUIRREL_FILE_PROGRESS' && msg.source === 'popup') {
    const total = Math.max(1, Math.floor(msg.totalFiles || 1));
    const idx = Math.min(total, Math.max(1, Math.floor(msg.fileIndex || 1)));
    const done = Math.min(
      total,
      Math.max(
        0,
        Math.floor(
          typeof msg.processedCount === 'number'
            ? msg.processedCount
            : msg.phase === 'complete' || msg.phase === 'error'
              ? idx
              : idx - 1
        )
      )
    );
    if (msg.phase === 'zip_pack') {
      setStatus(activeLang === 'en' ? \`Packing .zip (\${total} files)...\` : \`Mengemas .zip (\${total} file)...\`);
    } else {
      setStatus(
        activeLang === 'en'
          ? \`Hoarding \${done}/\${total} files (file #\${idx})...\`
          : \`Mengumpulkan \${done}/\${total} file (berkas #\${idx})...\`
      );
    }
    return;
  }
  if (msg?.type !== 'RUSTY_SQUIRREL_SCAN_PROGRESS') return;
  if (msg.phase === 'saved') {
    const targetLabel = msg.limit ? \`/\${msg.limit}\` : '';
    setStatus(t('progressSaved', { posts: msg.postsFound, limit: targetLabel, media: msg.mediaFound }));
  } else if (msg.phase === 'scroll') {
    setStatus(t('progressScroll', { links: msg.collectedLinks }));
  } else if (msg.phase === 'resolve') {
    setStatus(t('progressResolve', { processed: msg.processed, total: msg.total, media: msg.mediaFound }));
  } else if (msg.phase === 'unsave') {
    setStatus(t('progressUnsave', { processed: msg.processed, total: msg.total, unsaved: msg.unsavedCount }));
  }
});

scanBtn.addEventListener('click', async () => {
  const tab = await getActiveInstagramTab();
  if (!tab) return;
  const maxPosts = getMaxPostsOption();
  stopScrollBtn.classList.remove('hidden');
  setStatus(t('scanning'));
  chrome.tabs.sendMessage(
    tab.id,
    { type: 'RUSTY_SQUIRREL_SCAN_PAGE', options: { maxPosts } },
    (res) => {
      stopScrollBtn.classList.add('hidden');
      if (!res?.ok) {
        setStatus(t('reloadTab'));
        return;
      }
      scannedItems = res.data.items || [];
      selectedIds.clear();
      scannedItems.forEach((item) => selectedIds.add(item.id));
      setStatus(t('foundItems', { count: scannedItems.length, username: res.data.username }));
      renderGrid();
    }
  );
});

autoScrollBtn.addEventListener('click', async () => {
  const tab = await getActiveInstagramTab();
  if (!tab) return;
  const maxPosts = getMaxPostsOption();
  stopScrollBtn.classList.remove('hidden');
  setStatus(t('startAutoScroll'));
  chrome.tabs.sendMessage(
    tab.id,
    { type: 'RUSTY_SQUIRREL_AUTO_SCROLL_COLLECT', options: { maxPosts } },
    (res) => {
      stopScrollBtn.classList.add('hidden');
      if (!res?.ok) {
        setStatus(t('autoScrollFailed'));
        return;
      }
      scannedItems = res.data.items || [];
      selectedIds.clear();
      scannedItems.forEach((item) => selectedIds.add(item.id));
      setStatus(t('autoScrollDone', { count: scannedItems.length, username: res.data.username }));
      renderGrid();
    }
  );
});

stopScrollBtn.addEventListener('click', async () => {
  const tab = await getActiveInstagramTab();
  if (tab) chrome.tabs.sendMessage(tab.id, { type: 'RUSTY_SQUIRREL_STOP_SCROLL' });
  stopScrollBtn.classList.add('hidden');
});

selectAllBtn.addEventListener('click', () => {
  scannedItems.forEach((item) => selectedIds.add(item.id));
  renderGrid();
});

downloadBtn.addEventListener('click', async () => {
  const rawChosen = scannedItems.filter((item) => selectedIds.has(item.id));
  const shouldUnsave = isOnSavedPage && Boolean(unsaveToggle?.checked);
  const skipVideoOnly = Boolean(skipVideoToggle?.checked);
  downloadBtn.disabled = true;

  // Map every scanned parent post's full slide list so mixed photo+video carousels
  // are accurately preserved even if individual slides were toggled in the grid.
  const fullSlidesByParent = new Map();
  for (const item of scannedItems) {
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    if (!pid) continue;
    if (!fullSlidesByParent.has(pid)) fullSlidesByParent.set(pid, []);
    fullSlidesByParent.get(pid).push(item);
  }

  // Build rich parent-post metadata so Layer 3 native fallback also has shortcode & fullMediaId
  const allParentMetaMap = new Map();
  for (const item of rawChosen) {
    const pid = String(item.parentMediaId || item.pk || item.shortcode || item.id || '').trim();
    if (!pid) continue;
    if (!allParentMetaMap.has(pid)) {
      allParentMetaMap.set(pid, {
        parentMediaId: pid,
        fullMediaId: String(item.fullMediaId || pid),
        shortcode: String(item.shortcode || ''),
        items: [],
      });
    }
    allParentMetaMap.get(pid).items.push(item);
  }

  const parentMetaMap = new Map();
  const chosen = [];
  let skippedVideoPosts = 0;

  for (const [pid, grp] of allParentMetaMap.entries()) {
    const postSlides = fullSlidesByParent.get(pid) || grp.items;
    if (skipVideoOnly && isVideoOnlyPostGroup(postSlides)) {
      skippedVideoPosts++;
      continue;
    }
    parentMetaMap.set(pid, grp);
    chosen.push(...grp.items);
  }

  const skippedSuffix =
    skippedVideoPosts > 0 ? t('skippedVideoSuffix', { skipped: skippedVideoPosts }) : '';

  if (chosen.length === 0) {
    if (skippedVideoPosts > 0) {
      setStatus(t('allSkippedVideoOnly', { skipped: skippedVideoPosts }));
    }
    updateDownloadButton();
    return;
  }

  async function runUnsaveForParents(tab, parentIds) {
    if (!tab || !parentIds || parentIds.length === 0) return 0;
    let unsavedCount = 0;
    for (const pid of parentIds) {
      const grp = parentMetaMap.get(String(pid));
      if (!grp) continue;
      const unsaveRes = await new Promise((resolve) => {
        chrome.tabs.sendMessage(
          tab.id,
          {
            type: 'RUSTY_SQUIRREL_UNSAVE_MEDIA',
            targets: [
              {
                parentMediaId: grp.parentMediaId,
                fullMediaId: grp.fullMediaId,
                shortcode: grp.shortcode,
              },
            ],
          },
          (resp) => {
            if (chrome.runtime.lastError) resolve({ ok: false });
            else resolve(resp);
          }
        );
      });
      if (unsaveRes?.ok) {
        const addedUnsaved = unsaveRes.data?.unsavedCount || 0;
        unsavedCount += addedUnsaved;
        if (addedUnsaved > 0) {
          chrome.runtime.sendMessage({
            type: 'RUSTY_SQUIRREL_RECORD_UNSAVE',
            parentMediaId: grp.parentMediaId,
            shortcode: grp.shortcode,
          });
        }
        if (unsaveRes.data?.rateLimited) break;
      }
    }
    return unsavedCount;
  }

  // Optional Mode 2 (direct_folder): prefer Settings-configured extension folder, else active Instagram tab handle
  if (activeDownloadMode === 'direct_folder') {
    const tab = await getActiveInstagramTab();
    setStatus(t('directWriting', { count: chosen.length }));
    let directRes = await new Promise((resolve) => {
      chrome.runtime.sendMessage(
        {
          type: 'RUSTY_SQUIRREL_WRITE_EXT_DIRECT_BATCH',
          items: chosen,
          options: { source: 'popup' },
        },
        (resp) => {
          if (chrome.runtime.lastError) resolve({ ok: false, needsPermission: true });
          else resolve(resp);
        }
      );
    });
    if ((!directRes?.ok || directRes?.needsPermission) && tab) {
      directRes = await new Promise((resolve) => {
        chrome.tabs.sendMessage(
          tab.id,
          {
            type: 'RUSTY_SQUIRREL_DIRECT_WRITE_IF_GRANTED',
            items: chosen,
            source: 'popup',
          },
          (resp) => {
            if (chrome.runtime.lastError) resolve({ ok: false, needsGesture: true });
            else resolve(resp);
          }
        );
      });
    }
    if (directRes?.ok && !directRes.needsGesture && !directRes.needsPermission) {
      const downloadedCount = directRes.succeededCount ?? 0;
      if (shouldUnsave && tab && (directRes.completedParentIds || []).length > 0) {
        setStatus(t('unsavingPosts', { count: downloadedCount, total: directRes.completedParentIds.length }));
        const unsavedCount = await runUnsaveForParents(tab, directRes.completedParentIds);
        setStatus(
          t('doneWithUnsave', {
            count: downloadedCount,
            unsaved: unsavedCount,
            total: directRes.completedParentIds.length,
          }) + skippedSuffix
        );
      } else {
        setStatus(
          t('doneDirect', {
            count: downloadedCount,
            folder: directRes.folderName || 'RustySquirrel',
          }) + skippedSuffix
        );
      }
      updateDownloadButton();
      return;
    }
  }

  // Optional Mode 3 (zip_bundle): combine multi-file selections into 1 .zip archive so Save As opens at most once
  if (activeDownloadMode === 'zip_bundle' && (chosen.length > 1 || shouldUnsave)) {
    const tab = shouldUnsave ? await getActiveInstagramTab() : null;
    setStatus(t('zipPacking', { count: chosen.length }));
    const zipRes = await new Promise((resolve) => {
      chrome.runtime.sendMessage(
        {
          type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
          items: chosen,
          options: {
            verifyCompletion: shouldUnsave,
            source: 'popup',
            downloadMode: 'zip_bundle',
            forceZip: true,
          },
        },
        (resp) => {
          if (chrome.runtime.lastError) resolve({ ok: false, error: chrome.runtime.lastError.message });
          else resolve(resp);
        }
      );
    });
    if (!zipRes?.ok) {
      setStatus(t('downloadFailed', { error: zipRes?.error || t('unknownError') }));
      updateDownloadButton();
      return;
    }
    const downloadedCount = zipRes.succeededCount ?? 0;
    if (shouldUnsave && tab && (zipRes.completedParentIds || []).length > 0) {
      setStatus(t('unsavingPosts', { count: downloadedCount, total: zipRes.completedParentIds.length }));
      const unsavedCount = await runUnsaveForParents(tab, zipRes.completedParentIds);
      setStatus(
        t('doneWithUnsave', {
          count: downloadedCount,
          unsaved: unsavedCount,
          total: zipRes.completedParentIds.length,
        }) + skippedSuffix
      );
    } else {
      setStatus(t('doneZip', { count: downloadedCount, zips: zipRes.zipCount || 1 }) + skippedSuffix);
    }
    updateDownloadButton();
    return;
  }

  setStatus(
    shouldUnsave
      ? t('downloadingVerify', { count: chosen.length })
      : t('downloadingBatch', { count: chosen.length })
  );

  if (shouldUnsave && parentMetaMap.size > 0) {
    const tab = await getActiveInstagramTab();
    const groups = Array.from(parentMetaMap.values());
    let downloadedCount = 0;
    let unsavedCount = 0;
    let eligibleCount = 0;

    for (let i = 0; i < groups.length; i++) {
      const grp = groups[i];
      const dlRes = await new Promise((resolve) => {
        chrome.runtime.sendMessage(
          {
            type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
            items: grp.items,
            options: { verifyCompletion: true, source: 'popup', downloadMode: 'browser' },
          },
          (resp) => {
            if (chrome.runtime.lastError) resolve({ ok: false, error: chrome.runtime.lastError.message });
            else resolve(resp);
          }
        );
      });

      if (dlRes?.ok) {
        downloadedCount += dlRes.succeededCount ?? 0;
        if ((dlRes.completedParentIds || []).includes(grp.parentMediaId) && tab) {
          eligibleCount++;
          setStatus(t('unsavingPosts', { count: downloadedCount, total: groups.length }));
          const addedUnsaved = await runUnsaveForParents(tab, [grp.parentMediaId]);
          unsavedCount += addedUnsaved;
        }
      }
    }

    setStatus(
      t('doneWithUnsave', {
        count: downloadedCount,
        unsaved: unsavedCount,
        total: eligibleCount || groups.length,
      }) + skippedSuffix
    );
    updateDownloadButton();
    return;
  }

  chrome.runtime.sendMessage(
    {
      type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
      items: chosen,
      options: { verifyCompletion: false, source: 'popup', downloadMode: 'browser' },
    },
    (res) => {
      if (!res?.ok) {
        setStatus(t('downloadFailed', { error: res?.error || t('unknownError') }));
        updateDownloadButton();
        return;
      }

      const downloadedCount = res.succeededCount ?? (res.results || []).length;
      setStatus(t('doneSimple', { count: downloadedCount }) + skippedSuffix);
      updateDownloadButton();
    }
  );
});

themeToggle.addEventListener('click', async () => {
  const isDark = document.documentElement.classList.toggle('dark');
  try {
    const stored = await chrome.storage.local.get('rustySquirrelConfig');
    const prev = stored?.rustySquirrelConfig || {};
    await chrome.storage.local.set({
      rustySquirrelConfig: { ...prev, defaultDarkMode: isDark },
    });
  } catch {
    // Ignore storage failures
  }
});
`;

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

  const scannerPage = generateDuplicateScannerPage({
    lang,
    defaultDarkMode: settings.defaultDarkMode,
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

  const readmeMd = isEn
    ? `# Rusty Squirrel v${extensionVersion} — Stash & Hoard Instagram Media Locally for Chrome & Brave

## Stash, Hoard & Forage
- **Stash** (single save): Save 1 post, 1 reel, or 1 active Story/Highlight slide in highest native quality.
- **Hoard** (bulk archive): Collect many posts at once from Profiles, Saved Posts, or all Story/Highlight slides (default limit: **30** posts, \`0\` = all).
- **Forage** (sift one by one on Saved & Profile): Click **Forage** on either the \`Rusty · Saved\` or \`Rusty · Profile\` dock, then press **Y** (Stash + Next post — plus Auto-unsave on Saved), **H** (Next carousel slide), **N** (Skip -> Next post), or **Esc** to exit.
- **Clean Folders**: Files always land neatly in \`Downloads/RustySquirrel/<username>/Posts|Reels|Stories|Highlights/\`. Items hoarded from Saved automatically route into their true Instagram category (\`Posts\` or \`Reels\`) — no redundant \`saved\` folder.

## Optional Extra Platforms (Stash Only)
Enable any site opt-in anytime in extension **Settings -> Optional Extra Platforms** (uses MV3 \`optional_host_permissions\`, so Instagram-only users are never prompted at install):
- **WhatsApp Web Status** (\`web.whatsapp.com\`): Opens a draggable \`Rusty · WA Status\` dock when viewing photo or video Statuses and saves to \`Downloads/RustySquirrel/WhatsApp/<Contact>/Status/\`.
- **Facebook Stories & Reels** (\`facebook.com\`): Opens a draggable \`Rusty · FB Story\` or \`Rusty · FB Reels\` dock to Stash original photos and progressive MP4 videos to \`Downloads/RustySquirrel/Facebook/<Author>/Stories|Reels/\`.
- **Threads** (\`threads.com\` / \`threads.net\`): Adds inline **Stash** buttons on photo, video & carousel posts and saves to \`Downloads/RustySquirrel/Threads/<Author>/Posts/\`.
- **Twitter / X** (\`x.com\` / \`twitter.com\`): Adds inline **Stash** buttons on media tweets (orig photos, highest-bitrate MP4 videos & GIFs with quote-tweet isolation) and saves to \`Downloads/RustySquirrel/X/<Author>/Posts/\`.
- **TikTok** (\`tiktok.com\`): Adds inline **Stash** buttons & a draggable \`Rusty · TikTok\` dock for no-watermark videos, photo slides (photos only, no audio), and web Stories saving to \`Downloads/RustySquirrel/TikTok/<Author>/Posts|Stories/\`.

## Verified Features
- **Compact Unified 4-Mode Floating Docks**: Single-row Liquid-Glass header (\`Rusty · Saved\`, \`Rusty · Profile\`, \`Rusty · Story\`, \`Rusty · Reels\`) with embedded Rusty logo, **top-center** default placement on Saved pages, collapsible **Advanced Options** drawer (Limit, Auto-unsave, Keep collections, Skip videos, Direct Folder picker), live per-file progress bars (MB & %), and one-click **Collapse to Acorn icon** across every mode.
- **Smart Operational Defaults & Collection Guard**: Bulk **Hoard** defaults to **30** posts, **Auto-unsave** is enabled by default on \`/saved/\` after verified completion, and enabling **Keep collections** downloads items inside an Instagram Collection while safely cancelling the 2-click unsave modal so they stay saved.
- **Optional Download Modes to Bypass Save As Dialogs**: Keeps standard Chrome/Brave downloads as default, with two optional modes in **Settings**:
  - **Direct Folder Write**: Uses the File System Access API to write files directly into a user-chosen folder with zero browser Save As popups.
  - **Single .zip Bundle**: Combines multi-slide or Hoard batches into 1 \`.zip\` archive (auto-splitting around 40 MB if very large) so Save As prompts only once per batch.
- **Bilingual English & Indonesian UI**: Switch between English and Bahasa Indonesia anytime inside the extension **Settings** page — updates Popup, Settings, and all floating docks immediately.
- **Sequential Stash Queue & Persistent ✓ Stashed Badges**: Clicking **Stash** on multiple posts adds them to a rate-limit-safe FIFO queue (with a live mini queue bar & cancel button), waits for verified completion, and marks each post permanently as **✓ Stashed** across scrolling and reloads.
- **Public & Private Shortcode Decoding**: Automatically slices the first 11 characters of 38–39-char private shortcodes to decode \`media_id\` and call same-origin \`/api/v1/media/<media_id>/info/\` using your active session.
- **Verified Local Duplicate Scanner (Dedicated Full-Tab Page)**: Open from the Popup (**Duplicates**) or Settings (**Open Duplicate Scanner**) to scan your \`RustySquirrel\` folder 100% locally in a dedicated full-tab workspace with persistent incremental IndexedDB caching, SHA-256 + direct byte-for-byte exact verification, visual dHash/aHash + 32×32 RGB pixel correlation (including 3-frame video check) for different-resolution duplicates, persistent false-positive flagging ("Not a duplicate" / per-file split / reversible "Not Duplicates" tab), space-savings sort, and full-size Lightbox comparison.
- **100% Local & Private**: Zero external servers, zero telemetry, and Instagram-only default \`host_permissions\`.

## How to Install in Google Chrome / Brave
1. Extract this ZIP archive to a permanent folder on your computer.
2. Open \`chrome://extensions\` (Chrome) or \`brave://extensions\` (Brave).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked**, then select the \`rusty-squirrel-extension\` folder.

## Background Downloads & Large Batch Tips
- **Switching tabs**: Downloads continue running in the background across all modes (Standard, Direct Folder, and \`.zip\`), as long as the Instagram tab stays open and is not put to sleep by Chrome/Brave **Memory Saver**.
- **Large batches with Auto-Unsave**: Keep Instagram in a separate window or add \`instagram.com\` to your browser's **Memory Saver** always-active list.
- **Direct Folder Write on Brave**: Brave disables \`showDirectoryPicker\` by default — open \`brave://flags/#file-system-access-api\`, set it to **Enabled**, and relaunch Brave (or use **Single .zip Bundle** mode with zero flags).

## Optional: Recompile Rust Core to WebAssembly
\`\`\`bash
cd rusty-squirrel-extension/rust-core
chmod +x build-wasm.sh
./build-wasm.sh
\`\`\`
`
    : `# Rusty Squirrel v${extensionVersion} — Ekstensi Chrome & Brave untuk Stash & Hoard Media Instagram Lokal

## Kamus si Rusty: Stash, Hoard & Forage
- **Stash** (*memungut* — satuan): Mengunduh cepat 1 post, 1 reel, atau 1 slide Story/Highlight dalam kualitas asli tertinggi.
- **Hoard** (*mengumpulkan / mengoleksi* — massal): Mengunduh banyak konten sekaligus dari Profil, Saved, atau seluruh slide Story/Highlight (batas default **30** post, \`0\` = semua).
- **Forage** (*memilah* — satu per satu di Saved & Profil): Klik **Forage** di dock \`Rusty · Saved\` atau \`Rusty · Profile\`, lalu tekan **Y** (Stash + Next post — plus Unsave otomatis di Saved), **H** (Slide carousel berikutnya), **N** (Lewati -> Next post), atau **Esc** untuk keluar.
- **Struktur Folder Rapi**: Seluruh file tersimpan di \`Downloads/RustySquirrel/<username>/Posts|Reels|Stories|Highlights/\`. Konten dari Saved otomatis masuk ke kategori Instagram aslinya (\`Posts\` atau \`Reels\`) tanpa folder \`saved\` terpisah.

## Platform Tambahan Opsional (Khusus Stash)
Aktifkan kapan saja di halaman **Pengaturan ekstensi -> Platform Tambahan Opsional** (menggunakan \`optional_host_permissions\` MV3, jadi pengguna khusus Instagram tidak diminta izin tambahan saat memasang):
- **WhatsApp Web Status** (\`web.whatsapp.com\`): Memunculkan dock \`Rusty · WA Status\` saat membuka Status foto/video lalu menyimpannya ke \`Downloads/RustySquirrel/WhatsApp/<Kontak>/Status/\`.
- **Facebook Stories & Reels** (\`facebook.com\`): Memunculkan dock \`Rusty · FB Story\` atau \`Rusty · FB Reels\` untuk Stash foto asli & video MP4 ke \`Downloads/RustySquirrel/Facebook/<Akun>/Stories|Reels/\`.
- **Threads** (\`threads.com\` / \`threads.net\`): Menambahkan tombol **Stash** pada postingan foto, video & carousel lalu menyimpannya ke \`Downloads/RustySquirrel/Threads/<Akun>/Posts/\`.
- **Twitter / X** (\`x.com\` / \`twitter.com\`): Menambahkan tombol **Stash** pada tweet foto asli (orig), video MP4 & GIF (terpisah dari quote tweet) ke \`Downloads/RustySquirrel/X/<Akun>/Posts/\`.
- **TikTok** (\`tiktok.com\`): Menambahkan tombol **Stash** & dock \`Rusty · TikTok\` untuk video tanpa watermark, slide foto (foto saja tanpa audio), dan Story web ke \`Downloads/RustySquirrel/TikTok/<Akun>/Posts|Stories/\`.

## Fitur Terverifikasi
- **Dock 4 Mode Ringkas & Seragam**: Satu baris Liquid Glass (\`Rusty · Saved\`, \`Rusty · Profile\`, \`Rusty · Story\`, \`Rusty · Reels\`) dengan logo Rusty tertanam, posisi bawaan **tengah atas** pada halaman Saved, laci **Opsi Lanjutan** tersembunyi (Batas, Auto-unsave, Pertahankan koleksi, Lewati video, Pilih Folder), bilah progres per file langsung (MB & %), serta tombol **kecilkan jadi ikon buah ek** di semua mode.
- **Default Cerdas & Pelindung Collection**: Batas default **Hoard** diatur ke **30** post, **Unsave otomatis** aktif secara bawaan di \`/saved/\` setelah seluruh slide selesai terunduh, dan opsi **Pertahankan koleksi** tetap mengunduh item di dalam Collection tanpa meng-unsave (membatalkan dialog konfirmasi 2 klik).
- **Mode Unduhan Opsional untuk Melewati Dialog Save As**: Mempertahankan unduhan standar Chrome/Brave sebagai bawaan, ditambah dua mode opsional di halaman **Pengaturan**:
  - **Tulis Langsung ke Folder**: Memakai File System Access API untuk menulis file langsung ke folder pilihan Anda tanpa dialog Save As sama sekali.
  - **Bundel 1 File .zip**: Menggabungkan banyak slide atau batch Hoard ke 1 arsip \`.zip\` (otomatis terpecah per ~40 MB jika sangat besar) agar dialog Save As hanya muncul sekali per batch.
- **Dukungan Dwibahasa (Bahasa Indonesia & English)**: Ubah bahasa kapan saja di halaman **Pengaturan** ekstensi — langsung memperbarui Popup, Pengaturan, dan seluruh dock mengambang.
- **Antrean Stash Berurutan & Penanda ✓ Stashed Persisten**: Klik **Stash** di beberapa postingan berurutan untuk masuk antrean FIFO anti rate-limit lengkap dengan bilah antrean mini & penanda **✓ Stashed** yang tetap utuh lintas scroll dan reload.
- **Shortcode Privat 38–39 Karakter**: Otomatis memotong 11 karakter awal untuk dekode Base64 -> \`media_id\` lalu memanggil endpoint same-origin \`/api/v1/media/<media_id>/info/\` menggunakan sesi login aktif Anda.
- **Pemindai & Penghapus Duplikat Terverifikasi (Halaman Tab Khusus)**: Buka dari Popup (**Duplikat**) atau Pengaturan (**Buka Pemindai Duplikat**) untuk memindai folder \`RustySquirrel\` secara 100% lokal di ruang kerja tab penuh dengan indeks cache IndexedDB inkremental, SHA-256 + byte-per-byte untuk duplikat identik, visual dHash/aHash + piksel RGB 32×32 (termasuk 3 frame video) untuk duplikat beda resolusi, penandaan deteksi keliru ("Bukan duplikat" / pisah 1 foto / tab "Ditandai Keliru" yang bisa dipulihkan), urutkan hemat ruang, dan perbandingan Lightbox layar penuh.
- **100% Lokal & Privat**: Nol server luar, nol pelacakan, tanpa kredensial keluar dari browser.

## Cara Memasang di Google Chrome / Brave
1. Ekstrak arsip ZIP ini ke folder permanen di komputer Anda.
2. Buka \`chrome://extensions\` (Chrome) atau \`brave://extensions\` (Brave).
3. Aktifkan **Developer mode** di pojok kanan atas.
4. Klik **Load unpacked**, lalu pilih folder \`rusty-squirrel-extension\`.

## Tips Unduh di Latar Belakang & Batch Besar
- **Berpindah tab**: Proses unduh tetap berjalan di latar belakang pada semua mode (Standar, Tulis Langsung ke Folder, maupun \`.zip\`), selama tab Instagram tidak ditutup atau ditidurkan oleh fitur **Memory Saver** Chrome/Brave.
- **Batch besar dengan Unsave otomatis**: Letakkan Instagram di jendela terpisah atau kecualikan \`instagram.com\` dari **Memory Saver**.
- **Tulis Langsung ke Folder di Brave**: Brave menonaktifkan \`showDirectoryPicker\` secara bawaan — buka \`brave://flags/#file-system-access-api\`, ubah ke **Enabled**, lalu **Relaunch** (atau pilih mode **Bundel 1 File .zip** tanpa ubah flag).

## Opsional: Kompilasi Inti Rust ke WebAssembly
\`\`\`bash
cd rusty-squirrel-extension/rust-core
chmod +x build-wasm.sh
./build-wasm.sh
\`\`\`
`;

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
      content: cargoToml,
    },
    {
      path: 'rust-core/src/shortcode.rs',
      language: 'rust',
      category: 'rust',
      description: isEn
        ? 'Base64 -> u128 media_id decoder for public (11-char) & private (38–39-char) shortcodes'
        : 'Dekoder Base64 -> u128 media_id untuk shortcode publik (11) & privat (38–39 karakter)',
      content: rustShortcodeRs,
    },
    {
      path: 'rust-core/src/lib.rs',
      language: 'rust',
      category: 'rust',
      description: isEn
        ? 'wasm-bindgen entrypoints for shortcode decoding & HD bulk download planning'
        : 'Antarmuka wasm-bindgen untuk dekode shortcode & perencanaan unduh massal HD',
      content: rustLibRs,
    },
    {
      path: 'rust-core/src/media_ranker.rs',
      language: 'rust',
      category: 'rust',
      description: isEn
        ? 'Ranks HD media candidates by pixel area, bitrate, and byte size'
        : 'Pemilih kandidat resolusi HD tertinggi berdasarkan piksel, bitrate, dan ukuran file',
      content: rustMediaRankerRs,
    },
    {
      path: 'rust-core/src/path_builder.rs',
      language: 'rust',
      category: 'rust',
      description: isEn
        ? 'Safe path sanitization (anti path-traversal) & automatic subfolder path builder'
        : 'Sanitasi nama folder aman (anti path-traversal) & penyusun jalur simpan otomatis',
      content: rustPathBuilderRs,
    },
    {
      path: 'rust-core/build-wasm.sh',
      language: 'bash',
      category: 'rust',
      description: isEn
        ? 'wasm-pack compilation script to build the WebAssembly module'
        : 'Skrip kompilasi wasm-pack untuk membangun modul WebAssembly',
      content: buildWasmSh,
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
      content: popupHtml,
    },
    {
      path: 'popup.css',
      language: 'css',
      category: 'extension',
      description: isEn
        ? 'Lightweight dark & light Liquid Glass stylesheet for the Chrome & Brave popup'
        : 'Gaya Liquid Glass gelap & terang ringan untuk popup Chrome & Brave',
      content: popupCss,
    },
    {
      path: 'popup.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Bilingual popup controller for Settings navigation, selective preview, progress & bulk download'
        : 'Pengendali popup dwibahasa untuk tautan Pengaturan, pratinjau selektif, progres & unduh massal HD',
      content: popupJs,
    },
    {
      path: 'options.html',
      language: 'html',
      category: 'extension',
      description: isEn
        ? 'Extension Settings page for ID/EN language, auto-save folders, naming template & Saved defaults'
        : 'Halaman pengaturan ekstensi untuk bahasa ID/EN, folder simpan, format nama file & default Tersimpan',
      content: optionsHtml,
    },
    {
      path: 'options.css',
      language: 'css',
      category: 'extension',
      description: isEn
        ? 'Dark & light Liquid Glass stylesheet for the extension Settings page'
        : 'Gaya Liquid Glass gelap & terang untuk halaman pengaturan ekstensi',
      content: optionsCss,
    },
    {
      path: 'options.js',
      language: 'javascript',
      category: 'extension',
      description: isEn
        ? 'Live ID/EN language switcher, folder validation, path preview & chrome.storage.local persistence'
        : 'Pengalih bahasa ID/EN langsung, validasi folder, pratinjau jalur & penyimpanan chrome.storage.local',
      content: optionsJs,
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
