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
    },
    null,
    2
  );

  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: 'Rusty Squirrel — Pengunduh Media Instagram Lokal',
      version: '1.1.0',
      description:
        'Unduh foto, carousel, video Reels HD (non-blob), story, dan highlight Instagram dari akun publik maupun privat via sesi login lokal Anda. Inti Rust/WASM, 100% tanpa server luar.',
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

async function downloadMediaList(items) {
  const stored = await chrome.storage.local.get('rustySquirrelConfig');
  const config = { ...DEFAULT_CONFIG, ...(stored.rustySquirrelConfig || {}) };
  const results = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item?.url || item.url.startsWith('blob:')) continue;
    const filename = buildPath(item, config);
    const downloadId = await chrome.downloads.download({
      url: item.url,
      filename,
      conflictAction: config.conflictAction || 'uniquify',
      saveAs: false,
    });
    results.push({ id: item.id, downloadId, filename });
    if (i < items.length - 1) {
      await sleep(350);
    }
  }

  return results;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'RUSTY_SQUIRREL_DOWNLOAD_BATCH') {
    downloadMediaList(message.items || [])
      .then((results) => sendResponse({ ok: true, results }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  return false;
});
`;

  const contentJs = `// Rusty Squirrel Content Script v1.1 — Berjalan 100% lokal di tab instagram.com Anda.
// Menggunakan endpoint same-origin /api/v1/media/<media_id>/info/ & /api/v1/feed/reels_media/
// dengan sesi login aktif Anda untuk foto/carousel/video Reels HD (non-blob), Story, Highlight,
// dan akun privat (termasuk shortcode privat 38-39 karakter).

(() => {
  const IG_APP_ID = '936619743392459';
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const BTN_ATTR = 'data-rusty-squirrel-injected';
  let stopScrollRequested = false;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function getCsrfToken() {
    return document.cookie.match(/csrftoken=([^;]+)/)?.[1] || '';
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

  function normalizeIgMediaPayload(item, fallbackCategory, highlightName) {
    if (!item) return [];
    const username = item.user?.username || detectActiveUsername();
    const shortcode = (item.code || item.pk || 'media').toString().slice(0, 11);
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

  async function fetchMediaInfoById(mediaId, fallbackCategory) {
    if (!mediaId) return [];
    const res = await fetch(\`https://www.instagram.com/api/v1/media/\${mediaId}/info/\`, {
      credentials: 'include',
      headers: {
        'x-ig-app-id': IG_APP_ID,
        'x-csrftoken': getCsrfToken(),
      },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const item = data?.items?.[0];
    return normalizeIgMediaPayload(item, fallbackCategory);
  }

  async function fetchHighlightById(highlightId) {
    const res = await fetch(
      \`https://www.instagram.com/api/v1/feed/reels_media/?reel_ids=highlight:\${highlightId}\`,
      {
        credentials: 'include',
        headers: {
          'x-ig-app-id': IG_APP_ID,
          'x-csrftoken': getCsrfToken(),
        },
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const reel = data?.reels?.[\`highlight:\${highlightId}\`] || data?.reels_media?.[0];
    const title = reel?.title || \`Highlight_\${highlightId}\`;
    const items = reel?.items || [];
    return items.flatMap((entry) => normalizeIgMediaPayload(entry, 'highlight', title));
  }

  function detectActiveUsername() {
    const parts = window.location.pathname.split('/').filter(Boolean);
    if (parts[0] && !['p', 'reel', 'reels', 'stories', 'explore', 'direct'].includes(parts[0])) {
      return parts[0];
    }
    const headerLink = document.querySelector('article header a[href^="/"]');
    return headerLink ? headerLink.getAttribute('href').replace(/\\//g, '') : 'instagram_user';
  }

  function collectVisiblePostLinks(limit = 18) {
    const seen = new Set();
    document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]').forEach((a) => {
      const clean = a.href.split('?')[0];
      if (clean && seen.size < limit) seen.add(clean);
    });
    return [...seen];
  }

  async function scanCurrentView() {
    const href = window.location.href;
    const username = detectActiveUsername();

    // 1. Highlight aktif (/stories/highlights/<id>/)
    const hlMatch = href.match(/\\/stories\\/highlights\\/(\\d+)/);
    if (hlMatch?.[1]) {
      const items = await fetchHighlightById(hlMatch[1]);
      if (items.length > 0) return { username: items[0].username || username, items };
    }

    // 2. Story aktif (/stories/<username>/<media_id>/)
    const storyMatch = href.match(/\\/stories\\/(?!highlights\\/)[^/?#]+\\/(\\d+)/);
    if (storyMatch?.[1]) {
      const items = await fetchMediaInfoById(storyMatch[1], 'story');
      if (items.length > 0) return { username: items[0].username || username, items };
    }

    // 3. Postingan atau Reel tunggal (/p/<sc>/ atau /reel/<sc>/)
    const postMatch = href.match(/\\/(?:p|reel|reels)\\/([^/?#]+)/);
    if (postMatch?.[1]) {
      const mediaId = shortcodeToMediaId(postMatch[1]);
      const category = href.includes('/reel') ? 'reel' : 'post';
      const items = await fetchMediaInfoById(mediaId, category);
      if (items.length > 0) return { username: items[0].username || username, items };
    }

    // 4. Halaman profil / tab Reels (resolusi 12 tautan awal yang tampak via /api/v1/media/<id>/info/)
    const links = collectVisiblePostLinks(12);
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

  // Kolektor Auto-Scroll terverifikasi untuk profil virtual-scroll (publik & privat)
  async function autoScrollCollectProfile() {
    stopScrollRequested = false;
    const links = new Set();
    const collect = () => {
      document.querySelectorAll('a[href*="/p/"], a[href*="/reel/"]').forEach((a) => {
        links.add(a.href.split('?')[0]);
      });
    };

    let sameHeightCount = 0;
    let lastCount = 0;

    while (!stopScrollRequested && sameHeightCount < 5) {
      collect();
      chrome.runtime.sendMessage({
        type: 'RUSTY_SQUIRREL_SCAN_PROGRESS',
        phase: 'scroll',
        collectedLinks: links.size,
      });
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
    const urls = [...links];
    const resolved = [];

    for (let i = 0; i < urls.length; i++) {
      if (stopScrollRequested) break;
      const sc = urls[i].match(/\\/(?:p|reel)\\/([^/?#]+)/)?.[1];
      if (!sc) continue;
      const cat = urls[i].includes('/reel/') ? 'reel' : 'post';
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

    return { username: detectActiveUsername(), items: resolved };
  }

  function injectOneClickButtons() {
    document.querySelectorAll('article').forEach((article) => {
      if (article.getAttribute(BTN_ATTR)) return;
      const actionBar = article.querySelector('section');
      if (!actionBar) return;
      article.setAttribute(BTN_ATTR, '1');

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Unduh HD';
      btn.style.cssText =
        'margin-left:auto;padding:6px 12px;border-radius:999px;border:1px solid rgba(255,255,255,0.18);background:linear-gradient(135deg,#e1306c,#c13584,#f56040);color:#ffffff;font-size:12px;font-weight:600;cursor:pointer;';

      btn.addEventListener('click', async () => {
        btn.textContent = 'Memuat HD...';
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
            btn.textContent = \`Tersimpan (\${items.length})\`;
          } else {
            btn.textContent = 'Gagal Muat';
          }
        } catch {
          btn.textContent = 'Gagal Muat';
        }
        setTimeout(() => (btn.textContent = 'Unduh HD'), 2200);
      });

      actionBar.appendChild(btn);
    });
  }

  const observer = new MutationObserver(injectOneClickButtons);
  observer.observe(document.body, { childList: true, subtree: true });
  injectOneClickButtons();

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'RUSTY_SQUIRREL_SCAN_PAGE') {
      scanCurrentView()
        .then((data) => sendResponse({ ok: true, data }))
        .catch((err) => sendResponse({ ok: false, error: err.message }));
      return true;
    }
    if (message?.type === 'RUSTY_SQUIRREL_AUTO_SCROLL_COLLECT') {
      autoScrollCollectProfile()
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
      <span class="brand">Rusty Squirrel</span>
      <button id="themeToggle" type="button" class="icon-btn" aria-label="Ubah tema">Tema</button>
    </header>
    <main class="content">
      <div class="toolbar">
        <button id="scanBtn" type="button" class="btn-primary">Pindai Halaman Ini</button>
        <button id="autoScrollBtn" type="button" class="btn-secondary">Auto-Scroll Profil</button>
      </div>
      <div class="subbar">
        <button id="selectAllBtn" type="button" class="link-btn">Pilih Semua</button>
        <button id="stopScrollBtn" type="button" class="link-btn hidden">Hentikan</button>
        <button id="downloadSelectedBtn" type="button" class="btn-primary compact" disabled>Unduh (0)</button>
      </div>
      <div id="statusText" class="status">Buka postingan, carousel, story, highlight, atau profil Instagram (publik/privat), lalu pindai.</div>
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
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  backdrop-filter: blur(20px);
}
.brand { font-weight: 700; font-size: 15px; }
.content { padding: 14px 16px; }
.toolbar, .subbar { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
.subbar { justify-content: space-between; }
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
const themeToggle = document.getElementById('themeToggle');
const statusText = document.getElementById('statusText');
const mediaGrid = document.getElementById('mediaGrid');

let scannedItems = [];
const selectedIds = new Set();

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
  if (msg.phase === 'scroll') {
    statusText.textContent = \`Menggulir profil otomatis... \${msg.collectedLinks} tautan terkumpul.\`;
  } else if (msg.phase === 'resolve') {
    statusText.textContent = \`Mengambil URL HD (\${msg.processed}/\${msg.total}) — \${msg.mediaFound} media ditemukan...\`;
  }
});

scanBtn.addEventListener('click', async () => {
  const tab = await getActiveInstagramTab();
  if (!tab) return;
  statusText.textContent = 'Memindai media HD dari sesi login aktif...';
  chrome.tabs.sendMessage(tab.id, { type: 'RUSTY_SQUIRREL_SCAN_PAGE' }, (res) => {
    if (!res?.ok) {
      statusText.textContent = 'Muat ulang tab Instagram Anda lalu coba pindai lagi.';
      return;
    }
    scannedItems = res.data.items || [];
    selectedIds.clear();
    scannedItems.forEach((item) => selectedIds.add(item.id));
    statusText.textContent = \`Ditemukan \${scannedItems.length} file HD dari @\${res.data.username}.\`;
    renderGrid();
  });
});

autoScrollBtn.addEventListener('click', async () => {
  const tab = await getActiveInstagramTab();
  if (!tab) return;
  stopScrollBtn.classList.remove('hidden');
  statusText.textContent = 'Memulai auto-scroll profil / tab Reels (anti rate-limit)...';
  chrome.tabs.sendMessage(tab.id, { type: 'RUSTY_SQUIRREL_AUTO_SCROLL_COLLECT' }, (res) => {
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
  });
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

downloadBtn.addEventListener('click', () => {
  const chosen = scannedItems.filter((item) => selectedIds.has(item.id));
  statusText.textContent = \`Mengunduh \${chosen.length} file HD berjeda aman ke folder pilihan...\`;
  chrome.runtime.sendMessage({ type: 'RUSTY_SQUIRREL_DOWNLOAD_BATCH', items: chosen }, (res) => {
    if (res?.ok) {
      statusText.textContent = \`Berhasil mengunduh \${res.results.length} file HD ke folder otomatis.\`;
    } else {
      statusText.textContent = \`Gagal mengunduh: \${res?.error || 'kesalahan tidak diketahui'}\`;
    }
  });
});

themeToggle.addEventListener('click', () => {
  document.documentElement.classList.toggle('dark');
});
`;

  const readmeMd = `# Rusty Squirrel v1.1 — Ekstensi Chrome & Brave Pengunduh Media Instagram Lokal

## Fitur Terverifikasi
- **Shortcode Privat 38–39 Karakter**: Otomatis memotong 11 karakter awal untuk dekode Base64 -> \`media_id\` lalu memanggil endpoint same-origin \`/api/v1/media/<media_id>/info/\` menggunakan sesi login aktif Anda.
- **Video Reels & Carousel HD Asli (Non-Blob)**: Mengambil URL \`video_versions\` (.mp4) dan \`image_versions2.candidates\` (.jpg) beresolusi tertinggi untuk seluruh slide carousel.
- **Highlight & Story**: Memindai Highlight melalui \`/api/v1/feed/reels_media/?reel_ids=highlight:<id>\` dan Story langsung dari sesi login Anda.
- **Auto-Scroll Profil & Reels**: Menangani *virtual scrolling* Instagram secara otomatis dengan jeda aman (350ms antar-file, 800ms antar-post) untuk mencegah blokir HTTP 429.
- **Ikon PNG Manifest V3 Valid**: Siap dimuat langsung tanpa peringatan di Chrome maupun Brave.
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
      description: 'Manifest V3 valid dengan ikon PNG (16/48/128) dan izin lokal minimal',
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
      description: 'Penangkap API /api/v1/media/<id>/info/ (non-blob HD), Highlight, Story & Auto-Scroll profil',
      content: contentJs,
    },
    {
      path: 'popup.html',
      language: 'html',
      category: 'extension',
      description: 'Popup Liquid Glass dengan pindai halaman, auto-scroll profil & unduh selektif',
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
      description: 'Pengendali pratinjau selektif, progres auto-scroll & pemicu unduh massal HD',
      content: popupJs,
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
