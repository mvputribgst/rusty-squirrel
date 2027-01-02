export interface RustCoreTemplateBundle {
  cargoToml: string;
  rustShortcodeRs: string;
  rustLibRs: string;
  rustMediaRankerRs: string;
  rustPathBuilderRs: string;
  buildWasmSh: string;
}

export function buildRustCoreFiles(): RustCoreTemplateBundle {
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


  return {
    cargoToml,
    rustShortcodeRs,
    rustLibRs,
    rustMediaRankerRs,
    rustPathBuilderRs,
    buildWasmSh,
  };
}
