import { generateExtensionPngIcon } from './pngGenerator';
import type { FolderSettings } from './rustEngine';
import type { ZipFileEntry } from './zipBuilder';

export interface ExtensionSourceFile {
  path: string;
  language: 'json' | 'rust' | 'javascript' | 'html' | 'css' | 'toml' | 'bash' | 'markdown' | 'svg';
  category: 'extension' | 'rust' | 'docs';
  description: string;
  content: string;
}

export function generateExtensionFiles(settings: FolderSettings): ExtensionSourceFile[] {
  const defaultConfigJson = JSON.stringify(
    {
      baseFolder: settings.baseFolder.trim() || 'Rusty Squirrel',
      groupByUsername: settings.groupByUsername,
      groupByCategory: settings.groupByCategory,
      groupHighlightSubfolder: settings.groupHighlightSubfolder,
      filenameTemplate: settings.filenameTemplate,
      conflictAction: settings.conflictAction,
      alwaysSelectHighestHd: settings.alwaysSelectHighestHd,
      defaultDarkMode: settings.defaultDarkMode,
      defaultSavedLimit: 20,
      defaultAutoUnsave: false,
    },
    null,
    2
  );

  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: 'Rusty Squirrel — Pengunduh Media Instagram Lokal',
      version: '1.4.2',
      description:
        'Unduh foto, carousel, video Reels HD (non-blob), Story, Highlight, dan Postingan Tersimpan (/saved/all-posts/) dengan halaman pengaturan lokal, batas jumlah & unsave otomatis. Inti Rust/WASM, tanpa server luar.',
      permissions: ['downloads', 'storage', 'activeTab'],
      host_permissions: [
        'https://www.instagram.com/*',
        'https://*.cdninstagram.com/*',
        'https://*.fbcdn.net/*',
      ],
      action: {
        default_popup: 'popup.html',
        default_title: 'Rusty Squirrel — Simpan Media IG Lokal',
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
          js: ['content.js'],
          run_at: 'document_idle',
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
        parts.push("Rusty Squirrel".to_string());
    }

    if config.group_by_username {
        let user = sanitize_segment(username);
        parts.push(if user.is_empty() { "akun_ig".into() } else { user });
    }

    if config.group_by_category {
        let cat_folder = match category {
            "post" => "postingan",
            "story" => "story",
            "highlight" => "highlight",
            "reel" => "reels",
            "saved" => "tersimpan",
            other => other,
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

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get('rustySquirrelConfig');
  if (!existing.rustySquirrelConfig) {
    await chrome.storage.local.set({ rustySquirrelConfig: DEFAULT_CONFIG });
  }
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

function buildPath(item, config) {
  const categoryMap = {
    post: 'postingan',
    story: 'story',
    highlight: 'highlight',
    reel: 'reels',
    saved: 'tersimpan',
  };
  const folders = String(config.baseFolder || 'Rusty Squirrel')
    .split(/[\\\\/]/)
    .map(sanitizeFolderSegment)
    .filter(Boolean);

  if (folders.length === 0) folders.push('Rusty Squirrel');
  if (config.groupByUsername) folders.push(sanitizeSegment(item.username) || 'akun_ig');
  if (config.groupByCategory) folders.push(categoryMap[item.category] || 'media');
  if (item.category === 'highlight' && config.groupHighlightSubfolder && item.highlightName) {
    const cleanHl = sanitizeSegment(item.highlightName);
    if (cleanHl) folders.push(cleanHl);
  }

  const ext = item.format === 'video' ? 'mp4' : 'jpg';
  const date = sanitizeSegment(item.takenAt || new Date().toISOString().slice(0, 10));
  const code = sanitizeSegment(item.shortcode || item.id || 'media');
  const slideSuffix = item.slideIndex ? \`_\${String(item.slideIndex).padStart(2, '0')}\` : '';
  const user = sanitizeSegment(item.username || 'ig');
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

function waitForDownloadComplete(downloadId, timeoutMs = 25000) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      chrome.downloads.onChanged.removeListener(onChanged);
      clearTimeout(timer);
      resolve(ok);
    };
    const onChanged = (delta) => {
      if (delta.id !== downloadId || !delta.state) return;
      if (delta.state.current === 'complete') finish(true);
      else if (delta.state.current === 'interrupted') finish(false);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    chrome.downloads.onChanged.addListener(onChanged);
    chrome.downloads.search({ id: downloadId }, (found) => {
      const state = found?.[0]?.state;
      if (state === 'complete') finish(true);
      else if (state === 'interrupted') finish(false);
    });
  });
}

async function downloadMediaList(items, options = {}) {
  const stored = await chrome.storage.local.get('rustySquirrelConfig');
  const config = { ...DEFAULT_CONFIG, ...(stored.rustySquirrelConfig || {}) };
  const verifyCompletion = Boolean(options.verifyCompletion);
  const results = [];
  const parentTotals = new Map();
  const parentSuccess = new Map();

  for (const item of items) {
    if (!item?.url || item.url.startsWith('blob:')) continue;
    const pid = item.parentMediaId || item.pk || '';
    if (pid) parentTotals.set(pid, (parentTotals.get(pid) || 0) + 1);
  }

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item?.url || item.url.startsWith('blob:')) continue;
    const filename = buildPath(item, config);
    const pid = item.parentMediaId || item.pk || '';
    try {
      const downloadId = await chrome.downloads.download({
        url: item.url,
        filename,
        conflictAction: config.conflictAction || 'uniquify',
        saveAs: false,
      });
      const completed = verifyCompletion ? await waitForDownloadComplete(downloadId) : true;
      results.push({ id: item.id, parentMediaId: pid, downloadId, filename, completed });
      if (completed && pid) {
        parentSuccess.set(pid, (parentSuccess.get(pid) || 0) + 1);
      }
    } catch (err) {
      results.push({ id: item.id, parentMediaId: pid, filename, completed: false, error: err?.message });
    }
    if (i < items.length - 1) {
      await sleep(350);
    }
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
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'RUSTY_SQUIRREL_DOWNLOAD_BATCH') {
    downloadMediaList(message.items || [], message.options || {})
      .then((payload) => sendResponse({ ok: true, ...payload }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  return false;
});
`;

  const contentJs = `// Rusty Squirrel Content Script v1.2 — Berjalan 100% lokal di tab instagram.com Anda.
// Mendukung Postingan/Carousel/Reels (/api/v1/media/<id>/info/), Story penuh
// (/api/v1/users/web_profile_info/ + /api/v1/feed/reels_media/?reel_ids=<user_id>),
// Highlight (reel_ids=highlight:<id>), akun privat (shortcode 38-39 karakter),
// tombol sejajar ikon Bookmark pada postingan, serta dock mengambang untuk Story/Highlight/Reels.

(() => {
  const IG_APP_ID = '936619743392459';
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const BTN_ATTR = 'data-rusty-squirrel-injected';
  const DOCK_ID = 'rusty-squirrel-story-dock';
  const userIdCache = new Map();
  let stopScrollRequested = false;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function getCsrfToken() {
    return document.cookie.match(/csrftoken=([^;]+)/)?.[1] || '';
  }

  function igHeaders() {
    return {
      'x-ig-app-id': IG_APP_ID,
      'x-csrftoken': getCsrfToken(),
      'x-requested-with': 'XMLHttpRequest',
    };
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

  function normalizeIgMediaPayload(item, fallbackCategory, highlightName, fallbackUsername) {
    if (!item) return [];
    const username = item.user?.username || fallbackUsername || detectActiveUsername();
    const rawCode = (item.code || item.pk || 'media').toString();
    const shortcode = !/^\\d+$/.test(rawCode) && rawCode.length > 16 ? rawCode.slice(0, 11) : rawCode;
    const itemPk = String(item.pk || (item.id ? String(item.id).split('_')[0] : '') || '');
    const takenAt = item.taken_at
      ? new Date(item.taken_at * 1000).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);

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

      out.push({
        id: \`\${m.pk || m.id || shortcode}_\${i + 1}\`,
        pk: String(m.pk || itemPk || ''),
        parentMediaId: itemPk,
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
      if (res.ok) {
        const data = await res.json();
        const uid = data?.data?.user?.id;
        if (uid) {
          userIdCache.set(key, String(uid));
          return String(uid);
        }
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
      if (res.ok) {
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

  async function fetchStoriesByUsername(username, activeStoryId) {
    let userId = await resolveUserIdByUsername(username);
    let directSlide = [];

    // Jika URL sudah punya story media_id dan user_id belum ketemu, ambil lewat /media/<id>/info/
    if (!userId && activeStoryId) {
      directSlide = await fetchMediaInfoById(activeStoryId, 'story', username);
      userId = userIdCache.get(String(username || '').toLowerCase()) || null;
    }

    // Jalur utama Story: /api/v1/feed/reels_media/?reel_ids=<user_id> (mengembalikan seluruh slide HD)
    if (userId) {
      try {
        const res = await fetch(
          \`https://www.instagram.com/api/v1/feed/reels_media/?reel_ids=\${encodeURIComponent(userId)}\`,
          { credentials: 'include', headers: igHeaders() }
        );
        if (res.ok) {
          const data = await res.json();
          const reel = data?.reels?.[userId] || data?.reels_media?.[0];
          const rawItems = reel?.items || [];
          const normalized = rawItems.flatMap((entry) =>
            normalizeIgMediaPayload(entry, 'story', undefined, username)
          );
          if (normalized.length > 0) {
            return normalized;
          }
        }
      } catch {
        // Lanjut ke cadangan
      }
    }

    // Cadangan 1: media info langsung jika ada media_id di URL
    if (directSlide.length > 0) return directSlide;
    if (activeStoryId) {
      const fallback = await fetchMediaInfoById(activeStoryId, 'story', username);
      if (fallback.length > 0) return fallback;
    }

    // Cadangan 2 (DOM foto): jika endpoint API sementara dibatasi, tangkap foto HD aktif di layar Story
    return captureVisibleStoryDomFallback('story', username, activeStoryId);
  }

  function findVisibleStoryImage() {
    return Array.from(document.querySelectorAll('section img, div[role="dialog"] img, main img'))
      .filter((img) => {
        const rect = img.getBoundingClientRect();
        const src = img.currentSrc || img.src || '';
        return (
          rect.width >= 200 &&
          rect.height >= 260 &&
          src.startsWith('https://') &&
          !src.startsWith('blob:')
        );
      })
      .sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight)[0] || null;
  }

  function captureVisibleStoryDomFallback(category, fallbackUsername, activeId, highlightTitle) {
    const visibleImg = findVisibleStoryImage();
    if (!visibleImg) return [];
    return [
      {
        id: \`\${category}_dom_\${Date.now()}\`,
        pk: activeId || '',
        parentMediaId: activeId || '',
        shortcode: activeId || \`\${category}_\${Date.now().toString().slice(-6)}\`,
        slideIndex: 0,
        username: fallbackUsername || detectActiveUsername(),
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

  async function fetchHighlightById(highlightId) {
    const reelKey = \`highlight:\${highlightId}\`;
    try {
      const res = await fetch(
        \`https://www.instagram.com/api/v1/feed/reels_media/?reel_ids=\${encodeURIComponent(reelKey)}\`,
        {
          credentials: 'include',
          headers: igHeaders(),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const reel = data?.reels?.[reelKey] || data?.reels_media?.[0];
        const title = reel?.title || \`Highlight_\${highlightId}\`;
        const items = reel?.items || [];
        const normalized = items.flatMap((entry) =>
          normalizeIgMediaPayload(entry, 'highlight', title, reel?.user?.username)
        );
        if (normalized.length > 0) {
          return normalized;
        }
      }
    } catch {
      // Lanjut ke cadangan DOM Highlight
    }

    // Cadangan DOM foto: bila endpoint Highlight sementara dibatasi, tangkap slide foto HD yang sedang tampil
    return captureVisibleStoryDomFallback(
      'highlight',
      detectActiveUsername(),
      highlightId,
      \`Highlight_\${highlightId}\`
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
    const hlMatch = href.match(/\\/stories\\/highlights\\/(\\d+)/);
    if (hlMatch?.[1]) {
      return { kind: 'highlight', highlightId: hlMatch[1] };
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

  async function fetchSavedPosts(savedTarget, maxPosts = 20) {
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
          const normalized = normalizeIgMediaPayload(rawMedia, 'saved');
          if (normalized.length > 0) {
            collectedMedia.push(...normalized);
            postCount++;
          }
        }

        chrome.runtime.sendMessage({
          type: 'RUSTY_SQUIRREL_SCAN_PROGRESS',
          phase: 'saved',
          postsFound: postCount,
          mediaFound: collectedMedia.length,
          limit: Number.isFinite(limit) ? limit : 0,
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
    return autoScrollCollectProfile(Number.isFinite(limit) ? limit : 0, 'saved');
  }

  async function unsaveSinglePost(mediaId) {
    if (!mediaId) return false;
    const endpoints = [
      \`https://www.instagram.com/api/v1/web/save/\${encodeURIComponent(mediaId)}/unsave/\`,
      \`https://www.instagram.com/web/save/\${encodeURIComponent(mediaId)}/unsave/\`,
    ];
    for (const endpoint of endpoints) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          credentials: 'include',
          headers: {
            ...igHeaders(),
            'content-type': 'application/x-www-form-urlencoded',
          },
          body: '',
        });
        if (res.ok) return true;
        if (res.status !== 404) return false;
      } catch {
        // Coba endpoint cadangan
      }
    }
    return false;
  }

  async function unsaveMediaList(parentIds) {
    const uniqueIds = [...new Set((parentIds || []).filter(Boolean))];
    let unsavedCount = 0;
    const failedIds = [];

    for (let i = 0; i < uniqueIds.length; i++) {
      if (stopScrollRequested) break;
      const pid = uniqueIds[i];
      const ok = await unsaveSinglePost(pid);
      if (ok) unsavedCount++;
      else failedIds.push(pid);

      chrome.runtime.sendMessage({
        type: 'RUSTY_SQUIRREL_SCAN_PROGRESS',
        phase: 'unsave',
        processed: i + 1,
        total: uniqueIds.length,
        unsavedCount,
      });

      if (i < uniqueIds.length - 1) await sleep(700);
    }

    return { unsavedCount, totalRequested: uniqueIds.length, failedIds };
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
      const items = await fetchHighlightById(storyTarget.highlightId);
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
  async function autoScrollCollectProfile(maxPosts = 0, forcedCategory = null) {
    stopScrollRequested = false;
    const limit = Number(maxPosts) > 0 ? Number(maxPosts) : Infinity;
    const links = new Set();
    const collect = () => {
      document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]').forEach((a) => {
        if (links.size < limit) links.add(a.href.split('?')[0]);
      });
    };

    let sameHeightCount = 0;
    let lastCount = 0;

    while (!stopScrollRequested && sameHeightCount < 5 && links.size < limit) {
      collect();
      chrome.runtime.sendMessage({
        type: 'RUSTY_SQUIRREL_SCAN_PROGRESS',
        phase: 'scroll',
        collectedLinks: links.size,
      });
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
      chrome.runtime.sendMessage({
        type: 'RUSTY_SQUIRREL_SCAN_PROGRESS',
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

  function createCompactPostButton() {
    const isDark =
      document.documentElement.classList.contains('_aa4d') ||
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = 'Unduh HD dengan Rusty Squirrel';
    btn.innerHTML = \`\${createDownloadSvg()}<span>HD</span>\`;
    btn.style.cssText = isDark
      ? 'display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 10px;border-radius:999px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.08);backdrop-filter:blur(10px);color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;font-size:12px;font-weight:600;line-height:1;cursor:pointer;flex-shrink:0;transition:background .15s,border-color .15s,transform .15s;'
      : 'display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 10px;border-radius:999px;border:1px solid rgba(15,23,42,0.12);background:rgba(15,23,42,0.06);backdrop-filter:blur(10px);color:#0f172a;font-family:system-ui,-apple-system,sans-serif;font-size:12px;font-weight:600;line-height:1;cursor:pointer;flex-shrink:0;transition:background .15s,border-color .15s,transform .15s;';

    btn.addEventListener('mouseenter', () => {
      btn.style.background = 'linear-gradient(135deg,#e1306c,#c13584,#f56040)';
      btn.style.borderColor = 'transparent';
      btn.style.color = '#ffffff';
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.background = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)';
      btn.style.borderColor = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)';
      btn.style.color = isDark ? '#f8fafc' : '#0f172a';
    });
    return btn;
  }

  // Temukan slot tepat di sebelah ikon Bookmark (Simpan) agar sejajar 1 baris tanpa memecah CSS Grid Instagram
  function findPostButtonSlot(article) {
    const sections = Array.from(article.querySelectorAll('section'));
    const actionSection = sections.find((sec) => sec.querySelectorAll('svg').length >= 3);

    if (actionSection) {
      const iconControls = Array.from(actionSection.querySelectorAll('button, [role="button"]')).filter(
        (el) => el.querySelector('svg')
      );
      const bookmarkControl = iconControls[iconControls.length - 1];
      if (bookmarkControl) {
        let slot = bookmarkControl;
        while (
          slot.parentElement &&
          slot.parentElement !== actionSection &&
          slot.parentElement.querySelectorAll('svg').length === 1
        ) {
          slot = slot.parentElement;
        }
        if (slot && slot.parentElement) {
          return { container: slot, mode: 'before-bookmark' };
        }
      }
    }

    // Cadangan rapi: di kanan <header> postingan tepat sebelum tombol titik tiga (•••)
    const header = article.querySelector('header');
    if (header) {
      const moreBtn = Array.from(header.querySelectorAll('button, [role="button"]')).pop();
      if (moreBtn && moreBtn.parentElement) {
        return { container: moreBtn.parentElement, anchor: moreBtn, mode: 'header-before-more' };
      }
    }

    return null;
  }

  function injectOneClickButtons() {
    document.querySelectorAll('article').forEach((article) => {
      if (article.getAttribute(BTN_ATTR)) return;
      const target = findPostButtonSlot(article);
      if (!target) return;
      article.setAttribute(BTN_ATTR, '1');

      const btn = createCompactPostButton();

      btn.addEventListener('click', async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const label = btn.querySelector('span');
        if (label) label.textContent = 'Memuat...';
        try {
          const postAnchor =
            article.querySelector('a[href*="/p/"], a[href*="/reel/"]') ||
            { href: window.location.href };
          const sc = postAnchor.href.match(/\\/(?:p|reel|reels)\\/([^/?#]+)/)?.[1];
          const items = sc
            ? await fetchMediaInfoById(
                shortcodeToMediaId(sc),
                postAnchor.href.includes('/reel') ? 'reel' : 'post'
              )
            : [];

          if (items.length > 0) {
            chrome.runtime.sendMessage({ type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH', items });
            if (label) label.textContent = \`Tersimpan (\${items.length})\`;
          } else if (label) {
            label.textContent = 'Gagal';
          }
        } catch {
          if (label) label.textContent = 'Gagal';
        }
        setTimeout(() => {
          const l = btn.querySelector('span');
          if (l) l.textContent = 'HD';
        }, 2200);
      });

      if (target.mode === 'before-bookmark') {
        target.container.style.display = 'inline-flex';
        target.container.style.alignItems = 'center';
        target.container.style.justifyContent = 'flex-end';
        target.container.style.gap = '10px';
        target.container.insertBefore(btn, target.container.firstChild);
      } else if (target.anchor) {
        btn.style.marginRight = '8px';
        target.container.insertBefore(btn, target.anchor);
      }
    });
  }

  // Dock Liquid Glass mengambang di pojok kanan bawah untuk Story, Highlight, Reels layar penuh, & Postingan Tersimpan (/saved/)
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
    const existing = document.getElementById(DOCK_ID);

    if (!isSavedPage && !isStoryOrHighlight && !isFullscreenReel) {
      if (existing) existing.remove();
      return;
    }

    const mode = isSavedPage ? 'saved' : isStoryOrHighlight ? 'story' : 'reel';
    if (existing && existing.dataset.mode === mode) return;
    if (existing) existing.remove();

    const dock = document.createElement('div');
    dock.id = DOCK_ID;
    dock.dataset.mode = mode;
    dock.style.cssText =
      'position:fixed;right:20px;bottom:20px;z-index:2147483640;display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 12px;border-radius:18px;background:rgba(15,17,24,0.84);backdrop-filter:blur(20px) saturate(180%);-webkit-backdrop-filter:blur(20px) saturate(180%);border:1px solid rgba(255,255,255,0.16);box-shadow:0 14px 36px rgba(0,0,0,0.48);font-family:system-ui,-apple-system,sans-serif;color:#f8fafc;max-width:520px;';

    const makeDockBtn = (text, primary) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = \`\${createDownloadSvg()}<span>\${text}</span>\`;
      b.style.cssText = primary
        ? 'display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 13px;border-radius:999px;border:none;background:linear-gradient(135deg,#e1306c,#c13584,#f56040);color:#ffffff;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;'
        : 'display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border-radius:999px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.08);color:#f8fafc;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;';
      return b;
    };

    if (mode === 'saved') {
      const limitLabel = document.createElement('label');
      limitLabel.style.cssText =
        'display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#cbd5e1;white-space:nowrap;';
      limitLabel.innerHTML =
        '<span>Jumlah</span><input type="number" min="0" max="500" value="20" title="0 = unduh semua postingan tersimpan" style="width:58px;height:28px;padding:0 8px;border-radius:999px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.1);color:#fff;font-size:12px;font-weight:600;text-align:center;outline:none;" />';
      const limitInput = limitLabel.querySelector('input');

      const unsaveLabel = document.createElement('label');
      unsaveLabel.style.cssText =
        'display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#e2e8f0;cursor:pointer;white-space:nowrap;user-select:none;';
      unsaveLabel.innerHTML =
        '<input type="checkbox" style="accent-color:#e1306c;width:14px;height:14px;cursor:pointer;" /><span>Unsave otomatis</span>';
      const unsaveCheck = unsaveLabel.querySelector('input');

      chrome.storage?.local?.get('rustySquirrelConfig', (stored) => {
        const cfg = stored?.rustySquirrelConfig;
        if (!cfg) return;
        if (typeof cfg.defaultSavedLimit === 'number' && cfg.defaultSavedLimit >= 0) {
          limitInput.value = String(cfg.defaultSavedLimit);
        }
        if (typeof cfg.defaultAutoUnsave === 'boolean') {
          unsaveCheck.checked = cfg.defaultAutoUnsave;
        }
      });

      const startBtn = makeDockBtn('Unduh Tersimpan', true);
      const stopBtn = makeDockBtn('Hentikan', false);
      stopBtn.style.display = 'none';

      const statusNote = document.createElement('div');
      statusNote.style.cssText =
        'width:100%;font-size:11px;color:#94a3b8;line-height:1.35;display:none;';

      const setStatus = (msg) => {
        statusNote.textContent = msg;
        statusNote.style.display = msg ? 'block' : 'none';
      };

      stopBtn.addEventListener('click', () => {
        stopScrollRequested = true;
        setStatus('Menghentikan proses setelah item saat ini...');
      });

      startBtn.addEventListener('click', async () => {
        const maxPosts = Math.max(0, parseInt(limitInput.value || '0', 10) || 0);
        const shouldUnsave = Boolean(unsaveCheck.checked);
        const span = startBtn.querySelector('span');
        startBtn.disabled = true;
        stopBtn.style.display = 'inline-flex';
        if (span) span.textContent = 'Memindai...';
        setStatus(
          maxPosts > 0
            ? \`Mengambil maksimal \${maxPosts} postingan tersimpan...\`
            : 'Mengambil seluruh postingan tersimpan...'
        );

        try {
          const savedTarget = parseSavedPageUrl(window.location.href);
          const scanResult = await fetchSavedPosts(savedTarget, maxPosts);
          const items = scanResult.items || [];

          if (items.length === 0) {
            setStatus('Tidak ada postingan tersimpan yang berhasil dimuat.');
          } else {
            if (span) span.textContent = 'Mengunduh...';
            setStatus(
              shouldUnsave
                ? \`Mengunduh \${items.length} file HD & memverifikasi sebelum unsave...\`
                : \`Mengunduh \${items.length} file HD ke folder Rusty Squirrel...\`
            );

            const dlRes = await new Promise((resolve) => {
              chrome.runtime.sendMessage(
                {
                  type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
                  items,
                  options: { verifyCompletion: shouldUnsave },
                },
                (response) => resolve(response)
              );
            });

            if (!dlRes?.ok) {
              setStatus(\`Gagal mengunduh: \${dlRes?.error || 'kesalahan tidak diketahui'}\`);
            } else if (shouldUnsave && (dlRes.completedParentIds || []).length > 0) {
              if (span) span.textContent = 'Meng-unsave...';
              setStatus(
                \`\${dlRes.succeededCount} file tersimpan. Meng-unsave \${dlRes.completedParentIds.length} postingan...\`,
              );
              const unsaveRes = await unsaveMediaList(dlRes.completedParentIds);
              setStatus(
                \`Selesai! \${dlRes.succeededCount} file diunduh & \${unsaveRes.unsavedCount}/\${unsaveRes.totalRequested} postingan di-unsave.\`
              );
            } else {
              setStatus(\`Selesai! \${dlRes.succeededCount} file HD berhasil diunduh.\`);
            }
          }
        } catch (err) {
          setStatus(\`Terjadi kendala: \${err?.message || 'gagal memproses'}\`);
        } finally {
          startBtn.disabled = false;
          stopBtn.style.display = 'none';
          if (span) span.textContent = 'Unduh Tersimpan';
        }
      });

      dock.appendChild(limitLabel);
      dock.appendChild(unsaveLabel);
      dock.appendChild(startBtn);
      dock.appendChild(stopBtn);
      dock.appendChild(statusNote);
    } else if (mode === 'story') {
      const singleBtn = makeDockBtn('Unduh Slide Ini', true);
      const allBtn = makeDockBtn('Semua Slide', false);

      const triggerStoryDownload = async (button, downloadAll) => {
        const span = button.querySelector('span');
        const originalText = downloadAll ? 'Semua Slide' : 'Unduh Slide Ini';
        if (span) span.textContent = 'Memuat HD...';
        try {
          const target = parseStoryUrl(window.location.href);
          let items = [];
          if (target?.kind === 'highlight') {
            items = await fetchHighlightById(target.highlightId);
          } else if (target?.kind === 'story') {
            items = await fetchStoriesByUsername(target.username, target.mediaId);
          }
          const toDownload = downloadAll
            ? items
            : pickCurrentStorySlide(items, target?.mediaId || null);

          if (toDownload.length > 0) {
            chrome.runtime.sendMessage({ type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH', items: toDownload });
            if (span) span.textContent = \`Tersimpan (\${toDownload.length})\`;
          } else if (span) {
            span.textContent = 'Tidak Ditemukan';
          }
        } catch {
          if (span) span.textContent = 'Gagal Muat';
        }
        setTimeout(() => {
          if (span) span.textContent = originalText;
        }, 2400);
      };

      singleBtn.addEventListener('click', () => triggerStoryDownload(singleBtn, false));
      allBtn.addEventListener('click', () => triggerStoryDownload(allBtn, true));
      dock.appendChild(singleBtn);
      dock.appendChild(allBtn);
    } else {
      const reelBtn = makeDockBtn('Unduh Reel HD', true);
      reelBtn.addEventListener('click', async () => {
        const span = reelBtn.querySelector('span');
        if (span) span.textContent = 'Memuat HD...';
        try {
          const items = await fetchActiveReelItems();
          if (items.length > 0) {
            chrome.runtime.sendMessage({ type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH', items });
            if (span) span.textContent = 'Tersimpan';
          } else if (span) {
            span.textContent = 'Gagal Muat';
          }
        } catch {
          if (span) span.textContent = 'Gagal Muat';
        }
        setTimeout(() => {
          if (span) span.textContent = 'Unduh Reel HD';
        }, 2200);
      });
      dock.appendChild(reelBtn);
    }

    document.body.appendChild(dock);
  }

  let lastUrl = window.location.href;
  const runInjectors = () => {
    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
    }
    injectOneClickButtons();
    syncFloatingMediaDock();
  };

  const observer = new MutationObserver(runInjectors);
  observer.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('popstate', runInjectors);
  setInterval(() => {
    if (window.location.href !== lastUrl) runInjectors();
  }, 800);
  runInjectors();

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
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
      unsaveMediaList(message.parentIds || [])
        .then((data) => sendResponse({ ok: true, data }))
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
<html lang="id" class="${settings.defaultDarkMode ? 'dark' : ''}">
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
        <button id="openOptionsBtn" type="button" class="icon-btn" title="Buka halaman pengaturan ekstensi" aria-label="Pengaturan ekstensi">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
          <span>Pengaturan</span>
        </button>
        <button id="themeToggle" type="button" class="icon-btn" aria-label="Ubah tema">Tema</button>
      </div>
    </header>
    <main class="content">
      <div class="toolbar">
        <button id="scanBtn" type="button" class="btn-primary">Pindai Halaman Ini</button>
        <button id="autoScrollBtn" type="button" class="btn-secondary">Auto-Scroll Profil</button>
      </div>
      <div class="options-bar">
        <label class="opt-field">
          <span>Batas post</span>
          <input id="limitInput" type="number" min="0" max="500" value="20" title="0 = unduh semua" />
        </label>
        <label class="opt-check">
          <input id="unsaveToggle" type="checkbox" />
          <span>Unsave setelah diunduh</span>
        </label>
      </div>
      <div class="subbar">
        <button id="selectAllBtn" type="button" class="link-btn">Pilih Semua</button>
        <button id="stopScrollBtn" type="button" class="link-btn hidden">Hentikan</button>
        <button id="downloadSelectedBtn" type="button" class="btn-primary compact" disabled>Unduh (0)</button>
      </div>
      <div id="statusText" class="status">Buka postingan, story, highlight, profil, atau halaman Postingan Tersimpan (/saved/all-posts/), lalu pindai.</div>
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
.content { padding: 14px 16px; }
.toolbar, .subbar { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
.subbar { justify-content: space-between; }
.options-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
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
.hidden { display: none; }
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
`;

  const popupJs = `const scanBtn = document.getElementById('scanBtn');
const autoScrollBtn = document.getElementById('autoScrollBtn');
const stopScrollBtn = document.getElementById('stopScrollBtn');
const selectAllBtn = document.getElementById('selectAllBtn');
const downloadBtn = document.getElementById('downloadSelectedBtn');
const openOptionsBtn = document.getElementById('openOptionsBtn');
const themeToggle = document.getElementById('themeToggle');
const limitInput = document.getElementById('limitInput');
const unsaveToggle = document.getElementById('unsaveToggle');
const statusText = document.getElementById('statusText');
const mediaGrid = document.getElementById('mediaGrid');

async function hydratePopupDefaults() {
  try {
    const stored = await chrome.storage.local.get('rustySquirrelConfig');
    const cfg = stored?.rustySquirrelConfig;
    if (!cfg) return;
    if (typeof cfg.defaultDarkMode === 'boolean') {
      document.documentElement.classList.toggle('dark', cfg.defaultDarkMode);
    }
    if (limitInput && typeof cfg.defaultSavedLimit === 'number' && cfg.defaultSavedLimit >= 0) {
      limitInput.value = String(cfg.defaultSavedLimit);
    }
    if (unsaveToggle && typeof cfg.defaultAutoUnsave === 'boolean') {
      unsaveToggle.checked = cfg.defaultAutoUnsave;
    }
  } catch {
    // Gunakan nilai bawaan bila storage belum siap
  }
}

hydratePopupDefaults();

openOptionsBtn?.addEventListener('click', () => {
  if (chrome.runtime.openOptionsPage) {
    chrome.runtime.openOptionsPage();
  } else {
    chrome.tabs.create({ url: chrome.runtime.getURL('options.html') });
  }
});

let scannedItems = [];
const selectedIds = new Set();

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
      <img src="\${item.thumbnailUrl || item.url}" alt="Pratinjau \${item.shortcode}" />
      <div class="card-meta">
        <span><input type="checkbox" \${selectedIds.has(item.id) ? 'checked' : ''} data-id="\${item.id}" /> \${item.width}x\${item.height}</span>
        <span>\${item.format === 'video' ? 'MP4 HD' : 'JPG HD'}</span>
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
  downloadBtn.textContent = \`Unduh (\${selectedIds.size})\`;
  downloadBtn.disabled = selectedIds.size === 0;
}

async function getActiveInstagramTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.includes('instagram.com')) {
    statusText.textContent = 'Buka halaman instagram.com terlebih dahulu.';
    return null;
  }
  return tab;
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type !== 'RUSTY_SQUIRREL_SCAN_PROGRESS') return;
  if (msg.phase === 'saved') {
    const targetLabel = msg.limit ? \`/\${msg.limit}\` : '';
    statusText.textContent = \`Memindai Postingan Tersimpan: \${msg.postsFound}\${targetLabel} postingan (\${msg.mediaFound} file HD)...\`;
  } else if (msg.phase === 'scroll') {
    statusText.textContent = \`Menggulir profil otomatis... \${msg.collectedLinks} tautan terkumpul.\`;
  } else if (msg.phase === 'resolve') {
    statusText.textContent = \`Mengambil URL HD (\${msg.processed}/\${msg.total}) — \${msg.mediaFound} media ditemukan...\`;
  } else if (msg.phase === 'unsave') {
    statusText.textContent = \`Meng-unsave otomatis (\${msg.processed}/\${msg.total}) — \${msg.unsavedCount} berhasil...\`;
  }
});

scanBtn.addEventListener('click', async () => {
  const tab = await getActiveInstagramTab();
  if (!tab) return;
  const maxPosts = getMaxPostsOption();
  stopScrollBtn.classList.remove('hidden');
  statusText.textContent = 'Memindai media HD dari sesi login aktif...';
  chrome.tabs.sendMessage(
    tab.id,
    { type: 'RUSTY_SQUIRREL_SCAN_PAGE', options: { maxPosts } },
    (res) => {
      stopScrollBtn.classList.add('hidden');
      if (!res?.ok) {
        statusText.textContent = 'Muat ulang tab Instagram Anda lalu coba pindai lagi.';
        return;
      }
      scannedItems = res.data.items || [];
      selectedIds.clear();
      scannedItems.forEach((item) => selectedIds.add(item.id));
      statusText.textContent = \`Ditemukan \${scannedItems.length} file HD dari @\${res.data.username}.\`;
      renderGrid();
    }
  );
});

autoScrollBtn.addEventListener('click', async () => {
  const tab = await getActiveInstagramTab();
  if (!tab) return;
  const maxPosts = getMaxPostsOption();
  stopScrollBtn.classList.remove('hidden');
  statusText.textContent = 'Memulai auto-scroll profil / tab Reels (anti rate-limit)...';
  chrome.tabs.sendMessage(
    tab.id,
    { type: 'RUSTY_SQUIRREL_AUTO_SCROLL_COLLECT', options: { maxPosts } },
    (res) => {
      stopScrollBtn.classList.add('hidden');
      if (!res?.ok) {
        statusText.textContent = 'Gagal memindai profil. Pastikan Anda berada di halaman profil Instagram.';
        return;
      }
      scannedItems = res.data.items || [];
      selectedIds.clear();
      scannedItems.forEach((item) => selectedIds.add(item.id));
      statusText.textContent = \`Selesai! \${scannedItems.length} file HD siap dipilih dari @\${res.data.username}.\`;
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
  const chosen = scannedItems.filter((item) => selectedIds.has(item.id));
  const shouldUnsave = Boolean(unsaveToggle?.checked);
  downloadBtn.disabled = true;
  statusText.textContent = shouldUnsave
    ? \`Mengunduh \${chosen.length} file HD & memverifikasi selesai sebelum unsave...\`
    : \`Mengunduh \${chosen.length} file HD berjeda aman ke folder Rusty Squirrel...\`;

  chrome.runtime.sendMessage(
    {
      type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH',
      items: chosen,
      options: { verifyCompletion: shouldUnsave },
    },
    async (res) => {
      if (!res?.ok) {
        statusText.textContent = \`Gagal mengunduh: \${res?.error || 'kesalahan tidak diketahui'}\`;
        updateDownloadButton();
        return;
      }

      const downloadedCount = res.succeededCount ?? (res.results || []).length;
      const completedParentIds = res.completedParentIds || [];

      if (shouldUnsave && completedParentIds.length > 0) {
        const tab = await getActiveInstagramTab();
        if (tab) {
          statusText.textContent = \`\${downloadedCount} file terunduh. Meng-unsave \${completedParentIds.length} postingan...\`;
          chrome.tabs.sendMessage(
            tab.id,
            { type: 'RUSTY_SQUIRREL_UNSAVE_MEDIA', parentIds: completedParentIds },
            (unsaveRes) => {
              if (unsaveRes?.ok) {
                statusText.textContent = \`Selesai! \${downloadedCount} file HD diunduh & \${unsaveRes.data.unsavedCount}/\${unsaveRes.data.totalRequested} postingan di-unsave.\`;
              } else {
                statusText.textContent = \`\${downloadedCount} file terunduh, tetapi unsave otomatis gagal. Pastikan tab Instagram masih terbuka.\`;
              }
              updateDownloadButton();
            }
          );
          return;
        }
      }

      statusText.textContent = \`Berhasil mengunduh \${downloadedCount} file HD ke folder otomatis.\`;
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
    // Abaikan jika storage gagal
  }
});
`;

  const optionsHtml = `<!doctype html>
<html lang="id" class="${settings.defaultDarkMode ? 'dark' : ''}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Pengaturan — Rusty Squirrel</title>
    <link rel="stylesheet" href="options.css" />
  </head>
  <body>
    <div class="shell">
      <header class="hero">
        <div class="hero-brand">
          <img src="icons/icon128.png" alt="Logo Rusty Squirrel" width="48" height="48" class="hero-icon" />
          <div>
            <h1>Pengaturan Rusty Squirrel</h1>
            <p>Atur folder simpan otomatis, format nama file, dan opsi default Postingan Tersimpan secara 100% lokal di browser Anda.</p>
          </div>
        </div>
        <button id="themeBtn" type="button" class="btn-secondary">Ubah Tema</button>
      </header>

      <form id="settingsForm" class="card-stack">
        <section class="glass-card">
          <h2>Folder Simpan Otomatis</h2>
          <div class="field">
            <label for="baseFolder">Folder utama di dalam Downloads</label>
            <input id="baseFolder" name="baseFolder" type="text" placeholder="Rusty Squirrel" autocomplete="off" />
            <small id="baseFolderError" class="error-text hidden"></small>
          </div>

          <div class="toggle-grid">
            <label class="toggle-row">
              <span>
                <strong>Kelompokkan per username</strong>
                <small>Buat subfolder berdasarkan nama akun Instagram</small>
              </span>
              <input id="groupByUsername" type="checkbox" />
            </label>
            <label class="toggle-row">
              <span>
                <strong>Kelompokkan per kategori</strong>
                <small>Pisahkan postingan, story, highlight, reels, dan tersimpan</small>
              </span>
              <input id="groupByCategory" type="checkbox" />
            </label>
            <label class="toggle-row">
              <span>
                <strong>Subfolder judul Highlight</strong>
                <small>Simpan tiap koleksi Highlight di foldernya masing-masing</small>
              </span>
              <input id="groupHighlightSubfolder" type="checkbox" />
            </label>
          </div>
        </section>

        <section class="glass-card">
          <h2>Penamaan & Kualitas File</h2>
          <div class="field-row">
            <div class="field">
              <label for="filenameTemplate">Format nama file</label>
              <select id="filenameTemplate" name="filenameTemplate">
                <option value="username_date_shortcode">Username + Tanggal + Shortcode (Default)</option>
                <option value="date_shortcode">Tanggal + Shortcode + Resolusi</option>
                <option value="username_shortcode">Username + Shortcode + Resolusi</option>
                <option value="shortcode_only">Shortcode + Resolusi</option>
              </select>
            </div>
            <div class="field">
              <label for="conflictAction">Jika nama file sudah ada</label>
              <select id="conflictAction" name="conflictAction">
                <option value="uniquify">Tambah angka unik (Aman)</option>
                <option value="overwrite">Timpa file lama</option>
              </select>
            </div>
          </div>

          <div class="toggle-grid">
            <label class="toggle-row">
              <span>
                <strong>Selalu pilih resolusi HD tertinggi</strong>
                <small>Otomatis memilih gambar & video MP4 non-blob resolusi asli</small>
              </span>
              <input id="alwaysSelectHighestHd" type="checkbox" />
            </label>
            <label class="toggle-row">
              <span>
                <strong>Mode gelap default</strong>
                <small>Gunakan tampilan gelap di popup & halaman pengaturan</small>
              </span>
              <input id="defaultDarkMode" type="checkbox" />
            </label>
          </div>

          <div class="preview-box">
            <span class="preview-label">Pratinjau jalur simpan</span>
            <code id="pathPreview">Downloads/Rusty Squirrel/nadia.arsitektur/postingan/nadia.arsitektur_2026-12-11_DD9xK2pL8mQ.jpg</code>
          </div>
        </section>

        <section class="glass-card">
          <h2>Default Postingan Tersimpan (/saved/all-posts/)</h2>
          <div class="field-row">
            <div class="field">
              <label for="defaultSavedLimit">Batas jumlah postingan default (0 = semua)</label>
              <input id="defaultSavedLimit" type="number" min="0" max="500" value="20" />
            </div>
            <label class="toggle-row inline-toggle">
              <span>
                <strong>Aktifkan unsave otomatis secara default</strong>
                <small>Hanya meng-unsave setelah semua slide selesai diunduh</small>
              </span>
              <input id="defaultAutoUnsave" type="checkbox" />
            </label>
          </div>
        </section>

        <div class="actions-bar">
          <span id="saveStatus" class="status-msg" role="status" aria-live="polite"></span>
          <div class="actions-btns">
            <button id="resetBtn" type="button" class="btn-secondary">Reset Default</button>
            <button id="saveBtn" type="submit" class="btn-primary">Simpan Pengaturan</button>
          </div>
        </div>
      </form>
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
  margin-bottom: 24px;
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
.hidden { display: none; }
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
`;

  const optionsJs = `const DEFAULT_CONFIG = ${defaultConfigJson};

const form = document.getElementById('settingsForm');
const baseFolderInput = document.getElementById('baseFolder');
const baseFolderError = document.getElementById('baseFolderError');
const groupByUsernameInput = document.getElementById('groupByUsername');
const groupByCategoryInput = document.getElementById('groupByCategory');
const groupHighlightSubfolderInput = document.getElementById('groupHighlightSubfolder');
const filenameTemplateSelect = document.getElementById('filenameTemplate');
const conflictActionSelect = document.getElementById('conflictAction');
const alwaysSelectHighestHdInput = document.getElementById('alwaysSelectHighestHd');
const defaultDarkModeInput = document.getElementById('defaultDarkMode');
const defaultSavedLimitInput = document.getElementById('defaultSavedLimit');
const defaultAutoUnsaveInput = document.getElementById('defaultAutoUnsave');
const pathPreview = document.getElementById('pathPreview');
const saveStatus = document.getElementById('saveStatus');
const resetBtn = document.getElementById('resetBtn');
const themeBtn = document.getElementById('themeBtn');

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
  if (!trimmed) return 'Nama folder utama tidak boleh kosong.';
  if (trimmed.includes('..') || trimmed.startsWith('/') || trimmed.startsWith('\\\\') || /^[A-Za-z]:/.test(trimmed)) {
    return 'Gunakan jalur folder relatif yang aman tanpa ".." atau huruf drive.';
  }
  return '';
}

function readFormConfig() {
  const limitRaw = parseInt(defaultSavedLimitInput.value || '0', 10);
  return {
    baseFolder: baseFolderInput.value.trim() || DEFAULT_CONFIG.baseFolder,
    groupByUsername: Boolean(groupByUsernameInput.checked),
    groupByCategory: Boolean(groupByCategoryInput.checked),
    groupHighlightSubfolder: Boolean(groupHighlightSubfolderInput.checked),
    filenameTemplate: filenameTemplateSelect.value || 'username_date_shortcode',
    conflictAction: conflictActionSelect.value || 'uniquify',
    alwaysSelectHighestHd: Boolean(alwaysSelectHighestHdInput.checked),
    defaultDarkMode: Boolean(defaultDarkModeInput.checked),
    defaultSavedLimit: Number.isFinite(limitRaw) && limitRaw >= 0 ? Math.min(500, limitRaw) : 20,
    defaultAutoUnsave: Boolean(defaultAutoUnsaveInput.checked),
  };
}

function applyConfigToForm(cfg) {
  baseFolderInput.value = cfg.baseFolder || DEFAULT_CONFIG.baseFolder;
  groupByUsernameInput.checked = Boolean(cfg.groupByUsername);
  groupByCategoryInput.checked = Boolean(cfg.groupByCategory);
  groupHighlightSubfolderInput.checked = Boolean(cfg.groupHighlightSubfolder);
  filenameTemplateSelect.value = cfg.filenameTemplate || 'username_date_shortcode';
  conflictActionSelect.value = cfg.conflictAction || 'uniquify';
  alwaysSelectHighestHdInput.checked = cfg.alwaysSelectHighestHd !== false;
  defaultDarkModeInput.checked = Boolean(cfg.defaultDarkMode);
  defaultSavedLimitInput.value = String(typeof cfg.defaultSavedLimit === 'number' ? cfg.defaultSavedLimit : 20);
  defaultAutoUnsaveInput.checked = Boolean(cfg.defaultAutoUnsave);
  document.documentElement.classList.toggle('dark', Boolean(cfg.defaultDarkMode));
  updatePreview();
}

function updatePreview() {
  const err = validateBaseFolder(baseFolderInput.value);
  baseFolderError.textContent = err;
  baseFolderError.classList.toggle('hidden', !err);

  const cfg = readFormConfig();
  const folders = String(cfg.baseFolder)
    .split(/[\\\\/]/)
    .map(sanitizeFolderSegment)
    .filter(Boolean);
  if (folders.length === 0) folders.push('Rusty Squirrel');
  if (cfg.groupByUsername) folders.push('nadia.arsitektur');
  if (cfg.groupByCategory) folders.push('postingan');

  let filename = 'nadia.arsitektur_2026-12-11_DD9xK2pL8mQ.jpg';
  if (cfg.filenameTemplate === 'date_shortcode') {
    filename = '2026-12-11_DD9xK2pL8mQ_2048x1536.jpg';
  } else if (cfg.filenameTemplate === 'username_shortcode') {
    filename = 'nadia.arsitektur_DD9xK2pL8mQ_2048x1536.jpg';
  } else if (cfg.filenameTemplate === 'shortcode_only') {
    filename = 'DD9xK2pL8mQ_2048x1536.jpg';
  }

  pathPreview.textContent = \`Downloads/\${folders.join('/')}/\${filename}\`;
}

async function init() {
  const stored = await chrome.storage.local.get('rustySquirrelConfig');
  const merged = { ...DEFAULT_CONFIG, ...(stored?.rustySquirrelConfig || {}) };
  applyConfigToForm(merged);
}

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
  saveStatus.textContent = 'Pengaturan berhasil disimpan secara lokal.';
});

resetBtn.addEventListener('click', async () => {
  await chrome.storage.local.set({ rustySquirrelConfig: DEFAULT_CONFIG });
  applyConfigToForm(DEFAULT_CONFIG);
  saveStatus.textContent = 'Pengaturan dikembalikan ke standar Rusty Squirrel.';
});

init();
`;

  const readmeMd = `# Rusty Squirrel v1.4 — Ekstensi Chrome & Brave Pengunduh Media Instagram Lokal

## Fitur Terverifikasi
- **Halaman Pengaturan Ekstensi dari Popup**: Klik tombol **Pengaturan** di kanan atas popup untuk mengubah folder utama unduhan, struktur subfolder, format nama file, penanganan duplikat, tema gelap/terang, serta default Postingan Tersimpan kapan saja secara lokal.
- **Unduh Massal Postingan Tersimpan (\`/saved/all-posts/\` & Koleksi)**: Mendukung halaman \`https://www.instagram.com/<username>/saved/all-posts/\` maupun koleksi tersimpan, lengkap dengan pilihan **jumlah postingan** (\`0\` = semua) dan opsi **unsave otomatis** setelah file dipastikan selesai terunduh.
- **Logo Tupai Rusty Squirrel Asli (PNG 16/48/128px)**: Ikon Manifest V3 anti-aliased bergambar tupai tembaga memegang biji ek siap *Load unpacked* di Chrome & Brave.
- **Shortcode Privat 38–39 Karakter**: Otomatis memotong 11 karakter awal untuk dekode Base64 -> \`media_id\` lalu memanggil endpoint same-origin \`/api/v1/media/<media_id>/info/\` menggunakan sesi login aktif Anda.
- **Video Reels & Carousel HD Asli (Non-Blob)**: Mengambil URL \`video_versions\` (.mp4) dan \`image_versions2.candidates\` (.jpg) beresolusi tertinggi untuk seluruh slide carousel.
- **Story & Highlight 3-Lapis**: Memindai seluruh slide Story lewat \`web_profile_info\` + \`/api/v1/feed/reels_media/?reel_ids=<user_id>\` (termasuk URL \`/stories/<username>/\` tanpa angka ID) lengkap dengan dock mengambang *Unduh Slide Ini* & *Semua Slide*.
- **Tombol Postingan Rapi Sejajar Bookmark**: Tombol \`HD\` berdesain kaca minimalis ditempatkan tepat di sebelah ikon Bookmark tanpa mematahkan tata letak baris aksi Instagram.
- **Auto-Scroll Profil & Reels**: Menangani *virtual scrolling* Instagram secara otomatis dengan jeda aman (350ms antar-file, 600–800ms antar-halaman/post) untuk mencegah blokir HTTP 429.
- **100% Lokal & Privat**: Nol server luar, nol pelacakan, tanpa kredensial keluar dari browser.

## Cara Memasang di Google Chrome / Brave
1. Ekstrak arsip ZIP ini ke folder permanen di komputer Anda.
2. Buka \`chrome://extensions\` (Chrome) atau \`brave://extensions\` (Brave).
3. Aktifkan **Developer mode** di pojok kanan atas.
4. Klik **Load unpacked**, lalu pilih folder \`rusty-squirrel-extension\`.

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
      description: 'Manifest V3 valid dengan options_ui, ikon PNG (16/48/128), dan izin lokal minimal',
      content: manifestJson,
    },
    {
      path: 'rust-core/Cargo.toml',
      language: 'toml',
      category: 'rust',
      description: 'Crate Rust/WASM dengan optimasi ukuran biner (opt-level = "s", LTO)',
      content: cargoToml,
    },
    {
      path: 'rust-core/src/shortcode.rs',
      language: 'rust',
      category: 'rust',
      description: 'Dekoder Base64 -> u128 media_id untuk shortcode publik (11) & privat (38–39 karakter)',
      content: rustShortcodeRs,
    },
    {
      path: 'rust-core/src/lib.rs',
      language: 'rust',
      category: 'rust',
      description: 'Antarmuka wasm-bindgen untuk dekode shortcode & perencanaan unduh massal HD',
      content: rustLibRs,
    },
    {
      path: 'rust-core/src/media_ranker.rs',
      language: 'rust',
      category: 'rust',
      description: 'Pemilih kandidat resolusi HD tertinggi berdasarkan piksel, bitrate, dan ukuran file',
      content: rustMediaRankerRs,
    },
    {
      path: 'rust-core/src/path_builder.rs',
      language: 'rust',
      category: 'rust',
      description: 'Sanitasi nama folder aman (anti path-traversal) & penyusun jalur simpan otomatis',
      content: rustPathBuilderRs,
    },
    {
      path: 'rust-core/build-wasm.sh',
      language: 'bash',
      category: 'rust',
      description: 'Skrip kompilasi wasm-pack untuk membangun modul WebAssembly',
      content: buildWasmSh,
    },
    {
      path: 'background.js',
      language: 'javascript',
      category: 'extension',
      description: 'Service Worker MV3 dengan antrean jeda 350ms ke folder simpan otomatis',
      content: backgroundJs,
    },
    {
      path: 'content.js',
      language: 'javascript',
      category: 'extension',
      description: 'Penangkap API Story (reels_media), Highlight, Post/Reels HD, tombol sejajar Bookmark & dock Story/Tersimpan',
      content: contentJs,
    },
    {
      path: 'popup.html',
      language: 'html',
      category: 'extension',
      description: 'Popup Liquid Glass dengan tombol Pengaturan, pindai halaman, auto-scroll profil & unduh selektif',
      content: popupHtml,
    },
    {
      path: 'popup.css',
      language: 'css',
      category: 'extension',
      description: 'Gaya Liquid Glass gelap & terang ringan untuk popup Chrome & Brave',
      content: popupCss,
    },
    {
      path: 'popup.js',
      language: 'javascript',
      category: 'extension',
      description: 'Pengendali tautan Pengaturan, pratinjau selektif, progres auto-scroll & pemicu unduh massal HD',
      content: popupJs,
    },
    {
      path: 'options.html',
      language: 'html',
      category: 'extension',
      description: 'Halaman pengaturan ekstensi untuk folder simpan, format nama file, tema & default Postingan Tersimpan',
      content: optionsHtml,
    },
    {
      path: 'options.css',
      language: 'css',
      category: 'extension',
      description: 'Gaya Liquid Glass gelap & terang untuk halaman pengaturan ekstensi',
      content: optionsCss,
    },
    {
      path: 'options.js',
      language: 'javascript',
      category: 'extension',
      description: 'Validasi folder relatif, pratinjau jalur langsung & penyimpanan chrome.storage.local',
      content: optionsJs,
    },
    {
      path: 'README.md',
      language: 'markdown',
      category: 'docs',
      description: 'Panduan instalasi di Chrome/Brave dan kompilasi Rust WASM',
      content: readmeMd,
    },
  ];
}

export function buildExtensionZipEntries(settings: FolderSettings): ZipFileEntry[] {
  const textEntries: ZipFileEntry[] = generateExtensionFiles(settings).map((file) => ({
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
